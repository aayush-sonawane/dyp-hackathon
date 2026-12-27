import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FilePlus2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HashDisplay } from '../components/HashDisplay';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { DepartmentId, EntryKind, RecordCategory, SignedCheckpoint } from '../crypto/types';
import { apiFetch, downloadJsonFile } from '../lib/api';

const DEPT_CATEGORIES: Record<DepartmentId, Array<{ value: RecordCategory; label: string }>> = {
  'REV-MH': [
    { value: 'LAND_RECORD', label: 'Land / Mutation Record (7/12 Extract, Ferfar)' },
    { value: 'CERTIFICATE', label: 'Revenue / Property Ownership Certificate' },
  ],
  'MUNI-MH': [
    { value: 'LICENCE', label: 'Trade Licence / Building Permission' },
    { value: 'CERTIFICATE', label: 'Municipal Property / Tax Certificate' },
  ],
  'EDU-MH': [
    { value: 'CERTIFICATE', label: 'Bonafide / Passing / Transfer Certificate' },
  ],
  'RTI-MH': [
    { value: 'RTI_REPLY', label: 'RTI Response / Disclosure Record' },
  ],
};

interface CommitSuccessResponse {
  record_id: string;
  version_label: string;
  entry_kind: EntryKind;
  leaf_index: number;
  commitment_hash: string;
  issuer_signature_hex: string;
  kid: string;
  signed_inclusion_proof: {
    leaf_index: number;
    tree_size: number;
    leaf_hash: string;
    root_hash: string;
    hashes: string[];
  };
  checkpoint: SignedCheckpoint;
}

