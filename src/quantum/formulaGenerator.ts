import type { AtomNode, BondEdge, ElementSymbol, MoleculeCategory, MoleculeData } from '../types';
import { ELEMENT_LIST, ELEMENTS, expectedBondLength } from './elements';
import { optimizeGeometry } from './forcefield';
import { CURATED_MOLECULES, estimateDipoleMoment } from './molecules';

export type ElementCounts = Partial<Record<ElementSymbol, number>>;

export const MAX_GENERATED_ATOMS = 60;
export const MAX_ATOMS_PER_ELEMENT = 40;

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

function toSubscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUBSCRIPTS[d] || d)
    .join('');
}

export function normalizeCounts(counts: ElementCounts): ElementCounts {
  const out: ElementCounts = {};
  for (const spec of ELEMENT_LIST) {
    const raw = counts[spec.symbol] ?? 0;
    const clamped = Math.max(0, Math.min(MAX_ATOMS_PER_ELEMENT, Math.floor(Number.isFinite(raw) ? raw : 0)));
    if (clamped > 0) out[spec.symbol] = clamped;
  }
  return out;
}

export function getTotalAtoms(counts: ElementCounts): number {
  let total = 0;
  for (const spec of ELEMENT_LIST) {
    const n = counts[spec.symbol] ?? 0;
    if (n > 0) total += Math.floor(n);
  }
  return total;
}

export function countsSignature(counts: ElementCounts): string {
  const norm = normalizeCounts(counts);
  return Object.keys(norm)
    .sort()
    .map((k) => `${k}:${norm[k as ElementSymbol]}`)
    .join('|');
}

export function countsFromMolecule(molecule: MoleculeData): ElementCounts {
  const counts: ElementCounts = {};
  for (const a of molecule.atoms) {
    counts[a.element] = (counts[a.element] || 0) + 1;
  }
  return normalizeCounts(counts);
}

export function countsToFormula(counts: ElementCounts): string {
  const norm = normalizeCounts(counts);
  const keys = Object.keys(norm) as ElementSymbol[];
  if (keys.length === 0) return '';
  const order: ElementSymbol[] = [];
  if (norm.C) order.push('C');
  if (norm.H) order.push('H');
  for (const k of keys.sort()) {
    if (!order.includes(k)) order.push(k);
  }
  return order
    .map((el) => {
      const c = norm[el] || 0;
      return c === 1 ? el : `${el}${toSubscript(c)}`;
    })
    .join('');
}

export function estimateMassFromCounts(counts: ElementCounts): number {
  const norm = normalizeCounts(counts);
  let mass = 0;
  for (const [sym, n] of Object.entries(norm) as Array<[ElementSymbol, number]>) {
    mass += ELEMENTS[sym].atomicMass * n;
  }
  return mass;
}

const VALID_SYMBOLS = new Set<string>(ELEMENT_LIST.map((e) => e.symbol));

export interface FormulaParseResult {
  counts: ElementCounts;
  unknownSymbols: string[];
  error: string | null;
}

/** Parses chemical formulas like "CH2Cl2", "C2H5OH", "H2SO4", or "(CH3)2O" into element counts. */
export function parseFormulaInput(raw: string): FormulaParseResult {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return { counts: {}, unknownSymbols: [], error: null };

  // Convert Unicode subscripts to ASCII digits
  const normalized = cleaned.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (ch) =>
    String('₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)),
  );

  const stack: Array<Record<string, number>> = [{}];
  const unknown = new Set<string>();
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i += 1;
      continue;
    }
    if (ch === ')' || ch === ']') {
      if (stack.length === 1) {
        return { counts: {}, unknownSymbols: [], error: 'Unmatched closing parenthesis.' };
      }
      i += 1;
      let numStr = '';
      while (i < normalized.length && /\d/.test(normalized[i])) {
        numStr += normalized[i++];
      }
      const mult = numStr ? Math.max(1, parseInt(numStr, 10)) : 1;
      const group = stack.pop()!;
      const top = stack[stack.length - 1];
      for (const [el, n] of Object.entries(group)) {
        top[el] = (top[el] || 0) + n * mult;
      }
      continue;
    }
    if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i += 1;
      while (i < normalized.length && /[a-z]/.test(normalized[i])) {
        sym += normalized[i++];
      }
      let numStr = '';
      while (i < normalized.length && /\d/.test(normalized[i])) {
        numStr += normalized[i++];
      }
      const num = numStr ? Math.max(0, parseInt(numStr, 10)) : 1;
      if (!VALID_SYMBOLS.has(sym)) {
        unknown.add(sym);
      } else if (num > 0) {
        const top = stack[stack.length - 1];
        top[sym] = (top[sym] || 0) + num;
      }
      continue;
    }
    return { counts: {}, unknownSymbols: [...unknown], error: `Unexpected character "${ch}".` };
  }

  if (stack.length !== 1) {
    return { counts: {}, unknownSymbols: [...unknown], error: 'Unclosed parenthesis.' };
  }

  return {
    counts: normalizeCounts(stack[0] as ElementCounts),
    unknownSymbols: [...unknown],
    error: null,
  };
}

const CURATED_BY_SIGNATURE: Map<string, MoleculeData> = new Map();
for (const m of CURATED_MOLECULES) {
  const sig = countsSignature(countsFromMolecule(m));
  if (!CURATED_BY_SIGNATURE.has(sig)) {
    CURATED_BY_SIGNATURE.set(sig, m);
  }
}

export function findCuratedMatch(counts: ElementCounts): MoleculeData | null {
  const sig = countsSignature(counts);
  if (!sig) return null;
  return CURATED_BY_SIGNATURE.get(sig) || null;
}

// Valence-electron counts for main-group VSEPR lone-pair estimation
const VALENCE_ELECTRONS: Record<ElementSymbol, number> = {
  H: 1,
  He: 2,
  Be: 2,
  B: 3,
  C: 4,
  N: 5,
  O: 6,
  F: 7,
  Na: 1,
  Si: 4,
  P: 5,
  S: 6,
  Cl: 7,
  Br: 7,
  I: 7,
  Xe: 8,
};

