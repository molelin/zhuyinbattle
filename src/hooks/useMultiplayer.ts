import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  formatAuthErrorMessage,
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
  signInAnonymouslyFirebase,
  signInWithGoogle,
  signOutFirebase,
} from '../firebase.ts';
import { usePeerMultiplayer } from './usePeerMultiplayer.ts';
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
  PublicRoomSummary,
  RoomSlot,
  StageId,
  WordEntry,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';
import { getEquippedLambPets } from '../utils/storage.ts';
import { verifyWordWithFallback } from '../utils/wordApiClient.ts';

const TICK_MS = 250;
const HOST_DRIFT_SYNC_MS = 4000;
const ALL_JOBS: JobId[] = ['warrior', 'scholar', 'cleric', 'hunter', 'thief', 'bard'];
const BOT_NAMES = ['電腦·亞瑟', '電腦·賽琳', '電腦·米迦勒', '電腦·羅賓', '電腦·蕾歐', '電腦·菲奧娜'];

type RoomDocStatus = 'lobby' | 'battle' | 'finished' | 'closed';

interface FirestoreRoomDoc {
  code: string;
  name: string;
  mode: 'coop' | 'pvp';
  stageId: StageId;
  dictSettings: DictionarySettings;
  hostUid: string;
  memberUids: string[];
  slots: RoomSlot[];
  status: RoomDocStatus;
  isPublic: boolean;
  battle: BattleState | null;
  lastWordFeedback: WordSubmitFeedback | null;
  stateVersion: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

type ActionType =
  | 'select_job'
  | 'toggle_team'
  | 'toggle_ready'
  | 'submit_word'
  | 'cast_skill'
  | 'redraw_pool'
  | 'toggle_pause'
  | 'set_revive'
  | 'send_ping';

interface FirestoreRoomActionDoc {
  id: string;
  roomCode: string;
  actorUid: string;
  type: ActionType;
  payload: {
    jobId?: JobId;
    team?: 'red' | 'blue';
    word?: string;
    verifiedWord?: WordEntry;
    targetId?: string;
    skillId?: string;
    pingKind?: BattlePingKind;
  };
  createdAt?: unknown;
}

interface BotSchedule {
  nextWordAt: number;
  nextSkillAt: number;
}

export type MultiplayerTransport = 'p2p' | 'firebase';

export interface AuthUserSummary {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
}

export interface MultiplayerApi {
  transport: MultiplayerTransport;
  setTransport: (next: MultiplayerTransport) => void;
  p2pBusy: boolean;
  authReady: boolean;
  authUser: AuthUserSummary | null;
  signingIn: boolean;
  signIn: () => Promise<void>;
  signInAnonymous: () => Promise<void>;
  signOut: () => Promise<void>;
  effectivePlayerId: string;
  connected: boolean;
  serverUnavailable: boolean;
  publicRooms: PublicRoomSummary[];
  room: GameRoom | null;
  battle: BattleState | null;
  myCombatantId: string | null;
  wordFeedback: WordSubmitFeedback | null;
  submittingWord: boolean;
  error: string | null;
  clearError: () => void;
  clearWordFeedback: () => void;
  retryConnection: () => void;
  refreshRooms: () => void;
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

/** Recursively strip undefined properties so Firestore never throws Unsupported field value: undefined */
function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stripUndefinedDeep(item))) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as T;
}

function sanitizeDisplayName(raw: string, fallback = '旅人'): string {
  const cleaned = raw.trim().slice(0, 24);
  return cleaned || fallback;
}

function sanitizeSlotForFirestore(slot: RoomSlot): RoomSlot {
  const clean: RoomSlot = {
    id: slot.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'slot_1',
    playerId: (slot.playerId ?? slot.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'player_1',
    name: sanitizeDisplayName(slot.name),
    isBot: Boolean(slot.isBot),
    jobId: ALL_JOBS.includes(slot.jobId) ? slot.jobId : 'warrior',
    team: slot.team === 'red' || slot.team === 'blue' ? slot.team : 'party',
    ready: Boolean(slot.ready),
    connected: Boolean(slot.connected),
  };
  if (slot.titleId && typeof slot.titleId === 'string') {
    clean.titleId = slot.titleId.slice(0, 40) as TravelerTitleId;
  }
  return clean;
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
    return sanitizeSlotForFirestore(slot);
  });
}

function toGameRoom(docData: FirestoreRoomDoc): GameRoom {
  return {
    code: docData.code,
    name: docData.name,
    mode: docData.mode,
    stageId: docData.stageId,
    dictSettings: docData.dictSettings,
    hostPlayerId: docData.hostUid,
    slots: docData.slots,
    status: docData.status === 'closed' ? 'finished' : docData.status,
  };
}

function toPublicSummary(docData: FirestoreRoomDoc): PublicRoomSummary | null {
  if (!docData.isPublic || docData.status === 'closed') return null;
  const playerCount = docData.slots.filter((s) => !s.isBot).length;
  const botCount = docData.slots.filter((s) => s.isBot).length;
  if (playerCount === 0) return null;
  return {
    code: docData.code,
    name: docData.name,
    mode: docData.mode,
    stageId: docData.stageId,
    dictSettings: docData.dictSettings,
    playerCount,
    botCount,
    maxPlayers: 4,
    status: docData.status,
  };
}

function mapFirebaseUser(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    isAnonymous: user.isAnonymous,
  };
}

function getInitialTransportFromUrl(): MultiplayerTransport {
  if (typeof window === 'undefined') return 'p2p';
  try {
    const conn = new URLSearchParams(window.location.search).get('conn');
    if (conn === 'cloud' || conn === 'firebase') return 'firebase';
  } catch {
    // ignore
  }
  return 'p2p';
}

function makeActionId(uid: string): string {
  const suffix = Math.random().toString(36).slice(2, 8);
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u';
  return `act_${Date.now().toString(36)}_${cleanUid}_${suffix}`;
}

