import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Info,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { DEMO_STEPS } from './types';
import type { DemoStepMeta } from './types';
import { DemoProgress } from './DemoProgress';

interface DemoStepLayoutProps {
  meta: DemoStepMeta;
  completedSteps: Set<number>;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onSelectStep: (step: number) => void;
  onRestart: () => void;
  onExit: () => void;
  nextLabel?: string;
  hideFooterNav?: boolean;
  children: React.ReactNode;
}

export function DemoStepLayout({
  meta,
  completedSteps,
  onPrev,
  onNext,
  onSkip,
  onSelectStep,
  onRestart,
  onExit,
  nextLabel,
  hideFooterNav = false,
  children,
}: DemoStepLayoutProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const isFirst = meta.number === 1;
  const isLast = meta.number === DEMO_STEPS.length;

  return (
    <div className="space-y-4">
      {/* Persistent Top Demo Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#0F766E]">
            Interactive Guided Demo · Isolated Sandbox (EDU-2026-0491 · Synthetic Identity)
          </p>
          <h1 className="text-2xl font-bold text-[#0B1F33] mt-0.5">{meta.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowTooltip((s) => !s)}
            aria-expanded={showTooltip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#0F766E]" />
            Context Tip
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restart Demo
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1F33]"
          >
            <X className="w-3.5 h-3.5" />
            Exit Demo
          </button>
        </div>
      </div>

      {showTooltip && (
        <div className="bg-[#0B1F33] text-slate-100 rounded-lg px-4 py-3 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <span className="font-semibold text-white">Judge Context: </span>
              {meta.tooltip}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close context tip"
            onClick={() => setShowTooltip(false)}
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Persistent Step Progress Indicator */}
      <DemoProgress
        currentStep={meta.number}
        completedSteps={completedSteps}
        onSelectStep={onSelectStep}
      />

      {/* Compact Guidance Strip: Where / What / Why / Expected */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-9 min-w-0 space-y-4">
          {children}
        </div>

        {/* Sticky Contextual Side Guide (keeps main interface fully visible!) */}
        <aside className="lg:col-span-3 space-y-3 lg:sticky lg:top-20">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-xs font-bold text-[#0B1F33]">Walkthrough Guide</span>
              <span className="text-[11px] font-mono text-slate-500">{meta.actor}</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <p className="font-semibold text-slate-800">What is happening</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{meta.whatIsHappening}</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="font-semibold text-slate-800">Why it matters</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{meta.whyItMatters}</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="font-semibold text-[#0F766E]">Expected result</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{meta.expectedResult}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Consistent Demo Record</p>
            <p className="font-mono text-[#0B1F33]">EDU-2026-0491</p>
            <p>Degree Certificate · Education Dept</p>
            <p>Aarav Sharma <span className="text-slate-400">(synthetic)</span></p>
            <p className="text-slate-500 pt-1">Isolated from live SQLite records.</p>
          </div>
        </aside>
      </div>

      {/* Persistent Footer Navigation */}
      {!hideFooterNav && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onPrev}
            disabled={isFirst}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous Step
          </button>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Skip Step
              </button>
            )}
            {!isLast && (
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold transition-colors"
              >
                {nextLabel || `Next: ${DEMO_STEPS[meta.number]?.shortTitle || 'Continue'}`}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
