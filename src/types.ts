export type LearningMode = 'beginner' | 'student' | 'researcher';

export type ElementSymbol =
  | 'H'
  | 'He'
  | 'Be'
  | 'B'
  | 'C'
  | 'N'
  | 'O'
  | 'F'
  | 'Na'
  | 'Si'
  | 'P'
  | 'S'
  | 'Cl'
  | 'Br'
  | 'I'
  | 'Xe';

export type MoleculeCategory =
  | 'all'
  | 'atoms'
  | 'inorganic'
  | 'hydrocarbons'
  | 'organic'
  | 'nano';

export type WorkspaceSection = 'workbench' | 'orbitals' | 'library' | 'collaborate';

export type RenderStyle = 'ball-stick' | 'space-filling' | 'wireframe';

export type QualityPreset = 'low' | 'balanced' | 'high';

export type BuilderTool = 'select' | 'add-atom' | 'bond' | 'move';

export interface AtomNode {
  id: string;
  element: ElementSymbol;
  x: number; // Angstroms
  y: number;
  z: number;
  charge?: number;
  label?: string;
}

export interface BondEdge {
  id: string;
  sourceId: string;
  targetId: string;
  order: 1 | 2 | 3;
}

export interface MoleculeData {
  id: string;
  name: string;
  formula: string;
  category?: Exclude<MoleculeCategory, 'all'>;
  description: string;
  beginnerSummary: string;
  studentSummary: string;
  researcherSummary: string;
  pointGroup: string;
  dipoleMomentD: number; // Debye
  homoLumoGapEv: number; // eV (reference)
  hybridization: string;
  geometryName: string;
  idealAngleDeg: number | null;
  atoms: AtomNode[];
  bonds: BondEdge[];
  isCustom?: boolean;
  updatedAt: number;
}

export interface QuantumState {
  n: number; // Principal quantum number (1..5)
  l: number; // Azimuthal (0..n-1)
  m: number; // Magnetic (-l..+l)
  atomicNumber: number; // Z (1..10)
}

export interface ActiveTransition {
  id: string;
  from: QuantumState;
  to: QuantumState;
  startedAt: number; // ms epoch
  durationMs: number;
  photonEv: number;
  wavelengthNm: number;
  isAllowed: boolean;
  isEmission: boolean;
  seriesName: string;
}

export interface VerificationCheck {
  id: string;
  category: 'quantum' | 'transition' | 'geometry' | 'valence' | 'normalization';
  title: string;
  status: 'pass' | 'warning' | 'fail';
  beginnerText: string;
  studentText: string;
  researcherText: string;
  measured: string;
  expected: string;
  residual?: string;
}

export interface VerificationReport {
  overallStatus: 'verified' | 'warning' | 'invalid';
  passCount: number;
  warningCount: number;
  failCount: number;
  normalizationIntegral: number;
  energyErrorEv: number;
  stericClashes: number;
  checks: VerificationCheck[];
  timestamp: number;
}

export interface HmoResult {
  applicable: boolean;
  reason?: string;
  atomIds: string[];
  energiesAlphaBeta: number[]; // E = alpha + k * beta (sorted ascending in energy: highest k first)
  eigenvectors: number[][]; // eigenvectors[moIndex][atomIndex]
  homoIndex: number;
  lumoIndex: number;
  gapBetaUnits: number;
  piElectronCount: number;
  chargeDensities: Record<string, number>;
  bondOrders: Array<{ sourceId: string; targetId: string; piOrder: number }>;
}

export interface RoomAnnotation {
  id: string;
  atomId: string | null;
  authorId: string;
  authorName: string;
  authorColor: string;
  text: string;
  mode: LearningMode;
  createdAt: number;
}

export interface RoomMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  role: LearningMode;
  text: string;
  createdAt: number;
}

export interface RoomParticipant {
  id: string;
  name: string;
  color: string;
  role: LearningMode;
  selectedAtomId: string | null;
  lastSeen: number;
}

export interface RoomStateSnapshot {
  roomId: string;
  molecule: MoleculeData;
  quantumState: QuantumState;
  targetState: QuantumState;
  activeTransition: ActiveTransition | null;
  annotations: RoomAnnotation[];
  messages: RoomMessage[];
  participants: RoomParticipant[];
  revision: number;
}

export type ClientCollabEvent =
  | {
      type: 'room:join';
      roomId: string;
      participant: { id: string; name: string; color: string; role: LearningMode };
      initialMolecule?: MoleculeData;
    }
  | { type: 'presence:update'; role?: LearningMode; selectedAtomId?: string | null; name?: string }
  | { type: 'molecule:replace'; molecule: MoleculeData }
  | { type: 'atom:upsert'; atom: AtomNode; formula?: string }
  | { type: 'atom:delete'; atomId: string }
  | { type: 'bond:upsert'; bond: BondEdge }
  | { type: 'bond:delete'; bondId: string }
  | { type: 'quantum:state'; state: QuantumState; targetState?: QuantumState }
  | { type: 'quantum:transition'; transition: ActiveTransition; targetState: QuantumState }
  | { type: 'annotation:add'; annotation: RoomAnnotation }
  | { type: 'annotation:delete'; annotationId: string }
  | { type: 'chat:message'; message: RoomMessage }
  | { type: 'room:request_sync' };

export type ServerCollabEvent =
  | { type: 'room:state'; state: RoomStateSnapshot }
  | { type: 'presence:joined'; participant: RoomParticipant }
  | { type: 'presence:left'; participantId: string }
  | { type: 'presence:updated'; participant: RoomParticipant }
  | { type: 'molecule:replaced'; molecule: MoleculeData; actorId: string; revision: number }
  | { type: 'atom:upserted'; atom: AtomNode; actorId: string; revision: number }
  | { type: 'atom:deleted'; atomId: string; actorId: string; revision: number }
  | { type: 'bond:upserted'; bond: BondEdge; actorId: string; revision: number }
  | { type: 'bond:deleted'; bondId: string; actorId: string; revision: number }
  | { type: 'quantum:state_updated'; state: QuantumState; targetState: QuantumState; actorId: string; revision: number }
  | { type: 'quantum:transition_triggered'; transition: ActiveTransition; targetState: QuantumState; actorId: string; revision: number }
  | { type: 'annotation:added'; annotation: RoomAnnotation; revision: number }
  | { type: 'annotation:deleted'; annotationId: string; revision: number }
  | { type: 'chat:message'; message: RoomMessage; revision: number }
  | { type: 'error'; message: string };
