import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import type { ElementSymbol, MoleculeData } from '../types';
import { ELEMENT_LIST } from '../quantum/elements';
import {
  countsFromMolecule,
  countsToFormula,
  type ElementCounts,
  estimateMassFromCounts,
  findCuratedMatch,
  generateMoleculeFromCounts,
  getTotalAtoms,
  MAX_ATOMS_PER_ELEMENT,
  MAX_GENERATED_ATOMS,
  parseFormulaInput,
} from '../quantum/formulaGenerator';

interface FormulaComposerDrawerProps {
  currentMolecule: MoleculeData;
  onClose: () => void;
  onGenerateMolecule: (molecule: MoleculeData, meta: { matchedCurated: boolean; warnings: string[]; save?: boolean }) => void;
}

const PRESET_FORMULAS: Array<{ label: string; counts: ElementCounts }> = [
  { label: 'CH₂Cl₂', counts: { C: 1, H: 2, Cl: 2 } },
  { label: 'SF₄', counts: { S: 1, F: 4 } },
  { label: 'PCl₃', counts: { P: 1, Cl: 3 } },
  { label: 'SO₃', counts: { S: 1, O: 3 } },
  { label: 'C₂F₄', counts: { C: 2, F: 4 } },
  { label: 'C₄H₁₀', counts: { C: 4, H: 10 } },
];

