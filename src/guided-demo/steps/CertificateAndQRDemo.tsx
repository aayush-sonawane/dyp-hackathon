import { Award, Download, Eye, EyeOff, FileJson, Lock, QrCode, ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { downloadJsonFile } from '../../lib/api';
import type { SandboxState } from '../types';

interface CertificateAndQRDemoProps {
  sandbox: SandboxState;
  onBundleGenerated: () => void;
}

export function CertificateAndQRDemo({
  sandbox,
  onBundleGenerated,
}: CertificateAndQRDemoProps) {
  const entry = sandbox.v1Entry!;
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [bundleVisible, setBundleVisible] = useState(false);
  const [showPublicVsPrivate, setShowPublicVsPrivate] = useState(true);

  const verifyUrl = `${window.location.origin}/verify?recordId=${encodeURIComponent(entry.public_leaf.record_id)}&mode=QR&demo=sandbox`;

  useEffect(() => {
    QRCode.toDataURL(verifyUrl, {
      width: 192,
      margin: 1,
      color: { dark: '#0B1F33', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [verifyUrl]);

  function handleGenerateBundle() {
    setBundleVisible(true);
    onBundleGenerated();
  }

  function handleDownloadBundle() {
    downloadJsonFile(`govct-offline-bundle-${entry.public_leaf.record_id}.v1.json`, entry.offline_bundle);
  }

  return (
    <div className="space-y-4">
      {/* Realistic Certificate Preview */}
      <div className="bg-white border-2 border-[#0B1F33] rounded-xl overflow-hidden">
        {/* Institutional Header Band */}
        <div className="h-1 w-full flex">
          <div className="w-1/3 bg-[#E07A1F]" />
          <div className="w-1/3 bg-white" />
          <div className="w-1/3 bg-[#15803D]" />
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-8 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#0B1F33] text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5 text-[#5EEAD4]" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                    Education Department · Maharashtra (Synthetic Demo)
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F33]">Degree Certificate</h2>
                </div>
              </div>
              <StatusChip status="VERIFIED" />
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2 text-sm text-slate-700">
              <p>
                This certifies that{' '}
                <strong className="text-[#0B1F33]">{entry.payload.student_name}</strong>{' '}
                <span className="text-xs text-slate-400">(synthetic demo identity)</span> has satisfied all academic requirements for the award of:
              </p>
              <p className="text-base font-bold text-[#12304A]">{entry.payload.program}</p>
              <p className="text-xs text-slate-600">
                {entry.payload.institution} · Class: <strong>{entry.payload.degree_class}</strong> · CGPA:{' '}
                <strong className="font-mono">{entry.payload.cgpa}</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-500 block">Record ID</span>
                <span className="font-mono font-bold text-[#0B1F33]">{entry.public_leaf.record_id}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Issue Date</span>
                <span className="font-mono text-slate-800">{entry.payload.issue_date}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Version</span>
                <span className="font-mono font-bold text-[#0F766E]">{entry.version_label}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Log Anchor</span>
                <span className="font-mono text-slate-800 tabular-nums">
                  Leaf #{entry.leaf_index} · CP #{entry.checkpoint.checkpoint_id}
                </span>
              </div>
            </div>
          </div>

          {/* QR Verification Panel */}
          <div className="md:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F33]">
              <QrCode className="w-4 h-4 text-[#0F766E]" />
              <span>Independent Verification QR</span>
            </div>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Verification QR code for ${entry.public_leaf.record_id}`}
                className="w-36 h-36 mx-auto rounded-md border border-slate-200 bg-white p-1"
              />
            ) : (
              <div className="w-36 h-36 mx-auto bg-white border border-slate-200 rounded-md flex items-center justify-center text-xs text-slate-400">
                Generating QR…
              </div>
            )}
            <p className="text-[11px] font-mono text-slate-700">{entry.public_leaf.record_id}</p>
            <p className="text-[11px] text-slate-500 leading-snug">
              Scan to open verification portal or pair with the offline JSON proof bundle below.
            </p>
          </div>
        </div>
      </div>

      {/* Offline Proof Bundle Action & Distinction */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F33]">
              Portable Offline Proof Bundle (<code className="font-mono text-xs">govct-offline-bundle.v1.json</code>)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Packages the salted commitment, Ed25519 signature, Merkle inclusion proof, and witness-cosigned checkpoint for zero-network verification.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateBundle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold transition-colors"
            >
              <FileJson className="w-4 h-4" />
              Generate Offline Proof Bundle
            </button>
            {bundleVisible && (
              <button
                type="button"
                onClick={handleDownloadBundle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Download JSON
              </button>
            )}
          </div>
        </div>

        {/* Public vs Private Separation */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowPublicVsPrivate((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline mb-3"
          >
            {showPublicVsPrivate ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showPublicVsPrivate ? 'Hide' : 'Compare'} Public Log Data vs. Private Certificate Data
          </button>

          {showPublicVsPrivate && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-[#0B1F33]">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                  <span>Public Transparency Log (Zero PII)</span>
                </div>
                <ul className="space-y-1 text-slate-600 font-mono text-[11px]">
                  <li>record_id: {entry.public_leaf.record_id}</li>
                  <li>dept_id: {entry.public_leaf.dept_id}</li>
                  <li>version_label: {entry.public_leaf.version_label}</li>
                  <li>commitment_hash: {entry.commitment_hash.slice(0, 18)}…</li>
                  <li>student_name: <span className="text-[#15803D]">NOT PUBLISHED</span></li>
                  <li>cgpa / degree_class: <span className="text-[#15803D]">NOT PUBLISHED</span></li>
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-[#0B1F33]">
                  <Lock className="w-4 h-4 text-[#B45309]" />
                  <span>Private Certificate Payload (Inside User Bundle)</span>
                </div>
                <ul className="space-y-1 text-slate-700 font-mono text-[11px]">
                  <li>student_name: {entry.payload.student_name}</li>
                  <li>program: {entry.payload.program}</li>
                  <li>cgpa: {entry.payload.cgpa}</li>
                  <li>degree_class: {entry.payload.degree_class}</li>
                  <li>salt_hex: {entry.salt_hex.slice(0, 16)}…</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {bundleVisible && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Record Commitment</span>
                <div className="mt-1">
                  <HashDisplay value={entry.commitment_hash} chars={8} />
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Signature Key</span>
                <span className="font-mono font-bold text-[#0B1F33] block mt-1">{entry.kid}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Inclusion Proof</span>
                <span className="font-mono font-bold text-[#0F766E] block mt-1 tabular-nums">
                  Leaf #{entry.inclusion_proof.leaf_index} ({entry.inclusion_proof.hashes.length} sibling hashes)
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Signed Checkpoint</span>
                <span className="font-mono font-bold text-[#0B1F33] block mt-1 tabular-nums">
                  CP #{entry.checkpoint.checkpoint_id} · Size {entry.checkpoint.tree_size}
                </span>
              </div>
            </div>

            <pre className="bg-[#0B1F33] text-slate-100 p-3.5 rounded-lg font-mono text-[11px] max-h-64 overflow-auto leading-relaxed">
              {JSON.stringify(entry.offline_bundle, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
