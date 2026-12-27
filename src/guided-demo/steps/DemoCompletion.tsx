import { CheckCircle2, LayoutDashboard, RotateCcw, ShieldCheck } from 'lucide-react';
import { LegalBoundaryNotice } from '../../components/DisclaimerBanner';

interface DemoCompletionProps {
  onRestart: () => void;
  onReturnDashboard: () => void;
}

const CHECKLIST = [
  'Department-issued digital certificate (EDU-2026-0491, synthetic identity)',
  'Cryptographic commitment (salted SHA-256) and Ed25519 digital signature',
  'Append-only transparency record (Zero-PII RFC 6962 Merkle leaf)',
  'QR-based verification code tied to the certificate identifier',
  'Downloadable offline JSON proof bundle (govct-offline-bundle.v1.json)',
  'Independent employer cryptographic verification (6 sequential checks)',
  'Controlled tamper detection (commitment mismatch on cloned payload)',
  'Version correction (v1 → v2) and preserved historical lineage',
  'Revocation tracking in an isolated branch with auditable history',
  'Witness checkpoint co-signing (3/3 simulated) & split-view rejection',
  'Auxiliary AI-assisted anomaly monitoring (clearly separated from crypto)',
];

export function DemoCompletion({ onRestart, onReturnDashboard }: DemoCompletionProps) {
  return (
    <div className="space-y-4">
      <div className="bg-[#0B1F33] text-white rounded-xl p-6 sm:p-8 border border-[#12304A] space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F766E] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#5EEAD4]">Guided Demo Complete · 12 / 12 Steps</p>
            <h2 className="text-2xl font-bold tracking-tight mt-0.5">
              Complete Certificate Lifecycle Verified
            </h2>
          </div>
        </div>

        <blockquote className="border-l-2 border-[#5EEAD4] pl-4 text-base sm:text-lg font-medium text-slate-100 leading-relaxed">
          &ldquo;GovCT makes government records independently verifiable, tamper-evident and historically transparent without requiring blockchain consensus.&rdquo;
        </blockquote>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Guided Demo
          </button>
          <button
            type="button"
            onClick={onReturnDashboard}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-[#0B1F33] text-sm font-semibold transition-colors"
          >
            <LayoutDashboard className="w-4 h-4" />
            Return to Main Dashboard
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0B1F33]">
          What You Experienced in This Walkthrough
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {CHECKLIST.map((item) => (
            <div key={item} className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200/70">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              <span className="text-slate-700 leading-snug">{item}</span>
            </div>
          ))}
        </div>
      </div>

      <LegalBoundaryNotice />
    </div>
  );
}
