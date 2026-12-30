export interface PeriodicElement {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  category: 'nonmetal' | 'noble' | 'alkali' | 'alkaline' | 'metalloid' | 'halogen' | 'metal' | 'transition';
  period: number;
  group: number;
  config: string;
  electronegativity: number | null;
  shells: number[];
  ionizationEv: number;
}

// First 18 elements (Periods 1–3) plus key biological/research elements through Bromine/Iodine reference
export const PERIODIC_ELEMENTS: PeriodicElement[] = [
  { z: 1, symbol: 'H', name: 'Hydrogen', mass: 1.008, category: 'nonmetal', period: 1, group: 1, config: '1s¹', electronegativity: 2.2, shells: [1], ionizationEv: 13.598 },
  { z: 2, symbol: 'He', name: 'Helium', mass: 4.0026, category: 'noble', period: 1, group: 18, config: '1s²', electronegativity: null, shells: [2], ionizationEv: 24.587 },
  { z: 3, symbol: 'Li', name: 'Lithium', mass: 6.94, category: 'alkali', period: 2, group: 1, config: '[He] 2s¹', electronegativity: 0.98, shells: [2, 1], ionizationEv: 5.392 },
  { z: 4, symbol: 'Be', name: 'Beryllium', mass: 9.0122, category: 'alkaline', period: 2, group: 2, config: '[He] 2s²', electronegativity: 1.57, shells: [2, 2], ionizationEv: 9.323 },
  { z: 5, symbol: 'B', name: 'Boron', mass: 10.81, category: 'metalloid', period: 2, group: 13, config: '[He] 2s² 2p¹', electronegativity: 2.04, shells: [2, 3], ionizationEv: 8.298 },
  { z: 6, symbol: 'C', name: 'Carbon', mass: 12.011, category: 'nonmetal', period: 2, group: 14, config: '[He] 2s² 2p²', electronegativity: 2.55, shells: [2, 4], ionizationEv: 11.26 },
  { z: 7, symbol: 'N', name: 'Nitrogen', mass: 14.007, category: 'nonmetal', period: 2, group: 15, config: '[He] 2s² 2p³', electronegativity: 3.04, shells: [2, 5], ionizationEv: 14.534 },
  { z: 8, symbol: 'O', name: 'Oxygen', mass: 15.999, category: 'nonmetal', period: 2, group: 16, config: '[He] 2s² 2p⁴', electronegativity: 3.44, shells: [2, 6], ionizationEv: 13.618 },
  { z: 9, symbol: 'F', name: 'Fluorine', mass: 18.998, category: 'halogen', period: 2, group: 17, config: '[He] 2s² 2p⁵', electronegativity: 3.98, shells: [2, 7], ionizationEv: 17.423 },
  { z: 10, symbol: 'Ne', name: 'Neon', mass: 20.18, category: 'noble', period: 2, group: 18, config: '[He] 2s² 2p⁶', electronegativity: null, shells: [2, 8], ionizationEv: 21.565 },
  { z: 11, symbol: 'Na', name: 'Sodium', mass: 22.99, category: 'alkali', period: 3, group: 1, config: '[Ne] 3s¹', electronegativity: 0.93, shells: [2, 8, 1], ionizationEv: 5.139 },
  { z: 12, symbol: 'Mg', name: 'Magnesium', mass: 24.305, category: 'alkaline', period: 3, group: 2, config: '[Ne] 3s²', electronegativity: 1.31, shells: [2, 8, 2], ionizationEv: 7.646 },
  { z: 13, symbol: 'Al', name: 'Aluminum', mass: 26.982, category: 'metal', period: 3, group: 13, config: '[Ne] 3s² 3p¹', electronegativity: 1.61, shells: [2, 8, 3], ionizationEv: 5.986 },
  { z: 14, symbol: 'Si', name: 'Silicon', mass: 28.085, category: 'metalloid', period: 3, group: 14, config: '[Ne] 3s² 3p²', electronegativity: 1.9, shells: [2, 8, 4], ionizationEv: 8.152 },
  { z: 15, symbol: 'P', name: 'Phosphorus', mass: 30.974, category: 'nonmetal', period: 3, group: 15, config: '[Ne] 3s² 3p³', electronegativity: 2.19, shells: [2, 8, 5], ionizationEv: 10.487 },
  { z: 16, symbol: 'S', name: 'Sulfur', mass: 32.06, category: 'nonmetal', period: 3, group: 16, config: '[Ne] 3s² 3p⁴', electronegativity: 2.58, shells: [2, 8, 6], ionizationEv: 10.36 },
  { z: 17, symbol: 'Cl', name: 'Chlorine', mass: 35.45, category: 'halogen', period: 3, group: 17, config: '[Ne] 3s² 3p⁵', electronegativity: 3.16, shells: [2, 8, 7], ionizationEv: 12.968 },
  { z: 18, symbol: 'Ar', name: 'Argon', mass: 39.948, category: 'noble', period: 3, group: 18, config: '[Ne] 3s² 3p⁶', electronegativity: null, shells: [2, 8, 8], ionizationEv: 15.76 },
  { z: 26, symbol: 'Fe', name: 'Iron', mass: 55.845, category: 'transition', period: 4, group: 8, config: '[Ar] 3d⁶ 4s²', electronegativity: 1.83, shells: [2, 8, 14, 2], ionizationEv: 7.902 },
  { z: 29, symbol: 'Cu', name: 'Copper', mass: 63.546, category: 'transition', period: 4, group: 11, config: '[Ar] 3d¹⁰ 4s¹', electronegativity: 1.9, shells: [2, 8, 18, 1], ionizationEv: 7.726 },
  { z: 30, symbol: 'Zn', name: 'Zinc', mass: 65.38, category: 'transition', period: 4, group: 12, config: '[Ar] 3d¹⁰ 4s²', electronegativity: 1.65, shells: [2, 8, 18, 2], ionizationEv: 9.394 },
  { z: 35, symbol: 'Br', name: 'Bromine', mass: 79.904, category: 'halogen', period: 4, group: 17, config: '[Ar] 3d¹⁰ 4s² 4p⁵', electronegativity: 2.96, shells: [2, 8, 18, 7], ionizationEv: 11.814 },
  { z: 47, symbol: 'Ag', name: 'Silver', mass: 107.87, category: 'transition', period: 5, group: 11, config: '[Kr] 4d¹⁰ 5s¹', electronegativity: 1.93, shells: [2, 8, 18, 18, 1], ionizationEv: 7.576 },
  { z: 79, symbol: 'Au', name: 'Gold', mass: 196.97, category: 'transition', period: 6, group: 11, config: '[Xe] 4f¹⁴ 5d¹⁰ 6s¹', electronegativity: 2.54, shells: [2, 8, 18, 32, 18, 1], ionizationEv: 9.226 },
];

export const CATEGORY_LABELS: Record<PeriodicElement['category'], { label: string; tint: string }> = {
  nonmetal: { label: 'Nonmetal', tint: 'border-sky-500/40 bg-sky-500/10' },
  noble: { label: 'Noble Gas', tint: 'border-violet-500/40 bg-violet-500/10' },
  alkali: { label: 'Alkali Metal', tint: 'border-rose-500/40 bg-rose-500/10' },
  alkaline: { label: 'Alkaline Earth', tint: 'border-amber-500/40 bg-amber-500/10' },
  metalloid: { label: 'Metalloid', tint: 'border-teal-500/40 bg-teal-500/10' },
  halogen: { label: 'Halogen', tint: 'border-emerald-500/40 bg-emerald-500/10' },
  metal: { label: 'Post-Transition', tint: 'border-slate-500/40 bg-slate-500/10' },
  transition: { label: 'Transition Metal', tint: 'border-indigo-500/40 bg-indigo-500/10' },
};
