import assert from 'node:assert/strict';
import { PHYSICAL_CONSTANTS, SI } from '../src/quantum/constants';
import {
  analyzeTransition,
  energyLevelEv,
  integrateRadialNorm,
  RYDBERG_EV,
} from '../src/quantum/wavefunctions';
import {
  solveDoubleSlit,
  solveHarmonicOscillator,
  solveParticleInBox,
  solveQuantumTunneling,
} from '../src/quantum/simulations';
import { solveHuckelMO } from '../src/quantum/hmo';
import { computeH2PotentialCurve, solveH2Sto3g } from '../src/quantum/h2scf';
import { CURATED_MOLECULES, moleculeToXYZ } from '../src/quantum/molecules';
import { moleculeToMOL, moleculeToPDB, parseMolecularFile } from '../src/quantum/formats';
import { runScientificVerification } from '../src/quantum/verifier';

function approx(actual: number, expected: number, tol: number, label: string) {
  const diff = Math.abs(actual - expected);
  assert.ok(diff <= tol, `${label}: expected ${expected}, got ${actual} (diff ${diff} > ${tol})`);
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

test('CODATA 2022 fundamental constants exactness', () => {
  const h = PHYSICAL_CONSTANTS.find((c) => c.symbol === 'h')!;
  const c = PHYSICAL_CONSTANTS.find((c) => c.symbol === 'c')!;
  approx(h.value, 6.62607015e-34, 1e-44, 'Planck constant h');
  approx(c.value, 299792458, 1e-9, 'Speed of light c');
  approx(SI.c, 299792458, 1e-9, 'Speed of light');
  approx(RYDBERG_EV, 13.605693122994, 1e-9, 'Rydberg energy');
});

test('Hydrogen energy levels & Balmer-alpha / Lyman-alpha transitions', () => {
  approx(energyLevelEv(1, 1), -13.605693, 1e-5, 'E1');
  approx(energyLevelEv(2, 1), -3.401423, 1e-5, 'E2');
  approx(energyLevelEv(3, 1), -1.511744, 1e-5, 'E3');
  const hAlpha = analyzeTransition({ n: 3, l: 2, m: 0, atomicNumber: 1 }, { n: 2, l: 1, m: 0, atomicNumber: 1 });
  approx(hAlpha.wavelengthNm, 656.11, 0.2, 'Balmer-alpha wavelength nm');
  assert.equal(hAlpha.isAllowed, true);
  assert.equal(hAlpha.isEmission, true);
  const lAlpha = analyzeTransition({ n: 2, l: 1, m: 0, atomicNumber: 1 }, { n: 1, l: 0, m: 0, atomicNumber: 1 });
  approx(lAlpha.wavelengthNm, 121.50, 0.2, 'Lyman-alpha wavelength nm');
});

test('Hydrogenic radial wavefunction normalization (1s, 2p, 3d)', () => {
  approx(integrateRadialNorm(1, 0, 1), 1.0, 2e-3, '1s radial norm');
  approx(integrateRadialNorm(2, 1, 1), 1.0, 2e-3, '2p radial norm');
  approx(integrateRadialNorm(3, 2, 1), 1.0, 2e-3, '3d radial norm');
});

test('1D Particle in a Box energy and state normalization', () => {
  const pib1 = solveParticleInBox(1, 1.0);
  const pib2 = solveParticleInBox(2, 1.0);
  approx(pib1.energyEv, 0.37603, 1e-3, 'E1 (L=1 nm)');
  approx(pib2.energyEv / pib1.energyEv, 4.0, 1e-6, 'E2/E1 ratio');
  approx(pib1.normCheck, 1.0, 2e-2, 'PIB norm');
});

test('Quantum Harmonic Oscillator ZPE & uncertainty product', () => {
  const q0 = solveHarmonicOscillator(0, 100);
  const expectedZpe = (0.5 * SI.hbar * 100e12) / SI.e;
  approx(q0.energyEv, expectedZpe, 1e-6, 'QHO v=0 ZPE');
  const q2 = solveHarmonicOscillator(2, 100);
  approx(q2.energyEv / q0.energyEv, 5.0, 1e-6, 'QHO E2/E0 ratio');
  assert.ok(q0.uncertaintyProductHbar >= 0.5, 'Heisenberg bound violated');
});

test('1D Barrier Tunneling probability conservation (R + T = 1)', () => {
  const tUnder = solveQuantumTunneling(2.0, 4.0, 0.4);
  approx(tUnder.transmission + tUnder.reflection, 1.0, 1e-9, 'R+T under barrier');
  assert.ok(tUnder.transmission > 0 && tUnder.transmission < 1, 'Expected non-trivial tunneling');
  const tOver = solveQuantumTunneling(5.5, 4.0, 0.4);
  approx(tOver.transmission + tOver.reflection, 1.0, 1e-9, 'R+T over barrier');
});

test('Fraunhofer double-slit fringe spacing', () => {
  const ds = solveDoubleSlit(500, 25, 5);
  // Δy = λD/d = 500e-9 * 1 / 25e-6 = 0.02 m = 20 mm
  approx(ds.fringeSpacingMm, 20.0, 1e-3, 'Fringe spacing mm');
});

test('Benzene Hückel MO eigenvalues and HOMO-LUMO gap', () => {
  const benzene = CURATED_MOLECULES.find((m) => m.id === 'c6h6')!;
  const hmo = solveHuckelMO(benzene);
  assert.ok(hmo, 'Expected HMO result for benzene');
  const sorted = [...hmo!.energiesAlphaBeta].sort((a, b) => b - a);
  const expected = [2, 1, 1, -1, -1, -2];
  expected.forEach((e, i) => approx(sorted[i], e, 1e-3, `Benzene HMO level ${i}`));
  approx(hmo!.gapBetaUnits, 2.0, 1e-3, 'Benzene HOMO-LUMO gap');
});

test('H2 STO-3G RHF energy matches Szabo & Ostlund Table 3.1', () => {
  const ref = solveH2Sto3g(0.740848); // 1.400 Bohr
  approx(ref.energyHartree, -1.116715, 5e-4, 'H2 STO-3G at 1.400 Bohr');
  const curve = computeH2PotentialCurve(0.4, 1.6, 25);
  const minPt = curve.reduce((b, p) => (p.energyHartree < b.energyHartree ? p : b), curve[0]);
  assert.ok(minPt.distanceAng >= 0.65 && minPt.distanceAng <= 0.78, `Unexpected H2 min R=${minPt.distanceAng}`);
  assert.ok(minPt.energyHartree < -1.11, `Unexpected H2 min E=${minPt.energyHartree}`);
});

test('Molecular file format round-trips (XYZ, PDB, MOL, JSON)', () => {
  const water = CURATED_MOLECULES.find((m) => m.id === 'h2o')!;
  const xyz = moleculeToXYZ(water);
  const fromXyz = parseMolecularFile('water.xyz', xyz);
  assert.ok(fromXyz && fromXyz.atoms.length === 3, 'XYZ round-trip failed');

  const pdb = moleculeToPDB(water);
  const fromPdb = parseMolecularFile('water.pdb', pdb);
  assert.ok(fromPdb && fromPdb.atoms.length === 3, 'PDB round-trip failed');

  const mol = moleculeToMOL(water);
  const fromMol = parseMolecularFile('water.mol', mol);
  assert.ok(fromMol && fromMol.atoms.length === 3 && fromMol.bonds.length === 2, 'MOL round-trip failed');

  const fromJson = parseMolecularFile('water.json', JSON.stringify(water));
  assert.ok(fromJson && fromJson.atoms.length === 3, 'JSON round-trip failed');
});

test('Scientific verification suite passes curated Benzene and flags invalid states', () => {
  const benzene = CURATED_MOLECULES.find((m) => m.id === 'c6h6')!;
  const okReport = runScientificVerification(
    benzene,
    { n: 2, l: 1, m: 0, atomicNumber: 1 },
    { n: 3, l: 2, m: 0, atomicNumber: 1 },
  );
  assert.equal(okReport.overallStatus, 'verified');

  const badReport = runScientificVerification(
    benzene,
    { n: 1, l: 2, m: 0, atomicNumber: 1 },
    { n: 2, l: 1, m: 0, atomicNumber: 1 },
  );
  assert.notEqual(badReport.overallStatus, 'verified');
});

console.log(`\nAll ${passed} scientific verification tests passed.`);
