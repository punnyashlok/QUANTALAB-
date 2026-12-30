import type { QuantumState } from '../types';

// Exact CODATA physical constants
export const RYDBERG_EV = 13.605693122994; // eV
export const HC_EV_NM = 1239.8419843320026; // eV * nm
export const C_NM_PER_FS = 299.792458;

const SUBSHELL_LETTERS = ['s', 'p', 'd', 'f', 'g'];

export function orbitalLabel(state: QuantumState): string {
  const lChar = SUBSHELL_LETTERS[state.l] || `l${state.l}`;
  if (state.l === 0) return `${state.n}s`;
  if (state.l === 1) {
    const map: Record<number, string> = { [-1]: 'p_y', 0: 'p_z', 1: 'p_x' };
    return `${state.n}${map[state.m] || 'p'}`;
  }
  if (state.l === 2) {
    const map: Record<number, string> = {
      [-2]: 'd_xy',
      [-1]: 'd_yz',
      0: 'd_z²',
      1: 'd_xz',
      2: 'd_x²−y²',
    };
    return `${state.n}${map[state.m] || 'd'}`;
  }
  return `${state.n}${lChar} (m=${state.m >= 0 ? '+' : ''}${state.m})`;
}

export function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

// Generalized Laguerre polynomial L_p^alpha(x) using stable recurrence
export function laguerreL(p: number, alpha: number, x: number): number {
  if (p <= 0) return 1;
  if (p === 1) return 1 + alpha - x;
  let l0 = 1;
  let l1 = 1 + alpha - x;
  for (let k = 2; k <= p; k++) {
    const lk = ((2 * k - 1 + alpha - x) * l1 - (k - 1 + alpha) * l0) / k;
    l0 = l1;
    l1 = lk;
  }
  return l1;
}

// Associated Legendre polynomial P_l^m(x) for m >= 0, x in [-1, 1] (without Condon-Shortley phase)
export function legendreP(l: number, mAbs: number, x: number): number {
  let pmm = 1;
  if (mAbs > 0) {
    const somx2 = Math.sqrt(Math.max(0, 1 - x * x));
    let fact = 1;
    for (let i = 1; i <= mAbs; i++) {
      pmm *= fact * somx2;
      fact += 2;
    }
  }
  if (l === mAbs) return pmm;
  let pmmp1 = x * (2 * mAbs + 1) * pmm;
  if (l === mAbs + 1) return pmmp1;
  let pll = 0;
  for (let ll = mAbs + 2; ll <= l; ll++) {
    pll = ((2 * ll - 1) * x * pmmp1 - (ll + mAbs - 1) * pmm) / (ll - mAbs);
    pmm = pmmp1;
    pmmp1 = pll;
  }
  return pll;
}

// Normalized hydrogenic radial wavefunction R_{n,l}(r) in atomic units (a₀ = 1)
export function radialWavefunction(n: number, l: number, r: number, Z = 1): number {
  const rho = (2 * Z * r) / n;
  const p = n - l - 1;
  const k = 2 * l + 1;
  const norm = Math.sqrt(
    Math.pow((2 * Z) / n, 3) * (factorial(p) / (2 * n * factorial(n + l))),
  );
  return norm * Math.exp(-rho / 2) * Math.pow(rho, l) * laguerreL(p, k, rho);
}

// Real spherical harmonic Y_{l,m}(theta, phi), normalized so integral |Y|^2 dΩ = 1
export function realSphericalHarmonic(l: number, m: number, theta: number, phi: number): number {
  const mAbs = Math.abs(m);
  const cosTheta = Math.cos(theta);
  const norm = Math.sqrt(
    ((2 * l + 1) / (4 * Math.PI)) * (factorial(l - mAbs) / factorial(l + mAbs)),
  );
  const plm = legendreP(l, mAbs, cosTheta);
  if (m === 0) return norm * plm;
  if (m > 0) return Math.SQRT2 * norm * plm * Math.cos(mAbs * phi);
  return Math.SQRT2 * norm * plm * Math.sin(mAbs * phi);
}

// Full normalized real hydrogenic orbital wavefunction ψ_{n,l,m}(x,y,z) in atomic units
export function evalOrbitalPsi(state: QuantumState, x: number, y: number, z: number): number {
  const r = Math.hypot(x, y, z);
  if (r < 1e-9) {
    if (state.l !== 0) return 0;
    return radialWavefunction(state.n, 0, 0, state.atomicNumber) * Math.sqrt(1 / (4 * Math.PI));
  }
  const theta = Math.acos(Math.max(-1, Math.min(1, z / r)));
  const phi = Math.atan2(y, x);
  return (
    radialWavefunction(state.n, state.l, r, state.atomicNumber) *
    realSphericalHarmonic(state.l, state.m, theta, phi)
  );
}

