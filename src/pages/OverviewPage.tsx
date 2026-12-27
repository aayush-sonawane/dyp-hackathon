import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  FileCheck2,
  FilePlus2,
  GitCommitHorizontal,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LegalBoundaryNotice } from '../components/DisclaimerBanner';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

interface OverviewResponse {
  kpis: {
    total_records_committed: number;
    unique_records: number;
    departments_connected: number;
    merkle_tree_size: number;
    latest_checkpoint_id: number;
    latest_checkpoint_status: string;
    verified_records: number;
    active_witnesses: number;
    audit_alerts: number;
    revoked_records: number;
    corrected_records: number;
  };
  global_integrity: {
    status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
    checkpoint_id: number;
    tree_size: number;
    root_hash: string;
    last_audit_at: string;
    live_log_verified: boolean;
  };
  charts: {
    daily_commitments: Array<{ date: string; commitments: number }>;
    department_distribution: Array<{ dept_id: string; name: string; commitments: number }>;
    category_distribution: Array<{ category: string; count: number }>;
    verification_activity: {
      successful: number;
      failed: number;
      offline: number;
      revoked_or_superseded: number;
      total: number;
    };
  };
  recent_activity: Array<{
    id: number;
    event_type: string;
    title: string;
    description: string;
    actor_role: string;
    related_record_id: string | null;
    related_checkpoint_id: number | null;
    created_at: string;
  }>;
}

const PIE_COLORS = ['#12304A', '#0F766E', '#D97706', '#475569'];

