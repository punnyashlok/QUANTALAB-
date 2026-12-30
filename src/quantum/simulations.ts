import { SI } from './constants';

// 1. Particle in a 1D Infinite Square Well: ψ_n(x) = sqrt(2/L) sin(nπx/L)
export interface PibResult {
  n: number;
  lengthNm: number;
  energyEv: number;
  normCheck: number;
  nodes: number;
  xs: number[];
  psi: number[];
  pdf: number[];
}

export function solveParticleInBox(n: number, lengthNm: number, samples = 140): PibResult {
  const safeN = Math.max(1, Math.min(8, Math.round(n)));
  const L_m = Math.max(0.1, lengthNm) * 1e-9;
  const energyJ = (safeN * safeN * SI.h * SI.h) / (8 * SI.me * L_m * L_m);
  const energyEv = energyJ / SI.e;

  const xs: number[] = [];
  const psi: number[] = [];
  const pdf: number[] = [];
  const dx = lengthNm / samples;
  let normSum = 0;

  for (let i = 0; i <= samples; i++) {
    const x = i * dx;
    const val = Math.sqrt(2 / lengthNm) * Math.sin((safeN * Math.PI * x) / lengthNm);
    const p = val * val;
    xs.push(x);
    psi.push(val);
    pdf.push(p);
    const w = i === 0 || i === samples ? 0.5 : 1;
    normSum += w * p * dx;
  }

  return {
    n: safeN,
    lengthNm,
    energyEv,
    normCheck: normSum,
    nodes: safeN - 1,
    xs,
    psi,
    pdf,
  };
}

// Physicists' Hermite polynomial H_n(xi) via recurrence
function hermiteH(n: number, xi: number): number {
  if (n <= 0) return 1;
  if (n === 1) return 2 * xi;
  let h0 = 1;
  let h1 = 2 * xi;
  for (let k = 2; k <= n; k++) {
    const hk = 2 * xi * h1 - 2 * (k - 1) * h0;
    h0 = h1;
    h1 = hk;
  }
  return h1;
}

