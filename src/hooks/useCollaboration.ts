import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveTransition,
  AtomNode,
  BondEdge,
  ClientCollabEvent,
  LearningMode,
  MoleculeData,
  QuantumState,
  RoomAnnotation,
  RoomMessage,
  RoomParticipant,
  RoomStateSnapshot,
  ServerCollabEvent,
} from '../types';

const IDENTITY_KEY = 'quantalab_researcher_identity_v1';

const PARTICIPANT_COLORS = ['#38BDF8', '#F59E0B', '#10B981', '#F43F5E', '#A78BFA', '#FB923C'];

export interface LocalIdentity {
  id: string;
  name: string;
  color: string;
}

export function getOrCreateIdentity(): LocalIdentity {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalIdentity;
      if (parsed.id && parsed.name && parsed.color) return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  const suffix = Math.floor(100 + Math.random() * 899);
  const created: LocalIdentity = {
    id: `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Researcher ${suffix}`,
    color: PARTICIPANT_COLORS[Math.floor(Math.random() * PARTICIPANT_COLORS.length)],
  };
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(created));
  } catch {
    // Ignore
  }
  return created;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'offline';

interface UseCollaborationOptions {
  roomId: string;
  enabled: boolean;
  role: LearningMode;
  initialMolecule: MoleculeData;
  onRemoteRoomState: (state: RoomStateSnapshot) => void;
  onRemoteMoleculeReplace: (mol: MoleculeData) => void;
  onRemoteAtomUpsert: (atom: AtomNode) => void;
  onRemoteAtomDelete: (atomId: string) => void;
  onRemoteBondUpsert: (bond: BondEdge) => void;
  onRemoteBondDelete: (bondId: string) => void;
  onRemoteQuantumState: (state: QuantumState, target: QuantumState) => void;
  onRemoteTransition: (tr: ActiveTransition, target: QuantumState) => void;
}

export function useCollaboration(opts: UseCollaborationOptions) {
  const [identity, setIdentity] = useState<LocalIdentity>(() => getOrCreateIdentity());
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [annotations, setAnnotations] = useState<RoomAnnotation[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [revision, setRevision] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retriesRef = useRef(0);
  const callbacksRef = useRef(opts);
  callbacksRef.current = opts;
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const sendEvent = useCallback((event: ClientCollabEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!opts.enabled || !opts.roomId) {
      setStatus('disconnected');
      setParticipants([]);
      return;
    }

    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setStatus('offline');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        retriesRef.current = 0;
        setStatus('connected');
        const id = identityRef.current;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: opts.roomId,
            participant: {
              id: id.id,
              name: id.name,
              color: id.color,
              role: callbacksRef.current.role,
            },
            initialMolecule: callbacksRef.current.initialMolecule,
          } satisfies ClientCollabEvent),
        );
      };

      ws.onmessage = (evt) => {
        let msg: ServerCollabEvent;
        try {
          msg = JSON.parse(String(evt.data)) as ServerCollabEvent;
        } catch {
          return;
        }

        const cb = callbacksRef.current;
        const myId = identityRef.current.id;

        switch (msg.type) {
          case 'room:state':
            setParticipants(msg.state.participants);
            setAnnotations(msg.state.annotations);
            setMessages(msg.state.messages);
            setRevision(msg.state.revision);
            cb.onRemoteRoomState(msg.state);
            break;
          case 'presence:joined':
            setParticipants((prev) => [
              ...prev.filter((p) => p.id !== msg.participant.id),
              msg.participant,
            ]);
            break;
          case 'presence:left':
            setParticipants((prev) => prev.filter((p) => p.id !== msg.participantId));
            break;
          case 'presence:updated':
            setParticipants((prev) =>
              prev.map((p) => (p.id === msg.participant.id ? msg.participant : p)),
            );
            break;
          case 'molecule:replaced':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteMoleculeReplace(msg.molecule);
            break;
          case 'atom:upserted':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteAtomUpsert(msg.atom);
            break;
          case 'atom:deleted':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteAtomDelete(msg.atomId);
            break;
          case 'bond:upserted':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteBondUpsert(msg.bond);
            break;
          case 'bond:deleted':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteBondDelete(msg.bondId);
            break;
          case 'quantum:state_updated':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteQuantumState(msg.state, msg.targetState);
            break;
          case 'quantum:transition_triggered':
            setRevision(msg.revision);
            if (msg.actorId !== myId) cb.onRemoteTransition(msg.transition, msg.targetState);
            break;
          case 'annotation:added':
            setRevision(msg.revision);
            setAnnotations((prev) =>
              prev.some((a) => a.id === msg.annotation.id) ? prev : [...prev, msg.annotation],
            );
            break;
          case 'annotation:deleted':
            setRevision(msg.revision);
            setAnnotations((prev) => prev.filter((a) => a.id !== msg.annotationId));
            break;
          case 'chat:message':
            setRevision(msg.revision);
            setMessages((prev) =>
              prev.some((m) => m.id === msg.message.id) ? prev : [...prev, msg.message],
            );
            break;
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        wsRef.current = null;
        setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'disconnected');
        const delay = Math.min(8000, 900 * Math.pow(1.5, retriesRef.current));
        retriesRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // Close triggers controlled reconnect backoff
        ws.close();
      };
    };

    connect();

    const handleOnline = () => {
      if (!wsRef.current) connect();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [opts.enabled, opts.roomId]);

  const updateName = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 32);
      if (!clean) return;
      const next = { ...identityRef.current, name: clean };
      setIdentity(next);
      try {
        localStorage.setItem(IDENTITY_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      sendEvent({ type: 'presence:update', name: clean });
    },
    [sendEvent],
  );

  // Push role change to room
  useEffect(() => {
    if (status === 'connected') {
      sendEvent({ type: 'presence:update', role: opts.role });
    }
  }, [opts.role, status, sendEvent]);

  return {
    identity,
    updateName,
    status,
    participants,
    annotations,
    messages,
    revision,
    sendEvent,
  };
}
