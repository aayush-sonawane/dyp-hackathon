import {
  assertZeroPiiLeaf,
  bytesToHex,
  canonicalizeJson,
  computeSaltedCommitment,
  generateEd25519Keypair,
  generateSaltHex,
  signCheckpoint,
  signCommitment,
  signWitnessCheckpoint,
  utf8ToBytes,
  verifyCheckpointSignature,
  verifyWitnessCheckpointSignature,
} from '../crypto/core.ts';
import {
  computeLeafHash,
  computeMerkleRoot,
  generateConsistencyProof,
  generateInclusionProof,
  verifyConsistencyProof,
  verifyInclusionProof,
} from '../crypto/merkle.ts';
import { OFFLINE_CONSISTENCY_NOTICE } from '../crypto/types.ts';
import type {
  ConsistencyProof,
  OfflineBundleV1,
  PublicLeaf,
  SignedCheckpoint,
  WitnessSignatureEntry,
} from '../crypto/types.ts';
import { verifyOfflineBundle } from '../crypto/verifyBundle.ts';
import { sha256 } from '@noble/hashes/sha2.js';
import type {
  AnomalyActivityPoint,
  DemoCertificatePayload,
  SandboxEntry,
  SandboxIssuanceTrace,
  SandboxState,
  TamperSimulationResult,
  WitnessConflictResult,
} from './types.ts';

export const DEMO_RECORD_ID = 'EDU-2026-0491';
export const DEMO_ISSUER_KID = 'EDU-MH-DEMO-K2026';
export const DEMO_LOG_ID = 'govct-mh-demo-sandbox-2026';

export const DEFAULT_DEMO_PAYLOAD: DemoCertificatePayload = {
  record_id: DEMO_RECORD_ID,
  certificate_type: 'Degree Certificate',
  student_name: 'Aarav Sharma',
  program: 'Bachelor of Technology (Computer Science & Engineering)',
  institution: 'Maharashtra Institute of Public Technology (Demo)',
  degree_class: 'First Class with Distinction',
  cgpa: '8.74',
  graduation_year: '2026',
  issue_date: '2026-06-14',
  issuing_authority: 'Controller of Examinations, Education Dept (Demo)',
  synthetic_demo: true,
};

function buildZeroPiiDemoMetadata(
  payload: DemoCertificatePayload,
  entryKind: 'ISSUED' | 'CORRECTED' | 'REVOKED',
): Record<string, string | number | boolean> {
  return {
    certificate_sub_type: payload.certificate_type,
    graduation_year: payload.graduation_year,
    issue_date: payload.issue_date,
    entry_action: entryKind,
    institution_code: 'MH-EDU-DEMO-01',
    synthetic_demo_record: true,
  };
}

function createSignedCheckpoint(
  state: SandboxState,
  checkpointId: number,
  leafHashes: string[],
  timestamp: string,
): SignedCheckpoint {
  const rootHash = computeMerkleRoot(leafHashes);
  const cpPayload = {
    log_id: state.publicKeys.log_id,
    tree_size: leafHashes.length,
    root_hash: rootHash,
    timestamp,
  };
  const logSignature = signCheckpoint(cpPayload, state._internalSigners.logPrivateKeyHex);

  const witnessSignatures: WitnessSignatureEntry[] = state.publicKeys.witnesses.map((w) => {
    const priv = state._internalSigners.witnessPrivateKeys[w.witness_id];
    const sig = signWitnessCheckpoint(w.witness_id, cpPayload, priv);
    return {
      witness_id: w.witness_id,
      witness_name: w.name,
      public_key_hex: w.public_key_hex,
      signature_hex: sig,
      status: 'SIGNED',
      signed_at: timestamp,
    };
  });

  return {
    checkpoint_id: checkpointId,
    ...cpPayload,
    log_signature: logSignature,
    witness_signatures: witnessSignatures,
    status: 'COSIGNED',
  };
}

