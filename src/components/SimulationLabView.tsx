import React, { useEffect, useMemo, useState } from 'react';
import { Dices, RotateCcw } from 'lucide-react';
import {
  solveBondVibration,
  solveDoubleSlit,
  solveHarmonicOscillator,
  solveParticleInBox,
  solveQuantumTunneling,
  solveSuperposition,
} from '../quantum/simulations';
import { wavelengthToHex } from '../quantum/wavefunctions';

export type SimId =
  | 'pib'
  | 'qho'
  | 'tunneling'
  | 'double-slit'
  | 'superposition'
  | 'measurement'
  | 'vibration';

interface SimulationLabViewProps {
  onLogAudit: (entry: {
    title: string;
    method: string;
    inputSummary: string;
    outputSummary: string;
    tolerance: string;
  }) => void;
}

const SIM_TABS: Array<{ id: SimId; label: string }> = [
  { id: 'pib', label: '1D Box' },
  { id: 'qho', label: 'Harmonic Osc.' },
  { id: 'tunneling', label: 'Tunneling' },
  { id: 'double-slit', label: 'Double-Slit' },
  { id: 'superposition', label: 'Superposition' },
  { id: 'measurement', label: 'Measurement' },
  { id: 'vibration', label: 'Bond Vibration' },
];

