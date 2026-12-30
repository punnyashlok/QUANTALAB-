import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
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
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Minimal default water molecule so new rooms always start with a verified physical structure
function createDefaultMolecule(): MoleculeData {
  return {
    id: 'h2o',
    name: 'Water',
    formula: 'H₂O',
    description: 'Bent polar triatomic molecule demonstrating sp³ lone-pair repulsion.',
    beginnerSummary: 'Two hydrogen atoms sit at an angle on one oxygen atom, giving water its gentle V-shape and electric polarity.',
    studentSummary: 'Oxygen carries two bonding pairs and two lone pairs (sp³), compressing the H–O–H angle from 109.47° to 104.45°.',
    researcherSummary: 'C₂v equilibrium geometry (r_OH = 0.9584 Å, θ_HOH = 104.45°, μ = 1.855 D, vertical IP ≈ 12.62 eV).',
    pointGroup: 'C₂v',
    dipoleMomentD: 1.855,
    homoLumoGapEv: 10.1,
    hybridization: 'sp³',
    geometryName: 'Bent',
    idealAngleDeg: 104.45,
    atoms: [
      { id: 'O1', element: 'O', x: 0, y: 0.12, z: 0 },
      { id: 'H1', element: 'H', x: 0.757, y: -0.466, z: 0 },
      { id: 'H2', element: 'H', x: -0.757, y: -0.466, z: 0 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'O1', targetId: 'H1', order: 1 },
      { id: 'b2', sourceId: 'O1', targetId: 'H2', order: 1 },
    ],
    updatedAt: Date.now(),
  };
}

interface RoomRecord {
  state: RoomStateSnapshot;
  clients: Map<WebSocket, string>; // ws -> participantId
  lastActiveAt: number;
}

const rooms = new Map<string, RoomRecord>();

function sanitizeRoomId(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
  return cleaned || 'LAB-01';
}

function clampText(text: unknown, maxLen: number): string {
  if (typeof text !== 'string') return '';
  return text.trim().slice(0, maxLen);
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

const VALID_ELEMENTS = new Set(['H', 'He', 'Be', 'B', 'C', 'N', 'O', 'F', 'Na', 'Si', 'P', 'S', 'Cl', 'Br', 'I', 'Xe']);
const VALID_ROLES = new Set<LearningMode>(['beginner', 'student', 'researcher']);

function sanitizeAtom(raw: AtomNode): AtomNode | null {
  if (!raw || typeof raw.id !== 'string' || !VALID_ELEMENTS.has(raw.element)) return null;
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y) || !isFiniteNumber(raw.z)) return null;
  return {
    id: raw.id.slice(0, 48),
    element: raw.element,
    x: Math.max(-25, Math.min(25, raw.x)),
    y: Math.max(-25, Math.min(25, raw.y)),
    z: Math.max(-25, Math.min(25, raw.z)),
    charge: isFiniteNumber(raw.charge) ? Math.max(-4, Math.min(4, Math.round(raw.charge))) : 0,
    label: typeof raw.label === 'string' ? raw.label.slice(0, 24) : undefined,
  };
}

function sanitizeBond(raw: BondEdge): BondEdge | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.sourceId !== 'string' || typeof raw.targetId !== 'string') {
    return null;
  }
  if (raw.sourceId === raw.targetId) return null;
  const order = raw.order === 2 ? 2 : raw.order === 3 ? 3 : 1;
  return {
    id: raw.id.slice(0, 48),
    sourceId: raw.sourceId.slice(0, 48),
    targetId: raw.targetId.slice(0, 48),
    order,
  };
}

function sanitizeQuantumState(raw: QuantumState): QuantumState | null {
  if (!raw || !isFiniteNumber(raw.n) || !isFiniteNumber(raw.l) || !isFiniteNumber(raw.m)) return null;
  const n = Math.max(1, Math.min(5, Math.round(raw.n)));
  const l = Math.max(0, Math.min(n - 1, Math.round(raw.l)));
  const m = Math.max(-l, Math.min(l, Math.round(raw.m)));
  const z = isFiniteNumber(raw.atomicNumber) ? Math.max(1, Math.min(10, Math.round(raw.atomicNumber))) : 1;
  return { n, l, m, atomicNumber: z };
}

