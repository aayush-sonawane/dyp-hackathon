import { useQuery } from '@tanstack/react-query';
import { ListTree, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HashDisplay } from '../components/HashDisplay';
import { MerkleTreeExplorer } from '../components/MerkleTreeExplorer';
import { StatusChip } from '../components/StatusChip';
import type { MerkleTreeVisualModel } from '../crypto/merkle';
import { apiFetch } from '../lib/api';

interface PublicLeafRow {
  leaf_index: number;
  dept_id: string;
  dept_short_name: string;
  kid: string;
  record_id: string;
  record_category: string;
  version_label: string;
  entry_kind: string;
  supersedes_record_id: string | null;
  supersedes_leaf_index: number | null;
  commitment_hash: string;
  metadata: Record<string, string | number | boolean>;
  leaf_hash: string;
  checkpoint_id: number;
  committed_at: string;
}

export function PublicLogPage() {
  const [searchParams] = useSearchParams();
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [kindFilter, setKindFilter] = useState('ALL');
  const [search, setSearch] = useState(searchParams.get('search') || '');

  const { data: logData, isLoading } = useQuery({
    queryKey: ['public-log', deptFilter, categoryFilter, kindFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (deptFilter !== 'ALL') params.set('dept_id', deptFilter);
      if (categoryFilter !== 'ALL') params.set('record_category', categoryFilter);
      if (kindFilter !== 'ALL') params.set('entry_kind', kindFilter);
      if (search.trim()) params.set('search', search.trim());
      return apiFetch<{ total: number; leaves: PublicLeafRow[] }>(
        `/public-log?${params.toString()}`,
      );
    },
  });

  const { data: merkleData } = useQuery({
    queryKey: ['merkle-tree'],
    queryFn: () =>
      apiFetch<{
        tree: MerkleTreeVisualModel;
        leaves: Array<{
          leaf_index: number;
          record_id: string;
          dept_id: string;
          version_label: string;
          entry_kind: string;
          commitment_hash: string;
          leaf_hash: string;
        }>;
      }>('/merkle/tree'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F33]">
            Append-Only Public Transparency Log
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Every issued, corrected, and revoked commitment published publicly with zero personal identifiable information (PII).
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#15803D] shrink-0">
          <ShieldCheck className="w-4 h-4" />
          Zero-PII Public Leaves Enforced
        </div>
      </div>

      {/* Interactive Merkle Tree Visualization */}
      {merkleData && (
        <MerkleTreeExplorer tree={merkleData.tree} leaves={merkleData.leaves} />
      )}

      {/* Filter Bar & Log Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListTree className="w-4 h-4 text-[#12304A]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Committed Log Leaves ({logData?.total ?? 0})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Record ID or hash…"
                aria-label="Filter public log"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-52"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All Departments</option>
              <option value="REV-MH">Revenue (REV-MH)</option>
              <option value="MUNI-MH">Municipal (MUNI-MH)</option>
              <option value="EDU-MH">Education (EDU-MH)</option>
              <option value="RTI-MH">RTI (RTI-MH)</option>
            </select>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All Categories</option>
              <option value="CERTIFICATE">CERTIFICATE</option>
              <option value="LAND_RECORD">LAND_RECORD</option>
              <option value="LICENCE">LICENCE</option>
              <option value="RTI_REPLY">RTI_REPLY</option>
            </select>
            <select
              aria-label="Filter by entry kind"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All Entry Kinds</option>
              <option value="ISSUED">ISSUED</option>
              <option value="CORRECTED">CORRECTED</option>
              <option value="REVOKED">REVOKED</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Leaf #</th>
                <th className="py-2.5 px-3 font-semibold">Record ID</th>
                <th className="py-2.5 px-3 font-semibold">Department</th>
                <th className="py-2.5 px-3 font-semibold">Category</th>
                <th className="py-2.5 px-3 font-semibold">Version</th>
                <th className="py-2.5 px-3 font-semibold">Entry Kind</th>
                <th className="py-2.5 px-3 font-semibold">Commitment Hash</th>
                <th className="py-2.5 px-3 font-semibold">Checkpoint</th>
                <th className="py-2.5 px-3 font-semibold">Non-PII Metadata</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    Loading transparency log…
                  </td>
                </tr>
              )}
              {(logData?.leaves || []).map((leaf) => (
                <tr key={leaf.leaf_index} className="hover:bg-slate-50/80">
                  <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-[#0B1F33]">
                    #{leaf.leaf_index}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#12304A]">
                    {leaf.record_id}
                    {leaf.supersedes_leaf_index !== null && (
                      <span className="block text-[10px] font-normal text-slate-500">
                        supersedes Leaf #{leaf.supersedes_leaf_index}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{leaf.dept_short_name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{leaf.record_category}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{leaf.version_label}</td>
                  <td className="py-2.5 px-3">
                    <StatusChip status={leaf.entry_kind} />
                  </td>
                  <td className="py-2.5 px-3">
                    <HashDisplay value={leaf.commitment_hash} chars={8} />
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                    CP #{leaf.checkpoint_id}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-[200px] truncate">
                    {Object.entries(leaf.metadata)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-2">
                    <Link
                      to={`/verify?recordId=${encodeURIComponent(leaf.record_id)}&leafIndex=${leaf.leaf_index}`}
                      className="text-[#0F766E] font-semibold hover:underline"
                    >
                      Verify
                    </Link>
                    <Link
                      to={`/lineage/${encodeURIComponent(leaf.record_id)}`}
                      className="text-[#12304A] font-semibold hover:underline"
                    >
                      Lineage
                    </Link>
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
