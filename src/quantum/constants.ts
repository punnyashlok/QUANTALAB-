// Authoritative physical constants — CODATA 2022 Recommended Values (NIST)
export interface PhysicalConstantSpec {
  id: string;
  symbol: string;
  name: string;
  value: number;
  uncertainty: string;
  unit: string;
  source: string;
  verificationType: 'experimentally-referenced' | 'exact-si';
}

export const CONSTANTS_VERSION = 'CODATA 2022 (NIST, 2024 release)';

export const PHYSICAL_CONSTANTS: PhysicalConstantSpec[] = [
  {
    id: 'h',
    symbol: 'h',
    name: 'Planck constant',
    value: 6.62607015e-34,
    uncertainty: '0 (exact)',
    unit: 'J·s',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'hbar',
    symbol: 'ħ',
    name: 'Reduced Planck constant',
    value: 1.054571817e-34,
    uncertainty: '0 (exact)',
    unit: 'J·s',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'c',
    symbol: 'c',
    name: 'Speed of light in vacuum',
    value: 299792458,
    uncertainty: '0 (exact)',
    unit: 'm·s⁻¹',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'e',
    symbol: 'e',
    name: 'Elementary charge',
    value: 1.602176634e-19,
    uncertainty: '0 (exact)',
    unit: 'C',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'me',
    symbol: 'mₑ',
    name: 'Electron rest mass',
    value: 9.1093837139e-31,
    uncertainty: '2.8×10⁻⁴⁰',
    unit: 'kg',
    source: 'CODATA 2022 (NIST)',
    verificationType: 'experimentally-referenced',
  },
  {
    id: 'mp',
    symbol: 'mₚ',
    name: 'Proton rest mass',
    value: 1.67262192595e-27,
    uncertainty: '5.2×10⁻³⁷',
    unit: 'kg',
    source: 'CODATA 2022 (NIST)',
    verificationType: 'experimentally-referenced',
  },
  {
    id: 'rydberg_ev',
    symbol: 'R∞·hc',
    name: 'Rydberg energy',
    value: 13.605693122994,
    uncertainty: '2.6×10⁻¹¹',
    unit: 'eV',
    source: 'CODATA 2022 (NIST)',
    verificationType: 'experimentally-referenced',
  },
  {
    id: 'a0',
    symbol: 'a₀',
    name: 'Bohr radius',
    value: 5.29177210544e-11,
    uncertainty: '8.2×10⁻²¹',
    unit: 'm',
    source: 'CODATA 2022 (NIST)',
    verificationType: 'experimentally-referenced',
  },
  {
    id: 'hc_ev_nm',
    symbol: 'hc',
    name: 'Photon energy-wavelength factor',
    value: 1239.8419843320026,
    uncertainty: '0 (exact)',
    unit: 'eV·nm',
    source: 'Derived from SI exact h, c, e',
    verificationType: 'exact-si',
  },
  {
    id: 'kb',
    symbol: 'k_B',
    name: 'Boltzmann constant',
    value: 1.380649e-23,
    uncertainty: '0 (exact)',
    unit: 'J·K⁻¹',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'na',
    symbol: 'N_A',
    name: 'Avogadro constant',
    value: 6.02214076e23,
    uncertainty: '0 (exact)',
    unit: 'mol⁻¹',
    source: 'SI 2019 / CODATA 2022',
    verificationType: 'exact-si',
  },
  {
    id: 'hartree_ev',
    symbol: 'Eₕ',
    name: 'Hartree energy',
    value: 27.211386245981,
    uncertainty: '5.2×10⁻¹¹',
    unit: 'eV',
    source: 'CODATA 2022 (NIST)',
    verificationType: 'experimentally-referenced',
  },
];

export const SI = {
  h: 6.62607015e-34,
  hbar: 1.054571817e-34,
  c: 299792458,
  e: 1.602176634e-19,
  me: 9.1093837139e-31,
  a0_m: 5.29177210544e-11,
  a0_ang: 0.529177210544,
  hartreeEv: 27.211386245981,
  rydbergEv: 13.605693122994,
  hcEvNm: 1239.8419843320026,
  amuKg: 1.66053906892e-27,
  kcalPerHartree: 627.5094740631,
} as const;

