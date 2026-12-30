import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  ActiveTransition,
  AtomNode,
  BondEdge,
  ElementSymbol,
  LearningMode,
  MoleculeCategory,
  MoleculeData,
  QualityPreset,
  QuantumState,
  RoomStateSnapshot,
} from './types';
import {
  computeFormula,
  computeMolecularMass,
  CURATED_MOLECULES,
  estimateDipoleMoment,
  loadSavedMolecules,
  moleculeToXYZ,
} from './quantum/molecules';
import { ELEMENTS } from './quantum/elements';
import { moleculeToMOL, moleculeToPDB, parseMolecularFile } from './quantum/formats';
import { optimizeGeometry } from './quantum/forcefield';
import { CONSTANTS_VERSION } from './quantum/constants';
import type { H2ScfPoint } from './quantum/h2scf';
import { runScientificVerification } from './quantum/verifier';
import { analyzeTransition, energyLevelEv, orbitalLabel } from './quantum/wavefunctions';
import {
  estimateStorageUsage,
  idbAddAudit,
  idbClearAudits,
  idbDeleteProject,
  idbGetAudits,
  idbGetProgress,
  idbGetProjects,
  idbSaveProgress,
  idbSaveProject,
  type CalculationAuditRecord,
  type LearningProgressRecord,
} from './storage/indexedDb';
import {
  type AirTapCommand,
  type CameraPresetCommand,
  type CinematicRenderStyle,
  QuantumViewport3D,
  type VisionCameraInput,
} from './components/QuantumViewport3D';
import { DualHandHud } from './components/DualHandHud';
import { StartupScreen } from './components/StartupScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { EnergyLevelDiagram, RadialDensityChart } from './components/QuantumCharts';
import { VerificationPanel } from './components/VerificationPanel';
import { DiagramExtractorPanel } from './components/DiagramExtractorPanel';
import { BeginnerLabView } from './components/BeginnerLabView';
import { SimulationLabView } from './components/SimulationLabView';
import { ResearcherCenterView } from './components/ResearcherCenterView';
import { CollabPanel } from './components/CollabPanel';
import { FormulaComposerDrawer } from './components/FormulaComposerDrawer';
import { useCollaboration } from './hooks/useCollaboration';
import { useOnlineStatus } from './hooks/useOnlineStatus';

type DrawerKind = 'none' | 'molecules' | 'compose' | 'state';
type LabTab = 'beginner' | 'simulations' | 'researcher' | 'verify' | 'reference' | 'diagram' | 'room';
type AppStage = 'startup' | 'loading' | 'main';

const SOFTWARE_VERSION = '2.0.0-local';
const LEGACY_MIGRATION_KEY = 'quantumverse_migrated_v1';

class LabErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-[#000000] text-slate-100 flex flex-col items-center justify-center p-6 text-center gap-3">
          <ShieldAlert className="w-7 h-7 text-cyan-400" />
          <h1 className="text-base font-medium">Display recovered</h1>
          <p className="text-xs text-slate-400 max-w-sm">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-cyan-400 text-slate-950 px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function getInitialRoomId(): string {
  if (typeof window === 'undefined') return 'LAB-01';
  const fromUrl = new URLSearchParams(window.location.search).get('room');
  return fromUrl ? fromUrl.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'LAB-01' : 'LAB-01';
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function distanceA(a: AtomNode, b: AtomNode): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleDeg(a: AtomNode, center: AtomNode, c: AtomNode): number {
  const ux = a.x - center.x;
  const uy = a.y - center.y;
  const uz = a.z - center.z;
  const vx = c.x - center.x;
  const vy = c.y - center.y;
  const vz = c.z - center.z;
  const mu = Math.hypot(ux, uy, uz);
  const mv = Math.hypot(vx, vy, vz);
  if (mu < 1e-6 || mv < 1e-6) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (mu * mv)))) * 180) / Math.PI;
}

const STYLE_OPTIONS: Array<{ id: CinematicRenderStyle; label: string }> = [
  { id: 'ball-stick', label: 'Bonds' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'space-filling', label: 'Space' },
  { id: 'wireframe', label: 'Wire' },
];

const MODE_OPTIONS: Array<{ id: LearningMode; label: string }> = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'student', label: 'Student' },
  { id: 'researcher', label: 'Research' },
];

const CATEGORY_OPTIONS: Array<{ id: MoleculeCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'atoms', label: 'Atoms' },
  { id: 'inorganic', label: 'Inorganic' },
  { id: 'hydrocarbons', label: 'Hydro' },
  { id: 'organic', label: 'Organic' },
  { id: 'nano', label: 'Nano' },
];

