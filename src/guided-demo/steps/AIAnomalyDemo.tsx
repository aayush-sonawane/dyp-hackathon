import { Activity, AlertTriangle, ArrowRight, Eye, Info, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusChip } from '../../components/StatusChip';
import { generateSyntheticAnomalyDataset } from '../engine';

const PIPELINE = [
  { label: 'Synthetic Metadata', sub: 'Counts, intervals, off-hours ratio' },
  { label: 'Isolation Forest', sub: 'Simulated path-length scoring' },
  { label: 'Anomaly Score', sub: '0.00 (normal) → 1.00 (outlier)' },
  { label: 'Auditor Review', sub: 'Human review required' },
];

export function AIAnomalyDemo() {
  const [spikeLevel, setSpikeLevel] = useState<'baseline' | 'severe'>('baseline');
  const dataset = useMemo(
    () => generateSyntheticAnomalyDataset(spikeLevel === 'severe' ? 1.35 : 1),
    [spikeLevel],
  );
  const flaggedPoint = dataset.find((d) => d.flagged) || dataset[7];

  return (
    <div className="space-y-4">
      {/* Clear Layer Separation Banner */}
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
        <Info className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">
            Auxiliary AI Monitoring Layer — Clearly Separate from Cryptographic Security
          </p>
          <p className="leading-relaxed">
            This demonstration uses <strong>simulated Isolation Forest-style scoring</strong> running deterministically in the browser on synthetic metadata (not a live Python scikit-learn service). <strong>AI does not determine cryptographic validity, does not prove fraud, and never replaces SHA-256 / Ed25519 / Merkle verification.</strong> Human auditor review is always required.
          </p>
        </div>
      </div>

      {/* Flow Diagram */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Operational Anomaly Detection (Simulated Isolation Forest)
            </h2>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setSpikeLevel('baseline')}
              className={`px-3 py-1.5 rounded-md font-semibold ${
                spikeLevel === 'baseline' ? 'bg-white text-[#0B1F33] shadow-sm' : 'text-slate-600'
              }`}
            >
              Demo Spike (1x)
            </button>
            <button
              type="button"
              onClick={() => setSpikeLevel('severe')}
              className={`px-3 py-1.5 rounded-md font-semibold ${
                spikeLevel === 'severe' ? 'bg-white text-[#DC2626] shadow-sm' : 'text-slate-600'
              }`}
            >
              Amplify Burst (1.35x)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          {PIPELINE.map((p, idx) => (
            <div key={p.label} className="relative bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
              <p className="font-bold text-[#0B1F33]">{p.label}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{p.sub}</p>
              {idx < PIPELINE.length - 1 && (
                <ArrowRight
                  className="hidden sm:block w-3.5 h-3.5 text-slate-400 absolute -right-2 top-1/2 -translate-y-1/2 z-10"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>

        {/* Anomaly Score Chart */}
        <div className="h-60 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dataset}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip
                formatter={(value: unknown) => [Number(value).toFixed(2), 'Anomaly Score']}
              />
              <ReferenceLine
                y={0.65}
                stroke="#DC2626"
                strokeDasharray="4 4"
                label={{ value: 'Review Threshold (0.65)', fontSize: 10, fill: '#DC2626', position: 'insideTopLeft' }}
              />
              <Bar dataKey="isolationScore" radius={[4, 4, 0, 0]}>
                {dataset.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.flagged ? '#DC2626' : '#0F766E'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Example Anomaly Alert */}
      <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#DC2626]" />
            <h3 className="text-sm font-bold text-[#0B1F33]">
              Flagged Operational Pattern — Human Auditor Review Recommended
            </h3>
          </div>
          <StatusChip status="WARNING" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Date / Dept</span>
            <span className="font-mono font-bold text-[#0B1F33]">
              {flaggedPoint.date} · {flaggedPoint.department}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
            <span className="text-red-800 block">Issuance / Revocations</span>
            <span className="font-mono font-bold text-[#DC2626] tabular-nums">
              {flaggedPoint.issuanceCount} / {flaggedPoint.revocationCount}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
            <span className="text-red-800 block">Off-Hours Share</span>
            <span className="font-mono font-bold text-[#DC2626] tabular-nums">
              {Math.round(flaggedPoint.offHoursRatio * 100)}%
            </span>
          </div>
          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
            <span className="text-red-800 block">Anomaly Score</span>
            <span className="font-mono font-bold text-[#DC2626] tabular-nums">
              {flaggedPoint.isolationScore.toFixed(2)} (path {flaggedPoint.avgPathLength})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-start gap-2 text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
            <span>
              <strong>Cryptographic Layer:</strong> Decides whether a certificate&apos;s commitment, signature, and Merkle inclusion proof are mathematically valid.
            </span>
          </div>
          <div className="flex items-start gap-2 text-slate-600">
            <Eye className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <span>
              <strong>AI Monitoring Layer:</strong> Only flags unusual aggregate operational patterns (spikes, sudden revocation bursts) for human auditors to investigate.
            </span>
          </div>
        </div>
      </div>

      {/* Synthetic Metadata Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
        <h3 className="text-sm font-bold text-[#0B1F33] mb-3">
          Synthetic Departmental Metadata Sample
        </h3>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-semibold">Date</th>
              <th className="py-2 px-3 font-semibold">Dept</th>
              <th className="py-2 px-3 font-semibold">Issued</th>
              <th className="py-2 px-3 font-semibold">Revoked</th>
              <th className="py-2 px-3 font-semibold">Off-Hours</th>
              <th className="py-2 px-3 font-semibold">Score</th>
              <th className="py-2 pl-3 font-semibold">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataset.map((row) => (
              <tr key={row.id} className={row.flagged ? 'bg-red-50/50' : ''}>
                <td className="py-2 pr-3 font-mono">{row.date}</td>
                <td className="py-2 px-3 font-mono font-semibold text-[#0B1F33]">{row.department}</td>
                <td className="py-2 px-3 font-mono tabular-nums">{row.issuanceCount}</td>
                <td className="py-2 px-3 font-mono tabular-nums">{row.revocationCount}</td>
                <td className="py-2 px-3 font-mono tabular-nums">{Math.round(row.offHoursRatio * 100)}%</td>
                <td className={`py-2 px-3 font-mono font-bold tabular-nums ${row.flagged ? 'text-[#DC2626]' : 'text-[#15803D]'}`}>
                  {row.isolationScore.toFixed(2)}
                </td>
                <td className="py-2 pl-3 text-slate-600">{row.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