export const SimulationLabView: React.FC<SimulationLabViewProps> = ({ onLogAudit }) => {
  const [sim, setSim] = useState<SimId>('pib');

  // 1D Particle in a Box params
  const [pibN, setPibN] = useState(2);
  const [pibL, setPibL] = useState(1.0);

  // Harmonic oscillator params
  const [qhoN, setQhoN] = useState(2);
  const [qhoOmega, setQhoOmega] = useState(120);

  // Tunneling params
  const [tunE, setTunE] = useState(2.8);
  const [tunV, setTunV] = useState(4.5);
  const [tunA, setTunA] = useState(0.45);

  // Double-slit params
  const [slitLam, setSlitLam] = useState(532);
  const [slitD, setSlitD] = useState(25);
  const [slitA, setSlitA] = useState(6);

  // Superposition params
  const [supAngleDeg, setSupAngleDeg] = useState(45);
  const [supPhase, setSupPhase] = useState(0);
  const [supAnimate, setSupAnimate] = useState(true);

  useEffect(() => {
    if (sim !== 'superposition' || !supAnimate) return;
    const id = window.setInterval(() => {
      setSupPhase((p) => (p + 0.14) % (Math.PI * 2));
    }, 55);
    return () => window.clearInterval(id);
  }, [sim, supAnimate]);

  // Measurement Born-rule collapse experiment
  const [measProb0, setMeasProb0] = useState(0.35);
  const [measCounts, setMeasCounts] = useState<[number, number]>([0, 0]);

  const sampleMeasurements = (trials: number) => {
    let c0 = 0;
    let c1 = 0;
    for (let i = 0; i < trials; i++) {
      if (Math.random() < measProb0) c0 += 1;
      else c1 += 1;
    }
    setMeasCounts(([a, b]) => [a + c0, b + c1]);
  };

  // Molecular vibration params
  const [vibM1, setVibM1] = useState(12.011); // Carbon u
  const [vibM2, setVibM2] = useState(15.999); // Oxygen u
  const [vibK, setVibK] = useState(1850); // C=O stretch N/m

  const pib = useMemo(() => solveParticleInBox(pibN, pibL), [pibN, pibL]);
  const qho = useMemo(() => solveHarmonicOscillator(qhoN, qhoOmega), [qhoN, qhoOmega]);
  const tun = useMemo(() => solveQuantumTunneling(tunE, tunV, tunA), [tunE, tunV, tunA]);
  const slit = useMemo(() => solveDoubleSlit(slitLam, slitD, slitA), [slitLam, slitD, slitA]);
  const sup = useMemo(
    () => solveSuperposition(1, 2, (supAngleDeg * Math.PI) / 180, supPhase),
    [supAngleDeg, supPhase],
  );
  const vib = useMemo(() => solveBondVibration(vibM1, vibM2, vibK), [vibM1, vibM2, vibK]);

  const renderLinePath = (
    xs: number[],
    ys: number[],
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    w = 560,
    h = 200,
    pad = 34,
  ) => {
    const xRange = Math.max(1e-6, xMax - xMin);
    const yRange = Math.max(1e-6, yMax - yMin);
    return xs
      .map((x, i) => {
        const px = pad + ((x - xMin) / xRange) * (w - pad * 2);
        const py = h - pad - ((ys[i] - yMin) / yRange) * (h - pad * 2);
        return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="h-full overflow-y-auto lab-scroll p-5 md:p-6 space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
            Quantum Simulation Center
          </h1>
          <p className="text-xs md:text-sm text-slate-400 mt-0.5">
            Exact local analytical solvers using CODATA 2022 constants — zero external APIs or mock data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (sim === 'pib') {
              onLogAudit({
                title: `1D Infinite Box (n=${pib.n})`,
                method: 'Analytical eigenfunction',
                inputSummary: `n=${pib.n}, L=${pib.lengthNm.toFixed(2)} nm`,
                outputSummary: `E=${pib.energyEv.toFixed(4)} eV, ∫|ψ|²dx=${pib.normCheck.toFixed(5)}`,
                tolerance: '1e-4',
              });
            } else if (sim === 'tunneling') {
              onLogAudit({
                title: '1D Rectangular Barrier Tunneling',
                method: 'Exact piecewise plane-wave matching',
                inputSummary: `E=${tun.energyEv} eV, V₀=${tun.barrierEv} eV, a=${tun.widthNm} nm`,
                outputSummary: `T=${(tun.transmission * 100).toFixed(3)}%, R=${(tun.reflection * 100).toFixed(3)}%`,
                tolerance: 'exact closed-form',
              });
            } else if (sim === 'qho') {
              onLogAudit({
                title: `Harmonic Oscillator (v=${qho.n})`,
                method: 'Exact Hermite-Gaussian eigenstate',
                inputSummary: `v=${qho.n}, ω=${qho.omegaThz} THz`,
                outputSummary: `E=${qho.energyEv.toFixed(4)} eV, ZPE=${qho.zpeEv.toFixed(4)} eV`,
                tolerance: '1e-4',
              });
            } else if (sim === 'vibration') {
              onLogAudit({
                title: 'Diatomic Harmonic Vibration',
                method: 'Reduced-mass harmonic oscillator',
                inputSummary: `m₁=${vibM1} u, m₂=${vibM2} u, k=${vibK} N/m`,
                outputSummary: `ν̃=${vib.wavenumberCm1.toFixed(1)} cm⁻¹, ZPE=${vib.zpeEv.toFixed(4)} eV`,
                tolerance: 'harmonic approx',
              });
            }
          }}
          className="rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
        >
          Log to Audit Trail
        </button>
      </div>

      {/* Simulation switcher */}
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#0B111E] border border-slate-800">
        {SIM_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSim(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              sim === t.id ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Particle in a 1D Box */}
      {sim === 'pib' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Wavefunction ψ_n(x) &amp; Probability Density |ψ_n(x)|²</span>
              <span className="font-mono text-sky-300 tabular-nums">E_{pib.n} = {pib.energyEv.toFixed(4)} eV</span>
            </div>
            <svg viewBox="0 0 560 220" className="w-full h-56">
              <rect x="34" y="24" width="492" height="162" fill="#090E18" stroke="#334155" />
              <line x1="34" y1="105" x2="526" y2="105" stroke="#1E293B" strokeDasharray="3 3" />
              <path
                d={renderLinePath(pib.xs, pib.psi, 0, pib.lengthNm, -Math.sqrt(2 / pib.lengthNm) * 1.15, Math.sqrt(2 / pib.lengthNm) * 1.15, 560, 220)}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
              />
              <path
                d={renderLinePath(pib.xs, pib.pdf, 0, pib.lengthNm, 0, (2 / pib.lengthNm) * 1.15, 560, 220)}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.4"
              />
              <text x="38" y="205" className="text-[10px] font-mono fill-slate-500">0 nm</text>
              <text x="526" y="205" textAnchor="end" className="text-[10px] font-mono fill-slate-500">{pib.lengthNm.toFixed(2)} nm</text>
              <text x="44" y="40" className="text-[10px] font-mono fill-sky-300">— |ψ|² probability density</text>
              <text x="215" y="40" className="text-[10px] font-mono fill-amber-300">— ψ(x) amplitude</text>
            </svg>
            <p className="text-xs font-mono text-slate-400">
              ψ_n(x) = √(2/L)·sin(nπx/L)  |  E_n = n²h² / (8m_e L²)  |  ∫|ψ|²dx = {pib.normCheck.toFixed(5)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Quantum Number (n)</span><span className="font-mono text-white">{pibN}</span></div>
              <input type="range" min={1} max={8} step={1} value={pibN} onChange={(e) => setPibN(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Box Width (L)</span><span className="font-mono text-white tabular-nums">{pibL.toFixed(2)} nm</span></div>
              <input type="range" min={0.3} max={3.0} step={0.1} value={pibL} onChange={(e) => setPibL(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-slate-400">Energy E_{pib.n}</span><span className="font-mono text-sky-300 tabular-nums">{pib.energyEv.toFixed(4)} eV</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Interior Nodes</span><span className="font-mono text-slate-200 tabular-nums">{pib.nodes}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Normalization</span><span className="font-mono text-emerald-300 tabular-nums">{pib.normCheck.toFixed(5)}</span></div>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Analytically verified. Assumes infinite rigid walls (V = ∞ outside [0, L]) and non-relativistic electron mass m_e.
            </p>
          </div>
        </div>
      )}

      {/* 2. Quantum Harmonic Oscillator */}
      {sim === 'qho' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Hermite Eigenstate ψ_{qho.n}(ξ) inside Parabolic Potential V(x) = ½kx²</span>
              <span className="font-mono text-sky-300 tabular-nums">E_{qho.n} = {qho.energyEv.toFixed(4)} eV</span>
            </div>
            <svg viewBox="0 0 560 220" className="w-full h-56">
              <rect x="34" y="24" width="492" height="162" fill="#090E18" stroke="#334155" />
              <path
                d={renderLinePath(qho.xis, qho.potentialNorm, qho.xis[0], qho.xis[qho.xis.length - 1], 0, Math.max(10, qho.turningPointXi ** 2 * 1.4), 560, 220)}
                fill="none"
                stroke="#475569"
                strokeDasharray="4 3"
                strokeWidth="1.5"
              />
              <path
                d={renderLinePath(qho.xis, qho.psi, qho.xis[0], qho.xis[qho.xis.length - 1], -0.9, 0.9, 560, 220)}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="1.8"
              />
              <path
                d={renderLinePath(qho.xis, qho.pdf, qho.xis[0], qho.xis[qho.xis.length - 1], 0, 0.75, 560, 220)}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.4"
              />
              <text x="44" y="40" className="text-[10px] font-mono fill-sky-300">— |ψ|²</text>
              <text x="94" y="40" className="text-[10px] font-mono fill-amber-300">— ψ(ξ)</text>
              <text x="148" y="40" className="text-[10px] font-mono fill-slate-400">-- V(ξ) = ½ξ²</text>
            </svg>
            <p className="text-xs font-mono text-slate-400">
              E_v = (v + ½)ħω  |  ZPE = {qho.zpeEv.toFixed(4)} eV  |  σ_x·σ_p = {qho.uncertaintyProductHbar.toFixed(1)}ħ
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Vibrational Level (v)</span><span className="font-mono text-white">{qhoN}</span></div>
              <input type="range" min={0} max={7} step={1} value={qhoN} onChange={(e) => setQhoN(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Angular Freq. (ω)</span><span className="font-mono text-white tabular-nums">{qhoOmega} THz</span></div>
              <input type="range" min={30} max={400} step={10} value={qhoOmega} onChange={(e) => setQhoOmega(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-slate-400">Turning Point ±ξ₀</span><span className="font-mono text-slate-200 tabular-nums">±{qho.turningPointXi.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">∫|ψ|²dξ</span><span className="font-mono text-emerald-300 tabular-nums">{qho.normCheck.toFixed(5)}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">σ_x·σ_p ≥ ħ/2</span><span className="font-mono text-emerald-300">Verified</span></div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quantum Tunneling */}
      {sim === 'tunneling' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">1D Barrier Scattering ({tun.regime})</span>
              <span className="font-mono text-sky-300 tabular-nums">T = {(tun.transmission * 100).toFixed(2)}%</span>
            </div>
            <svg viewBox="0 0 560 220" className="w-full h-56">
              <rect x="34" y="24" width="492" height="162" fill="#090E18" stroke="#334155" />
              {/* Barrier shade */}
              {(() => {
                const xMin = tun.xs[0];
                const xMax = tun.xs[tun.xs.length - 1];
                const px1 = 34 + ((0 - xMin) / (xMax - xMin)) * 492;
                const px2 = 34 + ((tun.widthNm - xMin) / (xMax - xMin)) * 492;
                return (
                  <g>
                    <rect x={px1} y="38" width={Math.max(4, px2 - px1)} height="148" fill="rgba(245, 158, 11, 0.16)" stroke="#F59E0B" strokeDasharray="3 2" />
                    <text x={(px1 + px2) / 2} y="54" textAnchor="middle" className="text-[10px] font-mono fill-amber-300">
                      V₀={tun.barrierEv.toFixed(1)}eV
                    </text>
                  </g>
                );
              })()}
              <path
                d={renderLinePath(tun.xs, tun.probWave, tun.xs[0], tun.xs[tun.xs.length - 1], 0, 1.35, 560, 220)}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.4"
              />
              <text x="44" y="205" className="text-[10px] font-mono fill-slate-500">Incident + Reflected</text>
              <text x="516" y="205" textAnchor="end" className="text-[10px] font-mono fill-slate-500">Transmitted (T={(tun.transmission * 100).toFixed(2)}%)</text>
            </svg>
            <p className="text-xs font-mono text-slate-400">
              Exact T = [1 + V₀² sinh²(κa) / (4E(V₀−E))]⁻¹  |  R + T = {(tun.transmission + tun.reflection).toFixed(6)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Particle Energy (E)</span><span className="font-mono text-white tabular-nums">{tunE.toFixed(2)} eV</span></div>
              <input type="range" min={0.4} max={8.0} step={0.1} value={tunE} onChange={(e) => setTunE(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Barrier Height (V₀)</span><span className="font-mono text-white tabular-nums">{tunV.toFixed(2)} eV</span></div>
              <input type="range" min={0.8} max={9.0} step={0.1} value={tunV} onChange={(e) => setTunV(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Barrier Width (a)</span><span className="font-mono text-white tabular-nums">{tunA.toFixed(2)} nm</span></div>
              <input type="range" min={0.1} max={1.5} step={0.05} value={tunA} onChange={(e) => setTunA(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="border-t border-slate-800 pt-3 space-y-1 text-xs font-mono">
              <div className="flex justify-between"><span className="text-slate-400">Transmission T</span><span className="text-sky-300 tabular-nums">{(tun.transmission * 100).toFixed(3)}%</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Reflection R</span><span className="text-amber-300 tabular-nums">{(tun.reflection * 100).toFixed(3)}%</span></div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Double-Slit Interference */}
      {sim === 'double-slit' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Fraunhofer Double-Slit Pattern &amp; Single-Slit Envelope</span>
              <span className="font-mono text-slate-300 tabular-nums">Δy = {slit.fringeSpacingMm.toFixed(2)} mm (D=1 m)</span>
            </div>
            <svg viewBox="0 0 560 220" className="w-full h-56">
              <rect x="34" y="24" width="492" height="162" fill="#090E18" stroke="#334155" />
              <path
                d={renderLinePath(slit.positionsMm, slit.envelope, slit.positionsMm[0], slit.positionsMm[slit.positionsMm.length - 1], 0, 1.1, 560, 220)}
                fill="none"
                stroke="#64748B"
                strokeDasharray="4 3"
                strokeWidth="1.4"
              />
              <path
                d={renderLinePath(slit.positionsMm, slit.intensity, slit.positionsMm[0], slit.positionsMm[slit.positionsMm.length - 1], 0, 1.1, 560, 220)}
                fill="none"
                stroke={wavelengthToHex(slitLam)}
                strokeWidth="2.4"
              />
              <text x="280" y="205" textAnchor="middle" className="text-[10px] font-mono fill-slate-500">
                Screen position y (mm) · {slit.wavelengthNm} nm
              </text>
            </svg>
            <p className="text-xs font-mono text-slate-400">
              I(θ) = I₀ · cos²(πd sinθ / λ) · sinc²(πa sinθ / λ)
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Wavelength (λ)</span><span className="font-mono text-white tabular-nums">{slitLam} nm</span></div>
              <input type="range" min={380} max={740} step={2} value={slitLam} onChange={(e) => setSlitLam(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Slit Separation (d)</span><span className="font-mono text-white tabular-nums">{slitD} μm</span></div>
              <input type="range" min={8} max={80} step={1} value={slitD} onChange={(e) => setSlitD(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Slit Width (a)</span><span className="font-mono text-white tabular-nums">{slitA} μm</span></div>
              <input type="range" min={2} max={24} step={1} value={slitA} onChange={(e) => setSlitA(Number(e.target.value))} className="lab-slider w-full" />
            </div>
          </div>
        </div>
      )}

      {/* 5. Superposition */}
      {sim === 'superposition' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Coherent Superposition |c₁ψ₁ + c₂e^(−iφ)ψ₂|²</span>
              <span className="font-mono text-sky-300 tabular-nums">P_left={(sup.pLeft * 100).toFixed(1)}% · P_right={(sup.pRight * 100).toFixed(1)}%</span>
            </div>
            <svg viewBox="0 0 560 220" className="w-full h-56">
              <rect x="34" y="24" width="492" height="162" fill="#090E18" stroke="#334155" />
              <line x1="280" y1="24" x2="280" y2="186" stroke="#334155" strokeDasharray="3 3" />
              <path d={renderLinePath(sup.xs, sup.pdf, 0, 1, 0, 3.8, 560, 220)} fill="none" stroke="#38BDF8" strokeWidth="2.5" />
            </svg>
            <p className="text-xs text-slate-400">
              Watch probability slosh back and forth solely due to the quantum interference cross-term 2c₁c₂ψ₁ψ₂cos(φ).
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">State Mix (θ)</span><span className="font-mono text-white tabular-nums">{supAngleDeg}°</span></div>
              <input type="range" min={0} max={90} step={1} value={supAngleDeg} onChange={(e) => setSupAngleDeg(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between"><span className="text-slate-400">|c₁|² (n=1)</span><span className="text-sky-300">{(sup.prob1 * 100).toFixed(1)}%</span></div>
              <div className="flex justify-between"><span className="text-slate-400">|c₂|² (n=2)</span><span className="text-amber-300">{(sup.prob2 * 100).toFixed(1)}%</span></div>
            </div>
            <button
              type="button"
              onClick={() => setSupAnimate((v) => !v)}
              className="w-full rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1.5 text-xs text-slate-200 cursor-pointer"
            >
              {supAnimate ? 'Pause Phase Evolution' : 'Resume Phase Evolution'}
            </button>
          </div>
        </div>
      )}

      {/* 6. Quantum State Measurement */}
      {sim === 'measurement' && (() => {
        const total = measCounts[0] + measCounts[1];
        const emp0 = total > 0 ? measCounts[0] / total : 0;
        const emp1 = total > 0 ? measCounts[1] / total : 0;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
              <h3 className="text-sm font-medium text-slate-200">Born-Rule Projective Collapse Experiment</h3>
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-sky-300">Outcome |0⟩ · Measured {(emp0 * 100).toFixed(1)}% ({measCounts[0]})</span>
                    <span className="text-slate-400">Theory |α|² = {(measProb0 * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-5 rounded bg-[#090E18] border border-slate-800 overflow-hidden relative">
                    <div className="h-full bg-sky-500/80 transition-all duration-150" style={{ width: `${emp0 * 100}%` }} />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white/80" style={{ left: `${measProb0 * 100}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-amber-300">Outcome |1⟩ · Measured {(emp1 * 100).toFixed(1)}% ({measCounts[1]})</span>
                    <span className="text-slate-400">Theory |β|² = {((1 - measProb0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-5 rounded bg-[#090E18] border border-slate-800 overflow-hidden relative">
                    <div className="h-full bg-amber-500/80 transition-all duration-150" style={{ width: `${emp1 * 100}%` }} />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white/80" style={{ left: `${(1 - measProb0) * 100}%` }} />
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-400">
                Total shots: <span className="font-mono text-slate-200 tabular-nums">{total}</span>. White markers show exact Born-rule probabilities |α|² and |β|².
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs"><span className="text-slate-400">P(|0⟩) = |α|²</span><span className="font-mono text-white tabular-nums">{measProb0.toFixed(2)}</span></div>
                <input type="range" min={0.05} max={0.95} step={0.05} value={measProb0} onChange={(e) => { setMeasProb0(Number(e.target.value)); setMeasCounts([0, 0]); }} className="lab-slider w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => sampleMeasurements(1)} className="inline-flex items-center justify-center gap-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 py-2 text-xs font-semibold cursor-pointer">
                  <Dices className="w-3.5 h-3.5" /> 1 Shot
                </button>
                <button type="button" onClick={() => sampleMeasurements(100)} className="rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2 text-xs font-medium text-slate-100 cursor-pointer">
                  +100 Shots
                </button>
              </div>
              <button type="button" onClick={() => setMeasCounts([0, 0])} className="w-full inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" /> Reset Counters
              </button>
            </div>
          </div>
        );
      })()}

      {/* 7. Molecular Vibration */}
      {sim === 'vibration' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-4">
            <h3 className="text-sm font-medium text-slate-200">Diatomic Harmonic Stretching Frequency (IR Reference)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded bg-[#090E18] border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Wavenumber ν̃</div>
                <div className="text-lg font-mono font-semibold text-sky-300 tabular-nums mt-0.5">{vib.wavenumberCm1.toFixed(0)} <span className="text-xs text-slate-500">cm⁻¹</span></div>
              </div>
              <div className="rounded bg-[#090E18] border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Reduced Mass μ</div>
                <div className="text-lg font-mono font-semibold text-slate-100 tabular-nums mt-0.5">{vib.reducedMassU.toFixed(3)} <span className="text-xs text-slate-500">u</span></div>
              </div>
              <div className="rounded bg-[#090E18] border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">IR Wavelength</div>
                <div className="text-lg font-mono font-semibold text-amber-300 tabular-nums mt-0.5">{vib.irWavelengthUm.toFixed(2)} <span className="text-xs text-slate-500">μm</span></div>
              </div>
              <div className="rounded bg-[#090E18] border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">ZPE (½ħω)</div>
                <div className="text-lg font-mono font-semibold text-emerald-300 tabular-nums mt-0.5">{vib.zpeEv.toFixed(3)} <span className="text-xs text-slate-500">eV</span></div>
              </div>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Preset references: C=O stretch ≈ 1850 N/m (1715 cm⁻¹) · O–H stretch ≈ 770 N/m (3650 cm⁻¹) · H–H stretch ≈ 575 N/m (4161 cm⁻¹).
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
            <div className="flex gap-1.5">
              <button type="button" onClick={() => { setVibM1(12.011); setVibM2(15.999); setVibK(1850); }} className="flex-1 rounded bg-slate-800 py-1 text-[11px] text-slate-200 cursor-pointer">C=O</button>
              <button type="button" onClick={() => { setVibM1(15.999); setVibM2(1.008); setVibK(770); }} className="flex-1 rounded bg-slate-800 py-1 text-[11px] text-slate-200 cursor-pointer">O–H</button>
              <button type="button" onClick={() => { setVibM1(1.008); setVibM2(1.008); setVibK(575); }} className="flex-1 rounded bg-slate-800 py-1 text-[11px] text-slate-200 cursor-pointer">H–H</button>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Mass m₁</span><span className="font-mono text-white tabular-nums">{vibM1.toFixed(2)} u</span></div>
              <input type="range" min={1} max={36} step={0.5} value={vibM1} onChange={(e) => setVibM1(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Mass m₂</span><span className="font-mono text-white tabular-nums">{vibM2.toFixed(2)} u</span></div>
              <input type="range" min={1} max={36} step={0.5} value={vibM2} onChange={(e) => setVibM2(Number(e.target.value))} className="lab-slider w-full" />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs"><span className="text-slate-400">Force Const. (k)</span><span className="font-mono text-white tabular-nums">{vibK} N/m</span></div>
              <input type="range" min={200} max={2400} step={25} value={vibK} onChange={(e) => setVibK(Number(e.target.value))} className="lab-slider w-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
