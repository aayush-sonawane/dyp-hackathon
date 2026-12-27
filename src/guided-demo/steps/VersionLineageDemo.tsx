import { ArrowRight, CheckCircle2, GitCommitHorizontal, History } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { verifyConsistencyProof } from '../../crypto/merkle';
import type { SandboxState } from '../types';

interface VersionLineageDemoProps {
  sandbox: SandboxState;
  onCreateCorrection: (updates: { institution: string; program: string }, reason: string) => void;
}

export function VersionLineageDemo({
  sandbox,
  onCreateCorrection,
}: VersionLineageDemoProps) {
  const v1 = sandbox.v1Entry!;
  const v2 = sandbox.v2Entry;
  const [institution, setInstitution] = useState('Maharashtra Institute of Public Technology, Pune (Demo)');
  const [program, setProgram] = useState('B.Tech — Computer Science & Engineering (Honours)');
  const [reason, setReason] = useState('Clerical update: added campus city suffix and Honours designation');
  const [selectedVersion, setSelectedVersion] = useState<'v1' | 'v2'>(v2 ? 'v2' : 'v1');

  function handleSubmitCorrection() {
    onCreateCorrection({ institution, program }, reason);
    setSelectedVersion('v2');
  }

  const activeEntry = selectedVersion === 'v2' && v2 ? v2 : v1;
  const consistencyOk = sandbox.consistencyV1ToV2
    ? verifyConsistencyProof(sandbox.consistencyV1ToV2)
    : false;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Append-Only Correction &amp; Version Lineage
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Zero silent overwrites · Linked history
          </span>
        </div>

        {/* Correction Form (before v2 is appended) */}
        {!v2 ? (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Submit a clerical correction to a synthetic non-sensitive field on <strong className="font-mono text-[#0B1F33]">{v1.public_leaf.record_id}</strong>. GovCT appends a brand-new linked leaf <strong>v2</strong> while keeping <strong>v1</strong> permanently verifiable.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="corr-inst" className="block font-semibold text-slate-700 mb-1">
                  Updated Institution Name
                </label>
                <input
                  id="corr-inst"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label htmlFor="corr-prog" className="block font-semibold text-slate-700 mb-1">
                  Updated Program Designation
                </label>
                <input
                  id="corr-prog"
                  type="text"
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="corr-reason" className="block font-semibold text-slate-700 mb-1">
                  Correction Order / Reason (Synthetic)
                </label>
                <input
                  id="corr-reason"
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleSubmitCorrection}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold transition-colors"
            >
              <GitCommitHorizontal className="w-4 h-4" />
              Issue Linked Correction (Append v2)
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Interactive Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
              <button
                type="button"
                onClick={() => setSelectedVersion('v1')}
                className={`md:col-span-5 text-left p-4 rounded-xl border transition-colors ${
                  selectedVersion === 'v1'
                    ? 'bg-amber-50/70 border-[#B45309]'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-[#0B1F33]">v1 (Leaf #{v1.leaf_index})</span>
                  <StatusChip status="SUPERSEDED" />
                </div>
                <p className="text-xs text-slate-600 mt-2">{v1.payload.institution}</p>
                <p className="text-[11px] font-mono text-slate-500 mt-1">
                  CP #{v1.checkpoint.checkpoint_id} · Tree Size {v1.checkpoint.tree_size} · Still Verifiable
                </p>
              </button>

              <div className="md:col-span-1 flex flex-col items-center justify-center text-[#0F766E]">
                <ArrowRight className="w-5 h-5 rotate-90 md:rotate-0" />
                <span className="text-[10px] font-mono mt-0.5">links</span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedVersion('v2')}
                className={`md:col-span-5 text-left p-4 rounded-xl border transition-colors ${
                  selectedVersion === 'v2'
                    ? 'bg-emerald-50/70 border-[#15803D]'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-[#0B1F33]">v2 (Leaf #{v2.leaf_index})</span>
                  <StatusChip status="CORRECTED" />
                </div>
                <p className="text-xs text-slate-700 mt-2">{v2.payload.institution}</p>
                <p className="text-[11px] font-mono text-[#15803D] mt-1">
                  CP #{v2.checkpoint.checkpoint_id} · Tree Size {v2.checkpoint.tree_size} · Active Latest
                </p>
              </button>
            </div>

            {/* RFC 6962 Consistency Proof Verification */}
            {sandbox.consistencyV1ToV2 && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span>
                    <strong>RFC 6962 Consistency Proof (CP #1 → CP #2):</strong> Proves tree size {sandbox.consistencyV1ToV2.to_size} strictly extends tree size {sandbox.consistencyV1ToV2.from_size} without erasing v1.
                  </span>
                </div>
                <StatusChip status={consistencyOk ? 'VERIFIED' : 'FAIL'} />
              </div>
            )}

            {/* Selected Version Detail Card */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="font-bold text-[#0B1F33]">
                  Historical Inspection: {activeEntry.public_leaf.record_id} ({activeEntry.version_label})
                </span>
                <span className="font-mono text-slate-500">
                  Supersedes Leaf: {activeEntry.public_leaf.supersedes_leaf_index !== null ? `#${activeEntry.public_leaf.supersedes_leaf_index}` : 'None (Original)'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 block">Institution</span>
                  <span className="font-medium text-[#0B1F33]">{activeEntry.payload.institution}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Program</span>
                  <span className="font-medium text-[#0B1F33]">{activeEntry.payload.program}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Commitment Hash</span>
                  <HashDisplay value={activeEntry.commitment_hash} chars={12} />
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Checkpoint Root</span>
                  <HashDisplay value={activeEntry.checkpoint.root_hash} chars={12} />
                </div>
              </div>
              {activeEntry.reason && (
                <p className="text-slate-600 pt-1">
                  <strong>Correction Note:</strong> {activeEntry.reason}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
