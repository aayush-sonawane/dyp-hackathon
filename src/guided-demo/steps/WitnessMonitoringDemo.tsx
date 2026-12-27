import { AlertOctagon, CheckCircle2, ShieldAlert, Users, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { simulateWitnessAndConflict } from '../engine';
import type { SandboxState } from '../types';

interface WitnessMonitoringDemoProps {
  sandbox: SandboxState;
}

export function WitnessMonitoringDemo({ sandbox }: WitnessMonitoringDemoProps) {
  const [viewMode, setViewMode] = useState<'valid' | 'conflict'>('valid');
  const result = useMemo(() => simulateWitnessAndConflict(sandbox), [sandbox]);
  const validCount = result.validWitnessChecks.filter((w) => w.verified).length;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F766E]" />
            <div>
              <h2 className="text-base font-bold text-[#0B1F33]">
                Simulated Witness Co-Signing &amp; Monitor Detection
              </h2>
              <p className="text-[11px] text-slate-500">
                Simulated witness infrastructure using synthetic node labels with real Ed25519 co-signatures.
              </p>
            </div>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('valid')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                viewMode === 'valid'
                  ? 'bg-white text-[#15803D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Valid Checkpoint ({validCount}/3)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('conflict')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                viewMode === 'conflict'
                  ? 'bg-white text-[#DC2626] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Conflicting Split-View
            </button>
          </div>
        </div>

        {/* Checkpoint Header Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Checkpoint Tree Size</span>
            <span className="font-mono text-lg font-bold text-[#0B1F33] tabular-nums">
              {result.validCheckpoint.tree_size} leaves
            </span>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">
              {viewMode === 'valid' ? 'Signed Merkle Root' : 'Forged Conflicting Root'}
            </span>
            <div className="mt-1">
              <HashDisplay
                value={
                  viewMode === 'valid'
                    ? result.validCheckpoint.root_hash
                    : result.conflictingCheckpoint.root_hash
                }
                chars={10}
              />
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Witness Consensus</span>
            <div className="mt-1">
              {viewMode === 'valid' ? (
                <StatusChip status={`${validCount} SIGNED`} />
              ) : (
                <StatusChip status="REJECTED" />
              )}
            </div>
          </div>
        </div>

        {viewMode === 'valid' ? (
          <div className="space-y-2.5">
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-[#15803D] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                3/3 simulated witness co-signatures cryptographically verified over Checkpoint #{result.validCheckpoint.checkpoint_id}.
              </span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {result.validWitnessChecks.map((w) => (
                <div key={w.witness_id} className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[#0B1F33]">{w.witness_id}</span>
                      <span className="text-slate-500">· {w.name}</span>
                    </div>
                    <p className="text-slate-600">{w.reason}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <HashDisplay value={w.signature_hex} chars={8} />
                    <StatusChip status={w.verified ? 'SIGNED' : 'FAIL'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-300 flex items-start gap-3 text-xs"
            >
              <AlertOctagon className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[#DC2626]">
                  SPLIT-VIEW EQUIVOCATION DETECTED — CHECKPOINT REJECTED
                </h3>
                <p className="text-red-900 mt-0.5 leading-relaxed">
                  A synthetic compromised log attempted to serve a different Merkle root hash for the <strong>exact same tree size ({result.validCheckpoint.tree_size})</strong>. Because independent witnesses already hold a signed commitment to the original root, every witness rejects the conflicting checkpoint.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200 space-y-1">
                <span className="font-bold text-[#15803D] block">Previously Witnessed Root (Size {result.validCheckpoint.tree_size})</span>
                <HashDisplay value={result.validCheckpoint.root_hash} full />
              </div>
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-1">
                <span className="font-bold text-[#DC2626] block">Conflicting Root Presented (Size {result.conflictingCheckpoint.tree_size})</span>
                <HashDisplay value={result.conflictingCheckpoint.root_hash} full />
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-red-200 rounded-xl overflow-hidden">
              {result.conflictChecks.map((w) => (
                <div key={w.witness_id} className="p-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2 bg-white text-xs">
                  <div className="flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-mono font-bold text-[#0B1F33]">{w.witness_id}</span>{' '}
                      <span className="text-slate-500">· {w.organization}</span>
                      <p className="text-slate-600 mt-0.5">{w.reason}</p>
                    </div>
                  </div>
                  <StatusChip status="REJECTED" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-[11px] text-slate-600">
          <ShieldAlert className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
          <span>
            <strong>Simulation Disclosure:</strong> Witness nodes above are synthetic demo labels operating inside an isolated browser sandbox (using real Ed25519 keys for signing/verification). Production deployments require independent external organizations running separate witness services.
          </span>
        </div>
      </div>
    </div>
  );
}
