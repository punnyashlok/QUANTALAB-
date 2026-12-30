import React from 'react';

interface LoadingScreenProps {
  progress: number; // 0 to 100
  label: string;
  fadingOut: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  label,
  fadingOut,
}) => {
  const clamped = Math.max(0, Math.min(100, progress));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading QUANTUMVERSE: ${Math.round(clamped)}%`}
      className={`fixed inset-0 z-50 bg-[#030509] text-slate-100 flex flex-col items-center justify-center select-none transition-opacity duration-500 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial depth glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(34, 211, 238, 0.085) 0%, rgba(99, 102, 241, 0.03) 34%, rgba(3, 5, 9, 0) 68%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center px-6">
        {/* Precision orbital phase rings loader */}
        <div className="relative w-24 h-24 mb-9 flex items-center justify-center">
          <svg
            width="96"
            height="96"
            viewBox="0 0 96 96"
            fill="none"
            aria-hidden="true"
            className="absolute inset-0"
          >
            <circle
              cx="48"
              cy="48"
              r="42"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="1"
            />
            <g className="qv-spin-slow" style={{ transformOrigin: '48px 48px' }}>
              <ellipse
                cx="48"
                cy="48"
                rx="40"
                ry="16"
                transform="rotate(-28 48 48)"
                stroke="#22D3EE"
                strokeWidth="1.25"
                strokeOpacity="0.9"
              />
              <circle cx="14" cy="65" r="2.2" fill="#67E8F9" />
            </g>
            <g className="qv-spin-reverse" style={{ transformOrigin: '48px 48px' }}>
              <ellipse
                cx="48"
                cy="48"
                rx="40"
                ry="16"
                transform="rotate(34 48 48)"
                stroke="#A78BFA"
                strokeWidth="1.2"
                strokeOpacity="0.72"
              />
              <circle cx="81" cy="70" r="2" fill="#C4B5FD" />
            </g>
            <circle cx="48" cy="48" r="3.4" fill="#E0F2FE" />
          </svg>
        </div>

        <div
          className="text-sm sm:text-base font-semibold tracking-[0.28em] text-white/90 pl-[0.28em]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          QUANTUMVERSE
        </div>

        {/* Hairline compositor-only progress bar */}
        <div className="mt-7 w-64 sm:w-80">
          <div className="h-px w-full bg-white/12 overflow-hidden">
            <div
              className="h-full w-full bg-gradient-to-r from-cyan-400 via-sky-300 to-violet-400 origin-left transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-4 text-[11px] font-mono tabular-nums">
            <span className="text-white/50 truncate">{label}</span>
            <span className="text-white/80 shrink-0">{Math.round(clamped)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
