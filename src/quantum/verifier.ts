import type { MoleculeData, QuantumState, VerificationCheck, VerificationReport } from '../types';
import { ELEMENTS, expectedBondLength } from './elements';
import {
  analyzeTransition,
  energyLevelEv,
  HC_EV_NM,
  integrateRadialNorm,
  orbitalLabel,
  RYDBERG_EV,
} from './wavefunctions';

function angleBetweenDeg(
  a: { x: number; y: number; z: number },
  center: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  const v1x = a.x - center.x;
  const v1y = a.y - center.y;
  const v1z = a.z - center.z;
  const v2x = b.x - center.x;
  const v2y = b.y - center.y;
  const v2z = b.z - center.z;
  const l1 = Math.hypot(v1x, v1y, v1z);
  const l2 = Math.hypot(v2x, v2y, v2z);
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2)));
  return (Math.acos(dot) * 180) / Math.PI;
}

export function runScientificVerification(
  molecule: MoleculeData,
  state: QuantumState,
  targetState: QuantumState,
): VerificationReport {
  const checks: VerificationCheck[] = [];

  // 1. Quantum number validity check
  const qValid =
    state.n >= 1 &&
    state.n <= 5 &&
    state.l >= 0 &&
    state.l < state.n &&
    Math.abs(state.m) <= state.l &&
    targetState.n >= 1 &&
    targetState.n <= 5 &&
    targetState.l >= 0 &&
    targetState.l < targetState.n &&
    Math.abs(targetState.m) <= targetState.l;

  checks.push({
    id: 'quantum-numbers',
    category: 'quantum',
    title: 'Quantum Number Integrity',
    status: qValid ? 'pass' : 'fail',
    beginnerText: qValid
      ? `Both orbital shapes (${orbitalLabel(state)} and ${orbitalLabel(targetState)}) follow nature's basic rules.`
      : 'One of the orbital settings violates the allowed quantum rules.',
    studentText: qValid
      ? `Both states satisfy n ≥ 1, 0 ≤ l ≤ n−1, and −l ≤ m ≤ +l.`
      : 'Violation detected in principal (n), azimuthal (l), or magnetic (m) bounds.',
    researcherText: qValid
      ? `Hilbert basis indices valid: |${state.n},${state.l},${state.m}⟩ → |${targetState.n},${targetState.l},${targetState.m}⟩ (Z=${state.atomicNumber}).`
      : 'Invalid spherical harmonic / Laguerre basis index.',
    measured: `(${state.n},${state.l},${state.m})`,
    expected: `n≥1, 0≤l<n, |m|≤l`,
  });

  // 2. Radial wavefunction normalization check (Simpson's rule quadrature)
  const normVal = integrateRadialNorm(state.n, state.l, state.atomicNumber, 400);
  const normErr = Math.abs(normVal - 1.0);
  const normStatus = normErr < 0.005 ? 'pass' : normErr < 0.025 ? 'warning' : 'fail';
  checks.push({
    id: 'normalization',
    category: 'normalization',
    title: 'Wavefunction Normalization',
    status: normStatus,
    beginnerText:
      normStatus === 'pass'
        ? 'The electron cloud adds up to 100% probability — the electron is completely accounted for.'
        : 'The electron cloud stretches far out and loses a small fraction at the edge of the grid.',
    studentText:
      normStatus === 'pass'
        ? `Radial probability integrates to ${normVal.toFixed(4)} (total probability = 100%).`
        : `Numerical cutoff slightly under-integrates ∫r²|R|²dr = ${normVal.toFixed(4)}.`,
    researcherText: `Simpson quadrature (N=400) yields ∫₀^{r_max} r²|R_{${state.n},${state.l}}(r)|²dr = ${normVal.toFixed(6)}.`,
    measured: normVal.toFixed(5),
    expected: '1.00000',
    residual: `|Δ| = ${normErr.toExponential(2)}`,
  });

  // 3. Energy conservation & Rydberg consistency
  const tr = analyzeTransition(state, targetState);
  const rydbergCheckEv =
    state.n === targetState.n
      ? 0
      : Math.abs(
          RYDBERG_EV *
            state.atomicNumber *
            state.atomicNumber *
            (1 / (targetState.n * targetState.n) - 1 / (state.n * state.n)),
        );
  const photonCheckEv = tr.wavelengthNm > 0 ? HC_EV_NM / tr.wavelengthNm : 0;
  const energyErrorEv = Math.abs(rydbergCheckEv - photonCheckEv);
  checks.push({
    id: 'energy-conservation',
    category: 'transition',
    title: 'Energy Conservation (ΔE = hc/λ)',
    status: energyErrorEv < 1e-4 ? 'pass' : 'warning',
    beginnerText:
      tr.photonEv < 1e-5
        ? 'Both chosen orbitals are on the same energy step, so no light is gained or lost.'
        : `Jumping between steps ${state.n} and ${targetState.n} matches a ${tr.photonEv.toFixed(2)} eV photon of ${tr.spectralBand.toLowerCase()}.`,
    studentText: `Rydberg formula yields ΔE = ${tr.photonEv.toFixed(4)} eV (Eᵢ = ${energyLevelEv(state.n, state.atomicNumber).toFixed(2)} eV, Ef = ${energyLevelEv(targetState.n, state.atomicNumber).toFixed(2)} eV).`,
    researcherText: `Verified |hc/λ − ΔE_Rydberg| using CODATA R_∞ = ${RYDBERG_EV.toFixed(6)} eV and hc = ${HC_EV_NM.toFixed(4)} eV·nm.`,
    measured: `${tr.photonEv.toFixed(4)} eV`,
    expected: `${rydbergCheckEv.toFixed(4)} eV`,
    residual: `${energyErrorEv.toExponential(2)} eV`,
  });

  // 4. Electric dipole selection rule check
  checks.push({
    id: 'selection-rules',
    category: 'transition',
    title: 'Electric Dipole Selection Rules',
    status: tr.isAllowed ? 'pass' : 'warning',
    beginnerText: tr.isAllowed
      ? 'This jump is allowed by light waves, so the atom can absorb or emit a photon quickly.'
      : state.n === targetState.n
      ? 'Same energy level selected — pick a different shell number (n) to emit or absorb light.'
      : 'This jump is dipole-forbidden in nature — it is extremely rare compared to allowed jumps.',
    studentText: tr.isAllowed
      ? `Allowed E1 transition: Δl = ${tr.deltaL > 0 ? '+' : ''}${tr.deltaL} (must be ±1) and Δm = ${tr.deltaM > 0 ? '+' : ''}${tr.deltaM} (must be 0, ±1).`
      : `Dipole-forbidden (Δl = ${tr.deltaL}, Δm = ${tr.deltaM}). Electric dipole transitions require Δl = ±1, |Δm| ≤ 1.`,
    researcherText: tr.isAllowed
      ? `Parity flips (−1)^l → (−1)^{l±1}; dipole matrix element ⟨ψ_f|r|ψ_i⟩ ≠ 0 (${tr.seriesName}).`
      : `Parity/angular momentum forbidden at E1 order (Δl=${tr.deltaL}, Δm=${tr.deltaM}); suppressed to M1/E2 or two-photon channel.`,
    measured: `Δl=${tr.deltaL >= 0 ? '+' : ''}${tr.deltaL}, Δm=${tr.deltaM >= 0 ? '+' : ''}${tr.deltaM}`,
    expected: 'Δl=±1, |Δm|≤1',
  });

  // 5. Valence & bonding audit
  const valenceMap = new Map<string, number>();
  const atomMap = new Map(molecule.atoms.map((a) => [a.id, a]));
  for (const a of molecule.atoms) valenceMap.set(a.id, 0);
  for (const b of molecule.bonds) {
    valenceMap.set(b.sourceId, (valenceMap.get(b.sourceId) || 0) + b.order);
    valenceMap.set(b.targetId, (valenceMap.get(b.targetId) || 0) + b.order);
  }
  const overValence: string[] = [];
  const underValence: string[] = [];
  for (const a of molecule.atoms) {
    const spec = ELEMENTS[a.element];
    const bo = valenceMap.get(a.id) || 0;
    const targetBo = spec.typicalValence[0] + (a.charge || 0);
    if (bo > spec.maxValence) overValence.push(`${a.id} (${bo}>${spec.maxValence})`);
    else if (bo === 0 && molecule.atoms.length > 1) underValence.push(`${a.id} (unbonded)`);
    else if (bo < targetBo && !spec.typicalValence.includes(bo)) underValence.push(`${a.id} (${bo}/${targetBo})`);
  }
  const valStatus = overValence.length > 0 ? 'fail' : underValence.length > 0 ? 'warning' : 'pass';
  checks.push({
    id: 'valence',
    category: 'valence',
    title: 'Atomic Valence & Octet Audit',
    status: valStatus,
    beginnerText:
      valStatus === 'pass'
        ? `Every atom in ${molecule.name} holds its preferred number of bonds.`
        : overValence.length > 0
        ? `Some atoms have too many bonds attached (${overValence.join(', ')}).`
        : `Some atoms could still accept another bond (${underValence.join(', ')}).`,
    studentText:
      valStatus === 'pass'
        ? `All ${molecule.atoms.length} atoms satisfy standard covalent valence counts.`
        : `Flagged atoms: ${[...overValence, ...underValence].join(', ')}.`,
    researcherText:
      valStatus === 'pass'
        ? `Formal bond-order sum satisfies octet/duet limits across ${molecule.atoms.length} centers (${molecule.bonds.length} edges).`
        : `Valence discrepancy: over=[${overValence.join(',') || 'none'}], open=[${underValence.join(',') || 'none'}].`,
    measured: overValence.length > 0 ? `${overValence.length} over-bonded` : underValence.length > 0 ? `${underValence.length} open` : `${molecule.atoms.length}/${molecule.atoms.length} satisfied`,
    expected: 'All within valence',
  });

  // 6. Bond length & steric clash verification
  let maxBondDev = 0;
  let worstBondLabel = 'N/A';
  for (const b of molecule.bonds) {
    const a1 = atomMap.get(b.sourceId);
    const a2 = atomMap.get(b.targetId);
    if (!a1 || !a2) continue;
    const d = Math.hypot(a2.x - a1.x, a2.y - a1.y, a2.z - a1.z);
    const ref = expectedBondLength(a1.element, a2.element, b.order);
    const dev = Math.abs(d - ref);
    if (dev > maxBondDev) {
      maxBondDev = dev;
      worstBondLabel = `${a1.id}–${a2.id} (${d.toFixed(2)} vs ${ref.toFixed(2)} Å)`;
    }
  }
  const bondedSet = new Set<string>();
  for (const b of molecule.bonds) {
    bondedSet.add(`${b.sourceId}|${b.targetId}`);
    bondedSet.add(`${b.targetId}|${b.sourceId}`);
  }
  let stericClashes = 0;
  for (let i = 0; i < molecule.atoms.length; i++) {
    for (let j = i + 1; j < molecule.atoms.length; j++) {
      const a = molecule.atoms[i];
      const b = molecule.atoms[j];
      if (bondedSet.has(`${a.id}|${b.id}`)) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const minAllowed = (ELEMENTS[a.element].covalentRadius + ELEMENTS[b.element].covalentRadius) * 0.95;
      if (d < minAllowed) stericClashes += 1;
    }
  }
  const geomStatus = stericClashes > 0 || maxBondDev > 0.48 ? 'fail' : maxBondDev > 0.2 ? 'warning' : 'pass';
  checks.push({
    id: 'bond-geometry',
    category: 'geometry',
    title: 'Bond Lengths & Steric Clearance',
    status: geomStatus,
    beginnerText:
      geomStatus === 'pass'
        ? 'Atoms are spaced realistically with no collisions or overly stretched bonds.'
        : 'Some atoms are too close or too far apart — try clicking Optimize Geometry.',
    studentText:
      geomStatus === 'pass'
        ? `All covalent bonds align within ±0.20 Å of reference lengths; 0 steric clashes.`
        : `Max deviation: ${worstBondLabel}; steric clashes: ${stericClashes}.`,
    researcherText: `Max |r − r_ref| = ${maxBondDev.toFixed(4)} Å (${worstBondLabel}); non-bonded overlap count = ${stericClashes}.`,
    measured: molecule.bonds.length ? `Δmax ${maxBondDev.toFixed(2)} Å` : 'No bonds',
    expected: '≤ 0.20 Å, 0 clashes',
    residual: `${stericClashes} clash${stericClashes === 1 ? '' : 'es'}`,
  });

  // 7. VSEPR bond angle check (if molecule has idealAngleDeg and central atom with >=2 neighbors)
  const adjacency = new Map<string, string[]>();
  molecule.atoms.forEach((a) => adjacency.set(a.id, []));
  for (const b of molecule.bonds) {
    adjacency.get(b.sourceId)?.push(b.targetId);
    adjacency.get(b.targetId)?.push(b.sourceId);
  }
  let measuredAngle: number | null = null;
  for (const a of molecule.atoms) {
    const neigh = adjacency.get(a.id) || [];
    if (neigh.length >= 2) {
      const n1 = atomMap.get(neigh[0])!;
      const n2 = atomMap.get(neigh[1])!;
      measuredAngle = angleBetweenDeg(n1, a, n2);
      break;
    }
  }
  if (measuredAngle !== null && molecule.idealAngleDeg !== null) {
    const diff = Math.abs(measuredAngle - molecule.idealAngleDeg);
    const angStatus = diff <= 4 ? 'pass' : diff <= 12 ? 'warning' : 'fail';
    checks.push({
      id: 'vsepr-angle',
      category: 'geometry',
      title: 'VSEPR Bond Angle Accuracy',
      status: angStatus,
      beginnerText:
        angStatus === 'pass'
          ? `The ${measuredAngle.toFixed(1)}° angle matches the real ${molecule.geometryName.toLowerCase()} shape.`
          : `The measured angle (${measuredAngle.toFixed(1)}°) differs from the typical ${molecule.idealAngleDeg.toFixed(1)}° shape.`,
      studentText: `Measured ${measuredAngle.toFixed(1)}° vs reference ${molecule.geometryName} (${molecule.idealAngleDeg.toFixed(2)}°).`,
      researcherText: `Principal bond angle residual |θ_meas − θ_exp| = ${diff.toFixed(3)}° (${molecule.pointGroup}).`,
      measured: `${measuredAngle.toFixed(1)}°`,
      expected: `${molecule.idealAngleDeg.toFixed(1)}°`,
      residual: `Δ = ${diff.toFixed(2)}°`,
    });
  }

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warningCount = checks.filter((c) => c.status === 'warning').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const overallStatus = failCount > 0 ? 'invalid' : warningCount > 0 ? 'warning' : 'verified';

  return {
    overallStatus,
    passCount,
    warningCount,
    failCount,
    normalizationIntegral: normVal,
    energyErrorEv,
    stericClashes,
    checks,
    timestamp: Date.now(),
  };
}
