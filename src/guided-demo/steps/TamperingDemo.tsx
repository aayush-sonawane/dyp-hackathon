import { CheckCircle2, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { simulatePayloadTamper } from '../engine';
import type { SandboxState, TamperSimulationResult } from '../types';

interface TamperingDemoProps {
  sandbox: SandboxState;
  onTamperTested: () => void;
}

export function TamperingDemo({ sandbox, onTamperTested }: TamperingDemoProps) {
  const validEntry = sandbox.v2Entry || sandbox.v1Entry!;
  const [field, setField] = useState<'cgpa' | 'degree_class' | 'program'>('cgpa');
  const [tamperedValue, setTamperedValue] = useState('9.92');
  const [result, setResult] = useState<TamperSimulationResult | null>(null);

  function handleFieldChange(next: 'cgpa' | 'degree_class' | 'program') {
    setField(next);
    setResult(null);
    if (next === 'cgpa') setTamperedValue('9.92');
    else if (next === 'degree_class') setTamperedValue('University Gold Medalist');
    else setTamperedValue('Master of Technology (Altered)');
  }

  function handleRunTamper() {
    const res = simulatePayloadTamper(validEntry, field, tamperedValue);
    setResult(res);
    onTamperTested();
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Isolated Tampering Detection Sandbox
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Cloned copy only · Original {validEntry.version_label} stays valid
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Modify a single field inside a <strong>cloned copy</strong> of the certificate payload after issuance. Even a 1-character change breaks the SHA-256 commitment and causes verification to fail immediately.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
          <div>
            <label htmlFor="tamper-field" className="block font-semibold text-slate-700 mb-1">
              Target Field (Synthetic Copy)
            </label>
            <select
              id="tamper-field"
              value={field}
              onChange={(e) => handleFieldChange(e.target.value as 'cgpa' | 'degree_class' | 'program')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="cgpa">CGPA (Original: {validEntry.payload.cgpa})</option>
              <option value="degree_class">Degree Class (Original: {validEntry.payload.degree_class})</option>
              <option value="program">Program Title</option>
            </select>
          </div>
          <div>
            <label htmlFor="tamper-value" className="block font-semibold text-slate-700 mb-1">
              Tampered Value
            </label>
            <input
              id="tamper-value"
              type="text"
              value={tamperedValue}
              onChange={(e) => setTamperedValue(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-red-300 bg-red-50/30 font-mono text-slate-900"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleRunTamper}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white font-semibold transition-colors"
            >
              <ShieldAlert className="w-4 h-4" />
              Simulate Tampering
            </button>
            {result && (
              <button
                type="button"
                aria-label="Reset tamper simulation"
                onClick={() => setResult(null)}
                className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Original vs Modified Commitment Comparison */}
        {result && (
          <div className="space-y-4 pt-3 border-t border-slate-100">
            <div className="rounded-xl bg-red-50 border border-red-300 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <XCircle className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold text-[#DC2626]">
                    INVALID — INTEGRITY CHECK FAILED
                  </h3>
                  <p className="text-xs text-red-900 mt-0.5">
                    Payload field <code className="font-mono font-semibold">{result.tamperedField}</code> changed from &ldquo;{result.originalValue}&rdquo; to &ldquo;{result.tamperedValue}&rdquo;. The recomputed SHA-256 commitment no longer matches the signed transparency log leaf.
                  </p>
                </div>
              </div>
              <StatusChip status={result.report.outcome} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <span className="font-bold text-[#15803D] block">Original Logged Commitment ({validEntry.version_label})</span>
                <HashDisplay value={result.originalCommitment} full />
              </div>
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-1.5">
                <span className="font-bold text-[#DC2626] block">Recomputed Tampered Commitment</span>
                <HashDisplay value={result.tamperedCommitment} full />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#0B1F33]">Verification Check Breakdown</p>
              {result.report.checks.map((c) => (
                <div
                  key={c.name}
                  className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                    c.passed
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-red-50 border-red-300'
                  }`}
                >
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className={`font-semibold ${c.passed ? 'text-[#0B1F33]' : 'text-[#DC2626]'}`}>
                      {c.name}:
                    </span>{' '}
                    <span className="text-slate-700">{c.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
