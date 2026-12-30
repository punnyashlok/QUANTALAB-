export type VisionMode = 'motion' | 'marker';

export interface VisionFrameMetrics {
  active: boolean;
  cx: number; // normalized -1..1
  cy: number; // normalized -1..1
  vx: number; // velocity -1..1
  vy: number; // velocity -1..1
  spread: number; // 0..1 spatial dispersion (proxy for closeness / zoom)
  energy: number; // 0..1 overall motion / marker confidence
  gesture: 'Idle' | 'Orbit' | 'Zoom In' | 'Zoom Out' | 'Excite Pulse';
  fps: number;
}

export class LocalVisionTracker {
  private width = 160;
  private height = 120;
  private offscreen: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private prevLuma: Uint8ClampedArray | null = null;
  private smoothCx = 0;
  private smoothCy = 0;
  private smoothSpread = 0.25;
  private lastExciteAt = 0;
  private lastFrameAt = 0;
  private emaFps = 0;

  constructor() {
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = this.width;
    this.offscreen.height = this.height;
    const ctx = this.offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Unable to initialize 2D canvas context for local computer vision.');
    this.offCtx = ctx;
  }

  public reset(): void {
    this.prevLuma = null;
    this.smoothCx = 0;
    this.smoothCy = 0;
    this.smoothSpread = 0.25;
  }