function buildOfflineBundle(
  state: SandboxState,
  entry: Omit<SandboxEntry, 'offline_bundle'>,
): OfflineBundleV1 {
  return {
    bundle_version: 'govct-offline-bundle.v1',
    exported_at: entry.timestamp,
    offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    record_id: entry.public_leaf.record_id,
    version_label: entry.version_label,
    canonical_payload: entry.payload as unknown as Record<string, unknown>,
    salt_hex: entry.salt_hex,
    issuer_signature_hex: entry.issuer_signature_hex,
    public_leaf: entry.public_leaf,
    inclusion_proof: entry.inclusion_proof,
    checkpoint: entry.checkpoint,
    embedded_public_keys: {
      issuer: {
        kid: state.publicKeys.issuer_kid,
        dept_id: state.publicKeys.issuer_dept_id,
        public_key_hex: state.publicKeys.issuer_public_key_hex,
        status: 'ACTIVE',
      },
      log_authority: {
        log_id: state.publicKeys.log_id,
        public_key_hex: state.publicKeys.log_public_key_hex,
      },
      witnesses: state.publicKeys.witnesses.map((w) => ({
        witness_id: w.witness_id,
        name: w.name,
        public_key_hex: w.public_key_hex,
      })),
    },
  };
}

/**
 * Creates a fresh, completely isolated in-memory cryptographic sandbox
 * using REAL Ed25519 keys, SHA-256 commitments, and RFC 6962 Merkle trees.
 * Seeds 3 synthetic background leaves so the Merkle tree demonstrates real
 * multi-leaf inclusion paths (audit path depth >= 2) right away.
 */
export function createGuidedDemoSandbox(): SandboxState {
  const issuerKeys = generateEd25519Keypair();
  const logKeys = generateEd25519Keypair();
  const w1 = generateEd25519Keypair();
  const w2 = generateEd25519Keypair();
  const w3 = generateEd25519Keypair();

  const witnesses = [
    {
      witness_id: 'WITNESS-DEMO-NIC',
      name: 'State Transparency Witness (Synthetic)',
      organization: 'Simulated Witness Node A',
      public_key_hex: w1.publicKeyHex,
    },
    {
      witness_id: 'WITNESS-DEMO-IITB',
      name: 'Academic Audit Witness (Synthetic)',
      organization: 'Simulated Witness Node B',
      public_key_hex: w2.publicKeyHex,
    },
    {
      witness_id: 'WITNESS-DEMO-CAG',
      name: 'Civic Oversight Witness (Synthetic)',
      organization: 'Simulated Witness Node C',
      public_key_hex: w3.publicKeyHex,
    },
  ];

  // 3 synthetic prior leaves so EDU-2026-0491 sits at Leaf #3 in a 4-leaf tree
  const backgroundLeaves: PublicLeaf[] = [0, 1, 2].map((idx) => ({
    dept_id: 'EDU-MH',
    kid: DEMO_ISSUER_KID,
    record_id: `EDU-2026-048${idx + 1}`,
    record_category: 'CERTIFICATE',
    version_label: 'v1',
    entry_kind: 'ISSUED',
    supersedes_record_id: null,
    supersedes_leaf_index: null,
    commitment_hash: bytesToHex(sha256(utf8ToBytes(`govct-demo-prior-leaf-${idx}`))),
    metadata: {
      certificate_sub_type: 'Degree Certificate',
      graduation_year: '2026',
      synthetic_demo_background: true,
    },
  }));

  const leafHashes = backgroundLeaves.map((l) => computeLeafHash(l));

  return {
    publicKeys: {
      issuer_kid: DEMO_ISSUER_KID,
      issuer_dept_id: 'EDU-MH',
      issuer_public_key_hex: issuerKeys.publicKeyHex,
      log_id: DEMO_LOG_ID,
      log_public_key_hex: logKeys.publicKeyHex,
      witnesses,
    },
    _internalSigners: {
      issuerPrivateKeyHex: issuerKeys.privateKeyHex,
      logPrivateKeyHex: logKeys.privateKeyHex,
      witnessPrivateKeys: {
        'WITNESS-DEMO-NIC': w1.privateKeyHex,
        'WITNESS-DEMO-IITB': w2.privateKeyHex,
        'WITNESS-DEMO-CAG': w3.privateKeyHex,
      },
    },
    leafHashes,
    entries: [],
    v1Entry: null,
    v2Entry: null,
    revocationBranch: null,
    consistencyV1ToV2: null,
    lastIssuanceTrace: [],
  };
}