function getOrCreateRoom(roomId: string, initialMolecule?: MoleculeData): RoomRecord {
  const id = sanitizeRoomId(roomId);
  let room = rooms.get(id);
  if (!room) {
    room = {
      state: {
        roomId: id,
        molecule: initialMolecule ? sanitizeMolecule(initialMolecule) : createDefaultMolecule(),
        quantumState: { n: 2, l: 1, m: 0, atomicNumber: 1 },
        targetState: { n: 3, l: 2, m: 0, atomicNumber: 1 },
        activeTransition: null,
        annotations: [],
        messages: [],
        participants: [],
        revision: 1,
      },
      clients: new Map(),
      lastActiveAt: Date.now(),
    };
    rooms.set(id, room);
  }
  room.lastActiveAt = Date.now();
  return room;
}

function sanitizeMolecule(raw: MoleculeData): MoleculeData {
  if (!raw || !Array.isArray(raw.atoms) || !Array.isArray(raw.bonds)) {
    return createDefaultMolecule();
  }
  const atoms: AtomNode[] = [];
  const seenAtomIds = new Set<string>();
  for (const a of raw.atoms.slice(0, 80)) {
    const clean = sanitizeAtom(a);
    if (clean && !seenAtomIds.has(clean.id)) {
      seenAtomIds.add(clean.id);
      atoms.push(clean);
    }
  }
  const bonds: BondEdge[] = [];
  const seenBondIds = new Set<string>();
  for (const b of raw.bonds.slice(0, 120)) {
    const clean = sanitizeBond(b);
    if (clean && !seenBondIds.has(clean.id) && seenAtomIds.has(clean.sourceId) && seenAtomIds.has(clean.targetId)) {
      seenBondIds.add(clean.id);
      bonds.push(clean);
    }
  }
  return {
    id: typeof raw.id === 'string' ? raw.id.slice(0, 48) : 'custom',
    name: clampText(raw.name, 60) || 'Custom Molecule',
    formula: clampText(raw.formula, 40) || 'Custom',
    description: clampText(raw.description, 240),
    beginnerSummary: clampText(raw.beginnerSummary, 280),
    studentSummary: clampText(raw.studentSummary, 280),
    researcherSummary: clampText(raw.researcherSummary, 280),
    pointGroup: clampText(raw.pointGroup, 16) || 'C₁',
    dipoleMomentD: isFiniteNumber(raw.dipoleMomentD) ? raw.dipoleMomentD : 0,
    homoLumoGapEv: isFiniteNumber(raw.homoLumoGapEv) ? raw.homoLumoGapEv : 0,
    hybridization: clampText(raw.hybridization, 24) || 'Mixed',
    geometryName: clampText(raw.geometryName, 40) || 'Custom 3D',
    idealAngleDeg: isFiniteNumber(raw.idealAngleDeg) ? raw.idealAngleDeg : null,
    atoms: atoms.length > 0 ? atoms : createDefaultMolecule().atoms,
    bonds,
    isCustom: Boolean(raw.isCustom),
    updatedAt: Date.now(),
  };
}

