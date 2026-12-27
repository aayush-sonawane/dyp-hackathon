import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  GitBranch,
  QrCode,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LegalBoundaryNotice } from '../components/DisclaimerBanner';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { verifyOfflineBundle } from '../crypto/verifyBundle';
import type { OfflineVerificationReport, SignedCheckpoint, VerificationOutcome } from '../crypto/types';
import { apiFetch, downloadJsonFile } from '../lib/api';

interface OnlineVerificationResponse {
  outcome: VerificationOutcome;
  valid: boolean;
  record_id: string;
  message?: string;
  dept_id?: string;
  dept_name?: string;
  record_category?: string;
  version_label?: string;
  entry_kind?: string;
  kid?: string;
  key_status?: string;
  leaf_index?: number;
  commitment_hash?: string;
  leaf_hash?: string;
  committed_at?: string;
  public_metadata?: Record<string, string | number | boolean>;
  canonical_payload?: Record<string, unknown>;
  inclusion_proof?: {
    leaf_index: number;
    tree_size: number;
    leaf_hash: string;
    root_hash: string;
    hashes: string[];
  };
  checkpoint?: SignedCheckpoint;
  witness_checks?: Array<{
    witness_id: string;
    witness_name: string;
    status: string;
    verified: boolean;
  }>;
  lineage?: Array<{
    version_label: string;
    entry_kind: string;
    leaf_index: number;
    reason: string;
    committed_at: string;
  }>;
  checks: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
  legal_disclaimer: string;
}

const SAMPLE_RECORDS = [
  { id: 'EDU-CERT-2026-001', label: 'EDU-CERT-2026-001 (Valid)' },
  { id: 'LAND-MH-2026-001', label: 'LAND-MH-2026-001 (Corrected v2)' },
  { id: 'MUNI-CERT-2026-003', label: 'MUNI-CERT-2026-003 (Revoked)' },
  { id: 'RTI-REPLY-2026-001', label: 'RTI-REPLY-2026-001 (RTI Reply)' },
];

