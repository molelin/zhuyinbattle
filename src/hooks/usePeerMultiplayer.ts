import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import type { TravelerTitleId } from '../shared/achievements.ts';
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
} from '../shared/battleEngine.ts';
import { getNextStage } from '../shared/jobs.ts';
import type {
  BattlePingKind,
  BattleState,
  DictionarySettings,
  GameRoom,
  JobId,
  RoomSlot,
  StageId,
  WordEntry,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { getEquippedLambPets } from '../utils/storage.ts';
import { verifyWordWithFallback } from '../utils/wordApiClient.ts';

const PEER_PREFIX = 'zhuyinbattle-p2p-';
const TICK_MS = 250;
const ALL_JOBS: JobId[] = ['warrior', 'scholar', 'cleric', 'hunter', 'thief', 'bard'];
const BOT_NAMES = ['電腦·亞瑟', '電腦·賽琳', '電腦·米迦勒', '電腦·羅賓', '電腦·蕾歐', '電腦·菲奧娜'];

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

type GuestToHostMsg =
  | {
      type: 'p2p:join';
      playerId: string;
      name: string;
      titleId?: TravelerTitleId;
      preferredJobId?: JobId;
    }
  | { type: 'p2p:leave'; playerId: string }
  | { type: 'p2p:select_job'; playerId: string; jobId: JobId }
  | { type: 'p2p:toggle_team'; playerId: string; team: 'red' | 'blue' }
  | { type: 'p2p:toggle_ready'; playerId: string }
  | {
      type: 'p2p:submit_word';
      playerId: string;
      verifiedWord: WordEntry;
      targetId?: string;
    }
  | { type: 'p2p:cast_skill'; playerId: string; skillId: string; targetId?: string }
  | { type: 'p2p:redraw_pool'; playerId: string }
  | { type: 'p2p:toggle_pause'; playerId: string }
  | { type: 'p2p:set_revive'; playerId: string; targetId: string | null }
  | { type: 'p2p:send_ping'; playerId: string; kind: BattlePingKind; targetId?: string };

type HostToGuestMsg =
  | { type: 'p2p:room'; room: GameRoom }
  | { type: 'p2p:battle'; battle: BattleState; myCombatantId: string | null }
  | { type: 'p2p:word_feedback'; feedback: WordSubmitFeedback }
  | { type: 'p2p:error'; message: string }
  | { type: 'p2p:closed'; message: string };

interface BotSchedule {
  nextWordAt: number;
  nextSkillAt: number;
}

function pickAvailableTeamJob(
  slots: RoomSlot[],
  team: RoomSlot['team'],
  preferred?: JobId,
  excludeSlotId?: string,
): JobId {
  const taken = new Set(
    slots
      .filter((s) => s.team === team && s.id !== excludeSlotId)
      .map((s) => s.jobId),
  );
  if (preferred && ALL_JOBS.includes(preferred) && !taken.has(preferred)) {
    return preferred;
  }
  return ALL_JOBS.find((j) => !taken.has(j)) ?? preferred ?? 'warrior';
}

function dedupeTeamJobs(slots: RoomSlot[]): RoomSlot[] {
  const usedByTeam: Record<RoomSlot['team'], Set<JobId>> = {
    party: new Set(),
    red: new Set(),
    blue: new Set(),
  };
  return slots.map((raw) => {
    const slot = { ...raw };
    const teamSet = usedByTeam[slot.team];
    if (teamSet.has(slot.jobId)) {
      slot.jobId = ALL_JOBS.find((j) => !teamSet.has(j)) ?? slot.jobId;
    }
    teamSet.add(slot.jobId);
    return slot;
  });
}

export interface PeerMultiplayerEngine {
  busy: boolean;
  room: GameRoom | null;
  battle: BattleState | null;
  myCombatantId: string | null;
  wordFeedback: WordSubmitFeedback | null;
  submittingWord: boolean;
  error: string | null;
  clearError: () => void;
  clearWordFeedback: () => void;
  createRoom: (params: {
    mode: 'coop' | 'pvp';
    stageId: StageId;
    dictSettings: DictionarySettings;
    jobId: JobId;
    roomName?: string;
  }) => void;
  joinRoom: (code: string, jobId?: JobId) => void;
  leaveRoom: () => void;
  selectJob: (jobId: JobId) => void;
  toggleTeam: (team: 'red' | 'blue') => void;
  toggleReady: () => void;
  updateSettings: (params: {
    stageId?: StageId;
    dictSettings?: DictionarySettings;
    mode?: 'coop' | 'pvp';
  }) => void;
  addBot: (jobId?: JobId, team?: 'party' | 'red' | 'blue') => void;
  setBotJob: (slotId: string, jobId: JobId) => void;
  removeBot: (slotId: string) => void;
  startRoomBattle: () => void;
  rematchBattle: () => void;
  startNextStage: () => void;
  returnToLobby: () => void;
  togglePause: () => void;
  redrawPool: () => void;
  submitWord: (word: string, targetId?: string) => void;
  castSkill: (params: { skillId: string; targetId?: string }) => void;
  setReviveTarget: (targetId: string | null) => void;
  sendPing: (kind: BattlePingKind, targetId?: string) => void;
}

export function usePeerMultiplayer(
  playerId: string,
  nickname: string,
  active: boolean,
  initialJoinCode: string | null | undefined,
  titleId: TravelerTitleId,
): PeerMultiplayerEngine {
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [myCombatantId, setMyCombatantId] = useState<string | null>(null);
  const [wordFeedback, setWordFeedback] = useState<WordSubmitFeedback | null>(null);
  const [submittingWord, setSubmittingWord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameRef = useRef(nickname);
  nameRef.current = nickname;
  const titleIdRef = useRef(titleId);
  titleIdRef.current = titleId;

  const peerRef = useRef<Peer | null>(null);
  const roleRef = useRef<'none' | 'host' | 'guest'>('none');
  const hostConnRef = useRef<DataConnection | null>(null);
  const guestConnsRef = useRef<Map<string, DataConnection>>(new Map());
  const connToPlayerIdRef = useRef<Map<DataConnection, string>>(new Map());
  const joinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const botSchedulesRef = useRef<Record<string, BotSchedule>>({});
  const autoJoinedCodeRef = useRef<string | null>(null);

  const roomRef = useRef<GameRoom | null>(null);
  roomRef.current = room;
  // IMPORTANT: On Host, battleRef MUST always hold the full unsanitized BattleState
  // (containing every bot's and guest's personal Zhuyin pool), never overwritten by
  // the sanitized React `battle` state during render.
  const battleRef = useRef<BattleState | null>(null);

  const sendToGuest = useCallback((conn: DataConnection, msg: HostToGuestMsg) => {
    if (conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient channel write error
      }
    }
  }, []);

  const broadcastRoom = useCallback(
    (nextRoom: GameRoom) => {
      roomRef.current = nextRoom;
      setRoom(nextRoom);
      const hostSlot = nextRoom.slots.find((s) => s.playerId === playerId);
      setMyCombatantId(hostSlot ? hostSlot.id : null);
      for (const conn of guestConnsRef.current.values()) {
        sendToGuest(conn, { type: 'p2p:room', room: nextRoom });
      }
    },
    [playerId, sendToGuest],
  );

  const broadcastBattle = useCallback(
    (nextBattle: BattleState, currentRoom: GameRoom) => {
      battleRef.current = nextBattle;
      const hostSlot = currentRoom.slots.find((s) => s.playerId === playerId);
      const hostCombatantId = hostSlot ? hostSlot.id : null;
      setMyCombatantId(hostCombatantId);
      setBattle(sanitizeBattleForPlayer(nextBattle, hostCombatantId));

      for (const [guestPid, conn] of guestConnsRef.current.entries()) {
        const guestSlot = currentRoom.slots.find((s) => s.playerId === guestPid);
        const guestCid = guestSlot ? guestSlot.id : null;
        sendToGuest(conn, {
          type: 'p2p:battle',
          battle: sanitizeBattleForPlayer(nextBattle, guestCid),
          myCombatantId: guestCid,
        });
      }
    },
    [playerId, sendToGuest],
  );

  const teardownPeer = useCallback(
    (notifyGuests = false) => {
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      if (openTimeoutRef.current) {
        clearTimeout(openTimeoutRef.current);
        openTimeoutRef.current = null;
      }
      if (submitUnlockTimerRef.current) {
        clearTimeout(submitUnlockTimerRef.current);
        submitUnlockTimerRef.current = null;
      }
      if (notifyGuests && roleRef.current === 'host') {
        for (const conn of guestConnsRef.current.values()) {
          sendToGuest(conn, { type: 'p2p:closed', message: '房主已離開並關閉房間。' });
          try {
            conn.close();
          } catch {
            // ignore
          }
        }
      }
      if (hostConnRef.current) {
        try {
          if (roleRef.current === 'guest' && hostConnRef.current.open) {
            hostConnRef.current.send({ type: 'p2p:leave', playerId } satisfies GuestToHostMsg);
          }
          hostConnRef.current.close();
        } catch {
          // ignore
        }
        hostConnRef.current = null;
      }
      guestConnsRef.current.clear();
      connToPlayerIdRef.current.clear();
      botSchedulesRef.current = {};

      if (peerRef.current) {
        try {
          peerRef.current.destroy();
        } catch {
          // ignore
        }
        peerRef.current = null;
      }
      roleRef.current = 'none';
      roomRef.current = null;
      battleRef.current = null;
      setBusy(false);
      setRoom(null);
      setBattle(null);
      setMyCombatantId(null);
      setWordFeedback(null);
      setSubmittingWord(false);
    },
    [playerId, sendToGuest],
  );

  // Tear down P2P connection when user leaves Multiplayer Hub or switches transport
  useEffect(() => {
    if (!active) {
      teardownPeer(true);
    }
  }, [active, teardownPeer]);

  useEffect(() => {
    return () => teardownPeer(true);
  }, [teardownPeer]);

  // ==================== HOST MESSAGE HANDLER ====================
  const handleHostIncoming = useCallback(
    (conn: DataConnection, raw: unknown) => {
      const msg = raw as GuestToHostMsg | null;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
      const curRoom = roomRef.current;
      if (!curRoom || roleRef.current !== 'host') return;

      if (msg.type === 'p2p:join') {
        const existingSlot = curRoom.slots.find((s) => s.playerId === msg.playerId);
        if (existingSlot) {
          guestConnsRef.current.set(msg.playerId, conn);
          connToPlayerIdRef.current.set(conn, msg.playerId);
          const nextRoom: GameRoom = {
            ...curRoom,
            slots: curRoom.slots.map((s) =>
              s.playerId === msg.playerId
                ? { ...s, name: (msg.name || s.name).slice(0, 14), titleId: msg.titleId, connected: true }
                : s,
            ),
          };
          broadcastRoom(nextRoom);
          if (battleRef.current) {
            sendToGuest(conn, {
              type: 'p2p:battle',
              battle: sanitizeBattleForPlayer(battleRef.current, existingSlot.id),
              myCombatantId: existingSlot.id,
            });
          }
          return;
        }

        if (curRoom.status !== 'lobby') {
          sendToGuest(conn, { type: 'p2p:error', message: '此房間已經進入戰鬥，無法中途加入。' });
          return;
        }
        if (curRoom.slots.length >= 4) {
          sendToGuest(conn, { type: 'p2p:error', message: '房間人數已滿（4/4）。' });
          return;
        }

        const team: RoomSlot['team'] =
          curRoom.mode === 'pvp'
            ? curRoom.slots.filter((s) => s.team === 'red').length <=
              curRoom.slots.filter((s) => s.team === 'blue').length
              ? 'red'
              : 'blue'
            : 'party';
        const jobId = pickAvailableTeamJob(curRoom.slots, team, msg.preferredJobId);
        const newSlot: RoomSlot = {
          id: `slot_${msg.playerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}`,
          playerId: msg.playerId,
          name: (msg.name || '旅人').trim().slice(0, 14) || '旅人',
          titleId: msg.titleId,
          isBot: false,
          jobId,
          team,
          ready: false,
          connected: true,
        };

        guestConnsRef.current.set(msg.playerId, conn);
        connToPlayerIdRef.current.set(conn, msg.playerId);
        broadcastRoom({ ...curRoom, slots: [...curRoom.slots, newSlot] });
        return;
      }

      if (msg.type === 'p2p:leave') {
        guestConnsRef.current.delete(msg.playerId);
        connToPlayerIdRef.current.delete(conn);
        if (curRoom.status === 'lobby') {
          const nextSlots = curRoom.slots.filter((s) => s.playerId !== msg.playerId);
          broadcastRoom({ ...curRoom, slots: nextSlots });
        } else {
          // Keep slot during active battle so combatants stay aligned and guest can reconnect
          const nextSlots = curRoom.slots.map((s) =>
            s.playerId === msg.playerId ? { ...s, connected: false } : s,
          );
          broadcastRoom({ ...curRoom, slots: nextSlots });
        }
        return;
      }

      const actorSlot = curRoom.slots.find((s) => s.playerId === msg.playerId);
      if (!actorSlot) return;

      if (curRoom.status === 'lobby') {
        if (msg.type === 'p2p:select_job') {
          const taken = curRoom.slots.some(
            (s) => s.id !== actorSlot.id && s.team === actorSlot.team && s.jobId === msg.jobId,
          );
          if (taken) {
            sendToGuest(conn, { type: 'p2p:error', message: '隊友已選擇此職業，同隊不可重複。' });
            return;
          }
          broadcastRoom({
            ...curRoom,
            slots: curRoom.slots.map((s) => (s.id === actorSlot.id ? { ...s, jobId: msg.jobId } : s)),
          });
          return;
        }
        if (msg.type === 'p2p:toggle_team' && curRoom.mode === 'pvp') {
          const count = curRoom.slots.filter((s) => s.team === msg.team && s.id !== actorSlot.id).length;
          if (count >= 2) {
            sendToGuest(conn, { type: 'p2p:error', message: '該隊已滿（最多 2 人）。' });
            return;
          }
          const nextJob = pickAvailableTeamJob(curRoom.slots, msg.team, actorSlot.jobId, actorSlot.id);
          broadcastRoom({
            ...curRoom,
            slots: curRoom.slots.map((s) =>
              s.id === actorSlot.id ? { ...s, team: msg.team, jobId: nextJob } : s,
            ),
          });
          return;
        }
        if (msg.type === 'p2p:toggle_ready') {
          broadcastRoom({
            ...curRoom,
            slots: curRoom.slots.map((s) => (s.id === actorSlot.id ? { ...s, ready: !s.ready } : s)),
          });
          return;
        }
        return;
      }

      // Battle commands from guest
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.status !== 'ongoing') return;

      if (msg.type === 'p2p:toggle_pause') {
        const nextBattle = toggleBattlePause(curBattle, actorSlot.name);
        broadcastBattle(nextBattle, curRoom);
        return;
      }
      if (curBattle.paused) return;

      if (msg.type === 'p2p:redraw_pool') {
        const nextBattle = redrawPersonalPool(curBattle, actorSlot.id);
        broadcastBattle(nextBattle, curRoom);
        return;
      }
      if (msg.type === 'p2p:set_revive') {
        const nextBattle = setReviveTarget(curBattle, actorSlot.id, msg.targetId);
        if (nextBattle !== curBattle) {
          broadcastBattle(nextBattle, curRoom);
        }
        return;
      }
      if (msg.type === 'p2p:send_ping') {
        const nextBattle = sendBattlePing(curBattle, {
          actorId: actorSlot.id,
          kind: msg.kind,
          targetId: msg.targetId,
        });
        if (nextBattle !== curBattle) {
          broadcastBattle(nextBattle, curRoom);
        }
        return;
      }
      if (msg.type === 'p2p:cast_skill') {
        const nextBattle = castHeroSkill(curBattle, {
          actorId: actorSlot.id,
          skillId: msg.skillId,
          targetId: msg.targetId,
        });
        if (nextBattle.status !== 'ongoing') {
          const finishedRoom: GameRoom = { ...curRoom, status: 'finished' };
          broadcastRoom(finishedRoom);
          broadcastBattle(nextBattle, finishedRoom);
        } else {
          broadcastBattle(nextBattle, curRoom);
        }
        return;
      }
      if (msg.type === 'p2p:submit_word') {
        const res = submitHeroWord(curBattle, {
          actorId: actorSlot.id,
          verifiedWord: msg.verifiedWord,
          targetId: msg.targetId,
        });
        sendToGuest(conn, { type: 'p2p:word_feedback', feedback: res.feedback });
        if (res.battle.status !== 'ongoing') {
          const finishedRoom: GameRoom = { ...curRoom, status: 'finished' };
          broadcastRoom(finishedRoom);
          broadcastBattle(res.battle, finishedRoom);
        } else {
          broadcastBattle(res.battle, curRoom);
        }
      }
    },
    [broadcastRoom, broadcastBattle, sendToGuest],
  );

  // ==================== HOST 250ms BATTLE TICK LOOP ====================
  useEffect(() => {
    if (!active || roleRef.current !== 'host' || !battle || battle.status !== 'ongoing') {
      return;
    }

    const now = Date.now();
    const initialSource = battleRef.current ?? battle;
    let botOrder = 0;
    for (const c of initialSource.combatants) {
      if (c.isBot && !c.isMonster && !botSchedulesRef.current[c.id]) {
        botSchedulesRef.current[c.id] = {
          nextWordAt: now + 1500 + botOrder * 1100 + Math.random() * 900,
          nextSkillAt: now + 2600 + botOrder * 900 + Math.random() * 1000,
        };
        botOrder += 1;
      }
    }

    const timer = setInterval(() => {
      const curRoom = roomRef.current;
      const curBattle = battleRef.current;
      if (!curRoom || !curBattle || curBattle.status !== 'ongoing' || curBattle.paused) return;

      let next = advanceBattleTick(curBattle, TICK_MS);
      const tickNow = Date.now();

      if (next.status === 'ongoing') {
        next = syncBotReviveChannels(next);
        for (const c of next.combatants) {
          if (!c.isBot || c.isMonster || !c.alive) continue;
          if (isRevivingTeammate(next, c.id)) continue;
          const sched = botSchedulesRef.current[c.id] ?? {
            nextWordAt: tickNow + 1800,
            nextSkillAt: tickNow + 2600,
          };
          botSchedulesRef.current[c.id] = sched;

          if (tickNow >= sched.nextWordAt) {
            const wordAction = pickBotWordToSubmit(next, c.id);
            if (wordAction) {
              const res = submitHeroWord(next, wordAction);
              next = res.battle;
              sched.nextWordAt = tickNow + 3800 + Math.random() * 2600;
            } else {
              next = redrawPersonalPool(next, c.id);
              sched.nextWordAt = tickNow + 1200;
            }
          }

          if (next.status === 'ongoing' && tickNow >= sched.nextSkillAt) {
            const skillAction = pickBotSkillToCast(next, c.id);
            if (skillAction) {
              next = castHeroSkill(next, skillAction);
              sched.nextSkillAt = tickNow + 3000 + Math.random() * 2000;
            } else {
              sched.nextSkillAt = tickNow + 1200;
            }
          }
        }
      }

      if (next.status !== 'ongoing') {
        const finishedRoom: GameRoom = { ...curRoom, status: 'finished' };
        broadcastRoom(finishedRoom);
        broadcastBattle(next, finishedRoom);
      } else {
        broadcastBattle(next, curRoom);
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [active, battle?.id, battle?.status, broadcastRoom, broadcastBattle]);

  // ==================== CREATE ROOM (HOST) ====================
  const createRoom = useCallback(
    (params: {
      mode: 'coop' | 'pvp';
      stageId: StageId;
      dictSettings: DictionarySettings;
      jobId: JobId;
      roomName?: string;
    }) => {
      teardownPeer(false);
      setError(null);
      setBusy(true);

      const attemptOpen = (retriesLeft: number) => {
        if (openTimeoutRef.current) {
          clearTimeout(openTimeoutRef.current);
        }
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const peer = new Peer(`${PEER_PREFIX}${code}`, PEER_OPTIONS);
        peerRef.current = peer;

        openTimeoutRef.current = setTimeout(() => {
          if (roleRef.current !== 'host') {
            teardownPeer(false);
            setError('建立 P2P 房間逾時（信令伺服器無回應），請重試或切換上方「雲端大廳 (Firebase)」。');
          }
        }, 10_000);

        peer.on('open', () => {
          if (openTimeoutRef.current) {
            clearTimeout(openTimeoutRef.current);
            openTimeoutRef.current = null;
          }
          roleRef.current = 'host';
          setBusy(false);
          const displayName = (nameRef.current || '旅人').trim().slice(0, 14) || '旅人';
          const hostSlot: RoomSlot = {
            id: `slot_${playerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}`,
            playerId,
            name: displayName,
            titleId: titleIdRef.current,
            isBot: false,
            jobId: params.jobId,
            team: params.mode === 'pvp' ? 'red' : 'party',
            ready: true,
            connected: true,
          };
          const newRoom: GameRoom = {
            code,
            name: params.roomName?.trim() || `${displayName}的直連房`,
            mode: params.mode,
            stageId: params.stageId,
            dictSettings: params.dictSettings,
            hostPlayerId: playerId,
            slots: [hostSlot],
            status: 'lobby',
          };
          broadcastRoom(newRoom);
        });

        peer.on('connection', (conn) => {
          conn.on('data', (data) => handleHostIncoming(conn, data));
          conn.on('close', () => {
            const pid = connToPlayerIdRef.current.get(conn);
            connToPlayerIdRef.current.delete(conn);
            if (!pid) return;
            if (guestConnsRef.current.get(pid) === conn) {
              guestConnsRef.current.delete(pid);
            }
            const cur = roomRef.current;
            if (!cur) return;
            if (cur.status === 'lobby') {
              broadcastRoom({ ...cur, slots: cur.slots.filter((s) => s.playerId !== pid) });
            } else {
              const nextRoom: GameRoom = {
                ...cur,
                slots: cur.slots.map((s) => (s.playerId === pid ? { ...s, connected: false } : s)),
              };
              broadcastRoom(nextRoom);
              const departedSlot = cur.slots.find((s) => s.playerId === pid);
              const curBattle = battleRef.current;
              if (departedSlot && curBattle && curBattle.status === 'ongoing') {
                const cleared = setReviveTarget(curBattle, departedSlot.id, null);
                if (cleared !== curBattle) {
                  broadcastBattle(cleared, nextRoom);
                }
              }
            }
          });
        });

        peer.on('error', (err) => {
          if (err.type === 'unavailable-id' && retriesLeft > 0) {
            try {
              peer.destroy();
            } catch {
              // ignore
            }
            attemptOpen(retriesLeft - 1);
            return;
          }
          setBusy(false);
          if (roleRef.current !== 'host') {
            setError('建立 P2P 房間失敗（可能受限於網路防火牆），請重試或切換上方「雲端大廳 (Firebase)」。');
          }
        });
      };

      attemptOpen(6);
    },
    [playerId, teardownPeer, broadcastRoom, handleHostIncoming],
  );

  // ==================== JOIN ROOM (GUEST) ====================
  const joinRoom = useCallback(
    (rawCode: string, preferredJobId?: JobId) => {
      const code = rawCode.replace(/\D/g, '').slice(0, 6);
      if (code.length < 4) {
        setError('請輸入 4 位數房號。');
        return;
      }

      teardownPeer(false);
      setError(null);
      setBusy(true);

      const peer = new Peer(PEER_OPTIONS);
      peerRef.current = peer;
      roleRef.current = 'guest';

      joinTimeoutRef.current = setTimeout(() => {
        if (!roomRef.current) {
          teardownPeer(false);
          setError(`找不到 P2P 房號 #${code} 或連線逾時（若對方在雲端大廳開房，請切換上方「雲端大廳 (Firebase)」）。`);
        }
      }, 9500);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
        hostConnRef.current = conn;

        conn.on('open', () => {
          const displayName = (nameRef.current || '旅人').trim().slice(0, 14) || '旅人';
          conn.send({
            type: 'p2p:join',
            playerId,
            name: displayName,
            titleId: titleIdRef.current,
            preferredJobId,
          } satisfies GuestToHostMsg);
        });

        conn.on('data', (raw) => {
          const msg = raw as HostToGuestMsg | null;
          if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

          if (msg.type === 'p2p:room') {
            if (joinTimeoutRef.current) {
              clearTimeout(joinTimeoutRef.current);
              joinTimeoutRef.current = null;
            }
            setBusy(false);
            setError(null);
            roomRef.current = msg.room;
            setRoom(msg.room);
            const mySlot = msg.room.slots.find((s) => s.playerId === playerId);
            setMyCombatantId(mySlot ? mySlot.id : null);
            if (msg.room.status === 'lobby') {
              battleRef.current = null;
              setBattle(null);
              setWordFeedback(null);
              if (submitUnlockTimerRef.current) {
                clearTimeout(submitUnlockTimerRef.current);
                submitUnlockTimerRef.current = null;
              }
              setSubmittingWord(false);
            }
          } else if (msg.type === 'p2p:battle') {
            battleRef.current = msg.battle;
            setBattle((prev) => {
              if (prev && prev.id !== msg.battle.id) {
                setWordFeedback(null);
              }
              return msg.battle;
            });
            setMyCombatantId(msg.myCombatantId);
            if (msg.battle.status !== 'ongoing' || msg.battle.paused) {
              if (submitUnlockTimerRef.current) {
                clearTimeout(submitUnlockTimerRef.current);
                submitUnlockTimerRef.current = null;
              }
              setSubmittingWord(false);
            }
          } else if (msg.type === 'p2p:word_feedback') {
            if (submitUnlockTimerRef.current) {
              clearTimeout(submitUnlockTimerRef.current);
              submitUnlockTimerRef.current = null;
            }
            setSubmittingWord(false);
            if (!msg.feedback.ok) sound.playError();
            setWordFeedback(msg.feedback);
          } else if (msg.type === 'p2p:error') {
            if (submitUnlockTimerRef.current) {
              clearTimeout(submitUnlockTimerRef.current);
              submitUnlockTimerRef.current = null;
            }
            setBusy(false);
            setSubmittingWord(false);
            setError(msg.message);
          } else if (msg.type === 'p2p:closed') {
            teardownPeer(false);
            setError(msg.message);
          }
        });

        conn.on('close', () => {
          if (roleRef.current === 'guest' && roomRef.current) {
            teardownPeer(false);
            setError('與房主的直連連線已中斷。');
          }
        });

        conn.on('error', () => {
          teardownPeer(false);
          setError(`無法連線到房號 #${code}，請確認房號正確或切換至「雲端大廳 (Firebase)」。`);
        });
      });

      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') {
          teardownPeer(false);
          setError(`找不到 P2P 房號 #${code}（可能已關閉或位於「雲端大廳 Firebase」模式）。`);
        } else {
          teardownPeer(false);
          setError('P2P 直連伺服器暫時無法回應，請重試或切換至「雲端大廳 (Firebase)」。');
        }
      });
    },
    [playerId, teardownPeer],
  );

  // Auto-join from QR ?room=XXXX when P2P mode is active
  useEffect(() => {
    if (!active || room || !initialJoinCode) return;
    const cleaned = initialJoinCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length < 4 || autoJoinedCodeRef.current === cleaned) return;
    autoJoinedCodeRef.current = cleaned;
    joinRoom(cleaned);
  }, [active, room, initialJoinCode, joinRoom]);

  // ==================== SHARED CLIENT ACTIONS ====================
  const sendGuest = useCallback((msg: GuestToHostMsg) => {
    const conn = hostConnRef.current;
    if (conn && conn.open) {
      conn.send(msg);
    }
  }, []);

  const leaveRoom = useCallback(() => {
    teardownPeer(true);
  }, [teardownPeer]);

  const selectJob = useCallback(
    (jobId: JobId) => {
      if (roleRef.current === 'guest') {
        sendGuest({ type: 'p2p:select_job', playerId, jobId });
        return;
      }
      const cur = roomRef.current;
      if (!cur || cur.status !== 'lobby') return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;
      const taken = cur.slots.some(
        (s) => s.id !== mySlot.id && s.team === mySlot.team && s.jobId === jobId,
      );
      if (taken) return;
      broadcastRoom({
        ...cur,
        slots: cur.slots.map((s) => (s.id === mySlot.id ? { ...s, jobId } : s)),
      });
    },
    [playerId, sendGuest, broadcastRoom],
  );

  const toggleTeam = useCallback(
    (team: 'red' | 'blue') => {
      if (roleRef.current === 'guest') {
        sendGuest({ type: 'p2p:toggle_team', playerId, team });
        return;
      }
      const cur = roomRef.current;
      if (!cur || cur.status !== 'lobby' || cur.mode !== 'pvp') return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;
      if (cur.slots.filter((s) => s.team === team && s.id !== mySlot.id).length >= 2) return;
      const nextJob = pickAvailableTeamJob(cur.slots, team, mySlot.jobId, mySlot.id);
      broadcastRoom({
        ...cur,
        slots: cur.slots.map((s) => (s.id === mySlot.id ? { ...s, team, jobId: nextJob } : s)),
      });
    },
    [playerId, sendGuest, broadcastRoom],
  );

  const toggleReady = useCallback(() => {
    if (roleRef.current === 'guest') {
      sendGuest({ type: 'p2p:toggle_ready', playerId });
    }
  }, [playerId, sendGuest]);

  const updateSettings = useCallback(
    (params: { stageId?: StageId; dictSettings?: DictionarySettings; mode?: 'coop' | 'pvp' }) => {
      const cur = roomRef.current;
      if (!cur || roleRef.current !== 'host' || cur.status !== 'lobby') return;
      const nextMode = params.mode ?? cur.mode;
      const nextStage = params.stageId ?? cur.stageId;
      const nextDict = params.dictSettings ?? cur.dictSettings;
      if (!nextDict.general && !nextDict.bible && !nextDict.idiom) return;
      let nextSlots = cur.slots;
      if (nextMode !== cur.mode) {
        nextSlots = dedupeTeamJobs(
          cur.slots.map((slot, idx) => ({
            ...slot,
            team: nextMode === 'pvp' ? (idx % 2 === 0 ? 'red' : 'blue') : 'party',
          })),
        );
      }
      broadcastRoom({ ...cur, mode: nextMode, stageId: nextStage, dictSettings: nextDict, slots: nextSlots });
    },
    [broadcastRoom],
  );

  const addBot = useCallback(
    (jobId?: JobId, team?: 'party' | 'red' | 'blue') => {
      const cur = roomRef.current;
      if (!cur || roleRef.current !== 'host' || cur.status !== 'lobby' || cur.slots.length >= 4) return;
      const targetTeam: RoomSlot['team'] =
        cur.mode === 'pvp'
          ? team === 'red' || team === 'blue'
            ? team
            : cur.slots.filter((s) => s.team === 'red').length <=
                cur.slots.filter((s) => s.team === 'blue').length
              ? 'red'
              : 'blue'
          : 'party';
      if (cur.mode === 'pvp' && cur.slots.filter((s) => s.team === targetTeam).length >= 2) return;
      const botIdx = cur.slots.filter((s) => s.isBot).length;
      const botId = `bot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const botSlot: RoomSlot = {
        id: botId,
        playerId: botId,
        name: BOT_NAMES[botIdx % BOT_NAMES.length],
        isBot: true,
        jobId: pickAvailableTeamJob(cur.slots, targetTeam, jobId),
        team: targetTeam,
        ready: true,
        connected: true,
      };
      broadcastRoom({ ...cur, slots: [...cur.slots, botSlot] });
    },
    [broadcastRoom],
  );

  const setBotJob = useCallback(
    (slotId: string, jobId: JobId) => {
      const cur = roomRef.current;
      if (!cur || roleRef.current !== 'host' || cur.status !== 'lobby') return;
      const target = cur.slots.find((s) => s.id === slotId && s.isBot);
      if (!target) return;
      if (cur.slots.some((s) => s.id !== slotId && s.team === target.team && s.jobId === jobId)) return;
      broadcastRoom({
        ...cur,
        slots: cur.slots.map((s) => (s.id === slotId ? { ...s, jobId } : s)),
      });
    },
    [broadcastRoom],
  );

  const removeBot = useCallback(
    (slotId: string) => {
      const cur = roomRef.current;
      if (!cur || roleRef.current !== 'host' || cur.status !== 'lobby') return;
      const nextSlots = cur.slots.filter((s) => !(s.id === slotId && s.isBot));
      if (nextSlots.length === 0) return;
      broadcastRoom({ ...cur, slots: nextSlots });
    },
    [broadcastRoom],
  );

  const launchStage = useCallback(
    (stageOverride?: StageId) => {
      const cur = roomRef.current;
      if (!cur || roleRef.current !== 'host') return;
      if (cur.mode === 'pvp') {
        const r = cur.slots.filter((s) => s.team === 'red').length;
        const b = cur.slots.filter((s) => s.team === 'blue').length;
        if (r === 0 || b === 0) {
          setError('競技對戰需要紅隊與藍隊各至少 1 位旅人（可加入電腦對手）。');
          return;
        }
      }
      botSchedulesRef.current = {};
      const nextStage = stageOverride ?? cur.stageId;
      const startedRoom: GameRoom = { ...cur, stageId: nextStage, status: 'battle' };
      const initialBattle = createInitialBattleState({
        mode: startedRoom.mode,
        stageId: nextStage,
        dictSettings: startedRoom.dictSettings,
        slots: startedRoom.slots,
        lambPets: startedRoom.mode === 'coop' ? getEquippedLambPets() : undefined,
      });
      setWordFeedback(null);
      broadcastRoom(startedRoom);
      broadcastBattle(initialBattle, startedRoom);
    },
    [broadcastRoom, broadcastBattle],
  );

  const startRoomBattle = useCallback(() => launchStage(), [launchStage]);

  const rematchBattle = useCallback(() => {
    const cur = roomRef.current;
    if (!cur || roleRef.current !== 'host') return;
    launchStage(cur.stageId);
  }, [launchStage]);

  const startNextStage = useCallback(() => {
    const cur = roomRef.current;
    if (!cur || roleRef.current !== 'host') return;
    const next = getNextStage(cur.stageId);
    if (next) launchStage(next.id);
  }, [launchStage]);

  const returnToLobby = useCallback(() => {
    const cur = roomRef.current;
    if (!cur || roleRef.current !== 'host') return;
    botSchedulesRef.current = {};
    battleRef.current = null;
    setBattle(null);
    setWordFeedback(null);
    broadcastRoom({
      ...cur,
      status: 'lobby',
      slots: cur.slots.map((s) => ({ ...s, ready: s.isBot || s.playerId === cur.hostPlayerId })),
    });
  }, [broadcastRoom]);

  const togglePause = useCallback(() => {
    if (roleRef.current === 'guest') {
      sendGuest({ type: 'p2p:toggle_pause', playerId });
      return;
    }
    const cur = roomRef.current;
    const curB = battleRef.current;
    if (!cur || !curB || curB.status !== 'ongoing') return;
    const mySlot = cur.slots.find((s) => s.playerId === playerId);
    broadcastBattle(toggleBattlePause(curB, mySlot?.name || '旅人'), cur);
  }, [playerId, sendGuest, broadcastBattle]);

  const redrawPool = useCallback(() => {
    if (roleRef.current === 'guest') {
      sendGuest({ type: 'p2p:redraw_pool', playerId });
      return;
    }
    const cur = roomRef.current;
    const curB = battleRef.current;
    if (!cur || !curB || curB.status !== 'ongoing' || curB.paused) return;
    const mySlot = cur.slots.find((s) => s.playerId === playerId);
    if (!mySlot) return;
    broadcastBattle(redrawPersonalPool(curB, mySlot.id), cur);
  }, [playerId, sendGuest, broadcastBattle]);

  const castSkill = useCallback(
    (params: { skillId: string; targetId?: string }) => {
      if (roleRef.current === 'guest') {
        sendGuest({ type: 'p2p:cast_skill', playerId, skillId: params.skillId, targetId: params.targetId });
        return;
      }
      const cur = roomRef.current;
      const curB = battleRef.current;
      if (!cur || !curB || curB.status !== 'ongoing' || curB.paused) return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;
      const next = castHeroSkill(curB, { actorId: mySlot.id, skillId: params.skillId, targetId: params.targetId });
      if (next.status !== 'ongoing') {
        const finished: GameRoom = { ...cur, status: 'finished' };
        broadcastRoom(finished);
        broadcastBattle(next, finished);
      } else {
        broadcastBattle(next, cur);
      }
    },
    [playerId, sendGuest, broadcastRoom, broadcastBattle],
  );

  const setReviveChannel = useCallback(
    (targetId: string | null) => {
      if (roleRef.current === 'guest') {
        sendGuest({ type: 'p2p:set_revive', playerId, targetId });
        return;
      }
      const cur = roomRef.current;
      const curB = battleRef.current;
      if (!cur || !curB || curB.status !== 'ongoing' || curB.paused) return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;
      const next = setReviveTarget(curB, mySlot.id, targetId);
      if (next !== curB) {
        broadcastBattle(next, cur);
      }
    },
    [playerId, sendGuest, broadcastBattle],
  );

  const sendPing = useCallback(
    (kind: BattlePingKind, targetId?: string) => {
      if (roleRef.current === 'guest') {
        sendGuest({ type: 'p2p:send_ping', playerId, kind, targetId });
        return;
      }
      const cur = roomRef.current;
      const curB = battleRef.current;
      if (!cur || !curB || curB.status !== 'ongoing' || curB.paused) return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;
      const next = sendBattlePing(curB, { actorId: mySlot.id, kind, targetId });
      if (next !== curB) {
        broadcastBattle(next, cur);
      }
    },
    [playerId, sendGuest, broadcastBattle],
  );

  const submitWord = useCallback(
    (rawWord: string, targetId?: string) => {
      const cur = roomRef.current;
      const curB = battleRef.current;
      if (!cur || !curB || curB.status !== 'ongoing' || curB.paused) return;
      const mySlot = cur.slots.find((s) => s.playerId === playerId);
      if (!mySlot) return;

      const myPool = getEffectivePoolForVerification(
        curB.poolsByCombatantId[mySlot.id] ?? [],
        curB.bossMechanic,
      );
      const poolSymbols = myPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol);
      const wildcardCount = myPool.filter((t) => t.kind === 'wildcard').length;

      setSubmittingWord(true);
      void (async () => {
        try {
          const check = await verifyWordWithFallback({
            word: rawWord,
            poolSymbols,
            dictSettings: curB.dictSettings,
            usedWords: curB.usedWords,
            wildcardAllowance: wildcardCount,
          });
          if (!check.valid) {
            sound.playError();
            setWordFeedback({
              id: `err_${Date.now().toString(36)}`,
              ok: false,
              actorId: mySlot.id,
              actorName: mySlot.name,
              word: check.word || rawWord,
              message: check.errors[0] || '詞彙未通過教育部辭典／和合本聖經檢核。',
              energyGain: 0,
              unlockedSymbol: null,
              hitWeakness: false,
              shieldsBroken: 0,
              triggeredBreak: false,
              timestamp: Date.now(),
            });
            setSubmittingWord(false);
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

          if (roleRef.current === 'guest') {
            sendGuest({ type: 'p2p:submit_word', playerId, verifiedWord, targetId });
            if (submitUnlockTimerRef.current) {
              clearTimeout(submitUnlockTimerRef.current);
            }
            submitUnlockTimerRef.current = setTimeout(() => {
              submitUnlockTimerRef.current = null;
              setSubmittingWord(false);
            }, 1800);
            return;
          }

          const latestB = battleRef.current;
          const latestR = roomRef.current;
          if (!latestB || !latestR) {
            setSubmittingWord(false);
            return;
          }
          const res = submitHeroWord(latestB, { actorId: mySlot.id, verifiedWord, targetId });
          setWordFeedback(res.feedback);
          setSubmittingWord(false);
          if (res.battle.status !== 'ongoing') {
            const finished: GameRoom = { ...latestR, status: 'finished' };
            broadcastRoom(finished);
            broadcastBattle(res.battle, finished);
          } else {
            broadcastBattle(res.battle, latestR);
          }
        } catch {
          setSubmittingWord(false);
        }
      })();
    },
    [playerId, sendGuest, broadcastRoom, broadcastBattle],
  );

  return {
    busy,
    room,
    battle,
    myCombatantId,
    wordFeedback,
    submittingWord,
    error,
    clearError: useCallback(() => setError(null), []),
    clearWordFeedback: useCallback(() => setWordFeedback(null), []),
    createRoom,
    joinRoom,
    leaveRoom,
    selectJob,
    toggleTeam,
    toggleReady,
    updateSettings,
    addBot,
    setBotJob,
    removeBot,
    startRoomBattle,
    rematchBattle,
    startNextStage,
    returnToLobby,
    togglePause,
    redrawPool,
    submitWord,
    castSkill,
    setReviveTarget: setReviveChannel,
    sendPing,
  };
}
