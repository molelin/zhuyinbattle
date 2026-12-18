import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyWordLive } from './src/server/liveVerifier.ts';
import { lookupZhuyinCandidates } from './src/server/zhuyinCandidates.ts';
import { isValidTitleId, type TravelerTitleId } from './src/shared/achievements.ts';
import {
  advanceBattleTick,
  castHeroSkill,
  createInitialBattleState,
  getEffectivePoolForVerification,
  isRevivingTeammate,
  pickBotSkillToCast,
  pickBotWordToSubmit,
  redrawPersonalPool,
  sanitizeBattleForPlayer,
  sendBattlePing,
  setReviveTarget,
  submitHeroWord,
  syncBotReviveChannels,
  toggleBattlePause,
} from './src/shared/battleEngine.ts';
import { getNextStage } from './src/shared/jobs.ts';
import type {
  BattleState,
  ClientWsMessage,
  DictionarySettings,
  GameRoom,
  JobId,
  PublicRoomSummary,
  RoomSlot,
  ServerWsMessage,
  WordEntry,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const TICK_MS = 250;

const BOT_NAMES = ['電腦·亞瑟', '電腦·賽琳', '電腦·米迦勒', '電腦·羅賓', '電腦·蕾歐', '電腦·菲奧娜'];
const ALL_JOBS: JobId[] = ['warrior', 'scholar', 'cleric', 'hunter', 'thief', 'bard'];

/** Pick a job not already taken by another slot on the same team */
function pickAvailableTeamJob(
  slots: RoomSlot[],
  team: RoomSlot['team'],
  preferred?: JobId,
  excludeSlotId?: string
): JobId {
  const taken = new Set(
    slots
      .filter((s) => s.team === team && s.id !== excludeSlotId)
      .map((s) => s.jobId)
  );
  if (preferred && ALL_JOBS.includes(preferred) && !taken.has(preferred)) {
    return preferred;
  }
  return ALL_JOBS.find((j) => !taken.has(j)) ?? preferred ?? 'warrior';
}

/** Ensure no two slots on the same team share a jobId (preserving earlier slots) */
function dedupeTeamJobs(slots: RoomSlot[]) {
  const usedByTeam: Record<RoomSlot['team'], Set<JobId>> = {
    party: new Set(),
    red: new Set(),
    blue: new Set(),
  };
  for (const slot of slots) {
    const teamSet = usedByTeam[slot.team];
    if (teamSet.has(slot.jobId)) {
      slot.jobId = ALL_JOBS.find((j) => !teamSet.has(j)) ?? slot.jobId;
    }
    teamSet.add(slot.jobId);
  }
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  name: string;
  titleId: TravelerTitleId;
  roomCode: string | null;
}

interface BotSchedule {
  nextWordAt: number;
  nextSkillAt: number;
}

interface ServerRoomState {
  room: GameRoom;
  battle: BattleState | null;
  tickInterval: ReturnType<typeof setInterval> | null;
  botSchedules: Record<string, BotSchedule>;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
}

const DISCONNECT_GRACE_MS = 15_000;
const WS_HEARTBEAT_MS = 25_000;

const sessions = new Map<WebSocket, ClientSession>();
const rooms = new Map<string, ServerRoomState>();

function sendJson(ws: WebSocket, payload: ServerWsMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/** Generate a unique 4-digit pure numeric room code (1000–9999) for fast keypad entry & QR sharing */
function generateRoomCode(): string {
  for (let attempt = 0; attempt < 60; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  for (let n = 1000; n <= 9999; n++) {
    const code = String(n);
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

function getPublicRooms(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const { room } of rooms.values()) {
    const playerCount = room.slots.filter((s) => !s.isBot).length;
    const botCount = room.slots.filter((s) => s.isBot).length;
    if (playerCount === 0) continue;
    list.push({
      code: room.code,
      name: room.name,
      mode: room.mode,
      stageId: room.stageId,
      dictSettings: room.dictSettings,
      playerCount,
      botCount,
      maxPlayers: 4,
      status: room.status,
    });
  }
  return list;
}

function broadcastRoomList() {
  const summary = getPublicRooms();
  for (const session of sessions.values()) {
    if (!session.roomCode) {
      sendJson(session.ws, { type: 'room:list_update', rooms: summary });
    }
  }
}

function getRoomClients(code: string): ClientSession[] {
  const res: ClientSession[] = [];
  for (const session of sessions.values()) {
    if (session.roomCode === code) {
      res.push(session);
    }
  }
  return res;
}

function broadcastRoomState(code: string) {
  const state = rooms.get(code);
  if (!state) return;
  for (const client of getRoomClients(code)) {
    sendJson(client.ws, { type: 'room:state', room: state.room });
  }
}

function broadcastBattleState(code: string) {
  const state = rooms.get(code);
  if (!state || !state.battle) return;
  for (const client of getRoomClients(code)) {
    const mySlot = state.room.slots.find((s) => s.playerId === client.playerId);
    const myCombatantId = mySlot ? mySlot.id : null;
    const sanitized = sanitizeBattleForPlayer(state.battle, myCombatantId);
    sendJson(client.ws, {
      type: 'battle:state',
      battle: sanitized,
      myCombatantId,
    });
  }
}

function stopBattleTickLoop(state: ServerRoomState) {
  if (state.tickInterval) {
    clearInterval(state.tickInterval);
    state.tickInterval = null;
  }
  state.botSchedules = {};
}

function startBattleTickLoop(code: string) {
  const state = rooms.get(code);
  if (!state || !state.battle) return;
  stopBattleTickLoop(state);

  const now = Date.now();
  for (const c of state.battle.combatants) {
    if (c.isBot && !c.isMonster) {
      state.botSchedules[c.id] = {
        nextWordAt: now + 2200 + Math.random() * 2400,
        nextSkillAt: now + 3500 + Math.random() * 1500,
      };
    }
  }

  state.tickInterval = setInterval(() => {
    const latest = rooms.get(code);
    if (!latest || !latest.battle) {
      if (latest) stopBattleTickLoop(latest);
      return;
    }

    if (latest.battle.status !== 'ongoing') {
      stopBattleTickLoop(latest);
      latest.room.status = 'finished';
      broadcastRoomState(code);
      broadcastRoomList();
      broadcastBattleState(code);
      return;
    }

    if (latest.battle.paused) {
      return;
    }

    // 1. Advance real-time 3:00 timer, Boss ATB, BREAK countdown, Buffs, and Revive channels
    latest.battle = advanceBattleTick(latest.battle, TICK_MS);

    // 2. Drive real-time Computer Bot allies/opponents (including helping revive fallen teammates)
    const tickNow = Date.now();
    if (latest.battle.status === 'ongoing') {
      latest.battle = syncBotReviveChannels(latest.battle);
      for (const c of latest.battle.combatants) {
        if (!c.isBot || c.isMonster || !c.alive) continue;
        if (isRevivingTeammate(latest.battle, c.id)) continue;
        const sched = latest.botSchedules[c.id] ?? {
          nextWordAt: tickNow + 4000,
          nextSkillAt: tickNow + 3000,
        };
        latest.botSchedules[c.id] = sched;

        if (tickNow >= sched.nextWordAt) {
          const wordAction = pickBotWordToSubmit(latest.battle, c.id);
          if (wordAction) {
            const res = submitHeroWord(latest.battle, wordAction);
            latest.battle = res.battle;
          } else {
            latest.battle = redrawPersonalPool(latest.battle, c.id);
          }
          sched.nextWordAt = tickNow + 4600 + Math.random() * 2400;
        }

        if (latest.battle.status === 'ongoing' && tickNow >= sched.nextSkillAt) {
          const skillAction = pickBotSkillToCast(latest.battle, c.id);
          if (skillAction) {
            latest.battle = castHeroSkill(latest.battle, skillAction);
          }
          sched.nextSkillAt = tickNow + 2000 + Math.random() * 1200;
        }
      }
    }

    if (latest.battle.status !== 'ongoing') {
      stopBattleTickLoop(latest);
      latest.room.status = 'finished';
      broadcastRoomState(code);
      broadcastRoomList();
    }

    broadcastBattleState(code);
  }, TICK_MS);
}

function clearDisconnectTimer(state: ServerRoomState, playerId: string) {
  const existing = state.disconnectTimers.get(playerId);
  if (existing) {
    clearTimeout(existing);
    state.disconnectTimers.delete(playerId);
  }
}

function hasOtherActiveSessionInRoom(code: string, playerId: string, excludeWs: WebSocket): boolean {
  for (const s of sessions.values()) {
    if (
      s.ws !== excludeWs &&
      s.roomCode === code &&
      s.playerId === playerId &&
      s.ws.readyState === WebSocket.OPEN
    ) {
      return true;
    }
  }
  return false;
}

function finalizeRoomDeparture(code: string, playerId: string, forceRemoveSlot: boolean) {
  const state = rooms.get(code);
  if (!state) return;
  clearDisconnectTimer(state, playerId);

  const departingSlot = state.room.slots.find((s) => s.playerId === playerId);
  if (departingSlot && state.battle && state.battle.status === 'ongoing') {
    const clearedBattle = setReviveTarget(state.battle, departingSlot.id, null);
    if (clearedBattle !== state.battle) {
      state.battle = clearedBattle;
      broadcastBattleState(code);
    }
  }

  if (state.room.status === 'lobby' || forceRemoveSlot) {
    state.room.slots = state.room.slots.filter((s) => s.playerId !== playerId);
  } else {
    state.room.slots = state.room.slots.map((s) =>
      s.playerId === playerId ? { ...s, connected: false } : s,
    );
  }

  const remainingHumans = state.room.slots.filter((s) => !s.isBot && s.connected);
  if (remainingHumans.length === 0) {
    for (const timer of state.disconnectTimers.values()) clearTimeout(timer);
    state.disconnectTimers.clear();
    stopBattleTickLoop(state);
    rooms.delete(code);
    broadcastRoomList();
    return;
  }

  if (state.room.hostPlayerId === playerId) {
    const nextHost = remainingHumans[0];
    if (nextHost && nextHost.playerId) {
      state.room.hostPlayerId = nextHost.playerId;
    }
  }

  broadcastRoomState(code);
  broadcastRoomList();
}

function removePlayerFromRoom(session: ClientSession, hardLeave: boolean) {
  const code = session.roomCode;
  if (!code) return;
  const state = rooms.get(code);
  session.roomCode = null;
  if (!state) return;

  // If this player already reconnected on a newer socket, do NOT disturb their active slot!
  if (!hardLeave && hasOtherActiveSessionInRoom(code, session.playerId, session.ws)) {
    return;
  }

  if (hardLeave) {
    finalizeRoomDeparture(code, session.playerId, true);
    return;
  }

  // Soft disconnect (mobile lock screen / brief Wi-Fi switch): keep slot alive for 15s grace period
  state.room.slots = state.room.slots.map((s) =>
    s.playerId === session.playerId ? { ...s, connected: false } : s,
  );
  broadcastRoomState(code);

  clearDisconnectTimer(state, session.playerId);
  const timer = setTimeout(() => {
    const latest = rooms.get(code);
    if (!latest) return;
    const slot = latest.room.slots.find((s) => s.playerId === session.playerId);
    if (slot && slot.connected) return; // Already reconnected!
    finalizeRoomDeparture(code, session.playerId, false);
  }, DISCONNECT_GRACE_MS);
  state.disconnectTimers.set(session.playerId, timer);
}

async function handleMessage(session: ClientSession, msg: ClientWsMessage) {
  if (msg.type === 'client:hello') {
    session.playerId = msg.playerId.trim() || session.playerId;
    session.name = (msg.name || '旅人').trim().slice(0, 14) || '旅人';
    if (isValidTitleId(msg.titleId)) {
      session.titleId = msg.titleId;
    }
    if (session.roomCode) {
      const currentRoom = rooms.get(session.roomCode);
      const mySlot = currentRoom?.room.slots.find((s) => s.playerId === session.playerId);
      if (currentRoom && mySlot) {
        mySlot.name = session.name;
        mySlot.titleId = session.titleId;
        broadcastRoomState(session.roomCode);
      }
    }
    sendJson(session.ws, {
      type: 'server:welcome',
      playerId: session.playerId,
      rooms: getPublicRooms(),
    });
    return;
  }

  if (msg.type === 'room:list') {
    sendJson(session.ws, { type: 'room:list_update', rooms: getPublicRooms() });
    return;
  }

  if (msg.type === 'room:create') {
    if (session.roomCode) {
      removePlayerFromRoom(session, true);
    }
    const code = generateRoomCode();
    const initialTeam = msg.mode === 'pvp' ? 'red' : 'party';
    const hostSlot: RoomSlot = {
      id: `slot_${session.playerId}`,
      playerId: session.playerId,
      name: session.name,
      titleId: session.titleId,
      isBot: false,
      jobId: msg.jobId || 'warrior',
      team: initialTeam,
      ready: true,
      connected: true,
    };

    const dict =
      msg.dictSettings.general || msg.dictSettings.bible || msg.dictSettings.idiom
        ? msg.dictSettings
        : { general: true, bible: true, idiom: true };

    const room: GameRoom = {
      code,
      name: (msg.roomName || `${session.name}的遠征隊`).trim().slice(0, 22),
      mode: msg.mode,
      stageId: msg.stageId,
      dictSettings: dict,
      hostPlayerId: session.playerId,
      slots: [hostSlot],
      status: 'lobby',
    };

    rooms.set(code, {
      room,
      battle: null,
      tickInterval: null,
      botSchedules: {},
      disconnectTimers: new Map(),
    });
    session.roomCode = code;
    broadcastRoomState(code);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:join') {
    const code = msg.code.replace(/\D/g, '').trim();
    const state = rooms.get(code);
    if (!state) {
      sendJson(session.ws, {
        type: 'server:error',
        message: `找不到房號「${code || msg.code.trim()}」，請確認 4 位數房號是否正確。`,
      });
      return;
    }

    const existing = state.room.slots.find((s) => s.playerId === session.playerId);
    if (existing) {
      clearDisconnectTimer(state, session.playerId);
      existing.connected = true;
      existing.name = session.name;
      existing.titleId = session.titleId;
      session.roomCode = code;
      broadcastRoomState(code);
      if (state.battle) {
        broadcastBattleState(code);
      }
      return;
    }

    if (state.room.status !== 'lobby') {
      sendJson(session.ws, { type: 'server:error', message: '該房間戰鬥已經開始，無法中途加入。' });
      return;
    }

    if (state.room.slots.length >= 4) {
      sendJson(session.ws, { type: 'server:error', message: '該房間已滿 4 人。' });
      return;
    }

    if (session.roomCode && session.roomCode !== code) {
      removePlayerFromRoom(session, true);
    }

    const redCount = state.room.slots.filter((s) => s.team === 'red').length;
    const blueCount = state.room.slots.filter((s) => s.team === 'blue').length;
    const team: RoomSlot['team'] =
      state.room.mode === 'pvp' ? (blueCount <= redCount ? 'blue' : 'red') : 'party';

    const jobId = pickAvailableTeamJob(state.room.slots, team, msg.jobId);

    state.room.slots.push({
      id: `slot_${session.playerId}`,
      playerId: session.playerId,
      name: session.name,
      titleId: session.titleId,
      isBot: false,
      jobId,
      team,
      ready: false,
      connected: true,
    });

    session.roomCode = code;
    broadcastRoomState(code);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:leave') {
    removePlayerFromRoom(session, true);
    sendJson(session.ws, { type: 'room:left' });
    sendJson(session.ws, { type: 'room:list_update', rooms: getPublicRooms() });
    return;
  }

  if (!session.roomCode) return;
  const state = rooms.get(session.roomCode);
  if (!state) return;
  const { room } = state;

  if (msg.type === 'room:select_job' && room.status === 'lobby') {
    const slot = room.slots.find((s) => s.playerId === session.playerId);
    if (slot) {
      const takenBy = room.slots.find(
        (s) => s.id !== slot.id && s.team === slot.team && s.jobId === msg.jobId
      );
      if (takenBy) {
        sendJson(session.ws, {
          type: 'server:error',
          message: `「${takenBy.name}」已選擇此職業，同隊職業不可重複。`,
        });
        return;
      }
      slot.jobId = msg.jobId;
      broadcastRoomState(room.code);
    }
    return;
  }

  if (msg.type === 'room:toggle_team' && room.status === 'lobby' && room.mode === 'pvp') {
    const slot = room.slots.find((s) => s.playerId === session.playerId);
    if (slot) {
      const targetTeamCount = room.slots.filter((s) => s.team === msg.team).length;
      if (targetTeamCount < 2 || slot.team === msg.team) {
        const teamChanged = slot.team !== msg.team;
        slot.team = msg.team;
        if (teamChanged) {
          const conflict = room.slots.find(
            (s) => s.id !== slot.id && s.team === slot.team && s.jobId === slot.jobId
          );
          if (conflict) {
            slot.jobId = pickAvailableTeamJob(room.slots, slot.team, undefined, slot.id);
          }
        }
        broadcastRoomState(room.code);
      } else {
        sendJson(session.ws, { type: 'server:error', message: '每一陣營最多 2 位角色。' });
      }
    }
    return;
  }

  if (msg.type === 'room:toggle_ready' && room.status === 'lobby') {
    const slot = room.slots.find((s) => s.playerId === session.playerId);
    if (slot) {
      slot.ready = !slot.ready;
      broadcastRoomState(room.code);
    }
    return;
  }

  if (msg.type === 'room:update_settings' && room.status === 'lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    if (msg.stageId) room.stageId = msg.stageId;
    if (msg.dictSettings) {
      const d = msg.dictSettings;
      if (d.general || d.bible || d.idiom) {
        room.dictSettings = d;
      }
    }
    if (msg.mode && msg.mode !== room.mode) {
      room.mode = msg.mode;
      room.slots = room.slots.map((s, idx) => ({
        ...s,
        team: msg.mode === 'pvp' ? (idx % 2 === 0 ? 'red' : 'blue') : 'party',
      }));
      dedupeTeamJobs(room.slots);
    }
    broadcastRoomState(room.code);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:add_bot' && room.status === 'lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    if (room.slots.length >= 4) {
      sendJson(session.ws, { type: 'server:error', message: '房間已達 4 人上限。' });
      return;
    }

    let team: RoomSlot['team'] = 'party';
    if (room.mode === 'pvp') {
      const redCount = room.slots.filter((s) => s.team === 'red').length;
      const blueCount = room.slots.filter((s) => s.team === 'blue').length;
      if (msg.team && msg.team !== 'party') {
        const count = room.slots.filter((s) => s.team === msg.team).length;
        team = count < 2 ? msg.team : blueCount <= redCount ? 'blue' : 'red';
      } else {
        team = blueCount <= redCount ? 'blue' : 'red';
      }
    }

    const jobId = pickAvailableTeamJob(room.slots, team, msg.jobId);
    const usedNames = new Set(room.slots.map((s) => s.name));
    const botName =
      BOT_NAMES.find((n) => !usedNames.has(n)) ?? `電腦旅人 ${room.slots.length + 1}`;

    room.slots.push({
      id: `bot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      playerId: null,
      name: botName,
      isBot: true,
      jobId,
      team,
      ready: true,
      connected: true,
    });

    broadcastRoomState(room.code);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:set_bot_job' && room.status === 'lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    const slot = room.slots.find((s) => s.id === msg.slotId && s.isBot);
    if (!slot || !ALL_JOBS.includes(msg.jobId)) return;
    const takenBy = room.slots.find(
      (s) => s.id !== slot.id && s.team === slot.team && s.jobId === msg.jobId
    );
    if (takenBy) {
      sendJson(session.ws, {
        type: 'server:error',
        message: `「${takenBy.name}」已選擇此職業，同隊職業不可重複。`,
      });
      return;
    }
    slot.jobId = msg.jobId;
    broadcastRoomState(room.code);
    return;
  }

  if (msg.type === 'room:remove_bot' && room.status === 'lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    room.slots = room.slots.filter((s) => !(s.id === msg.slotId && s.isBot));
    broadcastRoomState(room.code);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:start' && room.status === 'lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    if (room.slots.length < 2) {
      sendJson(session.ws, {
        type: 'server:error',
        message: '多人房間至少需要 2 位角色（可邀請朋友加入房號，或點擊「加入電腦」）。',
      });
      return;
    }

    if (room.mode === 'pvp') {
      const redCount = room.slots.filter((s) => s.team === 'red').length;
      const blueCount = room.slots.filter((s) => s.team === 'blue').length;
      if (redCount === 0 || blueCount === 0) {
        sendJson(session.ws, {
          type: 'server:error',
          message: '對戰模式需要紅隊與藍隊皆至少有 1 位角色。',
        });
        return;
      }
    }

    const unready = room.slots.find((s) => !s.isBot && !s.ready && s.playerId !== room.hostPlayerId);
    if (unready) {
      sendJson(session.ws, {
        type: 'server:error',
        message: `請等待「${unready.name}」按下準備就緒。`,
      });
      return;
    }

    dedupeTeamJobs(room.slots);
    room.status = 'battle';
    state.battle = createInitialBattleState({
      mode: room.mode,
      stageId: room.stageId,
      dictSettings: room.dictSettings,
      slots: room.slots,
    });

    broadcastRoomState(room.code);
    broadcastRoomList();
    broadcastBattleState(room.code);
    startBattleTickLoop(room.code);
    return;
  }

  if (msg.type === 'room:rematch') {
    if (room.hostPlayerId !== session.playerId) return;
    stopBattleTickLoop(state);
    dedupeTeamJobs(room.slots);
    room.status = 'battle';
    state.battle = createInitialBattleState({
      mode: room.mode,
      stageId: room.stageId,
      dictSettings: room.dictSettings,
      slots: room.slots,
    });

    broadcastRoomState(room.code);
    broadcastRoomList();
    broadcastBattleState(room.code);
    startBattleTickLoop(room.code);
    return;
  }

  if (msg.type === 'room:next_stage') {
    if (room.hostPlayerId !== session.playerId) return;
    if (room.mode !== 'coop' || !state.battle || state.battle.status !== 'victory') return;
    const nextStage = getNextStage(room.stageId);
    if (!nextStage) {
      sendJson(session.ws, {
        type: 'server:error',
        message: '目前已經是最終章節，已全數通關！',
      });
      return;
    }
    stopBattleTickLoop(state);
    room.stageId = nextStage.id;
    dedupeTeamJobs(room.slots);
    room.status = 'battle';
    state.battle = createInitialBattleState({
      mode: 'coop',
      stageId: nextStage.id,
      dictSettings: room.dictSettings,
      slots: room.slots,
    });

    broadcastRoomState(room.code);
    broadcastRoomList();
    broadcastBattleState(room.code);
    startBattleTickLoop(room.code);
    return;
  }

  if (msg.type === 'room:return_lobby') {
    if (room.hostPlayerId !== session.playerId) return;
    stopBattleTickLoop(state);
    room.status = 'lobby';
    state.battle = null;
    room.slots = room.slots.map((s) => ({
      ...s,
      ready: s.isBot || s.playerId === room.hostPlayerId,
    }));
    broadcastRoomState(room.code);
    broadcastRoomList();
    return;
  }

  // ==================== REAL-TIME BATTLE ACTIONS ====================
  if (!state.battle || room.status !== 'battle' || state.battle.status !== 'ongoing') return;
  const mySlot = room.slots.find((s) => s.playerId === session.playerId);
  if (!mySlot) return;

  if (msg.type === 'battle:toggle_pause') {
    if (room.mode === 'pvp') {
      sendJson(session.ws, {
        type: 'server:error',
        message: '競技對戰模式為即時對決，無法暫停比賽。',
      });
      return;
    }
    state.battle = toggleBattlePause(state.battle, mySlot.name);
    broadcastBattleState(room.code);
    return;
  }

  if (state.battle.paused) return;

  if (msg.type === 'battle:redraw_pool') {
    state.battle = redrawPersonalPool(state.battle, mySlot.id);
    broadcastBattleState(room.code);
    return;
  }

  if (msg.type === 'battle:submit_word') {
    const battleSnapshot = state.battle;
    const actor = battleSnapshot.combatants.find((c) => c.id === mySlot.id);
    if (!actor || !actor.alive) return;

    const myPool = getEffectivePoolForVerification(
      battleSnapshot.poolsByCombatantId[mySlot.id] ?? [],
      battleSnapshot.bossMechanic,
    );
    const poolSymbols = myPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol);
    const wildcardCount = myPool.filter((t) => t.kind === 'wildcard').length;

    const check = await verifyWordLive({
      rawWord: msg.word ?? '',
      poolSymbols,
      dictSettings: battleSnapshot.dictSettings,
      usedWords: battleSnapshot.usedWords,
      wildcardAllowance: wildcardCount,
    });

    // Ensure battle is still ongoing after awaiting live API
    if (!state.battle || state.battle.status !== 'ongoing') return;

    if (!check.valid) {
      sendJson(session.ws, {
        type: 'battle:word_feedback',
        feedback: {
          id: `err_${Date.now().toString(36)}`,
          ok: false,
          actorId: mySlot.id,
          actorName: actor.name,
          word: check.word || msg.word,
          message: check.errors[0] || '詞彙未通過教育部辭典／和合本聖經檢核。',
          energyGain: 0,
          unlockedSymbol: null,
          hitWeakness: false,
          shieldsBroken: 0,
          triggeredBreak: false,
          timestamp: Date.now(),
        },
      });
      return;
    }

    const verifiedWord: WordEntry = {
      word: check.word,
      category: check.category,
      syllables: check.syllables,
      tiles: check.usedSymbols,
      basePower: check.basePower,
      meaning: check.dictDef || check.bibleSnippet || '教育部辭典／和合本聖經核可詞彙',
      bibleRef: check.bibleRef || undefined,
      bibleSnippet: check.bibleSnippet || undefined,
      isBible: check.isBible,
      isIdiom: check.isIdiom,
    };

    const res = submitHeroWord(state.battle, {
      actorId: mySlot.id,
      targetId: msg.targetId,
      verifiedWord,
    });
    state.battle = res.battle;

    if (state.battle.status !== 'ongoing') {
      stopBattleTickLoop(state);
      room.status = 'finished';
      broadcastRoomState(room.code);
      broadcastRoomList();
    }

    sendJson(session.ws, { type: 'battle:word_feedback', feedback: res.feedback });
    broadcastBattleState(room.code);
    return;
  }

  if (msg.type === 'battle:set_revive') {
    const nextBattle = setReviveTarget(state.battle, mySlot.id, msg.targetId);
    if (nextBattle !== state.battle) {
      state.battle = nextBattle;
      broadcastBattleState(room.code);
    }
    return;
  }

  if (msg.type === 'battle:ping') {
    const nextBattle = sendBattlePing(state.battle, {
      actorId: mySlot.id,
      kind: msg.kind,
      targetId: msg.targetId,
    });
    if (nextBattle !== state.battle) {
      state.battle = nextBattle;
      broadcastBattleState(room.code);
    }
    return;
  }

  if (msg.type === 'battle:cast_skill') {
    state.battle = castHeroSkill(state.battle, {
      actorId: mySlot.id,
      skillId: msg.skillId,
      targetId: msg.targetId,
    });

    if (state.battle.status !== 'ongoing') {
      stopBattleTickLoop(state);
      room.status = 'finished';
      broadcastRoomState(room.code);
      broadcastRoomList();
    }

    broadcastBattleState(room.code);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // Live Taiwan MOE Dictionary (萌典) + Chinese Union Version Bible (信望愛和合本) Verification API
  app.post('/api/verify-word', async (req, res) => {
    try {
      const body = req.body as {
        word?: string;
        poolSymbols?: string[];
        dictSettings?: DictionarySettings;
        usedWords?: string[];
        wildcardAllowance?: number;
      };

      const result = await verifyWordLive({
        rawWord: typeof body.word === 'string' ? body.word : '',
        poolSymbols: Array.isArray(body.poolSymbols) ? body.poolSymbols : [],
        dictSettings: body.dictSettings ?? { general: true, bible: true, idiom: true },
        usedWords: Array.isArray(body.usedWords) ? body.usedWords : [],
        wildcardAllowance: typeof body.wildcardAllowance === 'number' ? body.wildcardAllowance : 0,
      });

      res.json(result);
    } catch {
      res.status(500).json({
        word: '',
        valid: false,
        errors: ['辭典與聖經即時核對服務暫時忙碌，請稍後再試。'],
      });
    }
  });

  // Real-time Taiwan Traditional Chinese Zhuyin homophone word & single-char candidate API
  app.post('/api/zhuyin-candidates', async (req, res) => {
    try {
      const body = req.body as {
        syllables?: string[];
        usedWords?: string[];
        bossWeaknessSymbols?: string[];
      };
      const result = await lookupZhuyinCandidates({
        syllables: Array.isArray(body.syllables) ? body.syllables : [],
        usedWords: Array.isArray(body.usedWords) ? body.usedWords : [],
        bossWeaknessSymbols: Array.isArray(body.bossWeaknessSymbols)
          ? body.bossWeaknessSymbols
          : [],
      });
      res.json(result);
    } catch {
      res.status(500).json({ words: [], chars: [], activeCharSyllable: null });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Keep mobile & cloud-proxy WebSocket connections alive with 25s ping/pong heartbeat
  const aliveSockets = new WeakMap<WebSocket, boolean>();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveSockets.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveSockets.set(ws, false);
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, WS_HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const session: ClientSession = {
      ws,
      playerId: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: '旅人',
      titleId: 'wanderer',
      roomCode: null,
    };
    sessions.set(ws, session);

    ws.on('message', (raw) => {
      aliveSockets.set(ws, true);
      try {
        const parsed = JSON.parse(raw.toString()) as ClientWsMessage;
        handleMessage(session, parsed).catch(() => {
          sendJson(ws, { type: 'server:error', message: '處理行動時發生錯誤，請再試一次。' });
        });
      } catch {
        sendJson(ws, { type: 'server:error', message: '無效的連線封包。' });
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(session, false);
      sessions.delete(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      base: '/',
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/zhuyinbattle', express.static(distDir));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Zhuyin Travelers server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
