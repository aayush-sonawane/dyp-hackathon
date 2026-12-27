import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  CheckCircle2,
  FlaskConical,
  Play,
  RotateCcw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

interface AuditEvent {
  event_id: string;
  threat_type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  affected_record_id: string | null;
  affected_checkpoint_id: number | null;
  monitor_result: string;
  evidence: Record<string, unknown>;
  is_simulation: boolean;
  detected_at: string;
}

interface AuditStatusResponse {
  status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  live_log_verified: boolean;
  checks: {
    merkle_root_and_consistency: boolean;
    checkpoint_signatures: boolean;
    zero_pii_leaves: boolean;
    tree_size: number;
    checkpoint_count: number;
  };
  last_audit_at: string;
  events: AuditEvent[];
}

export function AuditMonitoringPage() {
  const queryClient = useQueryClient();
  const { user, accounts, loginAs } = useAuth();
  const { pushToast } = useToast();
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-status'],
    queryFn: () => apiFetch<AuditStatusResponse>('/audit/status'),
  });

  const canAudit = user && (user.role === 'SUPER_ADMIN' || user.role === 'AUDITOR');

  async function handleSignInAuditor() {
    const aud = accounts.find((a) => a.role === 'AUDITOR') || accounts.find((a) => a.role === 'SUPER_ADMIN');
    if (aud) {
      await loginAs(aud.user_id);
      pushToast({ type: 'info', title: `Signed in as ${aud.display_name}` });
    }
  }

  async function handleRunAudit() {
    setRunning('AUDIT');
    try {
      await apiFetch('/audit/run', { method: 'POST' });
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: 'Live Monitor Audit Complete',
        message: 'Verified Merkle roots, consistency proofs, signatures, and zero-PII leaves.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Audit Check Failed',
        message: err instanceof Error ? err.message : 'Unable to run audit.',
      });
    } finally {
      setRunning(null);
    }
  }

  async function handleSimulate(scenario: 'TAMPER' | 'DELETION' | 'REORDER' | 'SPLIT_VIEW') {
    setRunning(scenario);
    try {
      const res = await apiFetch<{ scenario: string; event_id: string; detected: boolean; evidence: Record<string, unknown> }>(
        '/audit/simulate',
        {
          method: 'POST',
          body: JSON.stringify({ scenario }),
        },
      );
      await queryClient.invalidateQueries();
      pushToast({
        type: 'error',
        title: `Security Alert: ${scenario} Detected in Sandbox`,
        message: `Recorded isolated alert ${res.event_id}. Live transparency log remains uncorrupted.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Simulation Error',
        message: err instanceof Error ? err.message : 'Could not run simulation.',
      });
    } finally {
      setRunning(null);
    }
  }

  async function handleClearSimulations() {
    setRunning('CLEAR');
    try {
      await apiFetch('/audit/clear-simulations', { method: 'POST' });
      setSelectedEvent(null);
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: 'Sandbox Alerts Cleared',
        message: 'Audit monitor returned to clean live state.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Clear Failed',
        message: err instanceof Error ? err.message : 'Could not clear simulations.',
      });
    } finally {
      setRunning(null);
    }
  }

  const scenarios = [
    {
      id: 'TAMPER' as const,
      title: 'Scenario A: Record Tampering',
      desc: 'Alters a record payload in an isolated sandbox copy after commitment and tests commitment & inclusion proof.',
      expected: 'Commitment mismatch + Merkle inclusion proof failure + Critical alert',
    },
    {
      id: 'DELETION' as const,
      title: 'Scenario B: Record Deletion',
      desc: 'Simulates silently dropping a committed leaf from the log and compares against signed Checkpoint tree size.',
      expected: 'Missing leaf evidence + non-monotonic tree shrinkage + Audit alert',
    },
    {
      id: 'REORDER' as const,
      title: 'Scenario C: Record Reordering',
      desc: 'Swaps leaf ordering in a test log copy and checks Merkle root and consistency against Checkpoint #1.',
      expected: 'Merkle root mismatch + consistency failure + Reorder alert',
    },
    {
      id: 'SPLIT_VIEW' as const,
      title: 'Scenario D: Split-View Equivocation',
      desc: 'Presents two conflicting Merkle roots for identical tree size and challenges independent witnesses.',
      expected: 'Root mismatch + Witness rejection + Critical split-view alert',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F33]">
            Independent Audit &amp; Tamper Monitor
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Continuously verifies checkpoint sequences, consistency proofs, leaf ordering, and zero-PII rules—plus isolated security attack simulations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!canAudit && (
            <button
              type="button"
              onClick={handleSignInAuditor}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#12304A] text-white text-xs font-semibold"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Sign In as Auditor
            </button>
          )}
          <button
            type="button"
            disabled={running !== null || !canAudit}
            onClick={handleRunAudit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {running === 'AUDIT' ? 'Running Audit…' : 'Run Live Integrity Audit'}
          </button>
        </div>
      </div>

      {/* Monitor Status Card */}
      {data && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-4 gap-4 items-center">
          <div>
            <span className="text-xs text-slate-500 block mb-1">Monitor Status</span>
            <StatusChip status={data.status} />
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Live Log Integrity (Unmodified)</span>
            <span className="text-sm font-bold text-[#15803D]">
              {data.live_log_verified ? 'Verified Intact' : 'Anomaly Detected'}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Verified Checkpoints / Leaves</span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#0B1F33]">
              {data.checks.checkpoint_count} CPs · {data.checks.tree_size} Leaves
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Zero-PII Leaf Audit</span>
            <span className="text-sm font-bold text-[#0B1F33]">
              {data.checks.zero_pii_leaves ? '0 Violations' : 'Violation Found'}
            </span>
          </div>
        </div>
      )}

      {/* Isolated Security Testing / Simulation Panel */}
      <section className="bg-white border border-amber-300 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <FlaskConical className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[#0B1F33]">
                DEMO / SECURITY TESTING SANDBOX (Isolated from Live Log)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                All four tamper scenarios run in an isolated sandbox dataset to demonstrate cryptographic detection without corrupting genuine records.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={running !== null || !canAudit}
            onClick={handleClearSimulations}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Simulation Alerts
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {scenarios.map((sc) => (
            <div
              key={sc.id}
              className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3 bg-slate-50/50"
            >
              <div>
                <h3 className="text-sm font-bold text-[#0B1F33]">{sc.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{sc.desc}</p>
                <p className="text-[11px] text-[#DC2626] font-medium mt-2">
                  Expected Detection: {sc.expected}
                </p>
              </div>
              <button
                type="button"
                disabled={running !== null || !canAudit}
                onClick={() => handleSimulate(sc.id)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {running === sc.id ? 'Running Simulation…' : `Run ${sc.title}`}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Audit Event History + Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert className="w-4 h-4 text-[#12304A]" />
            <h2 className="text-base font-bold text-[#0B1F33]">Audit Event History</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Event ID</th>
                  <th className="py-2.5 px-3 font-semibold">Threat / Check Type</th>
                  <th className="py-2.5 px-3 font-semibold">Severity</th>
                  <th className="py-2.5 px-3 font-semibold">Monitor Result</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Loading audit events…
                    </td>
                  </tr>
                )}
                {(data?.events || []).map((ev) => (
                  <tr
                    key={ev.event_id}
                    className={`hover:bg-slate-50 cursor-pointer ${
                      selectedEvent?.event_id === ev.event_id ? 'bg-slate-50' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#0B1F33]">
                      {ev.event_id}
                      {ev.is_simulation && (
                        <span className="block text-[10px] text-[#D97706] font-sans">
                          Isolated Sandbox Simulation
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{ev.threat_type}</td>
                    <td className="py-2.5 px-3">
                      <StatusChip status={ev.severity} />
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-xs">{ev.monitor_result}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="text-[#0F766E] font-semibold hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Event Detail Inspector */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F33]">
            <AlertOctagon className="w-4 h-4 text-[#0F766E]" />
            <span>Cryptographic Evidence Inspector</span>
          </div>
          {selectedEvent ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#0B1F33]">{selectedEvent.event_id}</span>
                <StatusChip status={selectedEvent.severity} />
              </div>
              <p className="text-slate-600">{selectedEvent.monitor_result}</p>
              <p className="font-mono text-[11px] text-slate-500">
                Detected: {new Date(selectedEvent.detected_at).toLocaleString()}
              </p>
              <pre className="bg-[#0B1F33] text-slate-100 p-3 rounded-lg text-[11px] font-mono overflow-x-auto max-h-80">
                {JSON.stringify(selectedEvent.evidence, null, 2)}
              </pre>
            </div>
          ) : (
            <p className="text-xs text-slate-500 leading-relaxed">
              Select any audit event or run a sandbox attack simulation to inspect cryptographic mismatch evidence, root comparisons, and witness rejections.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
