import { useCallback, useEffect, useRef, useState } from 'react';
import type { TravelerTitleId } from '../shared/achievements.ts';
import type {
  BattleState,
  ClientWsMessage,
  DictionarySettings,
  GameRoom,
  JobId,
  PublicRoomSummary,
  ServerWsMessage,
  StageId,
  WordSubmitFeedback,
} from '../shared/types.ts';
import { sound } from '../utils/sound.ts';

export interface MultiplayerApi {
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
  startNextStage: () => void;
  returnToLobby: () => void;
  togglePause: () => void;
  redrawPool: () => void;
  submitWord: (word: string, targetId?: string) => void;
  castSkill: (params: { skillId: string; targetId?: string }) => void;
}

export function useMultiplayer(
  playerId: string,
  nickname: string,
  active: boolean,
  initialJoinCode?: string | null,
  titleId: TravelerTitleId = 'wanderer',
): MultiplayerApi {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitWordTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nameRef = useRef(nickname);
  nameRef.current = nickname;
  const titleIdRef = useRef(titleId);
  titleIdRef.current = titleId;

  const activeRoomCodeRef = useRef<string | null>(
    initialJoinCode ? initialJoinCode.replace(/\D/g, '') || null : null,
  );
  const roomRef = useRef<GameRoom | null>(null);

  const [connected, setConnected] = useState(false);
  const [serverUnavailable, setServerUnavailable] = useState(false);
  const [connectEpoch, setConnectEpoch] = useState(0);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [myCombatantId, setMyCombatantId] = useState<string | null>(null);
  const [wordFeedback, setWordFeedback] = useState<WordSubmitFeedback | null>(null);
  const [submittingWord, setSubmittingWord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  roomRef.current = room;

  const clearSubmitLock = useCallback(() => {
    if (submitWordTimeoutRef.current) {
      clearTimeout(submitWordTimeoutRef.current);
      submitWordTimeoutRef.current = null;
    }
    setSubmittingWord(false);
  }, []);

  useEffect(() => {
    const cleaned = initialJoinCode ? initialJoinCode.replace(/\D/g, '') : '';
    if (cleaned && !activeRoomCodeRef.current) {
      activeRoomCodeRef.current = cleaned;
    }
  }, [initialJoinCode]);

  const send = useCallback((msg: ClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let hasEverOpened = false;
    let failedBeforeOpen = 0;
    setServerUnavailable(false);

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        setServerUnavailable(true);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        hasEverOpened = true;
        failedBeforeOpen = 0;
        setServerUnavailable(false);
        setConnected(true);
        setError(null);
        ws.send(
          JSON.stringify({
            type: 'client:hello',
            playerId,
            name: nameRef.current || '旅人',
            titleId: titleIdRef.current,
          } satisfies ClientWsMessage),
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerWsMessage;
          if (msg.type === 'server:welcome') {
            setPublicRooms(msg.rooms);
            // Automatically join from QR code link OR rejoin previous room after brief disconnect!
            if (activeRoomCodeRef.current && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'room:join',
                  code: activeRoomCodeRef.current,
                } satisfies ClientWsMessage),
              );
            }
          } else if (msg.type === 'room:list_update') {
            setPublicRooms(msg.rooms);
          } else if (msg.type === 'room:state') {
            activeRoomCodeRef.current = msg.room.code;
            setRoom(msg.room);
            setError(null);
            if (msg.room.status === 'lobby') {
              setBattle(null);
              setWordFeedback(null);
              clearSubmitLock();
            }
          } else if (msg.type === 'room:left') {
            activeRoomCodeRef.current = null;
            setRoom(null);
            setBattle(null);
            setMyCombatantId(null);
            setWordFeedback(null);
            clearSubmitLock();
          } else if (msg.type === 'battle:state') {
            setBattle((prev) => {
              if (prev && prev.id !== msg.battle.id) {
                setWordFeedback(null);
                clearSubmitLock();
              }
              return msg.battle;
            });
            if (msg.battle.status !== 'ongoing' || msg.battle.paused) {
              clearSubmitLock();
            }
            setMyCombatantId(msg.myCombatantId);
          } else if (msg.type === 'battle:word_feedback') {
            clearSubmitLock();
            if (!msg.feedback.ok) {
              sound.playError();
            }
            setWordFeedback(msg.feedback);
          } else if (msg.type === 'server:error') {
            clearSubmitLock();
            setError(msg.message);
            // If auto-join failed while not yet inside a room, clear stale code so reconnect won't retry it
            if (!roomRef.current) {
              activeRoomCodeRef.current = null;
            }
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        clearSubmitLock();
        wsRef.current = null;
        if (!hasEverOpened) {
          failedBeforeOpen += 1;
          if (failedBeforeOpen >= 2) {
            // Static host (e.g. GitHub Pages) has no WebSocket endpoint; stop spamming retries
            setServerUnavailable(true);
            return;
          }
          reconnectTimerRef.current = setTimeout(connect, 1200);
          return;
        }
        reconnectTimerRef.current = setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      clearSubmitLock();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
    };
  }, [active, playerId, clearSubmitLock, connectEpoch]);

  useEffect(() => {
    if (connected) {
      send({ type: 'client:hello', playerId, name: nickname || '旅人', titleId });
    }
  }, [connected, nickname, playerId, titleId, send]);

  const retryConnection = useCallback(() => {
    setServerUnavailable(false);
    setConnectEpoch((n) => n + 1);
  }, []);

  return {
    connected,
    serverUnavailable,
    publicRooms,
    room,
    battle,
    myCombatantId,
    wordFeedback,
    submittingWord,
    error,
    clearError: useCallback(() => setError(null), []),
    clearWordFeedback: useCallback(() => setWordFeedback(null), []),
    retryConnection,
    refreshRooms: useCallback(() => send({ type: 'room:list' }), [send]),
    createRoom: useCallback((params) => send({ type: 'room:create', ...params }), [send]),
    joinRoom: useCallback(
      (code, jobId) => {
        const cleaned = code.replace(/\D/g, '');
        if (!cleaned) return;
        activeRoomCodeRef.current = cleaned;
        send({ type: 'room:join', code: cleaned, jobId });
      },
      [send],
    ),
    leaveRoom: useCallback(() => {
      activeRoomCodeRef.current = null;
      clearSubmitLock();
      send({ type: 'room:leave' });
    }, [send, clearSubmitLock]),
    selectJob: useCallback((jobId) => send({ type: 'room:select_job', jobId }), [send]),
    toggleTeam: useCallback((team) => send({ type: 'room:toggle_team', team }), [send]),
    toggleReady: useCallback(() => send({ type: 'room:toggle_ready' }), [send]),
    updateSettings: useCallback(
      (params) => send({ type: 'room:update_settings', ...params }),
      [send],
    ),
    addBot: useCallback(
      (jobId, team) => send({ type: 'room:add_bot', jobId, team }),
      [send],
    ),
    setBotJob: useCallback(
      (slotId, jobId) => send({ type: 'room:set_bot_job', slotId, jobId }),
      [send],
    ),
    removeBot: useCallback((slotId) => send({ type: 'room:remove_bot', slotId }), [send]),
    startRoomBattle: useCallback(() => send({ type: 'room:start' }), [send]),
    startNextStage: useCallback(() => send({ type: 'room:next_stage' }), [send]),
    returnToLobby: useCallback(() => send({ type: 'room:return_lobby' }), [send]),
    togglePause: useCallback(() => send({ type: 'battle:toggle_pause' }), [send]),
    redrawPool: useCallback(() => send({ type: 'battle:redraw_pool' }), [send]),
    submitWord: useCallback(
      (word, targetId) => {
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        setSubmittingWord(true);
        if (submitWordTimeoutRef.current) clearTimeout(submitWordTimeoutRef.current);
        submitWordTimeoutRef.current = setTimeout(() => {
          submitWordTimeoutRef.current = null;
          setSubmittingWord(false);
        }, 6500);
        ws.send(
          JSON.stringify({
            type: 'battle:submit_word',
            word,
            targetId,
          } satisfies ClientWsMessage),
        );
      },
      [],
    ),
    castSkill: useCallback(
      (params) => send({ type: 'battle:cast_skill', ...params }),
      [send],
    ),
  };
}