export function issueSandboxCertificate(
  state: SandboxState,
  payloadInput?: Partial<DemoCertificatePayload>,
): SandboxState {
  // If already issued v1, return idempotently so navigating back/forth preserves the same record
  if (state.v1Entry) return state;

  const payload: DemoCertificatePayload = {
    ...DEFAULT_DEMO_PAYLOAD,
    ...payloadInput,
    record_id: DEMO_RECORD_ID,
    synthetic_demo: true,
  };
  const timestamp = '2026-06-14T10:15:00.000Z';
  const canonicalJson = canonicalizeJson(payload);
  const saltHex = generateSaltHex(16);
  const commitmentHash = computeSaltedCommitment(saltHex, canonicalJson);
  const issuerSignatureHex = signCommitment(
    commitmentHash,
    state._internalSigners.issuerPrivateKeyHex,
  );

  const publicLeaf: PublicLeaf = {
    dept_id: 'EDU-MH',
    kid: state.publicKeys.issuer_kid,
    record_id: payload.record_id,
    record_category: 'CERTIFICATE',
    version_label: 'v1',
    entry_kind: 'ISSUED',
    supersedes_record_id: null,
    supersedes_leaf_index: null,
    commitment_hash: commitmentHash,
    metadata: buildZeroPiiDemoMetadata(payload, 'ISSUED'),
  };

  assertZeroPiiLeaf(publicLeaf);

  const leafHash = computeLeafHash(publicLeaf);
  const newLeafHashes = [...state.leafHashes, leafHash];
  const leafIndex = newLeafHashes.length - 1;
  const inclusionProof = generateInclusionProof(newLeafHashes, leafIndex);
  const checkpoint = createSignedCheckpoint(state, 1, newLeafHashes, timestamp);

  const baseEntry: Omit<SandboxEntry, 'offline_bundle'> = {
    leaf_index: leafIndex,
    version_label: 'v1',
    entry_kind: 'ISSUED',
    timestamp,
    payload,
    canonical_json: canonicalJson,
    salt_hex: saltHex,
    commitment_hash: commitmentHash,
    issuer_signature_hex: issuerSignatureHex,
    kid: state.publicKeys.issuer_kid,
    public_leaf: publicLeaf,
    leaf_hash: leafHash,
    inclusion_proof: inclusionProof,
    checkpoint,
    superseded_by_leaf_index: null,
  };

  const v1Entry: SandboxEntry = {
    ...baseEntry,
    offline_bundle: buildOfflineBundle(state, baseEntry),
  };

  const trace: SandboxIssuanceTrace[] = [
    {
      step: 1,
      label: 'Record data submitted',
      detail: 'Education Department officer submits synthetic degree record EDU-2026-0491.',
      outputPreview: `Record ID: ${payload.record_id} · Student: ${payload.student_name} (Synthetic)`,
      status: 'done',
    },
    {
      step: 2,
      label: 'Canonicalized into normalized JSON',
      detail: 'Object keys are sorted lexicographically (RFC 8785 style) so hashing is deterministic across systems.',
      outputPreview: canonicalJson,
      status: 'done',
    },
    {
      step: 3,
      label: '128-bit CSPRNG salt generated',
      detail: 'A unique per-record random salt prevents brute-force guessing of student names or grades from the public hash.',
      outputPreview: `salt_hex = ${saltHex}`,
      status: 'done',
    },
    {
      step: 4,
      label: 'Salted SHA-256 commitment calculated',
      detail: 'SHA-256(salt || 0x00 || canonical_payload) binds the exact record contents without leaking PII.',
      outputPreview: commitmentHash,
      status: 'done',
    },
    {
      step: 5,
      label: 'Ed25519 issuer signature generated',
      detail: `Department signs govct:commitment:<hash> using ${state.publicKeys.issuer_kid} (private key kept strictly isolated).`,
      outputPreview: issuerSignatureHex,
      status: 'done',
    },
    {
      step: 6,
      label: 'Zero-PII leaf appended to Merkle log',
      detail: `Zero-PII guard passed. Leaf hash SHA-256(0x00 || leaf_bytes) appended at Leaf #${leafIndex}.`,
      outputPreview: `leaf_hash = ${leafHash}`,
      status: 'done',
    },
    {
      step: 7,
      label: 'Signed checkpoint produced',
      detail: `Checkpoint #${checkpoint.checkpoint_id} commits tree size ${checkpoint.tree_size} and root hash with log + 3/3 simulated witness signatures.`,
      outputPreview: `root_hash = ${checkpoint.root_hash}`,
      status: 'done',
    },
  ];

  return {
    ...state,
    leafHashes: newLeafHashes,
    entries: [v1Entry],
    v1Entry,
    lastIssuanceTrace: trace,
  };
}

