import { useQuery } from '@tanstack/react-query';
import { Building2, FilePlus2, KeyRound, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { apiFetch } from '../lib/api';

interface DepartmentSummary {
  dept_id: string;
  name: string;
  short_name: string;
  jurisdiction: string;
  description: string;
  contact_email: string;
  total_commitments: number;
  unique_records: number;
  revoked_records: number;
  active_key: { kid: string; status: string; signed_count: number } | null;
}

interface DepartmentDetailResponse {
  department: DepartmentSummary;
  leaves: Array<{
    leaf_index: number;
    record_id: string;
    record_category: string;
    version_label: string;
    entry_kind: string;
    current_version: string;
    current_status: string;
    commitment_hash: string;
    checkpoint_id: number;
    committed_at: string;
    kid: string;
  }>;
  keys: Array<{
    kid: string;
    status: string;
    signed_count: number;
    last_used_at: string | null;
  }>;
  verifications: Array<{
    session_id: string;
    record_id: string;
    mode: string;
    outcome: string;
    verified_at: string;
  }>;
}

export function DepartmentsPage() {
  const navigate = useNavigate();
  const [selectedDept, setSelectedDept] = useState<string>('REV-MH');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: deptList } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiFetch<{ departments: DepartmentSummary[] }>('/departments'),
  });

  const { data: detail, isLoading } = useQuery({
    queryKey: ['department-detail', selectedDept],
    queryFn: () => apiFetch<DepartmentDetailResponse>(`/departments/${selectedDept}`),
  });

  const filteredLeaves = (detail?.leaves || []).filter((l) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      l.record_id.toLowerCase().includes(q) ||
      l.record_category.toLowerCase().includes(q) ||
      l.commitment_hash.toLowerCase().includes(q)
    );
  });

  const pendingCorrections = (detail?.leaves || []).filter(
    (l) => l.current_status === 'CORRECTED' || l.current_status === 'REVOKED',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F33]">Connected Government Departments</h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect department-level issuance registries, active Ed25519 signing keys, verification telemetry, and linked records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/issue?dept=${selectedDept}`)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          Issue Record for {selectedDept}
        </button>
      </div>

      {/* Department Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(deptList?.departments || []).map((dept) => {
          const active = dept.dept_id === selectedDept;
          return (
            <button
              key={dept.dept_id}
              type="button"
              onClick={() => setSelectedDept(dept.dept_id)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active
                  ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-[#1E293B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`font-mono text-xs font-semibold ${active ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`}>
                  {dept.dept_id}
                </span>
                <Building2 className={`w-4 h-4 ${active ? 'text-slate-300' : 'text-slate-400'}`} />
              </div>
              <p className="text-sm font-bold mt-1.5">{dept.name}</p>
              <div className={`mt-3 text-xs tabular-nums flex items-center gap-3 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                <span>{dept.total_commitments} leaves</span>
                <span aria-hidden="true">·</span>
                <span>{dept.unique_records} records</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Department Dashboard */}
      {isLoading || !detail ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500">
                  {detail.department.jurisdiction} · {detail.department.contact_email}
                </div>
                <h2 className="text-lg font-bold text-[#0B1F33] mt-1">
                  {detail.department.name}
                </h2>
                <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                  {detail.department.description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <KeyRound className="w-4 h-4 text-[#0F766E]" />
                <span className="text-xs font-mono text-slate-700">
                  {detail.keys.find((k) => k.status === 'ACTIVE')?.kid || 'No Active Key'}
                </span>
                <StatusChip status={detail.keys.find((k) => k.status === 'ACTIVE') ? 'ACTIVE' : 'REVOKED'} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-100">
              <div>
                <span className="text-xs text-slate-500 block">Total Committed Leaves</span>
                <span className="text-xl font-bold text-[#0B1F33] tabular-nums">
                  {detail.leaves.length}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Verification Checks</span>
                <span className="text-xl font-bold text-[#0B1F33] tabular-nums">
                  {detail.verifications.length}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Lineage Updates</span>
                <span className="text-xl font-bold text-[#0B1F33] tabular-nums">
                  {pendingCorrections}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Signing Keys Tracked</span>
                <span className="text-xl font-bold text-[#0B1F33] tabular-nums">
                  {detail.keys.length}
                </span>
              </div>
            </div>
          </div>

          {/* Search & Department Records Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F33]">
                  Department Committed Records
                </h3>
                <p className="text-xs text-slate-500">
                  Public commitments only — private record payloads stay off-log under departmental RBAC
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Record ID or hash…"
                  aria-label="Search department records"
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Leaf</th>
                    <th className="py-2.5 px-3 font-semibold">Record ID</th>
                    <th className="py-2.5 px-3 font-semibold">Category</th>
                    <th className="py-2.5 px-3 font-semibold">Version</th>
                    <th className="py-2.5 px-3 font-semibold">Commitment</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeaves.map((leaf) => (
                    <tr key={leaf.leaf_index} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600">
                        #{leaf.leaf_index}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B1F33]">
                        {leaf.record_id}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{leaf.record_category}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{leaf.version_label}</td>
                      <td className="py-2.5 px-3">
                        <HashDisplay value={leaf.commitment_hash} chars={8} />
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusChip status={leaf.entry_kind} />
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-3">
                        <Link
                          to={`/verify?recordId=${encodeURIComponent(leaf.record_id)}`}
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
                        <Link
                          to={`/issue?mode=CORRECTED&recordId=${encodeURIComponent(leaf.record_id)}`}
                          className="text-slate-600 font-semibold hover:underline"
                        >
                          Correct
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {filteredLeaves.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No matching records found for {selectedDept}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