const KNOWN_COMPOUND_NAMES: Record<string, { name: string; category?: Exclude<MoleculeCategory, 'all'> }> = {
  'C:1|Cl:2|H:2': { name: 'Dichloromethane', category: 'organic' },
  'C:1|Cl:3|H:1': { name: 'Chloroform', category: 'organic' },
  'C:1|Cl:1|H:3': { name: 'Chloromethane', category: 'organic' },
  'C:1|F:4': { name: 'Tetrafluoromethane', category: 'inorganic' },
  'C:1|F:2|H:2': { name: 'Difluoromethane', category: 'organic' },
  'C:1|Cl:2|F:2': { name: 'Dichlorodifluoromethane', category: 'inorganic' },
  'C:1|Br:4': { name: 'Tetrabromomethane', category: 'inorganic' },
  'C:2|F:4': { name: 'Tetrafluoroethene', category: 'organic' },
  'C:4|H:10': { name: 'Butane', category: 'hydrocarbons' },
  'C:5|H:12': { name: 'Pentane', category: 'hydrocarbons' },
  'C:6|H:14': { name: 'Hexane', category: 'hydrocarbons' },
  'C:3|H:6': { name: 'Propene', category: 'hydrocarbons' },
  'C:3|H:4': { name: 'Propyne', category: 'hydrocarbons' },
  'C:4|H:8': { name: 'Butene', category: 'hydrocarbons' },
  'C:5|H:10': { name: 'Cyclopentane', category: 'hydrocarbons' },
  'C:1|H:5|N:1': { name: 'Methylamine', category: 'organic' },
  'C:2|H:3|N:1': { name: 'Acetonitrile', category: 'organic' },
  'C:1|H:3|N:1|O:1': { name: 'Formamide', category: 'organic' },
  'C:2|H:4|O:2': { name: 'Acetic Acid', category: 'organic' },
  'C:2|H:4|O:1': { name: 'Acetaldehyde', category: 'organic' },
  'C:1|H:2|O:2': { name: 'Formic Acid', category: 'organic' },
  'F:3|N:1': { name: 'Nitrogen Trifluoride', category: 'inorganic' },
  'Cl:3|N:1': { name: 'Nitrogen Trichloride', category: 'inorganic' },
  'H:4|N:2': { name: 'Hydrazine', category: 'inorganic' },
  'H:3|N:1|O:1': { name: 'Hydroxylamine', category: 'inorganic' },
  'H:3|P:1': { name: 'Phosphine', category: 'inorganic' },
  'Cl:3|P:1': { name: 'Phosphorus Trichloride', category: 'inorganic' },
  'F:3|P:1': { name: 'Phosphorus Trifluoride', category: 'inorganic' },
  'F:5|P:1': { name: 'Phosphorus Pentafluoride', category: 'inorganic' },
  'Cl:3|O:1|P:1': { name: 'Phosphoryl Chloride', category: 'inorganic' },
  'F:2|S:1': { name: 'Sulfur Difluoride', category: 'inorganic' },
  'F:4|S:1': { name: 'Sulfur Tetrafluoride', category: 'inorganic' },
  'Cl:2|S:1': { name: 'Sulfur Dichloride', category: 'inorganic' },
  'O:3|S:1': { name: 'Sulfur Trioxide', category: 'inorganic' },
  'F:2|O:1': { name: 'Oxygen Difluoride', category: 'inorganic' },
  'B:1|H:3': { name: 'Borane', category: 'inorganic' },
  'B:1|Cl:3': { name: 'Boron Trichloride', category: 'inorganic' },
  'Be:1|H:2': { name: 'Beryllium Hydride', category: 'inorganic' },
  'Be:1|F:2': { name: 'Beryllium Fluoride', category: 'inorganic' },
  'Cl:4|Si:1': { name: 'Silicon Tetrachloride', category: 'inorganic' },
  'F:4|Si:1': { name: 'Silicon Tetrafluoride', category: 'inorganic' },
  'F:2|Xe:1': { name: 'Xenon Difluoride', category: 'inorganic' },
  'F:6|Xe:1': { name: 'Xenon Hexafluoride', category: 'inorganic' },
  'H:1|I:1': { name: 'Hydrogen Iodide', category: 'inorganic' },
  'Br:1|H:1': { name: 'Hydrogen Bromide', category: 'inorganic' },
  'F:2': { name: 'Difluorine', category: 'atoms' },
  'S:2': { name: 'Disulfur', category: 'atoms' },
  'C:1|S:2': { name: 'Carbon Disulfide', category: 'inorganic' },
  'N:2|O:1': { name: 'Nitrous Oxide', category: 'inorganic' },
  'N:1|O:2': { name: 'Nitrogen Dioxide', category: 'inorganic' },
  'F:1|Na:1': { name: 'Sodium Fluoride', category: 'inorganic' },
};

type Vec3 = [number, number, number];