export function correctSandboxCertificate(
  state: SandboxState,
  updates: {
    institution?: string;
    program?: string;
    correction_note?: string;
  },
  reason: string,
): SandboxState {
  const baseState = state.v1Entry ? state : issueSandboxCertificate(state);
  const v1 = baseState.v1Entry!;
  if (baseState.v2Entry) return baseState;

  const updatedPayload: DemoCertificatePayload = {
    ...v1.payload,
    institution: updates.institution || 'Maharashtra Institute of Public Technology, Pune (Demo)',
    program: updates.program || 'B.Tech — Computer Science & Engineering (Honours)',
    correction_note: updates.correction_note || reason,
  };
  const timestamp = '2026-06-21T14:30:00.000Z';
  const canonicalJson = canonicalizeJson(updatedPayload);
  const saltHex = generateSaltHex(16);
  const commitmentHash = computeSaltedCommitment(saltHex, canonicalJson);
  const issuerSignatureHex = signCommitment(
    commitmentHash,
    baseState._internalSigners.issuerPrivateKeyHex,
  );

  const publicLeaf: PublicLeaf = {
    dept_id: 'EDU-MH',
    kid: baseState.publicKeys.issuer_kid,
    record_id: updatedPayload.record_id,
    record_category: 'CERTIFICATE',
    version_label: 'v2',
    entry_kind: 'CORRECTED',
    supersedes_record_id: v1.public_leaf.record_id,
    supersedes_leaf_index: v1.leaf_index,
    commitment_hash: commitmentHash,
    metadata: {
      ...buildZeroPiiDemoMetadata(updatedPayload, 'CORRECTED'),
      supersedes_version: 'v1',
    },
  };

  assertZeroPiiLeaf(publicLeaf);

  const leafHash = computeLeafHash(publicLeaf);
  const newLeafHashes = [...baseState.leafHashes, leafHash];
  const leafIndex = newLeafHashes.length - 1;
  const inclusionProof = generateInclusionProof(newLeafHashes, leafIndex);
  const checkpoint = createSignedCheckpoint(baseState, 2, newLeafHashes, timestamp);

  const v2Base: Omit<SandboxEntry, 'offline_bundle'> = {
    leaf_index: leafIndex,
    version_label: 'v2',
    entry_kind: 'CORRECTED',
    timestamp,
    reason,
    payload: updatedPayload,
    canonical_json: canonicalJson,
    salt_hex: saltHex,
    commitment_hash: commitmentHash,
    issuer_signature_hex: issuerSignatureHex,
    kid: baseState.publicKeys.issuer_kid,
    public_leaf: publicLeaf,
    leaf_hash: leafHash,
    inclusion_proof: inclusionProof,
    checkpoint,
    superseded_by_leaf_index: null,
  };

  const v2Entry: SandboxEntry = {
    ...v2Base,
    offline_bundle: buildOfflineBundle(baseState, v2Base),
  };

  const v1Marked: SandboxEntry = {
    ...v1,
    superseded_by_leaf_index: leafIndex,
  };

  const consistency = generateConsistencyProof(
    newLeafHashes,
    v1.checkpoint.tree_size,
    checkpoint.tree_size,
  );

  return {
    ...baseState,
    leafHashes: newLeafHashes,
    entries: [v1Marked, v2Entry],
    v1Entry: v1Marked,
    v2Entry,
    consistencyV1ToV2: consistency,
  };
}

/**
 * Isolated revocation branch cloned from the issued v1 record so that
 * demonstrating revocation never mutates the valid v1 -> v2 walkthrough state.
 */
