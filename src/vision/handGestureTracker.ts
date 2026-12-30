import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export type RightHandGesture = 'none' | 'pinch-out' | 'open-in' | 'neutral';
export type LeftHandGesture = 'none' | 'hover' | 'tap';

export interface DualHandMetrics {
  ready: boolean;
  loading: boolean;
  error: string | null;
  fps: number;
  handsDetected: number;
  rightGesture: RightHandGesture;
  rightPinchRatio: number;
  rightOpenRatio: number;
  leftGesture: LeftHandGesture;
  leftCursor: { x: number; y: number } | null; // Normalized [0..1, 0..1] viewport coords
  tapPulseAt: number;
}

export interface DualHandCallbacks {
  onZoomVelocity: (zoomVel: number) => void; // +zoomVel zooms OUT, -zoomVel zooms IN
  onLeftCursor: (cursor: { x: number; y: number; active: boolean }) => void;
  onLeftAirTap: (x: number, y: number) => void;
  onMetrics: (metrics: DualHandMetrics) => void;
}

// MediaPipe 21-landmark bone connections for sleek holographic overlay
const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';

function dist2(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyRightHand(lm: NormalizedLandmark[]): {
  gesture: RightHandGesture;
  pinchRatio: number;
  openRatio: number;
  zoomVel: number;
} {
  const wrist = lm[0];
  const palmSize = Math.max(0.04, dist2(wrist, lm[9]));
  const pinchRatio = dist2(lm[4], lm[8]) / palmSize;

  const tips = [lm[8], lm[12], lm[16], lm[20]];
  const avgTipDist = tips.reduce((sum, tip) => sum + dist2(wrist, tip), 0) / 4;
  const openRatio = avgTipDist / palmSize;

  // Pinch hand -> zoom OUT (+zoomVel)
  if (pinchRatio < 0.44) {
    const strength = Math.max(0.35, Math.min(1.0, (0.44 - pinchRatio) / 0.25 + 0.35));
    return { gesture: 'pinch-out', pinchRatio, openRatio, zoomVel: strength * 1.15 };
  }

  // Open hand -> zoom IN (-zoomVel)
  if (openRatio > 1.66 && pinchRatio > 0.62) {
    const strength = Math.max(0.35, Math.min(1.0, (openRatio - 1.66) / 0.45 + 0.4));
    return { gesture: 'open-in', pinchRatio, openRatio, zoomVel: -strength * 1.1 };
  }

  return { gesture: 'neutral', pinchRatio, openRatio, zoomVel: 0 };
}

export class DualHandVisionController {
  private landmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement;
  private overlay: HTMLCanvasElement;
  private workCanvas: HTMLCanvasElement;
  private workCtx: CanvasRenderingContext2D;
  private overlayCtx: CanvasRenderingContext2D;
  private callbacks: DualHandCallbacks;

  private stream: MediaStream | null = null;
  private rafId = 0;
  private running = false;
  private mirror = true;
  private lastVideoTime = -1;
  private fpsFrames = 0;
  private fpsLast = performance.now();
  private currentFps = 0;

  // Smoothed left-hand cursor + air-tap impulse state
  private smoothX = 0.5;
  private smoothY = 0.5;
  private prevIndexY: number | null = null;
  private prevIndexZ: number | null = null;
  private prevTapPinch = false;
  private lastTapAt = 0;
  private lastTapPulseAt = 0;
  private tapDipPending = false;
  private tapDipStartY = 0;

  constructor(
    video: HTMLVideoElement,
    overlay: HTMLCanvasElement,
    callbacks: DualHandCallbacks,
  ) {
    this.video = video;
    this.overlay = overlay;
    this.overlayCtx = overlay.getContext('2d')!;
    this.workCanvas = document.createElement('canvas');
    this.workCanvas.width = 480;
    this.workCanvas.height = 360;
    this.workCtx = this.workCanvas.getContext('2d')!;
    this.callbacks = callbacks;
  }

  setMirror(mirror: boolean) {
    this.mirror = mirror;
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.callbacks.onMetrics({
      ready: false,
      loading: true,
      error: null,
      fps: 0,
      handsDetected: 0,
      rightGesture: 'none',
      rightPinchRatio: 1,
      rightOpenRatio: 1,
      leftGesture: 'none',
      leftCursor: null,
      tapPulseAt: 0,
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      if (!this.running) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play();

      // Load local client-side MediaPipe HandLandmarker (no API key required)
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      if (!this.running) return;
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.45,
      });
    } catch (err) {
      // Retry CPU delegate if GPU delegate failed on software WebGL
      if (this.running && this.stream && !this.landmarker) {
        try {
          const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.52,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.45,
          });
        } catch (cpuErr) {
          const message =
            cpuErr instanceof Error
              ? cpuErr.message
              : err instanceof Error
              ? err.message
              : 'Camera or hand-tracking model unavailable offline.';
          this.callbacks.onMetrics({
            ready: false,
            loading: false,
            error: message.includes('Permission') || message.includes('NotAllowed')
              ? 'Camera permission denied. Allow camera access and retry.'
              : 'Hand tracking model could not load. Check internet once to cache it.',
            fps: 0,
            handsDetected: 0,
            rightGesture: 'none',
            rightPinchRatio: 1,
            rightOpenRatio: 1,
            leftGesture: 'none',
            leftCursor: null,
            tapPulseAt: 0,
          });
          this.stop();
          return;
        }
      } else {
        const message = err instanceof Error ? err.message : 'Unable to start camera.';
        this.callbacks.onMetrics({
          ready: false,
          loading: false,
          error: message.includes('Permission') || message.includes('NotAllowed')
            ? 'Camera permission denied. Allow camera access and retry.'
            : 'Camera unavailable on this device.',
          fps: 0,
          handsDetected: 0,
          rightGesture: 'none',
          rightPinchRatio: 1,
          rightOpenRatio: 1,
          leftGesture: 'none',
          leftCursor: null,
          tapPulseAt: 0,
        });
        this.stop();
        return;
      }
    }

    if (!this.running) return;
    this.fpsLast = performance.now();
    this.loop();
  }

  private loop = () => {
    if (!this.running) return;

    const now = performance.now();
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;

    if (this.landmarker && vw > 0 && vh > 0 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;

      // Mirror frame onto workCanvas so MediaPipe handedness matches user's real Left/Right hands
      const wc = this.workCanvas;
      if (wc.width !== 480 || wc.height !== Math.round((480 * vh) / vw)) {
        wc.width = 480;
        wc.height = Math.round((480 * vh) / vw);
      }
      this.workCtx.save();
      if (this.mirror) {
        this.workCtx.translate(wc.width, 0);
        this.workCtx.scale(-1, 1);
      }
      this.workCtx.drawImage(this.video, 0, 0, wc.width, wc.height);
      this.workCtx.restore();

      let result;
      try {
        result = this.landmarker.detectForVideo(wc, now);
      } catch {
        result = null;
      }

      // Draw crisp futuristic hand skeleton on preview overlay
      const oc = this.overlay;
      if (oc.width !== wc.width || oc.height !== wc.height) {
        oc.width = wc.width;
        oc.height = wc.height;
      }
      const ctx = this.overlayCtx;
      ctx.clearRect(0, 0, oc.width, oc.height);

      let rightGesture: RightHandGesture = 'none';
      let rightPinchRatio = 1;
      let rightOpenRatio = 1;
      let zoomVel = 0;
      let leftGesture: LeftHandGesture = 'none';
      let leftCursor: { x: number; y: number } | null = null;
      let handsDetected = 0;

      if (result && result.landmarks && result.landmarks.length > 0) {
        handsDetected = result.landmarks.length;

        for (let i = 0; i < result.landmarks.length; i++) {
          const lm = result.landmarks[i];
          const label = result.handednesses?.[i]?.[0]?.categoryName || 'Right';
          // In a mirrored selfie image, MediaPipe's anatomical labels align with user perspective:
          // flip only when mirror is off.
          const isRightHand = this.mirror ? label === 'Right' : label === 'Left';

          // Render minimalist glowing skeleton
          ctx.lineWidth = 2;
          ctx.strokeStyle = isRightHand ? 'rgba(34, 211, 238, 0.85)' : 'rgba(167, 139, 250, 0.85)';
          ctx.beginPath();
          for (const [a, b] of HAND_CONNECTIONS) {
            ctx.moveTo(lm[a].x * oc.width, lm[a].y * oc.height);
            ctx.lineTo(lm[b].x * oc.width, lm[b].y * oc.height);
          }
          ctx.stroke();

          // Highlight key tracking points (thumb tip 4 & index tip 8)
          for (const idx of [4, 8]) {
            ctx.beginPath();
            ctx.arc(lm[idx].x * oc.width, lm[idx].y * oc.height, idx === 8 ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = isRightHand ? '#67E8F9' : '#C4B5FD';
            ctx.fill();
          }

          if (isRightHand) {
            const classified = classifyRightHand(lm);
            rightGesture = classified.gesture;
            rightPinchRatio = classified.pinchRatio;
            rightOpenRatio = classified.openRatio;
            zoomVel = classified.zoomVel;

            // Connect thumb & index with visual pinch gauge
            ctx.beginPath();
            ctx.moveTo(lm[4].x * oc.width, lm[4].y * oc.height);
            ctx.lineTo(lm[8].x * oc.width, lm[8].y * oc.height);
            ctx.lineWidth = classified.gesture === 'pinch-out' ? 3.5 : 1.5;
            ctx.strokeStyle = classified.gesture === 'pinch-out' ? '#FBBF24' : 'rgba(103, 232, 249, 0.5)';
            ctx.stroke();
          } else {
            // Left hand: index tip drives holographic cursor + air-tap selects atom!
            const idxTip = lm[8];
            const wrist = lm[0];
            const palmSize = Math.max(0.04, dist2(wrist, lm[9]));
            const targetX = Math.max(0.02, Math.min(0.98, idxTip.x));
            const targetY = Math.max(0.02, Math.min(0.98, idxTip.y));
            this.smoothX = this.smoothX * 0.62 + targetX * 0.38;
            this.smoothY = this.smoothY * 0.62 + targetY * 0.38;
            leftCursor = { x: this.smoothX, y: this.smoothY };
            leftGesture = 'hover';

            // Air-tap detection: supports BOTH rapid downward/forward finger tap AND quick thumb-index tap
            const dy = this.prevIndexY === null ? 0 : idxTip.y - this.prevIndexY;
            const dz = this.prevIndexZ === null ? 0 : idxTip.z - this.prevIndexZ;
            this.prevIndexY = idxTip.y;
            this.prevIndexZ = idxTip.z;

            if (dy > 0.032 || dz < -0.028) {
              this.tapDipPending = true;
              this.tapDipStartY = idxTip.y;
            }
            const quickAirTap = this.tapDipPending && (dy < -0.014 || idxTip.y - this.tapDipStartY > 0.045);

            const leftPinchRatio = dist2(lm[4], lm[8]) / palmSize;
            const pinchTapEdge = leftPinchRatio < 0.36 && !this.prevTapPinch;
            this.prevTapPinch = leftPinchRatio < 0.42;

            if ((quickAirTap || pinchTapEdge) && now - this.lastTapAt > 560) {
              this.lastTapAt = now;
              this.lastTapPulseAt = now;
              this.tapDipPending = false;
              leftGesture = 'tap';
              this.callbacks.onLeftAirTap(this.smoothX, this.smoothY);

              // Flash tap ripple on overlay
              ctx.beginPath();
              ctx.arc(idxTip.x * oc.width, idxTip.y * oc.height, 14, 0, Math.PI * 2);
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 2.5;
              ctx.stroke();
            }
          }
        }
      } else {
        this.prevIndexY = null;
        this.prevIndexZ = null;
        this.prevTapPinch = false;
        this.tapDipPending = false;
      }

      this.callbacks.onZoomVelocity(zoomVel);
      this.callbacks.onLeftCursor({
        x: this.smoothX,
        y: this.smoothY,
        active: leftCursor !== null,
      });

      this.fpsFrames += 1;
      if (now - this.fpsLast >= 500) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / Math.max(1, now - this.fpsLast));
        this.fpsFrames = 0;
        this.fpsLast = now;
      }

      this.callbacks.onMetrics({
        ready: true,
        loading: false,
        error: null,
        fps: this.currentFps,
        handsDetected,
        rightGesture,
        rightPinchRatio,
        rightOpenRatio,
        leftGesture,
        leftCursor,
        tapPulseAt: this.lastTapPulseAt,
      });
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.callbacks.onZoomVelocity(0);
    this.callbacks.onLeftCursor({ x: 0.5, y: 0.5, active: false });
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close errors
      }
      this.landmarker = null;
    }
  }
}
