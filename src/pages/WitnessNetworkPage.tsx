import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert, UserCheck, Users, XCircle } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { SignedCheckpoint } from '../crypto/types';
import { apiFetch } from '../lib/api';

interface WitnessInfo {
  witness_id: string;
  name: string;
  organization: string;
  public_key_hex: string;
  status: string;
  last_signed_checkpoint_id: number | null;
  last_signed_tree_size: number;
  last_signed_root_hash: string | null;
}

interface WitnessHistoryItem {
  id: number;
  checkpoint_id: number;
  witness_id: string;
  witness_name: string;
  signature_hex: string;
  status: string;
  reason: string;
  signed_at: string;
  tree_size: number;
}

interface WitnessCosignResponse {
  accepted: boolean;
  status: 'SIGNED' | 'REJECTED';
  witness_id: string;
  checkpoint_id: number;
  checks: {
    sigValid: boolean;
    monotonicValid: boolean;
    consistencyValid: boolean;
  };
  reason: string;
}

export function WitnessNetworkPage() {
  const queryClient = useQueryClient();
  const { user, accounts, loginAs } = useAuth();
  const { pushToast } = useToast();

  const [selectedWitness, setSelectedWitness] = useState('WITNESS-IITB-LOG');
  const [selectedCp, setSelectedCp] = useState<number | null>(null);
  const [cosignResult, setCosignResult] = useState<WitnessCosignResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['witnesses'],
    queryFn: () =>
      apiFetch<{
        witnesses: WitnessInfo[];
        history: WitnessHistoryItem[];
        checkpoints: SignedCheckpoint[];
      }>('/witnesses'),
  });

  const checkpoints = data?.checkpoints || [];
  const targetCpId = selectedCp ?? checkpoints[0]?.checkpoint_id ?? 1;
  const canCosign = user && (user.role === 'SUPER_ADMIN' || user.role === 'WITNESS');

  async function handleSignInWitness() {
    const wAcc = accounts.find((a) => a.role === 'WITNESS') || accounts.find((a) => a.role === 'SUPER_ADMIN');
    if (wAcc) {
      await loginAs(wAcc.user_id);
      pushToast({ type: 'info', title: `Signed in as ${wAcc.display_name}` });
    }
  }

  async function triggerWitnessAction(simulateInvalid: boolean) {
    setBusy(true);
    try {
      const res = await apiFetch<WitnessCosignResponse>(
        `/witnesses/${encodeURIComponent(selectedWitness)}/cosign`,
        {
          method: 'POST',
          body: JSON.stringify({
            checkpoint_id: targetCpId,
            ...(simulateInvalid
              ? {
                  simulate_corrupted_root: 'deadbeef'.repeat(8),
                  simulate_non_monotonic_size: 2,
                }
              : {}),
          }),
        },
      );
      setCosignResult(res);
      await queryClient.invalidateQueries();
      pushToast({
        type: res.accepted ? 'success' : 'error',
        title: res.accepted
          ? `${res.witness_id} Co-Signed CP #${res.checkpoint_id}`
          : `${res.witness_id} Rejected Inconsistent Checkpoint`,
        message: res.reason,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Witness Verification Error',
        message: err instanceof Error ? err.message : 'Unable to execute witness check.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Independent Witness Co-Signing Network
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Before co-signing any checkpoint, witnesses independently verify the log signature, monotonic tree growth, and RFC 6962 consistency proof against their last accepted state.
        </p>
      </div>

      {/* Witness Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        {(data?.witnesses || []).map((w) => (
          <div key={w.witness_id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-xs font-semibold text-[#0F766E]">{w.witness_id}</span>
                <h2 className="text-sm font-bold text-[#0B1F33] mt-0.5">{w.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{w.organization}</p>
              </div>
              <StatusChip status={w.status} />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Last Accepted Checkpoint</span>
                <span className="font-mono font-semibold text-[#0B1F33] tabular-nums">
                  {w.last_signed_checkpoint_id ? `CP #${w.last_signed_checkpoint_id} (Size ${w.last_signed_tree_size})` : 'None'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block mb-0.5">Ed25519 Witness Public Key</span>
                <HashDisplay value={w.public_key_hex} chars={10} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Witness Verification & Co-Sign Action Console */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">
              Verify &amp; Co-Sign / Reject Checkpoint
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Notice that <span className="font-mono">WITNESS-IITB-LOG</span> has not yet signed Checkpoint #3—verify its consistency proof to co-sign, or test rejecting an inconsistent proposal.
            </p>
          </div>
          {!canCosign && (
            <button
              type="button"
              onClick={handleSignInWitness}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#12304A] text-white text-xs font-semibold shrink-0"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Sign In as Independent Witness
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="witness-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Witness Identity
            </label>
            <select
              id="witness-select"
              value={selectedWitness}
              onChange={(e) => setSelectedWitness(e.target.value)}
              className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
            >
              {(data?.witnesses || []).map((w) => (
                <option key={w.witness_id} value={w.witness_id}>
                  {w.witness_id} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="witness-cp-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Target Checkpoint
            </label>
            <select
              id="witness-cp-select"
              value={targetCpId}
              onChange={(e) => setSelectedCp(Number(e.target.value))}
              className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
            >
              {checkpoints.map((cp) => (
                <option key={cp.checkpoint_id} value={cp.checkpoint_id}>
                  CP #{cp.checkpoint_id} (Tree Size {cp.tree_size})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={busy || !canCosign}
            onClick={() => triggerWitnessAction(false)}
            className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold disabled:opacity-50"
          >
            Verify Consistency &amp; Co-Sign
          </button>

          <button
            type="button"
            disabled={busy || !canCosign}
            onClick={() => triggerWitnessAction(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 text-[#DC2626] hover:bg-red-50 text-xs font-semibold disabled:opacity-50"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Test Rejection of Inconsistent Checkpoint
          </button>
        </div>

        {cosignResult && (
          <div
            className={`p-4 rounded-lg border text-xs space-y-2 ${
              cosignResult.accepted
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {cosignResult.accepted ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#DC2626]" />
                )}
                <span>
                  Witness Decision: {cosignResult.status} ({cosignResult.witness_id} on CP #{cosignResult.checkpoint_id})
                </span>
              </div>
              <StatusChip status={cosignResult.status} />
            </div>
            <p>{cosignResult.reason}</p>
            <div className="flex flex-wrap gap-4 pt-1 font-mono text-[11px]">
              <span>Log Signature: {cosignResult.checks.sigValid ? 'PASS' : 'FAIL'}</span>
              <span>Monotonic Growth: {cosignResult.checks.monotonicValid ? 'PASS' : 'FAIL'}</span>
              <span>Consistency Proof: {cosignResult.checks.consistencyValid ? 'PASS' : 'FAIL'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Signature History Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-[#12304A]" />
          <h2 className="text-base font-bold text-[#0B1F33]">Witness Signature &amp; Verification History</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Checkpoint</th>
                <th className="py-2.5 px-3 font-semibold">Witness</th>
                <th className="py-2.5 px-3 font-semibold">Decision</th>
                <th className="py-2.5 px-3 font-semibold">Verification Rationale</th>
                <th className="py-2.5 px-3 font-semibold">Signature</th>
                <th className="py-2.5 pl-3 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.history || []).map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#0B1F33]">
                    CP #{h.checkpoint_id} (size {h.tree_size})
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{h.witness_id}</td>
                  <td className="py-2.5 px-3">
                    <StatusChip status={h.status} />
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-md">{h.reason}</td>
                  <td className="py-2.5 px-3">
                    <HashDisplay value={h.signature_hex} chars={8} />
                  </td>
                  <td className="py-2.5 pl-3 font-mono text-slate-500">
                    {new Date(h.signed_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