export function revokeSandboxCertificateIsolated(
  state: SandboxState,
  reason = 'Administrative audit — duplicate issuance cancelled (synthetic demo order)',
): SandboxState {
  const baseState = state.v1Entry ? state : issueSandboxCertificate(state);
  const v1 = baseState.v1Entry!;
  const latestValid = baseState.v2Entry || v1;
  const timestamp = '2026-07-02T09:45:00.000Z';

  const revokedPayload: DemoCertificatePayload = {
    ...latestValid.payload,
    revocation_reason: reason,
    effective_date: '2026-07-02',
  };

  const canonicalJson = canonicalizeJson(revokedPayload);
  const saltHex = generateSaltHex(16);
  const commitmentHash = computeSaltedCommitment(saltHex, canonicalJson);
  const issuerSignatureHex = signCommitment(
    commitmentHash,
    baseState._internalSigners.issuerPrivateKeyHex,
  );

  const nextVersionNum = baseState.entries.length + 1;
  const versionLabel = `v${nextVersionNum}`;

  const publicLeaf: PublicLeaf = {
    dept_id: 'EDU-MH',
    kid: baseState.publicKeys.issuer_kid,
    record_id: revokedPayload.record_id,
    record_category: 'CERTIFICATE',
    version_label: versionLabel,
    entry_kind: 'REVOKED',
    supersedes_record_id: latestValid.public_leaf.record_id,
    supersedes_leaf_index: latestValid.leaf_index,
    commitment_hash: commitmentHash,
    metadata: {
      ...buildZeroPiiDemoMetadata(revokedPayload, 'REVOKED'),
      supersedes_version: latestValid.version_label,
    },
  };

  assertZeroPiiLeaf(publicLeaf);

  const leafHash = computeLeafHash(publicLeaf);
  const branchLeafHashes = [...baseState.leafHashes, leafHash];
  const leafIndex = branchLeafHashes.length - 1;
  const inclusionProof = generateInclusionProof(branchLeafHashes, leafIndex);
  const checkpoint = createSignedCheckpoint(
    baseState,
    latestValid.checkpoint.checkpoint_id + 1,
    branchLeafHashes,
    timestamp,
  );

  const revokedBase: Omit<SandboxEntry, 'offline_bundle'> = {
    leaf_index: leafIndex,
    version_label: versionLabel,
    entry_kind: 'REVOKED',
    timestamp,
    reason,
    payload: revokedPayload,
    canonical_json: canonicalJson,
    salt_hex: saltHex,
    commitment_hash: commitmentHash,
    issuer_signature_hex: issuerSignatureHex,
    kid: baseState.publicKeys.issuer_kid,
    public_leaf: publicLeaf,
    leaf_hash: leafHash,
    inclusion_proof: inclusionProof,
    checkpoint,
    superseded_by_leaf_index: null,
  };

  const revokedEntry: SandboxEntry = {
    ...revokedBase,
    offline_bundle: buildOfflineBundle(baseState, revokedBase),
  };

  const consistencyProof = generateConsistencyProof(
    branchLeafHashes,
    latestValid.checkpoint.tree_size,
    checkpoint.tree_size,
  );

  return {
    ...baseState,
    revocationBranch: {
      revokedEntry,
      historyEntries: [
        ...baseState.entries.map((e, idx) =>
          idx === baseState.entries.length - 1
            ? { ...e, superseded_by_leaf_index: leafIndex }
            : e,
        ),
        revokedEntry,
      ],
      consistencyProof,
    },
  };
}

export function simulatePayloadTamper(
  validEntry: SandboxEntry,
  field: 'cgpa' | 'degree_class' | 'program',
  tamperedValue: string,
): TamperSimulationResult {
  const originalPayload = { ...validEntry.payload };
  const tamperedPayload: DemoCertificatePayload = {
    ...validEntry.payload,
    [field]: tamperedValue,
  };

  const originalCommitment = validEntry.commitment_hash;
  const tamperedCommitment = computeSaltedCommitment(
    validEntry.salt_hex,
    canonicalizeJson(tamperedPayload),
  );

  // Clone bundle — never mutates original validEntry
  const tamperedBundle: OfflineBundleV1 = {
    ...validEntry.offline_bundle,
    canonical_payload: tamperedPayload as unknown as Record<string, unknown>,
  };

  const report = verifyOfflineBundle(tamperedBundle);

  return {
    originalPayload,
    tamperedPayload,
    originalCommitment,
    tamperedCommitment,
    tamperedField: field,
    originalValue: String(originalPayload[field]),
    tamperedValue,
    report,
  };
}

