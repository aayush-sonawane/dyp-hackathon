import { AlertTriangle, CheckCircle2, Shield, UserCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ROLE_CAPABILITIES: Record<string, string[]> = {
  SUPER_ADMIN: [
    'Monitor all 4 departments and the global Merkle transparency log',
    'Inspect checkpoints, witness co-signatures, audit alerts, and key registry',
    'Issue records, rotate/revoke keys, and manage security simulation resets',
  ],
  DEPARTMENT_OFFICIAL: [
    'Issue new v1 certificates/records, v2 corrections, and revocations for assigned department',
    'Generate salted SHA-256 commitments and sign using department Ed25519 key',
    'Export offline verification bundles and inspect department signing history',
  ],
  WITNESS: [
    'Inspect pending and historical checkpoints',
    'Verify log signatures, monotonic tree growth, and RFC 6962 consistency proofs',
    'Co-sign valid checkpoints or explicitly reject inconsistent tree roots',
  ],
  AUDITOR: [
    'Run independent consistency, leaf-order, and zero-PII log audits',
    'Trigger isolated security simulations (Tampering, Deletion, Reordering, Split-View)',
    'Export audit reports and inspect record correction/revocation lineage',
  ],
  CITIZEN: [
    'Verify any record online by Record ID or QR reference without departmental login',
    'Inspect cryptographic proofs, public metadata, and full correction/revocation history',
    'Verify exported govct-offline-bundle.v1.json files locally with zero network access',
  ],
};

export function LoginPage() {
  const { user, accounts, loginAs, logout } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  async function handleSelect(userId: string) {
    try {
      const loggedIn = await loginAs(userId);
      pushToast({
        type: 'success',
        title: `Signed in as ${loggedIn.display_name}`,
        message: `Active role: ${loggedIn.role}${loggedIn.dept_id ? ` (${loggedIn.dept_id})` : ''}`,
      });
      navigate('/');
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sign-in failed',
        message: err instanceof Error ? err.message : 'Unable to switch demo role.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0B1F33]">
              Demo Role &amp; Access Control Portal
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Switch between GovCT stakeholder personas to test role-based issuance, witness co-signing, independent auditing, and citizen verification.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => {
                logout();
                pushToast({ type: 'info', title: 'Switched to Public Citizen Mode' });
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Sign Out to Public Mode
            </button>
          )}
        </div>

        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          <p className="text-xs text-amber-950 leading-relaxed">
            <span className="font-semibold">Prototype Authentication Notice: </span>
            These accounts are clearly labelled demo identities for hackathon walkthroughs and RBAC testing. They do not represent production government SSO, Parichay, or Aadhaar-based identity verification.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {accounts.map((acc) => {
          const isCurrent = user?.user_id === acc.user_id;
          const caps = ROLE_CAPABILITIES[acc.role] || [];
          return (
            <div
              key={acc.user_id}
              className={`bg-white rounded-xl p-5 border transition-colors ${
                isCurrent ? 'border-[#0F766E] ring-1 ring-[#0F766E]/20' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#12304A]">{acc.role}</span>
                    {acc.dept_id && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{acc.dept_id}</span>
                      </>
                    )}
                    {acc.witness_id && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{acc.witness_id}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[#0B1F33] mt-1">{acc.display_name}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{acc.title}</p>
                </div>
                {isCurrent ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Active
                  </span>
                ) : (
                  <Shield className="w-4 h-4 text-slate-300 shrink-0" />
                )}
              </div>

              <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                {caps.map((c) => (
                  <li key={c} className="flex items-start gap-2">
                    <span className="text-[#0F766E] font-bold">•</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-500">{acc.username}</span>
                <button
                  type="button"
                  onClick={() => handleSelect(acc.user_id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-[#0F766E] text-white hover:bg-[#0d645d]'
                      : 'bg-[#12304A] text-white hover:bg-[#0B1F33]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {isCurrent ? 'Continue as Active' : 'Sign In as Demo Role'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
