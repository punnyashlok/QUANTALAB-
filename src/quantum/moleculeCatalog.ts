import type { AtomNode, BondEdge, ElementSymbol, MoleculeCategory, MoleculeData } from '../types';

function mkAtom(id: string, element: ElementSymbol, x: number, y: number, z: number): AtomNode {
  return { id, element, x: Number(x.toFixed(4)), y: Number(y.toFixed(4)), z: Number(z.toFixed(4)) };
}

function mkBond(i: number, sourceId: string, targetId: string, order: 1 | 2 | 3 = 1): BondEdge {
  return { id: `b${i}`, sourceId, targetId, order };
}

function autoBondByDistance(atoms: AtomNode[], minD: number, maxD: number, order: 1 | 2 | 3 = 1): BondEdge[] {
  const bonds: BondEdge[] = [];
  let idx = 1;
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const a = atoms[i];
      const b = atoms[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d >= minD && d <= maxD) {
        bonds.push(mkBond(idx++, a.id, b.id, order));
      }
    }
  }
  return bonds;
}

function mol(spec: {
  id: string;
  name: string;
  formula: string;
  category: Exclude<MoleculeCategory, 'all'>;
  pointGroup: string;
  dipoleMomentD: number;
  homoLumoGapEv: number;
  hybridization: string;
  geometryName: string;
  idealAngleDeg: number | null;
  description: string;
  beginnerSummary: string;
  studentSummary: string;
  researcherSummary: string;
  atoms: AtomNode[];
  bonds: BondEdge[];
}): MoleculeData {
  return { ...spec, updatedAt: 0 };
}

// Exact mathematical truncated icosahedron generator for Buckminsterfullerene (C60)
function buildFullereneC60(): MoleculeData {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw: Array<[number, number, number]> = [];
  const pushPerms = (a: number, b: number, c: number) => {
    const base: Array<[number, number, number]> = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ];
    for (const [x, y, z] of base) {
      for (const sx of a === 0 && x === 0 ? [1] : [-1, 1]) {
        for (const sy of b === 0 && y === 0 ? [1] : [-1, 1]) {
          for (const sz of c === 0 && z === 0 ? [1] : [-1, 1]) {
            raw.push([
              x === 0 ? 0 : Math.abs(x) * sx,
              y === 0 ? 0 : Math.abs(y) * sy,
              z === 0 ? 0 : Math.abs(z) * sz,
            ]);
          }
        }
      }
    }
  };
  pushPerms(0, 1, 3 * phi);
  pushPerms(2, 1 + 2 * phi, phi);
  pushPerms(1, 2 + phi, 2 * phi);

  // Deduplicate exact vertices (should yield exactly 60 vertices)
  const uniq: Array<[number, number, number]> = [];
  for (const p of raw) {
    if (!uniq.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-3)) {
      uniq.push(p);
    }
  }
  // Scale so nearest-neighbor edge length = 1.42 Å (experimental C60 average bond ~1.42 Å)
  let minEdge = Infinity;
  for (let i = 0; i < uniq.length; i++) {
    for (let j = i + 1; j < uniq.length; j++) {
      const d = Math.hypot(uniq[i][0] - uniq[j][0], uniq[i][1] - uniq[j][1], uniq[i][2] - uniq[j][2]);
      if (d > 0.01 && d < minEdge) minEdge = d;
    }
  }
  const scale = 1.42 / minEdge;
  const atoms = uniq.map((p, i) => mkAtom(`C${i + 1}`, 'C', p[0] * scale, p[1] * scale, p[2] * scale));
  const bonds = autoBondByDistance(atoms, 1.25, 1.58, 1);

  return mol({
    id: 'c60',
    name: 'Fullerene C₆₀',
    formula: 'C₆₀',
    category: 'nano',
    pointGroup: 'Iₕ',
    dipoleMomentD: 0,
    homoLumoGapEv: 1.9,
    hybridization: 'sp²⁺',
    geometryName: 'Truncated Icosahedron',
    idealAngleDeg: 108,
    description: 'Soccer-ball carbon allotrope composed of 12 pentagons and 20 hexagons.',
    beginnerSummary: 'Sixty carbon atoms locked into a hollow geometric soccer ball.',
    studentSummary: 'Iₕ symmetry yields 60 equivalent carbons with 6:6 bonds shorter (1.39 Å) than 6:5 bonds (1.45 Å).',
    researcherSummary: 'Buckminsterfullerene cages exhibit high electron affinity and iconic Raman Ag(2) pinch mode at 1469 cm⁻¹.',
    atoms,
    bonds,
  });
}

// Exact planar graphene nanoflake: Coronene (C24H12)
function buildCoronene(): MoleculeData {
  const a = 1.42;
  const dx = a * Math.sqrt(3);
  const centers: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    centers.push([Math.cos(ang) * dx, Math.sin(ang) * dx]);
  }
  const verts: Array<[number, number]> = [];
  for (const [cx, cy] of centers) {
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 + Math.PI / 6;
      const vx = cx + Math.cos(ang) * a;
      const vy = cy + Math.sin(ang) * a;
      if (!verts.some((q) => Math.hypot(q[0] - vx, q[1] - vy) < 0.08)) {
        verts.push([vx, vy]);
      }
    }
  }
  const atoms: AtomNode[] = verts.map((v, i) => mkAtom(`C${i + 1}`, 'C', v[0], v[1], 0));
  const bonds = autoBondByDistance(atoms, 1.25, 1.56, 1);

  // Add terminal hydrogens outward along radial angle on degree-2 perimeter carbons
  let hIdx = 1;
  for (let i = 0; i < verts.length; i++) {
    const cId = `C${i + 1}`;
    const deg = bonds.filter((b) => b.sourceId === cId || b.targetId === cId).length;
    if (deg === 2) {
      const [vx, vy] = verts[i];
      const len = Math.hypot(vx, vy) || 1;
      const hId = `H${hIdx++}`;
      atoms.push(mkAtom(hId, 'H', vx + (vx / len) * 1.09, vy + (vy / len) * 1.09, 0));
      bonds.push(mkBond(bonds.length + 1, cId, hId, 1));
    }
  }

  return mol({
    id: 'c24h12',
    name: 'Graphene Flake',
    formula: 'C₂₄H₁₂',
    category: 'nano',
    pointGroup: 'D₆ₕ',
    dipoleMomentD: 0,
    homoLumoGapEv: 3.1,
    hybridization: 'sp²',
    geometryName: 'Planar Honeycomb',
    idealAngleDeg: 120,
    description: 'Coronene polycyclic aromatic flake modeling a single nanoscale sheet of graphene.',
    beginnerSummary: 'Seven fused carbon hexagons forming a flat atomic sheet.',
    studentSummary: '24 conjugated p_z orbitals form a superaromatic D₆ₕ flake with hydrogen-passivated zigzag/armchair edges.',
    researcherSummary: 'Coronene serves as the minimal symmetric graphene quantum dot benchmark (r_CC ≈ 1.42 Å).',
    atoms,
    bonds,
  });
}

