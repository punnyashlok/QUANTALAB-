import type { AtomNode, BondEdge, ElementSymbol, MoleculeData } from '../types';
import { ELEMENTS } from './elements';
import { EXTRA_MOLECULES } from './moleculeCatalog';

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

export function computeFormula(atoms: AtomNode[]): string {
  const counts: Partial<Record<ElementSymbol, number>> = {};
  for (const a of atoms) {
    counts[a.element] = (counts[a.element] || 0) + 1;
  }
  const order: ElementSymbol[] = [];
  if (counts.C) order.push('C');
  if (counts.H) order.push('H');
  for (const key of Object.keys(counts).sort() as ElementSymbol[]) {
    if (!order.includes(key)) order.push(key);
  }
  return order
    .map((el) => {
      const c = counts[el] || 0;
      return c === 1 ? el : `${el}${toSubscript(c)}`;
    })
    .join('');
}

export function computeMolecularMass(atoms: AtomNode[]): number {
  return atoms.reduce((sum, a) => sum + ELEMENTS[a.element].atomicMass, 0);
}

export function estimateDipoleMoment(atoms: AtomNode[]): number {
  if (atoms.length < 2) return 0;
  const cx = atoms.reduce((s, a) => s + a.x, 0) / atoms.length;
  const cy = atoms.reduce((s, a) => s + a.y, 0) / atoms.length;
  const cz = atoms.reduce((s, a) => s + a.z, 0) / atoms.length;
  let px = 0;
  let py = 0;
  let pz = 0;
  const avgEn = atoms.reduce((s, a) => s + ELEMENTS[a.element].electronegativity, 0) / atoms.length;
  for (const a of atoms) {
    const dq = -(ELEMENTS[a.element].electronegativity - avgEn) * 0.35 + (a.charge || 0);
    px += dq * (a.x - cx);
    py += dq * (a.y - cy);
    pz += dq * (a.z - cz);
  }
  // Convert e*Angstrom to Debye (1 e*A = 4.8032 D)
  return Math.hypot(px, py, pz) * 4.8032;
}

export function createAtomId(element: ElementSymbol, existing: AtomNode[]): string {
  let idx = existing.length + 1;
  while (existing.some((a) => a.id === `${element}${idx}`)) idx += 1;
  return `${element}${idx}`;
}

export function createBondId(existing: BondEdge[]): string {
  let idx = existing.length + 1;
  while (existing.some((b) => b.id === `b${idx}`)) idx += 1;
  return `b${idx}`;
}

export function moleculeToXYZ(mol: MoleculeData): string {
  const lines = [
    String(mol.atoms.length),
    `${mol.name} (${mol.formula}) — Exported locally from QuantaLab`,
    ...mol.atoms.map(
      (a) => `${a.element.padEnd(2, ' ')}  ${a.x.toFixed(6).padStart(11, ' ')}  ${a.y.toFixed(6).padStart(11, ' ')}  ${a.z.toFixed(6).padStart(11, ' ')}`,
    ),
  ];
  return lines.join('\n');
}