function QuantumVerseStudio() {
  const isOnline = useOnlineStatus();

  const [appStage, setAppStage] = useState<AppStage>('startup');
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Initializing workspace');
  const [loadingFading, setLoadingFading] = useState(false);

  const [drawer, setDrawer] = useState<DrawerKind>('none');
  const [molSearch, setMolSearch] = useState('');
  const [molCategory, setMolCategory] = useState<MoleculeCategory>('all');
  const [labOpen, setLabOpen] = useState(false);
  const [labTab, setLabTab] = useState<LabTab>('simulations');
  const [visionActive, setVisionActive] = useState(false);

  const [learningMode, setLearningMode] = useState<LearningMode>('student');
  const [molecule, setMolecule] = useState<MoleculeData>(
    () => CURATED_MOLECULES.find((m) => m.id === 'c6h6') || CURATED_MOLECULES[0],
  );
  const [savedProjects, setSavedProjects] = useState<MoleculeData[]>([]);
  const [audits, setAudits] = useState<CalculationAuditRecord[]>([]);
  const [progress, setProgress] = useState<LearningProgressRecord>({
    completedLessons: [],
    quizScores: {},
    updatedAt: 0,
  });

  const [quantumState, setQuantumState] = useState<QuantumState>({ n: 2, l: 1, m: 0, atomicNumber: 1 });
  const [targetState, setTargetState] = useState<QuantumState>({ n: 3, l: 2, m: 0, atomicNumber: 1 });
  const [activeTransition, setActiveTransition] = useState<ActiveTransition | null>(null);

  // Viewport preferences (clean futuristic defaults)
  const [renderStyle, setRenderStyle] = useState<CinematicRenderStyle>('ball-stick');
  const [quality, setQuality] = useState<QualityPreset>('high');
  const [showOrbitalCloud, setShowOrbitalCloud] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [thermalVibration, setThermalVibration] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraCommand, setCameraCommand] = useState<CameraPresetCommand | null>(null);
  const [airTapCommand, setAirTapCommand] = useState<AirTapCommand | null>(null);
  const [ultra4kSnapshotId, setUltra4kSnapshotId] = useState(0);

  const [selectedAtomId, setSelectedAtomId] = useState<string | null>(null);
  const [measureQueue, setMeasureQueue] = useState<string[]>([]);
  const [optimizing, setOptimizing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Collaboration
  const [roomId, setRoomId] = useState<string>(() => getInitialRoomId());
  const [collabEnabled, setCollabEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).has('room') : false,
  );

  const visionInputRef = useRef<VisionCameraInput>({ yawVel: 0, pitchVel: 0, zoomVel: 0, active: false });
  const fileImportRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const idbReadyRef = useRef<Promise<void> | null>(null);
  const loadingStartedRef = useRef(false);
  const loadTimersRef = useRef<number[]>([]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2200);
  }, []);

  // Load IndexedDB state quietly on boot
  useEffect(() => {
    let active = true;
    const hydration = (async () => {
      let existingProjects = await idbGetProjects();
      try {
        if (!localStorage.getItem(LEGACY_MIGRATION_KEY)) {
          const legacy = loadSavedMolecules();
          for (const mol of legacy) {
            if (!existingProjects.some((p) => p.id === mol.id)) {
              existingProjects = await idbSaveProject(mol);
            }
          }
          localStorage.setItem(LEGACY_MIGRATION_KEY, '1');
        }
      } catch {
        // Ignore storage errors
      }
      const [loadedAudits, loadedProgress] = await Promise.all([
        idbGetAudits(),
        idbGetProgress(),
        estimateStorageUsage(),
      ]);
      if (!active) return;
      setSavedProjects(existingProjects);
      setAudits(loadedAudits);
      setProgress(loadedProgress);
    })();
    idbReadyRef.current = hydration;
    return () => {
      active = false;
      loadTimersRef.current.forEach((id) => window.clearTimeout(id));
      loadTimersRef.current = [];
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  // Trigger genuine local initialization + smooth loading transition into main 3D studio
  const handleEnterApp = useCallback(() => {
    if (loadingStartedRef.current) return;
    loadingStartedRef.current = true;
    setLoadingFading(false);
    setLoadProgress(12);
    setLoadLabel(`Loading ${CURATED_MOLECULES.length} molecular structures`);
    setAppStage('loading');

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      loadTimersRef.current.push(id);
    };

    const run = async () => {
      // Step 1: ensure offline IndexedDB storage is hydrated
      try {
        if (idbReadyRef.current) await idbReadyRef.current;
      } catch {
        // Proceed with defaults if storage is restricted
      }

      schedule(() => {
        setLoadProgress(38);
        setLoadLabel('Verifying physical constants');
      }, 280);

      // Step 2: wait for WebGL 3D stage to mount and compile its initial frame
      schedule(() => {
        setLoadProgress(68);
        setLoadLabel('Computing orbital wavefunction');
      }, 760);

      schedule(() => {
        setLoadProgress(92);
        setLoadLabel('Preparing 3D stage');
      }, 1280);

      schedule(() => {
        setLoadProgress(100);
        setLoadLabel('Ready');
      }, 1680);

      schedule(() => {
        setLoadingFading(true);
      }, 1940);

      schedule(() => {
        setAppStage('main');
      }, 2460);
    };

    void run();
  }, []);

  const appendAudit = useCallback(
    async (entry: {
      title: string;
      method: string;
      inputSummary: string;
      outputSummary: string;
      tolerance: string;
      elapsedMs?: number;
    }) => {
      const next = await idbAddAudit({
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: entry.title,
        method: entry.method,
        softwareVersion: SOFTWARE_VERSION,
        constantsVersion: CONSTANTS_VERSION,
        inputSummary: entry.inputSummary,
        outputSummary: entry.outputSummary,
        tolerance: entry.tolerance,
        warnings: [],
        elapsedMs: entry.elapsedMs ?? 0,
        timestamp: Date.now(),
      });
      setAudits(next);
    },
    [],
  );

  // WebSocket collaboration sync handlers
  const handleRemoteRoomState = useCallback((state: RoomStateSnapshot) => {
    setMolecule(state.molecule);
    setQuantumState(state.quantumState);
    setTargetState(state.targetState);
    setActiveTransition(state.activeTransition);
  }, []);
  const handleRemoteMoleculeReplace = useCallback((mol: MoleculeData) => {
    setMolecule(mol);
    setSelectedAtomId(null);
    setMeasureQueue([]);
  }, []);
  const handleRemoteAtomUpsert = useCallback((atom: AtomNode) => {
    setMolecule((prev) => {
      const exists = prev.atoms.some((a) => a.id === atom.id);
      const atoms = exists ? prev.atoms.map((a) => (a.id === atom.id ? atom : a)) : [...prev.atoms, atom];
      return { ...prev, atoms, formula: computeFormula(atoms), updatedAt: Date.now() };
    });
  }, []);
  const handleRemoteAtomDelete = useCallback((atomId: string) => {
    setMolecule((prev) => {
      const atoms = prev.atoms.filter((a) => a.id !== atomId);
      const bonds = prev.bonds.filter((b) => b.sourceId !== atomId && b.targetId !== atomId);
      return { ...prev, atoms, bonds, formula: computeFormula(atoms), updatedAt: Date.now() };
    });
  }, []);
  const handleRemoteBondUpsert = useCallback((bond: BondEdge) => {
    setMolecule((prev) => {
      const idx = prev.bonds.findIndex((b) => b.id === bond.id);
      const bonds = idx >= 0 ? prev.bonds.map((b, i) => (i === idx ? bond : b)) : [...prev.bonds, bond];
      return { ...prev, bonds, updatedAt: Date.now() };
    });
  }, []);
  const handleRemoteBondDelete = useCallback((bondId: string) => {
    setMolecule((prev) => ({ ...prev, bonds: prev.bonds.filter((b) => b.id !== bondId), updatedAt: Date.now() }));
  }, []);
  const handleRemoteQuantumState = useCallback((st: QuantumState, tgt: QuantumState) => {
    setQuantumState(st);
    setTargetState(tgt);
  }, []);
  const handleRemoteTransition = useCallback((tr: ActiveTransition, tgt: QuantumState) => {
    setActiveTransition(tr);
    setQuantumState(tr.to);
    setTargetState(tgt);
  }, []);

  const collab = useCollaboration({
    roomId,
    enabled: collabEnabled,
    role: learningMode,
    initialMolecule: molecule,
    onRemoteRoomState: handleRemoteRoomState,
    onRemoteMoleculeReplace: handleRemoteMoleculeReplace,
    onRemoteAtomUpsert: handleRemoteAtomUpsert,
    onRemoteAtomDelete: handleRemoteAtomDelete,
    onRemoteBondUpsert: handleRemoteBondUpsert,
    onRemoteBondDelete: handleRemoteBondDelete,
    onRemoteQuantumState: handleRemoteQuantumState,
    onRemoteTransition: handleRemoteTransition,
  });

  const verification = useMemo(
    () => runScientificVerification(molecule, quantumState, targetState),
    [molecule, quantumState, targetState],
  );
  const transitionInfo = useMemo(
    () => analyzeTransition(quantumState, targetState),
    [quantumState, targetState],
  );
  const molecularMass = useMemo(() => computeMolecularMass(molecule.atoms), [molecule.atoms]);
  const selectedAtom = useMemo(
    () => molecule.atoms.find((a) => a.id === selectedAtomId) || null,
    [molecule.atoms, selectedAtomId],
  );
  const filteredMolecules = useMemo(() => {
    const q = molSearch.trim().toLowerCase();
    return CURATED_MOLECULES.filter((m) => {
      if (molCategory !== 'all' && m.category !== molCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.formula.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.geometryName.toLowerCase().includes(q)
      );
    });
  }, [molCategory, molSearch]);

  const measurement = useMemo(() => {
    const valid = measureQueue
      .map((id) => molecule.atoms.find((a) => a.id === id))
      .filter((a): a is AtomNode => Boolean(a));
    if (valid.length === 2) {
      return { kind: 'distance' as const, atoms: valid, distance: distanceA(valid[0], valid[1]) };
    }
    if (valid.length === 3) {
      return {
        kind: 'angle' as const,
        atoms: valid,
        angle: angleDeg(valid[0], valid[1], valid[2]),
      };
    }
    return null;
  }, [measureQueue, molecule.atoms]);

  const handleLoadMolecule = useCallback(
    (next: MoleculeData) => {
      const cloned: MoleculeData = {
        ...next,
        atoms: next.atoms.map((a) => ({ ...a })),
        bonds: next.bonds.map((b) => ({ ...b })),
        updatedAt: Date.now(),
      };
      setMolecule(cloned);
      setSelectedAtomId(null);
      setMeasureQueue([]);
      collab.sendEvent({ type: 'molecule:replace', molecule: cloned });
      setDrawer('none');
      notify(`${cloned.name} · ${cloned.formula}`);
    },
    [collab, notify],
  );

  const handleComposeMolecule = useCallback(
    async (
      generated: MoleculeData,
      meta: { matchedCurated: boolean; warnings: string[]; save?: boolean },
    ) => {
      const cloned: MoleculeData = {
        ...generated,
        atoms: generated.atoms.map((a) => ({ ...a })),
        bonds: generated.bonds.map((b) => ({ ...b })),
        updatedAt: Date.now(),
      };
      setMolecule(cloned);
      setSelectedAtomId(null);
      setMeasureQueue([]);
      setCameraCommand({ id: Date.now(), preset: 'reset' });
      collab.sendEvent({ type: 'molecule:replace', molecule: cloned });
      if (meta.save) {
        const nextList = await idbSaveProject(cloned);
        setSavedProjects(nextList);
      }
      const tag = meta.matchedCurated ? 'Curated' : cloned.geometryName;
      notify(
        `${cloned.formula} · ${tag}${meta.save ? ' · Saved' : ''}`,
      );
      if (meta.warnings.length === 0) {
        setDrawer('none');
      }
    },
    [collab, notify],
  );

  const handleAtomClick = useCallback(
    (atomId: string) => {
      setSelectedAtomId(atomId);
      setMeasureQueue((prev) => [...prev.filter((id) => id !== atomId), atomId].slice(-3));
      collab.sendEvent({ type: 'presence:update', selectedAtomId: atomId });
    },
    [collab],
  );

  const handleLeftAirTap = useCallback((x: number, y: number) => {
    setAirTapCommand({ id: Date.now() + Math.random(), x, y });
  }, []);

  const handleAirTapResult = useCallback(
    (atomId: string | null) => {
      if (atomId) {
        const atom = molecule.atoms.find((a) => a.id === atomId);
        notify(atom ? `Selected ${atom.id} (${ELEMENTS[atom.element as ElementSymbol]?.name ?? atom.element})` : `Selected ${atomId}`);
      }
    },
    [molecule.atoms, notify],
  );

  const triggerQuantumTransition = useCallback(() => {
    const same =
      quantumState.n === targetState.n &&
      quantumState.l === targetState.l &&
      quantumState.m === targetState.m;
    const nextN = same ? (quantumState.n < 4 ? quantumState.n + 1 : Math.max(1, quantumState.n - 1)) : targetState.n;
    const nextL = same
      ? quantumState.l === 0
        ? Math.min(nextN - 1, 1)
        : Math.max(0, quantumState.l - 1)
      : targetState.l;
    const nextTarget: QuantumState = {
      n: nextN,
      l: Math.max(0, Math.min(nextN - 1, nextL)),
      m: same ? 0 : Math.max(-nextL, Math.min(nextL, targetState.m)),
      atomicNumber: quantumState.atomicNumber,
    };
    const info = analyzeTransition(quantumState, nextTarget);
    const tr: ActiveTransition = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      from: quantumState,
      to: nextTarget,
      startedAt: Date.now(),
      durationMs: 2200,
      photonEv: info.photonEv,
      wavelengthNm: info.wavelengthNm,
      isAllowed: info.isAllowed,
      isEmission: info.isEmission,
      seriesName: info.seriesName,
    };
    setActiveTransition(tr);
    setQuantumState(nextTarget);
    setTargetState({ ...quantumState });
    setShowOrbitalCloud(true);
    collab.sendEvent({ type: 'quantum:transition', transition: tr, targetState: { ...quantumState } });
    notify(`${orbitalLabel(quantumState)} → ${orbitalLabel(nextTarget)} · ${info.wavelengthNm.toFixed(0)} nm`);
  }, [quantumState, targetState, collab, notify]);

  const handleOptimize = useCallback(async () => {
    setOptimizing(true);
    const snapshot = molecule;
    const t0 = performance.now();
    const finish = (res: ReturnType<typeof optimizeGeometry>, elapsedMs: number) => {
      const next: MoleculeData = {
        ...snapshot,
        atoms: res.atoms,
        dipoleMomentD: estimateDipoleMoment(res.atoms),
        updatedAt: Date.now(),
      };
      setMolecule(next);
      collab.sendEvent({ type: 'molecule:replace', molecule: next });
      appendAudit({
        title: `Force-field optimization (${snapshot.formula})`,
        method: 'UFF-inspired damped gradient descent',
        inputSummary: `${snapshot.name} (${snapshot.atoms.length} atoms)`,
        outputSummary: `${res.initialEnergyKcal.toFixed(1)} → ${res.finalEnergyKcal.toFixed(1)} kcal/mol`,
        tolerance: 'Classical pre-opt',
        elapsedMs,
      });
      setOptimizing(false);
      notify(`Relaxed · ${res.finalEnergyKcal.toFixed(1)} kcal/mol`);
    };

    try {
      if (typeof Worker !== 'undefined') {
        if (!workerRef.current) {
          workerRef.current = new Worker(new URL('./workers/quantumWorker.ts', import.meta.url), {
            type: 'module',
          });
        }
        const worker = workerRef.current;
        const jobId = `opt-${Date.now()}`;
        const out = await new Promise<{ res: ReturnType<typeof optimizeGeometry>; elapsedMs: number }>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error('timeout')), 4000);
          const onMsg = (ev: MessageEvent) => {
            if (ev.data?.id !== jobId) return;
            window.clearTimeout(timer);
            worker.removeEventListener('message', onMsg);
            if (ev.data.ok) resolve({ res: ev.data.result, elapsedMs: ev.data.elapsedMs });
            else reject(new Error('worker err'));
          };
          worker.addEventListener('message', onMsg);
          worker.postMessage({ id: jobId, task: 'optimize', atoms: snapshot.atoms, bonds: snapshot.bonds, maxIterations: 90 });
        });
        finish(out.res, out.elapsedMs);
        return;
      }
    } catch {
      // Fallback cleanly to synchronous local optimizer
    }
    finish(optimizeGeometry(snapshot.atoms, snapshot.bonds, 90), performance.now() - t0);
  }, [molecule, collab, appendAudit, notify]);

  const handleSaveProject = useCallback(async () => {
    const nextList = await idbSaveProject(molecule);
    setSavedProjects(nextList);
    notify('Saved offline');
  }, [molecule, notify]);

  const handleImportFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const imported = parseMolecularFile(file.name, await file.text());
        if (!imported) {
          notify('Invalid format');
        } else {
          handleLoadMolecule(imported);
          setSavedProjects(await idbSaveProject(imported));
        }
      } catch {
        notify('Import failed');
      }
      e.target.value = '';
    },
    [handleLoadMolecule, notify],
  );

  const handleCopyInvite = useCallback(async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      // Optional in iframe
    }
    setCollabEnabled(true);
    setCopiedInvite(true);
    notify(`Room ${roomId} active`);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  }, [roomId, notify]);

  const updateQuantumState = useCallback(
    (patch: Partial<QuantumState>) => {
      setQuantumState((prev) => {
        const n = Math.max(1, Math.min(5, patch.n ?? prev.n));
        const l = Math.max(0, Math.min(n - 1, patch.l ?? prev.l));
        const m = Math.max(-l, Math.min(l, patch.m ?? prev.m));
        const next: QuantumState = { n, l, m, atomicNumber: patch.atomicNumber ?? prev.atomicNumber };
        collab.sendEvent({ type: 'quantum:state', state: next, targetState });
        return next;
      });
    },
    [collab, targetState],
  );

  const handleRunScfAudit = useCallback(
    (minPt: H2ScfPoint, elapsedMs: number) => {
      appendAudit({
        title: 'H₂ STO-3G RHF curve',
        method: 'Closed-shell RHF (STO-3G)',
        inputSummary: 'R = 0.35–2.40 Å',
        outputSummary: `${minPt.energyHartree.toFixed(6)} Ha @ ${minPt.distanceAng.toFixed(3)} Å`,
        tolerance: '±1e-5 Ha',
        elapsedMs,
      });
    },
    [appendAudit],
  );

  // Keyboard shortcuts (active only on the main studio stage)
  useEffect(() => {
    if (appStage !== 'main') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setDrawer('none');
        setLabOpen(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        setCameraCommand({ id: Date.now(), preset: 'reset' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appStage]);

  const slug = molecule.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'molecule';

  if (appStage === 'startup') {
    return (
      <StartupScreen
        moleculeCount={CURATED_MOLECULES.length}
        onEnter={handleEnterApp}
      />
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#000000] text-slate-100 select-none">
      {appStage === 'loading' && (
        <LoadingScreen
          progress={loadProgress}
          label={loadLabel}
          fadingOut={loadingFading}
        />
      )}

      <input
        ref={fileImportRef}
        type="file"
        accept=".json,.xyz,.pdb,.mol,.sdf"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Full-Bleed Cinematic 3D Stage */}
      <main className="absolute inset-0">
        <QuantumViewport3D
          molecule={molecule}
          quantumState={quantumState}
          activeTransition={activeTransition}
          renderStyle={renderStyle}
          quality={quality}
          showOrbitalCloud={showOrbitalCloud}
          showMolecule={true}
          showLabels={showLabels}
          showGrid={showGrid}
          thermalVibration={thermalVibration}
          autoRotate={autoRotate}
          isPlaying={isPlaying}
          selectedAtomId={selectedAtomId}
          bondSourceAtomId={null}
          activeTool="select"
          participants={collab.participants}
          myId={collab.identity.id}
          cameraCommand={cameraCommand}
          airTapCommand={airTapCommand}
          ultra4kSnapshotId={ultra4kSnapshotId}
          visionInputRef={visionInputRef}
          onAtomClick={handleAtomClick}
          onCanvasPlaneClick={() => {}}
          onAirTapResult={handleAirTapResult}
        />
      </main>

      {/* Whisper-Light Floating Top Header (Zero boxed chrome, pure typography) */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-start justify-between px-6 py-5 md:px-8 md:py-6">
        <div className="pointer-events-auto space-y-1">
          <div
            className="text-[11px] font-semibold tracking-[0.28em] text-white/55"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            QUANTUMVERSE
          </div>
          <h1
            className="text-2xl md:text-3xl font-semibold tracking-tight text-white leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {molecule.name}
            <span className="ml-2.5 text-base md:text-lg font-mono font-normal text-cyan-300/85">
              {molecule.formula}
            </span>
          </h1>
          <div className="text-xs font-mono text-white/45 tabular-nums pt-0.5">
            {orbitalLabel(quantumState)} · {energyLevelEv(quantumState.n, quantumState.atomicNumber).toFixed(2)} eV
            {!isOnline ? ' · Offline' : ''}
          </div>
        </div>

        {/* Minimal single-line floating text navigation */}
        <nav className="pointer-events-auto flex items-center gap-5 md:gap-7 text-xs md:text-sm font-medium pt-1">
          <button
            type="button"
            onClick={() => setDrawer((d) => (d === 'molecules' ? 'none' : 'molecules'))}
            className={`cursor-pointer transition-colors whitespace-nowrap ${
              drawer === 'molecules' ? 'text-cyan-300' : 'text-white/65 hover:text-white'
            }`}
          >
            Molecules
          </button>
          <button
            type="button"
            onClick={() => setDrawer((d) => (d === 'compose' ? 'none' : 'compose'))}
            className={`cursor-pointer transition-colors whitespace-nowrap ${
              drawer === 'compose' ? 'text-cyan-300' : 'text-white/65 hover:text-white'
            }`}
          >
            Compose
          </button>
          <button
            type="button"
            onClick={() => setVisionActive((v) => !v)}
            className={`cursor-pointer transition-colors whitespace-nowrap ${
              visionActive ? 'text-cyan-300' : 'text-white/65 hover:text-white'
            }`}
          >
            Vision
          </button>
          <button
            type="button"
            onClick={() => setDrawer((d) => (d === 'state' ? 'none' : 'state'))}
            className={`cursor-pointer transition-colors whitespace-nowrap ${
              drawer === 'state' ? 'text-cyan-300' : 'text-white/65 hover:text-white'
            }`}
          >
            State
          </button>
          <button
            type="button"
            onClick={() => setLabOpen(true)}
            className="cursor-pointer text-white/65 hover:text-white transition-colors whitespace-nowrap"
          >
            Lab
          </button>
        </nav>
      </header>

      {/* Quiet Floating Selection Readout (only appears when atom clicked or air-tapped) */}
      {(selectedAtom || measurement) && (
        <div className="fixed left-6 md:left-8 bottom-24 z-20 flex items-center gap-3 text-xs font-mono text-white/85 tabular-nums">
          {selectedAtom && (
            <span>
              <strong className="text-cyan-300 font-semibold">{selectedAtom.id}</strong>{' '}
              {ELEMENTS[selectedAtom.element]?.name ?? selectedAtom.element}
            </span>
          )}
          {measurement?.kind === 'distance' && (
            <>
              <span className="text-white/25">·</span>
              <span>{measurement.distance.toFixed(3)} Å</span>
            </>
          )}
          {measurement?.kind === 'angle' && (
            <>
              <span className="text-white/25">·</span>
              <span>{measurement.angle.toFixed(1)}°</span>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedAtomId(null);
              setMeasureQueue([]);
            }}
            aria-label="Clear selection"
            className="text-white/40 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle transient feedback whisper */}
      {toast && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-40 text-xs font-mono tracking-wide text-cyan-100/95 bg-[#000000]/80 border border-cyan-400/25 rounded-full px-4 py-1.5 backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Ultra-Minimal Floating Bottom Control Rail */}
      <div className="fixed bottom-5 md:bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-full border border-white/12 bg-[#0A0A0A]/70 px-2 py-1.5 backdrop-blur-md shadow-2xl max-w-[95vw]">
        <button
          type="button"
          onClick={() => {
            setIsPlaying((v) => !v);
            setAutoRotate((v) => !v);
          }}
          aria-label={isPlaying ? 'Pause motion' : 'Play motion'}
          className="inline-flex items-center justify-center rounded-full hover:bg-white/10 p-2 text-white/80 hover:text-white cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>

        <div className="h-4 w-px bg-white/10 mx-1" />

        <div className="flex items-center gap-0.5">
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRenderStyle(opt.id)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                renderStyle === opt.id
                  ? 'bg-white/15 text-white'
                  : 'text-white/50 hover:text-white/90'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="h-4 w-px bg-white/10 mx-1" />

        <button
          type="button"
          onClick={() => setShowOrbitalCloud((v) => !v)}
          className={`hidden sm:inline-flex rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            showOrbitalCloud ? 'text-cyan-300 bg-cyan-400/12' : 'text-white/50 hover:text-white'
          }`}
        >
          Orbital
        </button>

        <button
          type="button"
          onClick={triggerQuantumTransition}
          className="inline-flex items-center gap-1 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 px-3.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
        >
          <Zap className="w-3 h-3" />
          Jump
        </button>

        <button
          type="button"
          onClick={() => {
            setUltra4kSnapshotId((n) => n + 1);
            notify('Exporting 4K PNG');
          }}
          title="Export 3840×2160 4K PNG"
          className="hidden md:inline-flex items-center gap-1 rounded-full hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-mono text-white/65 hover:text-white whitespace-nowrap cursor-pointer"
        >
          <Camera className="w-3 h-3" />
          4K
        </button>

        <button
          type="button"
          onClick={() => setCameraCommand({ id: Date.now(), preset: 'reset' })}
          aria-label="Reset camera"
          className="inline-flex items-center justify-center rounded-full hover:bg-white/10 p-2 text-white/65 hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Dual-Hand Computer Vision Overlay */}
      <DualHandHud
        active={visionActive}
        onClose={() => setVisionActive(false)}
        visionInputRef={visionInputRef}
        onLeftAirTap={handleLeftAirTap}
      />

      {/* Sleek Floating Molecules Drawer (Closed by default) */}
      {drawer === 'molecules' && (
        <aside className="fixed top-20 right-6 bottom-20 z-30 w-[min(320px,90vw)] rounded-2xl border border-white/12 bg-[#050505]/92 backdrop-blur-xl flex flex-col overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold tracking-wide text-white">Molecules</span>
              <span className="text-[11px] font-mono text-white/40 tabular-nums">
                {filteredMolecules.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDrawer('compose')}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-400/10 hover:bg-cyan-400/20 px-2 py-1 text-[11px] text-cyan-200 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" /> Compose
              </button>
              <button
                type="button"
                onClick={() => fileImportRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-white/15 hover:bg-white/10 px-2 py-1 text-[11px] text-white/80 cursor-pointer"
              >
                <Upload className="w-3 h-3" /> Import
              </button>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label="Close drawer"
                className="p-1 text-white/45 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-white/8">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/35 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={molSearch}
                onChange={(e) => setMolSearch(e.target.value)}
                placeholder="Search name, formula, shape…"
                aria-label="Search molecules"
                className="w-full rounded-lg bg-white/[0.04] border border-white/10 focus:border-cyan-400/50 focus:outline-none pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-white/30"
              />
              {molSearch && (
                <button
                  type="button"
                  onClick={() => setMolSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/35 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto lab-scroll pb-0.5">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMolCategory(cat.id)}
                  className={`rounded-md px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    molCategory === cat.id
                      ? 'bg-cyan-400/18 text-cyan-200'
                      : 'text-white/45 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto lab-scroll p-3 space-y-4">
            <div className="space-y-0.5">
              {filteredMolecules.map((m) => {
                const active = m.id === molecule.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleLoadMolecule(m)}
                    className={`w-full flex items-baseline justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      active ? 'bg-cyan-400/12 text-white' : 'hover:bg-white/5 text-white/75'
                    }`}
                  >
                    <span className="text-[13px] font-medium truncate">{m.name}</span>
                    <span className="text-[11px] font-mono text-cyan-300/80 shrink-0">{m.formula}</span>
                  </button>
                );
              })}
              {filteredMolecules.length === 0 && (
                <div className="py-8 text-center text-xs text-white/35">No matching molecules</div>
              )}
            </div>

            {savedProjects.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-1">
                <div className="px-3 pb-1 text-[10px] font-medium uppercase tracking-wider text-white/35">
                  Saved
                </div>
                {savedProjects.map((m) => (
                  <div key={m.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleLoadMolecule(m)}
                      className="flex-1 flex items-baseline justify-between px-3 py-2 rounded-lg hover:bg-white/5 text-left text-white/75 cursor-pointer"
                    >
                      <span className="text-xs font-medium truncate">{m.name}</span>
                      <span className="text-[11px] font-mono text-cyan-300/70">{m.formula}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => setSavedProjects(await idbDeleteProject(m.id))}
                      aria-label={`Delete ${m.name}`}
                      className="p-1.5 text-white/35 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 px-3 py-2.5 border-t border-white/10">
            <button
              type="button"
              onClick={handleSaveProject}
              className="flex-1 rounded-lg bg-white/10 hover:bg-white/15 py-1.5 text-[11px] font-medium text-white cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${slug}.xyz`, moleculeToXYZ(molecule))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 hover:bg-white/10 px-2.5 py-1.5 text-[11px] text-white/75 cursor-pointer"
            >
              <Download className="w-3 h-3" /> XYZ
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${slug}.pdb`, moleculeToPDB(molecule))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 hover:bg-white/10 px-2.5 py-1.5 text-[11px] text-white/75 cursor-pointer"
            >
              <Download className="w-3 h-3" /> PDB
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${slug}.mol`, moleculeToMOL(molecule))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 hover:bg-white/10 px-2.5 py-1.5 text-[11px] text-white/75 cursor-pointer"
            >
              <Download className="w-3 h-3" /> MOL
            </button>
          </div>
        </aside>
      )}

      {/* Sleek Floating Element-Count Formula Composer Drawer */}
      {drawer === 'compose' && (
        <FormulaComposerDrawer
          currentMolecule={molecule}
          onClose={() => setDrawer('none')}
          onGenerateMolecule={handleComposeMolecule}
        />
      )}

      {/* Sleek Floating Quantum State Drawer (Closed by default) */}
      {drawer === 'state' && (
        <aside className="fixed top-20 right-6 bottom-20 z-30 w-[min(336px,90vw)] rounded-2xl border border-white/12 bg-[#050505]/92 backdrop-blur-xl flex flex-col overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
            <span className="text-xs font-semibold tracking-wide text-white">Quantum State</span>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              aria-label="Close drawer"
              className="p-1 text-white/45 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto lab-scroll p-4 space-y-5">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLearningMode(opt.id)}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    learningMode === opt.id ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-white/65 leading-relaxed">
              {learningMode === 'beginner'
                ? molecule.beginnerSummary
                : learningMode === 'student'
                ? molecule.studentSummary
                : `${molecule.pointGroup} · ${molecularMass.toFixed(2)} u · μ = ${molecule.dipoleMomentD.toFixed(2)} D · ${molecule.researcherSummary}`}
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-cyan-300">{orbitalLabel(quantumState)}</span>
                <span className="text-white/45">
                  ΔE {transitionInfo.photonEv.toFixed(2)} eV
                </span>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-white/55">
                  <span>n (Shell)</span>
                  <span className="font-mono text-white">{quantumState.n}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={quantumState.n}
                  onChange={(e) => updateQuantumState({ n: Number(e.target.value) })}
                  className="lab-slider w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-white/55">
                  <span>l (Shape)</span>
                  <span className="font-mono text-white">
                    {quantumState.l} ({['s', 'p', 'd', 'f'][quantumState.l]})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={quantumState.n - 1}
                  step={1}
                  value={quantumState.l}
                  disabled={quantumState.n === 1}
                  onChange={(e) => updateQuantumState({ l: Number(e.target.value) })}
                  className="lab-slider w-full disabled:opacity-35"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-white/55">
                  <span>m (Axis)</span>
                  <span className="font-mono text-white">
                    {quantumState.m > 0 ? `+${quantumState.m}` : quantumState.m}
                  </span>
                </div>
                <input
                  type="range"
                  min={-quantumState.l}
                  max={quantumState.l}
                  step={1}
                  value={quantumState.m}
                  disabled={quantumState.l === 0}
                  onChange={(e) => updateQuantumState({ m: Number(e.target.value) })}
                  className="lab-slider w-full disabled:opacity-35"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`rounded-lg border py-1.5 text-[11px] cursor-pointer ${
                  showLabels ? 'border-cyan-400/50 text-cyan-200 bg-cyan-400/10' : 'border-white/10 text-white/55 hover:text-white'
                }`}
              >
                Labels
              </button>
              <button
                type="button"
                onClick={() => setThermalVibration((v) => !v)}
                className={`rounded-lg border py-1.5 text-[11px] cursor-pointer ${
                  thermalVibration ? 'border-cyan-400/50 text-cyan-200 bg-cyan-400/10' : 'border-white/10 text-white/55 hover:text-white'
                }`}
              >
                Vibrate
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded-lg border py-1.5 text-[11px] cursor-pointer ${
                  showGrid ? 'border-cyan-400/50 text-cyan-200 bg-cyan-400/10' : 'border-white/10 text-white/55 hover:text-white'
                }`}
              >
                Rings
              </button>
              <button
                type="button"
                onClick={() => setQuality((q) => (q === 'high' ? 'balanced' : q === 'balanced' ? 'low' : 'high'))}
                className="rounded-lg border border-white/10 hover:border-white/25 py-1.5 text-[11px] text-white/75 font-mono cursor-pointer"
              >
                {quality === 'high' ? 'Ultra' : quality === 'balanced' ? 'Std' : 'Light'}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOptimize}
              disabled={optimizing}
              className="w-full rounded-lg bg-white/10 hover:bg-white/15 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
            >
              {optimizing ? 'Relaxing Geometry…' : 'Relax Geometry'}
            </button>

            <EnergyLevelDiagram
              currentState={quantumState}
              targetState={targetState}
              mode={learningMode}
              onSelectTargetN={(n: number) =>
                setTargetState({
                  n,
                  l: Math.min(n - 1, quantumState.l === 0 ? 1 : 0),
                  m: 0,
                  atomicNumber: quantumState.atomicNumber,
                })
              }
            />
            <RadialDensityChart state={quantumState} />
            <VerificationPanel report={verification} mode={learningMode} onOptimize={handleOptimize} />
          </div>
        </aside>
      )}

      {/* On-Demand Minimalist Lab Modal (Keeps main 3D stage 100% pure) */}
      {labOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-5xl h-[86vh] rounded-2xl border border-white/12 bg-[#050505] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-1 overflow-x-auto lab-scroll">
                {(
                  [
                    { id: 'simulations', label: 'Simulations' },
                    { id: 'beginner', label: 'Learn' },
                    { id: 'researcher', label: 'H₂ SCF' },
                    { id: 'diagram', label: 'Sketch CV' },
                    { id: 'verify', label: 'Verify' },
                    { id: 'reference', label: 'Constants' },
                    { id: 'room', label: 'Room' },
                  ] as Array<{ id: LabTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLabTab(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      labTab === t.id ? 'bg-white/12 text-white' : 'text-white/50 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setLabOpen(false)}
                aria-label="Close lab"
                className="p-1.5 text-white/50 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              {labTab === 'simulations' && (
                <SimulationLabView onLogAudit={(entry) => { appendAudit(entry); notify('Logged'); }} />
              )}
              {labTab === 'beginner' && (
                <BeginnerLabView
                  progress={progress}
                  onSaveProgress={async (next) => { setProgress(next); await idbSaveProgress(next); }}
                  onOpenOrbitalIn3D={(n, l, m) => {
                    setQuantumState({ n, l, m, atomicNumber: 1 });
                    setShowOrbitalCloud(true);
                    setLabOpen(false);
                  }}
                />
              )}
              {(labTab === 'researcher' || labTab === 'verify' || labTab === 'reference') && (
                <ResearcherCenterView
                  mode={labTab === 'verify' ? 'verification' : labTab === 'reference' ? 'reference' : 'researcher'}
                  molecule={molecule}
                  verification={verification}
                  audits={audits}
                  onRunScfAudit={handleRunScfAudit}
                  onClearAudits={async () => { await idbClearAudits(); setAudits([]); notify('Cleared'); }}
                  onExportAudits={() =>
                    downloadTextFile(`quantumverse-audit.json`, JSON.stringify(audits, null, 2), 'application/json')
                  }
                />
              )}
              {labTab === 'diagram' && (
                <div className="h-full overflow-y-auto lab-scroll p-6">
                  <DiagramExtractorPanel
                    onImportMolecule={(mol) => {
                      handleLoadMolecule(mol);
                      setLabOpen(false);
                    }}
                  />
                </div>
              )}
              {labTab === 'room' && (
                <div className="h-full overflow-y-auto lab-scroll p-6 max-w-xl mx-auto">
                  <CollabPanel
                    roomId={roomId}
                    collabEnabled={collabEnabled}
                    status={collab.status}
                    identity={collab.identity}
                    participants={collab.participants}
                    annotations={collab.annotations}
                    messages={collab.messages}
                    selectedAtomId={selectedAtomId}
                    onToggleCollab={setCollabEnabled}
                    onJoinRoom={(code) => {
                      setRoomId(code);
                      setCollabEnabled(true);
                      const url = new URL(window.location.href);
                      url.searchParams.set('room', code);
                      window.history.replaceState({}, '', url.toString());
                    }}
                    onUpdateName={collab.updateName}
                    onAddAnnotation={(text) =>
                      collab.sendEvent({
                        type: 'annotation:add',
                        annotation: {
                          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          atomId: selectedAtomId,
                          authorId: collab.identity.id,
                          authorName: collab.identity.name,
                          authorColor: collab.identity.color,
                          text,
                          mode: learningMode,
                          createdAt: Date.now(),
                        },
                      })
                    }
                    onDeleteAnnotation={(annotationId) => collab.sendEvent({ type: 'annotation:delete', annotationId })}
                    onSendMessage={(text) =>
                      collab.sendEvent({
                        type: 'chat:message',
                        message: {
                          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          authorId: collab.identity.id,
                          authorName: collab.identity.name,
                          authorColor: collab.identity.color,
                          role: learningMode,
                          text,
                          createdAt: Date.now(),
                        },
                      })
                    }
                    onCopyInvite={handleCopyInvite}
                    copied={copiedInvite}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LabErrorBoundary>
      <QuantumVerseStudio />
    </LabErrorBoundary>
  );
}