function sendJson(ws: WebSocket, payload: ServerCollabEvent) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: RoomRecord, payload: ServerCollabEvent, exclude?: WebSocket) {
  const encoded = JSON.stringify(payload);
  for (const client of room.clients.keys()) {
    if (client !== exclude && client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  }
}

// Periodic cleanup for idle empty rooms
setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 60 * 6;
  for (const [id, room] of rooms.entries()) {
    if (room.clients.size === 0 && room.lastActiveAt < cutoff) {
      rooms.delete(id);
    }
  }
}, 1000 * 60 * 15).unref();

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      totalParticipants: Array.from(rooms.values()).reduce((sum, r) => sum + r.clients.size, 0),
    });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const id = sanitizeRoomId(req.params.roomId);
    const room = rooms.get(id);
    if (!room) {
      res.status(404).json({ exists: false, roomId: id, participantCount: 0 });
      return;
    }
    res.json({
      exists: true,
      roomId: id,
      participantCount: room.clients.size,
      moleculeName: room.state.molecule.name,
      revision: room.state.revision,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let currentRoom: RoomRecord | null = null;
    let currentParticipantId: string | null = null;

    ws.on('message', (rawData) => {
      let msg: ClientCollabEvent;
      try {
        msg = JSON.parse(String(rawData)) as ClientCollabEvent;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid JSON payload' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'room:join') {
        // Leave previous room cleanly if switching rooms
        if (currentRoom && currentParticipantId) {
          currentRoom.clients.delete(ws);
          currentRoom.state.participants = currentRoom.state.participants.filter(
            (p) => p.id !== currentParticipantId,
          );
          broadcast(currentRoom, { type: 'presence:left', participantId: currentParticipantId });
        }

        const roomId = sanitizeRoomId(msg.roomId);
        const room = getOrCreateRoom(roomId, msg.initialMolecule);
        const pId = clampText(msg.participant?.id, 64) || `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const pName = clampText(msg.participant?.name, 32) || 'Researcher';
        const pColor = /^#[0-9a-fA-F]{6}$/.test(msg.participant?.color || '') ? msg.participant.color : '#38BDF8';
        const pRole: LearningMode = VALID_ROLES.has(msg.participant?.role) ? msg.participant.role : 'student';

        const participant: RoomParticipant = {
          id: pId,
          name: pName,
          color: pColor,
          role: pRole,
          selectedAtomId: null,
          lastSeen: Date.now(),
        };

        currentRoom = room;
        currentParticipantId = pId;
        room.clients.set(ws, pId);
        room.state.participants = [
          ...room.state.participants.filter((p) => p.id !== pId),
          participant,
        ];
        room.lastActiveAt = Date.now();

        sendJson(ws, { type: 'room:state', state: room.state });
        broadcast(room, { type: 'presence:joined', participant }, ws);
        return;
      }

      if (!currentRoom || !currentParticipantId) {
        sendJson(ws, { type: 'error', message: 'Join a collaboration room first.' });
        return;
      }

      currentRoom.lastActiveAt = Date.now();

      switch (msg.type) {
        case 'room:request_sync': {
          sendJson(ws, { type: 'room:state', state: currentRoom.state });
          break;
        }
        case 'presence:update': {
          const existing = currentRoom.state.participants.find((p) => p.id === currentParticipantId);
          if (!existing) break;
          if (msg.role && VALID_ROLES.has(msg.role)) existing.role = msg.role;
          if (msg.name) existing.name = clampText(msg.name, 32) || existing.name;
          if (msg.selectedAtomId !== undefined) {
            existing.selectedAtomId = typeof msg.selectedAtomId === 'string' ? msg.selectedAtomId.slice(0, 48) : null;
          }
          existing.lastSeen = Date.now();
          broadcast(currentRoom, { type: 'presence:updated', participant: existing });
          break;
        }
        case 'molecule:replace': {
          const clean = sanitizeMolecule(msg.molecule);
          currentRoom.state.molecule = clean;
          currentRoom.state.annotations = currentRoom.state.annotations.filter(
            (a) => !a.atomId || clean.atoms.some((atom) => atom.id === a.atomId),
          );
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'molecule:replaced',
            molecule: clean,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'atom:upsert': {
          const clean = sanitizeAtom(msg.atom);
          if (!clean) break;
          const idx = currentRoom.state.molecule.atoms.findIndex((a) => a.id === clean.id);
          if (idx >= 0) {
            currentRoom.state.molecule.atoms[idx] = clean;
          } else if (currentRoom.state.molecule.atoms.length < 80) {
            currentRoom.state.molecule.atoms.push(clean);
          }
          currentRoom.state.molecule.updatedAt = Date.now();
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'atom:upserted',
            atom: clean,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'atom:delete': {
          if (typeof msg.atomId !== 'string') break;
          const prevLen = currentRoom.state.molecule.atoms.length;
          if (prevLen <= 1) break;
          currentRoom.state.molecule.atoms = currentRoom.state.molecule.atoms.filter((a) => a.id !== msg.atomId);
          currentRoom.state.molecule.bonds = currentRoom.state.molecule.bonds.filter(
            (b) => b.sourceId !== msg.atomId && b.targetId !== msg.atomId,
          );
          currentRoom.state.annotations = currentRoom.state.annotations.filter((a) => a.atomId !== msg.atomId);
          currentRoom.state.molecule.updatedAt = Date.now();
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'atom:deleted',
            atomId: msg.atomId,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'bond:upsert': {
          const clean = sanitizeBond(msg.bond);
          if (!clean) break;
          const atomExists =
            currentRoom.state.molecule.atoms.some((a) => a.id === clean.sourceId) &&
            currentRoom.state.molecule.atoms.some((a) => a.id === clean.targetId);
          if (!atomExists) break;
          const existingIdx = currentRoom.state.molecule.bonds.findIndex(
            (b) =>
              b.id === clean.id ||
              (b.sourceId === clean.sourceId && b.targetId === clean.targetId) ||
              (b.sourceId === clean.targetId && b.targetId === clean.sourceId),
          );
          if (existingIdx >= 0) {
            currentRoom.state.molecule.bonds[existingIdx] = clean;
          } else {
            currentRoom.state.molecule.bonds.push(clean);
          }
          currentRoom.state.molecule.updatedAt = Date.now();
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'bond:upserted',
            bond: clean,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'bond:delete': {
          if (typeof msg.bondId !== 'string') break;
          currentRoom.state.molecule.bonds = currentRoom.state.molecule.bonds.filter((b) => b.id !== msg.bondId);
          currentRoom.state.molecule.updatedAt = Date.now();
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'bond:deleted',
            bondId: msg.bondId,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'quantum:state': {
          const cleanState = sanitizeQuantumState(msg.state);
          if (!cleanState) break;
          currentRoom.state.quantumState = cleanState;
          if (msg.targetState) {
            const cleanTarget = sanitizeQuantumState(msg.targetState);
            if (cleanTarget) currentRoom.state.targetState = cleanTarget;
          }
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'quantum:state_updated',
            state: currentRoom.state.quantumState,
            targetState: currentRoom.state.targetState,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'quantum:transition': {
          const from = sanitizeQuantumState(msg.transition?.from);
          const to = sanitizeQuantumState(msg.transition?.to);
          const target = sanitizeQuantumState(msg.targetState);
          if (!from || !to || !target) break;
          const cleanTransition: ActiveTransition = {
            id: clampText(msg.transition.id, 64) || `tr-${Date.now()}`,
            from,
            to,
            startedAt: Date.now(),
            durationMs: isFiniteNumber(msg.transition.durationMs)
              ? Math.max(800, Math.min(6000, msg.transition.durationMs))
              : 2400,
            photonEv: isFiniteNumber(msg.transition.photonEv) ? msg.transition.photonEv : 0,
            wavelengthNm: isFiniteNumber(msg.transition.wavelengthNm) ? msg.transition.wavelengthNm : 656.3,
            isAllowed: Boolean(msg.transition.isAllowed),
            isEmission: Boolean(msg.transition.isEmission),
            seriesName: clampText(msg.transition.seriesName, 32) || 'Transition',
          };
          currentRoom.state.activeTransition = cleanTransition;
          currentRoom.state.quantumState = to;
          currentRoom.state.targetState = target;
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'quantum:transition_triggered',
            transition: cleanTransition,
            targetState: target,
            actorId: currentParticipantId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'annotation:add': {
          const raw = msg.annotation;
          const text = clampText(raw?.text, 280);
          if (!text) break;
          if (currentRoom.state.annotations.some((a) => a.id === raw.id)) break;
          const participant = currentRoom.state.participants.find((p) => p.id === currentParticipantId);
          const annotation: RoomAnnotation = {
            id: clampText(raw.id, 64) || `ann-${Date.now()}`,
            atomId: typeof raw.atomId === 'string' ? raw.atomId.slice(0, 48) : null,
            authorId: currentParticipantId,
            authorName: participant?.name || clampText(raw.authorName, 32) || 'Researcher',
            authorColor: participant?.color || '#38BDF8',
            text,
            mode: VALID_ROLES.has(raw.mode) ? raw.mode : 'student',
            createdAt: Date.now(),
          };
          currentRoom.state.annotations = [...currentRoom.state.annotations.slice(-49), annotation];
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'annotation:added',
            annotation,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'annotation:delete': {
          if (typeof msg.annotationId !== 'string') break;
          currentRoom.state.annotations = currentRoom.state.annotations.filter((a) => a.id !== msg.annotationId);
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'annotation:deleted',
            annotationId: msg.annotationId,
            revision: currentRoom.state.revision,
          });
          break;
        }
        case 'chat:message': {
          const raw = msg.message;
          const text = clampText(raw?.text, 400);
          if (!text) break;
          if (currentRoom.state.messages.some((m) => m.id === raw.id)) break;
          const participant = currentRoom.state.participants.find((p) => p.id === currentParticipantId);
          const message: RoomMessage = {
            id: clampText(raw.id, 64) || `msg-${Date.now()}`,
            authorId: currentParticipantId,
            authorName: participant?.name || clampText(raw.authorName, 32) || 'Researcher',
            authorColor: participant?.color || '#38BDF8',
            role: participant?.role || 'student',
            text,
            createdAt: Date.now(),
          };
          currentRoom.state.messages = [...currentRoom.state.messages.slice(-99), message];
          currentRoom.state.revision += 1;
          broadcast(currentRoom, {
            type: 'chat:message',
            message,
            revision: currentRoom.state.revision,
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      if (currentRoom && currentParticipantId) {
        currentRoom.clients.delete(ws);
        // Only remove participant if no duplicate socket remains for same participantId
        const stillConnected = Array.from(currentRoom.clients.values()).includes(currentParticipantId);
        if (!stillConnected) {
          currentRoom.state.participants = currentRoom.state.participants.filter(
            (p) => p.id !== currentParticipantId,
          );
          broadcast(currentRoom, { type: 'presence:left', participantId: currentParticipantId });
        }
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`QuantaLab server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start QuantaLab server:', err);
  process.exit(1);
});
