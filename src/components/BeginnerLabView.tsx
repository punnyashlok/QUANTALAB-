import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { GLOSSARY_TERMS } from '../quantum/constants';
import { CATEGORY_LABELS, PERIODIC_ELEMENTS, type PeriodicElement } from '../quantum/periodicData';
import type { LearningProgressRecord } from '../storage/indexedDb';

interface BeginnerLabViewProps {
  progress: LearningProgressRecord;
  onSaveProgress: (next: LearningProgressRecord) => void;
  onOpenOrbitalIn3D: (n: number, l: number, m: number) => void;
}

const QUIZ_QUESTIONS = [
  {
    id: 'q1',
    prompt: 'How do modern quantum physics models describe where an electron lives around an atom?',
    options: [
      'A fuzzy 3D probability cloud called an orbital',
      'A solid metal wire ring like a planet track',
      'A fixed dot glued to the proton',
    ],
    answerIdx: 0,
    explanation: 'Electrons behave like matter waves, so nature only gives the probability density |ψ|² of detecting them in a region.',
  },
  {
    id: 'q2',
    prompt: 'What happens when an electron drops from a higher energy step (n=3) to a lower step (n=2)?',
    options: [
      'The atom disappears',
      'It emits a photon of light equal to the energy difference',
      'It gains an extra proton',
    ],
    answerIdx: 1,
    explanation: 'Energy conservation requires ΔE = hc/λ: the hydrogen n=3→2 drop emits red Balmer-α light near 656 nm.',
  },
  {
    id: 'q3',
    prompt: 'Which hydrogen energy level is the lowest (ground state)?',
    options: ['n = 0', 'n = 1 (−13.6 eV)', 'n = 5 (−0.54 eV)'],
    answerIdx: 1,
    explanation: 'The principal quantum number starts at n = 1, giving the tightest bound state E₁ = −13.606 eV.',
  },
  {
    id: 'q4',
    prompt: 'Why is a water molecule (H₂O) bent at 104.45° instead of straight?',
    options: [
      'Two lone electron pairs on oxygen push the hydrogens closer together',
      'Gravity pulls the hydrogens downward',
      'Hydrogen atoms attract each other strongly',
    ],
    answerIdx: 0,
    explanation: 'Oxygen’s two non-bonding lone pairs occupy more angular space than bonding pairs, bending the angle below 109.47°.',
  },
];