export function IssueRecordPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, accounts, loginAs } = useAuth();
  const { pushToast } = useToast();

  const initialMode = (searchParams.get('mode') as EntryKind) || 'ISSUED';
  const initialRecordId = searchParams.get('recordId') || '';
  const initialDept = (searchParams.get('dept') as DepartmentId) || (searchParams.get('demo') === '1' ? 'EDU-MH' : 'EDU-MH');

  const [entryKind, setEntryKind] = useState<EntryKind>(initialMode);
  const [deptId, setDeptId] = useState<DepartmentId>(initialDept);
  const [category, setCategory] = useState<RecordCategory>(
    DEPT_CATEGORIES[initialDept]?.[0]?.value || 'CERTIFICATE',
  );
  const [recordId, setRecordId] = useState(
    initialRecordId || `EDU-BON-2026-${Math.floor(100 + Math.random() * 899)}`,
  );
  const [reason, setReason] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({
    certificate_type: 'Bonafide Student Certificate',
    student_name: 'Riya Mahesh Kulkarni',
    institution: 'COEP Technological University, Pune',
    issue_date: '2026-12-06',
    academic_year: '2026-27',
    issuing_authority: 'Academic Registrar, COEP Tech Pune',
    division: 'Pune',
  });

  const [submitting, setSubmitting] = useState(false);
  const [commitResult, setCommitResult] = useState<CommitSuccessResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Load existing private payload if correcting or revoking
  const canIssueForDept =
    user &&
    (user.role === 'SUPER_ADMIN' || (user.role === 'DEPARTMENT_OFFICIAL' && user.dept_id === deptId));

  const { data: existingLeaves } = useQuery({
    queryKey: ['public-log-short'],
    queryFn: () =>
      apiFetch<{
        leaves: Array<{
          record_id: string;
          dept_id: DepartmentId;
          record_category: RecordCategory;
          version_label: string;
        }>;
      }>('/public-log'),
  });

  useEffect(() => {
    const validCats = DEPT_CATEGORIES[deptId];
    if (!validCats.some((c) => c.value === category)) {
      setCategory(validCats[0].value);
    }
  }, [deptId, category]);

  useEffect(() => {
    if ((entryKind === 'CORRECTED' || entryKind === 'REVOKED') && initialRecordId && canIssueForDept) {
      apiFetch<{
        record: { dept_id: DepartmentId; record_category: RecordCategory };
        payload: Record<string, unknown>;
      }>(`/records/${encodeURIComponent(initialRecordId)}/private-payload`)
        .then((res) => {
          setDeptId(res.record.dept_id);
          setCategory(res.record.record_category);
          setRecordId(initialRecordId);
          const stringFields: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.payload)) {
            stringFields[k] = String(v);
          }
          setFields(stringFields);
        })
        .catch(() => {
          // Ignore if not yet authorized
        });
    }
  }, [entryKind, initialRecordId, canIssueForDept]);

  useEffect(() => {
    if (!commitResult) return;
    const verifyUrl = `${window.location.origin}/verify?recordId=${encodeURIComponent(commitResult.record_id)}&mode=QR`;
    QRCode.toDataURL(verifyUrl, { width: 168, margin: 1, color: { dark: '#0B1F33', light: '#FFFFFF' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [commitResult]);

  function applySampleTemplate(targetDept: DepartmentId) {
    setDeptId(targetDept);
    setEntryKind('ISSUED');
    setCommitResult(null);
    const suffix = Math.floor(100 + Math.random() * 899);
    if (targetDept === 'EDU-MH') {
      setCategory('CERTIFICATE');
      setRecordId(`EDU-BON-2026-${suffix}`);
      setFields({
        certificate_type: 'Bonafide Student Certificate',
        student_name: 'Riya Mahesh Kulkarni',
        institution: 'COEP Technological University, Pune',
        issue_date: '2026-12-06',
        academic_year: '2026-27',
        issuing_authority: 'Academic Registrar, COEP Tech Pune',
        division: 'Pune',
      });
    } else if (targetDept === 'REV-MH') {
      setCategory('LAND_RECORD');
      setRecordId(`LAND-MH-2026-${suffix}`);
      setFields({
        owner_name: 'Mahesh Tukaram Patil',
        village: 'Baner',
        taluka: 'Haveli',
        district: 'Pune',
        survey_number: '74/3B',
        area_hectares: '0.85',
        record_date: '2026-12-06',
        issuing_authority: 'Tehsildar Office, Haveli, Pune',
      });
    } else if (targetDept === 'MUNI-MH') {
      setCategory('LICENCE');
      setRecordId(`MUNI-LIC-2026-${suffix}`);
      setFields({
        licence_type: 'Shop & Establishment Trade Licence',
        business_name: 'Deccan Precision Instruments',
        owner_name: 'Omkar Prakash Joshi',
        location: 'Kothrud Ward 11, Pune',
        issue_date: '2026-12-06',
        validity_date: '2028-03-31',
        issuing_authority: 'Pune Municipal Corporation — Licensing Wing',
      });
    } else {
      setCategory('RTI_REPLY');
      setRecordId(`RTI-REPLY-2026-${suffix}`);
      setFields({
        rti_reference_number: `MH-RTI-2026-${suffix}`,
        applicant_name: 'Sandeep Narayan Sawant',
        department: 'State Urban Development Dept',
        response_date: '2026-12-06',
        response_category: 'Smart Streetlight Expenditure Audit',
        disclosure_summary: 'Ward-wise procurement ledger furnished under Section 7(1).',
        issuing_authority: 'PIO, Urban Development Cell, Mumbai',
      });
    }
  }

  // Build Zero-PII public metadata preview strictly without personal fields
  const publicMetadataPreview = useMemo(() => {
    const safe: Record<string, string> = {};
    if (deptId === 'REV-MH') {
      if (fields.district) safe.district = fields.district;
      if (fields.taluka) safe.taluka = fields.taluka;
      safe.record_sub_type = entryKind === 'REVOKED' ? 'Revocation Order' : 'Revenue Registry Entry';
    } else if (deptId === 'MUNI-MH') {
      safe.municipality = 'Municipal Corporation';
      if (fields.licence_type) safe.licence_class = fields.licence_type;
    } else if (deptId === 'EDU-MH') {
      if (fields.division) safe.division = fields.division;
      if (fields.academic_year) safe.academic_year = fields.academic_year;
      if (fields.certificate_type) safe.certificate_sub_type = fields.certificate_type;
    } else {
      safe.rti_section = 'Section 7(1)';
      if (fields.response_category) safe.response_category = fields.response_category;
    }
    return safe;
  }, [deptId, fields, entryKind]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        ...fields,
        record_id: recordId.trim(),
      };
      if (entryKind === 'REVOKED') {
        payload.revocation_reason = reason || 'Administrative revocation order';
        payload.effective_date = new Date().toISOString().slice(0, 10);
      }

      const res = await apiFetch<CommitSuccessResponse>('/records/commit', {
        method: 'POST',
        body: JSON.stringify({
          record_id: recordId.trim(),
          dept_id: deptId,
          record_category: category,
          entry_kind: entryKind,
          payload,
          metadata: publicMetadataPreview,
          reason: reason.trim() || undefined,
        }),
      });
      setCommitResult(res);
      await queryClient.invalidateQueries();
      pushToast({
        type: 'success',
        title: `Committed ${res.record_id} (${res.version_label})`,
        message: `Appended at Leaf #${res.leaf_index} in Checkpoint #${res.checkpoint.checkpoint_id}.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Record Commit Failed',
        message: err instanceof Error ? err.message : 'Unable to commit record.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickSignInForDept() {
    const target =
      accounts.find((a) => a.dept_id === deptId) ||
      accounts.find((a) => a.role === 'SUPER_ADMIN');
    if (target) {
      await loginAs(target.user_id);
      pushToast({
        type: 'info',
        title: `Signed in as ${target.display_name}`,
        message: `Authorized to commit for ${deptId}.`,
      });
    }
  }

  async function handleDownloadOfflineBundle() {
    if (!commitResult) return;
    try {
      const bundle = await apiFetch(
        `/records/${encodeURIComponent(commitResult.record_id)}/offline-bundle?leaf_index=${commitResult.leaf_index}`,
      );
      downloadJsonFile('govct-offline-bundle.v1.json', bundle);
      pushToast({
        type: 'success',
        title: 'Offline Bundle Downloaded',
        message: 'Saved govct-offline-bundle.v1.json',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Could not export bundle.',
      });
    }
  }

  const uniqueRecordIds = Array.from(
    new Set((existingLeaves?.leaves || []).map((l) => l.record_id)),
  );

  if (commitResult) {
    const verifyUrl = `${window.location.origin}/verify?recordId=${encodeURIComponent(commitResult.record_id)}`;
    return (
      <div className="space-y-6">
        <div className="bg-white border border-emerald-200 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                <h1 className="text-xl font-bold text-[#0B1F33]">
                  Cryptographic Commitment &amp; Checkpoint Confirmed
                </h1>
              </div>
              <p className="text-sm text-slate-600">
                Record <strong className="font-mono text-[#0B1F33]">{commitResult.record_id}</strong> ({commitResult.version_label}) has been salted, signed with Ed25519, appended to the Merkle transparency log, and co-signed by independent witnesses.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 text-xs">
                <div>
                  <span className="text-slate-500 block">Record ID &amp; Version</span>
                  <span className="font-mono font-bold text-[#0B1F33]">
                    {commitResult.record_id} · {commitResult.version_label} ({commitResult.entry_kind})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Merkle Leaf Index &amp; Checkpoint</span>
                  <span className="font-mono font-bold text-[#0B1F33] tabular-nums">
                    Leaf #{commitResult.leaf_index} · Checkpoint #{commitResult.checkpoint.checkpoint_id} (Size {commitResult.checkpoint.tree_size})
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block mb-0.5">Salted SHA-256 Commitment Hash</span>
                  <HashDisplay value={commitResult.commitment_hash} full />
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block mb-0.5">Signed Merkle Root</span>
                  <HashDisplay value={commitResult.checkpoint.root_hash} full />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-slate-500">Issuer Signature ({commitResult.kid}):</span>
                  <StatusChip status="SIGNED" />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-slate-500">Witness Co-Signatures:</span>
                  <StatusChip
                    status={`${commitResult.checkpoint.witness_signatures.filter((w) => w.status === 'SIGNED').length} SIGNED`}
                  />
                </div>
              </div>
            </div>

            {qrDataUrl && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center shrink-0">
                <img
                  src={qrDataUrl}
                  alt={`QR verification code for ${commitResult.record_id}`}
                  className="w-36 h-36 mx-auto rounded"
                />
                <p className="text-[11px] font-mono text-slate-600 mt-2">
                  {commitResult.record_id}
                </p>
                <p className="text-[10px] text-slate-500">Scan to open Citizen Verifier</p>
              </div>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap gap-3">
            <Link
              to={`/verify?recordId=${encodeURIComponent(commitResult.record_id)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold"
            >
              <ShieldCheck className="w-4 h-4" />
              View Record Proof
            </Link>
            <Link
              to={`/log?search=${encodeURIComponent(commitResult.record_id)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              View Public Log Entry
            </Link>
            <button
              type="button"
              onClick={handleDownloadOfflineBundle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Download Offline Bundle
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(verifyUrl);
                pushToast({ type: 'info', title: 'Verification link copied' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              Copy Verification Link
            </button>
            <button
              type="button"
              onClick={() => applySampleTemplate(deptId)}
              className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0d645d] text-white text-xs font-semibold"
            >
              <FilePlus2 className="w-4 h-4" />
              Issue Another Record
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F33]">
            Issue, Correct, or Revoke Public Record
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Commits salted SHA-256 commitments and Ed25519 signatures to the append-only Merkle tree while keeping personal data off-log.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['EDU-MH', 'REV-MH', 'MUNI-MH', 'RTI-MH'] as DepartmentId[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => applySampleTemplate(d)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
              Sample {d.split('-')[0]}
            </button>
          ))}
        </div>
      </div>

      {!canIssueForDept && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-amber-950">
            <span className="font-bold">Role Authorization Required: </span>
            Only a Super Administrator or an official assigned to <strong>{deptId}</strong> can sign commitments for this department.
          </div>
          <button
            type="button"
            onClick={handleQuickSignInForDept}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#12304A] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Sign In as {deptId} Official
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Form Steps */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {/* Action Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Entry Action (Append-Only Policy)
            </label>
            <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
              {(['ISSUED', 'CORRECTED', 'REVOKED'] as EntryKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setEntryKind(kind)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    entryKind === kind
                      ? 'bg-white text-[#0B1F33] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {kind === 'ISSUED'
                    ? 'New Record (v1)'
                    : kind === 'CORRECTED'
                      ? 'Linked Correction (v2+)'
                      : 'Linked Revocation'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Step 1: Department */}
            <div>
              <label htmlFor="issue-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
                1. Select Department
              </label>
              <select
                id="issue-dept"
                value={deptId}
                onChange={(e) => setDeptId(e.target.value as DepartmentId)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                <option value="EDU-MH">Education Department (EDU-MH)</option>
                <option value="REV-MH">Revenue Department (REV-MH)</option>
                <option value="MUNI-MH">Municipal Corporation (MUNI-MH)</option>
                <option value="RTI-MH">RTI Public Information Cell (RTI-MH)</option>
              </select>
            </div>

            {/* Step 2: Category */}
            <div>
              <label htmlFor="issue-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
                2. Select Record Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RecordCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                {DEPT_CATEGORIES[deptId].map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Record ID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="issue-record-id" className="block text-xs font-semibold text-slate-700 mb-1.5">
                3. Record Identifier
              </label>
              {entryKind === 'ISSUED' ? (
                <input
                  id="issue-record-id"
                  type="text"
                  required
                  value={recordId}
                  onChange={(e) => setRecordId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              ) : (
                <select
                  id="issue-record-id"
                  value={recordId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setRecordId(id);
                    const match = existingLeaves?.leaves.find((l) => l.record_id === id);
                    if (match) {
                      setDeptId(match.dept_id);
                      setCategory(match.record_category);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                >
                  {uniqueRecordIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {(entryKind === 'CORRECTED' || entryKind === 'REVOKED') && (
              <div>
                <label htmlFor="issue-reason" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Reason for {entryKind === 'CORRECTED' ? 'Correction' : 'Revocation'}
                </label>
                <input
                  id="issue-reason"
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter statutory/clerical order reference"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>

          {/* Step 3: Dynamic Payload Fields */}
          <div className="pt-2 border-t border-slate-100">
            <h2 className="text-sm font-bold text-[#0B1F33] mb-3">
              Private Canonical Payload Fields (Stored Encrypted/Off-Log)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {Object.entries(fields).map(([key, val]) => (
                <div key={key}>
                  <label
                    htmlFor={`field-${key}`}
                    className="block text-xs font-medium text-slate-600 mb-1 capitalize"
                  >
                    {key.replace(/_/g, ' ')}
                  </label>
                  <input
                    id={`field-${key}`}
                    type="text"
                    value={val}
                    onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={submitting || !canIssueForDept}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting
                ? 'Canonicalizing, Signing & Committing…'
                : 'Generate Commitment, Sign & Commit to Merkle Log'}
            </button>
          </div>
        </div>

        {/* Right Column: Privacy Boundary Live Preview */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F33]">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              <span>Zero-PII Public Leaf Preview</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Personal fields (names, Aadhaar, addresses, RTI applicant details) are hashed inside <code className="font-mono bg-slate-100 px-1 rounded">SHA-256(salt || 0x00 || canonical_payload)</code> and never published to the Merkle log.
            </p>
            <pre className="bg-[#0B1F33] text-slate-100 p-3 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
{JSON.stringify(
  {
    dept_id: deptId,
    record_id: recordId,
    record_category: category,
    entry_kind: entryKind,
    commitment_hash: '<computed server-side with 128-bit CSPRNG salt>',
    metadata: publicMetadataPreview,
  },
  null,
  2,
)}
            </pre>
          </div>
        </div>
      </form>
    </div>
  );
}
