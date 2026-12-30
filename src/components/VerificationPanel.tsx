import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { LearningMode, VerificationReport } from '../types';

interface VerificationPanelProps {
  report: VerificationReport;
  mode: LearningMode;
  onOptimize: () => void;
}

export const VerificationPanel: React.FC<VerificationPanelProps> = ({
  report,
  mode,
  onOptimize,
}) => {
  const statusIcon =
    report.overallStatus === 'verified' ? (
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
    ) : report.overallStatus === 'warning' ? (
      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
    ) : (
      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
    );

  const summaryLabel =
    report.overallStatus === 'verified'
      ? 'Verified Accurate'
      : report.overallStatus === 'warning'
      ? 'Review Warnings'
      : 'Constraint Violation';

  const summaryTone =
    report.overallStatus === 'verified'
      ? 'text-emerald-300'
      : report.overallStatus === 'warning'
      ? 'text-amber-300'
      : 'text-rose-300';

  return (
    <div className="space-y-3">
      <div className="rounded-md bg-[#0A0A0A] border border-slate-800 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {statusIcon}
            <span className={`text-sm font-semibold truncate ${summaryTone}`}>{summaryLabel}</span>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
            {report.passCount}/{report.checks.length} pass
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
          <span>∫|ψ|²dV = {report.normalizationIntegral.toFixed(4)}</span>
          <span aria-hidden="true">·</span>
          <span>{report.stericClashes} clash{report.stericClashes === 1 ? '' : 'es'}</span>
        </div>

        {report.overallStatus !== 'verified' && (
          <button
            type="button"
            onClick={onOptimize}
            className="w-full mt-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
          >
            Auto-Relax Geometry
          </button>
        )}
      </div>

      <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
        {report.checks.map((check) => {
          const text =
            mode === 'beginner'
              ? check.beginnerText
              : mode === 'student'
              ? check.studentText
              : check.researcherText;

          return (
            <div key={check.id} className="py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {check.status === 'pass' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : check.status === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  )}
                  <span className="text-xs font-medium text-slate-200 truncate">{check.title}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0 uppercase">
                  {check.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed pl-5">{text}</p>
              {mode !== 'beginner' && (
                <div className="pl-5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                  <span>Measured: {check.measured}</span>
                  <span>Expected: {check.expected}</span>
                  {check.residual && mode === 'researcher' && (
                    <span className="text-sky-400/85">{check.residual}</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
