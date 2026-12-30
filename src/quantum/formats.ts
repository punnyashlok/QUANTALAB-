import type { AtomNode, BondEdge, ElementSymbol, MoleculeData } from '../types';
import { ELEMENTS } from './elements';
import { computeFormula, createAtomId, createBondId, estimateDipoleMoment } from './molecules';

const VALID_ELEMENTS = new Set<string>(Object.keys(ELEMENTS));

// Export to standard Protein Data Bank (PDB) HETATM + CONECT format
export function moleculeToPDB(mol: MoleculeData): string {
  const lines: string[] = [
    `HEADER    ${mol.name.toUpperCase().slice(0, 40).padEnd(40, ' ')} QUANTUMVERSE`,
    `TITLE     ${mol.name} (${mol.formula})`,
  ];
  const idxMap = new Map<string, number>();
  mol.atoms.forEach((a, i) => {
    const serial = i + 1;
    idxMap.set(a.id, serial);
    const el = a.element.padStart(2, ' ');
    const name = a.id.slice(0, 4).padEnd(4, ' ');
    const x = a.x.toFixed(3).padStart(8, ' ');
    const y = a.y.toFixed(3).padStart(8, ' ');
    const z = a.z.toFixed(3).padStart(8, ' ');
    lines.push(
      `HETATM${String(serial).padStart(5, ' ')} ${name} MOL A   1    ${x}${y}${z}  1.00  0.00          ${el}`,
    );
  });
  for (const b of mol.bonds) {
    const i1 = idxMap.get(b.sourceId);
    const i2 = idxMap.get(b.targetId);
    if (!i1 || !i2) continue;
    lines.push(`CONECT${String(i1).padStart(5, ' ')}${String(i2).padStart(5, ' ')}`);
  }
  lines.push('END');
  return lines.join('\n');
}

// Export to MDL V2000 MOL format
export function moleculeToMOL(mol: MoleculeData): string {
  const lines: string[] = [
    mol.name.slice(0, 80),
    '  QUANTUMV  3D        Local Browser Export',
    `${mol.formula}`,
    `${String(mol.atoms.length).padStart(3, ' ')}${String(mol.bonds.length).padStart(3, ' ')}  0  0  0  0  0  0  0  0999 V2000`,
  ];
  const idxMap = new Map<string, number>();
  mol.atoms.forEach((a, i) => {
    idxMap.set(a.id, i + 1);
    const x = a.x.toFixed(4).padStart(10, ' ');
    const y = a.y.toFixed(4).padStart(10, ' ');
    const z = a.z.toFixed(4).padStart(10, ' ');
    const sym = a.element.padEnd(3, ' ');
    lines.push(`${x}${y}${z} ${sym} 0  0  0  0  0  0  0  0  0  0  0  0`);
  });
  for (const b of mol.bonds) {
    const i1 = idxMap.get(b.sourceId);
    const i2 = idxMap.get(b.targetId);
    if (!i1 || !i2) continue;
    lines.push(`${String(i1).padStart(3, ' ')}${String(i2).padStart(3, ' ')}${String(b.order).padStart(3, ' ')}  0  0  0  0`);
  }
  lines.push('M  END');
  return lines.join('\n');
}

