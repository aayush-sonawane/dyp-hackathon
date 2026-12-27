import { useQueryClient } from '@tanstack/react-query';
import { Lock, RotateCcw, Scale, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { LegalBoundaryNotice, OfflineConsistencyNotice } from '../components/DisclaimerBanner';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

const LEGAL_FRAMEWORKS = [
  {
    act: 'Digital Personal Data Protection Act, 2023 (DPDPA)',
    boundary:
      'GovCT applies data minimization and purpose limitation by keeping all personal data off the public transparency log via salted SHA-256 commitments (128-bit+ random salt). Full statutory compliance requires organizational Data Fiduciary controls and legal review.',
  },
  {
    act: 'Information Technology Act, 2000 (IT Act)',
    boundary:
      'Electronic records and Ed25519 signatures provide technical authenticity and tamper evidence. Statutory recognition of specific digital/electronic signature classes depends on Certifying Authority rules and departmental notifications.',
  },
  {
    act: 'Bharatiya Sakshya Adhiniyam, 2023 (BSA)',
    boundary:
      'Admissibility and proof of electronic records in judicial proceedings require statutory certification and chain-of-custody procedures beyond cryptographic Merkle proofs alone.',
  },
  {
    act: 'Aadhaar Privacy & RTI Disclosure Principles',
    boundary:
      'Aadhaar numbers, phone numbers, personal addresses, and RTI applicant identities are strictly barred from public log leaves. Exemption/disclosure determinations remain under the Public Information Officer and RTI Act, 2005.',
  },
  {
    act: 'Statutory Record Retention & Pre-Commitment Truth',
    boundary:
      'GovCT detects post-commitment tampering, deletion, reordering, and split-view equivocation. It cannot independently verify factual accuracy entered by an officer before signing and commitment.',
  },
];

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [resetting, setResetting] = useState(false);

  async function handleReset() {
    setResetting(true);
    try {
      await apiFetch('/demo/reset', { method: 'POST' });
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: 'Demo State Restored',
        message: 'Database reset to clean Maharashtra baseline (15 leaves, 3 checkpoints).',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Reset Failed',
        message: err instanceof Error ? err.message : 'Unable to reset database.',
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Security, Privacy &amp; Legal Guardrails
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Explicit architectural boundaries, Indian statutory context, cryptographic specifications, and prototype reset controls.
        </p>
      </div>

      <LegalBoundaryNotice />
      <OfflineConsistencyNotice />

      {/* Legal Context Grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#0F766E]" />
          <h2 className="text-base font-bold text-[#0B1F33]">
            Indian Statutory &amp; Regulatory Context
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LEGAL_FRAMEWORKS.map((item) => (
            <div key={item.act} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <h3 className="text-sm font-bold text-[#0B1F33]">{item.act}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{item.boundary}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Cryptographic Architecture Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">Cryptographic Baselines</h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-700">
            <li>
              <strong>Salted Commitment (FR-1):</strong>{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">
                SHA-256(salt || 0x00 || canonical_payload)
              </code>{' '}
              with 128-bit+ CSPRNG salt.
            </li>
            <li>
              <strong>Domain-Separated Merkle Tree (FR-2):</strong>{' '}
              Leaf <code className="font-mono bg-slate-100 px-1 rounded">SHA-256(0x00 || leaf_bytes)</code>, Parent{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">SHA-256(0x01 || left || right)</code>.
            </li>
            <li>
              <strong>Signatures (FR-3):</strong> Ed25519 over commitments, checkpoint tree heads, and witness co-signatures.
            </li>
            <li>
              <strong>Append-Only History (FR-4):</strong> Corrections and revocations append new linked leaves via{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">supersedes_record_id</code> and{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">supersedes_leaf_index</code>.
            </li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#12304A]" />
              <h2 className="text-base font-bold text-[#0B1F33]">Demo Environment Controls</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Resetting demo data restores the clean 12-record, 15-leaf, 3-checkpoint Maharashtra baseline across Revenue, Municipal, Education, and RTI departments and clears any security simulation alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            {resetting ? 'Restoring Clean Demo Data…' : 'Reset Demo Data to Clean Baseline'}
          </button>
        </div>
      </div>
    </div>
  );
}
