import type {
  ConsistencyProof,
  InclusionProof,
  OfflineBundleV1,
  OfflineVerificationReport,
  PublicLeaf,
  SignedCheckpoint,
} from '../crypto/types.ts';

export type GuidedDemoStatusBadge =
  | 'VERIFIED'
  | 'INVALID'
  | 'CORRECTED'
  | 'REVOKED'
  | 'OUTDATED PROOF';

export interface DemoStepMeta {
  number: number;
  id: string;
  shortTitle: string;
  title: string;
  actor: 'Overview' | 'Department' | 'Crypto Layer' | 'Employer' | 'Verifier' | 'Auditor' | 'Witnesses' | 'Summary';
  whatIsHappening: string;
  whyItMatters: string;
  expectedResult: string;
  tooltip: string;
}

export const DEMO_STEPS: DemoStepMeta[] = [
  {
    number: 1,
    id: 'intro',
    shortTitle: 'Introduction',
    title: 'Introduction to GovCT',
    actor: 'Overview',
    whatIsHappening:
      'Review why traditional government databases and issuer-only QR codes fail to prevent silent tampering, and how GovCT adds an independently verifiable transparency layer.',
    whyItMatters:
      'Judges and citizens need a clear trust boundary: departments issue records, while independent logs and proofs make silent history rewrites detectable.',
    expectedResult:
      'Understand the end-to-end flow from Department → Commitment → Transparency Log → Proof Bundle → Independent Verification.',
    tooltip: 'Start here to inspect the roles of departments, citizens, and employers in GovCT.',
  },
  {
    number: 2,
    id: 'issue',
    shortTitle: 'Issue Cert',
    title: 'Department Issues a Certificate',
    actor: 'Department',
    whatIsHappening:
      'The Education Department issues a synthetic Degree Certificate (EDU-2026-0491) for Aarav Sharma and executes real canonicalization, salting, SHA-256 commitment, Ed25519 signing, and Merkle log append.',
    whyItMatters:
      'Issuing a certificate into an append-only transparency log binds its exact content at issuance time without publishing personal data publicly.',
    expectedResult:
      'A 7-step real cryptographic issuance sequence completes and produces a signed inclusion proof and checkpoint.',
    tooltip: 'All crypto runs live in an isolated in-browser sandbox using real SHA-256, Ed25519, and RFC 6962 Merkle proofs.',
  },
  {
    number: 3,
    id: 'crypto',
    shortTitle: 'Crypto Pipeline',
    title: 'Cryptographic Processing Pipeline',
    actor: 'Crypto Layer',
    whatIsHappening:
      'Inspect every stage transforming the raw record into canonical JSON, a salted SHA-256 hash, an Ed25519 signature, a domain-separated Merkle leaf, and a checkpointed log entry.',
    whyItMatters:
      'Separating private payloads from public salted commitments protects privacy (Zero-PII log) while making even a 1-character alteration cryptographically obvious.',
    expectedResult:
      'See real outputs at each stage with expandable technical details. Private keys are never exposed.',
    tooltip: 'Click any stage card to inspect its exact input, formula, generated output, and integrity role.',
  },
  {
    number: 4,
    id: 'qr-bundle',
    shortTitle: 'Cert & QR',
    title: 'Certificate Preview, QR Code & Offline Bundle',
    actor: 'Department',
    whatIsHappening:
      'Preview the issued degree certificate with a real scannable QR code and generate a downloadable govct-offline-bundle.v1.json proof bundle.',
    whyItMatters:
      'A QR code alone only points to a server; pairing it with a signed offline proof bundle lets any verifier check cryptographic inclusion independently.',
    expectedResult:
      'A realistic certificate preview, generated QR code, and downloadable JSON bundle distinguishing public log fields from private certificate data.',
    tooltip: 'You can even download this JSON file and test it on the main /offline verifier page.',
  },
  {
    number: 5,
    id: 'verify',
    shortTitle: 'Employer Verify',
    title: 'Employer Independently Verifies Certificate',
    actor: 'Employer',
    whatIsHappening:
      'Switch to the employer-facing verification portal and run 6 independent cryptographic checks against the issued certificate using QR, upload, or manual Record ID.',
    whyItMatters:
      'The employer verifies the commitment, Ed25519 signature, Merkle inclusion path, witness checkpoint, latest status, and lineage—not just an issuer database query.',
    expectedResult:
      'All 6 checks turn green sequentially and display VERIFIED — INTEGRITY OK with checkpoint and history details.',
    tooltip: 'Try switching between Manual ID, QR Preview, Certificate Upload, and JSON Proof Bundle input modes.',
  },
  {
    number: 6,
    id: 'lineage',
    shortTitle: 'Correction & v2',
    title: 'Record Correction & Append-Only Lineage',
    actor: 'Department',
    whatIsHappening:
      'Correct a non-sensitive field on EDU-2026-0491 to create version v2, linking it cryptographically to v1 inside the append-only Merkle log.',
    whyItMatters:
      'Real government records need clerical corrections—GovCT prevents silent overwrites by keeping v1 permanently verifiable as Superseded while appending v2 as Active.',
    expectedResult:
      'An interactive v1 (Superseded) → v2 (Active) timeline backed by a real RFC 6962 consistency proof between checkpoints.',
    tooltip: 'Click either v1 or v2 in the timeline to inspect its separate hash, checkpoint, and verification status.',
  },
  {
    number: 7,
    id: 'tamper',
    shortTitle: 'Tamper Test',
    title: 'Controlled Tampering Detection',
    actor: 'Verifier',
    whatIsHappening:
      'Edit a copy of the certificate payload (e.g., CGPA or degree class) in an isolated test sandbox without touching the original valid record.',
    whyItMatters:
      'Changing even a single byte changes the canonical JSON and produces a completely different SHA-256 commitment that no longer matches the signed Merkle leaf.',
    expectedResult:
      'INVALID — INTEGRITY CHECK FAILED highlighting the exact failing check (Salted SHA-256 Commitment mismatch).',
    tooltip: 'This test runs on a cloned proof bundle; your valid v1/v2 demo certificate remains completely intact.',
  },
  {
    number: 8,
    id: 'revocation',
    shortTitle: 'Revocation',
    title: 'Certificate Revocation Scenario',
    actor: 'Department',
    whatIsHappening:
      'Simulate an authorized Education Department revocation in an isolated branch, appending a linked revocation entry with a synthetic reason.',
    whyItMatters:
      'Revoking a certificate never erases history; both the original issuance and the revocation order remain permanently auditable in the transparency log.',
    expectedResult:
      'When re-verified, the employer clearly sees REVOKED — ISSUER REVOKED THIS RECORD alongside the preserved history.',
    tooltip: 'Runs in an isolated revocation branch so the earlier valid walkthrough record stays uncorrupted.',
  },
  {
    number: 9,
    id: 'offline',
    shortTitle: 'Offline & Stale',
    title: 'Offline Verification & Stale Checkpoints',
    actor: 'Verifier',
    whatIsHappening:
      'Verify the v1 offline JSON bundle with simulated zero internet connectivity, then compare its older checkpoint against the newer v2 checkpoint.',
    whyItMatters:
      'Offline proofs confirm mathematical validity against a past trusted checkpoint, but cannot prove newer corrections or revocations have not occurred since.',
    expectedResult:
      'Clear visual distinction between OUTDATED PROOF — CHECKPOINT IS STALE and INVALID, plus a 5-state comparison guide.',
    tooltip: 'An outdated proof is NOT automatically invalid—it means a fresher checkpoint check is required.',
  },
  {
    number: 10,
    id: 'witnesses',
    shortTitle: 'Witnesses',
    title: 'Witness Co-Signing & Split-View Detection',
    actor: 'Witnesses',
    whatIsHappening:
      'Inspect 3/3 simulated witness Ed25519 co-signatures over the sandbox checkpoint, then trigger a conflicting split-view checkpoint with a forged Merkle root.',
    whyItMatters:
      'Independent witnesses prevent a compromised log operator from showing one history to citizens and a different history to auditors.',
    expectedResult:
      'Valid checkpoint passes 3/3 witness checks; conflicting checkpoint is rejected immediately with a split-view alert.',
    tooltip: 'Witness identities are synthetic demo labels running real Ed25519 signature checks in-browser.',
  },
  {
    number: 11,
    id: 'ai-monitor',
    shortTitle: 'AI Monitoring',
    title: 'Auxiliary AI-Assisted Anomaly Monitoring',
    actor: 'Auditor',
    whatIsHappening:
      'Review synthetic issuance and revocation metadata passed through a simulated Isolation Forest-style anomaly scorer for human auditor triage.',
    whyItMatters:
      'Anomaly detection surfaces suspicious operational patterns (like sudden spikes or revocation bursts) while keeping cryptographic proofs as the sole source of validity.',
    expectedResult:
      'Interactive anomaly chart, synthetic metadata table, anomaly alert, and explicit AI vs. cryptographic boundary notice.',
    tooltip: 'Simulated client-side Isolation Forest scoring—AI NEVER determines cryptographic validity or proves fraud.',
  },
  {
    number: 12,
    id: 'summary',
    shortTitle: 'Summary',
    title: 'Guided Demo Complete',
    actor: 'Summary',
    whatIsHappening:
      'Review every stage of the GovCT certificate lifecycle you just experienced across issuance, verification, lineage, tamper detection, witnesses, and monitoring.',
    whyItMatters:
      'GovCT demonstrates how public records can be independently verifiable, tamper-evident, and historically transparent without blockchain consensus overhead.',
    expectedResult:
      'Complete checklist with options to restart the guided demo or return to the full GovCT dashboard.',
    tooltip: 'Use Return to Main Dashboard to explore all 4 Maharashtra departments and the live SQLite transparency log.',
  },
];

