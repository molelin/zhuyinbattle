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

export interface MultiplayerApi {
  connected: boolean;
  publicRooms: PublicRoomSummary[];
  room: GameRoom | null;
  battle: BattleState | null;
  myCombatantId: string | null;
  wordFeedback: WordSubmitFeedback | null;
  error: string | null;
  clearError: () => void;
  clearWordFeedback: () => void;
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
  removeBot: (slotId: string) => void;
  startRoomBattle: () => void;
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
  const nameRef = useRef(nickname);
  nameRef.current = nickname;
  const titleIdRef = useRef(titleId);
  titleIdRef.current = titleId;

  const activeRoomCodeRef = useRef<string | null>(
    initialJoinCode ? initialJoinCode.replace(/\D/g, '') || null : null,
  );
  const roomRef = useRef<GameRoom | null>(null);

  const [connected, setConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [myCombatantId, setMyCombatantId] = useState<string | null>(null);
  const [wordFeedback, setWordFeedback] = useState<WordSubmitFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);

  roomRef.current = room;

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

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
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
            }
          } else if (msg.type === 'room:left') {
            activeRoomCodeRef.current = null;
            setRoom(null);
            setBattle(null);
            setMyCombatantId(null);
            setWordFeedback(null);
          } else if (msg.type === 'battle:state') {
            setBattle(msg.battle);
            setMyCombatantId(msg.myCombatantId);
          } else if (msg.type === 'battle:word_feedback') {
            setWordFeedback(msg.feedback);
          } else if (msg.type === 'server:error') {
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
        wsRef.current = null;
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
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
    };
  }, [active, playerId]);

  useEffect(() => {
    if (connected) {
      send({ type: 'client:hello', playerId, name: nickname || '旅人', titleId });
    }
  }, [connected, nickname, playerId, titleId, send]);

  return {
    connected,
    publicRooms,
    room,
    battle,
    myCombatantId,
    wordFeedback,
    error,
    clearError: useCallback(() => setError(null), []),
    clearWordFeedback: useCallback(() => setWordFeedback(null), []),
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
      send({ type: 'room:leave' });
    }, [send]),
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
    removeBot: useCallback((slotId) => send({ type: 'room:remove_bot', slotId }), [send]),
    startRoomBattle: useCallback(() => send({ type: 'room:start' }), [send]),
    returnToLobby: useCallback(() => send({ type: 'room:return_lobby' }), [send]),
    togglePause: useCallback(() => send({ type: 'battle:toggle_pause' }), [send]),
    redrawPool: useCallback(() => send({ type: 'battle:redraw_pool' }), [send]),
    submitWord: useCallback(
      (word, targetId) => send({ type: 'battle:submit_word', word, targetId }),
      [send],
    ),
    castSkill: useCallback(
      (params) => send({ type: 'battle:cast_skill', ...params }),
      [send],
    ),
  };
}