function normalizeVec(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-8) return [1, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function crossVec(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dotVec(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function arbitraryPerpendicular(v: Vec3): Vec3 {
  const ref: Vec3 = Math.abs(v[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  return normalizeVec(crossVec(v, ref));
}

function vseprDirections(
  central: ElementSymbol,
  ligandCount: number,
  bondOrderSum: number,
): { dirs: Vec3[]; geometryName: string; hybridization: string; idealAngleDeg: number | null; pointGroup: string } {
  if (ligandCount <= 0) {
    return { dirs: [], geometryName: 'Monatomic', hybridization: 'Atomic', idealAngleDeg: null, pointGroup: 'K_h' };
  }
  if (ligandCount === 1) {
    return { dirs: [[1, 0, 0]], geometryName: 'Linear Diatomic', hybridization: 'σ', idealAngleDeg: 180, pointGroup: 'C∞v' };
  }

  const ve = VALENCE_ELECTRONS[central] ?? 4;
  // Estimate non-bonding lone pairs around the central atom (steric number = ligandCount + lonePairs)
  const lonePairs = Math.max(0, Math.floor((ve - bondOrderSum) / 2));
  const steric = ligandCount + lonePairs;

  if (ligandCount === 2) {
    if (central === 'O' && bondOrderSum <= 2) {
      const a = (104.5 * Math.PI) / 360;
      return {
        dirs: [[Math.sin(a), -Math.cos(a), 0], [-Math.sin(a), -Math.cos(a), 0]],
        geometryName: 'Bent',
        hybridization: 'sp³',
        idealAngleDeg: 104.5,
        pointGroup: 'C₂v',
      };
    }
    if (central === 'S' && bondOrderSum <= 2) {
      const a = (103 * Math.PI) / 360;
      return {
        dirs: [[Math.sin(a), -Math.cos(a), 0], [-Math.sin(a), -Math.cos(a), 0]],
        geometryName: 'Bent',
        hybridization: 'sp³',
        idealAngleDeg: 103,
        pointGroup: 'C₂v',
      };
    }
    if (steric === 3 || (central === 'N' && bondOrderSum >= 3)) {
      const a = (119 * Math.PI) / 360;
      return {
        dirs: [[Math.sin(a), -Math.cos(a), 0], [-Math.sin(a), -Math.cos(a), 0]],
        geometryName: 'Bent',
        hybridization: 'sp²',
        idealAngleDeg: 119,
        pointGroup: 'C₂v',
      };
    }
    if (steric === 4 && central !== 'Be' && central !== 'C' && central !== 'Si') {
      const a = (104.5 * Math.PI) / 360;
      return {
        dirs: [[Math.sin(a), -Math.cos(a), 0], [-Math.sin(a), -Math.cos(a), 0]],
        geometryName: 'Bent',
        hybridization: 'sp³',
        idealAngleDeg: 104.5,
        pointGroup: 'C₂v',
      };
    }
    return {
      dirs: [[-1, 0, 0], [1, 0, 0]],
      geometryName: 'Linear',
      hybridization: steric >= 5 ? 'sp³d' : 'sp',
      idealAngleDeg: 180,
      pointGroup: 'D∞h',
    };
  }

  if (ligandCount === 3) {
    if (steric === 4 || central === 'N' || central === 'P') {
      // Trigonal pyramidal (~107°)
      const drop = -0.34;
      const rad = Math.sqrt(1 - drop * drop);
      return {
        dirs: [
          [rad, drop, 0],
          [-0.5 * rad, drop, (Math.sqrt(3) / 2) * rad],
          [-0.5 * rad, drop, -(Math.sqrt(3) / 2) * rad],
        ],
        geometryName: 'Trigonal Pyramidal',
        hybridization: 'sp³',
        idealAngleDeg: 107,
        pointGroup: 'C₃v',
      };
    }
    if (steric >= 5 && (central === 'Cl' || central === 'Br' || central === 'I')) {
      return {
        dirs: [[1, 0, 0], [0, 1, 0], [0, -1, 0]],
        geometryName: 'T-Shaped',
        hybridization: 'sp³d',
        idealAngleDeg: 90,
        pointGroup: 'C₂v',
      };
    }
    return {
      dirs: [
        [1, 0, 0],
        [-0.5, Math.sqrt(3) / 2, 0],
        [-0.5, -Math.sqrt(3) / 2, 0],
      ],
      geometryName: 'Trigonal Planar',
      hybridization: 'sp²',
      idealAngleDeg: 120,
      pointGroup: 'D₃h',
    };
  }

  if (ligandCount === 4) {
    if (steric === 6 && central === 'Xe') {
      return {
        dirs: [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]],
        geometryName: 'Square Planar',
        hybridization: 'sp³d²',
        idealAngleDeg: 90,
        pointGroup: 'D₄h',
      };
    }
    if (steric === 5 && (central === 'S' || central === 'Xe')) {
      // Seesaw (AX4E)
      return {
        dirs: [
          [0, 1, 0],
          [0, -1, 0],
          [0.866, 0, 0.5],
          [0.866, 0, -0.5],
        ],
        geometryName: 'Seesaw',
        hybridization: 'sp³d',
        idealAngleDeg: 90,
        pointGroup: 'C₂v',
      };
    }
    const t = 1 / Math.sqrt(3);
    return {
      dirs: [
        [t, t, t],
        [-t, -t, t],
        [-t, t, -t],
        [t, -t, -t],
      ],
      geometryName: 'Tetrahedral',
      hybridization: 'sp³',
      idealAngleDeg: 109.47,
      pointGroup: 'T_d',
    };
  }

  if (ligandCount === 5) {
    return {
      dirs: [
        [0, 1, 0],
        [0, -1, 0],
        [1, 0, 0],
        [-0.5, 0, Math.sqrt(3) / 2],
        [-0.5, 0, -Math.sqrt(3) / 2],
      ],
      geometryName: 'Trigonal Bipyramidal',
      hybridization: 'sp³d',
      idealAngleDeg: 90,
      pointGroup: 'D₃h',
    };
  }

  if (ligandCount === 6) {
    return {
      dirs: [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ],
      geometryName: 'Octahedral',
      hybridization: 'sp³d²',
      idealAngleDeg: 90,
      pointGroup: 'O_h',
    };
  }

  // Fibonacci sphere fallback for exotic high coordination counts
  const dirs: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < ligandCount; i++) {
    const y = 1 - (i / Math.max(1, ligandCount - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    dirs.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
  }
  return {
    dirs,
    geometryName: `Custom (${ligandCount}-coordinate)`,
    hybridization: 'Polyhedral',
    idealAngleDeg: null,
    pointGroup: 'C₁',
  };
}

/** Generate child unit vectors spreading away from existing bonded directions around a center atom. */
function generateSpreadDirections(existing: Vec3[], needed: number, preferPlanar = false): Vec3[] {
  if (needed <= 0) return [];
  const out: Vec3[] = [];

  if (existing.length === 0) {
    const tetra: Vec3[] = [
      normalizeVec([1, 1, 1]),
      normalizeVec([-1, -1, 1]),
      normalizeVec([-1, 1, -1]),
      normalizeVec([1, -1, -1]),
    ];
    for (let i = 0; i < needed; i++) out.push(tetra[i % tetra.length]);
    return out;
  }

  const all = [...existing];
  if (all.length === 1) {
    const back = all[0]; // points from center toward parent
    const u = arbitraryPerpendicular(back);
    const v = normalizeVec(crossVec(back, u));
    const angle = preferPlanar
      ? (120 * Math.PI) / 180
      : needed === 1
      ? (109.5 * Math.PI) / 180
      : needed === 2
      ? (120 * Math.PI) / 180
      : (109.47 * Math.PI) / 180;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let k = 0; k < needed; k++) {
      const phi = (k * 2 * Math.PI) / needed;
      const dir = normalizeVec([
        back[0] * ca + (u[0] * Math.cos(phi) + v[0] * Math.sin(phi)) * sa,
        back[1] * ca + (u[1] * Math.cos(phi) + v[1] * Math.sin(phi)) * sa,
        back[2] * ca + (u[2] * Math.cos(phi) + v[2] * Math.sin(phi)) * sa,
      ]);
      out.push(dir);
      all.push(dir);
    }
    return out;
  }

  // Greedy repulsion placement on the unit sphere for 2+ existing neighbors
  for (let k = 0; k < needed; k++) {
    let bestDir: Vec3 = [0, 0, 1];
    let bestScore = -Infinity;
    const samples = 128;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let s = 0; s < samples; s++) {
      const y = 1 - ((s + 0.5) / samples) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = golden * s;
      const cand: Vec3 = [Math.cos(th) * r, y, Math.sin(th) * r];
      let minDot = 2;
      let maxDot = -2;
      for (const e of all) {
        const d = dotVec(cand, e);
        if (d < minDot) minDot = d;
        if (d > maxDot) maxDot = d;
      }
      // Maximize angular distance to the closest existing vector
      const score = -maxDot;
      if (score > bestScore) {
        bestScore = score;
        bestDir = cand;
      }
    }
    out.push(bestDir);
    all.push(bestDir);
  }
  return out;
}

export interface GeneratedMoleculeResult {
  molecule: MoleculeData;
  matchedCurated: boolean;
  warnings: string[];
}

export function generateMoleculeFromCounts(
  rawCounts: ElementCounts,
  options?: { preferCurated?: boolean },
): GeneratedMoleculeResult {
  const preferCurated = options?.preferCurated !== false;
  const counts = normalizeCounts(rawCounts);
  const total = getTotalAtoms(counts);

  if (total === 0) {
    throw new Error('Enter at least 1 atom to build a molecule.');
  }
  if (total > MAX_GENERATED_ATOMS) {
    throw new Error(`Maximum ${MAX_GENERATED_ATOMS} atoms per generated molecule.`);
  }

  const sig = countsSignature(counts);
  const formula = countsToFormula(counts);

  // 1. Exact curated catalog match
  if (preferCurated) {
    const match = CURATED_BY_SIGNATURE.get(sig);
    if (match) {
      return {
        molecule: {
          ...match,
          atoms: match.atoms.map((a) => ({ ...a })),
          bonds: match.bonds.map((b) => ({ ...b })),
          updatedAt: Date.now(),
        },
        matchedCurated: true,
        warnings: [],
      };
    }
  }

  const knownMeta = KNOWN_COMPOUND_NAMES[sig];
  const displayName = knownMeta?.name || `Custom ${formula}`;
  const category: Exclude<MoleculeCategory, 'all'> =
    knownMeta?.category ||
    (total <= 2
      ? 'atoms'
      : counts.C && Object.keys(counts).every((k) => k === 'C' || k === 'H')
      ? 'hydrocarbons'
      : counts.C
      ? 'organic'
      : 'inorganic');

  // Helper to assign clean sequential IDs per element
  const elCounter: Partial<Record<ElementSymbol, number>> = {};
  const nextAtomId = (el: ElementSymbol): string => {
    const n = (elCounter[el] || 0) + 1;
    elCounter[el] = n;
    return `${el}${n}`;
  };

  // Expand element list
  const expanded: ElementSymbol[] = [];
  for (const spec of ELEMENT_LIST) {
    const n = counts[spec.symbol] || 0;
    for (let i = 0; i < n; i++) expanded.push(spec.symbol);
  }

  // 2. Monatomic case
  if (total === 1) {
    const el = expanded[0];
    const spec = ELEMENTS[el];
    const mol: MoleculeData = {
      id: `custom-${sig.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      name: spec.name,
      formula,
      category: 'atoms',
      description: `Single ${spec.name.toLowerCase()} atom generated from element counts.`,
      beginnerSummary: `One ${spec.name.toLowerCase()} atom resting at the center of the 3D stage.`,
      studentSummary: `${spec.name} (Z = ${spec.atomicNumber}) has electron configuration ${spec.electronConfig}.`,
      researcherSummary: `Monatomic ${spec.symbol} center (m = ${spec.atomicMass} u, χ = ${spec.electronegativity || 'N/A'}).`,
      pointGroup: 'K_h',
      dipoleMomentD: 0,
      homoLumoGapEv: 0,
      hybridization: spec.electronConfig,
      geometryName: 'Monatomic',
      idealAngleDeg: null,
      atoms: [{ id: nextAtomId(el), element: el, x: 0, y: 0, z: 0 }],
      bonds: [],
      isCustom: true,
      updatedAt: Date.now(),
    };
    return { molecule: mol, matchedCurated: false, warnings: [] };
  }

  // Separate inert noble gas (He) from bondable atoms
  const inertSymbols: ElementSymbol[] = [];
  const activeSymbols: ElementSymbol[] = [];
  for (const el of expanded) {
    if (ELEMENTS[el].maxValence === 0) inertSymbols.push(el);
    else activeSymbols.push(el);
  }

  const warnings: string[] = [];

  // 3. Diatomic active pair
  if (activeSymbols.length === 2 && inertSymbols.length === 0) {
    const [a, b] = activeSymbols;
    const minTyp = Math.min(ELEMENTS[a].typicalValence[0], ELEMENTS[b].typicalValence[0]);
    const order = Math.max(1, Math.min(3, minTyp || 1)) as 1 | 2 | 3;
    const len = expectedBondLength(a, b, order);
    const atoms: AtomNode[] = [
      { id: nextAtomId(a), element: a, x: Number((-len / 2).toFixed(4)), y: 0, z: 0 },
      { id: nextAtomId(b), element: b, x: Number((len / 2).toFixed(4)), y: 0, z: 0 },
    ];
    const bonds: BondEdge[] = [{ id: 'b1', sourceId: atoms[0].id, targetId: atoms[1].id, order }];
    const dip = estimateDipoleMoment(atoms);
    const mol: MoleculeData = {
      id: `custom-${sig.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      name: displayName,
      formula,
      category,
      description: `Diatomic ${formula} molecule built from specified atom counts.`,
      beginnerSummary: `One ${ELEMENTS[a].name.toLowerCase()} and one ${ELEMENTS[b].name.toLowerCase()} atom joined together.`,
      studentSummary: `Linear diatomic geometry with bond order ${order} and r = ${len.toFixed(3)} Å.`,
      researcherSummary: `${a === b ? 'D∞h' : 'C∞v'} diatomic (r_eq ≈ ${len.toFixed(3)} Å, μ_est ≈ ${dip.toFixed(2)} D).`,
      pointGroup: a === b ? 'D∞h' : 'C∞v',
      dipoleMomentD: Number(dip.toFixed(3)),
      homoLumoGapEv: 0,
      hybridization: order === 3 ? 'sp' : order === 2 ? 'sp²' : 'σ',
      geometryName: 'Linear Diatomic',
      idealAngleDeg: 180,
      atoms,
      bonds,
      isCustom: true,
      updatedAt: Date.now(),
    };
    return { molecule: mol, matchedCurated: false, warnings };
  }

  // Classify active atoms into multivalent backbone vs monovalent terminals
  const isTerminalEl = (el: ElementSymbol): boolean =>
    el === 'H' || el === 'F' || el === 'Cl' || el === 'Br' || el === 'I' || el === 'Na';

  const backboneEls: ElementSymbol[] = [];
  const terminalEls: ElementSymbol[] = [];
  for (const el of activeSymbols) {
    if (isTerminalEl(el)) terminalEls.push(el);
    else backboneEls.push(el);
  }

  // If no multivalent backbone exists (e.g. only H/F/Cl/Na), promote the least electronegative non-H atom to central
  if (backboneEls.length === 0 && terminalEls.length > 0) {
    // Check if all atoms are identical or all monovalent
    if (terminalEls.length === 2) {
      // handled above normally, safety net
      backboneEls.push(terminalEls.shift()!);
    } else {
      const sorted = [...terminalEls].sort(
        (a, b) => ELEMENTS[a].electronegativity - ELEMENTS[b].electronegativity,
      );
      const central = sorted.shift()!;
      backboneEls.push(central);
      terminalEls.length = 0;
      terminalEls.push(...sorted);
    }
  }

  // Sort backbone so C, Si, P, S, N, B, Be, Xe form the core before O
  const backbonePriority = (el: ElementSymbol): number => {
    if (el === 'C') return 100;
    if (el === 'Si') return 95;
    if (el === 'P') return 90;
    if (el === 'S') return 88;
    if (el === 'N') return 80;
    if (el === 'B') return 75;
    if (el === 'Be') return 70;
    if (el === 'Xe') return 65;
    if (el === 'O') return 40;
    return 10;
  };
  backboneEls.sort(
    (a, b) =>
      backbonePriority(b) - backbonePriority(a) ||
      ELEMENTS[a].electronegativity - ELEMENTS[b].electronegativity,
  );

  // Build graph nodes
  interface GenNode {
    id: string;
    element: ElementSymbol;
    maxVal: number;
    targetVal: number;
    isBackbone: boolean;
    x: number;
    y: number;
    z: number;
    placed: boolean;
  }

  const pickTargetValence = (el: ElementSymbol, ligandHint: number): number => {
    const spec = ELEMENTS[el];
    if (el === 'S') {
      if (ligandHint >= 5) return 6;
      if (ligandHint >= 3) return Math.max(4, ligandHint);
      return 2;
    }
    if (el === 'P') {
      if (ligandHint >= 4) return 5;
      return 3;
    }
    if (el === 'Xe') {
      if (ligandHint >= 5) return 6;
      if (ligandHint >= 3) return 4;
      if (ligandHint >= 1) return 2;
      return 0;
    }
    return spec.typicalValence[0] || spec.maxValence || 1;
  };

  // 4. Special clean single-central-atom VSEPR path (AX_n)
  const isSingleCenter = backboneEls.length === 1 && terminalEls.length >= 1;
  if (isSingleCenter && inertSymbols.length === 0) {
    const centralEl = backboneEls[0];
    const targetVal = pickTargetValence(centralEl, terminalEls.length);
    const bondOrderEach: 1 | 2 | 3 = 1;
    const geom = vseprDirections(centralEl, terminalEls.length, terminalEls.length * bondOrderEach);
    const cId = nextAtomId(centralEl);
    const atoms: AtomNode[] = [{ id: cId, element: centralEl, x: 0, y: 0, z: 0 }];
    const bonds: BondEdge[] = [];
    // Sort ligands so identical elements cluster symmetrically across VSEPR slots
    const sortedLigands = [...terminalEls].sort(
      (a, b) => ELEMENTS[b].atomicNumber - ELEMENTS[a].atomicNumber,
    );
    sortedLigands.forEach((ligEl, idx) => {
      const dir = geom.dirs[idx];
      const len = expectedBondLength(centralEl, ligEl, 1);
      const lId = nextAtomId(ligEl);
      atoms.push({
        id: lId,
        element: ligEl,
        x: Number((dir[0] * len).toFixed(4)),
        y: Number((dir[1] * len).toFixed(4)),
        z: Number((dir[2] * len).toFixed(4)),
      });
      bonds.push({ id: `b${idx + 1}`, sourceId: cId, targetId: lId, order: 1 });
    });

    const maxAllowed = Math.max(ELEMENTS[centralEl].maxValence, targetVal);
    if (terminalEls.length > maxAllowed) {
      warnings.push(
        `${cId} carries ${terminalEls.length} bonds (typical max valence is ${ELEMENTS[centralEl].maxValence}).`,
      );
    } else if (terminalEls.length < targetVal && !ELEMENTS[centralEl].typicalValence.includes(terminalEls.length)) {
      warnings.push(`${cId} has ${targetVal - terminalEls.length} unsatisfied valence slot(s).`);
    }

    const finalAtoms =
      terminalEls.length <= 6
        ? atoms
        : optimizeGeometry(atoms, bonds, 140).atoms;
    const dip = estimateDipoleMoment(finalAtoms);
    const mol: MoleculeData = {
      id: `custom-${sig.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      name: displayName,
      formula,
      category,
      description: `${geom.geometryName} ${formula} structure generated from element counts.`,
      beginnerSummary: `One ${ELEMENTS[centralEl].name.toLowerCase()} atom surrounded by ${terminalEls.length} outer atoms in a ${geom.geometryName.toLowerCase()} arrangement.`,
      studentSummary: `${geom.hybridization} VSEPR layout (${geom.idealAngleDeg ? `${geom.idealAngleDeg}°` : 'polyhedral'}) with textbook covalent bond lengths.`,
      researcherSummary: `Exact VSEPR ${geom.pointGroup} geometry (μ_est ≈ ${dip.toFixed(2)} D, r_eq from Cordero covalent radii).`,
      pointGroup: geom.pointGroup,
      dipoleMomentD: Number(dip.toFixed(3)),
      homoLumoGapEv: 0,
      hybridization: geom.hybridization,
      geometryName: geom.geometryName,
      idealAngleDeg: geom.idealAngleDeg,
      atoms: finalAtoms,
      bonds,
      isCustom: true,
      updatedAt: Date.now(),
    };
    return { molecule: mol, matchedCurated: false, warnings };
  }

  // 5. General multi-center valence-aware graph builder
  const nodes: GenNode[] = [];
  const totalLigands = terminalEls.length;
  const oxygenCount = backboneEls.filter((e) => e === 'O').length;
  const nonOxygenCoreCount = backboneEls.filter((e) => e !== 'O').length;
  const roughLigandsPerCore = backboneEls.length > 0 ? Math.ceil(totalLigands / backboneEls.length) : 0;

  for (let idx = 0; idx < backboneEls.length; idx++) {
    const el = backboneEls[idx];
    // For single S/P/Xe oxo cores like SO3, POCl3, XeO3, account for double-bonded O ligands
    let ligandHint = idx === 0 ? totalLigands : roughLigandsPerCore;
    if ((el === 'S' || el === 'P' || el === 'Xe') && nonOxygenCoreCount === 1 && oxygenCount > 0) {
      ligandHint = totalLigands + oxygenCount * 2;
    }
    const tVal = pickTargetValence(el, ligandHint);
    nodes.push({
      id: nextAtomId(el),
      element: el,
      maxVal: Math.max(ELEMENTS[el].maxValence, tVal),
      targetVal: tVal,
      isBackbone: true,
      x: 0,
      y: 0,
      z: 0,
      placed: false,
    });
  }
  for (const el of terminalEls) {
    nodes.push({
      id: nextAtomId(el),
      element: el,
      maxVal: Math.max(1, ELEMENTS[el].maxValence),
      targetVal: 1,
      isBackbone: false,
      x: 0,
      y: 0,
      z: 0,
      placed: false,
    });
  }

  const backboneNodes = nodes.filter((n) => n.isBackbone);
  const terminalNodes = nodes.filter((n) => !n.isBackbone);

  const bondOrderUsed = new Map<string, number>();
  nodes.forEach((n) => bondOrderUsed.set(n.id, 0));
  const bonds: BondEdge[] = [];
  const bondByPair = new Map<string, BondEdge>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  const addOrUpgradeBond = (a: GenNode, b: GenNode, order: 1 | 2 | 3 = 1): BondEdge | null => {
    const k = pairKey(a.id, b.id);
    const existing = bondByPair.get(k);
    if (existing) {
      if (existing.order < 3 && order > existing.order) {
        const delta = order - existing.order;
        existing.order = order;
        bondOrderUsed.set(a.id, (bondOrderUsed.get(a.id) || 0) + delta);
        bondOrderUsed.set(b.id, (bondOrderUsed.get(b.id) || 0) + delta);
      }
      return existing;
    }
    const edge: BondEdge = { id: `b${bonds.length + 1}`, sourceId: a.id, targetId: b.id, order };
    bonds.push(edge);
    bondByPair.set(k, edge);
    bondOrderUsed.set(a.id, (bondOrderUsed.get(a.id) || 0) + order);
    bondOrderUsed.set(b.id, (bondOrderUsed.get(b.id) || 0) + order);
    return edge;
  };

  const remVal = (n: GenNode): number => n.targetVal - (bondOrderUsed.get(n.id) || 0);
  const remMax = (n: GenNode): number => n.maxVal - (bondOrderUsed.get(n.id) || 0);

  // Build backbone spanning tree: chain carbons/Si together first, then attach heteroatoms to nodes with open valence
  const connectedIds = new Set<string>();
  if (backboneNodes.length > 0) {
    connectedIds.add(backboneNodes[0].id);
    let lastMain = backboneNodes[0];

    for (let i = 1; i < backboneNodes.length; i++) {
      const node = backboneNodes[i];
      // Prefer extending the chain on C/Si/N/B atoms before attaching terminal O atoms
      let parent: GenNode | null = null;
      if (node.element === 'O' && lastMain.element !== 'O' && remVal(lastMain) >= 1) {
        // Attach O to a central atom (like S in SO3, P in POCl3, C in C2H5OH)
        parent = backboneNodes
          .slice(0, i)
          .filter((c) => remVal(c) >= 1 && c.element !== 'O')
          .sort((a, b) => remVal(b) - remVal(a))[0] || null;
      }
      if (!parent && remVal(lastMain) >= 1 && lastMain.element !== 'O') {
        parent = lastMain;
      }
      if (!parent) {
        // Find any already-connected node with remaining valence (prefer non-O)
        parent = backboneNodes
          .slice(0, i)
          .filter((c) => remVal(c) >= 1)
          .sort((a, b) => {
            const oPenA = a.element === 'O' ? -10 : 0;
            const oPenB = b.element === 'O' ? -10 : 0;
            return oPenB - oPenA || remVal(b) - remVal(a);
          })[0] || null;
      }
      if (!parent) {
        // Fallback: allow hypervalent expansion or least-bonded backbone node
        parent = backboneNodes
          .slice(0, i)
          .sort((a, b) => remMax(b) - remMax(a) || (bondOrderUsed.get(a.id) || 0) - (bondOrderUsed.get(b.id) || 0))[0];
      }
      addOrUpgradeBond(parent, node, 1);
      connectedIds.add(node.id);
      if (node.element === 'C' || node.element === 'Si' || node.element === 'N') {
        lastMain = node;
      }
    }
  }

  // Upgrade S=O, P=O, C=O when oxygens sit on S/P/N with ample valence (e.g. SO3, H2SO4, NO2)
  // First distribute terminal atoms (non-H halogens after H, or distribute evenly by open valence)
  const sortedTerminals = [...terminalNodes].sort((a, b) => {
    // Attach H slightly later? Actually distributing H evenly across C/N/O works best if halogens fill heavy atoms first
    const prio = (el: ElementSymbol) => (el === 'H' ? 0 : 1);
    return prio(b.element) - prio(a.element);
  });

  // For hydrogens in H2SO4-like oxoacids (S/P + O + H), place H on O atoms first
  const hasOxoCore = backboneNodes.some((n) => n.element === 'S' || n.element === 'P' || n.element === 'N');
  const hasOxygen = backboneNodes.some((n) => n.element === 'O');
  const hasCarbon = backboneNodes.some((n) => n.element === 'C' || n.element === 'Si');

  for (const term of sortedTerminals) {
    let host: GenNode | null = null;
    if (term.element === 'H' && hasOxoCore && hasOxygen && !hasCarbon) {
      host = backboneNodes
        .filter((n) => n.element === 'O' && remVal(n) >= 1)
        .sort((a, b) => remVal(b) - remVal(a))[0] || null;
    }
    if (!host) {
      // Pick backbone node with highest remaining target valence (keeps CH3-CH3 balanced instead of CH4 + C)
      host = backboneNodes
        .filter((n) => remVal(n) >= 1)
        .sort((a, b) => {
          // Prefer C/Si/N/P/S/B over O when filling halogens
          const oPenA = a.element === 'O' && term.element !== 'H' ? -5 : 0;
          const oPenB = b.element === 'O' && term.element !== 'H' ? -5 : 0;
          return (
            remVal(b) + oPenB - (remVal(a) + oPenA) ||
            (bondOrderUsed.get(a.id) || 0) - (bondOrderUsed.get(b.id) || 0)
          );
        })[0] || null;
    }
    if (!host) {
      // Try hypervalent expansion before overflowing
      host = backboneNodes
        .filter((n) => remMax(n) >= 1)
        .sort((a, b) => remMax(b) - remMax(a))[0] || null;
    }
    if (!host && backboneNodes.length > 0) {
      // Last-resort attach to least crowded backbone node (and report warning)
      host = [...backboneNodes].sort(
        (a, b) => (bondOrderUsed.get(a.id) || 0) - (bondOrderUsed.get(b.id) || 0),
      )[0];
    }
    if (host) {
      addOrUpgradeBond(host, term, 1);
    }
  }

  // Close a 5- or 6-carbon ring BEFORE double-bond upgrades (e.g. C5H10 -> cyclopentane)
  const carbonBackbone = backboneNodes.filter((n) => n.element === 'C');
  if (
    carbonBackbone.length >= 5 &&
    carbonBackbone.length <= 6 &&
    backboneNodes.length === carbonBackbone.length &&
    remVal(carbonBackbone[0]) >= 1 &&
    remVal(carbonBackbone[carbonBackbone.length - 1]) >= 1 &&
    !bondByPair.has(pairKey(carbonBackbone[0].id, carbonBackbone[carbonBackbone.length - 1].id))
  ) {
    addOrUpgradeBond(carbonBackbone[0], carbonBackbone[carbonBackbone.length - 1], 1);
  }

  // Upgrade unsatisfied backbone bonds to double/triple bonds (e.g., C=C in C2F4, C=O in CH2O, C≡C in C3H4, S=O in SO3, P=O in POCl3)
  let upgraded = true;
  let guard = 0;
  while (upgraded && guard < 40) {
    upgraded = false;
    guard += 1;
    const candidates = bonds
      .filter((b) => b.order < 3)
      .map((b) => {
        const n1 = nodes.find((n) => n.id === b.sourceId)!;
        const n2 = nodes.find((n) => n.id === b.targetId)!;
        return { b, n1, n2, r1: remVal(n1), r2: remVal(n2) };
      })
      .filter((c) => c.r1 >= 1 && c.r2 >= 1 && c.n1.isBackbone && c.n2.isBackbone)
      .sort((a, b) => {
        const heteroA = (a.n1.element === 'O' || a.n2.element === 'O' || a.n1.element === 'N' || a.n2.element === 'N') ? 1 : 0;
        const heteroB = (b.n1.element === 'O' || b.n2.element === 'O' || b.n1.element === 'N' || b.n2.element === 'N') ? 1 : 0;
        return heteroB - heteroA || (b.r1 + b.r2) - (a.r1 + a.r2);
      });
    if (candidates.length > 0) {
      const pick = candidates[0];
      const nextOrd = (pick.b.order + 1) as 2 | 3;
      pick.b.order = nextOrd;
      bondOrderUsed.set(pick.n1.id, (bondOrderUsed.get(pick.n1.id) || 0) + 1);
      bondOrderUsed.set(pick.n2.id, (bondOrderUsed.get(pick.n2.id) || 0) + 1);
      upgraded = true;
    }
  }

  // Build adjacency list for 3D embedding
  const adj = new Map<string, Array<{ neighbor: GenNode; order: 1 | 2 | 3 }>>();
  nodes.forEach((n) => adj.set(n.id, []));
  for (const b of bonds) {
    const n1 = nodes.find((n) => n.id === b.sourceId)!;
    const n2 = nodes.find((n) => n.id === b.targetId)!;
    adj.get(n1.id)!.push({ neighbor: n2, order: b.order });
    adj.get(n2.id)!.push({ neighbor: n1, order: b.order });
  }

  // 6. VSEPR-aware BFS 3D embedding
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const isRingLike =
    bonds.length >= nodes.length &&
    carbonBackbone.length >= 5 &&
    carbonBackbone.length === backboneNodes.length;

  if (isRingLike) {
    const nRing = backboneNodes.length;
    const ringR = (1.53 / (2 * Math.sin(Math.PI / nRing)));
    backboneNodes.forEach((node, i) => {
      const ang = (i * 2 * Math.PI) / nRing;
      node.x = Math.cos(ang) * ringR;
      node.y = Math.sin(ang) * ringR;
      node.z = nRing === 6 ? (i % 2 === 0 ? 0.22 : -0.22) : i === 0 ? 0.24 : 0;
      node.placed = true;
    });
  }

  const queue: GenNode[] = [];
  if (backboneNodes.length > 0) {
    if (!isRingLike) {
      backboneNodes[0].x = 0;
      backboneNodes[0].y = 0;
      backboneNodes[0].z = 0;
      backboneNodes[0].placed = true;
      queue.push(backboneNodes[0]);
    } else {
      queue.push(...backboneNodes);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const nbrs = adj.get(curr.id) || [];
    const placedVecs: Vec3[] = [];
    const unplaced: Array<{ neighbor: GenNode; order: 1 | 2 | 3 }> = [];

    for (const item of nbrs) {
      if (item.neighbor.placed) {
        placedVecs.push(
          normalizeVec([
            item.neighbor.x - curr.x,
            item.neighbor.y - curr.y,
            item.neighbor.z - curr.z,
          ]),
        );
      } else {
        unplaced.push(item);
      }
    }

    if (unplaced.length === 0) continue;
    const hasDouble = nbrs.some((x) => x.order >= 2);
    const dirs = generateSpreadDirections(placedVecs, unplaced.length, hasDouble || curr.element === 'B');
    unplaced.forEach((item, idx) => {
      const dir = dirs[idx];
      const len = expectedBondLength(curr.element, item.neighbor.element, item.order);
      item.neighbor.x = curr.x + dir[0] * len;
      item.neighbor.y = curr.y + dir[1] * len;
      item.neighbor.z = curr.z + dir[2] * len;
      item.neighbor.placed = true;
      queue.push(item.neighbor);
    });
  }

  // Place any unbonded noble gases (He) on a clean offset ring around the molecule
  const atoms: AtomNode[] = nodes.map((n) => ({
    id: n.id,
    element: n.element,
    x: Number(n.x.toFixed(4)),
    y: Number(n.y.toFixed(4)),
    z: Number(n.z.toFixed(4)),
  }));

  let maxRad = 2.0;
  for (const a of atoms) {
    maxRad = Math.max(maxRad, Math.hypot(a.x, a.y, a.z));
  }
  inertSymbols.forEach((el, idx) => {
    const ang = (idx * 2 * Math.PI) / Math.max(1, inertSymbols.length);
    const r = atoms.length === 0 && inertSymbols.length === 1 ? 0 : maxRad + 2.2;
    atoms.push({
      id: nextAtomId(el),
      element: el,
      x: Number((Math.cos(ang) * r).toFixed(4)),
      y: Number((Math.sin(ang) * r).toFixed(4)),
      z: 0,
    });
  });

  // 7. Force-field relaxation (local damped gradient descent)
  const opt = optimizeGeometry(atoms, bonds, 180);

  // 8. Honest valence audit notes
  for (const n of nodes) {
    const used = bondOrderUsed.get(n.id) || 0;
    const spec = ELEMENTS[n.element];
    if (used > spec.maxValence) {
      warnings.push(`${n.id} (${n.element}) has ${used} bond order (typical max ${spec.maxValence}).`);
    } else if (used < spec.typicalValence[0] && !spec.typicalValence.includes(used)) {
      warnings.push(`${n.id} (${n.element}) has ${spec.typicalValence[0] - used} open valence slot(s).`);
    }
  }
  if (inertSymbols.length > 0) {
    warnings.push(`${inertSymbols.length} noble-gas ${inertSymbols[0]} atom(s) placed unbonded.`);
  }

  // Estimate dominant hybridization & angle for metadata
  const maxDegree = Math.max(
    0,
    ...nodes.map((n) => (adj.get(n.id) || []).length),
  );
  const anyDouble = bonds.some((b) => b.order === 2);
  const anyTriple = bonds.some((b) => b.order === 3);
  const idealAngleDeg = isRingLike
    ? backboneNodes.length === 5 ? 108 : 109.47
    : anyTriple
    ? 180
    : anyDouble
    ? 120
    : maxDegree >= 4
    ? 109.47
    : maxDegree === 3
    ? 107
    : maxDegree === 2
    ? 109.5
    : null;
  const geometryName = isRingLike
    ? `${backboneNodes.length}-Membered Ring`
    : anyTriple
    ? 'Linear / Alkyne'
    : anyDouble
    ? 'Planar / Unsaturated'
    : maxDegree >= 4
    ? 'Branched Tetrahedral'
    : 'Custom 3D Graph';
  const hybridization = anyTriple ? 'sp / sp³' : anyDouble ? 'sp² / sp³' : 'sp³';
  const dipoleMomentD = estimateDipoleMoment(opt.atoms);

  // Use nodeMap reference check cleanly
  void nodeMap;

  const mol: MoleculeData = {
    id: `custom-${sig.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    name: displayName,
    formula,
    category,
    description: `${geometryName} structure generated locally from exact element counts (${total} atoms, ${bonds.length} bonds).`,
    beginnerSummary: `Built from your custom recipe of ${Object.entries(counts)
      .map(([el, n]) => `${n} ${ELEMENTS[el as ElementSymbol].name.toLowerCase()}${n! > 1 ? 's' : ''}`)
      .join(', ')}.`,
    studentSummary: `Valence-aware graph with ${bonds.length} covalent bond${bonds.length === 1 ? '' : 's'} relaxed via local UFF-inspired force field (${opt.finalEnergyKcal.toFixed(1)} kcal/mol).`,
    researcherSummary: `Procedural 3D embedding + ${opt.iterations}-step damped gradient descent (μ_est ≈ ${dipoleMomentD.toFixed(2)} D, E_FF = ${opt.finalEnergyKcal.toFixed(2)} kcal/mol).`,
    pointGroup: isRingLike ? 'D_nh' : 'C₁',
    dipoleMomentD: Number(dipoleMomentD.toFixed(3)),
    homoLumoGapEv: 0,
    hybridization,
    geometryName,
    idealAngleDeg,
    atoms: opt.atoms,
    bonds,
    isCustom: true,
    updatedAt: Date.now(),
  };

  return { molecule: mol, matchedCurated: false, warnings };
}
