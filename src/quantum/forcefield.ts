import type { AtomNode, BondEdge } from '../types';
import { ELEMENTS, expectedBondLength } from './elements';

export interface OptimizationResult {
  atoms: AtomNode[];
  initialEnergyKcal: number;
  finalEnergyKcal: number;
  iterations: number;
}

// Compute simplified UFF-inspired potential energy (bond stretch + angle bend + non-bonded steric repulsion)
export function computeForceFieldEnergy(atoms: AtomNode[], bonds: BondEdge[]): number {
  let energy = 0;
  const atomMap = new Map<string, AtomNode>();
  const adjacency = new Map<string, string[]>();
  const bondedPairs = new Set<string>();

  for (const a of atoms) {
    atomMap.set(a.id, a);
    adjacency.set(a.id, []);
  }

  // 1. Harmonic bond stretching
  for (const b of bonds) {
    const a1 = atomMap.get(b.sourceId);
    const a2 = atomMap.get(b.targetId);
    if (!a1 || !a2) continue;
    const dx = a2.x - a1.x;
    const dy = a2.y - a1.y;
    const dz = a2.z - a1.z;
    const r = Math.hypot(dx, dy, dz) || 1e-4;
    const r0 = expectedBondLength(a1.element, a2.element, b.order);
    const k = b.order === 3 ? 900 : b.order === 2 ? 600 : 340;
    energy += 0.5 * k * (r - r0) * (r - r0);
    adjacency.get(a1.id)!.push(a2.id);
    adjacency.get(a2.id)!.push(a1.id);
    bondedPairs.add(`${a1.id}|${a2.id}`);
    bondedPairs.add(`${a2.id}|${a1.id}`);
  }

  // 2. VSEPR-aware angle bending
  for (const center of atoms) {
    const neighbors = adjacency.get(center.id) || [];
    if (neighbors.length < 2) continue;
    const idealDeg =
      center.element === 'O' && neighbors.length === 2
        ? 104.5
        : center.element === 'N' && neighbors.length === 3
        ? 107.0
        : neighbors.length === 2
        ? 180
        : neighbors.length === 3
        ? 120
        : 109.47;
    const cos0 = Math.cos((idealDeg * Math.PI) / 180);
    const kTheta = 42;

    for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        const n1 = atomMap.get(neighbors[i]);
        const n2 = atomMap.get(neighbors[j]);
        if (!n1 || !n2) continue;
        const v1x = n1.x - center.x;
        const v1y = n1.y - center.y;
        const v1z = n1.z - center.z;
        const v2x = n2.x - center.x;
        const v2y = n2.y - center.y;
        const v2z = n2.z - center.z;
        const l1 = Math.hypot(v1x, v1y, v1z) || 1e-4;
        const l2 = Math.hypot(v2x, v2y, v2z) || 1e-4;
        const cosT = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2)));
        energy += 0.5 * kTheta * (cosT - cos0) * (cosT - cos0);
      }
    }
  }

  // 3. Soft non-bonded steric repulsion (prevents atom overlap)
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const a = atoms[i];
      const b = atoms[j];
      if (bondedPairs.has(`${a.id}|${b.id}`)) continue;
      const r = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1e-4;
      const minR = (ELEMENTS[a.element].vdwRadius + ELEMENTS[b.element].vdwRadius) * 0.68;
      if (r < minR) {
        const diff = minR - r;
        energy += 28 * diff * diff;
      }
    }
  }

  return energy;
}

