import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

interface IssuerKeyInfo {
  kid: string;
  dept_id: string;
  dept_name: string;
  public_key_hex: string;
  status: 'ACTIVE' | 'RETIRED' | 'REVOKED';
  created_at: string;
  last_used_at: string | null;
  signed_count: number;
  revoked_reason: string | null;
}

export function KeyRegistryPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [busyKid, setBusyKid] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['keys'],
    queryFn: () =>
      apiFetch<{
        demo_key_notice: string;
        issuer_keys: IssuerKeyInfo[];
        log_authority: { log_id: string; public_key_hex: string; created_at: string };
      }>('/keys'),
  });

  const canManage = user && (user.role === 'SUPER_ADMIN' || user.role === 'DEPARTMENT_OFFICIAL');

  async function handleRotate(kid: string) {
    setBusyKid(kid);
    try {
      const res = await apiFetch<{ retired_kid: string; new_kid: string }>(`/keys/${kid}/rotate`, {
        method: 'POST',
      });
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: `Rotated ${res.retired_kid} → ${res.new_kid}`,
        message: 'Historical signatures remain verifiable under retired key.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Key Rotation Failed',
        message: err instanceof Error ? err.message : 'Unable to rotate key.',
      });
    } finally {
      setBusyKid(null);
    }
  }

  async function handleRevoke(kid: string) {
    setBusyKid(kid);
    try {
      await apiFetch(`/keys/${kid}/revoke`, {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Revoked via Key Registry lifecycle control; new signings blocked.',
        }),
      });
      await queryClient.invalidateQueries();
      pushToast({
        type: 'error',
        title: `Revoked Key ${kid}`,
        message: 'Any new record commitments with this key are now rejected.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Key Revocation Failed',
        message: err instanceof Error ? err.message : 'Unable to revoke key.',
      });
    } finally {
      setBusyKid(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Department Key Registry &amp; Lifecycle
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tracks Ed25519 public verification keys across ACTIVE, RETIRED, and REVOKED states. Private keys never leave the server or appear in the public log.
        </p>
      </div>

      {data && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-[#0B1F33]">Custody Boundary: </span>
            {data.demo_key_notice}
          </div>
        </div>
      )}

      {/* Log Authority Key Card */}
      {data?.log_authority && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <KeyRound className="w-4 h-4 text-[#0F766E]" />
              <span>Centralized Transparency Log Authority</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{data.log_authority.log_id}</span>
            </div>
            <h2 className="text-base font-bold text-[#0B1F33]">
              Checkpoint Signing Key (Ed25519)
            </h2>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-slate-500 block">Public Verification Key</span>
            <HashDisplay value={data.log_authority.public_key_hex} chars={14} />
          </div>
        </div>
      )}

      {/* Department Keys Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-bold text-[#0B1F33] mb-4">
          Department Issuer Keys
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Key ID (kid)</th>
                <th className="py-2.5 px-3 font-semibold">Department</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Public Key (Ed25519)</th>
                <th className="py-2.5 px-3 font-semibold">Signed</th>
                <th className="py-2.5 px-3 font-semibold">Last Used</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Lifecycle Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading key registry…
                  </td>
                </tr>
              )}
              {(data?.issuer_keys || []).map((k) => {
                const allowedForKey =
                  canManage && (user?.role === 'SUPER_ADMIN' || user?.dept_id === k.dept_id);
                return (
                  <tr key={k.kid} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-3 font-mono font-bold text-[#0B1F33]">
                      {k.kid}
                      {k.revoked_reason && (
                        <span className="block text-[10px] font-sans font-normal text-[#DC2626] mt-0.5 max-w-xs">
                          {k.revoked_reason}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      {k.dept_name} ({k.dept_id})
                    </td>
                    <td className="py-3 px-3">
                      <StatusChip status={k.status} />
                    </td>
                    <td className="py-3 px-3">
                      <HashDisplay value={k.public_key_hex} chars={10} />
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums font-semibold">
                      {k.signed_count}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-500">
                      {k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'Never'}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap space-x-2">
                      {k.status === 'ACTIVE' && (
                        <>
                          <button
                            type="button"
                            disabled={!allowedForKey || busyKid === k.kid}
                            onClick={() => handleRotate(k.kid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold disabled:opacity-40"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Rotate
                          </button>
                          <button
                            type="button"
                            disabled={!allowedForKey || busyKid === k.kid}
                            onClick={() => handleRevoke(k.kid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 hover:bg-red-50 text-[#DC2626] font-semibold disabled:opacity-40"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            Revoke
                          </button>
                        </>
                      )}
                      {k.status !== 'ACTIVE' && (
                        <span className="text-slate-400">Read-only historical key</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
