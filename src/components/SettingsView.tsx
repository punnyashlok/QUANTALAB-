import React from 'react';
import { HardDrive, ShieldCheck, Sliders, Trash2, Wifi, WifiOff } from 'lucide-react';
import type { QualityPreset } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type AtomColorScheme = 'cpk' | 'electronegativity' | 'mass';

interface SettingsViewProps {
  quality: QualityPreset;
  onQualityChange: (q: QualityPreset) => void;
  atomColorScheme: AtomColorScheme;
  onColorSchemeChange: (s: AtomColorScheme) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  thermalVibration: boolean;
  onToggleVibration: () => void;
  isOnline: boolean;
  storageInfo: { usedKb: number; quotaMb: number | null };
  projectCount: number;
  auditCount: number;
  onClearAudits: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  quality,
  onQualityChange,
  atomColorScheme,
  onColorSchemeChange,
  showGrid,
  onToggleGrid,
  showLabels,
  onToggleLabels,
  autoRotate,
  onToggleAutoRotate,
  thermalVibration,
  onToggleVibration,
  isOnline,
  storageInfo,
  projectCount,
  auditCount,
  onClearAudits,
}) => {
  return (
    <div className="h-full overflow-y-auto lab-scroll p-5 md:p-6 space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
          Performance &amp; Offline Settings
        </h1>
        <p className="text-xs md:text-sm text-slate-400 mt-0.5">
          Tune local 3D sampling density, visual encoding, and IndexedDB offline storage. Zero external AI APIs are configured or required.
        </p>
      </div>

      {/* Rendering Quality */}
      <section className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-white">3D Viewport Quality &amp; Encoding</h2>
        </div>

        <div className="space-y-2">
          <div className="text-xs text-slate-400">Orbital Point Cloud Sampling Preset</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'low', label: 'Performance', desc: '1,600 pts · Low GPU' },
                { id: 'balanced', label: 'Balanced', desc: '3,800 pts · Default' },
                { id: 'high', label: 'High Fidelity', desc: '7,200 pts · Detailed' },
              ] as Array<{ id: QualityPreset; label: string; desc: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onQualityChange(opt.id)}
                className={`rounded-md border p-3 text-left cursor-pointer transition-colors ${
                  quality === opt.id
                    ? 'border-sky-400 bg-sky-500/10 text-white'
                    : 'border-slate-800 bg-[#090E18] text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-medium">{opt.label}</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="text-xs text-slate-400">Atom Color Scheme</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'cpk', label: 'CPK Standard', desc: 'Element identity' },
                { id: 'electronegativity', label: 'Electronegativity', desc: 'Pauling scale' },
                { id: 'mass', label: 'Atomic Mass', desc: 'Light → Heavy' },
              ] as Array<{ id: AtomColorScheme; label: string; desc: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onColorSchemeChange(opt.id)}
                className={`rounded-md border p-3 text-left cursor-pointer transition-colors ${
                  atomColorScheme === opt.id
                    ? 'border-violet-400 bg-violet-500/10 text-white'
                    : 'border-slate-800 bg-[#090E18] text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-medium">{opt.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
          {[
            { label: 'Ångström Grid', active: showGrid, onClick: onToggleGrid },
            { label: 'Atom Labels', active: showLabels, onClick: onToggleLabels },
            { label: 'Auto-Rotate', active: autoRotate, onClick: onToggleAutoRotate },
            { label: 'Thermal Vibrate', active: thermalVibration, onClick: onToggleVibration },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`rounded-md border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                item.active
                  ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                  : 'border-slate-700 bg-[#090E18] text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}: {item.active ? 'On' : 'Off'}
            </button>
          ))}
        </div>
      </section>

      {/* Offline & IndexedDB Storage */}
      <section className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Offline Storage &amp; App Install</h2>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
            {isOnline ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <Wifi className="w-3.5 h-3.5" /> Network Online
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <WifiOff className="w-3.5 h-3.5" /> Offline Active
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="rounded bg-[#090E18] border border-slate-800 p-3">
            <div className="text-slate-400">Device Storage Used</div>
            <div className="text-lg font-mono font-semibold text-white tabular-nums mt-0.5">
              {storageInfo.usedKb} KB
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {storageInfo.quotaMb ? `Quota ~${storageInfo.quotaMb} MB` : 'Browser IndexedDB'}
            </div>
          </div>
          <div className="rounded bg-[#090E18] border border-slate-800 p-3">
            <div className="text-slate-400">Saved Molecules</div>
            <div className="text-lg font-mono font-semibold text-sky-300 tabular-nums mt-0.5">
              {projectCount}
            </div>
            <div className="text-[11px] text-slate-500">Local projects store</div>
          </div>
          <div className="rounded bg-[#090E18] border border-slate-800 p-3">
            <div className="text-slate-400">Calculation Audits</div>
            <div className="text-lg font-mono font-semibold text-violet-300 tabular-nums mt-0.5">
              {auditCount}
            </div>
            <div className="text-[11px] text-slate-500">Reproducible history</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onClearAudits}
            disabled={auditCount === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 hover:bg-slate-800 disabled:opacity-40 px-3 py-2 text-xs text-slate-200 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Audit Trail
          </button>
        </div>
      </section>

      {/* Honest Computational Scope */}
      <section className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-white">Local Engine Scope &amp; Scientific Limitations</h2>
        </div>
        <div className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
          <p>
            <strong className="text-white">Verified locally in browser:</strong> Exact hydrogenic Laguerre–Legendre orbitals, CODATA 2022 constants and transition energies, 1D Particle in a Box, Quantum Harmonic Oscillator, 1D Barrier Tunneling, Fraunhofer double-slit diffraction, minimal-basis STO-3G closed-shell RHF for H₂, Jacobi Hückel MO π-systems, and classical force-field pre-optimization.
          </p>
          <p>
            <strong className="text-amber-300">Not executed inside browser:</strong> Large-basis polyatomic DFT, MP2/CCSD(T), full RDKit conformer generation, or OpenCV.js pretrained molecular OCR. Those require an optional external local Python backend (PySCF / ASE / RDKit). Computer vision in this browser build uses deterministic grayscale thresholding, junction detection, and local frame-differencing hand/marker tracking.
          </p>
          <p>
            <strong className="text-emerald-300">Privacy &amp; AI policy:</strong> Zero AI API keys, zero Gemini/OpenAI calls, and zero external inference endpoints. All calculations run strictly on your device; optional collaboration uses the self-hosted WebSocket server at <code className="font-mono text-slate-200">/ws</code>.
          </p>
        </div>
      </section>
    </div>
  );
};
