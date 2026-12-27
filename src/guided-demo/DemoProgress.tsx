import { Check } from 'lucide-react';
import { DEMO_STEPS } from './types';

interface DemoProgressProps {
  currentStep: number;
  completedSteps: Set<number>;
  onSelectStep: (step: number) => void;
}

export function DemoProgress({
  currentStep,
  completedSteps,
  onSelectStep,
}: DemoProgressProps) {
  const pct = Math.round((currentStep / DEMO_STEPS.length) * 100);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-bold text-[#0B1F33] tabular-nums shrink-0">
            Step {currentStep} / {DEMO_STEPS.length}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-semibold text-[#0F766E] truncate">
            {DEMO_STEPS[currentStep - 1]?.title}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
          {pct}% complete
        </span>
      </div>

      {/* Continuous progress bar */}
      <div
        className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={currentStep}
        aria-valuemin={1}
        aria-valuemax={DEMO_STEPS.length}
        aria-label="Guided demo progress"
      >
        <div
          className="h-full bg-[#0F766E] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Scrollable numbered step strip */}
      <nav aria-label="Guided demo steps" className="overflow-x-auto pb-1">
        <ol className="flex items-center gap-1.5 min-w-max">
          {DEMO_STEPS.map((step) => {
            const isActive = step.number === currentStep;
            const isCompleted = completedSteps.has(step.number) && !isActive;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => onSelectStep(step.number)}
                  title={`Step ${step.number}: ${step.title} — ${step.tooltip}`}
                  aria-current={isActive ? 'step' : undefined}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0B1F33] border-[#0B1F33] text-white'
                      : isCompleted
                        ? 'bg-emerald-50 border-emerald-200 text-[#15803D] hover:bg-emerald-100/70'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F33]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                      isActive
                        ? 'bg-[#0F766E] text-white'
                        : isCompleted
                          ? 'bg-[#15803D] text-white'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isCompleted ? <Check className="w-2.5 h-2.5" /> : step.number}
                  </span>
                  <span>{step.shortTitle}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