export const CURATED_MOLECULES: MoleculeData[] = [
  {
    id: 'h2o',
    name: 'Water',
    formula: 'H₂O',
    category: 'inorganic',
    description: 'Bent polar triatomic molecule demonstrating sp³ lone-pair repulsion.',
    beginnerSummary: 'Two hydrogen atoms sit at a cozy angle on one oxygen atom, giving water its V-shape that lets it dissolve salts and form snowflakes.',
    studentSummary: 'Oxygen has 2 bonding pairs and 2 lone pairs (sp³), compressing the H–O–H bond angle from 109.47° to 104.45°.',
    researcherSummary: 'C₂v equilibrium geometry (r_OH = 0.9584 Å, θ_HOH = 104.45°, μ = 1.855 D, vertical IP = 12.62 eV).',
    pointGroup: 'C₂v',
    dipoleMomentD: 1.855,
    homoLumoGapEv: 10.1,
    hybridization: 'sp³',
    geometryName: 'Bent',
    idealAngleDeg: 104.45,
    atoms: [
      { id: 'O1', element: 'O', x: 0, y: 0.12, z: 0 },
      { id: 'H1', element: 'H', x: 0.757, y: -0.466, z: 0 },
      { id: 'H2', element: 'H', x: -0.757, y: -0.466, z: 0 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'O1', targetId: 'H1', order: 1 },
      { id: 'b2', sourceId: 'O1', targetId: 'H2', order: 1 },
    ],
    updatedAt: 0,
  },
  {
    id: 'ch4',
    name: 'Methane',
    formula: 'CH₄',
    category: 'hydrocarbons',
    description: 'Archetypal tetrahedral hydrocarbon with symmetric non-polar C–H bonds.',
    beginnerSummary: 'One carbon atom holds four hydrogen atoms evenly spread out like a 3D pyramid, making a balanced non-polar gas molecule.',
    studentSummary: 'Perfect sp³ hybridization with four equivalent σ bonds separated by the tetrahedral angle of 109.47°. Dipole vectors cancel to zero.',
    researcherSummary: 'T_d symmetry (r_CH = 1.0870 Å, θ_HCH = 109.471°, μ = 0 D, a₁/t₂ valence manifold, IP = 13.6 eV).',
    pointGroup: 'T_d',
    dipoleMomentD: 0,
    homoLumoGapEv: 12.4,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral',
    idealAngleDeg: 109.47,
    atoms: [
      { id: 'C1', element: 'C', x: 0, y: 0, z: 0 },
      { id: 'H1', element: 'H', x: 0.6276, y: 0.6276, z: 0.6276 },
      { id: 'H2', element: 'H', x: -0.6276, y: -0.6276, z: 0.6276 },
      { id: 'H3', element: 'H', x: -0.6276, y: 0.6276, z: -0.6276 },
      { id: 'H4', element: 'H', x: 0.6276, y: -0.6276, z: -0.6276 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'C1', targetId: 'H1', order: 1 },
      { id: 'b2', sourceId: 'C1', targetId: 'H2', order: 1 },
      { id: 'b3', sourceId: 'C1', targetId: 'H3', order: 1 },
      { id: 'b4', sourceId: 'C1', targetId: 'H4', order: 1 },
    ],
    updatedAt: 0,
  },
  {
    id: 'co2',
    name: 'Carbon Dioxide',
    formula: 'CO₂',
    category: 'inorganic',
    description: 'Linear molecule with two symmetric C=O double bonds and strong IR bending modes.',
    beginnerSummary: 'Two oxygen atoms sit straight across from each other with carbon in the center. It vibrates like a spring when it absorbs infrared heat.',
    studentSummary: 'sp hybridization yields two collinear σ+π double bonds (180°). Each C=O is polar, yet the overall dipole cancels by symmetry.',
    researcherSummary: 'D_∞h linear rotor (r_CO = 1.162 Å, μ = 0 D, antisymmetric stretch ν₃ = 2349 cm⁻¹, bend ν₂ = 667 cm⁻¹).',
    pointGroup: 'D_∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 11.2,
    hybridization: 'sp',
    geometryName: 'Linear',
    idealAngleDeg: 180,
    atoms: [
      { id: 'C1', element: 'C', x: 0, y: 0, z: 0 },
      { id: 'O1', element: 'O', x: -1.162, y: 0, z: 0 },
      { id: 'O2', element: 'O', x: 1.162, y: 0, z: 0 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'C1', targetId: 'O1', order: 2 },
      { id: 'b2', sourceId: 'C1', targetId: 'O2', order: 2 },
    ],
    updatedAt: 0,
  },
  {
    id: 'c6h6',
    name: 'Benzene',
    formula: 'C₆H₆',
    category: 'hydrocarbons',
    description: 'Planar aromatic ring with six delocalized π electrons modeled cleanly by Hückel theory.',
    beginnerSummary: 'Six carbon atoms form a flat hexagon sharing electrons smoothly around the ring, making benzene unusually stable.',
    studentSummary: 'Six sp² carbons share 6 delocalized π electrons obeying Hückel’s (4n+2) rule (n=1). HMO yields gap = 2|β| with degenerate HOMO/LUMO pairs.',
    researcherSummary: 'D₆h aromatic ring (r_CC = 1.397 Å, r_CH = 1.084 Å, HMO e₁g/e₂u gap = 2β, π-bond order p = 2/3, resonance energy ≈ 150 kJ/mol).',
    pointGroup: 'D₆h',
    dipoleMomentD: 0,
    homoLumoGapEv: 6.0,
    hybridization: 'sp²',
    geometryName: 'Planar Hexagonal',
    idealAngleDeg: 120,
    atoms: (() => {
      const atoms: AtomNode[] = [];
      const rC = 1.397;
      const rH = 2.481;
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        atoms.push({
          id: `C${i + 1}`,
          element: 'C',
          x: Number((rC * Math.cos(angle)).toFixed(4)),
          y: Number((rC * Math.sin(angle)).toFixed(4)),
          z: 0,
        });
      }
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        atoms.push({
          id: `H${i + 1}`,
          element: 'H',
          x: Number((rH * Math.cos(angle)).toFixed(4)),
          y: Number((rH * Math.sin(angle)).toFixed(4)),
          z: 0,
        });
      }
      return atoms;
    })(),
    bonds: (() => {
      const bonds: BondEdge[] = [];
      for (let i = 0; i < 6; i++) {
        const next = (i + 1) % 6;
        bonds.push({
          id: `bc${i + 1}`,
          sourceId: `C${i + 1}`,
          targetId: `C${next + 1}`,
          order: i % 2 === 0 ? 2 : 1,
        });
        bonds.push({
          id: `bh${i + 1}`,
          sourceId: `C${i + 1}`,
          targetId: `H${i + 1}`,
          order: 1,
        });
      }
      return bonds;
    })(),
    updatedAt: 0,
  },
  {
    id: 'nh3',
    name: 'Ammonia',
    formula: 'NH₃',
    category: 'inorganic',
    description: 'Trigonal pyramidal molecule exhibiting classic quantum umbrella inversion tunneling.',
    beginnerSummary: 'Nitrogen sits slightly above three hydrogen atoms like a tripod. At the quantum scale, it can gently flip inside-out like an umbrella.',
    studentSummary: 'One lone pair compresses the H–N–H bond angles to 107.0°. Quantum tunneling through the inversion barrier splits the ground state (23.79 GHz maser line).',
    researcherSummary: 'C₃v pyramidal equilibrium (r_NH = 1.012 Å, θ_HNH = 107.0°, μ = 1.47 D, inversion barrier ≈ 24.2 kJ/mol).',
    pointGroup: 'C₃v',
    dipoleMomentD: 1.47,
    homoLumoGapEv: 9.8,
    hybridization: 'sp³',
    geometryName: 'Trigonal Pyramidal',
    idealAngleDeg: 107.0,
    atoms: [
      { id: 'N1', element: 'N', x: 0, y: 0.36, z: 0 },
      { id: 'H1', element: 'H', x: 0.937, y: -0.12, z: 0 },
      { id: 'H2', element: 'H', x: -0.4685, y: -0.12, z: 0.8115 },
      { id: 'H3', element: 'H', x: -0.4685, y: -0.12, z: -0.8115 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'N1', targetId: 'H1', order: 1 },
      { id: 'b2', sourceId: 'N1', targetId: 'H2', order: 1 },
      { id: 'b3', sourceId: 'N1', targetId: 'H3', order: 1 },
    ],
    updatedAt: 0,
  },
  {
    id: 'c2h4',
    name: 'Ethene',
    formula: 'C₂H₄',
    category: 'hydrocarbons',
    description: 'Simplest alkene with a planar C=C π bond ideal for inspecting HOMO–LUMO transitions.',
    beginnerSummary: 'Two carbon atoms lock together tightly with a double bond, keeping all six atoms lined up flat like a tiny tile.',
    studentSummary: 'Each carbon is sp² hybridized with one unhybridized p_z orbital forming the π/π* frontier pair (HOMO–LUMO gap = 2|β| in HMO).',
    researcherSummary: 'D₂h planar geometry (r_CC = 1.339 Å, r_CH = 1.087 Å, θ_HCH = 117.4°, π → π* vertical excitation ≈ 7.66 eV).',
    pointGroup: 'D₂h',
    dipoleMomentD: 0,
    homoLumoGapEv: 7.66,
    hybridization: 'sp²',
    geometryName: 'Trigonal Planar',
    idealAngleDeg: 120,
    atoms: [
      { id: 'C1', element: 'C', x: -0.6695, y: 0, z: 0 },
      { id: 'C2', element: 'C', x: 0.6695, y: 0, z: 0 },
      { id: 'H1', element: 'H', x: -1.233, y: 0.929, z: 0 },
      { id: 'H2', element: 'H', x: -1.233, y: -0.929, z: 0 },
      { id: 'H3', element: 'H', x: 1.233, y: 0.929, z: 0 },
      { id: 'H4', element: 'H', x: 1.233, y: -0.929, z: 0 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'C1', targetId: 'C2', order: 2 },
      { id: 'b2', sourceId: 'C1', targetId: 'H1', order: 1 },
      { id: 'b3', sourceId: 'C1', targetId: 'H2', order: 1 },
      { id: 'b4', sourceId: 'C2', targetId: 'H3', order: 1 },
      { id: 'b5', sourceId: 'C2', targetId: 'H4', order: 1 },
    ],
    updatedAt: 0,
  },
  {
    id: 'h2',
    name: 'Dihydrogen',
    formula: 'H₂',
    category: 'atoms',
    description: 'Fundamental covalent two-electron quantum system serving as the molecular orbital benchmark.',
    beginnerSummary: 'Two hydrogen atoms share their single electrons to form the smallest, lightest molecule in the universe.',
    studentSummary: 'Two 1s atomic orbitals combine into one bonding σ_g (occupied) and one antibonding σ_u* (empty) molecular orbital, bond order = 1.',
    researcherSummary: 'D_∞h singlet ¹Σ_g⁺ ground state (r_HH = 0.7414 Å, D₀ = 4.4781 eV, ν₀ = 4161 cm⁻¹).',
    pointGroup: 'D_∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 11.4,
    hybridization: '1s–1s σ',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: null,
    atoms: [
      { id: 'H1', element: 'H', x: -0.3707, y: 0, z: 0 },
      { id: 'H2', element: 'H', x: 0.3707, y: 0, z: 0 },
    ],
    bonds: [{ id: 'b1', sourceId: 'H1', targetId: 'H2', order: 1 }],
    updatedAt: 0,
  },
  {
    id: 'c2h5oh',
    name: 'Ethanol',
    formula: 'C₂H₅OH',
    category: 'organic',
    description: 'Primary alcohol with a hydrophobic ethyl tail and hydrogen-bonding hydroxyl group.',
    beginnerSummary: 'A short carbon chain tipped with an oxygen-hydrogen group that loves mixing with water.',
    studentSummary: 'Both carbons are sp³ tetrahedral while the hydroxyl oxygen exhibits bent sp³ geometry (~104.5°–108.5°) enabling hydrogen bonding.',
    researcherSummary: 'C_s anti conformer (r_CC = 1.52 Å, r_CO = 1.43 Å, r_OH = 0.96 Å, μ ≈ 1.69 D).',
    pointGroup: 'C_s',
    dipoleMomentD: 1.69,
    homoLumoGapEv: 8.6,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral / Bent',
    idealAngleDeg: 109.47,
    atoms: [
      { id: 'C1', element: 'C', x: -1.18, y: -0.25, z: 0 },
      { id: 'C2', element: 'C', x: 0.08, y: 0.56, z: 0 },
      { id: 'O1', element: 'O', x: 1.22, y: -0.29, z: 0 },
      { id: 'H1', element: 'H', x: -2.04, y: 0.42, z: 0 },
      { id: 'H2', element: 'H', x: -1.24, y: -0.88, z: 0.89 },
      { id: 'H3', element: 'H', x: -1.24, y: -0.88, z: -0.89 },
      { id: 'H4', element: 'H', x: 0.13, y: 1.2, z: 0.89 },
      { id: 'H5', element: 'H', x: 0.13, y: 1.2, z: -0.89 },
      { id: 'H6', element: 'H', x: 2.02, y: 0.25, z: 0 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'C1', targetId: 'C2', order: 1 },
      { id: 'b2', sourceId: 'C2', targetId: 'O1', order: 1 },
      { id: 'b3', sourceId: 'C1', targetId: 'H1', order: 1 },
      { id: 'b4', sourceId: 'C1', targetId: 'H2', order: 1 },
      { id: 'b5', sourceId: 'C1', targetId: 'H3', order: 1 },
      { id: 'b6', sourceId: 'C2', targetId: 'H4', order: 1 },
      { id: 'b7', sourceId: 'C2', targetId: 'H5', order: 1 },
      { id: 'b8', sourceId: 'O1', targetId: 'H6', order: 1 },
    ],
    updatedAt: 0,
  },
  {
    id: 'h-atom',
    name: 'Hydrogen Atom',
    formula: 'H',
    category: 'atoms',
    description: 'Single-proton, single-electron benchmark atom for exact analytical quantum mechanics.',
    beginnerSummary: 'The simplest atom in nature: one proton at the center surrounded by a single electron cloud.',
    studentSummary: 'Exactly solvable two-body Coulomb problem yielding E_n = −13.606/n² eV and ψ_{n,l,m} eigenstates.',
    researcherSummary: 'Exact hydrogenic reference system (Z=1, IP = 13.5984 eV, reduced-mass Bohr radius a₀ = 0.5295 Å).',
    pointGroup: 'K_h',
    dipoleMomentD: 0,
    homoLumoGapEv: 10.2,
    hybridization: '1s¹',
    geometryName: 'Monatomic',
    idealAngleDeg: null,
    atoms: [{ id: 'H1', element: 'H', x: 0, y: 0, z: 0 }],
    bonds: [],
    updatedAt: 0,
  },
  {
    id: 'he-atom',
    name: 'Helium Atom',
    formula: 'He',
    category: 'atoms',
    description: 'Closed-shell two-electron noble gas illustrating Pauli exclusion and electron screening.',
    beginnerSummary: 'Two electrons comfortably share the very first shell around two protons, making helium calm and unreactive.',
    studentSummary: '1s² closed shell (Z=2, Z_eff ≈ 1.69 by Slater’s rules). First ionization energy is 24.59 eV — highest of any neutral element.',
    researcherSummary: 'K_h singlet ¹S₀ ground state (exact E ≈ −2.9037 Ha, RHF limit −2.8617 Ha, electron correlation ≈ −0.042 Ha).',
    pointGroup: 'K_h',
    dipoleMomentD: 0,
    homoLumoGapEv: 19.8,
    hybridization: '1s²',
    geometryName: 'Monatomic',
    idealAngleDeg: null,
    atoms: [{ id: 'He1', element: 'He', x: 0, y: 0, z: 0 }],
    bonds: [],
    updatedAt: 0,
  },
  {
    id: 'caffeine',
    name: 'Caffeine',
    formula: 'C₈H₁₀N₄O₂',
    category: 'organic',
    description: 'Planar purine alkaloid methylxanthine featuring conjugated heteroatom π rings.',
    beginnerSummary: 'A famous biological molecule made of two joined rings of carbon and nitrogen tipped with oxygen and methyl groups.',
    studentSummary: 'Conjugated bicyclic xanthine core with three methyl substituents (sp² ring carbons, sp³ methyl carbons) and two carbonyl oxygens.',
    researcherSummary: 'Planar heteroaromatic core (C₈H₁₀N₄O₂, M = 194.19 g/mol, μ ≈ 3.7 D, extensive N/O Hückel heteroatom delocalization).',
    pointGroup: 'C_s',
    dipoleMomentD: 3.7,
    homoLumoGapEv: 4.9,
    hybridization: 'sp² / sp³',
    geometryName: 'Bicyclic Aromatic',
    idealAngleDeg: 120,
    atoms: [
      // 6-membered pyrimidine ring
      { id: 'N1', element: 'N', x: -1.48, y: 0.92, z: 0 },
      { id: 'C2', element: 'C', x: -0.32, y: 1.62, z: 0 },
      { id: 'N3', element: 'N', x: 0.90, y: 0.94, z: 0 },
      { id: 'C4', element: 'C', x: 0.90, y: -0.44, z: 0 },
      { id: 'C5', element: 'C', x: -0.28, y: -1.16, z: 0 },
      { id: 'C6', element: 'C', x: -1.52, y: -0.46, z: 0 },
      // 5-membered imidazole ring fused on C4–C5
      { id: 'N7', element: 'N', x: 0.04, y: -2.49, z: 0 },
      { id: 'C8', element: 'C', x: 1.35, y: -2.56, z: 0 },
      { id: 'N9', element: 'N', x: 1.88, y: -1.32, z: 0 },
      // Carbonyl oxygens
      { id: 'O2', element: 'O', x: -0.33, y: 2.84, z: 0 },
      { id: 'O6', element: 'O', x: -2.58, y: -1.04, z: 0 },
      // Methyl carbons
      { id: 'C10', element: 'C', x: -2.74, y: 1.64, z: 0 },
      { id: 'C11', element: 'C', x: 2.16, y: 1.66, z: 0 },
      { id: 'C12', element: 'C', x: -0.88, y: -3.62, z: 0 },
      // Key hydrogens (imidazole + methyls)
      { id: 'H1', element: 'H', x: 1.92, y: -3.47, z: 0 },
      { id: 'H2', element: 'H', x: -2.62, y: 2.71, z: 0 },
      { id: 'H3', element: 'H', x: -3.32, y: 1.36, z: 0.88 },
      { id: 'H4', element: 'H', x: -3.32, y: 1.36, z: -0.88 },
      { id: 'H5', element: 'H', x: 2.98, y: 1.00, z: 0 },
      { id: 'H6', element: 'H', x: 2.22, y: 2.30, z: 0.88 },
      { id: 'H7', element: 'H', x: 2.22, y: 2.30, z: -0.88 },
      { id: 'H8', element: 'H', x: -0.32, y: -4.55, z: 0 },
      { id: 'H9', element: 'H', x: -1.52, y: -3.57, z: 0.88 },
      { id: 'H10', element: 'H', x: -1.52, y: -3.57, z: -0.88 },
    ],
    bonds: [
      { id: 'b1', sourceId: 'N1', targetId: 'C2', order: 1 },
      { id: 'b2', sourceId: 'C2', targetId: 'N3', order: 1 },
      { id: 'b3', sourceId: 'N3', targetId: 'C4', order: 1 },
      { id: 'b4', sourceId: 'C4', targetId: 'C5', order: 2 },
      { id: 'b5', sourceId: 'C5', targetId: 'C6', order: 1 },
      { id: 'b6', sourceId: 'C6', targetId: 'N1', order: 1 },
      { id: 'b7', sourceId: 'C5', targetId: 'N7', order: 1 },
      { id: 'b8', sourceId: 'N7', targetId: 'C8', order: 1 },
      { id: 'b9', sourceId: 'C8', targetId: 'N9', order: 2 },
      { id: 'b10', sourceId: 'N9', targetId: 'C4', order: 1 },
      { id: 'b11', sourceId: 'C2', targetId: 'O2', order: 2 },
      { id: 'b12', sourceId: 'C6', targetId: 'O6', order: 2 },
      { id: 'b13', sourceId: 'N1', targetId: 'C10', order: 1 },
      { id: 'b14', sourceId: 'N3', targetId: 'C11', order: 1 },
      { id: 'b15', sourceId: 'N7', targetId: 'C12', order: 1 },
      { id: 'b16', sourceId: 'C8', targetId: 'H1', order: 1 },
      { id: 'b17', sourceId: 'C10', targetId: 'H2', order: 1 },
      { id: 'b18', sourceId: 'C10', targetId: 'H3', order: 1 },
      { id: 'b19', sourceId: 'C10', targetId: 'H4', order: 1 },
      { id: 'b20', sourceId: 'C11', targetId: 'H5', order: 1 },
      { id: 'b21', sourceId: 'C11', targetId: 'H6', order: 1 },
      { id: 'b22', sourceId: 'C11', targetId: 'H7', order: 1 },
      { id: 'b23', sourceId: 'C12', targetId: 'H8', order: 1 },
      { id: 'b24', sourceId: 'C12', targetId: 'H9', order: 1 },
      { id: 'b25', sourceId: 'C12', targetId: 'H10', order: 1 },
    ],
    updatedAt: 0,
  },
  ...EXTRA_MOLECULES,
];

const LOCAL_LIBRARY_KEY = 'quantalab_saved_molecules_v1';

export function loadSavedMolecules(): MoleculeData[] {
  try {
    const raw = localStorage.getItem(LOCAL_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMoleculeLocally(mol: MoleculeData): MoleculeData[] {
  const existing = loadSavedMolecules();
  const nextItem: MoleculeData = {
    ...mol,
    id: mol.isCustom ? mol.id : `custom-${Date.now()}`,
    isCustom: true,
    updatedAt: Date.now(),
  };
  const updated = [nextItem, ...existing.filter((m) => m.id !== nextItem.id)].slice(0, 25);
  try {
    localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated;
}

export function deleteSavedMolecule(id: string): MoleculeData[] {
  const updated = loadSavedMolecules().filter((m) => m.id !== id);
  try {
    localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