export interface DemoCertificatePayload {
  record_id: string;
  certificate_type: string;
  student_name: string;
  program: string;
  institution: string;
  degree_class: string;
  cgpa: string;
  graduation_year: string;
  issue_date: string;
  issuing_authority: string;
  synthetic_demo: boolean;
  revocation_reason?: string;
  effective_date?: string;
  correction_note?: string;
}

export interface SandboxEntry {
  leaf_index: number;
  version_label: string;
  entry_kind: 'ISSUED' | 'CORRECTED' | 'REVOKED';
  timestamp: string;
  reason?: string;
  payload: DemoCertificatePayload;
  canonical_json: string;
  salt_hex: string;
  commitment_hash: string;
  issuer_signature_hex: string;
  kid: string;
  public_leaf: PublicLeaf;
  leaf_hash: string;
  inclusion_proof: InclusionProof;
  checkpoint: SignedCheckpoint;
  offline_bundle: OfflineBundleV1;
  superseded_by_leaf_index: number | null;
}

export interface DemoKeyPublicBundle {
  issuer_kid: string;
  issuer_dept_id: 'EDU-MH';
  issuer_public_key_hex: string;
  log_id: string;
  log_public_key_hex: string;
  witnesses: Array<{
    witness_id: string;
    name: string;
    organization: string;
    public_key_hex: string;
  }>;
}

