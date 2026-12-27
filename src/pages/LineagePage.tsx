import { useQuery } from '@tanstack/react-query';
import { ArrowDown, GitBranch, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { apiFetch } from '../lib/api';

interface LineageResponse {
  record: {
    record_id: string;
    dept_id: string;
    record_category: string;
    current_version: string;
    current_status: string;
    created_at: string;
    updated_at: string;
  };
  lineage: Array<{
    id: number;
    record_id: string;
    version_label: string;
    entry_kind: string;
    leaf_index: number;
    commitment_hash: string;
    supersedes_record_id: string | null;
    supersedes_leaf_index: number | null;
    reason: string;
    issuer_kid: string;
    committed_at: string;
    checkpoint_id: number;
  }>;
}

export function LineagePage() {
  const { recordId = 'LAND-MH-2026-001' } = useParams();
  const navigate = useNavigate();

  const { data: allLeaves } = useQuery({
    queryKey: ['lineage-record-options'],
    queryFn: () =>
      apiFetch<{ leaves: Array<{ record_id: string; version_label: string; entry_kind: string }> }>('/public-log'),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['lineage', recordId],
    queryFn: () => apiFetch<LineageResponse>(`/records/${encodeURIComponent(recordId)}/lineage`),
  });

  const uniqueIds = Array.from(new Set((allLeaves?.leaves || []).map((l) => l.record_id)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F33]">
            Append-Only Record Lineage &amp; Correction History
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Records are never silently overwritten or deleted. Corrections and revocations append linked entries referencing prior leaves.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="lineage-select" className="text-xs font-semibold text-slate-600">
            Select Record:
          </label>
          <select
            id="lineage-select"
            value={recordId}
            onChange={(e) => navigate(`/lineage/${encodeURIComponent(e.target.value)}`)}
            className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
          >
            {uniqueIds.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading && <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 text-sm text-red-900">
          {error instanceof Error ? error.message : 'Unable to load lineage.'}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Header summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{data.record.dept_id}</span>
                <span aria-hidden="true">·</span>
                <span>{data.record.record_category}</span>
                <span aria-hidden="true">·</span>
                <span>Latest Version: {data.record.current_version}</span>
              </div>
              <h2 className="text-lg font-bold font-mono text-[#0B1F33] mt-1">
                {data.record.record_id}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <StatusChip status={data.record.current_status} />
              <Link
                to={`/verify?recordId=${encodeURIComponent(data.record.record_id)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#12304A] text-white text-xs font-semibold"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Verify Latest
              </Link>
              <Link
                to={`/issue?mode=CORRECTED&recordId=${encodeURIComponent(data.record.record_id)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Append Correction
              </Link>
            </div>
          </div>

          {/* Vertical Linked Timeline */}
          <div className="space-y-3">
            {data.lineage.map((entry, idx) => (
              <div key={entry.id}>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <GitBranch className="w-4 h-4 text-[#0F766E]" />
                        <span className="font-mono text-sm font-bold text-[#0B1F33]">
                          Version {entry.version_label}
                        </span>
                        <StatusChip status={entry.entry_kind} />
                        <span className="text-xs text-slate-500 font-mono">
                          Leaf #{entry.leaf_index} · Checkpoint #{entry.checkpoint_id}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{entry.reason}</p>
                      {entry.supersedes_leaf_index !== null && (
                        <p className="text-xs text-[#0F766E] font-mono">
                          supersedes_record_id={entry.supersedes_record_id} · supersedes_leaf_index=#{entry.supersedes_leaf_index}
                        </p>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 sm:text-right shrink-0 space-y-1">
                      <p className="font-mono">{new Date(entry.committed_at).toLocaleString()}</p>
                      <p className="font-mono">Key: {entry.issuer_kid}</p>
                      <Link
                        to={`/verify?recordId=${encodeURIComponent(entry.record_id)}&leafIndex=${entry.leaf_index}`}
                        className="inline-block text-[#0F766E] font-semibold hover:underline"
                      >
                        Verify This Historical Leaf →
                      </Link>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <HashDisplay value={entry.commitment_hash} label="Commitment" />
                  </div>
                </div>

                {idx < data.lineage.length - 1 && (
                  <div className="flex justify-center py-1 text-slate-400">
                    <ArrowDown className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