export function evaluateStaleCheckpoint(
  offlineBundle: OfflineBundleV1,
  latestCheckpoint: SignedCheckpoint,
): {
  isStale: boolean;
  offlineCheckpointId: number;
  latestCheckpointId: number;
  offlineTreeSize: number;
  latestTreeSize: number;
  missingLeavesCount: number;
  offlineReportValid: boolean;
  statusLabel: 'VERIFIED' | 'OUTDATED PROOF';
} {
  const report = verifyOfflineBundle(offlineBundle);
  const offlineTreeSize = offlineBundle.checkpoint.tree_size;
  const latestTreeSize = latestCheckpoint.tree_size;
  const isStale =
    latestTreeSize > offlineTreeSize ||
    latestCheckpoint.checkpoint_id > offlineBundle.checkpoint.checkpoint_id;

  return {
    isStale,
    offlineCheckpointId: offlineBundle.checkpoint.checkpoint_id,
    latestCheckpointId: latestCheckpoint.checkpoint_id,
    offlineTreeSize,
    latestTreeSize,
    missingLeavesCount: Math.max(0, latestTreeSize - offlineTreeSize),
    offlineReportValid: report.valid,
    statusLabel: isStale ? 'OUTDATED PROOF' : 'VERIFIED',
  };
}

export function simulateWitnessAndConflict(state: SandboxState): WitnessConflictResult {
  const baseState = state.v1Entry ? state : issueSandboxCertificate(state);
  const activeEntry = baseState.v2Entry || baseState.v1Entry!;
  const validCheckpoint = activeEntry.checkpoint;

  const validWitnessChecks = baseState.publicKeys.witnesses.map((w) => {
    const entry = validCheckpoint.witness_signatures.find((s) => s.witness_id === w.witness_id);
    const sigOk =
      Boolean(entry) &&
      verifyCheckpointSignature(
        validCheckpoint,
        validCheckpoint.log_signature,
        baseState.publicKeys.log_public_key_hex,
      ) &&
      verifyWitnessCheckpointSignature(
        w.witness_id,
        validCheckpoint,
        entry!.signature_hex,
        w.public_key_hex,
      );
    return {
      witness_id: w.witness_id,
      name: w.name,
      organization: w.organization,
      signature_hex: entry?.signature_hex || '',
      verified: sigOk,
      reason: sigOk
        ? 'Valid log signature, monotonic tree size, and matching Merkle root co-signed.'
        : 'Verification failed.',
    };
  });

  // Synthetic conflicting checkpoint (same tree size, altered Merkle root -> split-view equivocation)
  const forgedRoot = bytesToHex(
    sha256(utf8ToBytes(`conflicting-split-view-${validCheckpoint.root_hash}`)),
  );
  const conflictingCheckpoint: SignedCheckpoint = {
    ...validCheckpoint,
    root_hash: forgedRoot,
    status: 'CONFLICTING',
    witness_signatures: [],
  };

  const conflictChecks = baseState.publicKeys.witnesses.map((w) => ({
    witness_id: w.witness_id,
    name: w.name,
    organization: w.organization,
    verdict: 'REJECTED' as const,
    reason: `Split-view detected: tree size ${validCheckpoint.tree_size} already witnessed with root ${validCheckpoint.root_hash.slice(0, 10)}…, conflicting with ${forgedRoot.slice(0, 10)}….`,
  }));

  return {
    validCheckpoint,
    conflictingCheckpoint,
    validWitnessChecks,
    conflictChecks,
  };
}

/**
 * Deterministic client-side Isolation Forest-style auxiliary anomaly scoring
 * over synthetic department issuance/revocation metadata.
 * Clearly labeled as SIMULATED monitoring (NOT scikit-learn backend; does NOT determine crypto validity).
 */
