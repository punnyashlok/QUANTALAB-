import type { AtomNode, BondEdge, ElementSymbol, MoleculeData } from '../types';
import { computeFormula, estimateDipoleMoment } from '../quantum/molecules';

export interface DetectedVertex {
  id: string;
  x: number; // pixel space (0..width)
  y: number;
  element: ElementSymbol;
  confidence: number; // 0..1
}

export interface DetectedSegment {
  sourceIdx: number;
  targetIdx: number;
  order: 1 | 2 | 3;
  support: number; // 0..1 fraction of dark pixels along edge
}

export interface DiagramExtractionResult {
  width: number;
  height: number;
  vertices: DetectedVertex[];
  segments: DetectedSegment[];
  warnings: string[];
  edgePixelCount: number;
  methodNote: string;
  molecule: MoleculeData;
}

// Pure browser-native 2D skeletal molecular diagram extractor (no network, no AI APIs)
// Pipeline: Grayscale -> Adaptive Threshold -> Grid Block Skeleton Density -> Vertex Clustering -> Connectivity Validation
export function extractDiagramFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  invertLightBg = true,
  thresholdBias = 0.52,
): DiagramExtractionResult {
  const maxDim = 240;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width || 1, sourceCanvas.height || 1));
  const w = Math.max(40, Math.round(sourceCanvas.width * scale));
  const h = Math.max(40, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  // 1. Grayscale conversion & foreground binarization
  const fg = new Uint8Array(w * h);
  let sumLuma = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    sumLuma += (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }
  const avgLuma = sumLuma / (w * h);
  const thresh = invertLightBg
    ? avgLuma * (0.45 + thresholdBias * 0.45)
    : avgLuma + (255 - avgLuma) * (1 - thresholdBias * 0.8);

  let edgePixelCount = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const luma = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    const isInk = invertLightBg ? luma < thresh : luma > thresh;
    if (isInk) {
      fg[i] = 1;
      edgePixelCount += 1;
    }
  }

  // 2. Harris-like corner/junction energy via foreground directional variance on coarse grid
  const rawPts: Array<{ x: number; y: number; score: number }> = [];
  const win = 5;
  const step = 3;
  for (let y = win + 2; y < h - win - 2; y += step) {
    for (let x = win + 2; x < w - win - 2; x += step) {
      if (!fg[y * w + x]) continue;
      // Count foreground pixels in ring around (x, y) to detect line endpoints & junctions
      let hits = 0;
      let gx = 0;
      let gy = 0;
      let transitions = 0;
      let prev = 0;
      const ringOffsets = [
        [-win, 0], [-win, -win], [0, -win], [win, -win],
        [win, 0], [win, win], [0, win], [-win, win],
      ];
      for (let k = 0; k < ringOffsets.length; k++) {
        const [ox, oy] = ringOffsets[k];
        const v = fg[(y + oy) * w + (x + ox)];
        hits += v;
        if (v && !prev) transitions += 1;
        prev = v;
        gx += ox * v;
        gy += oy * v;
      }
      if (fg[(y + ringOffsets[0][1]) * w + (x + ringOffsets[0][0])] && !prev) transitions += 1;

      // Endpoints (1 branch), corners (2 non-collinear branches), junctions (3+ branches)
      const isEndpoint = hits === 1 || transitions === 1;
      const isJunction = transitions >= 3;
      const isCorner = transitions === 2 && Math.hypot(gx, gy) > win * 0.6;
      if (isEndpoint || isJunction || isCorner) {
        const score = isJunction ? 1.0 : isCorner ? 0.85 : 0.72;
        rawPts.push({ x, y, score });
      }
    }
  }

  // 3. Non-maximum spatial clustering (merge points within 16px)
  rawPts.sort((a, b) => b.score - a.score);
  const vertices: DetectedVertex[] = [];
  const clusterRadius = Math.max(12, Math.round(Math.min(w, h) * 0.085));

  for (const pt of rawPts) {
    let merged = false;
    for (const v of vertices) {
      if (Math.hypot(pt.x - v.x, pt.y - v.y) < clusterRadius) {
        v.x = v.x * 0.7 + pt.x * 0.3;
        v.y = v.y * 0.7 + pt.y * 0.3;
        merged = true;
        break;
      }
    }
    if (!merged && vertices.length < 24) {
      vertices.push({
        id: `C${vertices.length + 1}`,
        x: pt.x,
        y: pt.y,
        element: 'C',
        confidence: Number(pt.score.toFixed(2)),
      });
    }
  }

  // 4. Test line segments between vertex pairs for ink support
  const segments: DetectedSegment[] = [];
  const maxBondPx = Math.min(w, h) * 0.52;

  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const a = vertices[i];
      const b = vertices[j];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist < clusterRadius * 0.9 || dist > maxBondPx) continue;

      const samples = Math.max(12, Math.round(dist * 0.8));
      let inkHits = 0;
      for (let s = 2; s < samples - 2; s++) {
        const t = s / samples;
        const sx = Math.round(a.x + (b.x - a.x) * t);
        const sy = Math.round(a.y + (b.y - a.y) * t);
        // Check 3x3 neighborhood around line point
        let hit = false;
        for (let oy = -1; oy <= 1 && !hit; oy++) {
          for (let ox = -1; ox <= 1 && !hit; ox++) {
            const xx = sx + ox;
            const yy = sy + oy;
            if (xx >= 0 && xx < w && yy >= 0 && yy < h && fg[yy * w + xx]) hit = true;
          }
        }
        if (hit) inkHits += 1;
      }
      const support = inkHits / Math.max(1, samples - 4);
      if (support >= 0.58) {
        // Simple parallel-offset test for double bonds
        const nx = -(b.y - a.y) / dist;
        const ny = (b.x - a.x) / dist;
        let parallelHits = 0;
        for (let s = 3; s < samples - 3; s++) {
          const t = s / samples;
          const sx = Math.round(a.x + (b.x - a.x) * t + nx * 4);
          const sy = Math.round(a.y + (b.y - a.y) * t + ny * 4);
          if (sx >= 0 && sx < w && sy >= 0 && sy < h && fg[sy * w + sx]) parallelHits += 1;
        }
        const isDouble = parallelHits / Math.max(1, samples - 6) > 0.45;
        segments.push({
          sourceIdx: i,
          targetIdx: j,
          order: isDouble ? 2 : 1,
          support: Number(support.toFixed(2)),
        });
      }
    }
  }

  // Filter degree > 4 over-connected artifacts keeping strongest support
  const degree = new Array<number>(vertices.length).fill(0);
  segments.sort((a, b) => b.support - a.support);
  const keptSegments: DetectedSegment[] = [];
  for (const seg of segments) {
    if (degree[seg.sourceIdx] < 4 && degree[seg.targetIdx] < 4) {
      keptSegments.push(seg);
      degree[seg.sourceIdx] += 1;
      degree[seg.targetIdx] += 1;
    }
  }

  // Remove isolated orphan points if graph has edges
  const warnings: string[] = [];
  if (vertices.length < 2) {
    warnings.push('Too few structural corners detected. Try stronger line contrast or draw clearly separated bonds.');
  }
  if (keptSegments.length === 0 && vertices.length >= 2) {
    warnings.push('Vertices were found, but no continuous bond lines passed the ink threshold. Adjust threshold slider.');
  }
  warnings.push('Atom elements default to Carbon (C) in pure skeletal extraction. Review and relabel heteroatoms before scientific use.');

  // Convert pixel vertices to Ångström coordinates centered at origin
  const avgDist =
    keptSegments.length > 0
      ? keptSegments.reduce(
          (sum, s) => sum + Math.hypot(vertices[s.targetIdx].x - vertices[s.sourceIdx].x, vertices[s.targetIdx].y - vertices[s.sourceIdx].y),
          0,
        ) / keptSegments.length
      : Math.min(w, h) * 0.25;
  const pxToAng = 1.45 / Math.max(12, avgDist);
  const cx = vertices.length > 0 ? vertices.reduce((s, v) => s + v.x, 0) / vertices.length : w / 2;
  const cy = vertices.length > 0 ? vertices.reduce((s, v) => s + v.y, 0) / vertices.length : h / 2;

  const atoms: AtomNode[] = vertices.map((v, i) => ({
    id: `${v.element}${i + 1}`,
    element: v.element,
    x: Number(((v.x - cx) * pxToAng).toFixed(3)),
    y: Number((-(v.y - cy) * pxToAng).toFixed(3)),
    z: 0,
  }));
  const bonds: BondEdge[] = keptSegments.map((s, i) => ({
    id: `cvb${i + 1}`,
    sourceId: atoms[s.sourceIdx].id,
    targetId: atoms[s.targetIdx].id,
    order: s.order,
  }));

  const molecule: MoleculeData = {
    id: `cv-${Date.now()}`,
    name: 'Extracted 2D Diagram',
    formula: atoms.length ? computeFormula(atoms) : '—',
    description: 'Extracted locally from a 2D molecular sketch/image via edge & junction detection.',
    beginnerSummary: 'Detected molecule skeleton from your image. Review and confirm every atom and bond.',
    studentSummary: `Detected ${atoms.length} vertices and ${bonds.length} edges locally. Relabel heteroatoms and run geometry optimization.`,
    researcherSummary: `Unverified CV extraction (${atoms.length} nodes, ${bonds.length} edges). Manual chemical validation required.`,
    pointGroup: 'C₁',
    dipoleMomentD: estimateDipoleMoment(atoms),
    homoLumoGapEv: 0,
    hybridization: 'Mixed',
    geometryName: 'Extracted 2D',
    idealAngleDeg: null,
    atoms,
    bonds,
    isCustom: true,
    updatedAt: Date.now(),
  };

  return {
    width: w,
    height: h,
    vertices,
    segments: keptSegments,
    warnings,
    edgePixelCount,
    methodNote: 'Local threshold + junction-ring clustering + ray-sampled segment verification',
    molecule,
  };
}
