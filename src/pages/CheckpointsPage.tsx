import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, GitCommitHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import type { ConsistencyProof, SignedCheckpoint } from '../crypto/types';
import { apiFetch } from '../lib/api';

interface ConsistencyResponse extends ConsistencyProof {
  verified: boolean;
  growth_delta: number;
  monotonic: boolean;
}

export function CheckpointsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['checkpoints'],
    queryFn: () => apiFetch<{ checkpoints: SignedCheckpoint[] }>('/checkpoints'),
  });

  const checkpoints = data?.checkpoints || [];
  const [fromSize, setFromSize] = useState<number>(5);
  const [toSize, setToSize] = useState<number>(15);

  useEffect(() => {
    if (checkpoints.length >= 2) {
      const oldest = checkpoints[checkpoints.length - 1];
      const newest = checkpoints[0];
      setFromSize(oldest.tree_size);
      setToSize(newest.tree_size);
    }
  }, [checkpoints.length]);

  const { data: consistency, isFetching: comparing } = useQuery({
    queryKey: ['consistency-compare', fromSize, toSize],
    queryFn: () => apiFetch<ConsistencyResponse>(`/consistency?from=${fromSize}&to=${toSize}`),
    enabled: fromSize > 0 && toSize >= fromSize && checkpoints.length > 0,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Signed Checkpoints &amp; Consistency Proofs
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Signed tree heads bind log identity, monotonic tree size, Merkle root hash, and timestamp with log and witness Ed25519 signatures.
        </p>
      </div>

      {/* Checkpoint Comparison Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">
              RFC 6962 Consistency Proof Verification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare any two checkpoints to prove the newer tree strictly extends the older tree without rewriting history.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="cp-from" className="font-semibold text-slate-600">
              From:
            </label>
            <select
              id="cp-from"
              value={fromSize}
              onChange={(e) => {
                const val = Number(e.target.value);
                setFromSize(val);
                if (toSize < val) setToSize(val);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            >
              {[...checkpoints].reverse().map((cp) => (
                <option key={cp.checkpoint_id} value={cp.tree_size}>
                  CP #{cp.checkpoint_id} (size {cp.tree_size})
                </option>
              ))}
            </select>
            <ArrowRight className="w-4 h-4 text-slate-400" />
            <label htmlFor="cp-to" className="font-semibold text-slate-600">
              To:
            </label>
            <select
              id="cp-to"
              value={toSize}
              onChange={(e) => setToSize(Number(e.target.value))}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            >
              {[...checkpoints]
                .reverse()
                .filter((cp) => cp.tree_size >= fromSize)
                .map((cp) => (
                  <option key={cp.checkpoint_id} value={cp.tree_size}>
                    CP #{cp.checkpoint_id} (size {cp.tree_size})
                  </option>
                ))}
            </select>
          </div>
        </div>

        {comparing && <div className="h-24 bg-slate-50 rounded-lg animate-pulse" />}

        {consistency && !comparing && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                <span className="font-bold text-[#0B1F33]">
                  {consistency.verified ? 'Append-Only Consistency Verified' : 'Consistency Failed'}
                </span>
              </div>
              <p className="text-slate-600 tabular-nums">
                Tree Growth: <strong>{consistency.from_size} → {consistency.to_size}</strong> (+{consistency.growth_delta} leaves) · Monotonic: <strong>{consistency.monotonic ? 'Yes' : 'No'}</strong>
              </p>
              <StatusChip status={consistency.verified ? 'VERIFIED' : 'FAIL'} />
            </div>

            <div className="space-y-1.5">
              <div>
                <span className="text-slate-500 block">Previous Root (Size {consistency.from_size})</span>
                <HashDisplay value={consistency.from_root} chars={12} />
              </div>
              <div>
                <span className="text-slate-500 block">New Root (Size {consistency.to_size})</span>
                <HashDisplay value={consistency.to_root} chars={12} />
              </div>
            </div>

            <div>
              <span className="text-slate-500 block mb-1">
                Consistency Proof Nodes ({consistency.hashes.length})
              </span>
              {consistency.hashes.length === 0 ? (
                <span className="font-mono text-slate-500">Empty proof (identical tree size)</span>
              ) : (
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {consistency.hashes.map((h, i) => (
                    <div key={`${h}-${i}`} className="font-mono text-[11px] text-slate-700">
                      [{i}] {h.slice(0, 22)}…{h.slice(-8)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Checkpoint History Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <GitCommitHorizontal className="w-4 h-4 text-[#0F766E]" />
          <h2 className="text-base font-bold text-[#0B1F33]">Checkpoint History</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Checkpoint</th>
                <th className="py-2.5 px-3 font-semibold">Log ID</th>
                <th className="py-2.5 px-3 font-semibold">Tree Size</th>
                <th className="py-2.5 px-3 font-semibold">Merkle Root Hash</th>
                <th className="py-2.5 px-3 font-semibold">Log Signature</th>
                <th className="py-2.5 px-3 font-semibold">Witnesses</th>
                <th className="py-2.5 pl-3 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading checkpoints…
                  </td>
                </tr>
              )}
              {checkpoints.map((cp) => (
                <tr key={cp.checkpoint_id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 pr-3 font-mono font-bold text-[#0B1F33]">
                    CP #{cp.checkpoint_id}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{cp.log_id}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">
                    {cp.tree_size}
                  </td>
                  <td className="py-2.5 px-3">
                    <HashDisplay value={cp.root_hash} chars={10} />
                  </td>
                  <td className="py-2.5 px-3">
                    <HashDisplay value={cp.log_signature} chars={8} />
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusChip
                      status={`${cp.witness_signatures.filter((w) => w.status === 'SIGNED').length} SIGNED`}
                    />
                  </td>
                  <td className="py-2.5 pl-3 font-mono text-slate-600">
                    {new Date(cp.timestamp).toLocaleString()}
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