// Local damped steepest-descent molecular geometry optimizer (runs in < 10 ms)
export function optimizeGeometry(atoms: AtomNode[], bonds: BondEdge[], maxIterations = 80): OptimizationResult {
  const cloned = atoms.map((a) => ({ ...a }));
  const initialEnergyKcal = computeForceFieldEnergy(cloned, bonds);
  if (cloned.length < 2) {
    return { atoms: cloned, initialEnergyKcal, finalEnergyKcal: initialEnergyKcal, iterations: 0 };
  }

  const indexMap = new Map<string, number>();
  const adjacency: number[][] = cloned.map(() => []);
  const bondedPairs = new Set<string>();

  cloned.forEach((a, i) => indexMap.set(a.id, i));
  for (const b of bonds) {
    const i = indexMap.get(b.sourceId);
    const j = indexMap.get(b.targetId);
    if (i === undefined || j === undefined) continue;
    adjacency[i].push(j);
    adjacency[j].push(i);
    bondedPairs.add(`${i}|${j}`);
    bondedPairs.add(`${j}|${i}`);
  }

  const fx = new Float64Array(cloned.length);
  const fy = new Float64Array(cloned.length);
  const fz = new Float64Array(cloned.length);
  const stepSize = 0.0014;

  let iter = 0;
  for (; iter < maxIterations; iter++) {
    fx.fill(0);
    fy.fill(0);
    fz.fill(0);

    // Bond stretch forces
    for (const b of bonds) {
      const i = indexMap.get(b.sourceId);
      const j = indexMap.get(b.targetId);
      if (i === undefined || j === undefined) continue;
      const a1 = cloned[i];
      const a2 = cloned[j];
      const dx = a2.x - a1.x;
      const dy = a2.y - a1.y;
      const dz = a2.z - a1.z;
      const r = Math.hypot(dx, dy, dz) || 1e-4;
      const r0 = expectedBondLength(a1.element, a2.element, b.order);
      const k = b.order === 3 ? 420 : b.order === 2 ? 320 : 220;
      const f = k * (r - r0);
      const ux = dx / r;
      const uy = dy / r;
      const uz = dz / r;
      fx[i] += f * ux;
      fy[i] += f * uy;
      fz[i] += f * uz;
      fx[j] -= f * ux;
      fy[j] -= f * uy;
      fz[j] -= f * uz;
    }

    // Angle / neighbor repulsion push for realistic VSEPR spread
    for (let c = 0; c < cloned.length; c++) {
      const neigh = adjacency[c];
      if (neigh.length < 2) continue;
      for (let m = 0; m < neigh.length; m++) {
        for (let n = m + 1; n < neigh.length; n++) {
          const i = neigh[m];
          const j = neigh[n];
          const dx = cloned[j].x - cloned[i].x;
          const dy = cloned[j].y - cloned[i].y;
          const dz = cloned[j].z - cloned[i].z;
          const r = Math.hypot(dx, dy, dz) || 1e-4;
          const d1 = Math.hypot(cloned[i].x - cloned[c].x, cloned[i].y - cloned[c].y, cloned[i].z - cloned[c].z) || 1;
          const d2 = Math.hypot(cloned[j].x - cloned[c].x, cloned[j].y - cloned[c].y, cloned[j].z - cloned[c].z) || 1;
          const idealDeg =
            cloned[c].element === 'O' && neigh.length === 2
              ? 104.5
              : cloned[c].element === 'N' && neigh.length === 3
              ? 107
              : neigh.length === 2
              ? 180
              : neigh.length === 3
              ? 120
              : 109.47;
          const idealRad = (idealDeg * Math.PI) / 180;
          const rTarget = Math.sqrt(Math.max(0.2, d1 * d1 + d2 * d2 - 2 * d1 * d2 * Math.cos(idealRad)));
          const f = 38 * (r - rTarget);
          const ux = dx / r;
          const uy = dy / r;
          const uz = dz / r;
          fx[i] += f * ux;
          fy[i] += f * uy;
          fz[i] += f * uz;
          fx[j] -= f * ux;
          fy[j] -= f * uy;
          fz[j] -= f * uz;
        }
      }
    }

    // Non-bonded steric repulsion
    for (let i = 0; i < cloned.length; i++) {
      for (let j = i + 1; j < cloned.length; j++) {
        if (bondedPairs.has(`${i}|${j}`)) continue;
        const dx = cloned[j].x - cloned[i].x;
        const dy = cloned[j].y - cloned[i].y;
        const dz = cloned[j].z - cloned[i].z;
        const r = Math.hypot(dx, dy, dz) || 1e-4;
        const minR = (ELEMENTS[cloned[i].element].vdwRadius + ELEMENTS[cloned[j].element].vdwRadius) * 0.7;
        if (r < minR) {
          const f = -85 * (minR - r);
          const ux = dx / r;
          const uy = dy / r;
          const uz = dz / r;
          fx[i] += f * ux;
          fy[i] += f * uy;
          fz[i] += f * uz;
          fx[j] -= f * ux;
          fy[j] -= f * uy;
          fz[j] -= f * uz;
        }
      }
    }

    let maxDisp = 0;
    for (let i = 0; i < cloned.length; i++) {
      const dx = Math.max(-0.08, Math.min(0.08, fx[i] * stepSize));
      const dy = Math.max(-0.08, Math.min(0.08, fy[i] * stepSize));
      const dz = Math.max(-0.08, Math.min(0.08, fz[i] * stepSize));
      cloned[i].x += dx;
      cloned[i].y += dy;
      cloned[i].z += dz;
      const d = Math.hypot(dx, dy, dz);
      if (d > maxDisp) maxDisp = d;
    }
    if (maxDisp < 0.0005) break;
  }

  // Re-center molecule cleanly at origin
  const cx = cloned.reduce((s, a) => s + a.x, 0) / cloned.length;
  const cy = cloned.reduce((s, a) => s + a.y, 0) / cloned.length;
  const cz = cloned.reduce((s, a) => s + a.z, 0) / cloned.length;
  for (const a of cloned) {
    a.x = Number((a.x - cx).toFixed(4));
    a.y = Number((a.y - cy).toFixed(4));
    a.z = Number((a.z - cz).toFixed(4));
  }

  return {
    atoms: cloned,
    initialEnergyKcal,
    finalEnergyKcal: computeForceFieldEnergy(cloned, bonds),
    iterations: iter + 1,
  };
}