export function useMultiplayer(
  playerId: string,
  nickname: string,
  active: boolean,
  initialJoinCode?: string | null,
  titleId: TravelerTitleId = 'wanderer',
): MultiplayerApi {
  const [transport, setTransportState] = useState<MultiplayerTransport>(getInitialTransportFromUrl);
  const firebaseActive = active && transport === 'firebase';
  const p2pActive = active && transport === 'p2p';

  const peerMp = usePeerMultiplayer(
    playerId,
    nickname,
    p2pActive,
    p2pActive ? initialJoinCode : null,
    titleId,
  );

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [serverUnavailable, setServerUnavailable] = useState(false);

  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomDoc, setRoomDoc] = useState<FirestoreRoomDoc | null>(null);
  const [localBattle, setLocalBattle] = useState<BattleState | null>(null);
  const [wordFeedback, setWordFeedback] = useState<WordSubmitFeedback | null>(null);
  const [submittingWord, setSubmittingWord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameRef = useRef(nickname);
  nameRef.current = nickname;
  const titleIdRef = useRef(titleId);
  titleIdRef.current = titleId;

  const roomDocRef = useRef<FirestoreRoomDoc | null>(null);
  roomDocRef.current = roomDoc;
  const localBattleRef = useRef<BattleState | null>(null);
  localBattleRef.current = localBattle;

  const lastAppliedVersionRef = useRef(-1);
  const lastFeedbackIdRef = useRef<string | null>(null);
  const processedActionIdsRef = useRef<Set<string>>(new Set());
  const pendingActionsRef = useRef<FirestoreRoomActionDoc[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushingActionsRef = useRef(false);
  const hostWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const hostPendingMutatorsRef = useRef(0);
  const submitUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const botSchedulesRef = useRef<Record<string, BotSchedule>>({});
  const lastHostSyncAtRef = useRef(0);
  const autoJoinedCodeRef = useRef<string | null>(null);

  const uid = authUser?.uid ?? null;
  const effectivePlayerId = transport === 'firebase' ? (uid ?? playerId) : playerId;
  const isVerifiedSignedIn = Boolean(
    authReady && authUser && (authUser.emailVerified || authUser.isAnonymous),
  );
  const firebaseConnected = isVerifiedSignedIn && !serverUnavailable;

  const room = roomDoc && roomDoc.status !== 'closed' ? toGameRoom(roomDoc) : null;
  const mySlot = room && uid ? room.slots.find((s) => s.playerId === uid) ?? null : null;
  const myCombatantId = mySlot ? mySlot.id : null;
  const isHost = Boolean(roomDoc && uid && roomDoc.hostUid === uid);

  // ==================== 1. FIREBASE AUTH LISTENER ====================
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(mapFirebaseUser(user));
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signIn = useCallback(async () => {
    setSigningIn(true);
    setError(null);
    try {
      const user = await signInWithGoogle();
      setAuthUser(mapFirebaseUser(user));
      setServerUnavailable(false);
    } catch (err) {
      setError(formatAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInAnonymous = useCallback(async () => {
    setSigningIn(true);
    setError(null);
    try {
      const user = await signInAnonymouslyFirebase();
      setAuthUser(mapFirebaseUser(user));
      setServerUnavailable(false);
    } catch (err) {
      setError(formatAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      setActiveRoomCode(null);
      setRoomDoc(null);
      setLocalBattle(null);
      setWordFeedback(null);
      await signOutFirebase();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登出失敗');
    }
  }, []);

  // Helper to surface Firestore errors cleanly while respecting Quota / ErrorBoundary contracts
  const reportFirestoreFailure = useCallback(
    (err: unknown, op: OperationType, path: string, friendlyFallback?: string) => {
      if (isQuotaExceededError(err)) {
        setServerUnavailable(true);
        setError('今日 Firebase 免費額度已達上限，將於明日太平洋時間午夜重置；你仍可先暢玩單人冒險。');
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        handleFirestoreError(err, op, path);
      }
      setError(friendlyFallback || msg);
    },
    [],
  );

  // ==================== 2. PUBLIC ROOMS LISTENER (IN LOBBY BROWSER) ====================
  const refreshRooms = useCallback(() => {
    if (!isVerifiedSignedIn) return;
    const path = 'rooms';
    const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
    void getDocs(q)
      .then((snap) => {
        const list: PublicRoomSummary[] = [];
        snap.forEach((docSnap) => {
          const summary = toPublicSummary(docSnap.data() as FirestoreRoomDoc);
          if (summary) list.push(summary);
        });
        setPublicRooms(list);
      })
      .catch((err) => {
        reportFirestoreFailure(err, OperationType.LIST, path, '讀取公開房間清單失敗。');
      });
  }, [isVerifiedSignedIn, reportFirestoreFailure]);

  useEffect(() => {
    if (!firebaseActive || !isVerifiedSignedIn || activeRoomCode) return;
    const path = 'rooms';
    const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: PublicRoomSummary[] = [];
        snap.forEach((docSnap) => {
          const summary = toPublicSummary(docSnap.data() as FirestoreRoomDoc);
          if (summary) list.push(summary);
        });
        setPublicRooms(list);
      },
      (err) => {
        reportFirestoreFailure(err, OperationType.LIST, path, '無法即時監聽公開房間清單。');
      },
    );
    return unsub;
  }, [firebaseActive, isVerifiedSignedIn, activeRoomCode, reportFirestoreFailure]);

  // ==================== 3. ACTIVE ROOM DOCUMENT LISTENER ====================
  useEffect(() => {
    if (!firebaseActive || !isVerifiedSignedIn || !activeRoomCode || !uid) return;
    const roomPath = `rooms/${activeRoomCode}`;
    lastAppliedVersionRef.current = -1;
    processedActionIdsRef.current.clear();

    const unsub = onSnapshot(
      doc(db, 'rooms', activeRoomCode),
      (snap) => {
        if (!snap.exists()) {
          setActiveRoomCode(null);
          setRoomDoc(null);
          setLocalBattle(null);
          setWordFeedback(null);
          setError('房主已關閉房間。');
          return;
        }
        const data = snap.data() as FirestoreRoomDoc;
        if (data.status === 'closed') {
          setActiveRoomCode(null);
          setRoomDoc(null);
          setLocalBattle(null);
          setWordFeedback(null);
          if (data.hostUid !== uid) {
            setError('房主已離開並關閉房間。');
          }
          return;
        }
        if (!data.memberUids.includes(uid)) {
          setActiveRoomCode(null);
          setRoomDoc(null);
          setLocalBattle(null);
          setWordFeedback(null);
          return;
        }

        roomDocRef.current = data;
        setRoomDoc(data);

        if (data.status === 'lobby' || !data.battle) {
          localBattleRef.current = null;
          setLocalBattle(null);
          setWordFeedback(null);
          if (submitUnlockTimerRef.current) {
            clearTimeout(submitUnlockTimerRef.current);
            submitUnlockTimerRef.current = null;
          }
          setSubmittingWord(false);
          lastAppliedVersionRef.current = data.stateVersion;
        } else if (data.stateVersion > lastAppliedVersionRef.current) {
          lastAppliedVersionRef.current = data.stateVersion;
          localBattleRef.current = data.battle;
          setLocalBattle((prev) => {
            if (prev && prev.id !== data.battle?.id) {
              setWordFeedback(null);
            }
            return data.battle;
          });
          if (submitUnlockTimerRef.current) {
            clearTimeout(submitUnlockTimerRef.current);
            submitUnlockTimerRef.current = null;
          }
          setSubmittingWord(false);
          if (data.lastWordFeedback && data.lastWordFeedback.id !== lastFeedbackIdRef.current) {
            lastFeedbackIdRef.current = data.lastWordFeedback.id;
            if (!data.lastWordFeedback.ok && data.lastWordFeedback.actorId === `slot_${uid}`) {
              sound.playError();
            }
            setWordFeedback(data.lastWordFeedback);
          }
        }
      },
      (err) => {
        reportFirestoreFailure(err, OperationType.GET, roomPath, '房間連線中斷。');
      },
    );

    return () => {
      unsub();
      if (submitUnlockTimerRef.current) {
        clearTimeout(submitUnlockTimerRef.current);
        submitUnlockTimerRef.current = null;
      }
    };
  }, [firebaseActive, isVerifiedSignedIn, activeRoomCode, uid, reportFirestoreFailure]);

  // ==================== 4. SERIALIZED HOST COMMIT HELPER ====================
  const enqueueHostRoomUpdate = useCallback(
    (code: string, mutator: (current: FirestoreRoomDoc, currentBattle: BattleState | null) => Partial<FirestoreRoomDoc> | null) => {
      hostPendingMutatorsRef.current += 1;
      hostWriteQueueRef.current = hostWriteQueueRef.current.then(async () => {
        let patch: Partial<FirestoreRoomDoc> | null = null;
        let cur: FirestoreRoomDoc | null = null;
        try {
          cur = roomDocRef.current;
          if (!cur || cur.code !== code || cur.status === 'closed') return;
          patch = mutator(cur, localBattleRef.current ?? cur.battle);
        } finally {
          hostPendingMutatorsRef.current = Math.max(0, hostPendingMutatorsRef.current - 1);
        }
        if (!cur || !patch) return;

        const nextVersion = Math.max(cur.stateVersion, lastAppliedVersionRef.current) + 1;
        const cleanPatch = stripUndefinedDeep({
          ...patch,
          stateVersion: nextVersion,
        });

        // Optimistically update local refs/state so back-to-back mutations see fresh state immediately
        const merged: FirestoreRoomDoc = {
          ...cur,
          ...cleanPatch,
          stateVersion: nextVersion,
        };
        roomDocRef.current = merged;
        setRoomDoc(merged);
        if ('battle' in cleanPatch) {
          lastAppliedVersionRef.current = nextVersion;
          localBattleRef.current = (cleanPatch.battle as BattleState | null) ?? null;
          setLocalBattle(localBattleRef.current);
        }
        if (cleanPatch.lastWordFeedback) {
          const fb = cleanPatch.lastWordFeedback as WordSubmitFeedback;
          lastFeedbackIdRef.current = fb.id;
          setWordFeedback(fb);
        }
        lastHostSyncAtRef.current = Date.now();

        const roomPath = `rooms/${code}`;
        try {
          await updateDoc(doc(db, 'rooms', code), {
            ...cleanPatch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          reportFirestoreFailure(err, OperationType.UPDATE, roomPath, '同步房間狀態失敗。');
        }
      });
    },
    [reportFirestoreFailure],
  );

  // ==================== 5. APPLY SINGLE MEMBER ACTION (HOST AUTHORITATIVE) ====================
  const applyActionToRoomState = useCallback(
    (
      cur: FirestoreRoomDoc,
      curBattle: BattleState | null,
      actorUid: string,
      actionType: ActionType,
      payload: FirestoreRoomActionDoc['payload'],
    ): Partial<FirestoreRoomDoc> | null => {
      const slotIndex = cur.slots.findIndex((s) => s.playerId === actorUid);
      if (slotIndex === -1) return null;
      const actorSlot = cur.slots[slotIndex];

      // Lobby actions
      if (cur.status === 'lobby') {
        if (actionType === 'select_job' && payload.jobId && ALL_JOBS.includes(payload.jobId)) {
          const takenByTeammate = cur.slots.some(
            (s) => s.id !== actorSlot.id && s.team === actorSlot.team && s.jobId === payload.jobId,
          );
          if (takenByTeammate) return null;
          const nextSlots = cur.slots.map((s, idx) =>
            idx === slotIndex ? sanitizeSlotForFirestore({ ...s, jobId: payload.jobId! }) : s,
          );
          return { slots: nextSlots };
        }
        if (actionType === 'toggle_team' && cur.mode === 'pvp' && (payload.team === 'red' || payload.team === 'blue')) {
          const targetTeam = payload.team;
          const targetCount = cur.slots.filter((s) => s.team === targetTeam && s.id !== actorSlot.id).length;
          if (targetCount >= 2) return null;
          const nextJob = pickAvailableTeamJob(cur.slots, targetTeam, actorSlot.jobId, actorSlot.id);
          const nextSlots = cur.slots.map((s, idx) =>
            idx === slotIndex
              ? sanitizeSlotForFirestore({ ...s, team: targetTeam, jobId: nextJob })
              : s,
          );
          return { slots: nextSlots };
        }
        if (actionType === 'toggle_ready') {
          const nextSlots = cur.slots.map((s, idx) =>
            idx === slotIndex ? sanitizeSlotForFirestore({ ...s, ready: !s.ready }) : s,
          );
          return { slots: nextSlots };
        }
        return null;
      }

      // Battle actions
      if (!curBattle || curBattle.status !== 'ongoing') return null;

      if (actionType === 'toggle_pause') {
        const nextBattle = toggleBattlePause(curBattle, actorSlot.name);
        return { battle: nextBattle };
      }

      if (curBattle.paused) return null;

      if (actionType === 'redraw_pool') {
        const nextBattle = redrawPersonalPool(curBattle, actorSlot.id);
        return { battle: nextBattle };
      }

      if (actionType === 'set_revive') {
        const nextBattle = setReviveTarget(curBattle, actorSlot.id, payload.targetId ?? null);
        if (nextBattle === curBattle) return null;
        return { battle: nextBattle };
      }

      if (actionType === 'send_ping' && payload.pingKind) {
        const nextBattle = sendBattlePing(curBattle, {
          actorId: actorSlot.id,
          kind: payload.pingKind,
          targetId: payload.targetId,
        });
        if (nextBattle === curBattle) return null;
        return { battle: nextBattle };
      }

      if (actionType === 'cast_skill' && payload.skillId) {
        const nextBattle = castHeroSkill(curBattle, {
          actorId: actorSlot.id,
          skillId: payload.skillId,
          targetId: payload.targetId,
        });
        const nextStatus: RoomDocStatus = nextBattle.status === 'ongoing' ? 'battle' : 'finished';
        return { battle: nextBattle, status: nextStatus };
      }

      if (actionType === 'submit_word' && payload.verifiedWord) {
        const res = submitHeroWord(curBattle, {
          actorId: actorSlot.id,
          verifiedWord: payload.verifiedWord,
          targetId: payload.targetId,
        });
        const nextStatus: RoomDocStatus = res.battle.status === 'ongoing' ? 'battle' : 'finished';
        return {
          battle: res.battle,
          lastWordFeedback: res.feedback,
          status: nextStatus,
        };
      }

      return null;
    },
    [],
  );

  // ==================== 6. HOST SUBCOLLECTION ACTIONS LISTENER ====================
  useEffect(() => {
    if (!firebaseActive || !isVerifiedSignedIn || !activeRoomCode || !isHost) return;
    const actionsPath = `rooms/${activeRoomCode}/actions`;
    const q = query(collection(db, 'rooms', activeRoomCode, 'actions'), limit(30));

    const flushQueuedActions = () => {
      if (flushingActionsRef.current) return;
      const batch = pendingActionsRef.current.splice(0, pendingActionsRef.current.length);
      if (batch.length === 0) return;

      flushingActionsRef.current = true;
      const code = activeRoomCode;

      enqueueHostRoomUpdate(code, (cur, curBattle) => {
        let workingRoom: FirestoreRoomDoc = cur;
        let workingBattle: BattleState | null = curBattle;
        let latestFeedback: WordSubmitFeedback | null = cur.lastWordFeedback;
        let changed = false;

        for (const act of batch) {
          const patch = applyActionToRoomState(
            workingRoom,
            workingBattle,
            act.actorUid,
            act.type,
            act.payload || {},
          );
          if (patch) {
            changed = true;
            workingRoom = { ...workingRoom, ...patch };
            if ('battle' in patch) {
              workingBattle = (patch.battle as BattleState | null) ?? null;
            }
            if (patch.lastWordFeedback) {
              latestFeedback = patch.lastWordFeedback as WordSubmitFeedback;
            }
          }
        }

        if (!changed) return null;
        return {
          slots: workingRoom.slots,
          status: workingRoom.status,
          battle: workingBattle,
          lastWordFeedback: latestFeedback,
        };
      });

      // Clean up processed action docs asynchronously (never inside onSnapshot)
      void Promise.all(
        batch.map((act) =>
          deleteDoc(doc(db, 'rooms', code, 'actions', act.id)).catch(() => {
            // Ignore cleanup race if already deleted
          }),
        ),
      ).finally(() => {
        flushingActionsRef.current = false;
        if (pendingActionsRef.current.length > 0) {
          flushTimerRef.current = setTimeout(flushQueuedActions, 25);
        }
      });
    };

    const unsub = onSnapshot(
      q,
      (snap) => {
        let hasNew = false;
        snap.forEach((docSnap) => {
          if (processedActionIdsRef.current.has(docSnap.id)) return;
          processedActionIdsRef.current.add(docSnap.id);
          const data = docSnap.data() as FirestoreRoomActionDoc;
          pendingActionsRef.current.push({ ...data, id: docSnap.id });
          hasNew = true;
        });
        if (hasNew && !flushTimerRef.current) {
          flushTimerRef.current = setTimeout(() => {
            flushTimerRef.current = null;
            flushQueuedActions();
          }, 25);
        }
      },
      (err) => {
        reportFirestoreFailure(err, OperationType.LIST, actionsPath, '無法監聽房間指令。');
      },
    );

    return () => {
      unsub();
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingActionsRef.current = [];
    };
  }, [firebaseActive, isVerifiedSignedIn, activeRoomCode, isHost, enqueueHostRoomUpdate, applyActionToRoomState, reportFirestoreFailure]);

  // ==================== 7. REAL-TIME 250ms VISUAL TICK + EVENT-DRIVEN HOST SYNC ====================
  useEffect(() => {
    if (!firebaseActive || !activeRoomCode || !localBattle || localBattle.status !== 'ongoing') {
      return;
    }

    // Initialize bot schedules for this battle
    if (isHost) {
      const now = Date.now();
      let botOrder = 0;
      for (const c of localBattle.combatants) {
        if (c.isBot && !c.isMonster && !botSchedulesRef.current[c.id]) {
          botSchedulesRef.current[c.id] = {
            nextWordAt: now + 1500 + botOrder * 1100 + Math.random() * 900,
            nextSkillAt: now + 2600 + botOrder * 900 + Math.random() * 1000,
          };
          botOrder += 1;
        }
      }
    }

    // Lightweight deterministic guest visual tick (never runs RNG Boss attacks or fake match endings)
    const advanceGuestVisualTick = (prev: BattleState, deltaMs: number): BattleState => {
      const nextTime = Math.max(1000, prev.timeRemainingMs - deltaMs);
      const nextCombatants = prev.combatants.map((c) => {
        if (!c.alive) return c;
        const nextRedrawCd = Math.max(0, c.redrawCooldownMs - deltaMs);
        const nextBuffs = {
          ...c.buffs,
          atkUpMs: Math.max(0, c.buffs.atkUpMs - deltaMs),
          atkDownMs: Math.max(0, c.buffs.atkDownMs - deltaMs),
          hasteMs: Math.max(0, c.buffs.hasteMs - deltaMs),
          guardMs: Math.max(0, c.buffs.guardMs - deltaMs),
          invincibleMs: Math.max(0, c.buffs.invincibleMs - deltaMs),
          vulnMs: Math.max(0, c.buffs.vulnMs - deltaMs),
        };
        const nextBreakMs = c.isBroken ? Math.max(0, c.breakRemainingMs - deltaMs) : 0;
        const nextAtb = c.isMonster && !c.isBroken ? Math.min(99, c.atb + 1.5) : c.atb;
        return {
          ...c,
          atb: nextAtb,
          breakRemainingMs: nextBreakMs,
          redrawCooldownMs: nextRedrawCd,
          buffs: nextBuffs,
        };
      });
      return { ...prev, timeRemainingMs: nextTime, combatants: nextCombatants };
    };

    let accumulatedDeltaMs = 0;

    const timer = setInterval(() => {
      const prev = localBattleRef.current;
      if (!prev || prev.status !== 'ongoing' || prev.paused) return;

      if (!isHost) {
        const visualNext = advanceGuestVisualTick(prev, TICK_MS);
        localBattleRef.current = visualNext;
        setLocalBattle(visualNext);
        return;
      }

      // If a Host/Guest action mutator is queued ahead of us, defer advancing until it lands
      // so the tick never races or clobbers incoming player words/skills.
      if (hostPendingMutatorsRef.current > 0) {
        accumulatedDeltaMs = Math.min(2000, accumulatedDeltaMs + TICK_MS);
        return;
      }

      const stepMs = TICK_MS + accumulatedDeltaMs;
      accumulatedDeltaMs = 0;

      const runHostStep = (baseBattle: BattleState, delta: number) => {
        let next = advanceBattleTick(baseBattle, delta);
        let significantEvent = false;

        // Check if Boss acted, BREAK changed, phase escalated, or match ended
        if (
          next.status !== baseBattle.status ||
          next.bossPhase !== baseBattle.bossPhase ||
          next.lastAnimation?.timestamp !== baseBattle.lastAnimation?.timestamp
        ) {
          significantEvent = true;
        }
        if (!significantEvent) {
          const prevBroken = baseBattle.combatants.map((c) => c.isBroken).join(',');
          const nextBroken = next.combatants.map((c) => c.isBroken).join(',');
          if (prevBroken !== nextBroken) {
            significantEvent = true;
          }
        }
        if (!significantEvent && (baseBattle.bossMechanic || next.bossMechanic)) {
          const bm0 = baseBattle.bossMechanic;
          const bm1 = next.bossMechanic;
          const prevHeatCount = Object.values(bm0?.heatedTilesByCombatantId ?? {}).reduce(
            (s, arr) => s + arr.length,
            0,
          );
          const nextHeatCount = Object.values(bm1?.heatedTilesByCombatantId ?? {}).reduce(
            (s, arr) => s + arr.length,
            0,
          );
          if (
            Boolean((bm0?.regenChannelMs ?? 0) > 0) !== Boolean((bm1?.regenChannelMs ?? 0) > 0) ||
            Boolean((bm0?.breathChargeMs ?? 0) > 0) !== Boolean((bm1?.breathChargeMs ?? 0) > 0) ||
            bm0?.activeDecree !== bm1?.activeDecree ||
            bm0?.silencedSymbol !== bm1?.silencedSymbol ||
            bm0?.lastAbsorbedEvent?.timestamp !== bm1?.lastAbsorbedEvent?.timestamp ||
            prevHeatCount !== nextHeatCount
          ) {
            significantEvent = true;
          }
        }

        // Drive Computer Bot allies/opponents on Host (including helping revive fallen teammates)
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
              significantEvent = true;
            }

            if (next.status === 'ongoing' && tickNow >= sched.nextSkillAt) {
              const skillAction = pickBotSkillToCast(next, c.id);
              if (skillAction) {
                next = castHeroSkill(next, skillAction);
                sched.nextSkillAt = tickNow + 3000 + Math.random() * 2000;
                significantEvent = true;
              } else {
                sched.nextSkillAt = tickNow + 1200;
              }
            }
          }
        }

        if (!significantEvent) {
          const prevRescuers = JSON.stringify(baseBattle.reviveState?.activeRescuerToTarget ?? {});
          const nextRescuers = JSON.stringify(next.reviveState?.activeRescuerToTarget ?? {});
          if (prevRescuers !== nextRescuers) {
            significantEvent = true;
          }
        }
        if (!significantEvent && (baseBattle.lambPets?.length || next.lambPets?.length)) {
          const lambSig = (b: BattleState) =>
            (b.lambPets ?? [])
              .map(
                (p) =>
                  `${p.id}:${p.actionState}:${p.speechExpiresAt ?? 0}:${p.activeHint?.expiresAt ?? 0}:${p.targetCombatantId ?? ''}`,
              )
              .join('|');
          if (lambSig(baseBattle) !== lambSig(next)) {
            significantEvent = true;
          }
        }

        // Periodic gentle drift sync every 4s while ongoing so all 4 clients stay tightly aligned
        if (!significantEvent && tickNow - lastHostSyncAtRef.current >= HOST_DRIFT_SYNC_MS) {
          significantEvent = true;
        }
        return { next, significantEvent };
      };

      const { next, significantEvent } = runHostStep(prev, stepMs);
      localBattleRef.current = next;
      setLocalBattle(next);

      if (significantEvent) {
        const expectedBase = next;
        enqueueHostRoomUpdate(activeRoomCode, (_cur, latestBattle) => {
          // Always sync the freshest battle state (preserving any guest action that ran concurrently)
          const authoritative =
            latestBattle && latestBattle !== prev ? latestBattle : expectedBase;
          const nextStatus: RoomDocStatus =
            authoritative.status === 'ongoing' ? 'battle' : 'finished';
          return {
            battle: authoritative,
            status: nextStatus,
          };
        });
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [firebaseActive, activeRoomCode, localBattle?.id, localBattle?.status, isHost, enqueueHostRoomUpdate]);

  // ==================== 8. ROOM ACTIONS (CLIENT API) ====================
  const createRoom = useCallback(
    (params: {
      mode: 'coop' | 'pvp';
      stageId: StageId;
      dictSettings: DictionarySettings;
      jobId: JobId;
      roomName?: string;
    }) => {
      if (!isVerifiedSignedIn || !uid) {
        setError('請先使用 Google 帳號登入，才能建立多人房間。');
        return;
      }
      setError(null);
      void (async () => {
        let chosenCode = '';
        for (let attempt = 0; attempt < 12; attempt++) {
          const candidate = String(Math.floor(1000 + Math.random() * 9000));
          try {
            const existingSnap = await getDoc(doc(db, 'rooms', candidate));
            if (!existingSnap.exists()) {
              chosenCode = candidate;
              break;
            }
          } catch (err) {
            reportFirestoreFailure(err, OperationType.GET, `rooms/${candidate}`, '檢查房號失敗。');
            return;
          }
        }
        if (!chosenCode) {
          chosenCode = String(Math.floor(10000 + Math.random() * 90000));
        }

        const displayName = sanitizeDisplayName(
          nameRef.current || authUser?.displayName || '旅人',
        );
        const roomName = (params.roomName?.trim() || `${displayName}的房間`).slice(0, 40);

        const hostSlot = sanitizeSlotForFirestore({
          id: `slot_${uid}`,
          playerId: uid,
          name: displayName,
          titleId: titleIdRef.current,
          isBot: false,
          jobId: params.jobId,
          team: params.mode === 'pvp' ? 'red' : 'party',
          ready: true,
          connected: true,
        });

        const payload = stripUndefinedDeep({
          code: chosenCode,
          name: roomName,
          mode: params.mode,
          stageId: params.stageId,
          dictSettings: {
            general: Boolean(params.dictSettings.general),
            bible: Boolean(params.dictSettings.bible),
            idiom: Boolean(params.dictSettings.idiom),
          },
          hostUid: uid,
          memberUids: [uid],
          slots: [hostSlot],
          status: 'lobby' as RoomDocStatus,
          isPublic: true,
          battle: null,
          lastWordFeedback: null,
          stateVersion: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const roomPath = `rooms/${chosenCode}`;
        try {
          await setDoc(doc(db, 'rooms', chosenCode), payload);
          botSchedulesRef.current = {};
          setActiveRoomCode(chosenCode);
        } catch (err) {
          reportFirestoreFailure(err, OperationType.CREATE, roomPath, '建立房間失敗，請稍後再試。');
        }
      })();
    },
    [isVerifiedSignedIn, uid, authUser?.displayName, reportFirestoreFailure],
  );

  const joinRoom = useCallback(
    (rawCode: string, preferredJobId?: JobId) => {
      if (!isVerifiedSignedIn || !uid) {
        setError('請先使用 Google 帳號登入，才能加入多人房間。');
        return;
      }
      const code = rawCode.replace(/\D/g, '').slice(0, 6);
      if (code.length < 4) {
        setError('請輸入 4 位數房號。');
        return;
      }
      setError(null);
      const roomPath = `rooms/${code}`;
      void (async () => {
        try {
          const roomRef = doc(db, 'rooms', code);
          const outcome = await runTransaction(db, async (tx) => {
            const snap = await tx.get(roomRef);
            if (!snap.exists()) {
              return { ok: false as const, message: `找不到房號 #${code} 的房間。` };
            }
            const data = snap.data() as FirestoreRoomDoc;
            if (data.status === 'closed') {
              return { ok: false as const, message: `房號 #${code} 已關閉。` };
            }
            if (data.memberUids.includes(uid)) {
              return { ok: true as const };
            }
            if (data.status !== 'lobby') {
              return { ok: false as const, message: '此房間已經進入戰鬥，無法中途加入。' };
            }
            if (data.slots.length >= 4) {
              return { ok: false as const, message: '房間人數已滿（4/4）。' };
            }

            const team: RoomSlot['team'] =
              data.mode === 'pvp'
                ? data.slots.filter((s) => s.team === 'red').length <=
                  data.slots.filter((s) => s.team === 'blue').length
                  ? 'red'
                  : 'blue'
                : 'party';

            const chosenJob = pickAvailableTeamJob(data.slots, team, preferredJobId);
            const displayName = sanitizeDisplayName(
              nameRef.current || authUser?.displayName || '旅人',
            );
            const guestSlot = sanitizeSlotForFirestore({
              id: `slot_${uid}`,
              playerId: uid,
              name: displayName,
              titleId: titleIdRef.current,
              isBot: false,
              jobId: chosenJob,
              team,
              ready: false,
              connected: true,
            });

            tx.update(roomRef, {
              memberUids: [...data.memberUids, uid],
              slots: [...data.slots, guestSlot],
              updatedAt: serverTimestamp(),
            });
            return { ok: true as const };
          });

          if (!outcome.ok) {
            setError(outcome.message);
            return;
          }
          setActiveRoomCode(code);
        } catch (err) {
          reportFirestoreFailure(err, OperationType.UPDATE, roomPath, '加入房間失敗，請稍後再試。');
        }
      })();
    },
    [isVerifiedSignedIn, uid, authUser?.displayName, reportFirestoreFailure],
  );

  // Auto-join from QR ?room=XXXX&conn=cloud link once authenticated in Firebase mode
  useEffect(() => {
    if (!firebaseActive || !isVerifiedSignedIn || activeRoomCode || !initialJoinCode) return;
    const cleaned = initialJoinCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length < 4 || autoJoinedCodeRef.current === cleaned) return;
    autoJoinedCodeRef.current = cleaned;
    joinRoom(cleaned);
  }, [firebaseActive, isVerifiedSignedIn, activeRoomCode, initialJoinCode, joinRoom]);

  const leaveRoom = useCallback(() => {
    const cur = roomDocRef.current;
    if (submitUnlockTimerRef.current) {
      clearTimeout(submitUnlockTimerRef.current);
      submitUnlockTimerRef.current = null;
    }
    if (!cur || !uid) {
      setActiveRoomCode(null);
      setRoomDoc(null);
      setLocalBattle(null);
      return;
    }
    const code = cur.code;
    const roomPath = `rooms/${code}`;
    setActiveRoomCode(null);
    setRoomDoc(null);
    setLocalBattle(null);
    setWordFeedback(null);
    setSubmittingWord(false);

    void (async () => {
      try {
        const roomRef = doc(db, 'rooms', code);
        if (cur.hostUid === uid) {
          await updateDoc(roomRef, {
            status: 'closed',
            isPublic: false,
            updatedAt: serverTimestamp(),
          });
        } else {
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(roomRef);
            if (!snap.exists()) return;
            const latest = snap.data() as FirestoreRoomDoc;
            if (latest.status === 'closed' || !latest.memberUids.includes(uid)) return;
            const nextMembers = latest.memberUids.filter((id) => id !== uid);
            const nextSlots = latest.slots.filter((s) => s.playerId !== uid);
            if (nextMembers.length > 0 && nextSlots.length > 0) {
              tx.update(roomRef, {
                memberUids: nextMembers,
                slots: nextSlots,
                updatedAt: serverTimestamp(),
              });
            }
          });
        }
      } catch (err) {
        reportFirestoreFailure(err, OperationType.UPDATE, roomPath);
      }
    })();
  }, [uid, reportFirestoreFailure]);

  const dispatchMemberAction = useCallback(
    (type: ActionType, payload: FirestoreRoomActionDoc['payload']) => {
      const cur = roomDocRef.current;
      if (!cur || !uid) return;

      if (cur.hostUid === uid) {
        enqueueHostRoomUpdate(cur.code, (latest, latestBattle) =>
          applyActionToRoomState(latest, latestBattle, uid, type, payload),
        );
        return;
      }

      const actionId = makeActionId(uid);
      const actionPath = `rooms/${cur.code}/actions/${actionId}`;
      const cleanPayload = stripUndefinedDeep(payload);
      void setDoc(doc(db, 'rooms', cur.code, 'actions', actionId), {
        id: actionId,
        roomCode: cur.code,
        actorUid: uid,
        type,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
      }).catch((err) => {
        reportFirestoreFailure(err, OperationType.CREATE, actionPath, '指令傳送失敗。');
      });
    },
    [uid, enqueueHostRoomUpdate, applyActionToRoomState, reportFirestoreFailure],
  );

  const selectJob = useCallback(
    (jobId: JobId) => dispatchMemberAction('select_job', { jobId }),
    [dispatchMemberAction],
  );

  const toggleTeam = useCallback(
    (team: 'red' | 'blue') => dispatchMemberAction('toggle_team', { team }),
    [dispatchMemberAction],
  );

  const toggleReady = useCallback(
    () => dispatchMemberAction('toggle_ready', {}),
    [dispatchMemberAction],
  );

  const updateSettings = useCallback(
    (params: { stageId?: StageId; dictSettings?: DictionarySettings; mode?: 'coop' | 'pvp' }) => {
      const cur = roomDocRef.current;
      if (!cur || !uid || cur.hostUid !== uid || cur.status !== 'lobby') return;
      enqueueHostRoomUpdate(cur.code, (latest) => {
        const nextMode = params.mode ?? latest.mode;
        const nextStage = params.stageId ?? latest.stageId;
        const nextDict = params.dictSettings ?? latest.dictSettings;
        if (!nextDict.general && !nextDict.bible && !nextDict.idiom) return null;

        let nextSlots = latest.slots;
        if (nextMode !== latest.mode) {
          nextSlots = latest.slots.map((slot, idx) => ({
            ...slot,
            team: nextMode === 'pvp' ? (idx % 2 === 0 ? 'red' : 'blue') : 'party',
          }));
          nextSlots = dedupeTeamJobs(nextSlots);
        }
        return {
          mode: nextMode,
          stageId: nextStage,
          dictSettings: {
            general: Boolean(nextDict.general),
            bible: Boolean(nextDict.bible),
            idiom: Boolean(nextDict.idiom),
          },
          slots: nextSlots,
        };
      });
    },
    [uid, enqueueHostRoomUpdate],
  );

  const addBot = useCallback(
    (jobId?: JobId, team?: 'party' | 'red' | 'blue') => {
      const cur = roomDocRef.current;
      if (!cur || !uid || cur.hostUid !== uid || cur.status !== 'lobby') return;
      enqueueHostRoomUpdate(cur.code, (latest) => {
        if (latest.slots.length >= 4) return null;
        const targetTeam: RoomSlot['team'] =
          latest.mode === 'pvp'
            ? team === 'red' || team === 'blue'
              ? team
              : latest.slots.filter((s) => s.team === 'red').length <=
                  latest.slots.filter((s) => s.team === 'blue').length
                ? 'red'
                : 'blue'
            : 'party';

        if (latest.mode === 'pvp' && latest.slots.filter((s) => s.team === targetTeam).length >= 2) {
          return null;
        }

        const botIndex = latest.slots.filter((s) => s.isBot).length;
        const chosenJob = pickAvailableTeamJob(latest.slots, targetTeam, jobId);
        const botId = `bot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const botSlot = sanitizeSlotForFirestore({
          id: botId,
          playerId: botId,
          name: BOT_NAMES[botIndex % BOT_NAMES.length],
          isBot: true,
          jobId: chosenJob,
          team: targetTeam,
          ready: true,
          connected: true,
        });
        return { slots: [...latest.slots, botSlot] };
      });
    },
    [uid, enqueueHostRoomUpdate],
  );

  const setBotJob = useCallback(
    (slotId: string, jobId: JobId) => {
      const cur = roomDocRef.current;
      if (!cur || !uid || cur.hostUid !== uid || cur.status !== 'lobby') return;
      enqueueHostRoomUpdate(cur.code, (latest) => {
        const target = latest.slots.find((s) => s.id === slotId && s.isBot);
        if (!target) return null;
        const taken = latest.slots.some(
          (s) => s.id !== slotId && s.team === target.team && s.jobId === jobId,
        );
        if (taken) return null;
        return {
          slots: latest.slots.map((s) =>
            s.id === slotId ? sanitizeSlotForFirestore({ ...s, jobId }) : s,
          ),
        };
      });
    },
    [uid, enqueueHostRoomUpdate],
  );

  const removeBot = useCallback(
    (slotId: string) => {
      const cur = roomDocRef.current;
      if (!cur || !uid || cur.hostUid !== uid || cur.status !== 'lobby') return;
      enqueueHostRoomUpdate(cur.code, (latest) => {
        const nextSlots = latest.slots.filter((s) => !(s.id === slotId && s.isBot));
        if (nextSlots.length === latest.slots.length || nextSlots.length === 0) return null;
        return { slots: nextSlots };
      });
    },
    [uid, enqueueHostRoomUpdate],
  );

  const launchBattleForStage = useCallback(
    (stageOverride?: StageId) => {
      const cur = roomDocRef.current;
      if (!cur || !uid || cur.hostUid !== uid) return;

      if (cur.mode === 'pvp') {
        const redCount = cur.slots.filter((s) => s.team === 'red').length;
        const blueCount = cur.slots.filter((s) => s.team === 'blue').length;
        if (redCount === 0 || blueCount === 0) {
          setError('競技對戰需要紅隊與藍隊各至少 1 位旅人（可加入電腦對手）。');
          return;
        }
      }

      botSchedulesRef.current = {};
      enqueueHostRoomUpdate(cur.code, (latest) => {
        const nextStage = stageOverride ?? latest.stageId;
        const battle = createInitialBattleState({
          mode: latest.mode,
          stageId: nextStage,
          dictSettings: latest.dictSettings,
          slots: latest.slots,
          lambPets: latest.mode === 'coop' ? getEquippedLambPets() : undefined,
        });
        return {
          stageId: nextStage,
          status: 'battle',
          battle,
          lastWordFeedback: null,
        };
      });
    },
    [uid, enqueueHostRoomUpdate],
  );

  const startRoomBattle = useCallback(() => launchBattleForStage(), [launchBattleForStage]);

  const rematchBattle = useCallback(() => {
    const cur = roomDocRef.current;
    if (!cur || !uid || cur.hostUid !== uid) return;
    launchBattleForStage(cur.stageId);
  }, [uid, launchBattleForStage]);

  const startNextStage = useCallback(() => {
    const cur = roomDocRef.current;
    if (!cur || !uid || cur.hostUid !== uid) return;
    const nextStage = getNextStage(cur.stageId);
    if (!nextStage) return;
    launchBattleForStage(nextStage.id);
  }, [uid, launchBattleForStage]);

  const returnToLobby = useCallback(() => {
    const cur = roomDocRef.current;
    if (!cur || !uid || cur.hostUid !== uid) return;
    botSchedulesRef.current = {};
    enqueueHostRoomUpdate(cur.code, (latest) => ({
      status: 'lobby',
      battle: null,
      lastWordFeedback: null,
      slots: latest.slots.map((s) =>
        sanitizeSlotForFirestore({
          ...s,
          ready: s.isBot || s.playerId === latest.hostUid,
        }),
      ),
    }));
  }, [uid, enqueueHostRoomUpdate]);

  const togglePause = useCallback(
    () => dispatchMemberAction('toggle_pause', {}),
    [dispatchMemberAction],
  );

  const redrawPool = useCallback(
    () => dispatchMemberAction('redraw_pool', {}),
    [dispatchMemberAction],
  );

  const castSkill = useCallback(
    (params: { skillId: string; targetId?: string }) =>
      dispatchMemberAction('cast_skill', {
        skillId: params.skillId,
        ...(params.targetId ? { targetId: params.targetId } : {}),
      }),
    [dispatchMemberAction],
  );

  const setReviveChannel = useCallback(
    (targetId: string | null) =>
      dispatchMemberAction('set_revive', targetId ? { targetId } : {}),
    [dispatchMemberAction],
  );

  const sendPing = useCallback(
    (kind: BattlePingKind, targetId?: string) =>
      dispatchMemberAction('send_ping', {
        pingKind: kind,
        ...(targetId ? { targetId } : {}),
      }),
    [dispatchMemberAction],
  );

  const submitWord = useCallback(
    (rawWord: string, targetId?: string) => {
      const cur = roomDocRef.current;
      const curBattle = localBattleRef.current;
      if (!cur || !curBattle || curBattle.status !== 'ongoing' || curBattle.paused || !uid) {
        return;
      }
      const actorSlot = cur.slots.find((s) => s.playerId === uid);
      if (!actorSlot) return;

      const myPool = getEffectivePoolForVerification(
        curBattle.poolsByCombatantId[actorSlot.id] ?? [],
        curBattle.bossMechanic,
      );
      const poolSymbols = myPool.filter((t) => t.kind !== 'wildcard').map((t) => t.symbol);
      const wildcardCount = myPool.filter((t) => t.kind === 'wildcard').length;

      setSubmittingWord(true);
      void (async () => {
        try {
          const check = await verifyWordWithFallback({
            word: rawWord,
            poolSymbols,
            dictSettings: curBattle.dictSettings,
            usedWords: curBattle.usedWords,
            wildcardAllowance: wildcardCount,
          });

          if (!check.valid) {
            sound.playError();
            setWordFeedback({
              id: `err_${Date.now().toString(36)}`,
              ok: false,
              actorId: actorSlot.id,
              actorName: actorSlot.name,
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

          const verifiedWord: WordEntry = stripUndefinedDeep({
            word: check.word,
            category: check.category,
            syllables: check.syllables,
            tiles: check.usedSymbols,
            basePower: check.basePower,
            meaning: check.dictDef || check.bibleSnippet || '教育部辭典／和合本聖經核可詞彙',
            ...(check.bibleRef ? { bibleRef: check.bibleRef } : {}),
            ...(check.bibleSnippet ? { bibleSnippet: check.bibleSnippet } : {}),
            isBible: check.isBible,
            isIdiom: check.isIdiom,
          });

          dispatchMemberAction('submit_word', {
            word: check.word.slice(0, 16),
            verifiedWord,
            ...(targetId ? { targetId } : {}),
          });

          // Host applies synchronously via enqueueHostRoomUpdate; guest unlocks when snapshot returns (or safety timeout)
          if (cur.hostUid === uid) {
            setSubmittingWord(false);
          } else {
            if (submitUnlockTimerRef.current) {
              clearTimeout(submitUnlockTimerRef.current);
            }
            submitUnlockTimerRef.current = setTimeout(() => {
              submitUnlockTimerRef.current = null;
              setSubmittingWord(false);
            }, 1800);
          }
        } catch {
          setSubmittingWord(false);
        }
      })();
    },
    [uid, dispatchMemberAction],
  );

  const clearFirebaseError = useCallback(() => setError(null), []);
  const clearFirebaseWordFeedback = useCallback(() => setWordFeedback(null), []);
  const retryFirebaseConnection = useCallback(() => {
    setServerUnavailable(false);
    setError(null);
    refreshRooms();
  }, [refreshRooms]);

  const setTransport = useCallback(
    (next: MultiplayerTransport) => {
      if (next === transport) return;
      if (transport === 'p2p' && peerMp.room) {
        peerMp.leaveRoom();
      } else if (transport === 'firebase' && roomDocRef.current) {
        leaveRoom();
      }
      setError(null);
      peerMp.clearError();
      setTransportState(next);
    },
    [transport, peerMp, leaveRoom],
  );

  if (transport === 'p2p') {
    return {
      transport,
      setTransport,
      p2pBusy: peerMp.busy,
      authReady,
      authUser,
      signingIn,
      signIn,
      signInAnonymous,
      signOut,
      effectivePlayerId: playerId,
      connected: !peerMp.busy,
      serverUnavailable: false,
      publicRooms: [],
      room: peerMp.room,
      battle: peerMp.battle,
      myCombatantId: peerMp.myCombatantId,
      wordFeedback: peerMp.wordFeedback,
      submittingWord: peerMp.submittingWord,
      error: peerMp.error,
      clearError: peerMp.clearError,
      clearWordFeedback: peerMp.clearWordFeedback,
      retryConnection: peerMp.clearError,
      refreshRooms: peerMp.clearError,
      createRoom: peerMp.createRoom,
      joinRoom: peerMp.joinRoom,
      leaveRoom: peerMp.leaveRoom,
      selectJob: peerMp.selectJob,
      toggleTeam: peerMp.toggleTeam,
      toggleReady: peerMp.toggleReady,
      updateSettings: peerMp.updateSettings,
      addBot: peerMp.addBot,
      setBotJob: peerMp.setBotJob,
      removeBot: peerMp.removeBot,
      startRoomBattle: peerMp.startRoomBattle,
      rematchBattle: peerMp.rematchBattle,
      startNextStage: peerMp.startNextStage,
      returnToLobby: peerMp.returnToLobby,
      togglePause: peerMp.togglePause,
      redrawPool: peerMp.redrawPool,
      submitWord: peerMp.submitWord,
      castSkill: peerMp.castSkill,
      setReviveTarget: peerMp.setReviveTarget,
      sendPing: peerMp.sendPing,
    };
  }

  return {
    transport,
    setTransport,
    p2pBusy: false,
    authReady,
    authUser,
    signingIn,
    signIn,
    signInAnonymous,
    signOut,
    effectivePlayerId,
    connected: firebaseConnected,
    serverUnavailable,
    publicRooms,
    room,
    battle: localBattle,
    myCombatantId,
    wordFeedback,
    submittingWord,
    error,
    clearError: clearFirebaseError,
    clearWordFeedback: clearFirebaseWordFeedback,
    retryConnection: retryFirebaseConnection,
    refreshRooms,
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