// Exact tetrahedral diamond cage: Adamantane (C10H16)
function buildAdamantane(): MoleculeData {
  const s = 1.54 / Math.sqrt(3); // exact r_CC = 1.540 Å
  const m = 2 * s;
  const methine: Array<[number, number, number]> = [
    [s, s, s],
    [s, -s, -s],
    [-s, s, -s],
    [-s, -s, s],
  ];
  const methylene: Array<[number, number, number]> = [
    [m, 0, 0],
    [-m, 0, 0],
    [0, m, 0],
    [0, -m, 0],
    [0, 0, m],
    [0, 0, -m],
  ];
  const atoms: AtomNode[] = [
    ...methine.map((p, i) => mkAtom(`C${i + 1}`, 'C', p[0], p[1], p[2])),
    ...methylene.map((p, i) => mkAtom(`C${i + 5}`, 'C', p[0], p[1], p[2])),
  ];
  const bonds = autoBondByDistance(atoms, 1.4, 1.68, 1);

  let hIdx = 1;
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = methine[i];
    const len = Math.hypot(x, y, z);
    const id = `H${hIdx++}`;
    atoms.push(mkAtom(id, 'H', x + (x / len) * 1.09, y + (y / len) * 1.09, z + (z / len) * 1.09));
    bonds.push(mkBond(bonds.length + 1, `C${i + 1}`, id, 1));
  }
  const cosHalf = Math.cos((109.4712 * Math.PI) / 360);
  const sinHalf = Math.sin((109.4712 * Math.PI) / 360);
  for (let i = 0; i < 6; i++) {
    const [x, y, z] = methylene[i];
    const cId = `C${i + 5}`;
    // Place the two H atoms tetrahedrally in the plane perpendicular to the two bonded methine neighbors
    const nbrs = bonds
      .filter((b) => b.sourceId === cId || b.targetId === cId)
      .map((b) => atoms.find((a) => a.id === (b.sourceId === cId ? b.targetId : b.sourceId))!)
      .filter(Boolean);
    const len = Math.hypot(x, y, z);
    const out = [x / len, y / len, z / len];
    let u = [0, 1, 0];
    if (nbrs.length === 2) {
      const dx = nbrs[0].x - nbrs[1].x;
      const dy = nbrs[0].y - nbrs[1].y;
      const dz = nbrs[0].z - nbrs[1].z;
      const dLen = Math.hypot(dx, dy, dz) || 1;
      const sep = [dx / dLen, dy / dLen, dz / dLen];
      // Cross outward bisector with neighbor separation to get exact perpendicular H-H axis
      u = [
        out[1] * sep[2] - out[2] * sep[1],
        out[2] * sep[0] - out[0] * sep[2],
        out[0] * sep[1] - out[1] * sep[0],
      ];
      const uLen = Math.hypot(u[0], u[1], u[2]) || 1;
      u = [u[0] / uLen, u[1] / uLen, u[2] / uLen];
    }
    for (const sign of [-1, 1]) {
      const id = `H${hIdx++}`;
      const hx = x + (out[0] * cosHalf + u[0] * sinHalf * sign) * 1.09;
      const hy = y + (out[1] * cosHalf + u[1] * sinHalf * sign) * 1.09;
      const hz = z + (out[2] * cosHalf + u[2] * sinHalf * sign) * 1.09;
      atoms.push(mkAtom(id, 'H', hx, hy, hz));
      bonds.push(mkBond(bonds.length + 1, cId, id, 1));
    }
  }

  return mol({
    id: 'c10h16',
    name: 'Diamond Cage',
    formula: 'C₁₀H₁₆',
    category: 'nano',
    pointGroup: 'T_d',
    dipoleMomentD: 0,
    homoLumoGapEv: 6.5,
    hybridization: 'sp³',
    geometryName: 'Diamondoid Cage',
    idealAngleDeg: 109.47,
    description: 'Adamantane — the smallest repeating tetrahedral unit of crystalline diamond.',
    beginnerSummary: 'Ten carbon atoms forming a rigid miniature diamond crystal.',
    studentSummary: 'All C–C–C angles sit near the ideal tetrahedral 109.47° across four fused chair cyclohexane rings.',
    researcherSummary: 'Adamantane exhibits zero ring strain and serves as the canonical sp³ diamondoid unit.',
    atoms,
    bonds,
  });
}

// Naphthalene (C10H8) fused bicyclic aromatic
function buildNaphthalene(): MoleculeData {
  const a = 1.4;
  const dx = a * Math.sqrt(3) * 0.5;
  const coords: Array<[number, number]> = [
    [-dx, 1.4], [0, 0.7], [0, -0.7], [-dx, -1.4], [-2 * dx, -0.7], [-2 * dx, 0.7],
    [dx, 1.4], [2 * dx, 0.7], [2 * dx, -0.7], [dx, -1.4],
  ];
  const atoms: AtomNode[] = coords.map((c, i) => mkAtom(`C${i + 1}`, 'C', c[0], c[1], 0));
  const bonds = autoBondByDistance(atoms, 1.25, 1.55, 1);
  // Alternate double bonds for visual clarity
  const ringDouble = new Set(['C1-C2', 'C3-C4', 'C5-C6', 'C7-C8', 'C9-C10']);
  for (const b of bonds) {
    const k1 = `${b.sourceId}-${b.targetId}`;
    const k2 = `${b.targetId}-${b.sourceId}`;
    if (ringDouble.has(k1) || ringDouble.has(k2)) b.order = 2;
  }
  const hIdxMap = [1, 4, 5, 6, 7, 8, 9, 10];
  hIdxMap.forEach((ci, k) => {
    const [x, y] = coords[ci - 1];
    const cx = ci <= 6 ? -dx : dx;
    const vx = x - cx;
    const vy = y;
    const l = Math.hypot(vx, vy) || 1;
    const hId = `H${k + 1}`;
    atoms.push(mkAtom(hId, 'H', x + (vx / l) * 1.08, y + (vy / l) * 1.08, 0));
    bonds.push(mkBond(bonds.length + 1, `C${ci}`, hId, 1));
  });
  return mol({
    id: 'c10h8',
    name: 'Naphthalene',
    formula: 'C₁₀H₈',
    category: 'hydrocarbons',
    pointGroup: 'D₂ₕ',
    dipoleMomentD: 0,
    homoLumoGapEv: 4.3,
    hybridization: 'sp²',
    geometryName: 'Fused Aromatic',
    idealAngleDeg: 120,
    description: 'Simplest polycyclic aromatic hydrocarbon with 10 delocalized π-electrons.',
    beginnerSummary: 'Two flat carbon hexagons sharing one side.',
    studentSummary: 'Obeys Hückel 4n+2 rule (n = 2, 10 π-electrons) with slight bond alternation across D₂ₕ symmetry.',
    researcherSummary: 'Fused bicyclic aromatic benchmark for π–π stacking and Hückel MO delocalization.',
    atoms,
    bonds,
  });
}

