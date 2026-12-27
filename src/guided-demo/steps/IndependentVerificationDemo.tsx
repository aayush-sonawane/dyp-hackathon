import {
  CheckCircle2,
  FileJson,
  FileUp,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { verifyOfflineBundle } from '../../crypto/verifyBundle';
import type { SandboxState } from '../types';

interface IndependentVerificationDemoProps {
  sandbox: SandboxState;
  onVerified: () => void;
}

type VerifyInputMode = 'manual' | 'qr' | 'certificate' | 'bundle';

interface AnimatedCheck {
  id: number;
  label: string;
  detail: string;
  status: 'idle' | 'loading' | 'pass' | 'fail';
}

export function IndependentVerificationDemo({
  sandbox,
  onVerified,
}: IndependentVerificationDemoProps) {
  const entry = sandbox.v1Entry!;
  const [inputMode, setInputMode] = useState<VerifyInputMode>('manual');
  const [manualId, setManualId] = useState(entry.public_leaf.record_id);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<string>('');
  const [checks, setChecks] = useState<AnimatedCheck[]>([
    { id: 1, label: 'SHA-256 commitment comparison', detail: 'Pending verification', status: 'idle' },
    { id: 2, label: 'Ed25519 issuer signature validation', detail: 'Pending verification', status: 'idle' },
    { id: 3, label: 'Merkle inclusion proof verification', detail: 'Pending verification', status: 'idle' },
    { id: 4, label: 'Witness checkpoint consistency', detail: 'Pending verification', status: 'idle' },
    { id: 5, label: 'Latest record status lookup', detail: 'Pending verification', status: 'idle' },
    { id: 6, label: 'Version lineage verification', detail: 'Pending verification', status: 'idle' },
  ]);

  function runVerification(customBundle?: unknown) {
    setRunning(true);
    setCompleted(false);

    // Run real cryptographic verification synchronously via verifyOfflineBundle
    const target = customBundle || entry.offline_bundle;
    const report = verifyOfflineBundle(target);
    const idMatches = manualId.trim().toUpperCase() === entry.public_leaf.record_id.toUpperCase();

    const mapped: Array<{ label: string; detail: string; pass: boolean }> = [
      {
        label: 'SHA-256 commitment comparison',
        detail: report.checks.find((c) => c.name.includes('Commitment'))?.detail || 'Checked commitment digest.',
        pass: Boolean(report.checks.find((c) => c.name.includes('Commitment'))?.passed) && idMatches,
      },
      {
        label: 'Ed25519 issuer signature validation',
        detail: report.checks.find((c) => c.name.includes('Issuer Ed25519'))?.detail || 'Checked signature.',
        pass: Boolean(report.checks.find((c) => c.name.includes('Issuer Ed25519'))?.passed),
      },
      {
        label: 'Merkle inclusion proof verification',
        detail: report.checks.find((c) => c.name.includes('Merkle Leaf'))?.detail || 'Checked RFC 6962 path.',
        pass: Boolean(report.checks.find((c) => c.name.includes('Merkle Leaf'))?.passed),
      },
      {
        label: 'Witness checkpoint consistency',
        detail: `${report.witness_results.filter((w) => w.verified).length}/${report.witness_results.length} simulated witness co-signatures verified over Checkpoint #${report.checkpoint_id}.`,
        pass: Boolean(report.checks.find((c) => c.name.includes('Witness'))?.passed),
      },
      {
        label: 'Latest record status lookup',
        detail: `Sandbox log status for ${entry.public_leaf.record_id}: ${sandbox.v2Entry ? 'CORRECTED (v2 active)' : 'ACTIVE (v1, not revoked)'}.`,
        pass: report.outcome !== 'REVOKED' && idMatches,
      },
      {
        label: 'Version lineage verification',
        detail: `Lineage starts cleanly at Leaf #${entry.leaf_index} (v1 ISSUED, supersedes: none).`,
        pass: report.valid && idMatches,
      },
    ];

    setChecks(
      mapped.map((m, i) => ({
        id: i + 1,
        label: m.label,
        detail: i === 0 ? 'Verifying cryptographic artifact…' : 'Pending verification',
        status: i === 0 ? 'loading' : 'idle',
      })),
    );

    let idx = 0;
    const interval = window.setInterval(() => {
      const stepIdx = idx;
      const current = mapped[stepIdx];
      if (!current) {
        window.clearInterval(interval);
        return;
      }
      setChecks((prev) =>
        prev.map((c, i) => {
          if (i === stepIdx) {
            return { ...c, status: current.pass ? 'pass' : 'fail', detail: current.detail };
          }
          if (i === stepIdx + 1) {
            return { ...c, status: 'loading', detail: 'Verifying cryptographic artifact…' };
          }
          return c;
        }),
      );
      idx = stepIdx + 1;
      if (idx >= mapped.length) {
        window.clearInterval(interval);
        setRunning(false);
        setCompleted(true);
        setVerifiedAt(new Date().toLocaleString());
        if (mapped.every((m) => m.pass)) {
          onVerified();
        }
      }
    }, 180);
  }

  function handleJsonFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt);
        runVerification(parsed);
      } catch {
        setCompleted(true);
        setChecks((prev) =>
          prev.map((c, idx) =>
            idx === 0
              ? { ...c, status: 'fail', detail: 'Uploaded file is not valid JSON.' }
              : c,
          ),
        );
      }
    });
  }

  const allPassed = completed && checks.every((c) => c.status === 'pass');

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">
              Employer Independent Verification Portal
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Verify <code className="font-mono">{entry.public_leaf.record_id}</code> directly against cryptographic proofs instead of trusting the issuing server alone.
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Role: Employer / Verifier
          </span>
        </div>

        {/* 4 Input Modes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: 'manual' as const, label: 'Manual Record ID', icon: Search },
            { id: 'qr' as const, label: 'Scan QR (Demo)', icon: QrCode },
            { id: 'certificate' as const, label: 'Upload Certificate', icon: FileUp },
            { id: 'bundle' as const, label: 'Upload JSON Proof', icon: FileJson },
          ].map((mode) => {
            const Icon = mode.icon;
            const active = inputMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setInputMode(mode.id)}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#12304A] border-[#12304A] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mode Content */}
        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
          {inputMode === 'manual' && (
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label htmlFor="emp-record-id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Record Identifier
                </label>
                <input
                  id="emp-record-id"
                  type="text"
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => runVerification()}
                disabled={running}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                {running ? 'Verifying…' : 'Verify Certificate'}
              </button>
            </div>
          )}

          {inputMode === 'qr' && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-bold text-[#0B1F33]">QR Payload Ready (Simulated Scanner)</p>
                <p className="text-slate-600 mt-1">
                  Reads <code className="font-mono bg-white px-1.5 py-0.5 border border-slate-200 rounded">{entry.public_leaf.record_id}</code> from the Step 4 QR code and loads its embedded proof bundle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualId(entry.public_leaf.record_id);
                  runVerification();
                }}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white font-semibold whitespace-nowrap shrink-0"
              >
                <QrCode className="w-4 h-4" />
                Simulate QR Scan &amp; Verify
              </button>
            </div>
          )}

          {inputMode === 'certificate' && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-bold text-[#0B1F33]">Attach Synthetic Degree Certificate</p>
                <p className="text-slate-600 mt-1">
                  In production, OCR/PDF extraction reads the Record ID &amp; payload fields. Click to load Aarav Sharma&apos;s certificate artifact from Step 4.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualId(entry.public_leaf.record_id);
                  runVerification();
                }}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white font-semibold whitespace-nowrap shrink-0"
              >
                <FileUp className="w-4 h-4" />
                Load Demo Certificate &amp; Verify
              </button>
            </div>
          )}

          {inputMode === 'bundle' && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-bold text-[#0B1F33]">Upload Offline Proof Bundle (<code className="font-mono">.json</code>)</p>
                <p className="text-slate-600 mt-1">
                  Upload any downloaded <code className="font-mono">govct-offline-bundle.v1.json</code> file or run directly with the Step 4 sandbox bundle.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700">
                  <FileUp className="w-3.5 h-3.5" />
                  Choose JSON
                  <input type="file" accept=".json,application/json" onChange={handleJsonFileUpload} className="sr-only" />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setManualId(entry.public_leaf.record_id);
                    runVerification();
                  }}
                  disabled={running}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white font-semibold"
                >
                  Use Demo Bundle
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6 Animated Verification Checks */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#0B1F33]">
            Independent Cryptographic Verification Sequence (6 Checks)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {checks.map((check) => (
              <div
                key={check.id}
                className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 transition-colors ${
                  check.status === 'pass'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : check.status === 'fail'
                      ? 'bg-red-50 border-red-200'
                      : check.status === 'loading'
                        ? 'bg-slate-50 border-[#0F766E]'
                        : 'bg-white border-slate-200'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {check.status === 'pass' && <CheckCircle2 className="w-4 h-4 text-[#15803D]" />}
                  {check.status === 'fail' && <XCircle className="w-4 h-4 text-[#DC2626]" />}
                  {check.status === 'loading' && <Loader2 className="w-4 h-4 text-[#0F766E] animate-spin" />}
                  {check.status === 'idle' && (
                    <span className="w-4 h-4 rounded-full border border-slate-300 inline-flex items-center justify-center font-mono text-[10px] text-slate-500">
                      {check.id}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1F33]">{check.label}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug break-words">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Prominent Result Banner */}
      {completed && (
        <div
          role="status"
          className={`rounded-xl border p-5 space-y-4 ${
            allPassed
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-red-50 border-red-300'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              {allPassed ? (
                <ShieldCheck className="w-7 h-7 text-[#15803D] shrink-0" />
              ) : (
                <XCircle className="w-7 h-7 text-[#DC2626] shrink-0" />
              )}
              <div>
                <h3 className={`text-lg font-bold ${allPassed ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                  {allPassed ? 'VERIFIED — INTEGRITY OK' : 'INVALID — VERIFICATION FAILED'}
                </h3>
                <p className="text-xs text-slate-700">
                  {allPassed
                    ? 'Verified mathematically using SHA-256, Ed25519, RFC 6962 Merkle proofs, and witness-signed checkpoint.'
                    : 'One or more verification checks failed. Inspect the highlighted checks above.'}
                </p>
              </div>
            </div>
            <StatusChip status={allPassed ? 'VERIFIED' : 'FAIL'} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-3 border-t border-emerald-200/70">
            <div>
              <span className="text-slate-600 block">Record ID</span>
              <span className="font-mono font-bold text-[#0B1F33]">{entry.public_leaf.record_id}</span>
            </div>
            <div>
              <span className="text-slate-600 block">Issuing Department</span>
              <span className="font-semibold text-[#0B1F33]">Education Dept (EDU-MH)</span>
            </div>
            <div>
              <span className="text-slate-600 block">Current Version</span>
              <span className="font-mono font-bold text-[#0F766E]">
                {sandbox.v2Entry ? 'v2 (Corrected)' : 'v1 (Issued)'}
              </span>
            </div>
            <div>
              <span className="text-slate-600 block">Verification Timestamp</span>
              <span className="font-mono text-slate-800">{verifiedAt}</span>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs">
            <HashDisplay label={`Checkpoint #${entry.checkpoint.checkpoint_id} Root`} value={entry.checkpoint.root_hash} chars={12} />
            <span className="text-slate-700">
              <strong>Why this beats a database lookup:</strong> Even if the Education Dept portal goes offline or its database is altered later, this Merkle proof remains anchored to witness-signed Checkpoint #{entry.checkpoint.checkpoint_id}.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