export interface VerifiedEquation {
  id: string;
  name: string;
  latexLike: string;
  verificationLabel: 'Analytically verified' | 'Numerically cross-checked' | 'Experimentally referenced';
  domain: string;
  beginnerMeaning: string;
  studentDerivation: string;
  researcherNotes: string;
  source: string;
}

export const VERIFIED_EQUATIONS: VerifiedEquation[] = [
  {
    id: 'schrodinger-ti',
    name: 'Time-Independent Schrödinger Equation',
    latexLike: 'Ĥψ(r) = (−ħ²/2m ∇² + V(r))ψ(r) = Eψ(r)',
    verificationLabel: 'Analytically verified',
    domain: 'Quantum Mechanics',
    beginnerMeaning: 'Finds the allowed wave shapes and energies an electron can settle into.',
    studentDerivation: 'Eigenvalue equation whose discrete bound-state solutions give quantized energies E_n.',
    researcherNotes: 'Non-relativistic single-particle Hamiltonian; exact for hydrogenic Coulomb V(r) = −Ze²/(4πε₀r).',
    source: 'Schrödinger (1926); Griffiths Ch. 2 & 4',
  },
  {
    id: 'hydrogen-energy',
    name: 'Hydrogenic Energy Levels',
    latexLike: 'E_n(Z) = −(13.605693 eV) · Z² / n²',
    verificationLabel: 'Analytically verified',
    domain: 'Atomic Physics',
    beginnerMeaning: 'Shows how tightly held an electron is on each numbered energy step (n = 1, 2, 3...).',
    studentDerivation: 'Derived from radial Coulomb quantization. Ground state n=1 is −13.606 eV; n=2 is −3.401 eV.',
    researcherNotes: 'Excludes reduced-mass correction (~0.054%), fine structure (α²), and Lamb shift.',
    source: 'CODATA 2022 / NIST Atomic Spectra DB',
  },
  {
    id: 'born-rule',
    name: 'Born Probability Rule',
    latexLike: 'P(x ∈ [a,b]) = ∫_a^b |ψ(x)|² dx,  ∫ |ψ|² dV = 1',
    verificationLabel: 'Analytically verified',
    domain: 'Measurement Postulate',
    beginnerMeaning: 'The brightness of the electron cloud tells you the chance of finding the electron there.',
    studentDerivation: 'Normalized wavefunction guarantees total spatial detection probability equals unity.',
    researcherNotes: 'Verified locally via composite Simpson quadrature to tolerance |Δ| < 5×10⁻³.',
    source: 'Born (1926); Cohen-Tannoudji Ch. III',
  },
  {
    id: 'photon-energy',
    name: 'Planck–Einstein Photon Relation',
    latexLike: 'ΔE = |E_f − E_i| = hν = hc / λ',
    verificationLabel: 'Experimentally referenced',
    domain: 'Spectroscopy',
    beginnerMeaning: 'The color and energy of light emitted or absorbed equals the gap between two energy steps.',
    studentDerivation: 'Conserves energy during radiative electric-dipole (E1) transitions obeying Δl = ±1, |Δm| ≤ 1.',
    researcherNotes: 'Uses SI exact product hc = 1239.841984 eV·nm; compares directly against NIST line positions.',
    source: 'NIST ASD / SI 2019',
  },
  {
    id: 'heisenberg',
    name: 'Heisenberg Uncertainty Principle',
    latexLike: 'σ_x · σ_p ≥ ħ / 2',
    verificationLabel: 'Analytically verified',
    domain: 'Wave Mechanics',
    beginnerMeaning: 'Pinning down an electron’s exact position automatically blurs how accurately its speed is known.',
    studentDerivation: 'Consequence of non-commuting canonical operators [x̂, p̂] = iħ; saturated by Gaussian wavepackets.',
    researcherNotes: 'Robertson–Schrödinger bound verified numerically for QHO eigenstates σ_x σ_p = (n + 1/2)ħ.',
    source: 'Heisenberg (1927); Sakurai Ch. 1',
  },
  {
    id: 'de-broglie',
    name: 'de Broglie Wavelength',
    latexLike: 'λ = h / p = h / (m v)',
    verificationLabel: 'Experimentally referenced',
    domain: 'Wave-Particle Duality',
    beginnerMeaning: 'Every moving particle also behaves like a wave whose ripple spacing shrinks as it speeds up.',
    studentDerivation: 'Directly determines double-slit fringe spacing Δy = λD / d in the Fraunhofer limit.',
    researcherNotes: 'Non-relativistic limit accurate for v ≪ c; confirmed in electron diffraction experiments.',
    source: 'de Broglie (1924); Davisson–Germer (1927)',
  },
  {
    id: 'qho-energy',
    name: 'Quantum Harmonic Oscillator',
    latexLike: 'E_n = (n + 1/2) ħ ω,  n = 0, 1, 2, ...',
    verificationLabel: 'Analytically verified',
    domain: 'Molecular Vibrations',
    beginnerMeaning: 'Even at absolute zero temperature, vibrating chemical bonds keep a tiny amount of jitter energy.',
    studentDerivation: 'Harmonic potential V(x) = ½kx² with ω = √(k/μ) yields equally spaced vibrational levels and ZPE = ½ħω.',
    researcherNotes: 'Exact for parabolic wells; real Morse potentials introduce anharmonic convergence at high v.',
    source: 'Atkins & Friedman, Molecular Quantum Mechanics',
  },
];

