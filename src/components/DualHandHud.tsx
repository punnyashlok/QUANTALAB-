import React, { useEffect, useRef, useState } from 'react';
import { FlipHorizontal2, Loader2, X } from 'lucide-react';
import { DualHandVisionController, type DualHandMetrics } from '../vision/handGestureTracker';
import type { VisionCameraInput } from './QuantumViewport3D';

interface DualHandHudProps {
  active: boolean;
  onClose: () => void;
  visionInputRef: React.MutableRefObject<VisionCameraInput>;
  onLeftAirTap: (x: number, y: number) => void;
}

const EMPTY_METRICS: DualHandMetrics = {
  ready: false,
  loading: false,
  error: null,
  fps: 0,
  handsDetected: 0,
  rightGesture: 'none',
  rightPinchRatio: 1,
  rightOpenRatio: 1,
  leftGesture: 'none',
  leftCursor: null,
  tapPulseAt: 0,
};

export const DualHandHud: React.FC<DualHandHudProps> = ({
  active,
  onClose,
  visionInputRef,
  onLeftAirTap,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<DualHandVisionController | null>(null);
  const airTapRef = useRef(onLeftAirTap);
  airTapRef.current = onLeftAirTap;

  const [mirror, setMirror] = useState(true);
  const [metrics, setMetrics] = useState<DualHandMetrics>(EMPTY_METRICS);
  const [cursor, setCursor] = useState<{ x: number; y: number; active: boolean }>({
    x: 0.5,
    y: 0.5,
    active: false,
  });
  const [pulseVisible, setPulseVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      controllerRef.current?.stop();
      controllerRef.current = null;
      setMetrics(EMPTY_METRICS);
      setCursor({ x: 0.5, y: 0.5, active: false });
      visionInputRef.current = { yawVel: 0, pitchVel: 0, zoomVel: 0, active: false };
      return;
    }

    const video = videoRef.current;
    const overlay = overlayRef.current;
    if (!video || !overlay) return;

    const ctrl = new DualHandVisionController(video, overlay, {
      onZoomVelocity: (zoomVel) => {
        visionInputRef.current = {
          yawVel: 0,
          pitchVel: 0,
          zoomVel,
          active: Math.abs(zoomVel) > 0.01,
        };
      },
      onLeftCursor: (next) => {
        setCursor(next);
      },
      onLeftAirTap: (x, y) => {
        setPulseVisible(true);
        window.setTimeout(() => setPulseVisible(false), 380);
        airTapRef.current(x, y);
      },
      onMetrics: (m) => {
        setMetrics(m);
      },
    });
    ctrl.setMirror(mirror);
    controllerRef.current = ctrl;
    ctrl.start();

    return () => {
      ctrl.stop();
      controllerRef.current = null;
      visionInputRef.current = { yawVel: 0, pitchVel: 0, zoomVel: 0, active: false };
    };
  }, [active]);

  useEffect(() => {
    controllerRef.current?.setMirror(mirror);
  }, [mirror]);

  if (!active) return null;

  const rightLabel =
    metrics.rightGesture === 'pinch-out'
      ? 'Zoom Out'
      : metrics.rightGesture === 'open-in'
      ? 'Zoom In'
      : metrics.rightGesture === 'neutral'
      ? 'Tracking'
      : 'Pinch / Open';

  const leftLabel =
    metrics.leftGesture === 'tap'
      ? 'Selected'
      : metrics.leftGesture === 'hover'
      ? 'Aim Ready'
      : 'Air Tap';

  return (
    <>
      {/* Full-viewport holographic reticle driven by Left index fingertip */}
      {cursor.active && (
        <div
          className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-1/2 transition-[opacity] duration-150"
          style={{
            left: `${(cursor.x * 100).toFixed(2)}vw`,
            top: `${(cursor.y * 100).toFixed(2)}vh`,
          }}
        >
          <div
            className={`w-7 h-7 rounded-full border transition-transform duration-150 flex items-center justify-center ${
              pulseVisible
                ? 'border-white scale-150 bg-violet-400/20'
                : 'border-violet-300/80 scale-100'
            }`}
          >
            <div className={`w-1.5 h-1.5 rounded-full ${pulseVisible ? 'bg-white' : 'bg-violet-300'}`} />
          </div>
        </div>
      )}

      {/* Minimal corner camera preview with glowing skeleton overlay */}
      <div className="fixed bottom-20 left-5 z-40 w-[228px] overflow-hidden rounded-xl border border-white/15 bg-[#000000]/90 shadow-2xl">
        <div className="relative aspect-[4/3] w-full bg-black overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover opacity-75 ${mirror ? '-scale-x-100' : ''}`}
          />
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />

          {/* Top tiny controls */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
            <span className="text-[10px] font-mono tracking-wider text-white/80">
              {metrics.loading ? 'LOADING' : metrics.ready ? `${metrics.fps} FPS` : 'CAMERA'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMirror((v) => !v)}
                aria-label="Flip camera mirror"
                className="rounded-md bg-black/55 hover:bg-black/80 p-1 text-white/75 hover:text-white cursor-pointer"
              >
                <FlipHorizontal2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close hand tracking"
                className="rounded-md bg-black/55 hover:bg-black/80 p-1 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {metrics.loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/55 text-cyan-200 text-[11px]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Starting vision</span>
            </div>
          )}

          {metrics.error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-3 text-center text-[11px] text-amber-200 leading-snug">
              {metrics.error}
            </div>
          )}
        </div>

        {/* Ultra-compact gesture legend (zero verbose prose) */}
        <div className="grid grid-cols-2 divide-x divide-white/10 text-[10px] font-mono tabular-nums px-2 py-2">
          <div className="pr-2">
            <div className="text-cyan-300/80">R · Zoom</div>
            <div className={`mt-0.5 truncate ${metrics.rightGesture === 'pinch-out' || metrics.rightGesture === 'open-in' ? 'text-white' : 'text-slate-400'}`}>
              {rightLabel}
            </div>
          </div>
          <div className="pl-2">
            <div className="text-violet-300/80">L · Select</div>
            <div className={`mt-0.5 truncate ${metrics.leftGesture === 'tap' ? 'text-white' : 'text-slate-400'}`}>
              {leftLabel}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