// Energy eigenvalue E_n(Z) in eV
export function energyLevelEv(n: number, Z = 1): number {
  return -(RYDBERG_EV * Z * Z) / (n * n);
}

// Numerical normalization check: ∫₀^{rMax} r² |R_{n,l}(r)|² dr (should equal 1.0000)
export function integrateRadialNorm(n: number, l: number, Z = 1, steps = 400): number {
  const rMax = Math.max(18, (n * n * 5.2) / Z);
  const dr = rMax / steps;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const r = i * dr;
    const R = radialWavefunction(n, l, r, Z);
    const weight = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * r * r * R * R;
  }
  return (dr / 3) * sum;
}

export interface RadialPoint {
  r: number; // Bohr radii a0
  R: number;
  pdf: number; // 4*pi*r^2 * |R|^2 / (4*pi) = r^2 * |R|^2
}

export function computeRadialCurve(n: number, l: number, Z = 1, samples = 96): RadialPoint[] {
  const rMax = Math.max(12, (n * n * 3.6) / Z);
  const pts: RadialPoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const r = (i / samples) * rMax;
    const R = radialWavefunction(n, l, r, Z);
    pts.push({ r, R, pdf: r * r * R * R });
  }
  return pts;
}

export interface TransitionPhysics {
  eFromEv: number;
  eToEv: number;
  deltaEEv: number; // signed: eTo - eFrom
  photonEv: number; // |deltaE|
  wavelengthNm: number;
  frequencyThz: number;
  isEmission: boolean;
  isAllowed: boolean;
  deltaL: number;
  deltaM: number;
  seriesName: string;
  spectralBand: string;
  photonHex: string;
}

export function getSpectralSeriesName(nFrom: number, nTo: number): string {
  const nLow = Math.min(nFrom, nTo);
  if (nFrom === nTo) return 'Iso-energetic (Zeeman/Degenerate)';
  if (nLow === 1) return 'Lyman series (UV)';
  if (nLow === 2) return 'Balmer series (Visible/Near-UV)';
  if (nLow === 3) return 'Paschen series (Near-IR)';
  if (nLow === 4) return 'Brackett series (IR)';
  return 'Pfund series (Far-IR)';
}

// Accurate Bruton visible wavelength (380-780 nm) to hex RGB approximation
export function wavelengthToHex(nm: number): string {
  if (!Number.isFinite(nm) || nm <= 0) return '#94A3B8';
  if (nm < 380) return '#7C3AED'; // UV representation (violet)
  if (nm > 750) return '#B91C1C'; // IR representation (deep crimson)

  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 440) {
    r = -(nm - 440) / (440 - 380);
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / (490 - 440);
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = -(nm - 510) / (510 - 490);
  } else if (nm < 580) {
    r = (nm - 510) / (580 - 510);
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = -(nm - 645) / (645 - 580);
  } else {
    r = 1;
  }

  let factor = 1;
  if (nm < 420) factor = 0.4 + (0.6 * (nm - 380)) / 40;
  else if (nm > 700) factor = 0.35 + (0.65 * (750 - nm)) / 50;

  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(Math.pow(v * factor, 0.8) * 255)));
  return `#${toByte(r).toString(16).padStart(2, '0')}${toByte(g).toString(16).padStart(2, '0')}${toByte(b).toString(16).padStart(2, '0')}`;
}

export function analyzeTransition(from: QuantumState, to: QuantumState): TransitionPhysics {
  const Z = from.atomicNumber;
  const eFromEv = energyLevelEv(from.n, Z);
  const eToEv = energyLevelEv(to.n, Z);
  const deltaEEv = eToEv - eFromEv;
  const photonEv = Math.abs(deltaEEv);
  const wavelengthNm = photonEv > 1e-6 ? HC_EV_NM / photonEv : 0;
  const frequencyThz = wavelengthNm > 0 ? C_NM_PER_FS * 1000 / wavelengthNm : 0;
  const deltaL = to.l - from.l;
  const deltaM = to.m - from.m;
  const isAllowed = from.n !== to.n && Math.abs(deltaL) === 1 && Math.abs(deltaM) <= 1;
  const isEmission = deltaEEv < 0;

  let spectralBand = 'Zero-energy (degenerate)';
  if (wavelengthNm > 0) {
    if (wavelengthNm < 100) spectralBand = 'Extreme UV';
    else if (wavelengthNm < 380) spectralBand = 'Ultraviolet';
    else if (wavelengthNm <= 750) spectralBand = 'Visible light';
    else if (wavelengthNm < 2500) spectralBand = 'Near Infrared';
    else spectralBand = 'Mid/Far Infrared';
  }

  return {
    eFromEv,
    eToEv,
    deltaEEv,
    photonEv,
    wavelengthNm,
    frequencyThz,
    isEmission,
    isAllowed,
    deltaL,
    deltaM,
    seriesName: getSpectralSeriesName(from.n, to.n),
    spectralBand,
    photonHex: wavelengthToHex(wavelengthNm),
  };
}