  public processFrame(
    video: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
    mode: VisionMode,
    sensitivity: number, // 0.3..1.8
    mirror: boolean,
  ): VisionFrameMetrics {
    const now = performance.now();
    if (this.lastFrameAt > 0) {
      const dt = Math.max(1, now - this.lastFrameAt);
      const instFps = 1000 / dt;
      this.emaFps = this.emaFps === 0 ? instFps : this.emaFps * 0.85 + instFps * 0.15;
    }
    this.lastFrameAt = now;

    if (video.readyState < 2 || video.videoWidth === 0) {
      return {
        active: false,
        cx: 0,
        cy: 0,
        vx: 0,
        vy: 0,
        spread: this.smoothSpread,
        energy: 0,
        gesture: 'Idle',
        fps: Math.round(this.emaFps),
      };
    }

    const w = this.width;
    const h = this.height;
    this.offCtx.save();
    if (mirror) {
      this.offCtx.translate(w, 0);
      this.offCtx.scale(-1, 1);
    }
    this.offCtx.drawImage(video, 0, 0, w, h);
    this.offCtx.restore();

    const frame = this.offCtx.getImageData(0, 0, w, h);
    const data = frame.data;
    const curLuma = new Uint8ClampedArray(w * h);

    let sumW = 0;
    let sumX = 0;
    let sumY = 0;
    let activePixels = 0;

    // Threshold tuned by user sensitivity
    const diffThreshold = Math.max(14, Math.round(38 / Math.max(0.3, sensitivity)));
    const brightThreshold = Math.max(165, Math.round(235 - sensitivity * 28));

    const overlay = overlayCanvas ? overlayCanvas.getContext('2d') : null;
    if (overlay && overlayCanvas) {
      if (overlayCanvas.width !== w) overlayCanvas.width = w;
      if (overlayCanvas.height !== h) overlayCanvas.height = h;
      overlay.clearRect(0, 0, w, h);
      // Draw faint dimmed camera feed
      overlay.drawImage(this.offscreen, 0, 0, w, h);
      overlay.fillStyle = 'rgba(9, 14, 24, 0.45)';
      overlay.fillRect(0, 0, w, h);
    }

    const heat = overlay ? overlay.createImageData(w, h) : null;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const p = i * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const luma = (r * 77 + g * 150 + b * 29) >> 8;
        curLuma[i] = luma;

        let weight = 0;
        if (mode === 'motion') {
          if (this.prevLuma) {
            const diff = Math.abs(luma - this.prevLuma[i]);
            if (diff > diffThreshold) {
              weight = (diff - diffThreshold) / 140;
            }
          }
        } else {
          // Track bright pointer or distinct cyan/green marker
          const cyanScore = g * 0.65 + b * 0.65 - r * 0.9;
          if (luma > brightThreshold || cyanScore > 110 / Math.max(0.5, sensitivity)) {
            weight = 1.0;
          }
        }

        if (weight > 0) {
          sumW += weight;
          sumX += x * weight;
          sumY += y * weight;
          activePixels += 1;
          if (heat) {
            heat.data[p] = 56;
            heat.data[p + 1] = 189;
            heat.data[p + 2] = 248;
            heat.data[p + 3] = Math.min(200, Math.round(weight * 190));
          }
        } else if (heat) {
          heat.data[p] = 0;
          heat.data[p + 1] = 0;
          heat.data[p + 2] = 0;
          heat.data[p + 3] = 0;
        }
      }
    }

    this.prevLuma = curLuma;

    const energy = Math.min(1, activePixels / (w * h * 0.16));
    let cx = this.smoothCx;
    let cy = this.smoothCy;
    let vx = 0;
    let vy = 0;
    let spread = this.smoothSpread;
    let gesture: VisionFrameMetrics['gesture'] = 'Idle';

    const minActive = mode === 'motion' ? 35 : 14;
    if (activePixels >= minActive && sumW > 0.01) {
      const rawPx = sumX / sumW;
      const rawPy = sumY / sumW;

      // Second-moment spatial spread (std dev normalized)
      let varSum = 0;
      if (mode === 'motion') {
        const stride = 2;
        let sampleW = 0;
        for (let y = 0; y < h; y += stride) {
          for (let x = 0; x < w; x += stride) {
            const i = y * w + x;
            const p = i * 4;
            if (heat && heat.data[p + 3] > 20) {
              const wt = heat.data[p + 3] / 255;
              const dx = (x - rawPx) / w;
              const dy = (y - rawPy) / h;
              varSum += (dx * dx + dy * dy) * wt;
              sampleW += wt;
            }
          }
        }
        if (sampleW > 0) {
          spread = Math.min(1, Math.sqrt(varSum / sampleW) * 2.4);
        }
      }

      const normX = (rawPx / w) * 2 - 1;
      const normY = (rawPy / h) * 2 - 1;

      const nextCx = this.smoothCx * 0.62 + normX * 0.38;
      const nextCy = this.smoothCy * 0.62 + normY * 0.38;
      vx = Math.max(-1, Math.min(1, (nextCx - this.smoothCx) * 4.5));
      vy = Math.max(-1, Math.min(1, (nextCy - this.smoothCy) * 4.5));
      const dSpread = spread - this.smoothSpread;

      this.smoothCx = nextCx;
      this.smoothCy = nextCy;
      this.smoothSpread = this.smoothSpread * 0.8 + spread * 0.2;
      cx = nextCx;
      cy = nextCy;

      // Detect rapid upward motion burst to excite electron state
      if (mode === 'motion' && vy < -0.26 && energy > 0.2 && now - this.lastExciteAt > 1400) {
        gesture = 'Excite Pulse';
        this.lastExciteAt = now;
      } else if (Math.abs(dSpread) > 0.08 && energy > 0.28) {
        gesture = dSpread > 0 ? 'Zoom In' : 'Zoom Out';
      } else {
        gesture = 'Orbit';
      }
    }

    if (overlay && heat) {
      // Composite mask heatmap softly via temporary canvas so we keep camera image visible
      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tctx = tmp.getContext('2d');
      if (tctx) {
        tctx.putImageData(heat, 0, 0);
        overlay.drawImage(tmp, 0, 0);
      }

      // Draw reticle & velocity vector
      const px = ((cx + 1) / 2) * w;
      const py = ((cy + 1) / 2) * h;

      overlay.strokeStyle = gesture === 'Excite Pulse' ? '#F59E0B' : energy > 0.04 ? '#38BDF8' : 'rgba(148,163,184,0.4)';
      overlay.lineWidth = 1.5;
      overlay.beginPath();
      overlay.arc(px, py, Math.max(7, spread * 34), 0, Math.PI * 2);
      overlay.stroke();

      overlay.beginPath();
      overlay.moveTo(px - 6, py);
      overlay.lineTo(px + 6, py);
      overlay.moveTo(px, py - 6);
      overlay.lineTo(px, py + 6);
      overlay.stroke();

      if (Math.hypot(vx, vy) > 0.03) {
        overlay.strokeStyle = '#E0F2FE';
        overlay.beginPath();
        overlay.moveTo(px, py);
        overlay.lineTo(px + vx * 36, py + vy * 36);
        overlay.stroke();
      }
    }

    return {
      active: activePixels >= minActive,
      cx,
      cy,
      vx,
      vy,
      spread: this.smoothSpread,
      energy,
      gesture,
      fps: Math.round(this.emaFps),
    };
  }
}
