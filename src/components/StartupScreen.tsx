import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';

interface StartupScreenProps {
  moleculeCount: number;
  onEnter: () => void;
}

interface OrbitParticle {
  a: number;
  b: number;
  tilt: number;
  angle: number;
  speed: number;
  size: number;
  alpha: number;
  color: string;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({ moleculeCount, onEnter }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  // Keyboard shortcut: press Enter or Space to start
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onEnter]);

  // Subtle ambient quantum orbital field (lightweight 2D canvas, honors reduced motion)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: OrbitParticle[] = [];
    const baseRadius = Math.min(width, height) * 0.34;
    const count = 110;
    for (let i = 0; i < count; i++) {
      const shell = i % 3;
      const spread = 0.72 + (i % 11) * 0.055;
      particles.push({
        a: baseRadius * (shell === 0 ? 0.62 : shell === 1 ? 0.94 : 1.24) * spread,
        b: baseRadius * (shell === 0 ? 0.28 : shell === 1 ? 0.36 : 0.44) * spread,
        tilt: shell === 0 ? -0.42 : shell === 1 ? 0.38 : 0.06,
        angle: (i / count) * Math.PI * 2 + shell * 0.9,
        speed: (shell === 0 ? 0.24 : shell === 1 ? -0.17 : 0.11) * (0.85 + (i % 5) * 0.08),
        size: i % 7 === 0 ? 2.1 : 1.15,
        alpha: i % 5 === 0 ? 0.62 : 0.26,
        color: i % 3 === 2 ? '167, 139, 250' : '56, 189, 248',
      });
    }

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / Math.max(1, width) - 0.5) * 2;
      pointerRef.current.y = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let last = performance.now();
    let smoothX = 0;
    let smoothY = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      smoothX += (pointerRef.current.x - smoothX) * 0.04;
      smoothY += (pointerRef.current.y - smoothY) * 0.04;

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2 + smoothX * -14;
      const cy = height / 2 + smoothY * -10;
      const rBase = Math.min(width, height) * 0.34;

      // Soft optical horizon glow centered behind wordmark
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, rBase * 1.45);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0.11)');
      glow.addColorStop(0.42, 'rgba(99, 102, 241, 0.05)');
      glow.addColorStop(1, 'rgba(3, 5, 9, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Three razor-fine inclined orbital ellipses
      const rings: Array<[number, number, number, string]> = [
        [rBase * 0.92, rBase * 0.31, -0.44 + smoothY * 0.04, 'rgba(56, 189, 248, 0.14)'],
        [rBase * 1.08, rBase * 0.38, 0.42 + smoothX * 0.04, 'rgba(167, 139, 250, 0.12)'],
        [rBase * 0.72, rBase * 0.72, 0, 'rgba(148, 163, 184, 0.06)'],
      ];
      for (const [rx, ry, rot, stroke] of rings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Probability density orbital particles
      for (const p of particles) {
        if (!reducedMotion) {
          p.angle += p.speed * dt;
        }
        const cosT = Math.cos(p.tilt);
        const sinT = Math.sin(p.tilt);
        const lx = Math.cos(p.angle) * p.a;
        const ly = Math.sin(p.angle) * p.b;
        const x = cx + lx * cosT - ly * sinT;
        const y = cy + lx * sinT + ly * cosT;

        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-[#030509] text-slate-100 flex flex-col items-center justify-center overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      />

      {/* Centered ultra-minimal startup hero */}
      <main className="relative z-10 flex flex-col items-center text-center px-6 qv-fade-up">
        {/* Precision geometric quantum mark */}
        <svg
          width="52"
          height="52"
          viewBox="0 0 52 52"
          fill="none"
          aria-hidden="true"
          className="mb-8 text-cyan-300/90"
        >
          <ellipse
            cx="26"
            cy="26"
            rx="21"
            ry="8.5"
            transform="rotate(-30 26 26)"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeOpacity="0.85"
          />
          <ellipse
            cx="26"
            cy="26"
            rx="21"
            ry="8.5"
            transform="rotate(30 26 26)"
            stroke="#A78BFA"
            strokeWidth="1.2"
            strokeOpacity="0.72"
          />
          <ellipse
            cx="26"
            cy="26"
            rx="21"
            ry="8.5"
            transform="rotate(90 26 26)"
            stroke="#E2E8F0"
            strokeWidth="0.9"
            strokeOpacity="0.35"
          />
          <circle cx="26" cy="26" r="2.8" fill="#E0F2FE" />
        </svg>

        <h1
          className="font-semibold tracking-[0.22em] text-white leading-none pl-[0.22em]"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(2.25rem, 6.2vw, 4.75rem)',
          }}
        >
          QUANTUMVERSE
        </h1>

        <p
          className="mt-5 max-w-md text-sm sm:text-base text-white/60 leading-relaxed"
          style={{ textWrap: 'balance' }}
        >
          Interactive quantum physics and molecular research.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-mono text-white/40 tabular-nums">
          <span>{moleculeCount} structures</span>
          <span aria-hidden="true">·</span>
          <span>Local simulation</span>
          <span aria-hidden="true">·</span>
          <span>Dual-hand vision</span>
        </div>

        <button
          type="button"
          onClick={onEnter}
          autoFocus
          className="mt-10 group inline-flex items-center justify-center gap-2.5 rounded-full bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-semibold text-sm px-9 py-3.5 min-h-[46px] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#030509] shadow-[0_0_36px_rgba(34,211,238,0.28)]"
        >
          <span>Enter</span>
          <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>

        <div className="mt-5 text-[11px] font-mono text-white/30">
          Press Enter
        </div>
      </main>
    </div>
  );
};
