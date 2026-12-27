import { AlertOctagon, ArrowRight, CheckCircle2, FileWarning, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { verifyOfflineBundle } from '../../crypto/verifyBundle';
import type { SandboxState } from '../types';

interface RevocationDemoProps {
  sandbox: SandboxState;
  onRevokeIsolated: (reason: string) => void;
}

export function RevocationDemo({ sandbox, onRevokeIsolated }: RevocationDemoProps) {
  const [reason, setReason] = useState(
    'Administrative order: duplicate degree serial cancelled (synthetic demo)',
  );
  const [reverified, setReverified] = useState(Boolean(sandbox.revocationBranch));

  const branch = sandbox.revocationBranch;
  const revokedReport = branch
    ? verifyOfflineBundle(branch.revokedEntry.offline_bundle)
    : null;

  function handleRevoke() {
    onRevokeIsolated(reason.trim() || 'Administrative revocation (synthetic demo)');
    setReverified(true);
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-[#DC2626]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Isolated Revocation Scenario
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Separate branch · Preserves valid v1/v2 demo record
          </span>
        </div>

        {!branch ? (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 leading-relaxed">
              When an authorized issuer revokes a certificate, GovCT never deletes the original record. Instead, it appends a signed <strong>REVOKED</strong> entry referencing the prior leaf so both issuance and revocation stay permanently auditable.
            </p>
            <div>
              <label htmlFor="rev-reason" className="block font-semibold text-slate-700 mb-1">
                Revocation Reason (Synthetic)
              </label>
              <input
                id="rev-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handleRevoke}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white font-semibold transition-colors"
            >
              <AlertOctagon className="w-4 h-4" />
              Simulate Issuer Revocation &amp; Re-Verify
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Re-Verification Outcome Banner */}
            <div className="rounded-xl bg-red-50 border border-red-300 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold text-[#DC2626]">
                    REVOKED — ISSUER REVOKED THIS RECORD
                  </h3>
                  <p className="text-xs text-red-900 mt-0.5">
                    The signature and Merkle inclusion proof for the revocation entry are cryptographically valid—meaning the Education Department genuinely revoked this certificate.
                  </p>
                </div>
              </div>
              <StatusChip status={revokedReport?.outcome || 'REVOKED'} />
            </div>

            {/* Auditable History Strip */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0B1F33]">
                Complete Auditable History (Nothing Erased)
              </p>
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2 text-xs">
                {branch.historyEntries.map((h, idx) => (
                  <div key={h.leaf_index} className="flex items-center gap-2 flex-1">
                    <div
                      className={`flex-1 p-3 rounded-lg border space-y-1 ${
                        h.entry_kind === 'REVOKED'
                          ? 'bg-red-50 border-red-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#0B1F33]">
                          {h.version_label} · Leaf #{h.leaf_index}
                        </span>
                        <StatusChip status={h.entry_kind === 'REVOKED' ? 'REVOKED' : 'SUPERSEDED'} />
                      </div>
                      <p className="text-[11px] font-mono text-slate-600">
                        CP #{h.checkpoint.checkpoint_id} · {h.timestamp.slice(0, 10)}
                      </p>
                      <HashDisplay value={h.commitment_hash} chars={8} />
                    </div>
                    {idx < branch.historyEntries.length - 1 && (
                      <ArrowRight className="hidden md:block w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <p>
                <strong>Revocation Reason:</strong> {branch.revokedEntry.reason}
              </p>
              <p className="flex items-center gap-1.5 text-[#15803D]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  Consistency proof verified from tree size {branch.consistencyProof.from_size} → {branch.consistencyProof.to_size}.
                </span>
              </p>
              {reverified && (
                <p className="flex items-center gap-1.5 text-slate-600 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>
                    Isolation guaranteed: the Step 5–6 valid record (<code className="font-mono">{sandbox.v2Entry?.version_label || 'v1'}</code>) remains untouched.
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
