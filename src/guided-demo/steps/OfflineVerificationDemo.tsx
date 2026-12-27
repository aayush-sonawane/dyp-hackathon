import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { OfflineConsistencyNotice } from '../../components/DisclaimerBanner';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { verifyOfflineBundle } from '../../crypto/verifyBundle';
import { evaluateStaleCheckpoint } from '../engine';
import type { SandboxState } from '../types';

interface OfflineVerificationDemoProps {
  sandbox: SandboxState;
  onEnsureV2: () => void;
}

const STATUS_MATRIX = [
  {
    status: 'VERIFIED',
    color: 'border-emerald-200 bg-emerald-50/70 text-[#15803D]',
    meaning: 'Commitment, signature, inclusion proof, and fresh witness checkpoint all pass.',
    icon: ShieldCheck,
  },
  {
    status: 'INVALID',
    color: 'border-red-200 bg-red-50/70 text-[#DC2626]',
    meaning: 'Payload was altered, signature failed, or Merkle inclusion proof failed.',
    icon: XCircle,
  },
  {
    status: 'CORRECTED',
    color: 'border-amber-200 bg-amber-50/70 text-[#B45309]',
    meaning: 'A newer linked version (v2+) supersedes v1; history remains permanently verifiable.',
    icon: AlertTriangle,
  },
  {
    status: 'REVOKED',
    color: 'border-red-200 bg-red-50/70 text-[#DC2626]',
    meaning: 'Authorized issuer appended a valid signed revocation order referencing this record.',
    icon: ShieldAlert,
  },
  {
    status: 'OUTDATED PROOF',
    color: 'border-amber-200 bg-amber-50/70 text-[#B45309]',
    meaning: 'Crypto proof matches an older checkpoint, but newer log entries exist since then.',
    icon: Clock,
  },
];

export function OfflineVerificationDemo({
  sandbox,
  onEnsureV2,
}: OfflineVerificationDemoProps) {
  const v1Bundle = sandbox.v1Entry!.offline_bundle;
  const [offlineVerified, setOfflineVerified] = useState(false);
  const [staleChecked, setStaleChecked] = useState(false);

  const report = verifyOfflineBundle(v1Bundle);

  // Use v2 checkpoint if present; otherwise trigger v2 or preview stale comparison
  const newerCheckpoint = sandbox.v2Entry?.checkpoint || {
    ...v1Bundle.checkpoint,
    checkpoint_id: v1Bundle.checkpoint.checkpoint_id + 1,
    tree_size: v1Bundle.checkpoint.tree_size + 1,
    timestamp: '2026-06-21T14:30:00.000Z',
  };

  const staleEval = evaluateStaleCheckpoint(v1Bundle, newerCheckpoint);

  function handleRunStaleCheck() {
    if (!sandbox.v2Entry) {
      onEnsureV2();
    }
    setStaleChecked(true);
  }

  return (
    <div className="space-y-4">
      <OfflineConsistencyNotice checkpointTimestamp={v1Bundle.checkpoint.timestamp} />

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Simulated Offline Verification Environment
            </h2>
          </div>
          <span className="text-xs font-mono text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
            Network: Offline (0 requests made)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <p className="font-bold text-[#0B1F33]">Loaded Offline Proof Bundle (v1)</p>
            <p className="font-mono text-slate-600">
              {v1Bundle.record_id} · CP #{v1Bundle.checkpoint.checkpoint_id} · Tree Size {v1Bundle.checkpoint.tree_size}
            </p>
            <HashDisplay value={v1Bundle.checkpoint.root_hash} chars={10} />
          </div>
          <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row gap-2 items-stretch justify-center">
            <button
              type="button"
              onClick={() => setOfflineVerified(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white font-semibold"
            >
              <WifiOff className="w-4 h-4" />
              Verify Bundle Locally
            </button>
            <button
              type="button"
              onClick={handleRunStaleCheck}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#D97706] hover:bg-amber-700 text-white font-semibold"
            >
              <Clock className="w-4 h-4" />
              Check Against Newer Checkpoint
            </button>
          </div>
        </div>

        {offlineVerified && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Offline Checks Passed Against Checkpoint #{report.checkpoint_id}</span>
              </div>
              <StatusChip status="VERIFIED" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
              {report.checks.map((c) => (
                <div key={c.name} className="flex items-center gap-1.5 text-slate-700">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  <span>{c.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {staleChecked && (
          <div
            role="alert"
            className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#B45309]">
                    OUTDATED PROOF — CHECKPOINT IS STALE
                  </h3>
                  <p className="text-amber-950 mt-0.5 leading-relaxed">
                    This v1 proof is <strong>cryptographically valid</strong> against Checkpoint #{staleEval.offlineCheckpointId} (tree size {staleEval.offlineTreeSize}), but the live transparency log has advanced to Checkpoint #{staleEval.latestCheckpointId} (tree size {staleEval.latestTreeSize}, +{staleEval.missingLeavesCount} newer leaf). An outdated proof does <strong>not</strong> automatically mean the certificate is invalid—it means a fresher checkpoint check is required to rule out a newer correction or revocation.
                  </p>
                </div>
              </div>
              <StatusChip status="OUTDATED PROOF" />
            </div>
          </div>
        )}
      </div>

      {/* Explicit 5-State Comparison Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-[#0B1F33]">
            Why GovCT Distinguishes 5 Verification States
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            These outcomes carry different legal and operational meanings and are never treated as interchangeable.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          {STATUS_MATRIX.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.status} className={`p-3 rounded-lg border space-y-1.5 ${item.color}`}>
                <div className="flex items-center gap-1.5 font-bold">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.status}</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-snug">{item.meaning}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
