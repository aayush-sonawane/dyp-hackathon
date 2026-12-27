import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusChip } from '../components/StatusChip';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadJsonFile } from '../lib/api';

interface AnalyticsResponse {
  summary: {
    total_commitments: number;
    verification_success_rate: number;
    total_verifications: number;
    offline_verifications: number;
    corrected_records: number;
    revoked_records: number;
    audit_alerts: number;
    checkpoint_count: number;
  };
  department_adoption: Array<{
    dept_id: string;
    department: string;
    unique_records: number;
    total_commitments: number;
    corrections: number;
    revocations: number;
  }>;
  checkpoint_growth: Array<{
    checkpoint: string;
    tree_size: number;
    witnesses: number;
    timestamp: string;
  }>;
  verification_outcomes: Array<{
    session_id: string;
    record_id: string;
    mode: string;
    outcome: string;
    verified_at: string;
  }>;
}

const REPORT_EXPORTS = [
  { id: 'departments', label: 'Department Activity Report', filename: 'govct-department-activity-report.json' },
  { id: 'public-log', label: 'Public Log Export (Zero-PII)', filename: 'govct-public-log-export.json' },
  { id: 'audit', label: 'Independent Audit Report', filename: 'govct-audit-report.json' },
  { id: 'checkpoints', label: 'Checkpoint & Witness Report', filename: 'govct-checkpoint-report.json' },
  { id: 'verifications', label: 'Verification Sessions Report', filename: 'govct-verification-report.json' },
];

export function AnalyticsPage() {
  const { pushToast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => apiFetch<AnalyticsResponse>('/analytics'),
  });

  async function handleExport(reportId: string, filename: string) {
    try {
      const payload = await apiFetch(`/reports/${reportId}`);
      downloadJsonFile(filename, payload);
      pushToast({
        type: 'success',
        title: `Downloaded ${filename}`,
        message: 'Generated directly from live transparency log records.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to generate report.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Transparency Analytics &amp; Official Reports
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Quantitative telemetry on department adoption, checkpoint growth, verification outcomes, and downloadable audit reports.
        </p>
      </div>

      {isLoading || !data ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Commitments', value: data.summary.total_commitments },
              { label: 'Verification Success Rate', value: `${data.summary.verification_success_rate}%` },
              { label: 'Offline Verifications', value: data.summary.offline_verifications },
              { label: 'Corrected / Revoked', value: `${data.summary.corrected_records} / ${data.summary.revoked_records}` },
            ].map((m) => (
              <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <span className="text-xs text-slate-500">{m.label}</span>
                <p className="text-2xl font-bold text-[#0B1F33] tabular-nums mt-1">{m.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-bold text-[#0B1F33] mb-4">
                Department Adoption &amp; Lineage Operations
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.department_adoption}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Bar dataKey="total_commitments" name="Commitments" fill="#12304A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="corrections" name="Corrections" fill="#0F766E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="revocations" name="Revocations" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-bold text-[#0B1F33] mb-4">
                Monotonic Merkle Tree Growth Across Checkpoints
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.checkpoint_growth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="checkpoint" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="tree_size"
                      name="Tree Size"
                      stroke="#0F766E"
                      fill="#0F766E"
                      fillOpacity={0.15}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Downloadable Reports */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-base font-bold text-[#0B1F33]">
                Downloadable Transparency &amp; Compliance Reports
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {REPORT_EXPORTS.map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => handleExport(rep.id, rep.filename)}
                  className="p-3.5 rounded-lg border border-slate-200 hover:border-[#0F766E] hover:bg-slate-50 text-left flex flex-col justify-between gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-[#12304A]" />
                  <div>
                    <p className="text-xs font-bold text-[#0B1F33]">{rep.label}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                      {rep.filename}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Verifications */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-[#0B1F33] mb-3">
              Recent Verification Audit Log
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Session ID</th>
                    <th className="py-2 px-3 font-semibold">Record ID</th>
                    <th className="py-2 px-3 font-semibold">Mode</th>
                    <th className="py-2 px-3 font-semibold">Outcome</th>
                    <th className="py-2 pl-3 font-semibold">Verified At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.verification_outcomes.map((v) => (
                    <tr key={v.session_id}>
                      <td className="py-2 pr-3 font-mono text-slate-600">{v.session_id}</td>
                      <td className="py-2 px-3 font-mono font-semibold text-[#0B1F33]">{v.record_id}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{v.mode}</td>
                      <td className="py-2 px-3">
                        <StatusChip status={v.outcome} />
                      </td>
                      <td className="py-2 pl-3 font-mono text-slate-500">
                        {new Date(v.verified_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