function fact(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// 2. Quantum Harmonic Oscillator: E_n = (n + 1/2) ħω
export interface QhoResult {
  n: number;
  omegaThz: number;
  energyEv: number;
  zpeEv: number;
  normCheck: number;
  turningPointXi: number;
  uncertaintyProductHbar: number; // σ_x σ_p / ħ = n + 0.5
  xis: number[];
  psi: number[];
  pdf: number[];
  potentialNorm: number[];
}

export function solveHarmonicOscillator(n: number, omegaThz: number, samples = 140): QhoResult {
  const safeN = Math.max(0, Math.min(7, Math.round(n)));
  const omega = Math.max(10, omegaThz) * 1e12;
  const hbarOmegaEv = (SI.hbar * omega) / SI.e;
  const energyEv = (safeN + 0.5) * hbarOmegaEv;
  const zpeEv = 0.5 * hbarOmegaEv;
  const turningPointXi = Math.sqrt(2 * safeN + 1);

  const xiMax = Math.max(4.5, turningPointXi + 2.1);
  const dxi = (2 * xiMax) / samples;
  const normConst = 1 / Math.sqrt(Math.pow(2, safeN) * fact(safeN) * Math.sqrt(Math.PI));

  const xis: number[] = [];
  const psi: number[] = [];
  const pdf: number[] = [];
  const potentialNorm: number[] = [];
  let normSum = 0;

  for (let i = 0; i <= samples; i++) {
    const xi = -xiMax + i * dxi;
    const val = normConst * hermiteH(safeN, xi) * Math.exp(-0.5 * xi * xi);
    const p = val * val;
    xis.push(xi);
    psi.push(val);
    pdf.push(p);
    potentialNorm.push(0.5 * xi * xi);
    const w = i === 0 || i === samples ? 0.5 : 1;
    normSum += w * p * dxi;
  }

  return {
    n: safeN,
    omegaThz,
    energyEv,
    zpeEv,
    normCheck: normSum,
    turningPointXi,
    uncertaintyProductHbar: safeN + 0.5,
    xis,
    psi,
    pdf,
    potentialNorm,
  };
}

// 3. Exact 1D Rectangular Barrier Quantum Tunneling (electron mass)
export interface TunnelingResult {
  energyEv: number;
  barrierEv: number;
  widthNm: number;
  transmission: number; // T in [0, 1]
  reflection: number; // R = 1 - T
  kappaOrK2: number; // nm^-1
  xs: number[];
  probWave: number[];
  regime: 'evanescent' | 'degenerate' | 'above-barrier';
}

export function solveQuantumTunneling(
  energyEv: number,
  barrierEv: number,
  widthNm: number,
  samples = 160,
): TunnelingResult {
  const E = Math.max(0.05, energyEv);
  const V0 = Math.max(0.1, barrierEv);
  const aNm = Math.max(0.05, widthNm);
  const a = aNm * 1e-9;

  const E_j = E * SI.e;
  const V_j = V0 * SI.e;
  const k1 = Math.sqrt(2 * SI.me * E_j) / SI.hbar;

  let T = 1;
  let kappaOrK2 = 0;
  let regime: TunnelingResult['regime'] = 'evanescent';

  if (Math.abs(E - V0) < 1e-4) {
    regime = 'degenerate';
    T = 1 / (1 + (SI.me * V_j * a * a) / (2 * SI.hbar * SI.hbar));
  } else if (E < V0) {
    regime = 'evanescent';
    const kappa = Math.sqrt(2 * SI.me * (V_j - E_j)) / SI.hbar;
    kappaOrK2 = kappa * 1e-9;
    const ka = Math.min(35, kappa * a);
    const sinhKa = Math.sinh(ka);
    const denom = 1 + (V_j * V_j * sinhKa * sinhKa) / (4 * E_j * (V_j - E_j));
    T = Math.min(1, Math.max(0, 1 / denom));
  } else {
    regime = 'above-barrier';
    const k2 = Math.sqrt(2 * SI.me * (E_j - V_j)) / SI.hbar;
    kappaOrK2 = k2 * 1e-9;
    const sinK2a = Math.sin(k2 * a);
    const denom = 1 + (V_j * V_j * sinK2a * sinK2a) / (4 * E_j * (E_j - V_j));
    T = Math.min(1, Math.max(0, 1 / denom));
  }

  // Representative spatial amplitude envelope across [-1, aNm + 1]
  const xMin = -0.8;
  const xMax = aNm + 0.8;
  const xs: number[] = [];
  const probWave: number[] = [];
  const k1Nm = k1 * 1e-9;

  for (let i = 0; i <= samples; i++) {
    const x = xMin + (i / samples) * (xMax - xMin);
    xs.push(x);
    if (x < 0) {
      const rAmp = Math.sqrt(Math.max(0, 1 - T));
      const psiSq = 1 + rAmp * rAmp + 2 * rAmp * Math.cos(2 * k1Nm * x);
      probWave.push(psiSq * 0.5);
    } else if (x <= aNm) {
      if (regime === 'evanescent') {
        const decay = Math.exp(-2 * Math.min(18, kappaOrK2 * x));
        probWave.push(Math.max(T * 0.5, 0.5 * (decay * (1 - T) + T)));
      } else {
        probWave.push(0.5 * (1 - (1 - T) * Math.sin((x / aNm) * Math.PI * 0.5)));
      }
    } else {
      probWave.push(0.5 * T);
    }
  }

  return {
    energyEv: E,
    barrierEv: V0,
    widthNm: aNm,
    transmission: T,
    reflection: Math.max(0, 1 - T),
    kappaOrK2,
    xs,
    probWave,
    regime,
  };
}

// 4. Double-Slit Interference (Fraunhofer diffraction * two-slit interference)
export interface DoubleSlitResult {
  wavelengthNm: number;
  slitSeparationUm: number;
  slitWidthUm: number;
  screenDistCm: number;
  fringeSpacingMm: number;
  positionsMm: number[];
  intensity: number[];
  envelope: number[];
}

export function solveDoubleSlit(
  wavelengthNm: number,
  slitSeparationUm: number,
  slitWidthUm: number,
  screenDistCm = 100,
  samples = 180,
): DoubleSlitResult {
  const lam = Math.max(200, wavelengthNm) * 1e-9;
  const d = Math.max(1, slitSeparationUm) * 1e-6;
  const a = Math.max(0.2, Math.min(d * 0.85, slitWidthUm)) * 1e-6;
  const D = Math.max(10, screenDistCm) * 1e-2;

  const fringeSpacingMm = ((lam * D) / d) * 1000;
  const spanMm = Math.max(4, fringeSpacingMm * 7);
  const positionsMm: number[] = [];
  const intensity: number[] = [];
  const envelope: number[] = [];

  for (let i = 0; i <= samples; i++) {
    const yMm = -spanMm + (i / samples) * 2 * spanMm;
    const yM = yMm * 1e-3;
    const sinTheta = yM / Math.hypot(yM, D);
    const beta = (Math.PI * a * sinTheta) / lam;
    const alpha = (Math.PI * d * sinTheta) / lam;
    const sinc = Math.abs(beta) < 1e-6 ? 1 : Math.sin(beta) / beta;
    const env = sinc * sinc;
    const intVal = env * Math.cos(alpha) * Math.cos(alpha);
    positionsMm.push(yMm);
    envelope.push(env);
    intensity.push(intVal);
  }

  return {
    wavelengthNm,
    slitSeparationUm,
    slitWidthUm: a * 1e6,
    screenDistCm,
    fringeSpacingMm,
    positionsMm,
    intensity,
    envelope,
  };
}

// 5. Two-State Superposition in 1D Box: |Ψ(x,t)|² = |c1 ψ1 + c2 e^{-iΔE t/ħ} ψ2|²
export function solveSuperposition(
  n1: number,
  n2: number,
  mixAngleRad: number,
  phaseRad: number,
  samples = 120,
): { xs: number[]; pdf: number[]; prob1: number; prob2: number; pLeft: number; pRight: number } {
  const c1 = Math.cos(mixAngleRad);
  const c2 = Math.sin(mixAngleRad);
  const xs: number[] = [];
  const pdf: number[] = [];
  const dx = 1 / samples;
  let pLeft = 0;
  let pRight = 0;

  for (let i = 0; i <= samples; i++) {
    const x = i * dx;
    const psi1 = Math.SQRT2 * Math.sin(n1 * Math.PI * x);
    const psi2 = Math.SQRT2 * Math.sin(n2 * Math.PI * x);
    const val =
      c1 * c1 * psi1 * psi1 +
      c2 * c2 * psi2 * psi2 +
      2 * c1 * c2 * psi1 * psi2 * Math.cos(phaseRad);
    xs.push(x);
    pdf.push(val);
    const w = i === 0 || i === samples ? 0.5 : 1;
    if (x < 0.5) pLeft += w * val * dx;
    else pRight += w * val * dx;
  }

  return { xs, pdf, prob1: c1 * c1, prob2: c2 * c2, pLeft, pRight };
}

// 6. Harmonic Bond Vibration (diatomic reduced-mass oscillator)
export interface VibrationResult {
  reducedMassU: number;
  forceConstantNm: number;
  wavenumberCm1: number;
  frequencyThz: number;
  zpeEv: number;
  irWavelengthUm: number;
}

export function solveBondVibration(massAU: number, massBU: number, forceConstantNm: number): VibrationResult {
  const muU = (massAU * massBU) / Math.max(0.01, massAU + massBU);
  const muKg = muU * SI.amuKg;
  const k = Math.max(10, forceConstantNm);
  const omega = Math.sqrt(k / muKg);
  const freqHz = omega / (2 * Math.PI);
  const wavenumberCm1 = freqHz / (SI.c * 100);
  const zpeEv = (0.5 * SI.hbar * omega) / SI.e;
  const irWavelengthUm = (1 / Math.max(1, wavenumberCm1)) * 1e4;
  return {
    reducedMassU: muU,
    forceConstantNm: k,
    wavenumberCm1,
    frequencyThz: freqHz * 1e-12,
    zpeEv,
    irWavelengthUm,
  };
}
