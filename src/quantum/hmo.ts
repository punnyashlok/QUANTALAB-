import type { HmoResult, MoleculeData } from '../types';
import { ELEMENTS } from './elements';

// Pure TypeScript symmetric Jacobi eigenvalue solver for local Hückel MO computation
function jacobiEigenSymmetric(matrix: number[][], maxIter = 80): { values: number[]; vectors: number[][] } {
  const n = matrix.length;
  const A = matrix.map((row) => [...row]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  );

  for (let iter = 0; iter < maxIter; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let i = 0; i < n; i++) {
      if (i !== p && i !== q) {
        const aip = A[i][p];
        const aiq = A[i][q];
        A[i][p] = c * aip - s * aiq;
        A[p][i] = A[i][p];
        A[i][q] = s * aip + c * aiq;
        A[q][i] = A[i][q];
      }
    }

    for (let i = 0; i < n; i++) {
      const vip = V[i][p];
      const viq = V[i][q];
      V[i][p] = c * vip - s * viq;
      V[i][q] = s * vip + c * viq;
    }
  }

  // Since β < 0, larger positive eigenvalue k corresponds to lower energy (α + kβ)
  const indices = Array.from({ length: n }, (_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
  return {
    values: indices.map((i) => A[i][i]),
    vectors: indices.map((col) => Array.from({ length: n }, (_, row) => V[row][col])),
  };
}

// Heteroatom Hückel parameter shifts (Streitwieser defaults: h_X for α_X = α + h_X β, k_CX for β_CX = k_CX β)
const HETERO_H: Record<string, number> = { C: 0, N: 0.5, O: 1.0, S: 0.5, P: 0.2 };
const HETERO_K: Record<string, number> = {
  'C-C': 1.0,
  'C-N': 0.8,
  'C-O': 1.0,
  'O-O': 0.7,
  'N-N': 0.8,
  'C-S': 0.7,
};

export function solveHuckelMO(mol: MoleculeData): HmoResult {
  // Include heavy conjugated atoms (C, N, O, S, P) that are connected to at least one other heavy atom
  const heavySet = new Set(['C', 'N', 'O', 'S', 'P']);
  const heavyAtoms = mol.atoms.filter((a) => heavySet.has(a.element));
  const heavyIds = new Set(heavyAtoms.map((a) => a.id));

  const piBonds = mol.bonds.filter((b) => heavyIds.has(b.sourceId) && heavyIds.has(b.targetId));

  if (heavyAtoms.length < 2 || piBonds.length === 0) {
    return {
      applicable: false,
      reason: 'Requires at least two bonded heavy atoms (e.g., Benzene, Ethene, CO₂) for a π-orbital Hückel matrix.',
      atomIds: [],
      energiesAlphaBeta: [],
      eigenvectors: [],
      homoIndex: -1,
      lumoIndex: -1,
      gapBetaUnits: 0,
      piElectronCount: 0,
      chargeDensities: {},
      bondOrders: [],
    };
  }

  const n = heavyAtoms.length;
  const idxMap = new Map<string, number>();
  heavyAtoms.forEach((a, i) => idxMap.set(a.id, i));

  const H = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
  for (let i = 0; i < n; i++) {
    H[i][i] = HETERO_H[heavyAtoms[i].element] ?? 0;
  }

  for (const b of piBonds) {
    const i = idxMap.get(b.sourceId)!;
    const j = idxMap.get(b.targetId)!;
    const pair = [heavyAtoms[i].element, heavyAtoms[j].element].sort().join('-');
    const kVal = HETERO_K[pair] ?? 0.85;
    H[i][j] = kVal;
    H[j][i] = kVal;
  }

  const { values, vectors } = jacobiEigenSymmetric(H);
  const piElectronCount = heavyAtoms.reduce(
    (sum, a) => sum + Math.max(0, ELEMENTS[a.element].piElectronsPerNeutralAtom - (a.charge || 0)),
    0,
  );

  // Fill MOs in pairs (Aufbau principle)
  const occupancies = new Array<number>(n).fill(0);
  let remaining = Math.min(piElectronCount, 2 * n);
  let homoIndex = 0;
  for (let i = 0; i < n && remaining > 0; i++) {
    const occ = Math.min(2, remaining);
    occupancies[i] = occ;
    remaining -= occ;
    homoIndex = i;
  }
  const lumoIndex = Math.min(n - 1, homoIndex + 1);
  const gapBetaUnits = homoIndex < n - 1 ? Math.abs(values[homoIndex] - values[lumoIndex]) : 0;

  const chargeDensities: Record<string, number> = {};
  for (let a = 0; a < n; a++) {
    let q = 0;
    for (let mo = 0; mo < n; mo++) {
      q += occupancies[mo] * vectors[mo][a] * vectors[mo][a];
    }
    chargeDensities[heavyAtoms[a].id] = q;
  }

  const bondOrders = piBonds.map((b) => {
    const i = idxMap.get(b.sourceId)!;
    const j = idxMap.get(b.targetId)!;
    let p = 0;
    for (let mo = 0; mo < n; mo++) {
      p += occupancies[mo] * vectors[mo][i] * vectors[mo][j];
    }
    return { sourceId: b.sourceId, targetId: b.targetId, piOrder: p };
  });

  return {
    applicable: true,
    atomIds: heavyAtoms.map((a) => a.id),
    energiesAlphaBeta: values,
    eigenvectors: vectors,
    homoIndex,
    lumoIndex,
    gapBetaUnits,
    piElectronCount,
    chargeDensities,
    bondOrders,
  };
}