// Parse XYZ, PDB, MOL/SDF, or JSON cleanly into MoleculeData
export function parseMolecularFile(filename: string, rawText: string): MoleculeData | null {
  const lower = filename.toLowerCase();
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(trimmed) as MoleculeData;
    if (!Array.isArray(parsed.atoms) || parsed.atoms.length === 0) return null;
    const atoms: AtomNode[] = parsed.atoms
      .filter((a) => VALID_ELEMENTS.has(a.element))
      .map((a) => ({
        id: String(a.id),
        element: a.element as ElementSymbol,
        x: Number(a.x) || 0,
        y: Number(a.y) || 0,
        z: Number(a.z) || 0,
        charge: Number(a.charge) || 0,
      }));
    const validIds = new Set(atoms.map((a) => a.id));
    const bonds: BondEdge[] = Array.isArray(parsed.bonds)
      ? parsed.bonds.filter((b) => validIds.has(b.sourceId) && validIds.has(b.targetId))
      : [];
    return {
      ...parsed,
      id: `imp-${Date.now()}`,
      formula: computeFormula(atoms),
      dipoleMomentD: estimateDipoleMoment(atoms),
      atoms,
      bonds,
      isCustom: true,
      updatedAt: Date.now(),
    };
  }

  if (lower.endsWith('.pdb')) {
    const atoms: AtomNode[] = [];
    const bonds: BondEdge[] = [];
    const serialToId = new Map<number, string>();
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith('ATOM  ') || line.startsWith('HETATM')) {
        const serial = parseInt(line.slice(6, 11).trim(), 10);
        const x = parseFloat(line.slice(30, 38).trim());
        const y = parseFloat(line.slice(38, 46).trim());
        const z = parseFloat(line.slice(46, 54).trim());
        const rawEl = (line.slice(76, 78).trim() || line.slice(12, 16).trim().replace(/[0-9]/g, '')).slice(0, 2);
        const normalized = rawEl.charAt(0).toUpperCase() + rawEl.slice(1).toLowerCase();
        const element = (VALID_ELEMENTS.has(normalized) ? normalized : 'C') as ElementSymbol;
        const id = createAtomId(element, atoms);
        atoms.push({ id, element, x: x || 0, y: y || 0, z: z || 0 });
        if (Number.isFinite(serial)) serialToId.set(serial, id);
      } else if (line.startsWith('CONECT')) {
        const src = serialToId.get(parseInt(line.slice(6, 11).trim(), 10));
        if (!src) continue;
        for (let pos = 11; pos + 5 <= line.length; pos += 5) {
          const tgtSerial = parseInt(line.slice(pos, pos + 5).trim(), 10);
          const tgt = serialToId.get(tgtSerial);
          if (tgt && tgt !== src && !bonds.some((b) => (b.sourceId === src && b.targetId === tgt) || (b.sourceId === tgt && b.targetId === src))) {
            bonds.push({ id: createBondId(bonds), sourceId: src, targetId: tgt, order: 1 });
          }
        }
      }
    }
    if (atoms.length === 0) return null;
    return buildImportedRecord(filename.replace(/\.pdb$/i, ''), atoms, bonds, 'PDB');
  }

  if (lower.endsWith('.mol') || lower.endsWith('.sdf')) {
    const lines = trimmed.split(/\r?\n/);
    if (lines.length < 4) return null;
    const countsLine = lines[3];
    const nAtoms = parseInt(countsLine.slice(0, 3).trim(), 10);
    const nBonds = parseInt(countsLine.slice(3, 6).trim(), 10);
    if (!Number.isFinite(nAtoms) || nAtoms < 1 || lines.length < 4 + nAtoms) return null;
    const atoms: AtomNode[] = [];
    for (let i = 0; i < nAtoms; i++) {
      const l = lines[4 + i];
      const x = parseFloat(l.slice(0, 10).trim()) || 0;
      const y = parseFloat(l.slice(10, 20).trim()) || 0;
      const z = parseFloat(l.slice(20, 30).trim()) || 0;
      const sym = l.slice(31, 34).trim();
      const el = (VALID_ELEMENTS.has(sym) ? sym : 'C') as ElementSymbol;
      atoms.push({ id: createAtomId(el, atoms), element: el, x, y, z });
    }
    const bonds: BondEdge[] = [];
    const safeBonds = Number.isFinite(nBonds) ? Math.max(0, nBonds) : 0;
    for (let i = 0; i < safeBonds; i++) {
      const l = lines[4 + nAtoms + i];
      if (!l) break;
      const a1 = parseInt(l.slice(0, 3).trim(), 10) - 1;
      const a2 = parseInt(l.slice(3, 6).trim(), 10) - 1;
      const rawOrd = parseInt(l.slice(6, 9).trim(), 10);
      const order: 1 | 2 | 3 = rawOrd === 2 ? 2 : rawOrd === 3 ? 3 : 1;
      if (atoms[a1] && atoms[a2] && a1 !== a2) {
        bonds.push({ id: createBondId(bonds), sourceId: atoms[a1].id, targetId: atoms[a2].id, order });
      }
    }
    return buildImportedRecord(lines[0].trim() || filename.replace(/\.(mol|sdf)$/i, ''), atoms, bonds, 'MOL/SDF');
  }

  // Fallback XYZ parser
  const lines = trimmed.split(/\r?\n/);
  const count = parseInt(lines[0], 10);
  if (!Number.isFinite(count) || count < 1 || lines.length < count + 2) return null;
  const atoms: AtomNode[] = [];
  for (let i = 0; i < count; i++) {
    const parts = lines[i + 2].trim().split(/\s+/);
    const el = (VALID_ELEMENTS.has(parts[0]) ? parts[0] : 'C') as ElementSymbol;
    atoms.push({
      id: createAtomId(el, atoms),
      element: el,
      x: parseFloat(parts[1]) || 0,
      y: parseFloat(parts[2]) || 0,
      z: parseFloat(parts[3]) || 0,
    });
  }
  const bonds: BondEdge[] = [];
  // Infer single bonds from covalent radii for XYZ files (which carry no connectivity block)
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const d = Math.hypot(
        atoms[j].x - atoms[i].x,
        atoms[j].y - atoms[i].y,
        atoms[j].z - atoms[i].z,
      );
      const maxD = (ELEMENTS[atoms[i].element].covalentRadius + ELEMENTS[atoms[j].element].covalentRadius) * 1.28;
      if (d > 0.4 && d <= maxD) {
        bonds.push({ id: createBondId(bonds), sourceId: atoms[i].id, targetId: atoms[j].id, order: 1 });
      }
    }
  }
  return buildImportedRecord(filename.replace(/\.xyz$/i, ''), atoms, bonds, 'XYZ');
}

function buildImportedRecord(
  name: string,
  atoms: AtomNode[],
  bonds: BondEdge[],
  format: string,
): MoleculeData {
  return {
    id: `imp-${Date.now()}`,
    name: name || 'Imported Structure',
    formula: computeFormula(atoms),
    description: `Imported locally from ${format} file with offline connectivity check.`,
    beginnerSummary: 'A custom 3D molecule loaded directly from your device with no internet required.',
    studentSummary: `Parsed ${atoms.length} atoms and ${bonds.length} bonds from ${format}. Check valence and geometry in the Verification Center.`,
    researcherSummary: `Unverified user-supplied ${format} coordinates (${atoms.length} centers, ${bonds.length} edges). Audit bond lengths before analysis.`,
    pointGroup: 'C₁',
    dipoleMomentD: estimateDipoleMoment(atoms),
    homoLumoGapEv: 0,
    hybridization: 'Mixed',
    geometryName: 'Imported',
    idealAngleDeg: null,
    atoms,
    bonds,
    isCustom: true,
    updatedAt: Date.now(),
  };
}
