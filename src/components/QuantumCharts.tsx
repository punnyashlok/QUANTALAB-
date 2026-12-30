import React, { useMemo } from 'react';
import type { HmoResult, LearningMode, QuantumState } from '../types';
import {
  analyzeTransition,
  computeRadialCurve,
  energyLevelEv,
} from '../quantum/wavefunctions';

interface EnergyDiagramProps {
  currentState: QuantumState;
  targetState: QuantumState;
  mode: LearningMode;
  onSelectTargetN: (n: number) => void;
}

export const EnergyLevelDiagram: React.FC<EnergyDiagramProps> = ({
  currentState,
  targetState,
  mode,
  onSelectTargetN,
}) => {
  const levels = [1, 2, 3, 4, 5];
  const Z = currentState.atomicNumber;
  const eMin = energyLevelEv(1, Z);
  const yForN = (n: number) => {
    const e = energyLevelEv(n, Z);
    // Non-linear compressed scale so upper shells remain clearly separated and clickable
    const norm = Math.sqrt(Math.max(0, (e - eMin) / Math.abs(eMin)));
    return 154 - norm * 128;
  };

  const tr = analyzeTransition(currentState, targetState);
  const yFrom = yForN(currentState.n);
  const yTo = yForN(targetState.n);

  return (
    <div className="rounded-md bg-[#0B111E] border border-slate-800/90 p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-300">
          {mode === 'beginner' ? 'Energy Steps (click a step)' : `Energy Levels (Z = ${Z})`}
        </span>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
          {tr.photonEv > 0 ? `${tr.wavelengthNm.toFixed(1)} nm` : 'ΔE = 0'}
        </span>
      </div>
      <svg viewBox="0 0 280 176" className="w-full h-40">
        {/* Continuum edge */}
        <line x1="28" y1="18" x2="255" y2="18" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
        <text x="32" y="13" className="text-[9px] font-mono fill-slate-500">
          {mode === 'beginner' ? 'Free electron (0 eV)' : 'Ionization continuum (0.00 eV)'}
        </text>

        {levels.map((n) => {
          const y = yForN(n);
          const isCur = n === currentState.n;
          const isTgt = n === targetState.n;
          const eVal = energyLevelEv(n, Z);
          return (
            <g
              key={n}
              onClick={() => onSelectTargetN(n)}
              className="cursor-pointer"
              role="button"
              aria-label={`Set target shell n=${n}`}
            >
              <rect x="24" y={y - 7} width="236" height="14" fill="transparent" />
              <line
                x1="28"
                y1={y}
                x2="210"
                y2={y}
                stroke={isCur ? '#38BDF8' : isTgt ? '#F59E0B' : '#475569'}
                strokeWidth={isCur || isTgt ? 2.4 : 1.3}
              />
              <text
                x="10"
                y={y + 3.5}
                className={`text-[10px] font-mono ${isCur ? 'fill-sky-300' : isTgt ? 'fill-amber-300' : 'fill-slate-400'}`}
              >
                n={n}
              </text>
              <text
                x="216"
                y={y + 3.5}
                className="text-[9.5px] font-mono fill-slate-400 tabular-nums"
              >
                {eVal.toFixed(2)} eV
              </text>
            </g>
          );
        })}

        {/* Transition vector arrow */}
        {currentState.n !== targetState.n && (
          <g>
            <line
              x1="120"
              y1={yFrom}
              x2="120"
              y2={yTo}
              stroke={tr.photonHex}
              strokeWidth="2.4"
              strokeDasharray={tr.isAllowed ? undefined : '4 3'}
            />
            <circle cx="120" cy={yFrom} r="3.6" fill="#38BDF8" />
            <polygon
              points={
                yTo < yFrom
                  ? `120,${yTo} 115,${yTo + 8} 125,${yTo + 8}`
                  : `120,${yTo} 115,${yTo - 8} 125,${yTo - 8}`
              }
              fill={tr.photonHex}
            />
            <rect
              x="128"
              y={(yFrom + yTo) / 2 - 9}
              width="76"
              height="18"
              rx="3"
              fill="#090E18"
              stroke={tr.photonHex}
              strokeWidth="0.8"
            />
            <text
              x="166"
              y={(yFrom + yTo) / 2 + 3}
              textAnchor="middle"
              className="text-[9px] font-mono fill-slate-100 tabular-nums"
            >
              {tr.isEmission ? 'Emit' : 'Absorb'} {tr.photonEv.toFixed(1)}eV
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};

interface RadialChartProps {
  state: QuantumState;
}

export const RadialDensityChart: React.FC<RadialChartProps> = ({ state }) => {
  const { pathPdf, pathR, rMax, nodes } = useMemo(() => {
    const pts = computeRadialCurve(state.n, state.l, state.atomicNumber, 96);
    const maxPdf = Math.max(0.01, ...pts.map((p) => p.pdf));
    const maxR = Math.max(0.01, ...pts.map((p) => Math.abs(p.R)));
    const xMax = pts[pts.length - 1].r || 1;
    const w = 248;
    const h = 92;
    const ox = 22;
    const oy = 102;
    const pPdf = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(ox + (p.r / xMax) * w).toFixed(1)} ${(oy - (p.pdf / maxPdf) * h).toFixed(1)}`)
      .join(' ');
    const pR = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(ox + (p.r / xMax) * w).toFixed(1)} ${(oy - 44 - (p.R / maxR) * 40).toFixed(1)}`)
      .join(' ');
    return { pathPdf: pPdf, pathR: pR, rMax: xMax, nodes: state.n - state.l - 1 };
  }, [state.n, state.l, state.atomicNumber]);

  return (
    <div className="rounded-md bg-[#0B111E] border border-slate-800/90 p-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-slate-300">Radial Distribution r²|R(r)|²</span>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">{nodes} radial node{nodes === 1 ? '' : 's'}</span>
      </div>
      <svg viewBox="0 0 280 120" className="w-full h-28">
        <line x1="22" y1="102" x2="270" y2="102" stroke="#334155" strokeWidth="1" />
        <line x1="22" y1="10" x2="22" y2="102" stroke="#334155" strokeWidth="1" />
        <line x1="22" y1="58" x2="270" y2="58" stroke="#1E293B" strokeDasharray="2 3" strokeWidth="1" />
        <path d={pathR} fill="none" stroke="#F59E0B" strokeWidth="1.2" opacity="0.65" strokeDasharray="3 2" />
        <path d={pathPdf} fill="none" stroke="#38BDF8" strokeWidth="2" />
        <text x="22" y="114" className="text-[9px] font-mono fill-slate-500">0 a₀</text>
        <text x="145" y="114" textAnchor="middle" className="text-[9px] font-mono fill-slate-500">
          r (Bohr radii)
        </text>
        <text x="270" y="114" textAnchor="end" className="text-[9px] font-mono fill-slate-500 tabular-nums">
          {rMax.toFixed(0)} a₀
        </text>
      </svg>
    </div>
  );
};

interface HmoChartProps {
  hmo: HmoResult;
}

export const HmoEnergyLadder: React.FC<HmoChartProps> = ({ hmo }) => {
  if (!hmo.applicable) {
    return (
      <div className="rounded-md bg-[#0B111E] border border-slate-800/90 p-3 text-xs text-slate-400 leading-relaxed">
        {hmo.reason}
      </div>
    );
  }

  const minK = Math.min(...hmo.energiesAlphaBeta, -2.0);
  const maxK = Math.max(...hmo.energiesAlphaBeta, 2.0);
  const range = Math.max(0.5, maxK - minK);

  // Higher k means lower energy (since β < 0)
  const yForK = (k: number) => 22 + ((k - minK) / range) * 102;

  // Group degenerate levels cleanly
  const rows: Array<{ k: number; indices: number[] }> = [];
  hmo.energiesAlphaBeta.forEach((k, idx) => {
    const found = rows.find((r) => Math.abs(r.k - k) < 0.03);
    if (found) found.indices.push(idx);
    else rows.push({ k, indices: [idx] });
  });

  let remaining = hmo.piElectronCount;
  const occMap = new Map<number, number>();
  for (let i = 0; i < hmo.energiesAlphaBeta.length && remaining > 0; i++) {
    const occ = Math.min(2, remaining);
    occMap.set(i, occ);
    remaining -= occ;
  }

  return (
    <div className="rounded-md bg-[#0B111E] border border-slate-800/90 p-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-slate-300">Hückel π-Orbital Spectrum</span>
        <span className="text-[11px] font-mono text-sky-300 tabular-nums">
          Gap {hmo.gapBetaUnits.toFixed(2)} |β|
        </span>
      </div>
      <svg viewBox="0 0 280 138" className="w-full h-32">
        <line x1="20" y1={yForK(0)} x2="220" y2={yForK(0)} stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
        <text x="224" y={yForK(0) + 3} className="text-[9px] font-mono fill-slate-500">α (non-bond)</text>
        {rows.map((row, ri) => {
          const y = yForK(row.k);
          const count = row.indices.length;
          const totalW = 160;
          const segW = Math.min(68, (totalW - (count - 1) * 12) / count);
          const startX = 115 - (count * segW + (count - 1) * 12) / 2;
          return (
            <g key={ri}>
              {row.indices.map((moIdx, ci) => {
                const x = startX + ci * (segW + 12);
                const occ = occMap.get(moIdx) || 0;
                const isHomo = moIdx === hmo.homoIndex;
                const isLumo = moIdx === hmo.lumoIndex && moIdx !== hmo.homoIndex;
                return (
                  <g key={moIdx}>
                    <line
                      x1={x}
                      y1={y}
                      x2={x + segW}
                      y2={y}
                      stroke={isHomo ? '#38BDF8' : isLumo ? '#F59E0B' : '#64748B'}
                      strokeWidth={isHomo || isLumo ? 2.2 : 1.5}
                    />
                    {occ >= 1 && (
                      <text x={x + segW * 0.35} y={y - 2} textAnchor="middle" className="text-[11px] font-mono fill-sky-200">
                        ↑
                      </text>
                    )}
                    {occ >= 2 && (
                      <text x={x + segW * 0.65} y={y - 2} textAnchor="middle" className="text-[11px] font-mono fill-sky-200">
                        ↓
                      </text>
                    )}
                  </g>
                );
              })}
              <text x="16" y={y + 3} textAnchor="end" className="text-[8.5px] font-mono fill-slate-500 tabular-nums">
                {row.k >= 0 ? `+${row.k.toFixed(1)}` : row.k.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