// Cyclohexane (C6H12) chair conformation
function buildCyclohexane(): MoleculeData {
  const r = 1.44;
  const dz = 0.25;
  const carbons: AtomNode[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const z = i % 2 === 0 ? dz : -dz;
    carbons.push(mkAtom(`C${i + 1}`, 'C', Math.cos(ang) * r, Math.sin(ang) * r, z));
  }
  const bonds = autoBondByDistance(carbons, 1.35, 1.65, 1);
  const atoms: AtomNode[] = [...carbons];
  let h = 1;
  for (let i = 0; i < 6; i++) {
    const c = carbons[i];
    const sign = i % 2 === 0 ? 1 : -1;
    const ang = (i * Math.PI) / 3;
    // Axial H
    const axId = `H${h++}`;
    atoms.push(mkAtom(axId, 'H', c.x, c.y, c.z + sign * 1.09));
    bonds.push(mkBond(bonds.length + 1, c.id, axId, 1));
    // Equatorial H
    const eqId = `H${h++}`;
    atoms.push(mkAtom(eqId, 'H', c.x + Math.cos(ang) * 1.03, c.y + Math.sin(ang) * 1.03, c.z - sign * 0.36));
    bonds.push(mkBond(bonds.length + 1, c.id, eqId, 1));
  }
  return mol({
    id: 'c6h12',
    name: 'Cyclohexane',
    formula: 'C₆H₁₂',
    category: 'hydrocarbons',
    pointGroup: 'D₃d',
    dipoleMomentD: 0,
    homoLumoGapEv: 8.4,
    hybridization: 'sp³',
    geometryName: 'Chair Conformer',
    idealAngleDeg: 109.47,
    description: 'Puckered six-carbon ring relieving angle and torsional strain.',
    beginnerSummary: 'A folded hexagon ring shaped like a lounge chair.',
    studentSummary: 'Separates 6 axial and 6 equatorial hydrogens to minimize steric eclipsing.',
    researcherSummary: 'Lowest-energy D₃d chair conformer (ring flip barrier ≈ 10.8 kcal/mol).',
    atoms,
    bonds,
  });
}

// Cubane (C8H8) exact strained cube
function buildCubane(): MoleculeData {
  const s = 0.785;
  const atoms: AtomNode[] = [];
  let c = 1;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        atoms.push(mkAtom(`C${c++}`, 'C', x * s, y * s, z * s));
      }
    }
  }
  const bonds = autoBondByDistance(atoms, 1.4, 1.7, 1);
  for (let i = 0; i < 8; i++) {
    const a = atoms[i];
    const len = Math.hypot(a.x, a.y, a.z);
    const hId = `H${i + 1}`;
    atoms.push(mkAtom(hId, 'H', a.x + (a.x / len) * 1.09, a.y + (a.y / len) * 1.09, a.z + (a.z / len) * 1.09));
    bonds.push(mkBond(bonds.length + 1, a.id, hId, 1));
  }
  return mol({
    id: 'c8h8',
    name: 'Cubane',
    formula: 'C₈H₈',
    category: 'nano',
    pointGroup: 'Oₕ',
    dipoleMomentD: 0,
    homoLumoGapEv: 6.2,
    hybridization: 'sp³',
    geometryName: 'Platonic Cube',
    idealAngleDeg: 90,
    description: 'Highly strained platonic hydrocarbon with carbons at the 8 corners of a cube.',
    beginnerSummary: 'Eight carbon atoms forming a perfect atomic cube.',
    studentSummary: 'Extreme 90° C–C–C ring strain (~166 kcal/mol) stabilized by cubic Oₕ symmetry.',
    researcherSummary: 'Classic high-energy-density cage hydrocarbon (r_CC = 1.57 Å).',
    atoms,
    bonds,
  });
}