export interface SandboxIssuanceTrace {
  step: number;
  label: string;
  detail: string;
  outputPreview: string;
  status: 'done';
}

export interface SandboxState {
  publicKeys: DemoKeyPublicBundle;
  /** Internal ephemeral signing material — never rendered in UI or exported */
  _internalSigners: {
    issuerPrivateKeyHex: string;
    logPrivateKeyHex: string;
    witnessPrivateKeys: Record<string, string>;
  };
  /** Real RFC 6962 leaf hashes in append-only order */
  leafHashes: string[];
  entries: SandboxEntry[];
  /** Latest valid active entry (v1 initially, then v2 after correction) */
  v1Entry: SandboxEntry | null;
  v2Entry: SandboxEntry | null;
  /** Isolated revocation branch (never corrupts v1/v2 valid history) */
  revocationBranch: {
    revokedEntry: SandboxEntry;
    historyEntries: SandboxEntry[];
    consistencyProof: ConsistencyProof;
  } | null;
  consistencyV1ToV2: ConsistencyProof | null;
  lastIssuanceTrace: SandboxIssuanceTrace[];
}

export interface TamperSimulationResult {
  originalPayload: DemoCertificatePayload;
  tamperedPayload: DemoCertificatePayload;
  originalCommitment: string;
  tamperedCommitment: string;
  tamperedField: string;
  originalValue: string;
  tamperedValue: string;
  report: OfflineVerificationReport;
}

export interface WitnessConflictResult {
  validCheckpoint: SignedCheckpoint;
  conflictingCheckpoint: SignedCheckpoint;
  validWitnessChecks: Array<{
    witness_id: string;
    name: string;
    organization: string;
    signature_hex: string;
    verified: boolean;
    reason: string;
  }>;
  conflictChecks: Array<{
    witness_id: string;
    name: string;
    organization: string;
    verdict: 'REJECTED';
    reason: string;
  }>;
}

export interface AnomalyActivityPoint {
  id: string;
  date: string;
  department: string;
  issuanceCount: number;
  revocationCount: number;
  offHoursRatio: number;
  avgIntervalSec: number;
  isolationScore: number; // 0..1 (higher = more anomalous)
  avgPathLength: number;
  flagged: boolean;
  label: string;
}
