import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, FlipHorizontal2 } from 'lucide-react';
import { LocalVisionTracker, type VisionFrameMetrics, type VisionMode } from '../vision/visionTracker';
import type { VisionCameraInput } from './QuantumViewport3D';

interface VisionControlPanelProps {
  visionInputRef: React.MutableRefObject<VisionCameraInput>;
  onTriggerExcite: () => void;
}

export const VisionControlPanel: React.FC<VisionControlPanelProps> = ({
  visionInputRef,
  onTriggerExcite,
}) => {
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<VisionMode>('motion');
  const [sensitivity, setSensitivity] = useState(1.0);
  const [mirror, setMirror] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<VisionFrameMetrics>({
    active: false,
    cx: 0,
    cy: 0,
    vx: 0,
    vy: 0,
    spread: 0.25,
    energy: 0,
    gesture: 'Idle',
    fps: 0,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef<LocalVisionTracker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const settingsRef = useRef({ mode, sensitivity, mirror, onTriggerExcite });
  settingsRef.current = { mode, sensitivity, mirror, onTriggerExcite };

  useEffect(() => {
    if (!enabled) {
      visionInputRef.current = { yawVel: 0, pitchVel: 0, zoomVel: 0, active: false };
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastUiUpdate = 0;
    let prevSpread = 0.25;

    const startCamera = async () => {
      setErrorMsg(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('This browser does not expose camera access for local computer vision.');
        setEnabled(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (!trackerRef.current) trackerRef.current = new LocalVisionTracker();
        trackerRef.current.reset();

        const loop = (now: number) => {
          if (cancelled) return;
          const video = videoRef.current;
          const tracker = trackerRef.current;
          if (video && tracker) {
            const s = settingsRef.current;
            const m = tracker.processFrame(video, overlayRef.current, s.mode, s.sensitivity, s.mirror);
            const zoomVel =
              m.active && m.energy > 0.25 && Math.abs(m.spread - prevSpread) > 0.04
                ? -(m.spread - prevSpread) * 9.0
                : 0;
            prevSpread = prevSpread * 0.78 + m.spread * 0.22;

            visionInputRef.current = {
              active: m.active,
              yawVel: m.active ? m.cx * 1.35 * s.sensitivity : 0,
              pitchVel: m.active ? m.cy * 1.15 * s.sensitivity : 0,
              zoomVel,
            };

            if (m.gesture === 'Excite Pulse') {
              s.onTriggerExcite();
            }

            if (now - lastUiUpdate > 140) {
              lastUiUpdate = now;
              setMetrics(m);
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Camera permission was declined.';
        setErrorMsg(`Camera unavailable: ${message}`);
        setEnabled(false);
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      visionInputRef.current = { yawVel: 0, pitchVel: 0, zoomVel: 0, active: false };
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [enabled, visionInputRef]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Local Computer Vision</h3>
          <p className="text-xs text-slate-400">On-device optical tracking. No video leaves your browser.</p>
        </div>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            enabled
              ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30'
              : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
          }`}
        >
          {enabled ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
          {enabled ? 'Stop Camera' : 'Start Camera'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-md bg-rose-950/50 border border-rose-800/60 px-3 py-2 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Hidden video element feeding local pixel processor */}
      <video ref={videoRef} playsInline muted className="hidden" />

      {/* Annotated CV output viewport */}
      <div className="relative rounded-md overflow-hidden border border-slate-800 bg-[#0A0A0A] aspect-[4/3] flex items-center justify-center">
        <canvas
          ref={overlayRef}
          className={`w-full h-full object-cover ${enabled ? 'block' : 'hidden'}`}
        />
        {!enabled && (
          <div className="px-4 text-center space-y-1.5">
            <Camera className="w-6 h-6 mx-auto text-slate-600" />
            <p className="text-xs text-slate-400">
              Enable your camera to orbit the 3D molecule with hand movement or trigger an electron jump with an upward wave.
            </p>
          </div>
        )}
        {enabled && (
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-mono bg-[#000000]/85 border border-slate-700/70 rounded px-2 py-1 text-slate-200 tabular-nums">
            <span>{metrics.gesture}</span>
            <span className="text-slate-400">{metrics.fps} fps · {Math.round(metrics.energy * 100)}% energy</span>
          </div>
        )}
      </div>

      {/* Mode & controls */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1 p-1 rounded-md bg-[#0A0A0A] border border-slate-800">
          <button
            type="button"
            onClick={() => setMode('motion')}
            className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              mode === 'motion' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Hand Motion
          </button>
          <button
            type="button"
            onClick={() => setMode('marker')}
            className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              mode === 'marker' ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Bright Marker
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="cv-sens" className="text-xs text-slate-400 whitespace-nowrap">
            Sensitivity
          </label>
          <input
            id="cv-sens"
            type="range"
            min={0.4}
            max={1.8}
            step={0.1}
            value={sensitivity}
            onChange={(e) => setSensitivity(Number(e.target.value))}
            className="lab-slider flex-1"
          />
          <span className="text-xs font-mono text-slate-200 w-9 text-right tabular-nums">
            {sensitivity.toFixed(1)}×
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMirror((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
        >
          <FlipHorizontal2 className="w-3.5 h-3.5" />
          Mirror camera feed: {mirror ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
};
