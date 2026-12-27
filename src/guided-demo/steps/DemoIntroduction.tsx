import {
  ArrowRight,
  Building2,
  FileCheck2,
  Fingerprint,
  GitCommitHorizontal,
  ListTree,
  Play,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';

interface DemoIntroductionProps {
  onStart: () => void;
}

const WORKFLOW_STAGES = [
  { icon: Building2, title: 'Department', desc: 'Issues record & signs commitment' },
  { icon: Fingerprint, title: 'Commitment', desc: 'Salted SHA-256 + Ed25519' },
  { icon: ListTree, title: 'Transparency Log', desc: 'Append-only Merkle tree' },
  { icon: QrCode, title: 'QR / Proof Bundle', desc: 'Offline JSON proof artifact' },
  { icon: FileCheck2, title: 'Independent Verify', desc: 'Citizen / employer checks proof' },
];

export function DemoIntroduction({ onStart }: DemoIntroductionProps) {
  return (
    <div className="space-y-4">
      <div className="bg-[#0B1F33] text-white rounded-xl p-6 border border-[#12304A]">
        <p className="text-xs font-medium text-[#5EEAD4]">
          End-to-End Interactive Certificate Walkthrough
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">
          Why issuer-only verification isn&apos;t enough.
        </h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-3xl">
          Follow a synthetic Degree Certificate (<strong className="font-mono text-white">EDU-2026-0491</strong>) issued to{' '}
          <strong className="text-white">Aarav Sharma</strong> (synthetic demo identity) from creation through cryptographic signing, employer verification, version correction, tamper detection, revocation, witness co-signing, and auxiliary anomaly monitoring.
        </p>

        {/* Animated Workflow */}
        <div className="mt-6 pt-5 border-t border-white/10">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-3">
            GovCT Verification Flow
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <motion.div
                  key={stage.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.08, duration: 0.28 }}
                  className="relative bg-[#12304A] border border-white/10 rounded-lg p-3"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 text-[#5EEAD4]" />
                    <span className="font-mono text-[10px] text-slate-400">0{idx + 1}</span>
                  </div>
                  <p className="text-xs font-bold text-white mt-2">{stage.title}</p>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{stage.desc}</p>
                  {idx < WORKFLOW_STAGES.length - 1 && (
                    <ArrowRight
                      className="hidden sm:block w-3.5 h-3.5 text-[#5EEAD4]/70 absolute -right-2 top-1/2 -translate-y-1/2 z-10"
                      aria-hidden="true"
                    />
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-sm font-semibold transition-colors"
          >
            <Play className="w-4 h-4" />
            Start Demo
          </button>
          <span className="text-xs text-slate-300">
            12 interactive steps · Real SHA-256, Ed25519 &amp; RFC 6962 proofs in an isolated sandbox
          </span>
        </div>
      </div>

      {/* Problem vs GovCT Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
            <h3 className="text-sm font-bold text-[#0B1F33]">Traditional Digital Records &amp; Issuer-Only QR</h3>
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li>• A database administrator or compromised server can silently alter, backdate, or delete a certificate.</li>
            <li>• An issuer-only QR code simply asks the same department server: &ldquo;Do you say this record is valid?&rdquo;</li>
            <li>• Different verifiers can be shown conflicting versions (split-view) with no independent proof.</li>
          </ul>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#15803D]" />
            <h3 className="text-sm font-bold text-[#0B1F33]">GovCT Independently Verifiable History</h3>
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li>• Every issuance, correction, and revocation appends a salted commitment to a Merkle transparency log.</li>
            <li>• Signed checkpoints and witness co-signatures detect rewritten, reordered, or deleted entries.</li>
            <li>• Zero personal data (PII) appears in the public log—private fields stay off-log or inside user proof bundles.</li>
          </ul>
        </div>
      </div>

      {/* Stakeholder Roles */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#0B1F33] mb-3">
          Stakeholders in This Demonstration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <Building2 className="w-4 h-4 text-[#0F766E]" />
            <p className="font-bold text-[#0B1F33] mt-2">Education Department (Issuer)</p>
            <p className="text-slate-600 mt-1">
              Issues EDU-2026-0491, signs the commitment with Ed25519, and logs corrections or revocations as linked entries.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <Users className="w-4 h-4 text-[#12304A]" />
            <p className="font-bold text-[#0B1F33] mt-2">Aarav Sharma (Student / Citizen)</p>
            <p className="text-slate-600 mt-1">
              Synthetic identity receiving the degree certificate and portable offline JSON proof bundle.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <GitCommitHorizontal className="w-4 h-4 text-[#15803D]" />
            <p className="font-bold text-[#0B1F33] mt-2">Employer &amp; Monitors (Verifiers)</p>
            <p className="text-slate-600 mt-1">
              Independently verify commitments, signatures, inclusion proofs, and checkpoint consistency without trusting the issuer alone.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
