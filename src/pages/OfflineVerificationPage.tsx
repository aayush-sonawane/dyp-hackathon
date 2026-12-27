import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  FlaskConical,
  Upload,
  WifiOff,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LegalBoundaryNotice, OfflineConsistencyNotice } from '../components/DisclaimerBanner';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { verifyOfflineBundle } from '../crypto/verifyBundle';
import type { OfflineBundleV1, OfflineVerificationReport } from '../crypto/types';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadJsonFile } from '../lib/api';

export function OfflineVerificationPage() {
  const [searchParams] = useSearchParams();
  const { pushToast } = useToast();
  const [selectedRecordId, setSelectedRecordId] = useState(
    searchParams.get('recordId') || 'EDU-CERT-2026-001',
  );
  const [rawJson, setRawJson] = useState('');
  const [report, setReport] = useState<OfflineVerificationReport | null>(null);

  const { data: publicLog } = useQuery({
    queryKey: ['offline-record-list'],
    queryFn: () =>
      apiFetch<{ leaves: Array<{ record_id: string; version_label: string; leaf_index: number }> }>(
        '/public-log',
      ),
  });

  useEffect(() => {
    const rId = searchParams.get('recordId');
    if (rId) {
      setSelectedRecordId(rId);
    }
  }, [searchParams]);

  async function handleExportBundle(loadIntoVerifier: boolean) {
    try {
      const bundle = await apiFetch<OfflineBundleV1>(
        `/records/${encodeURIComponent(selectedRecordId)}/offline-bundle`,
      );
      if (loadIntoVerifier) {
        const pretty = JSON.stringify(bundle, null, 2);
        setRawJson(pretty);
        const res = verifyOfflineBundle(bundle);
        setReport(res);
        pushToast({
          type: 'success',
          title: 'Bundle Loaded & Verified Locally',
          message: 'Zero network calls were used during cryptographic verification.',
        });
      } else {
        downloadJsonFile('govct-offline-bundle.v1.json', bundle);
        pushToast({
          type: 'success',
          title: 'Exported govct-offline-bundle.v1.json',
        });
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export offline bundle.',
      });
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setRawJson(text);
      runLocalVerification(text);
    };
    reader.readAsText(file);
  }

  function runLocalVerification(jsonText = rawJson) {
    try {
      const parsed = JSON.parse(jsonText);
      const res = verifyOfflineBundle(parsed);
      setReport(res);
    } catch {
      setReport(verifyOfflineBundle(null));
    }
  }

  function handleSimulateTamper() {
    if (!rawJson.trim()) return;
    try {
      const parsed = JSON.parse(rawJson) as OfflineBundleV1;
      const keys = Object.keys(parsed.canonical_payload || {});
      const targetKey = keys.find((k) => k !== 'record_id') || keys[0];
      if (targetKey) {
        parsed.canonical_payload[targetKey] = `${String(parsed.canonical_payload[targetKey])} [TAMPERED]`;
      }
      const tamperedText = JSON.stringify(parsed, null, 2);
      setRawJson(tamperedText);
      setReport(verifyOfflineBundle(parsed));
      pushToast({
        type: 'error',
        title: 'Bundle Tampered in Editor',
        message: 'Local offline verifier immediately caught the commitment mismatch.',
      });
    } catch {
      pushToast({ type: 'error', title: 'Load a valid JSON bundle first' });
    }
  }

  const uniqueRecords = Array.from(new Set((publicLog?.leaves || []).map((l) => l.record_id)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F33]">
          Offline Bundle Export &amp; Zero-Network Verifier
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Verify <code className="font-mono bg-slate-200/60 px-1.5 py-0.5 rounded text-xs">govct-offline-bundle.v1.json</code> locally in your browser with zero network requests using embedded public keys and inclusion proofs.
        </p>
      </div>

      {/* Mandatory Offline Consistency Notice */}
      <OfflineConsistencyNotice checkpointTimestamp={report?.checkpoint_timestamp} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step 1: Export or Upload Bundle */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              1. Export or Upload Offline Proof Bundle
            </h2>
          </div>

          <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <label htmlFor="offline-record-select" className="block text-xs font-semibold text-slate-700">
              Generate Bundle from Registry
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="offline-record-select"
                value={selectedRecordId}
                onChange={(e) => setSelectedRecordId(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              >
                {uniqueRecords.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleExportBundle(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={() => handleExportBundle(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold"
              >
                Load &amp; Verify Locally
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="offline-file-input" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Upload className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Upload govct-offline-bundle.v1.json</span>
            </label>
            <input
              id="offline-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="offline-json-editor" className="text-xs font-semibold text-slate-700">
                Bundle JSON Payload (Editable to Test Tampering)
              </label>
              <button
                type="button"
                onClick={handleSimulateTamper}
                disabled={!rawJson.trim()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline disabled:opacity-40"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Tamper Field &amp; Re-Verify
              </button>
            </div>
            <textarea
              id="offline-json-editor"
              rows={10}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder="Paste govct-offline-bundle.v1.json contents or click 'Load & Verify Locally' above…"
              className="w-full p-3 font-mono text-[11px] border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
            />
            <button
              type="button"
              onClick={() => runLocalVerification()}
              disabled={!rawJson.trim()}
              className="w-full py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold disabled:opacity-40"
            >
              Run Zero-Network Local Verification
            </button>
          </div>
        </div>

        {/* Step 2: Local Verification Report */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F33]">
                2. Local Cryptographic Verification Results
              </h2>
              <p className="text-xs text-slate-500">
                Executed client-side with SHA-256 + Ed25519 + RFC 6962 inclusion math
              </p>
            </div>
            {report && <StatusChip status={report.outcome} />}
          </div>

          {!report ? (
            <div className="py-16 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Load or upload a <code className="font-mono">govct-offline-bundle.v1.json</code> file to run all 6 local cryptographic verification checks.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Record ID &amp; Version</span>
                  <span className="font-mono font-bold text-[#0B1F33]">
                    {report.record_id} ({report.version_label})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Trusted Checkpoint Anchor</span>
                  <span className="font-mono font-semibold text-[#0B1F33] tabular-nums">
                    CP #{report.checkpoint_id} (Tree Size {report.tree_size})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Anchor Timestamp</span>
                  <span className="font-mono text-slate-700">{report.checkpoint_timestamp}</span>
                </div>
                {report.root_hash && (
                  <div className="pt-1 border-t border-slate-200">
                    <span className="text-slate-500 block">Trusted Checkpoint Root</span>
                    <HashDisplay value={report.root_hash} chars={12} />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {report.checks.map((c) => (
                  <div
                    key={c.name}
                    className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                      c.passed ? 'bg-emerald-50/40 border-emerald-200' : 'bg-red-50/40 border-red-200'
                    }`}
                  >
                    {c.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold text-[#0B1F33]">{c.name}</p>
                      <p className="text-slate-600 mt-0.5">{c.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <LegalBoundaryNotice />
    </div>
  );
}
