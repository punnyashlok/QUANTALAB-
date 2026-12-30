import React from 'react';
import { ArrowRight, BookOpen, Cpu, FlaskConical, HardDrive, Layers, Users } from 'lucide-react';
import { CURATED_MOLECULES } from '../quantum/molecules';
import type { CalculationAuditRecord, LearningProgressRecord } from '../storage/indexedDb';
import type { MoleculeData } from '../types';

export type PageView =
  | 'dashboard'
  | 'explorer'
  | 'beginner'
  | 'student'
  | 'researcher'
  | 'transitions'
  | 'vision'
  | 'verification'
  | 'reference'
  | 'collaborate'
  | 'library';

interface DashboardViewProps {
  savedProjects: MoleculeData[];
  audits: CalculationAuditRecord[];
  progress: LearningProgressRecord;
  storageInfo: { usedKb: number; quotaMb: number | null };
  isOnline: boolean;
  activeParticipants: number;
  onNavigate: (view: PageView) => void;
  onSelectMolecule: (mol: MoleculeData) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  savedProjects,
  audits,
  progress,
  storageInfo,
  isOnline,
  activeParticipants,
  onNavigate,
  onSelectMolecule,
}) => {
  const quizDone = Object.values(progress.quizScores).filter((v) => v === 1).length;

  return (
    <div className="h-full overflow-y-auto lab-scroll p-5 md:p-7 space-y-6 max-w-6xl mx-auto">
      {/* Hero */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl md:text-3xl font-semibold text-white tracking-tight text-balance">
            Interactive Quantum Physics &amp; Molecular Research Platform
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Explore real 3D wavefunctions, verify quantum equations against CODATA 2022 constants, run local molecular calculations, and collaborate over WebSockets — completely offline-capable with zero AI API keys.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className="inline-flex items-center gap-2 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 px-4 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          Open 3D Explorer
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Real local metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4">
          <div className="text-xs text-slate-400">Saved Local Projects</div>
          <div className="text-2xl font-mono font-semibold text-white tabular-nums mt-1">{savedProjects.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">{CURATED_MOLECULES.length} curated offline</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4">
          <div className="text-xs text-slate-400">Audit Trail Calculations</div>
          <div className="text-2xl font-mono font-semibold text-sky-300 tabular-nums mt-1">{audits.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Stored in IndexedDB</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4">
          <div className="text-xs text-slate-400">Learning Progress</div>
          <div className="text-2xl font-mono font-semibold text-emerald-300 tabular-nums mt-1">{progress.completedLessons.length}/3</div>
          <div className="text-[11px] text-slate-500 mt-1">{quizDone}/4 concept checks passed</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4">
          <div className="text-xs text-slate-400">System &amp; Storage</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums mt-1">{storageInfo.usedKb} <span className="text-xs text-slate-400 font-normal">KB</span></div>
          <div className="text-[11px] text-slate-500 mt-1">{isOnline ? 'Online' : 'Offline'} · {activeParticipants || 1} in room</div>
        </div>
      </div>

      {/* Three Learning Modes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('beginner')}
          className="text-left rounded-lg border border-slate-800 bg-[#0B111E] hover:border-sky-500/50 p-5 space-y-2 transition-colors cursor-pointer"
        >
          <BookOpen className="w-5 h-5 text-sky-400" />
          <h2 className="text-base font-semibold text-white">Beginner Mode</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Guided electron-cloud lessons, interactive periodic table, plain-language glossary, and quick quizzes.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('student')}
          className="text-left rounded-lg border border-slate-800 bg-[#0B111E] hover:border-violet-500/50 p-5 space-y-2 transition-colors cursor-pointer"
        >
          <Cpu className="w-5 h-5 text-violet-400" />
          <h2 className="text-base font-semibold text-white">Student Mode</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Interactive 1D Box, Harmonic Oscillator, Tunneling, Double-Slit, Superposition, Measurement Collapse, and Bond Vibrations.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('researcher')}
          className="text-left rounded-lg border border-slate-800 bg-[#0B111E] hover:border-emerald-500/50 p-5 space-y-2 transition-colors cursor-pointer"
        >
          <FlaskConical className="w-5 h-5 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">Researcher Mode</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Exact minimal-basis STO-3G RHF curve for H₂, Jacobi Hückel MO analysis, geometry optimization, and reproducible audit reports.
          </p>
        </button>
      </div>

      {/* Featured Preloaded Molecules */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Preloaded Verified Demonstration Projects</h2>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            View Library &amp; Import
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {CURATED_MOLECULES.slice(0, 10).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                onSelectMolecule(m);
                onNavigate('explorer');
              }}
              className="text-left rounded-md border border-slate-800 bg-[#0B111E] hover:border-slate-600 p-3 transition-colors cursor-pointer"
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-sm font-medium text-white truncate">{m.name}</span>
              </div>
              <div className="text-xs font-mono text-sky-300 mt-0.5">{m.formula}</div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">{m.pointGroup} · {m.atoms.length} atoms</div>
            </button>
          ))}
        </div>
      </div>

      {/* Secondary tool shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
        <button
          type="button"
          onClick={() => onNavigate('vision')}
          className="flex items-center gap-3 rounded-md border border-slate-800 bg-[#0B111E] hover:bg-slate-800/60 p-3 text-left cursor-pointer"
        >
          <Layers className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-white">Computer Vision Lab</div>
            <div className="text-[11px] text-slate-400 truncate">2D diagram extractor &amp; hand tracking</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('verification')}
          className="flex items-center gap-3 rounded-md border border-slate-800 bg-[#0B111E] hover:bg-slate-800/60 p-3 text-left cursor-pointer"
        >
          <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-white">Verification Center</div>
            <div className="text-[11px] text-slate-400 truncate">CODATA 2022 equations &amp; audits</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('collaborate')}
          className="flex items-center gap-3 rounded-md border border-slate-800 bg-[#0B111E] hover:bg-slate-800/60 p-3 text-left cursor-pointer"
        >
          <Users className="w-4 h-4 text-violet-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-white">Research Rooms</div>
            <div className="text-[11px] text-slate-400 truncate">Live LAN / WebSocket collaboration</div>
          </div>
        </button>
      </div>
    </div>
  );
};
