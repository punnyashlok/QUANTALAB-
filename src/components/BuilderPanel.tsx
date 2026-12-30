import React from 'react';
import { Download, Link2, MousePointer2, Move3d, PlusCircle, Save, Sparkles, Trash2 } from 'lucide-react';
import type { AtomNode, BuilderTool, ElementSymbol, MoleculeData } from '../types';
import { ELEMENT_LIST, ELEMENTS } from '../quantum/elements';

interface BuilderPanelProps {
  molecule: MoleculeData;
  activeTool: BuilderTool;
  selectedElement: ElementSymbol;
  selectedAtomId: string | null;
  bondSourceAtomId: string | null;
  bondOrder: 1 | 2 | 3;
  lastOptimizeSummary: string | null;
  onToolChange: (tool: BuilderTool) => void;
  onElementChange: (el: ElementSymbol) => void;
  onBondOrderChange: (order: 1 | 2 | 3) => void;
  onNudgeAtom: (atomId: string, dx: number, dy: number, dz: number) => void;
  onDeleteAtom: (atomId: string) => void;
  onOptimize: () => void;
  onSaveLocal: () => void;
  onExportXYZ: () => void;
  onExportJSON: () => void;
  onExportPDB?: () => void;
  onExportMOL?: () => void;
}

export const BuilderPanel: React.FC<BuilderPanelProps> = ({
  molecule,
  activeTool,
  selectedElement,
  selectedAtomId,
  bondSourceAtomId,
  bondOrder,
  lastOptimizeSummary,
  onToolChange,
  onElementChange,
  onBondOrderChange,
  onNudgeAtom,
  onDeleteAtom,
  onOptimize,
  onSaveLocal,
  onExportXYZ,
  onExportJSON,
  onExportPDB,
  onExportMOL,
}) => {
  const selectedAtom: AtomNode | undefined = molecule.atoms.find((a) => a.id === selectedAtomId);
  const selectedBonds = selectedAtom
    ? molecule.bonds.filter((b) => b.sourceId === selectedAtom.id || b.targetId === selectedAtom.id)
    : [];

  return (
    <div className="space-y-4">
      {/* Tool mode selector */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-300">Modeling Tool</span>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0B111E] border border-slate-800">
          <button
            type="button"
            onClick={() => onToolChange('select')}
            className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              activeTool === 'select' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Select
          </button>
          <button
            type="button"
            onClick={() => onToolChange('add-atom')}
            className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              activeTool === 'add-atom' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add
          </button>
          <button
            type="button"
            onClick={() => onToolChange('bond')}
            className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              activeTool === 'bond' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Bond
          </button>
        </div>
        <p className="text-[11px] text-slate-400">
          {activeTool === 'select' && 'Click any atom in 3D to inspect or reposition it.'}
          {activeTool === 'add-atom' && `Click empty space in the 3D view to place ${ELEMENTS[selectedElement].name} (${selectedElement}).`}
          {activeTool === 'bond' &&
            (bondSourceAtomId
              ? `Now click a second atom to bond with ${bondSourceAtomId} (order ${bondOrder}).`
              : 'Click two atoms sequentially to create or update a bond.')}
        </p>
      </div>

      {/* Element Palette */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-300">Active Element</span>
        <div className="grid grid-cols-3 gap-1.5">
          {ELEMENT_LIST.map((el) => (
            <button
              key={el.symbol}
              type="button"
              onClick={() => onElementChange(el.symbol)}
              className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                selectedElement === el.symbol
                  ? 'border-sky-400/70 bg-sky-500/10 text-white'
                  : 'border-slate-800 bg-[#0B111E] text-slate-300 hover:border-slate-600'
              }`}
            >
              <span
                className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                style={{ backgroundColor: el.color }}
              />
              <span className="text-xs font-mono font-medium">{el.symbol}</span>
              <span className="text-[11px] text-slate-500 tabular-nums ml-auto">{el.atomicNumber}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bond Order */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-300">Bond Order</span>
        <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111E] border border-slate-800">
          {([1, 2, 3] as const).map((ord) => (
            <button
              key={ord}
              type="button"
              onClick={() => onBondOrderChange(ord)}
              className={`rounded px-2.5 py-1 text-xs font-mono cursor-pointer transition-colors ${
                bondOrder === ord ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {ord === 1 ? 'Single' : ord === 2 ? 'Double' : 'Triple'}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Atom Inspector */}
      {selectedAtom && (
        <div className="rounded-md bg-[#0B111E] border border-slate-800 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Move3d className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-semibold text-slate-100">
                {selectedAtom.id} · {ELEMENTS[selectedAtom.element].name}
              </span>
            </div>
            <button
              type="button"
              disabled={molecule.atoms.length <= 1}
              onClick={() => onDeleteAtom(selectedAtom.id)}
              title="Delete atom"
              className="p-1 text-slate-400 hover:text-rose-400 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            ({selectedAtom.x.toFixed(2)}, {selectedAtom.y.toFixed(2)}, {selectedAtom.z.toFixed(2)}) Å · {selectedBonds.length} bond{selectedBonds.length === 1 ? '' : 's'}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <div key={axis} className="flex items-center justify-between rounded bg-[#101725] border border-slate-800 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() =>
                    onNudgeAtom(
                      selectedAtom.id,
                      axis === 'x' ? -0.15 : 0,
                      axis === 'y' ? -0.15 : 0,
                      axis === 'z' ? -0.15 : 0,
                    )
                  }
                  className="text-xs font-mono text-slate-300 hover:text-white px-1 cursor-pointer"
                  aria-label={`Decrease ${axis}`}
                >
                  −
                </button>
                <span className="text-[11px] font-mono uppercase text-slate-400">{axis}</span>
                <button
                  type="button"
                  onClick={() =>
                    onNudgeAtom(
                      selectedAtom.id,
                      axis === 'x' ? 0.15 : 0,
                      axis === 'y' ? 0.15 : 0,
                      axis === 'z' ? 0.15 : 0,
                    )
                  }
                  className="text-xs font-mono text-slate-300 hover:text-white px-1 cursor-pointer"
                  aria-label={`Increase ${axis}`}
                >
                  +
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Geometry Optimizer */}
      <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onOptimize}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-sky-500 text-slate-950 hover:bg-sky-400 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Optimize Geometry (Local Force Field)
        </button>
        {lastOptimizeSummary && (
          <p className="text-[11px] font-mono text-emerald-300/90 tabular-nums">{lastOptimizeSummary}</p>
        )}
      </div>

      {/* Save / Export */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onSaveLocal}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#0B111E] hover:bg-slate-800 px-2 py-1.5 text-xs text-slate-200 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          Save Project Offline (IndexedDB)
        </button>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onExportXYZ}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-[#0B111E] hover:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            XYZ
          </button>
          <button
            type="button"
            onClick={onExportJSON}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-[#0B111E] hover:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            JSON
          </button>
          {onExportPDB && (
            <button
              type="button"
              onClick={onExportPDB}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-[#0B111E] hover:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              PDB
            </button>
          )}
          {onExportMOL && (
            <button
              type="button"
              onClick={onExportMOL}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-[#0B111E] hover:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              MOL
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
