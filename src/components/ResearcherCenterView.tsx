import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, FlaskConical, Play, Trash2 } from 'lucide-react';
import { CONSTANTS_VERSION, PHYSICAL_CONSTANTS, VERIFIED_EQUATIONS } from '../quantum/constants';
import { computeH2PotentialCurve, type H2ScfPoint } from '../quantum/h2scf';
import { solveHuckelMO } from '../quantum/hmo';
import { HmoEnergyLadder } from './QuantumCharts';
import type { CalculationAuditRecord } from '../storage/indexedDb';
import type { MoleculeData, VerificationReport } from '../types';

interface ResearcherCenterViewProps {
  mode: 'researcher' | 'verification' | 'reference';
  molecule: MoleculeData;
  verification: VerificationReport;
  audits: CalculationAuditRecord[];
  onRunScfAudit: (minPt: H2ScfPoint, elapsedMs: number) => void;
  onClearAudits: () => void;
  onExportAudits: () => void;
}

export const ResearcherCenterView: React.FC<ResearcherCenterViewProps> = ({
  mode,
  molecule,
  verification,
  audits,
  onRunScfAudit,
  onClearAudits,
  onExportAudits,
}) => {
  const [scfCurve, setScfCurve] = useState<H2ScfPoint[] | null>(null);
  const [scfElapsed, setScfElapsed] = useState<number>(0);

  const hmo = useMemo(() => solveHuckelMO(molecule), [molecule]);

  const runH2Calculation = () => {
    const t0 = performance.now();
    const curve = computeH2PotentialCurve(0.35, 2.4, 34);
    const dt = performance.now() - t0;
    setScfCurve(curve);
    setScfElapsed(dt);
    const minPt = curve.reduce((best, p) => (p.energyHartree < best.energyHartree ? p : best), curve[0]);
    onRunScfAudit(minPt, dt);
  };

  const minPoint = useMemo(() => {
    if (!scfCurve || scfCurve.length === 0) return null;
    return scfCurve.reduce((best, p) => (p.energyHartree < best.energyHartree ? p : best), scfCurve[0]);
  }, [scfCurve]);

  return (
    <div className="h-full overflow-y-auto lab-scroll p-5 md:p-6 space-y-6 max-w-5xl mx-auto">
      {mode === 'researcher' && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
                Researcher Computational Studio
              </h1>
              <p className="text-xs md:text-sm text-slate-400 mt-0.5">
                Real local quantum chemistry solvers (STO-3G RHF for H₂ &amp; Jacobi Hückel MO) with reproducible audit logs.
              </p>
            </div>
            <button
              type="button"
              onClick={runH2Calculation}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Compute H₂ STO-3G RHF Curve
            </button>
          </div>

          {/* Method Honesty Matrix */}
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <FlaskConical className="w-4 h-4 text-sky-400" />
              <span>Local Engine Capabilities &amp; Scope</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <div className="rounded border border-emerald-800/60 bg-emerald-950/20 p-2.5">
                <div className="font-medium text-emerald-300">Active Offline</div>
                <div className="text-slate-300 mt-0.5">Hydrogenic ψ(n,l,m), 1D Box, QHO, Tunneling, Double-Slit</div>
              </div>
              <div className="rounded border border-emerald-800/60 bg-emerald-950/20 p-2.5">
                <div className="font-medium text-emerald-300">Active Offline</div>
                <div className="text-slate-300 mt-0.5">Minimal-basis STO-3G RHF (H₂ exact two-electron curve)</div>
              </div>
              <div className="rounded border border-emerald-800/60 bg-emerald-950/20 p-2.5">
                <div className="font-medium text-emerald-300">Active Offline</div>
                <div className="text-slate-300 mt-0.5">Jacobi Hückel π-MO &amp; UFF-inspired force-field relaxation</div>
              </div>
              <div className="rounded border border-slate-700 bg-[#101725] p-2.5">
                <div className="font-medium text-amber-300">External Python Required</div>
                <div className="text-slate-400 mt-0.5">Large-basis DFT, CCSD(T), &amp; polyatomic PySCF/RDKit runs</div>
              </div>
            </div>
          </div>

          {/* Live H2 STO-3G RHF Plot */}
          {scfCurve && minPoint && (
            <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">H₂ Potential Energy Surface — RHF / STO-3G</span>
                <span className="font-mono text-emerald-300 tabular-nums">
                  R_e = {minPoint.distanceAng.toFixed(3)} Å · E_min = {minPoint.energyHartree.toFixed(5)} Ha ({scfElapsed.toFixed(1)} ms)
                </span>
              </div>
              <svg viewBox="0 0 560 200" className="w-full h-48">
                <rect x="46" y="18" width="490" height="148" fill="#090E18" stroke="#334155" />
                {(() => {
                  const eMin = Math.min(...scfCurve.map((p) => p.energyHartree));
                  const eMax = Math.max(...scfCurve.map((p) => p.energyHartree));
                  const rMin = scfCurve[0].distanceAng;
                  const rMax = scfCurve[scfCurve.length - 1].distanceAng;
                  const sx = (r: number) => 46 + ((r - rMin) / (rMax - rMin)) * 490;
                  const sy = (e: number) => 166 - ((e - eMin) / Math.max(0.05, eMax - eMin)) * 136;
                  const d = scfCurve
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.distanceAng).toFixed(1)} ${sy(p.energyHartree).toFixed(1)}`)
                    .join(' ');
                  return (
                    <g>
                      <path d={d} fill="none" stroke="#38BDF8" strokeWidth="2.4" />
                      <circle cx={sx(minPoint.distanceAng)} cy={sy(minPoint.energyHartree)} r="4.5" fill="#F59E0B" />
                      <text x={sx(minPoint.distanceAng) + 8} y={sy(minPoint.energyHartree) - 6} className="text-[10px] font-mono fill-amber-300">
                        Min ({minPoint.distanceAng.toFixed(2)} Å, {minPoint.energyHartree.toFixed(4)} Ha)
                      </text>
                      <text x="42" y="28" textAnchor="end" className="text-[9px] font-mono fill-slate-500">{eMax.toFixed(2)}</text>
                      <text x="42" y="166" textAnchor="end" className="text-[9px] font-mono fill-slate-500">{eMin.toFixed(2)}</text>
                      <text x="46" y="182" className="text-[9px] font-mono fill-slate-500">{rMin.toFixed(2)} Å</text>
                      <text x="536" y="182" textAnchor="end" className="text-[9px] font-mono fill-slate-500">{rMax.toFixed(2)} Å</text>
                    </g>
                  );
                })()}
              </svg>
              <p className="text-[11px] font-mono text-slate-400">
                Benchmark check: Szabo &amp; Ostlund Table 3.1 STO-3G H₂ at R = 1.400 Bohr (0.741 Å) gives E = −1.1167 Ha. Basis-set &amp; correlation errors explain difference vs exact −1.1745 Ha.
              </p>
            </div>
          )}

          {/* Active Molecule HMO Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <HmoEnergyLadder hmo={hmo} />
            <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Active π-Bond Orders — {molecule.name} ({molecule.formula})
              </h3>
              {!hmo.applicable ? (
                <p className="text-xs text-slate-400">{hmo.reason}</p>
              ) : (
                <div className="max-h-36 overflow-y-auto lab-scroll divide-y divide-slate-800/70 text-xs font-mono">
                  {hmo.bondOrders.slice(0, 14).map((b, i) => (
                    <div key={i} className="py-1 flex justify-between tabular-nums">
                      <span className="text-slate-300">{b.sourceId} – {b.targetId}</span>
                      <span className="text-sky-300">p_π = {b.piOrder.toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Calculation Audit Trail */}
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Calculation Audit Trail ({audits.length})</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExportAudits}
                  disabled={audits.length === 0}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-2.5 py-1 text-xs text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Report
                </button>
                <button
                  type="button"
                  onClick={onClearAudits}
                  disabled={audits.length === 0}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 hover:bg-rose-950/50 disabled:opacity-40 px-2.5 py-1 text-xs text-slate-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
            </div>
            {audits.length === 0 ? (
              <p className="text-xs text-slate-500">
                Run H₂ STO-3G RHF, optimize a geometry, or log a quantum simulation to build a reproducible IndexedDB audit trail.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] font-mono text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Calculation</th>
                      <th className="py-1.5 pr-3">Method</th>
                      <th className="py-1.5 pr-3">Output</th>
                      <th className="py-1.5 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {audits.slice(0, 15).map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-3 font-sans text-slate-200">{a.title}</td>
                        <td className="py-2 pr-3 text-slate-400">{a.method}</td>
                        <td className="py-2 pr-3 text-sky-300">{a.outputSummary}</td>
                        <td className="py-2 text-right text-slate-500">{a.elapsedMs.toFixed(1)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'verification' && (
        <>
          <div>
            <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
              Scientific Verification Center
            </h1>
            <p className="text-xs md:text-sm text-slate-400 mt-0.5">
              Single source of truth across Beginner, Student, and Researcher modes — {CONSTANTS_VERSION}.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white">Active System Status: {molecule.name}</span>
              <span className="font-mono text-xs text-emerald-300 tabular-nums">
                {verification.passCount}/{verification.checks.length} checks passing
              </span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {verification.checks.map((c) => (
                <div key={c.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5 flex-1 min-w-[220px]">
                    <div className="flex items-center gap-1.5 font-medium text-slate-200">
                      <CheckCircle2 className={`w-3.5 h-3.5 ${c.status === 'pass' ? 'text-emerald-400' : c.status === 'warning' ? 'text-amber-400' : 'text-rose-400'}`} />
                      {c.title}
                    </div>
                    <p className="text-slate-400 pl-5">{c.researcherText}</p>
                  </div>
                  <div className="font-mono text-[11px] text-slate-300 tabular-nums text-right">
                    <div>{c.measured}</div>
                    <div className="text-slate-500">ref: {c.expected}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-white">Verified Equation Library</h2>
            <div className="divide-y divide-slate-800/80">
              {VERIFIED_EQUATIONS.map((eq) => (
                <div key={eq.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white">{eq.name}</span>
                    <span className="text-[11px] font-mono text-emerald-300">{eq.verificationLabel} · {eq.source}</span>
                  </div>
                  <div className="text-xs font-mono text-sky-300">{eq.latexLike}</div>
                  <p className="text-xs text-slate-400">{eq.researcherNotes}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'reference' && (
        <>
          <div>
            <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
              Scientific Reference Library
            </h1>
            <p className="text-xs md:text-sm text-slate-400 mt-0.5">
              Offline authoritative constants from {CONSTANTS_VERSION}.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] font-mono text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-4">Symbol</th>
                  <th className="py-2.5 px-3">Constant</th>
                  <th className="py-2.5 px-3">Value</th>
                  <th className="py-2.5 px-3">Unit</th>
                  <th className="py-2.5 px-4">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                {PHYSICAL_CONSTANTS.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30">
                    <td className="py-2 px-4 text-sky-300 font-semibold">{c.symbol}</td>
                    <td className="py-2 px-3 font-sans text-slate-200">{c.name}</td>
                    <td className="py-2 px-3 text-slate-100">{c.value.toPrecision(10)}</td>
                    <td className="py-2 px-3 text-slate-400">{c.unit}</td>
                    <td className="py-2 px-4 font-sans text-slate-400">{c.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