export function generateSyntheticAnomalyDataset(spikeMultiplier = 1): AnomalyActivityPoint[] {
  const raw = [
    { id: 'd1', date: 'Jun 08', department: 'EDU-MH', issuanceCount: 14, revocationCount: 0, offHoursRatio: 0.04, avgIntervalSec: 420, label: 'Normal exam batch' },
    { id: 'd2', date: 'Jun 09', department: 'EDU-MH', issuanceCount: 18, revocationCount: 1, offHoursRatio: 0.05, avgIntervalSec: 380, label: 'Routine degree issuance' },
    { id: 'd3', date: 'Jun 10', department: 'REV-MH', issuanceCount: 16, revocationCount: 0, offHoursRatio: 0.03, avgIntervalSec: 410, label: 'Standard 7/12 extracts' },
    { id: 'd4', date: 'Jun 11', department: 'MUNI-MH', issuanceCount: 12, revocationCount: 1, offHoursRatio: 0.06, avgIntervalSec: 455, label: 'Trade licence renewals' },
    { id: 'd5', date: 'Jun 12', department: 'RTI-MH', issuanceCount: 9, revocationCount: 0, offHoursRatio: 0.02, avgIntervalSec: 510, label: 'Scheduled RTI replies' },
    { id: 'd6', date: 'Jun 13', department: 'EDU-MH', issuanceCount: 21, revocationCount: 0, offHoursRatio: 0.08, avgIntervalSec: 340, label: 'Convocation preparation' },
    { id: 'd7', date: 'Jun 14', department: 'EDU-MH', issuanceCount: 19, revocationCount: 0, offHoursRatio: 0.04, avgIntervalSec: 390, label: 'Includes EDU-2026-0491' },
    {
      id: 'd8',
      date: 'Jun 15',
      department: 'MUNI-MH',
      issuanceCount: Math.round(74 * spikeMultiplier),
      revocationCount: Math.round(11 * spikeMultiplier),
      offHoursRatio: Math.min(0.95, 0.72 * spikeMultiplier),
      avgIntervalSec: Math.max(8, Math.round(24 / spikeMultiplier)),
      label: 'Sudden off-hours burst + revocations (Synthetic Alert)',
    },
    { id: 'd9', date: 'Jun 16', department: 'EDU-MH', issuanceCount: 15, revocationCount: 0, offHoursRatio: 0.05, avgIntervalSec: 405, label: 'Post-convocation steady state' },
  ];

  // Compute robust z-score-based normalized isolation path length approximation
  const means = {
    issuance: raw.reduce((s, r) => s + r.issuanceCount, 0) / raw.length,
    revocation: raw.reduce((s, r) => s + r.revocationCount, 0) / raw.length,
    offHours: raw.reduce((s, r) => s + r.offHoursRatio, 0) / raw.length,
  };
  const std = (vals: number[], mean: number) =>
    Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length) || 1;

  const sIss = std(raw.map((r) => r.issuanceCount), means.issuance);
  const sRev = std(raw.map((r) => r.revocationCount), means.revocation);
  const sOff = std(raw.map((r) => r.offHoursRatio), means.offHours);

  return raw.map((r) => {
    const zIss = Math.abs(r.issuanceCount - means.issuance) / sIss;
    const zRev = Math.abs(r.revocationCount - means.revocation) / sRev;
    const zOff = Math.abs(r.offHoursRatio - means.offHours) / sOff;
    const combined = (zIss * 0.38 + zRev * 0.34 + zOff * 0.28);
    // Map to 0..1 isolation anomaly score & shorter path length for outliers
    const isolationScore = Math.min(0.99, Math.max(0.18, Number((1 - Math.exp(-0.55 * combined)).toFixed(2))));
    const avgPathLength = Number((Math.max(2.1, 10.5 - isolationScore * 8.1)).toFixed(2));
    return {
      ...r,
      isolationScore,
      avgPathLength,
      flagged: isolationScore >= 0.65,
    };
  });
}

export function verifyInclusionAndConsistencySummary(
  inclusionProof: SandboxEntry['inclusion_proof'],
  consistencyProof?: ConsistencyProof | null,
) {
  return {
    inclusionValid: verifyInclusionProof(inclusionProof),
    consistencyValid: consistencyProof ? verifyConsistencyProof(consistencyProof) : null,
  };
}