export const GLOSSARY_TERMS: Array<{ term: string; beginner: string; formal: string }> = [
  {
    term: 'Orbital',
    beginner: 'A 3D fuzzy map showing where an electron is most likely to be found — not a racetrack ring.',
    formal: 'A normalized single-electron spatial wavefunction ψ_{n,l,m}(r,θ,φ) solving the atomic Hamiltonian.',
  },
  {
    term: 'Quantum State',
    beginner: 'A specific allowed "setting" (energy step, shape, and tilt) that an electron can occupy.',
    formal: 'A ray |ψ⟩ in Hilbert space indexed by commuting observables (n, l, m, m_s).',
  },
  {
    term: 'Photon',
    beginner: 'A tiny packet of light energy emitted when an electron drops down a step, or absorbed when it jumps up.',
    formal: 'Massless spin-1 gauge boson of the electromagnetic field carrying E = hν and p = h/λ.',
  },
  {
    term: 'Superposition',
    beginner: 'A blend of two or more allowed quantum states existing together until a measurement checks which one it is.',
    formal: 'Coherent linear combination |Ψ(t)⟩ = ∑ c_k e^{−iE_k t/ħ}|k⟩ exhibiting interference terms.',
  },
  {
    term: 'Quantum Tunneling',
    beginner: 'The wave-like ability of a particle to occasionally pass through an energy wall taller than its own energy.',
    formal: 'Exponentially decaying evanescent solution ψ(x) ~ e^{−κx} yielding non-zero transmission T > 0.',
  },
  {
    term: 'Selection Rule',
    beginner: 'Nature’s traffic rule stating which electron jumps can easily create or absorb light.',
    formal: 'Symmetry constraints making the electric-dipole matrix element ⟨f|r|i⟩ non-zero: Δl = ±1, Δm = 0, ±1.',
  },
  {
    term: 'HOMO & LUMO',
    beginner: 'The highest occupied "parking level" for electrons and the lowest empty level right above it.',
    formal: 'Frontier molecular orbitals governing optical excitation gaps, reactivity, and charge transfer.',
  },
  {
    term: 'Zero-Point Energy',
    beginner: 'The minimum unstoppable motion energy a quantum oscillator still keeps even at its coldest state.',
    formal: 'Ground-state expectation value E₀ = ½ħω > min(V) enforced by the uncertainty principle.',
  },
];