export function VerifyRecordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialRecordId = searchParams.get('recordId') || 'EDU-CERT-2026-001';
  const initialLeafIndex = searchParams.get('leafIndex') || '';
  const initialMode = searchParams.get('mode') === 'QR' ? 'QR' : 'ONLINE';

  const [inputId, setInputId] = useState(initialRecordId);
  const [qrInput, setQrInput] = useState('');
  const [activeQuery, setActiveQuery] = useState({
    recordId: initialRecordId,
    leafIndex: initialLeafIndex,
    mode: initialMode,
  });
  const [offlineResult, setOfflineResult] = useState<OfflineVerificationReport | null>(null);

  useEffect(() => {
    const rId = searchParams.get('recordId');
    const lIdx = searchParams.get('leafIndex') || '';
    if (rId) {
      setInputId(rId);
      setActiveQuery({
        recordId: rId,
        leafIndex: lIdx,
        mode: searchParams.get('mode') === 'QR' ? 'QR' : 'ONLINE',
      });
    }
  }, [searchParams]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['verify-record', activeQuery.recordId, activeQuery.leafIndex, activeQuery.mode],
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeQuery.leafIndex) params.set('leaf_index', activeQuery.leafIndex);
      if (activeQuery.mode === 'QR') params.set('mode', 'QR');
      return apiFetch<OnlineVerificationResponse>(
        `/records/${encodeURIComponent(activeQuery.recordId)}/verify?${params.toString()}`,
      );
    },
    enabled: Boolean(activeQuery.recordId),
  });

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOfflineResult(null);
    const cleaned = inputId.trim();
    if (!cleaned) return;
    setSearchParams({ recordId: cleaned });
    setActiveQuery({ recordId: cleaned, leafIndex: '', mode: 'ONLINE' });
  }

  function handleQrSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOfflineResult(null);
    const raw = qrInput.trim();
    if (!raw) return;
    let extracted = raw;
    try {
      if (raw.includes('recordId=')) {
        const url = new URL(raw.startsWith('http') ? raw : `https://govct.in${raw.startsWith('/') ? '' : '/'}${raw}`);
        extracted = url.searchParams.get('recordId') || raw;
      }
    } catch {
      // treat raw text as record ID
    }
    setInputId(extracted);
    setSearchParams({ recordId: extracted, mode: 'QR' });
    setActiveQuery({ recordId: extracted, leafIndex: '', mode: 'QR' });
  }

  function handleBundleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = verifyOfflineBundle(parsed);
        setOfflineResult(res);
      } catch {
        setOfflineResult(verifyOfflineBundle(null));
      }
    };
    reader.readAsText(file);
  }

  async function handleDownloadOfflineBundle() {
    if (!data?.record_id) return;
    const leafQ = data.leaf_index !== undefined ? `?leaf_index=${data.leaf_index}` : '';
    const bundle = await apiFetch(
      `/records/${encodeURIComponent(data.record_id)}/offline-bundle${leafQ}`,
    );
    downloadJsonFile('govct-offline-bundle.v1.json', bundle);
  }

  function handleDownloadReport() {
    if (!data) return;
    downloadJsonFile(`govct-verification-report-${data.record_id}.json`, {
      generated_at: new Date().toISOString(),
      ...data,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Public Citizen Verification Portal
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Independently verify any public certificate, land record, municipal licence, or RTI reply without departmental login.
        </p>
      </div>

      {/* Verification Input Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Method 1: Record ID Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <label htmlFor="verify-record-input" className="block text-xs font-bold text-[#0B1F33]">
            1. Verify by Record ID
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="verify-record-input"
                type="text"
                value={inputId}
                onChange={(e) => setInputId(e.target.value)}
                placeholder="e.g. EDU-CERT-2026-001"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Verify Proof
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-500">Quick Examples:</span>
            {SAMPLE_RECORDS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setOfflineResult(null);
                  setInputId(s.id);
                  setSearchParams({ recordId: s.id });
                  setActiveQuery({ recordId: s.id, leafIndex: '', mode: 'ONLINE' });
                }}
                className="text-[11px] px-2.5 py-1 rounded-md border border-slate-200 hover:border-[#0F766E] text-slate-700 bg-slate-50 hover:bg-white transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>
        </form>

        {/* Method 2 & 3: QR Reference + Offline JSON Upload */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <form onSubmit={handleQrSubmit} className="space-y-2">
            <label htmlFor="verify-qr-input" className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F33]">
              <QrCode className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>2. QR Verification Reference</span>
            </label>
            <div className="flex gap-2">
              <input
                id="verify-qr-input"
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Paste QR URL or ?recordId=..."
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
              >
                Check QR
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-100">
            <label
              htmlFor="portal-bundle-upload"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F33] mb-2"
            >
              <Upload className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>3. Upload Offline Bundle JSON</span>
            </label>
            <input
              id="portal-bundle-upload"
              type="file"
              accept=".json,application/json"
              onChange={handleBundleUpload}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Offline Uploaded Result (if uploaded directly on portal) */}
      {offlineResult && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F33]">
                Local Offline Bundle Result: {offlineResult.record_id}
              </h2>
              <p className="text-xs text-slate-500">
                Verified locally in browser without network API calls against Checkpoint #{offlineResult.checkpoint_id}.
              </p>
            </div>
            <StatusChip status={offlineResult.outcome} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {offlineResult.checks.map((c) => (
              <div
                key={c.name}
                className="p-3 rounded-lg border border-slate-200 flex items-start gap-2.5 text-xs"
              >
                {c.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold text-[#0B1F33]">{c.name}</p>
                  <p className="text-slate-600 mt-0.5">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Online Cryptographic Verification Report */}
      {isLoading && (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 text-sm text-red-900">
          {error instanceof Error ? error.message : 'Verification request failed.'}
        </div>
      )}

      {data && !offlineResult && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
                <span>{data.dept_name || 'Transparency Registry'}</span>
                {data.record_category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{data.record_category}</span>
                  </>
                )}
                {data.version_label && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Version {data.version_label}</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold font-mono text-[#0B1F33] mt-1">
                {data.record_id}
              </h2>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <StatusChip status={data.outcome} />
              {data.leaf_index !== undefined && (
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Report
                </button>
              )}
              {data.leaf_index !== undefined && (
                <button
                  type="button"
                  onClick={handleDownloadOfflineBundle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Offline Bundle
                </button>
              )}
            </div>
          </div>

          {data.message && (
            <p className="text-sm text-slate-700">{data.message}</p>
          )}

          {/* Visual Cryptographic Verification Checklist */}
          {data.checks.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-[#0B1F33] mb-3">
                Cryptographic Verification Checklist
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.checks.map((chk) => (
                  <div
                    key={chk.name}
                    className={`p-3.5 rounded-lg border flex items-start gap-3 ${
                      chk.passed ? 'bg-emerald-50/40 border-emerald-200' : 'bg-red-50/40 border-red-200'
                    }`}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-[#0B1F33]">{chk.name}</p>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Proof Details & Authorized Payload */}
          {data.checkpoint && data.inclusion_proof && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              <div className="space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[#0B1F33]">
                  Merkle Proof &amp; Checkpoint Anchor
                </h3>
                <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Issuer Key ID</span>
                    <span className="font-mono font-semibold text-[#0B1F33]">
                      {data.kid} ({data.key_status})
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Merkle Leaf Index / Tree Size</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B1F33]">
                      Leaf #{data.leaf_index} of {data.inclusion_proof.tree_size}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Checkpoint</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B1F33]">
                      #{data.checkpoint.checkpoint_id} · {new Date(data.checkpoint.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div>
                      <span className="text-slate-500 block">Salted Commitment Hash</span>
                      <HashDisplay value={data.commitment_hash || ''} chars={14} />
                    </div>
                    <div>
                      <span className="text-slate-500 block">Signed Merkle Root</span>
                      <HashDisplay value={data.checkpoint.root_hash} chars={14} />
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Inclusion Audit Path ({data.inclusion_proof.hashes.length} sibling hashes)
                      </span>
                      <div className="mt-1 space-y-1">
                        {data.inclusion_proof.hashes.map((h, i) => (
                          <div key={`${h}-${i}`} className="font-mono text-[11px] text-slate-600">
                            [{i}] {h.slice(0, 24)}…{h.slice(-8)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Witness Verification */}
                {data.witness_checks && data.witness_checks.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-bold text-[#0B1F33]">Witness Co-Signatures Verified</p>
                    {data.witness_checks.map((w) => (
                      <div key={w.witness_id} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700">{w.witness_name}</span>
                        <StatusChip status={w.verified ? 'SIGNED' : w.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Verified Record Payload & Lineage */}
              <div className="space-y-4 text-xs">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F33] mb-2">
                    Verified Canonical Record Details
                  </h3>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 divide-y divide-slate-200">
                    {Object.entries(data.canonical_payload || {}).map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-4">
                        <span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>
                        <span className="font-medium text-[#0B1F33] text-right">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {data.lineage && data.lineage.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-bold text-[#0B1F33]">
                        Record Lineage ({data.lineage.length} entry/entries)
                      </h3>
                      <Link
                        to={`/lineage/${encodeURIComponent(data.record_id)}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        Full Lineage View
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {data.lineage.map((lin) => (
                        <button
                          key={lin.leaf_index}
                          type="button"
                          onClick={() => {
                            setSearchParams({
                              recordId: data.record_id,
                              leafIndex: String(lin.leaf_index),
                            });
                            setActiveQuery({
                              recordId: data.record_id,
                              leafIndex: String(lin.leaf_index),
                              mode: 'ONLINE',
                            });
                          }}
                          className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                            lin.leaf_index === data.leaf_index
                              ? 'border-[#0F766E] bg-[#0F766E]/5'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <span className="font-mono font-bold text-[#0B1F33]">
                              {lin.version_label} · Leaf #{lin.leaf_index}
                            </span>
                            <p className="text-[11px] text-slate-600 mt-0.5">{lin.reason}</p>
                          </div>
                          <StatusChip status={lin.entry_kind} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/log')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Inspect in Public Log
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <LegalBoundaryNotice />
    </div>
  );
}
