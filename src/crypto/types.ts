export type DepartmentId = 'REV-MH' | 'MUNI-MH' | 'EDU-MH' | 'RTI-MH';

export type RecordCategory = 'CERTIFICATE' | 'RTI_REPLY' | 'LAND_RECORD' | 'LICENCE';

export type EntryKind = 'ISSUED' | 'CORRECTED' | 'REVOKED';

export type KeyStatus = 'ACTIVE' | 'RETIRED' | 'REVOKED';

export type AuditStatusLevel = 'HEALTHY' | 'WARNING' | 'CRITICAL';

export type VerificationOutcome =
  | 'VERIFIED'
  | 'INVALID SIGNATURE'
  | 'COMMITMENT MISMATCH'
  | 'MERKLE PROOF FAILED'
  | 'REVOKED'
  | 'SUPERSEDED'
  | 'UNVERIFIABLE';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'DEPARTMENT_OFFICIAL'
  | 'WITNESS'
  | 'AUDITOR'
  | 'CITIZEN';

export interface PublicLeaf {
  dept_id: DepartmentId;
  kid: string;
  record_id: string;
  record_category: RecordCategory;
  version_label: string;
  entry_kind: EntryKind;
  supersedes_record_id: string | null;
  supersedes_leaf_index: number | null;
  commitment_hash: string;
  metadata: Record<string, string | number | boolean>;
}

export interface CheckpointPayload {
  log_id: string;
  tree_size: number;
  root_hash: string;
  timestamp: string;
}

export interface WitnessSignatureEntry {
  witness_id: string;
  witness_name?: string;
  public_key_hex?: string;
  signature_hex: string;
  status: 'SIGNED' | 'REJECTED';
  reason?: string;
  signed_at: string;
}

export interface SignedCheckpoint extends CheckpointPayload {
  checkpoint_id: number;
  log_signature: string;
  witness_signatures: WitnessSignatureEntry[];
  status: string;
}

export interface InclusionProof {
  leaf_index: number;
  tree_size: number;
  leaf_hash: string;
  root_hash: string;
  hashes: string[];
}

export interface ConsistencyProof {
  from_size: number;
  to_size: number;
  from_root: string;
  to_root: string;
  hashes: string[];
}

export interface OfflineBundleV1 {
  bundle_version: 'govct-offline-bundle.v1';
  exported_at: string;
  offline_consistency_notice: string;
  record_id: string;
  version_label: string;
  canonical_payload: Record<string, unknown>;
  salt_hex: string;
  issuer_signature_hex: string;
  public_leaf: PublicLeaf;
  inclusion_proof: InclusionProof;
  checkpoint: SignedCheckpoint;
  embedded_public_keys: {
    issuer: {
      kid: string;
      dept_id: string;
      public_key_hex: string;
      status: KeyStatus;
    };
    log_authority: {
      log_id: string;
      public_key_hex: string;
    };
    witnesses: Array<{
      witness_id: string;
      name: string;
      public_key_hex: string;
    }>;
  };
}

export interface OfflineCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface OfflineVerificationReport {
  outcome: VerificationOutcome;
  valid: boolean;
  record_id: string;
  version_label: string;
  dept_id: string;
  kid: string;
  checkpoint_id: number;
  checkpoint_timestamp: string;
  tree_size: number;
  root_hash: string;
  leaf_index: number;
  commitment_hash: string;
  checks: OfflineCheckResult[];
  witness_results: Array<{
    witness_id: string;
    name: string;
    verified: boolean;
    status: string;
  }>;
  offline_consistency_notice: string;
  legal_disclaimer: string;
}

export const OFFLINE_CONSISTENCY_NOTICE =
  'Offline verification checks the record against the trusted checkpoint only. It does not prove current global consistency of the live log, nor does it guarantee that a subsequent v2 correction or revoked entry has not been logged after the checkpoint timestamp.';

export const LEGAL_BOUNDARY_DISCLAIMER =
  'GovCT provides cryptographic tamper evidence and record inclusion verification. It does not independently establish the truth of information entered before commitment, guarantee statutory validity, or replace applicable administrative and legal procedures.';

export const PII_FORBIDDEN_FIELDS = [
  'owner_name',
  'student_name',
  'applicant_name',
  'citizen_name',
  'full_name',
  'name',
  'aadhaar',
  'aadhaar_number',
  'uidai',
  'phone',
  'mobile',
  'phone_number',
  'mobile_number',
  'email',
  'personal_email',
  'address',
  'residential_address',
  'home_address',
  'pan',
  'pan_number',
  'dob',
  'date_of_birth',
  'guardian_name',
  'father_name',
  'mother_name',
  'rti_applicant',
  'applicant_identity',
] as const;