export function OverviewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { accounts, loginAs } = useAuth();
  const { pushToast } = useToast();
  const [resetting, setResetting] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['overview'],
    queryFn: () => apiFetch<OverviewResponse>('/overview'),
  });

  async function handleResetDemo() {
    setResetting(true);
    try {
      await apiFetch('/demo/reset', { method: 'POST' });
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: 'Demo Data Reset',
        message: 'Restored clean 15-leaf Maharashtra baseline with HEALTHY audit status.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Reset Failed',
        message: err instanceof Error ? err.message : 'Could not reset demo data.',
      });
    } finally {
      setResetting(false);
    }
  }

  async function launchDemo(demoNumber: 1 | 2 | 3 | 4 | 5) {
    if (demoNumber === 1) {
      const edu = accounts.find((a) => a.dept_id === 'EDU-MH');
      if (edu) await loginAs(edu.user_id);
      navigate('/issue?demo=1');
    } else if (demoNumber === 2) {
      navigate('/verify?recordId=EDU-CERT-2026-001');
    } else if (demoNumber === 3) {
      const auditor = accounts.find((a) => a.role === 'AUDITOR');
      if (auditor) await loginAs(auditor.user_id);
      navigate('/audit?demo=tamper');
    } else if (demoNumber === 4) {
      const rev = accounts.find((a) => a.dept_id === 'REV-MH');
      if (rev) await loginAs(rev.user_id);
      navigate('/issue?mode=CORRECTED&recordId=LAND-MH-2026-001');
    } else if (demoNumber === 5) {
      navigate('/offline?recordId=EDU-CERT-2026-001');
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 bg-white border border-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-red-900">
        <h2 className="font-semibold">Unable to load GovCT Overview</h2>
        <p className="text-sm mt-1">{error instanceof Error ? error.message : 'Backend unavailable.'}</p>
      </div>
    );
  }

  const { kpis, global_integrity, charts, recent_activity } = data;

  const kpiCards = [
    {
      label: 'Total Records Committed',
      value: kpis.total_records_committed,
      sub: `${kpis.unique_records} unique records · append-only`,
      icon: FileCheck2,
    },
    {
      label: 'Departments Connected',
      value: kpis.departments_connected,
      sub: 'Revenue · Municipal · Education · RTI',
      icon: Building2,
    },
    {
      label: 'Current Merkle Tree Size',
      value: kpis.merkle_tree_size,
      sub: `RFC 6962 SHA-256 domain-separated`,
      icon: GitCommitHorizontal,
    },
    {
      label: 'Latest Checkpoint Status',
      value: `CP #${kpis.latest_checkpoint_id}`,
      sub: `${kpis.latest_checkpoint_status} · signed tree head`,
      icon: ShieldCheck,
    },
    {
      label: 'Verified Records',
      value: kpis.verified_records,
      sub: `${charts.verification_activity.total} total citizen checks`,
      icon: Activity,
    },
    {
      label: 'Active Witnesses',
      value: kpis.active_witnesses,
      sub: 'Independent consistency co-signers',
      icon: Users,
    },
    {
      label: 'Audit Alerts',
      value: kpis.audit_alerts,
      sub: global_integrity.status === 'HEALTHY' ? 'No tamper or split-view alerts' : 'Review audit monitor immediately',
      icon: ShieldAlert,
    },
    {
      label: 'Revoked / Corrected',
      value: `${kpis.revoked_records} / ${kpis.corrected_records}`,
      sub: 'Linked lineage entries · never overwritten',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Core Thesis Hero + Global Integrity Status */}
      <section className="bg-[#0B1F33] text-white rounded-xl p-6 border border-[#12304A]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#5EEAD4]">
              Multi-Department Certificate Transparency Layer
            </p>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight mt-1 text-balance">
              Trust the proof, not just the issuer.
            </h1>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              GovCT adds an independent cryptographic transparency layer over departmental databases. Public leaves store salted SHA-256 commitments and non-PII metadata only, backed by Ed25519 signatures, witness co-signing, and append-only Merkle consistency proofs.
            </p>
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <Link
                to="/guided-demo"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Experience Guided Demo
              </Link>
              <span className="text-xs text-slate-300 leading-snug">
                Explore how a government certificate is issued, cryptographically secured, independently verified, corrected and monitored.
              </span>
            </div>
          </div>

          <div className="bg-[#12304A] border border-white/10 rounded-xl p-4 w-full lg:w-auto lg:min-w-[300px] shrink-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-300">Global Integrity Status</span>
              <StatusChip status={global_integrity.status} />
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Checkpoint</span>
                <span className="font-mono tabular-nums text-white">
                  #{global_integrity.checkpoint_id} (Tree Size {global_integrity.tree_size})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Last Audit</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {new Date(global_integrity.last_audit_at).toLocaleString()}
                </span>
              </div>
              <div className="pt-1 border-t border-white/10">
                <span className="text-slate-400 block mb-1">Latest Merkle Root</span>
                <code className="font-mono text-[11px] text-[#5EEAD4] block truncate" title={global_integrity.root_hash}>
                  {global_integrity.root_hash.slice(0, 20)}…{global_integrity.root_hash.slice(-10)}
                </code>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Guided Hackathon Demo Mode Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">Guided Hackathon Walkthrough</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Launch end-to-end cryptographic workflows across issuance, citizen verification, tamper simulation, record lineage, and offline bundles.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {resetting ? 'Resetting…' : 'Reset Demo Data'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              id: 1 as const,
              title: 'Demo 1: Issue Certificate',
              desc: 'Education official signs & commits Bonafide certificate',
              icon: FilePlus2,
            },
            {
              id: 2 as const,
              title: 'Demo 2: Citizen Verify',
              desc: 'Verify EDU-CERT-2026-001 inclusion & signatures',
              icon: FileCheck2,
            },
            {
              id: 3 as const,
              title: 'Demo 3: Detect Tamper',
              desc: 'Run isolated payload tamper simulation & alert',
              icon: ShieldAlert,
            },
            {
              id: 4 as const,
              title: 'Demo 4: Correct Record',
              desc: 'Append linked v2 for LAND-MH-2026-001',
              icon: GitCommitHorizontal,
            },
            {
              id: 5 as const,
              title: 'Demo 5: Offline Verify',
              desc: 'Verify govct-offline-bundle.v1.json locally',
              icon: WifiOff,
            },
          ].map((demo) => {
            const Icon = demo.icon;
            return (
              <button
                key={demo.id}
                type="button"
                onClick={() => launchDemo(demo.id)}
                className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-[#0F766E] hover:bg-slate-50/70 transition-colors flex flex-col justify-between gap-2 group"
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-4 h-4 text-[#0F766E]" />
                  <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F766E]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0B1F33]">{demo.title}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{demo.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8 KPI Cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[#12304A]" />
              </div>
              <p className="text-2xl font-bold text-[#0B1F33] tabular-nums mt-2">{kpi.value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{kpi.sub}</p>
            </div>
          );
        })}
      </section>

      {/* Dashboard Charts (4 charts) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* A. Records Issued Over Time */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F33]">Records Issued Over Time</h3>
              <p className="text-xs text-slate-500">Daily append-only leaf commitments</p>
            </div>
            <Link to="/log" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Inspect Log
            </Link>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.daily_commitments}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="commitments"
                  stroke="#0F766E"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#12304A' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* B. Department-wise Record Distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F33]">Department-Wise Record Distribution</h3>
              <p className="text-xs text-slate-500">Revenue · Municipal · Education · RTI</p>
            </div>
            <Link to="/departments" className="text-xs font-semibold text-[#0F766E] hover:underline">
              View Departments
            </Link>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.department_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="commitments" fill="#12304A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* C. Record Category Distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F33]">Record Category Distribution</h3>
              <p className="text-xs text-slate-500">CERTIFICATE · LAND_RECORD · LICENCE · RTI_REPLY</p>
            </div>
          </div>
          <div className="h-56 flex items-center">
            <div className="w-1/2 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.category_distribution}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {charts.category_distribution.map((entry, index) => (
                      <Cell key={entry.category} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-1/2 space-y-2.5 pl-4">
              {charts.category_distribution.map((cat, idx) => (
                <div key={cat.category} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="font-mono text-slate-700 truncate">{cat.category}</span>
                  </div>
                  <span className="font-bold tabular-nums text-[#0B1F33]">{cat.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* D. Verification Activity */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F33]">Verification Activity &amp; Outcomes</h3>
              <p className="text-xs text-slate-500">Live online, QR, and offline verification sessions</p>
            </div>
            <Link to="/verify" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Open Verifier
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-xs text-slate-600">Successful Verified</p>
              <p className="text-2xl font-bold text-[#15803D] tabular-nums mt-1">
                {charts.verification_activity.successful}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-xs text-slate-600">Revoked / Superseded</p>
              <p className="text-2xl font-bold text-[#D97706] tabular-nums mt-1">
                {charts.verification_activity.revoked_or_superseded}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-xs text-slate-600">Failed Verification</p>
              <p className="text-2xl font-bold text-[#DC2626] tabular-nums mt-1">
                {charts.verification_activity.failed}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-xs text-slate-600">Offline Bundle Checks</p>
              <p className="text-2xl font-bold text-[#12304A] tabular-nums mt-1">
                {charts.verification_activity.offline}
              </p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Latest Root Anchor</span>
            <HashDisplay value={global_integrity.root_hash} chars={10} />
          </div>
        </div>
      </section>

      {/* Recent Activity Feed */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">Recent Transparency Log Activity</h2>
            <p className="text-xs text-slate-500">Click any event to inspect the corresponding record, checkpoint, or audit view</p>
          </div>
          <Link to="/analytics" className="text-xs font-semibold text-[#0F766E] hover:underline">
            Full Analytics
          </Link>
        </div>

        <div className="divide-y divide-slate-100">
          {recent_activity.map((ev) => {
            const targetPath = ev.related_record_id
              ? `/lineage/${encodeURIComponent(ev.related_record_id)}`
              : ev.event_type.includes('AUDIT') || ev.event_type.includes('SIMULATION') || ev.event_type.includes('SPLIT')
                ? '/audit'
                : '/checkpoints';

            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => navigate(targetPath)}
                className="w-full py-3 px-2 hover:bg-slate-50 transition-colors text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#0B1F33]">{ev.title}</span>
                    <span className="text-xs text-slate-500">
                      {ev.actor_role} · {new Date(ev.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{ev.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] shrink-0">
                  Inspect <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <LegalBoundaryNotice />
    </div>
  );
}