export const EXTRA_MOLECULES: MoleculeData[] = [
  // Atoms & Diatomics
  mol({
    id: 'o2',
    name: 'Oxygen',
    formula: 'O₂',
    category: 'atoms',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 0,
    hybridization: 'sp²',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Paramagnetic triplet dioxygen essential for respiration and combustion.',
    beginnerSummary: 'Two oxygen atoms linked by a strong double bond.',
    studentSummary: 'MO theory reveals two unpaired electrons in degenerate π*2p antibonding orbitals.',
    researcherSummary: '³Σ⁻_g ground state (r_OO = 1.2075 Å, bond order = 2).',
    atoms: [mkAtom('O1', 'O', -0.604, 0, 0), mkAtom('O2', 'O', 0.604, 0, 0)],
    bonds: [mkBond(1, 'O1', 'O2', 2)],
  }),
  mol({
    id: 'n2',
    name: 'Nitrogen',
    formula: 'N₂',
    category: 'atoms',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 10.8,
    hybridization: 'sp',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Triple-bonded dinitrogen making up 78% of Earth’s atmosphere.',
    beginnerSummary: 'Two nitrogen atoms joined by an ultra-strong triple bond.',
    studentSummary: 'Bond dissociation energy 945 kJ/mol makes N₂ exceptionally inert.',
    researcherSummary: '¹Σ⁺_g ground state (r_NN = 1.0977 Å, ν = 2330 cm⁻¹).',
    atoms: [mkAtom('N1', 'N', -0.549, 0, 0), mkAtom('N2', 'N', 0.549, 0, 0)],
    bonds: [mkBond(1, 'N1', 'N2', 3)],
  }),
  mol({
    id: 'co',
    name: 'Carbon Monoxide',
    formula: 'CO',
    category: 'atoms',
    pointGroup: 'C∞v',
    dipoleMomentD: 0.112,
    homoLumoGapEv: 8.5,
    hybridization: 'sp',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Isoelectronic with N₂, carrying a triple bond and small counter-intuitive dipole.',
    beginnerSummary: 'One carbon and one oxygen locked in a triple bond.',
    studentSummary: 'HOMO is concentrated on carbon, making CO a strong σ-donor / π-acceptor ligand.',
    researcherSummary: 'Experimental r_CO = 1.128 Å, weak dipole pointing C(−)→O(+).',
    atoms: [mkAtom('C1', 'C', -0.564, 0, 0), mkAtom('O1', 'O', 0.564, 0, 0)],
    bonds: [mkBond(1, 'C1', 'O1', 3)],
  }),
  mol({
    id: 'no',
    name: 'Nitric Oxide',
    formula: 'NO',
    category: 'atoms',
    pointGroup: 'C∞v',
    dipoleMomentD: 0.159,
    homoLumoGapEv: 0,
    hybridization: 'sp',
    geometryName: 'Linear Radical',
    idealAngleDeg: 180,
    description: 'Biological signaling free radical with bond order 2.5.',
    beginnerSummary: 'A reactive nitrogen-oxygen pair that carries signals in cells.',
    studentSummary: '11 valence electrons leave one unpaired electron in a π* orbital.',
    researcherSummary: '²Π ground state (r_NO = 1.151 Å).',
    atoms: [mkAtom('N1', 'N', -0.575, 0, 0), mkAtom('O1', 'O', 0.575, 0, 0)],
    bonds: [mkBond(1, 'N1', 'O1', 2)],
  }),
  mol({
    id: 'hf',
    name: 'Hydrogen Fluoride',
    formula: 'HF',
    category: 'atoms',
    pointGroup: 'C∞v',
    dipoleMomentD: 1.826,
    homoLumoGapEv: 11.2,
    hybridization: 'sp³',
    geometryName: 'Linear Polar',
    idealAngleDeg: 180,
    description: 'Strongly polar hydrogen halide exhibiting intense hydrogen bonding.',
    beginnerSummary: 'Fluorine pulls electrons strongly from hydrogen.',
    studentSummary: 'Electronegativity difference Δχ = 1.78 produces a very strong dipole moment.',
    researcherSummary: 'r_HF = 0.9168 Å, μ = 1.826 D.',
    atoms: [mkAtom('H1', 'H', -0.458, 0, 0), mkAtom('F1', 'F', 0.458, 0, 0)],
    bonds: [mkBond(1, 'H1', 'F1', 1)],
  }),
  mol({
    id: 'hcl',
    name: 'Hydrogen Chloride',
    formula: 'HCl',
    category: 'atoms',
    pointGroup: 'C∞v',
    dipoleMomentD: 1.08,
    homoLumoGapEv: 8.6,
    hybridization: 'sp³',
    geometryName: 'Linear Polar',
    idealAngleDeg: 180,
    description: 'Classic polar covalent diatomic and textbook IR rovibrational rotor.',
    beginnerSummary: 'A chlorine atom paired with one hydrogen atom.',
    studentSummary: 'Strong gas-phase acid with r_HCl = 1.275 Å and Δχ = 0.96.',
    researcherSummary: 'Fundamental stretch ν₀ ≈ 2886 cm⁻¹.',
    atoms: [mkAtom('H1', 'H', -0.637, 0, 0), mkAtom('Cl1', 'Cl', 0.637, 0, 0)],
    bonds: [mkBond(1, 'H1', 'Cl1', 1)],
  }),
  mol({
    id: 'cl2',
    name: 'Chlorine',
    formula: 'Cl₂',
    category: 'atoms',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 3.7,
    hybridization: 'p',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Greenish-yellow halogen diatomic with a single covalent bond.',
    beginnerSummary: 'Two chlorine atoms sharing one pair of electrons.',
    studentSummary: 'Weak Cl–Cl σ-bond (243 kJ/mol) allows easy homolytic photolysis.',
    researcherSummary: 'r_ClCl = 1.988 Å.',
    atoms: [mkAtom('Cl1', 'Cl', -0.994, 0, 0), mkAtom('Cl2', 'Cl', 0.994, 0, 0)],
    bonds: [mkBond(1, 'Cl1', 'Cl2', 1)],
  }),
  mol({
    id: 'br2',
    name: 'Bromine',
    formula: 'Br₂',
    category: 'atoms',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 2.8,
    hybridization: 'p',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Deep amber-orange liquid halogen diatomic at room temperature.',
    beginnerSummary: 'Two heavy bromine atoms linked side by side.',
    studentSummary: 'High London dispersion forces make Br₂ liquid at 25 °C.',
    researcherSummary: 'r_BrBr = 2.281 Å.',
    atoms: [mkAtom('Br1', 'Br', -1.14, 0, 0), mkAtom('Br2', 'Br', 1.14, 0, 0)],
    bonds: [mkBond(1, 'Br1', 'Br2', 1)],
  }),
  mol({
    id: 'i2',
    name: 'Iodine',
    formula: 'I₂',
    category: 'atoms',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 2.3,
    hybridization: 'p',
    geometryName: 'Linear Diatomic',
    idealAngleDeg: 180,
    description: 'Violet crystalline halogen diatomic with high polarizability.',
    beginnerSummary: 'Two large iodine atoms bonded together.',
    studentSummary: 'Small HOMO–LUMO gap gives its characteristic violet vapor color.',
    researcherSummary: 'r_II = 2.666 Å.',
    atoms: [mkAtom('I1', 'I', -1.333, 0, 0), mkAtom('I2', 'I', 1.333, 0, 0)],
    bonds: [mkBond(1, 'I1', 'I2', 1)],
  }),
  mol({
    id: 'nacl',
    name: 'Sodium Chloride',
    formula: 'NaCl',
    category: 'atoms',
    pointGroup: 'C∞v',
    dipoleMomentD: 9.0,
    homoLumoGapEv: 5.1,
    hybridization: 'Ionic',
    geometryName: 'Ionic Pair',
    idealAngleDeg: 180,
    description: 'Prototypical ionic pair (Na⁺Cl⁻) illustrating electrostatic bonding.',
    beginnerSummary: 'Table salt as a single positive sodium and negative chlorine pair.',
    studentSummary: 'Gas-phase ionic dipole moment reaches 9.0 D at r = 2.36 Å.',
    researcherSummary: 'Ionic dissociation curve crosses covalent curve via avoided crossing.',
    atoms: [
      { id: 'Na1', element: 'Na', x: -1.18, y: 0, z: 0, charge: 1 },
      { id: 'Cl1', element: 'Cl', x: 1.18, y: 0, z: 0, charge: -1 },
    ],
    bonds: [mkBond(1, 'Na1', 'Cl1', 1)],
  }),

  // VSEPR & Inorganic
  mol({
    id: 'becl2',
    name: 'Beryllium Chloride',
    formula: 'BeCl₂',
    category: 'inorganic',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 7.4,
    hybridization: 'sp',
    geometryName: 'Linear',
    idealAngleDeg: 180,
    description: 'Textbook AX₂ linear electron-deficient molecule.',
    beginnerSummary: 'A straight line of two chlorines flanking beryllium.',
    studentSummary: 'Two bonding domains and zero lone pairs yield exact 180° D∞h geometry.',
    researcherSummary: 'Monomeric gas-phase r_BeCl = 1.77 Å.',
    atoms: [mkAtom('Be1', 'Be', 0, 0, 0), mkAtom('Cl1', 'Cl', -1.77, 0, 0), mkAtom('Cl2', 'Cl', 1.77, 0, 0)],
    bonds: [mkBond(1, 'Be1', 'Cl1', 1), mkBond(2, 'Be1', 'Cl2', 1)],
  }),
  mol({
    id: 'bf3',
    name: 'Boron Trifluoride',
    formula: 'BF₃',
    category: 'inorganic',
    pointGroup: 'D₃h',
    dipoleMomentD: 0,
    homoLumoGapEv: 10.6,
    hybridization: 'sp²',
    geometryName: 'Trigonal Planar',
    idealAngleDeg: 120,
    description: 'Flat symmetric Lewis acid with an empty boron p_z orbital.',
    beginnerSummary: 'Three fluorines fanned evenly into a flat triangle.',
    studentSummary: 'Individual B–F bond dipoles cancel exactly across 120° D₃h symmetry.',
    researcherSummary: 'r_BF = 1.313 Å; partial π back-donation from F lone pairs.',
    atoms: [
      mkAtom('B1', 'B', 0, 0, 0),
      mkAtom('F1', 'F', 1.313, 0, 0),
      mkAtom('F2', 'F', -0.6565, 1.1371, 0),
      mkAtom('F3', 'F', -0.6565, -1.1371, 0),
    ],
    bonds: [mkBond(1, 'B1', 'F1', 1), mkBond(2, 'B1', 'F2', 1), mkBond(3, 'B1', 'F3', 1)],
  }),
  mol({
    id: 'so2',
    name: 'Sulfur Dioxide',
    formula: 'SO₂',
    category: 'inorganic',
    pointGroup: 'C₂v',
    dipoleMomentD: 1.63,
    homoLumoGapEv: 4.5,
    hybridization: 'sp²',
    geometryName: 'Bent',
    idealAngleDeg: 119,
    description: 'Resonance-stabilized bent triatomic oxide.',
    beginnerSummary: 'A sulfur atom in the center bent between two oxygens.',
    studentSummary: 'One lone pair on sulfur gives AX₂E bent geometry at 119°.',
    researcherSummary: 'C₂v equilibrium r_SO = 1.432 Å, θ_OSO = 119.3°.',
    atoms: [
      mkAtom('S1', 'S', 0, 0.35, 0),
      mkAtom('O1', 'O', 1.234, -0.37, 0),
      mkAtom('O2', 'O', -1.234, -0.37, 0),
    ],
    bonds: [mkBond(1, 'S1', 'O1', 2), mkBond(2, 'S1', 'O2', 2)],
  }),
  mol({
    id: 'o3',
    name: 'Ozone',
    formula: 'O₃',
    category: 'inorganic',
    pointGroup: 'C₂v',
    dipoleMomentD: 0.53,
    homoLumoGapEv: 2.1,
    hybridization: 'sp²',
    geometryName: 'Bent',
    idealAngleDeg: 116.8,
    description: 'UV-absorbing triatomic oxygen allotrope protecting Earth’s stratosphere.',
    beginnerSummary: 'Three oxygen atoms linked in a gentle boomerang shape.',
    studentSummary: 'Two resonance structures share bond order 1.5 across θ = 116.8°.',
    researcherSummary: 'Multireference character with r_OO = 1.278 Å.',
    atoms: [
      mkAtom('O1', 'O', 0, 0.35, 0),
      mkAtom('O2', 'O', 1.088, -0.32, 0),
      mkAtom('O3', 'O', -1.088, -0.32, 0),
    ],
    bonds: [mkBond(1, 'O1', 'O2', 2), mkBond(2, 'O1', 'O3', 1)],
  }),
  mol({
    id: 'h2s',
    name: 'Hydrogen Sulfide',
    formula: 'H₂S',
    category: 'inorganic',
    pointGroup: 'C₂v',
    dipoleMomentD: 0.97,
    homoLumoGapEv: 6.4,
    hybridization: 'p (minimal)',
    geometryName: 'Bent',
    idealAngleDeg: 92.1,
    description: 'Heavier analog of water with nearly orthogonal bond angle.',
    beginnerSummary: 'Like water, but wider bonds around a bigger sulfur atom.',
    studentSummary: 'Minimal s–p hybridization yields θ_HSH = 92.1°, much narrower than H₂O.',
    researcherSummary: 'r_SH = 1.336 Å, weak intermolecular hydrogen bonding.',
    atoms: [
      mkAtom('S1', 'S', 0, 0.16, 0),
      mkAtom('H1', 'H', 0.96, -0.77, 0),
      mkAtom('H2', 'H', -0.96, -0.77, 0),
    ],
    bonds: [mkBond(1, 'S1', 'H1', 1), mkBond(2, 'S1', 'H2', 1)],
  }),
  mol({
    id: 'h2o2',
    name: 'Hydrogen Peroxide',
    formula: 'H₂O₂',
    category: 'inorganic',
    pointGroup: 'C₂',
    dipoleMomentD: 1.57,
    homoLumoGapEv: 7.2,
    hybridization: 'sp³',
    geometryName: 'Skew Non-Planar',
    idealAngleDeg: 94.8,
    description: 'Twisted peroxide bridge minimizing lone-pair repulsion.',
    beginnerSummary: 'Two oxygens linked in the middle with twisted hydrogen tips.',
    studentSummary: 'Gas-phase dihedral angle ≈ 111.5° relieves O–O lone-pair repulsion.',
    researcherSummary: 'r_OO = 1.475 Å, r_OH = 0.950 Å, chiral C₂ conformation.',
    atoms: [
      mkAtom('O1', 'O', -0.737, 0, 0),
      mkAtom('O2', 'O', 0.737, 0, 0),
      mkAtom('H1', 'H', -0.82, 0.94, 0),
      mkAtom('H2', 'H', 0.82, -0.34, 0.88),
    ],
    bonds: [mkBond(1, 'O1', 'O2', 1), mkBond(2, 'O1', 'H1', 1), mkBond(3, 'O2', 'H2', 1)],
  }),
  mol({
    id: 'hcn',
    name: 'Hydrogen Cyanide',
    formula: 'HCN',
    category: 'inorganic',
    pointGroup: 'C∞v',
    dipoleMomentD: 2.98,
    homoLumoGapEv: 8.9,
    hybridization: 'sp',
    geometryName: 'Linear',
    idealAngleDeg: 180,
    description: 'Linear triatomic nitrile with a very large permanent dipole moment.',
    beginnerSummary: 'Hydrogen, carbon, and nitrogen lined up straight.',
    studentSummary: 'C≡N triple bond yields high polarity (μ = 2.98 D).',
    researcherSummary: 'r_CH = 1.064 Å, r_CN = 1.156 Å.',
    atoms: [
      mkAtom('H1', 'H', -1.56, 0, 0),
      mkAtom('C1', 'C', -0.5, 0, 0),
      mkAtom('N1', 'N', 0.656, 0, 0),
    ],
    bonds: [mkBond(1, 'H1', 'C1', 1), mkBond(2, 'C1', 'N1', 3)],
  }),
  mol({
    id: 'sih4',
    name: 'Silane',
    formula: 'SiH₄',
    category: 'inorganic',
    pointGroup: 'T_d',
    dipoleMomentD: 0,
    homoLumoGapEv: 8.9,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral',
    idealAngleDeg: 109.47,
    description: 'Silicon analog of methane used in semiconductor deposition.',
    beginnerSummary: 'A silicon atom surrounded by four hydrogens in a pyramid.',
    studentSummary: 'Nonpolar T_d symmetry with longer Si–H bonds (1.48 Å).',
    researcherSummary: 'Electronic precursor for amorphous/crystalline Si CVD.',
    atoms: [
      mkAtom('Si1', 'Si', 0, 0, 0),
      mkAtom('H1', 'H', 0.854, 0.854, 0.854),
      mkAtom('H2', 'H', -0.854, -0.854, 0.854),
      mkAtom('H3', 'H', -0.854, 0.854, -0.854),
      mkAtom('H4', 'H', 0.854, -0.854, -0.854),
    ],
    bonds: [mkBond(1, 'Si1', 'H1'), mkBond(2, 'Si1', 'H2'), mkBond(3, 'Si1', 'H3'), mkBond(4, 'Si1', 'H4')],
  }),
  mol({
    id: 'ccl4',
    name: 'Carbon Tetrachloride',
    formula: 'CCl₄',
    category: 'inorganic',
    pointGroup: 'T_d',
    dipoleMomentD: 0,
    homoLumoGapEv: 6.8,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral',
    idealAngleDeg: 109.47,
    description: 'Symmetric nonpolar tetrahedral chloromethane.',
    beginnerSummary: 'Four green chlorine atoms balanced evenly around carbon.',
    studentSummary: 'Polar C–Cl bonds cancel completely under T_d symmetry.',
    researcherSummary: 'r_CCl = 1.767 Å.',
    atoms: [
      mkAtom('C1', 'C', 0, 0, 0),
      mkAtom('Cl1', 'Cl', 1.02, 1.02, 1.02),
      mkAtom('Cl2', 'Cl', -1.02, -1.02, 1.02),
      mkAtom('Cl3', 'Cl', -1.02, 1.02, -1.02),
      mkAtom('Cl4', 'Cl', 1.02, -1.02, -1.02),
    ],
    bonds: [mkBond(1, 'C1', 'Cl1'), mkBond(2, 'C1', 'Cl2'), mkBond(3, 'C1', 'Cl3'), mkBond(4, 'C1', 'Cl4')],
  }),
  mol({
    id: 'pcl5',
    name: 'Phosphorus Pentachloride',
    formula: 'PCl₅',
    category: 'inorganic',
    pointGroup: 'D₃h',
    dipoleMomentD: 0,
    homoLumoGapEv: 4.9,
    hybridization: 'sp³d',
    geometryName: 'Trigonal Bipyramidal',
    idealAngleDeg: 90,
    description: 'Hypervalent AX₅ structure with axial and equatorial chlorine sets.',
    beginnerSummary: 'A triangle ring around the middle plus two caps top and bottom.',
    studentSummary: 'Axial bonds (2.14 Å) are slightly longer than equatorial bonds (2.02 Å).',
    researcherSummary: 'Undergoes rapid Berry pseudorotation in fluid phase.',
    atoms: [
      mkAtom('P1', 'P', 0, 0, 0),
      mkAtom('Cl1', 'Cl', 0, 2.14, 0),
      mkAtom('Cl2', 'Cl', 0, -2.14, 0),
      mkAtom('Cl3', 'Cl', 2.02, 0, 0),
      mkAtom('Cl4', 'Cl', -1.01, 0, 1.75),
      mkAtom('Cl5', 'Cl', -1.01, 0, -1.75),
    ],
    bonds: [
      mkBond(1, 'P1', 'Cl1'), mkBond(2, 'P1', 'Cl2'), mkBond(3, 'P1', 'Cl3'),
      mkBond(4, 'P1', 'Cl4'), mkBond(5, 'P1', 'Cl5'),
    ],
  }),
  mol({
    id: 'sf6',
    name: 'Sulfur Hexafluoride',
    formula: 'SF₆',
    category: 'inorganic',
    pointGroup: 'Oₕ',
    dipoleMomentD: 0,
    homoLumoGapEv: 11.4,
    hybridization: 'sp³d²',
    geometryName: 'Octahedral',
    idealAngleDeg: 90,
    description: 'Iconic symmetric AX₆ octahedral dielectric gas.',
    beginnerSummary: 'Six fluorines pointing symmetrically along all 3D axes.',
    studentSummary: 'Exact 90° bond angles yield zero net dipole moment (Oₕ).',
    researcherSummary: 'r_SF = 1.564 Å; potent infrared greenhouse absorber (ν₃ = 948 cm⁻¹).',
    atoms: [
      mkAtom('S1', 'S', 0, 0, 0),
      mkAtom('F1', 'F', 1.564, 0, 0),
      mkAtom('F2', 'F', -1.564, 0, 0),
      mkAtom('F3', 'F', 0, 1.564, 0),
      mkAtom('F4', 'F', 0, -1.564, 0),
      mkAtom('F5', 'F', 0, 0, 1.564),
      mkAtom('F6', 'F', 0, 0, -1.564),
    ],
    bonds: [
      mkBond(1, 'S1', 'F1'), mkBond(2, 'S1', 'F2'), mkBond(3, 'S1', 'F3'),
      mkBond(4, 'S1', 'F4'), mkBond(5, 'S1', 'F5'), mkBond(6, 'S1', 'F6'),
    ],
  }),
  mol({
    id: 'xef4',
    name: 'Xenon Tetrafluoride',
    formula: 'XeF₄',
    category: 'inorganic',
    pointGroup: 'D₄h',
    dipoleMomentD: 0,
    homoLumoGapEv: 5.5,
    hybridization: 'sp³d²',
    geometryName: 'Square Planar',
    idealAngleDeg: 90,
    description: 'Noble-gas compound with two axial lone pairs flattening four fluorines.',
    beginnerSummary: 'A noble gas holding four fluorines in a flat square.',
    studentSummary: 'AX₄E₂ VSEPR places lone pairs trans to yield exact D₄h square planar symmetry.',
    researcherSummary: 'r_XeF = 1.95 Å; classic 3c–4e hypervalent bonding example.',
    atoms: [
      mkAtom('Xe1', 'Xe', 0, 0, 0),
      mkAtom('F1', 'F', 1.95, 0, 0),
      mkAtom('F2', 'F', -1.95, 0, 0),
      mkAtom('F3', 'F', 0, 0, 1.95),
      mkAtom('F4', 'F', 0, 0, -1.95),
    ],
    bonds: [mkBond(1, 'Xe1', 'F1'), mkBond(2, 'Xe1', 'F2'), mkBond(3, 'Xe1', 'F3'), mkBond(4, 'Xe1', 'F4')],
  }),
  mol({
    id: 'h2so4',
    name: 'Sulfuric Acid',
    formula: 'H₂SO₄',
    category: 'inorganic',
    pointGroup: 'C₂',
    dipoleMomentD: 2.72,
    homoLumoGapEv: 6.9,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral Center',
    idealAngleDeg: 109.47,
    description: 'Major industrial strong diprotic mineral acid.',
    beginnerSummary: 'A sulfur center attached to four oxygens and two hydrogens.',
    studentSummary: 'Two short S=O double bonds and two hydroxyl S–OH groups.',
    researcherSummary: 'Gas-phase C₂ geometry (r_S=O = 1.42 Å, r_S-O = 1.57 Å).',
    atoms: [
      mkAtom('S1', 'S', 0, 0, 0),
      mkAtom('O1', 'O', 0, 1.24, 0.72),
      mkAtom('O2', 'O', 0, -1.24, 0.72),
      mkAtom('O3', 'O', 1.28, 0, -0.92),
      mkAtom('O4', 'O', -1.28, 0, -0.92),
      mkAtom('H1', 'H', 1.95, 0.65, -0.65),
      mkAtom('H2', 'H', -1.95, -0.65, -0.65),
    ],
    bonds: [
      mkBond(1, 'S1', 'O1', 2), mkBond(2, 'S1', 'O2', 2),
      mkBond(3, 'S1', 'O3', 1), mkBond(4, 'S1', 'O4', 1),
      mkBond(5, 'O3', 'H1', 1), mkBond(6, 'O4', 'H2', 1),
    ],
  }),

  // Hydrocarbons
  mol({
    id: 'c2h6',
    name: 'Ethane',
    formula: 'C₂H₆',
    category: 'hydrocarbons',
    pointGroup: 'D₃d',
    dipoleMomentD: 0,
    homoLumoGapEv: 9.8,
    hybridization: 'sp³',
    geometryName: 'Staggered Tetrahedral',
    idealAngleDeg: 109.47,
    description: 'Saturated two-carbon alkane in its staggered lowest-energy conformer.',
    beginnerSummary: 'Two carbon pyramids twisted slightly apart.',
    studentSummary: 'Staggered conformation sits ~2.9 kcal/mol below eclipsed.',
    researcherSummary: 'r_CC = 1.535 Å, r_CH = 1.094 Å.',
    atoms: [
      mkAtom('C1', 'C', -0.768, 0, 0),
      mkAtom('C2', 'C', 0.768, 0, 0),
      mkAtom('H1', 'H', -1.16, 1.02, 0),
      mkAtom('H2', 'H', -1.16, -0.51, 0.883),
      mkAtom('H3', 'H', -1.16, -0.51, -0.883),
      mkAtom('H4', 'H', 1.16, -1.02, 0),
      mkAtom('H5', 'H', 1.16, 0.51, 0.883),
      mkAtom('H6', 'H', 1.16, 0.51, -0.883),
    ],
    bonds: [
      mkBond(1, 'C1', 'C2'),
      mkBond(2, 'C1', 'H1'), mkBond(3, 'C1', 'H2'), mkBond(4, 'C1', 'H3'),
      mkBond(5, 'C2', 'H4'), mkBond(6, 'C2', 'H5'), mkBond(7, 'C2', 'H6'),
    ],
  }),
  mol({
    id: 'c2h2',
    name: 'Acetylene',
    formula: 'C₂H₂',
    category: 'hydrocarbons',
    pointGroup: 'D∞h',
    dipoleMomentD: 0,
    homoLumoGapEv: 7.9,
    hybridization: 'sp',
    geometryName: 'Linear Triple Bond',
    idealAngleDeg: 180,
    description: 'Simplest alkyne with a rigid linear C≡C triple bond.',
    beginnerSummary: 'Four atoms in a perfectly straight line.',
    studentSummary: '50% s-character sp orbitals shorten C–H to 1.06 Å and C≡C to 1.203 Å.',
    researcherSummary: 'Linear D∞h equilibrium; high combustion flame temperature.',
    atoms: [
      mkAtom('H1', 'H', -1.662, 0, 0),
      mkAtom('C1', 'C', -0.6015, 0, 0),
      mkAtom('C2', 'C', 0.6015, 0, 0),
      mkAtom('H2', 'H', 1.662, 0, 0),
    ],
    bonds: [mkBond(1, 'H1', 'C1', 1), mkBond(2, 'C1', 'C2', 3), mkBond(3, 'C2', 'H2', 1)],
  }),
  mol({
    id: 'c3h8',
    name: 'Propane',
    formula: 'C₃H₈',
    category: 'hydrocarbons',
    pointGroup: 'C₂v',
    dipoleMomentD: 0.08,
    homoLumoGapEv: 9.5,
    hybridization: 'sp³',
    geometryName: 'Zig-Zag Alkane',
    idealAngleDeg: 112.4,
    description: 'Three-carbon alkane illustrating tetrahedral zig-zag chain geometry.',
    beginnerSummary: 'Three carbons linked in a bent V-chain.',
    studentSummary: 'C–C–C angle opens slightly to 112.4° to ease methyl repulsion.',
    researcherSummary: 'r_CC = 1.526 Å, C₂v equilibrium.',
    atoms: [
      mkAtom('C1', 'C', -1.27, -0.26, 0),
      mkAtom('C2', 'C', 0, 0.59, 0),
      mkAtom('C3', 'C', 1.27, -0.26, 0),
      mkAtom('H1', 'H', -2.14, 0.39, 0),
      mkAtom('H2', 'H', -1.32, -0.9, 0.88),
      mkAtom('H3', 'H', -1.32, -0.9, -0.88),
      mkAtom('H4', 'H', 0, 1.25, 0.87),
      mkAtom('H5', 'H', 0, 1.25, -0.87),
      mkAtom('H6', 'H', 2.14, 0.39, 0),
      mkAtom('H7', 'H', 1.32, -0.9, 0.88),
      mkAtom('H8', 'H', 1.32, -0.9, -0.88),
    ],
    bonds: [
      mkBond(1, 'C1', 'C2'), mkBond(2, 'C2', 'C3'),
      mkBond(3, 'C1', 'H1'), mkBond(4, 'C1', 'H2'), mkBond(5, 'C1', 'H3'),
      mkBond(6, 'C2', 'H4'), mkBond(7, 'C2', 'H5'),
      mkBond(8, 'C3', 'H6'), mkBond(9, 'C3', 'H7'), mkBond(10, 'C3', 'H8'),
    ],
  }),
  buildNaphthalene(),
  buildCyclohexane(),

  // Organic Functional Groups & Biomolecules
  mol({
    id: 'ch3oh',
    name: 'Methanol',
    formula: 'CH₃OH',
    category: 'organic',
    pointGroup: 'C_s',
    dipoleMomentD: 1.69,
    homoLumoGapEv: 7.9,
    hybridization: 'sp³',
    geometryName: 'Tetrahedral Alcohol',
    idealAngleDeg: 108.5,
    description: 'Simplest alcohol featuring a polar hydroxyl group.',
    beginnerSummary: 'Methane with one hydrogen replaced by an oxygen-hydrogen pair.',
    studentSummary: 'Hydrogen-bonding hydroxyl elevates boiling point to 64.7 °C.',
    researcherSummary: 'r_CO = 1.425 Å, r_OH = 0.963 Å.',
    atoms: [
      mkAtom('C1', 'C', -0.66, -0.02, 0),
      mkAtom('O1', 'O', 0.76, 0.08, 0),
      mkAtom('H1', 'H', 1.12, -0.81, 0),
      mkAtom('H2', 'H', -1.04, 1.0, 0),
      mkAtom('H3', 'H', -1.04, -0.54, 0.88),
      mkAtom('H4', 'H', -1.04, -0.54, -0.88),
    ],
    bonds: [
      mkBond(1, 'C1', 'O1'), mkBond(2, 'O1', 'H1'),
      mkBond(3, 'C1', 'H2'), mkBond(4, 'C1', 'H3'), mkBond(5, 'C1', 'H4'),
    ],
  }),
  mol({
    id: 'ch2o',
    name: 'Formaldehyde',
    formula: 'CH₂O',
    category: 'organic',
    pointGroup: 'C₂v',
    dipoleMomentD: 2.33,
    homoLumoGapEv: 4.1,
    hybridization: 'sp²',
    geometryName: 'Trigonal Planar',
    idealAngleDeg: 120,
    description: 'Simplest aldehyde showcasing the polar C=O carbonyl chromophore.',
    beginnerSummary: 'A flat Y-shaped carbon double-bonded to oxygen.',
    studentSummary: 'Textbook n→π* transition appears near 295 nm.',
    researcherSummary: 'r_CO = 1.208 Å, r_CH = 1.116 Å, θ_HCH = 116.5°.',
    atoms: [
      mkAtom('C1', 'C', -0.22, 0, 0),
      mkAtom('O1', 'O', 0.99, 0, 0),
      mkAtom('H1', 'H', -0.81, 0.95, 0),
      mkAtom('H2', 'H', -0.81, -0.95, 0),
    ],
    bonds: [mkBond(1, 'C1', 'O1', 2), mkBond(2, 'C1', 'H1'), mkBond(3, 'C1', 'H2')],
  }),
  mol({
    id: 'c3h6o',
    name: 'Acetone',
    formula: 'C₃H₆O',
    category: 'organic',
    pointGroup: 'C₂v',
    dipoleMomentD: 2.88,
    homoLumoGapEv: 4.4,
    hybridization: 'sp² / sp³',
    geometryName: 'Planar Ketone Core',
    idealAngleDeg: 120,
    description: 'Simplest ketone solvent with a polar carbonyl flanked by two methyls.',
    beginnerSummary: 'An oxygen double-bonded above a V-shaped carbon backbone.',
    studentSummary: 'Strong dipole moment (2.88 D) makes acetone miscible with both water and organics.',
    researcherSummary: 'Keystone IR C=O stretch near 1715 cm⁻¹.',
    atoms: [
      mkAtom('C1', 'C', 0, 0.12, 0),
      mkAtom('O1', 'O', 0, 1.34, 0),
      mkAtom('C2', 'C', -1.29, -0.66, 0),
      mkAtom('C3', 'C', 1.29, -0.66, 0),
      mkAtom('H1', 'H', -2.14, 0.02, 0),
      mkAtom('H2', 'H', -1.31, -1.31, 0.88),
      mkAtom('H3', 'H', -1.31, -1.31, -0.88),
      mkAtom('H4', 'H', 2.14, 0.02, 0),
      mkAtom('H5', 'H', 1.31, -1.31, 0.88),
      mkAtom('H6', 'H', 1.31, -1.31, -0.88),
    ],
    bonds: [
      mkBond(1, 'C1', 'O1', 2), mkBond(2, 'C1', 'C2'), mkBond(3, 'C1', 'C3'),
      mkBond(4, 'C2', 'H1'), mkBond(5, 'C2', 'H2'), mkBond(6, 'C2', 'H3'),
      mkBond(7, 'C3', 'H4'), mkBond(8, 'C3', 'H5'), mkBond(9, 'C3', 'H6'),
    ],
  }),
  mol({
    id: 'ch3cooh',
    name: 'Acetic Acid',
    formula: 'CH₃COOH',
    category: 'organic',
    pointGroup: 'C_s',
    dipoleMomentD: 1.74,
    homoLumoGapEv: 5.7,
    hybridization: 'sp² / sp³',
    geometryName: 'Carboxylic Acid',
    idealAngleDeg: 120,
    description: 'Weak organic acid found in vinegar featuring a conjugated –COOH group.',
    beginnerSummary: 'Two carbons ending with one double-bonded and one OH oxygen.',
    studentSummary: 'Resonance stabilization of acetate ion drives pK_a = 4.76.',
    researcherSummary: 'Forms strong cyclic hydrogen-bonded dimers in vapor/nonpolar phases.',
    atoms: [
      mkAtom('C1', 'C', -1.16, -0.1, 0),
      mkAtom('C2', 'C', 0.24, 0.34, 0),
      mkAtom('O1', 'O', 0.61, 1.5, 0),
      mkAtom('O2', 'O', 1.15, -0.68, 0),
      mkAtom('H1', 'H', 2.02, -0.25, 0),
      mkAtom('H2', 'H', -1.86, 0.73, 0),
      mkAtom('H3', 'H', -1.33, -0.71, 0.88),
      mkAtom('H4', 'H', -1.33, -0.71, -0.88),
    ],
    bonds: [
      mkBond(1, 'C1', 'C2'), mkBond(2, 'C2', 'O1', 2), mkBond(3, 'C2', 'O2', 1),
      mkBond(4, 'O2', 'H1'), mkBond(5, 'C1', 'H2'), mkBond(6, 'C1', 'H3'), mkBond(7, 'C1', 'H4'),
    ],
  }),
  mol({
    id: 'urea',
    name: 'Urea',
    formula: 'CH₄N₂O',
    category: 'organic',
    pointGroup: 'C₂v',
    dipoleMomentD: 4.56,
    homoLumoGapEv: 6.1,
    hybridization: 'sp²',
    geometryName: 'Planar Diamide',
    idealAngleDeg: 120,
    description: 'Historic first organic compound synthesized from inorganic salts (Wöhler, 1828).',
    beginnerSummary: 'A carbon flanked by two nitrogens and capped with an oxygen.',
    studentSummary: 'Extensive amide resonance creates a huge 4.56 D dipole moment.',
    researcherSummary: 'C–N bond length ~1.35 Å (significant partial double-bond character).',
    atoms: [
      mkAtom('C1', 'C', 0, 0.15, 0),
      mkAtom('O1', 'O', 0, 1.39, 0),
      mkAtom('N1', 'N', -1.18, -0.52, 0),
      mkAtom('N2', 'N', 1.18, -0.52, 0),
      mkAtom('H1', 'H', -2.04, 0.01, 0),
      mkAtom('H2', 'H', -1.18, -1.53, 0),
      mkAtom('H3', 'H', 2.04, 0.01, 0),
      mkAtom('H4', 'H', 1.18, -1.53, 0),
    ],
    bonds: [
      mkBond(1, 'C1', 'O1', 2), mkBond(2, 'C1', 'N1'), mkBond(3, 'C1', 'N2'),
      mkBond(4, 'N1', 'H1'), mkBond(5, 'N1', 'H2'), mkBond(6, 'N2', 'H3'), mkBond(7, 'N2', 'H4'),
    ],
  }),
  mol({
    id: 'glycine',
    name: 'Glycine',
    formula: 'C₂H₅NO₂',
    category: 'organic',
    pointGroup: 'C_s',
    dipoleMomentD: 1.9,
    homoLumoGapEv: 5.5,
    hybridization: 'sp² / sp³',
    geometryName: 'Amino Acid',
    idealAngleDeg: 109.47,
    description: 'Simplest proteinogenic amino acid carrying both amine and carboxylic acid groups.',
    beginnerSummary: 'The smallest building block of proteins in all living cells.',
    studentSummary: 'Achiral α-carbon; exists predominantly as zwitterion in aqueous solution.',
    researcherSummary: 'Gas-phase neutral Ip/Ip conformer shown.',
    atoms: [
      mkAtom('N1', 'N', -1.86, 0.35, 0),
      mkAtom('C1', 'C', -0.62, -0.4, 0),
      mkAtom('C2', 'C', 0.62, 0.45, 0),
      mkAtom('O1', 'O', 0.56, 1.66, 0),
      mkAtom('O2', 'O', 1.78, -0.24, 0),
      mkAtom('H1', 'H', -2.66, -0.27, 0),
      mkAtom('H2', 'H', -1.9, 0.96, 0.81),
      mkAtom('H3', 'H', -0.6, -1.03, 0.89),
      mkAtom('H4', 'H', -0.6, -1.03, -0.89),
      mkAtom('H5', 'H', 2.52, 0.39, 0),
    ],
    bonds: [
      mkBond(1, 'N1', 'C1'), mkBond(2, 'C1', 'C2'), mkBond(3, 'C2', 'O1', 2), mkBond(4, 'C2', 'O2', 1),
      mkBond(5, 'N1', 'H1'), mkBond(6, 'N1', 'H2'), mkBond(7, 'C1', 'H3'), mkBond(8, 'C1', 'H4'),
      mkBond(9, 'O2', 'H5'),
    ],
  }),

  // Nanostructures & Cages
  buildFullereneC60(),
  buildCoronene(),
  buildAdamantane(),
  buildCubane(),
];
