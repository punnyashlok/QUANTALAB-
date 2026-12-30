// Pure TypeScript minimal-basis STO-3G RHF (closed-shell) calculation for H2
// Real two-electron ab initio calculation following Szabo & Ostlund Ch. 3 (pp. 159–167)

import { SI } from './constants';

export interface H2ScfPoint {
  distanceAng: number;
  distanceBohr: number;
  energyHartree: number;
  energyEv: number;
  bondingMoEv: number;
  antibondingMoEv: number;
  iterations: number;
}

// STO-3G exponents & contraction coefficients for Hydrogen 1s (zeta = 1.24)
const ZETA = 1.24;
const STO3G_ALPHA = [0.109818, 0.405771, 2.22766].map((a) => a * ZETA * ZETA);
const STO3G_COEF = [0.444635, 0.535328, 0.154329];

function erfApprox(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function boysF0(t: number): number {
  if (t < 1e-8) return 1;
  return 0.5 * Math.sqrt(Math.PI / t) * erfApprox(Math.sqrt(t));
}

function primNorm(alpha: number): number {
  return Math.pow((2 * alpha) / Math.PI, 0.75);
}

// Evaluate real STO-3G RHF energy for H2 at bond distance R (Bohr)
export function solveH2Sto3g(R_ang: number): H2ScfPoint {
  const R = Math.max(0.25, Math.min(4.0, R_ang)) / SI.a0_ang;
  const R2 = R * R;

  // Build 1-electron Overlap (S), Kinetic (T), Nuclear attraction (V) matrices in atomic units
  let S12 = 0;
  let T11 = 0;
  let T12 = 0;
  let V11 = 0;
  let V12 = 0;

  for (let i = 0; i < 3; i++) {
    const a = STO3G_ALPHA[i];
    const ca = STO3G_COEF[i] * primNorm(a);
    for (let j = 0; j < 3; j++) {
      const b = STO3G_ALPHA[j];
      const cb = STO3G_COEF[j] * primNorm(b);
      const abSum = a + b;
      const mu = (a * b) / abSum;
      const s0 = Math.pow(Math.PI / abSum, 1.5);
      const sAB = s0 * Math.exp(-mu * R2);

      // Overlap
      S12 += ca * cb * sAB;

      // Kinetic (same center and two-center)
      T11 += ca * cb * (3 * mu) * s0;
      T12 += ca * cb * mu * (3 - 2 * mu * R2) * sAB;

      // Nuclear attraction (Z_A = Z_B = 1)
      // (1|V_A|1) centered on A; (1|V_B|1) offset by R
      const p11 = (2 * Math.PI) / abSum;
      V11 += ca * cb * (-p11 * (boysF0(0) + boysF0(abSum * R2)));

      const rPA = (b / abSum) * R;
      const p12 = ((2 * Math.PI) / abSum) * Math.exp(-mu * R2);
      V12 += ca * cb * (-p12 * (boysF0(abSum * rPA * rPA) + boysF0(abSum * (R - rPA) * (R - rPA))));
    }
  }

  // Two-electron integrals (ij|kl) in AO basis
  let ee1111 = 0;
  let ee1122 = 0;
  let ee1112 = 0;
  let ee1212 = 0;

  for (let i = 0; i < 3; i++) {
    const a = STO3G_ALPHA[i];
    const ca = STO3G_COEF[i] * primNorm(a);
    for (let j = 0; j < 3; j++) {
      const b = STO3G_ALPHA[j];
      const cb = STO3G_COEF[j] * primNorm(b);
      const p = a + b;
      const eAB = Math.exp(-((a * b) / p) * R2);
      const Rp_AB = (b / p) * R;
      for (let k = 0; k < 3; k++) {
        const c = STO3G_ALPHA[k];
        const cc = STO3G_COEF[k] * primNorm(c);
        for (let l = 0; l < 3; l++) {
          const d = STO3G_ALPHA[l];
          const cd = STO3G_COEF[l] * primNorm(d);
          const q = c + d;
          const eCD = Math.exp(-((c * d) / q) * R2);
          const w = ca * cb * cc * cd;
          const pre = (2 * Math.pow(Math.PI, 2.5)) / (p * q * Math.sqrt(p + q));
          const pq = (p * q) / (p + q);

          // (11|11)
          ee1111 += w * pre * boysF0(0);
          // (11|22)
          ee1122 += w * pre * boysF0(pq * R2);
          // (11|12)
          const Rq_CD = (d / q) * R;
          ee1112 += w * pre * eCD * boysF0(pq * Rq_CD * Rq_CD);
          // (12|12)
          ee1212 += w * pre * eAB * eCD * boysF0(pq * (Rp_AB - Rq_CD) * (Rp_AB - Rq_CD));
        }
      }
    }
  }

  // Symmetric H2 RHF exact 2x2 closed-shell bonding/antibonding MO energies (Szabo & Ostlund Ch. 3):
  const H11 = T11 + V11;
  const H12 = T12 + V12;

  const h_gg = (H11 + H12) / (1 + S12);
  const h_uu = (H11 - H12) / (1 - S12);

  // Two-electron integrals transformed to MO basis {σ_g, σ_u}:
  const normG4 = 1 / Math.pow(2 * (1 + S12), 2);
  const normU4 = 1 / Math.pow(2 * (1 - S12), 2);
  const normGU = 1 / (4 * (1 + S12) * (1 - S12));

  // (gg|gg) = c_g^4 * [2(11|11) + 2(11|22) + 8(11|12) + 4(12|12)]
  const J_gg = normG4 * (2 * ee1111 + 2 * ee1122 + 8 * ee1112 + 4 * ee1212);
  // (uu|gg) = c_u^2 c_g^2 * [2(11|11) + 2(11|22) - 4(12|12)]
  const J_gu = normGU * (2 * ee1111 + 2 * ee1122 - 4 * ee1212);
  // (gu|gu) = c_g^2 c_u^2 * [2(11|11) - 2(11|22)]
  const K_gu = normGU * (2 * ee1111 - 2 * ee1122);
  void normU4;

  // Exact closed-shell orbital eigenvalues and total energy
  const epsBond = h_gg + J_gg;
  const epsAnti = h_uu + 2 * J_gu - K_gu;
  const eElec = 2 * h_gg + J_gg;
  const eNuc = 1 / R;
  const totalHartree = eElec + eNuc;

  return {
    distanceAng: R_ang,
    distanceBohr: R,
    energyHartree: totalHartree,
    energyEv: totalHartree * SI.hartreeEv,
    bondingMoEv: epsBond * SI.hartreeEv,
    antibondingMoEv: epsAnti * SI.hartreeEv,
    iterations: 1,
  };
}

export function computeH2PotentialCurve(rMinAng = 0.35, rMaxAng = 2.6, points = 32): H2ScfPoint[] {
  const curve: H2ScfPoint[] = [];
  for (let i = 0; i < points; i++) {
    const r = rMinAng + (i / (points - 1)) * (rMaxAng - rMinAng);
    curve.push(solveH2Sto3g(r));
  }
  return curve;
}