export const BeginnerLabView: React.FC<BeginnerLabViewProps> = ({
  progress,
  onSaveProgress,
  onOpenOrbitalIn3D,
}) => {
  const [selectedEl, setSelectedEl] = useState<PeriodicElement>(PERIODIC_ELEMENTS[0]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const markLesson = (lessonId: string) => {
    if (progress.completedLessons.includes(lessonId)) return;
    onSaveProgress({
      ...progress,
      completedLessons: [...progress.completedLessons, lessonId],
      updatedAt: Date.now(),
    });
  };

  const answerQuiz = (qId: string, idx: number, correct: boolean) => {
    setQuizAnswers((prev) => ({ ...prev, [qId]: idx }));
    onSaveProgress({
      ...progress,
      quizScores: { ...progress.quizScores, [qId]: correct ? 1 : 0 },
      updatedAt: Date.now(),
    });
  };

  const correctTotal = Object.values(progress.quizScores).filter((v) => v === 1).length;

  return (
    <div className="h-full overflow-y-auto lab-scroll p-5 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-white tracking-tight">
            Beginner Quantum Lab
          </h1>
          <p className="text-xs md:text-sm text-slate-400 mt-0.5">
            Plain-language explanations with real physics constants — no formulas required to explore.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-300 tabular-nums">
          Progress: {progress.completedLessons.length}/3 lessons · {correctTotal}/{QUIZ_QUESTIONS.length} quiz
        </div>
      </div>

      {/* Step 1: Guided Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            id: 'cloud',
            title: '1. Electron Clouds',
            body: 'Electrons do not orbit like planets on flat tracks. Instead, they fill fuzzy 3D probability clouds where bright regions show where they are most likely to appear.',
            actionLabel: 'View 2p Cloud in 3D',
            onAction: () => {
              markLesson('cloud');
              onOpenOrbitalIn3D(2, 1, 0);
            },
          },
          {
            id: 'steps',
            title: '2. Energy Steps',
            body: 'Think of an atom like a staircase with fixed steps. An electron can stand on step 1, 2, or 3 — never in between. Changing steps absorbs or releases exact colors of light.',
            actionLabel: 'Explore 3d State in 3D',
            onAction: () => {
              markLesson('steps');
              onOpenOrbitalIn3D(3, 2, 0);
            },
          },
          {
            id: 'bonds',
            title: '3. Sharing Electrons',
            body: 'Atoms join into molecules by sharing outer electrons. Water bends into a V-shape while benzene links six carbons into a balanced flat ring.',
            actionLabel: 'Explore 1s Core in 3D',
            onAction: () => {
              markLesson('bonds');
              onOpenOrbitalIn3D(1, 0, 0);
            },
          },
        ].map((card) => {
          const done = progress.completedLessons.includes(card.id);
          return (
            <div key={card.id} className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">{card.title}</h2>
                {done && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed flex-1">{card.body}</p>
              <button
                type="button"
                onClick={card.onAction}
                className="w-full rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 py-1.5 text-xs font-medium text-sky-200 cursor-pointer"
              >
                {card.actionLabel}
              </button>
            </div>
          );
        })}
      </div>

      {/* Step 2: Interactive Periodic Table */}
      <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Interactive Periodic Table (Key Elements)</h2>
          <span className="text-xs font-mono text-slate-400">Click any element to inspect shells</span>
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-1.5">
          {PERIODIC_ELEMENTS.map((el) => {
            const cat = CATEGORY_LABELS[el.category];
            const active = selectedEl.z === el.z;
            return (
              <button
                key={el.z}
                type="button"
                onClick={() => setSelectedEl(el)}
                className={`rounded border p-1.5 text-left transition-colors cursor-pointer ${cat.tint} ${
                  active ? 'ring-1 ring-sky-400 text-white' : 'text-slate-200 hover:brightness-125'
                }`}
              >
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">{el.z}</div>
                <div className="text-sm font-semibold font-mono leading-tight">{el.symbol}</div>
              </button>
            );
          })}
        </div>
        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-white">
              {selectedEl.name} ({selectedEl.symbol}) · Atomic #{selectedEl.z}
            </div>
            <div className="text-slate-400 font-mono">
              Config: {selectedEl.config} · Shells: [{selectedEl.shells.join(', ')}] · Ionization: {selectedEl.ionizationEv.toFixed(2)} eV
            </div>
          </div>
          <div className="text-slate-400 font-mono tabular-nums">
            Mass {selectedEl.mass} u · EN {selectedEl.electronegativity ?? '—'}
          </div>
        </div>
      </div>

      {/* Step 3: Quiz & Glossary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Quick Concept Check</h2>
          <div className="space-y-3">
            {QUIZ_QUESTIONS.map((q) => {
              const picked = quizAnswers[q.id];
              const isCorrect = picked === q.answerIdx;
              return (
                <div key={q.id} className="space-y-1.5 pb-3 border-b border-slate-800/70 last:border-b-0 last:pb-0">
                  <p className="text-xs font-medium text-slate-200">{q.prompt}</p>
                  <div className="space-y-1">
                    {q.options.map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => answerQuiz(q.id, idx, idx === q.answerIdx)}
                        className={`w-full text-left rounded border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                          picked === idx
                            ? idx === q.answerIdx
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                              : 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                            : 'border-slate-800 bg-[#101725] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {picked !== undefined && (
                    <p className={`text-[11px] ${isCorrect ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0B111E] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Plain-Language Glossary</h2>
          <div className="divide-y divide-slate-800/80">
            {GLOSSARY_TERMS.map((g) => (
              <div key={g.term} className="py-2 first:pt-0">
                <div className="text-xs font-semibold text-sky-300">{g.term}</div>
                <p className="text-xs text-slate-300 leading-relaxed mt-0.5">{g.beginner}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
