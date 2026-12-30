import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Eraser, ScanLine, Upload } from 'lucide-react';
import { extractDiagramFromCanvas, type DiagramExtractionResult } from '../vision/diagramExtractor';
import type { ElementSymbol, MoleculeData } from '../types';

interface DiagramExtractorPanelProps {
  onImportMolecule: (mol: MoleculeData) => void;
}

const EDIT_ELEMENTS: ElementSymbol[] = ['C', 'N', 'O', 'H', 'F', 'S', 'P', 'Cl'];

export const DiagramExtractorPanel: React.FC<DiagramExtractorPanelProps> = ({
  onImportMolecule,
}) => {
  const sketchRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);

  const [invertLightBg, setInvertLightBg] = useState(true);
  const [thresholdBias, setThresholdBias] = useState(0.54);
  const [result, setResult] = useState<DiagramExtractionResult | null>(null);
  const [hasSketch, setHasSketch] = useState(false);

  // Initialize crisp white drawing surface with optional quick Benzene demo helper
  const clearCanvas = () => {
    const c = sketchRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    setResult(null);
    setHasSketch(false);
    setInvertLightBg(true);
  };

  useEffect(() => {
    clearCanvas();
  }, []);

  const drawDemoHexagon = () => {
    const c = sketchRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    const cx = c.width / 2;
    const cy = c.height / 2;
    const r = 62;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    // Alternating double bonds inside ring
    ctx.lineWidth = 2.5;
    for (const i of [0, 2, 4]) {
      const a1 = (i * Math.PI) / 3 - Math.PI / 2;
      const a2 = ((i + 1) * Math.PI) / 3 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a1) * (r - 10), cy + Math.sin(a1) * (r - 10));
      ctx.lineTo(cx + Math.cos(a2) * (r - 10), cy + Math.sin(a2) * (r - 10));
      ctx.stroke();
    }
    setInvertLightBg(true);
    setHasSketch(true);
    runAnalysis();
  };

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sketchRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sketchRef.current;
    if (!c) return;
    drawingRef.current = true;
    const ctx = c.getContext('2d')!;
    const p = getPos(e);
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    setHasSketch(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !sketchRef.current) return;
    const ctx = sketchRef.current.getContext('2d')!;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !sketchRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = sketchRef.current!;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      const scale = Math.min(c.width / img.width, c.height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      setHasSketch(true);
      runAnalysis();
    };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  };

  const runAnalysis = () => {
    const c = sketchRef.current;
    if (!c) return;
    const extracted = extractDiagramFromCanvas(c, invertLightBg, thresholdBias);
    setResult(extracted);
    drawOverlay(extracted);
  };

  const drawOverlay = (extracted: DiagramExtractionResult) => {
    const ov = overlayRef.current;
    if (!ov) return;
    ov.width = extracted.width;
    ov.height = extracted.height;
    const ctx = ov.getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, ov.width, ov.height);

    // Draw detected bond segments
    for (const seg of extracted.segments) {
      const a = extracted.vertices[seg.sourceIdx];
      const b = extracted.vertices[seg.targetIdx];
      if (!a || !b) continue;
      ctx.strokeStyle = seg.order === 2 ? '#F59E0B' : '#38BDF8';
      ctx.lineWidth = seg.order === 2 ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Draw detected vertices
    for (const v of extracted.vertices) {
      ctx.fillStyle = v.element === 'C' ? '#E2E8F0' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 9px IBM Plex Mono, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(v.element, v.x + 6, v.y + 3);
    }
  };

  const relabelVertex = (idx: number, element: ElementSymbol) => {
    if (!result) return;
    const nextVerts = result.vertices.map((v, i) => (i === idx ? { ...v, element, id: `${element}${i + 1}` } : v));
    const nextAtoms = result.molecule.atoms.map((a, i) => (i === idx ? { ...a, element, id: `${element}${i + 1}` } : a));
    const nextBonds = result.molecule.bonds.map((b, i) => {
      const s = result.segments[i];
      return { ...b, sourceId: nextAtoms[s.sourceIdx].id, targetId: nextAtoms[s.targetIdx].id };
    });
    const updated: DiagramExtractionResult = {
      ...result,
      vertices: nextVerts,
      molecule: { ...result.molecule, atoms: nextAtoms, bonds: nextBonds },
    };
    setResult(updated);
    drawOverlay(updated);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">2D Diagram Extractor</h3>
          <p className="text-xs text-slate-400">
            Sketch a skeletal structure or upload a diagram to extract an editable 3D graph locally.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={drawDemoHexagon}
            className="rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
          >
            Load Sample Ring
          </button>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#0A0A0A] hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Image
          </button>
          <button
            type="button"
            onClick={clearCanvas}
            aria-label="Clear sketch pad"
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0A0A] hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-mono text-slate-400">Input Canvas (draw lines or upload)</span>
          <canvas
            ref={sketchRef}
            width={280}
            height={210}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            className="w-full aspect-[4/3] rounded-md border border-slate-700 bg-white cursor-crosshair touch-none"
          />
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-mono text-slate-400">Detected Graph Overlay</span>
          <div className="relative aspect-[4/3] rounded-md border border-slate-800 bg-[#000000] overflow-hidden flex items-center justify-center">
            <canvas ref={overlayRef} className={`w-full h-full object-contain ${result ? 'block' : 'hidden'}`} />
            {!result && (
              <div className="text-center px-4 text-xs text-slate-500 space-y-1">
                <Camera className="w-5 h-5 mx-auto opacity-60" />
                <p>Draw or load a diagram, then run extraction.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-md bg-[#0A0A0A] border border-slate-800 p-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <span className="text-xs text-slate-400 whitespace-nowrap">Threshold</span>
          <input
            type="range"
            min={0.2}
            max={0.9}
            step={0.05}
            value={thresholdBias}
            onChange={(e) => setThresholdBias(Number(e.target.value))}
            className="lab-slider flex-1"
          />
          <span className="text-xs font-mono text-slate-300 tabular-nums w-8">{thresholdBias.toFixed(2)}</span>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={invertLightBg}
            onChange={(e) => setInvertLightBg(e.target.checked)}
            className="accent-sky-400"
          />
          Dark ink on light bg
        </label>
        <button
          type="button"
          disabled={!hasSketch}
          onClick={runAnalysis}
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <ScanLine className="w-3.5 h-3.5" />
          Extract Structure
        </button>
      </div>

      {/* Verification & Manual Relabeling */}
      {result && (
        <div className="rounded-md bg-[#0A0A0A] border border-slate-800 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-200">
              {result.vertices.length} vertices · {result.segments.length} bonds detected
            </span>
            <span className="font-mono text-slate-400 tabular-nums">{result.methodNote}</span>
          </div>

          {result.warnings.length > 0 && (
            <ul className="space-y-1 text-xs text-amber-300/90 list-disc pl-4">
              {result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          {result.vertices.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto lab-scroll">
              {result.vertices.map((v, i) => (
                <div
                  key={v.id}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#141414] px-1.5 py-0.5 text-[11px] font-mono"
                >
                  <span className="text-slate-400">#{i + 1}</span>
                  <select
                    aria-label={`Element for vertex ${i + 1}`}
                    value={v.element}
                    onChange={(e) => relabelVertex(i, e.target.value as ElementSymbol)}
                    className="bg-transparent text-sky-300 focus:outline-none cursor-pointer"
                  >
                    {EDIT_ELEMENTS.map((el) => (
                      <option key={el} value={el} className="bg-[#141414] text-slate-100">
                        {el}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={result.molecule.atoms.length === 0}
            onClick={() => onImportMolecule(result.molecule)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Confirm &amp; Open in 3D Editor
          </button>
        </div>
      )}
    </div>
  );
};