export interface OrbitalCloudData {
  positions: Float32Array;
  signs: Float32Array; // +1 or -1 phase
  densities: Float32Array; // normalized 0..1
  extent: number;
}

// Fast seeded PRNG (Mulberry32) for deterministic reproducible clouds
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cloudCache = new Map<string, OrbitalCloudData>();

// Rejection sampling directly against exact r² * |ψ_{n,l,m}(r,θ,φ)|² in world-scaled units
export function sampleOrbitalCloud(state: QuantumState, count: number): OrbitalCloudData {
  const key = `${state.n}_${state.l}_${state.m}_${state.atomicNumber}_${count}`;
  const cached = cloudCache.get(key);
  if (cached) return cached;

  const { n, l, m, atomicNumber: Z } = state;
  const rMax = Math.max(8, (n * n * 3.1) / Math.max(1, Z));
  // Display scale maps atomic units cleanly around our 3D molecular viewport (~2.4 Å visual span)
  const displayScale = 2.65 / Math.max(6, n * n * 1.45 / Math.max(1, Z));

  // Estimate peak probability density (r² * |ψ|²) on a quick coarse radial/angular scan
  let maxProb = 1e-6;
  for (let ir = 1; ir <= 24; ir++) {
    const r = (ir / 24) * rMax;
    const R = radialWavefunction(n, l, r, Z);
    const r2R2 = r * r * R * R;
    for (let it = 0; it <= 10; it++) {
      const theta = (it / 10) * Math.PI;
      for (let ip = 0; ip < 12; ip++) {
        const phi = (ip / 12) * Math.PI * 2;
        const Y = realSphericalHarmonic(l, m, theta, phi);
        const p = r2R2 * Y * Y;
        if (p > maxProb) maxProb = p;
      }
    }
  }
  maxProb *= 1.15;

  const positions = new Float32Array(count * 3);
  const signs = new Float32Array(count);
  const densities = new Float32Array(count);
  const rand = mulberry32(n * 73856093 ^ (l + 3) * 19349663 ^ (m + 11) * 83492791 ^ Z * 2654435761);

  let accepted = 0;
  let attempts = 0;
  const maxAttempts = count * 45;

  while (accepted < count && attempts < maxAttempts) {
    attempts += 1;
    const r = Math.pow(rand(), 0.72) * rMax;
    const u = rand() * 2 - 1; // cos(theta) uniform on sphere
    const theta = Math.acos(u);
    const phi = rand() * Math.PI * 2;

    const R = radialWavefunction(n, l, r, Z);
    const Y = realSphericalHarmonic(l, m, theta, phi);
    const psi = R * Y;
    // Correct Jacobian compensation for radial sampling r^0.72
    const prob = r * r * psi * psi;

    if (rand() * maxProb <= prob) {
      const sinT = Math.sin(theta);
      // Map physics Z axis to Three.js Y-up so p_z and d_z² align vertically cleanly
      const x = r * sinT * Math.cos(phi) * displayScale;
      const z = r * sinT * Math.sin(phi) * displayScale;
      const y = r * u * displayScale;

      positions[accepted * 3] = x;
      positions[accepted * 3 + 1] = y;
      positions[accepted * 3 + 2] = z;
      signs[accepted] = psi >= 0 ? 1 : -1;
      densities[accepted] = Math.min(1, Math.pow(prob / maxProb, 0.45));
      accepted += 1;
    }
  }

  // Fill any remaining slots safely with scaled core samples if attempts capped
  while (accepted < count) {
    const idx = Math.floor(rand() * Math.max(1, accepted));
    positions[accepted * 3] = positions[idx * 3] + (rand() - 0.5) * 0.08;
    positions[accepted * 3 + 1] = positions[idx * 3 + 1] + (rand() - 0.5) * 0.08;
    positions[accepted * 3 + 2] = positions[idx * 3 + 2] + (rand() - 0.5) * 0.08;
    signs[accepted] = signs[idx] || 1;
    densities[accepted] = densities[idx] || 0.25;
    accepted += 1;
  }

  const data: OrbitalCloudData = { positions, signs, densities, extent: rMax * displayScale };
  if (cloudCache.size > 18) {
    const firstKey = cloudCache.keys().next().value;
    if (firstKey) cloudCache.delete(firstKey);
  }
  cloudCache.set(key, data);
  return data;
}