export const FormulaComposerDrawer: React.FC<FormulaComposerDrawerProps> = ({
  currentMolecule,
  onClose,
  onGenerateMolecule,
}) => {
  const [counts, setCounts] = useState<ElementCounts>(() => ({ C: 1, H: 2, Cl: 2 }));
  const [formulaText, setFormulaText] = useState('');
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const totalAtoms = useMemo(() => getTotalAtoms(counts), [counts]);
  const previewFormula = useMemo(() => countsToFormula(counts), [counts]);
  const previewMass = useMemo(() => estimateMassFromCounts(counts), [counts]);
  const curatedMatch = useMemo(() => findCuratedMatch(counts), [counts]);
  const overLimit = totalAtoms > MAX_GENERATED_ATOMS;

  const setElementCount = (symbol: ElementSymbol, rawValue: number) => {
    setError(null);
    setLastWarnings([]);
    const nextVal = Math.max(0, Math.min(MAX_ATOMS_PER_ELEMENT, Math.floor(Number.isFinite(rawValue) ? rawValue : 0)));
    setCounts((prev) => {
      const next = { ...prev };
      if (nextVal === 0) delete next[symbol];
      else next[symbol] = nextVal;
      return next;
    });
  };

  const handleApplyFormula = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastWarnings([]);
    const parsed = parseFormulaInput(formulaText);
    if (parsed.error) {
      setParseFeedback(parsed.error);
      return;
    }
    if (getTotalAtoms(parsed.counts) === 0) {
      setParseFeedback(
        parsed.unknownSymbols.length > 0
          ? `Unsupported element(s): ${parsed.unknownSymbols.join(', ')}`
          : 'Enter a formula like CH2Cl2 or SF6.',
      );
      return;
    }
    setCounts(parsed.counts);
    setParseFeedback(
      parsed.unknownSymbols.length > 0
        ? `Ignored unsupported: ${parsed.unknownSymbols.join(', ')}`
        : null,
    );
  };

  const handleBuild = (save = false) => {
    setError(null);
    if (totalAtoms === 0) {
      setError('Add at least 1 atom first.');
      return;
    }
    if (totalAtoms > MAX_GENERATED_ATOMS) {
      setError(`Keep total atoms at ${MAX_GENERATED_ATOMS} or fewer.`);
      return;
    }
    try {
      const res = generateMoleculeFromCounts(counts);
      setLastWarnings(res.warnings);
      onGenerateMolecule(res.molecule, {
        matchedCurated: res.matchedCurated,
        warnings: res.warnings,
        save,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build structure.');
    }
  };

  return (
    <aside className="fixed top-20 right-6 bottom-20 z-30 w-[min(368px,92vw)] rounded-2xl border border-white/12 bg-[#050505]/92 backdrop-blur-xl flex flex-col overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold tracking-wide text-white">Compose Molecule</span>
          <span className="text-[11px] font-mono text-cyan-300/80 tabular-nums">
            {previewFormula || '—'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close composer"
          className="p-1 text-white/45 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Formula quick input + presets */}
      <div className="px-3.5 pt-3 pb-2.5 space-y-2 border-b border-white/8">
        <form onSubmit={handleApplyFormula} className="flex items-center gap-1.5">
          <input
            type="text"
            value={formulaText}
            onChange={(e) => {
              setFormulaText(e.target.value);
              if (parseFeedback) setParseFeedback(null);
            }}
            placeholder="Type formula, e.g. CH2Cl2, SF4…"
            aria-label="Parse chemical formula"
            className="flex-1 min-w-0 rounded-lg bg-white/[0.04] border border-white/10 focus:border-cyan-400/50 focus:outline-none px-2.5 py-1.5 text-xs font-mono text-white placeholder:text-white/30"
          />
          <button
            type="submit"
            className="rounded-lg border border-white/15 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white/85 whitespace-nowrap cursor-pointer"
          >
            Fill
          </button>
        </form>
        {parseFeedback && (
          <p className="text-[11px] text-amber-300/90 leading-snug">{parseFeedback}</p>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto lab-scroll pb-0.5">
            {PRESET_FORMULAS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setCounts(preset.counts);
                  setError(null);
                  setLastWarnings([]);
                  setParseFeedback(null);
                }}
                className="rounded-md bg-white/[0.05] hover:bg-cyan-400/15 hover:text-cyan-200 px-2 py-0.5 text-[10px] font-mono text-white/65 whitespace-nowrap cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable element count grid */}
      <div className="flex-1 overflow-y-auto lab-scroll px-3.5 py-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wider text-white/40">
            Atoms per Element
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCounts(countsFromMolecule(currentMolecule));
                setError(null);
                setLastWarnings([]);
              }}
              className="text-[10px] text-cyan-300/80 hover:text-cyan-200 cursor-pointer"
            >
              Load {currentMolecule.formula}
            </button>
            <span className="text-white/20">·</span>
            <button
              type="button"
              onClick={() => {
                setCounts({});
                setError(null);
                setLastWarnings([]);
              }}
              className="inline-flex items-center gap-1 text-[10px] text-white/45 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {ELEMENT_LIST.map((el) => {
            const count = counts[el.symbol] || 0;
            const active = count > 0;
            return (
              <div
                key={el.symbol}
                className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 transition-colors ${
                  active
                    ? 'border-cyan-400/45 bg-cyan-400/[0.08]'
                    : 'border-white/8 bg-white/[0.025] hover:border-white/15'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: el.color }}
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-mono font-semibold text-white">{el.symbol}</div>
                    <div className="text-[9px] text-white/40 truncate max-w-[52px]">{el.name}</div>
                  </div>
                </div>

                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setElementCount(el.symbol, count - 1)}
                    disabled={count <= 0}
                    aria-label={`Remove ${el.name} atom`}
                    className="w-5 h-6 flex items-center justify-center rounded-l text-xs font-mono text-white/60 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={MAX_ATOMS_PER_ELEMENT}
                    inputMode="numeric"
                    value={count}
                    onChange={(e) => {
                      const v = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                      setElementCount(el.symbol, Number.isNaN(v) ? 0 : v);
                    }}
                    aria-label={`Number of ${el.name} atoms`}
                    className={`w-7 h-6 bg-transparent text-center text-xs font-mono tabular-nums focus:outline-none focus:bg-white/10 rounded ${
                      active ? 'text-cyan-200 font-semibold' : 'text-white/45'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setElementCount(el.symbol, count + 1)}
                    disabled={count >= MAX_ATOMS_PER_ELEMENT}
                    aria-label={`Add ${el.name} atom`}
                    className="w-5 h-6 flex items-center justify-center rounded-r text-xs font-mono text-white/60 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Status / feedback */}
        {(error || lastWarnings.length > 0) && (
          <div className="space-y-1.5 pt-1">
            {error && (
              <div className="flex items-start gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {lastWarnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200/90 leading-snug"
              >
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer summary + Build CTA */}
      <div className="px-3.5 py-3 border-t border-white/10 space-y-2.5 bg-[#000000]/60">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <div className="flex items-center gap-1.5 text-white/80 min-w-0">
            <span className="text-cyan-300 font-semibold truncate">{previewFormula || 'No atoms'}</span>
            <span className="text-white/25">·</span>
            <span className={overLimit ? 'text-rose-300' : 'text-white/55'}>
              {totalAtoms}/{MAX_GENERATED_ATOMS} atoms
            </span>
          </div>
          <span className="text-white/50 shrink-0">{previewMass.toFixed(2)} u</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          {curatedMatch ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-emerald-200/90 truncate">
                Curated match: <strong className="font-semibold">{curatedMatch.name}</strong>
              </span>
            </>
          ) : totalAtoms > 0 ? (
            <span className="text-white/45 truncate">
              Builds VSEPR + force-field relaxed 3D structure
            </span>
          ) : (
            <span className="text-white/35">Set atom counts above to begin</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={totalAtoms === 0 || overLimit}
            onClick={() => handleBuild(false)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-35 disabled:cursor-not-allowed text-slate-950 py-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Build Structure
          </button>
          <button
            type="button"
            disabled={totalAtoms === 0 || overLimit}
            onClick={() => handleBuild(true)}
            title="Build & save offline"
            aria-label="Build and save offline"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed px-3 py-2 text-white/80 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
