import {
  canonicalizeJson,
  computeSaltedCommitment,
  findPiiViolations,
  verifyCheckpointSignature,
  verifyCommitmentSignature,
  verifyWitnessCheckpointSignature,
} from './core.ts';
import { computeLeafHash, verifyInclusionProof } from './merkle.ts';
import {
  LEGAL_BOUNDARY_DISCLAIMER,
  OFFLINE_CONSISTENCY_NOTICE,
} from './types.ts';
import type {
  OfflineBundleV1,
  OfflineCheckResult,
  OfflineVerificationReport,
  VerificationOutcome,
} from './types.ts';

/**
 * Pure local offline verification of a govct-offline-bundle.v1.json payload.
 * Makes ZERO network requests.
 */
export function verifyOfflineBundle(input: unknown): OfflineVerificationReport {
  const checks: OfflineCheckResult[] = [];

  if (!input || typeof input !== 'object') {
    return buildFailureReport('UNVERIFIABLE', null, [
      {
        name: 'Bundle JSON Schema',
        passed: false,
        detail: 'Input is not a valid JSON object.',
      },
    ]);
  }

  const b = input as Partial<OfflineBundleV1>;
  const hasSchema =
    b.bundle_version === 'govct-offline-bundle.v1' &&
    Boolean(b.record_id) &&
    Boolean(b.canonical_payload) &&
    Boolean(b.salt_hex) &&
    Boolean(b.issuer_signature_hex) &&
    Boolean(b.public_leaf) &&
    Boolean(b.inclusion_proof) &&
    Boolean(b.checkpoint) &&
    Boolean(b.embedded_public_keys?.issuer?.public_key_hex) &&
    Boolean(b.embedded_public_keys?.log_authority?.public_key_hex);

  checks.push({
    name: 'Bundle Schema & Embedded Keys',
    passed: hasSchema,
    detail: hasSchema
      ? 'Valid govct-offline-bundle.v1 schema with all required proof artifacts and public keys.'
      : 'Missing required fields in govct-offline-bundle.v1 schema.',
  });

  if (!hasSchema) {
    return buildFailureReport('UNVERIFIABLE', b, checks);
  }

  const bundle = b as OfflineBundleV1;

  // 1. Canonicalize & recompute salted commitment
  let commitmentValid = false;
  let recomputedCommitment = '';
  try {
    const canonical = canonicalizeJson(bundle.canonical_payload);
    recomputedCommitment = computeSaltedCommitment(bundle.salt_hex, canonical);
    commitmentValid =
      recomputedCommitment.toLowerCase() === bundle.public_leaf.commitment_hash.toLowerCase();
    checks.push({
      name: 'Salted SHA-256 Commitment',
      passed: commitmentValid,
      detail: commitmentValid
        ? `Recomputed SHA-256(salt || 0x00 || canonical_payload) matches published commitment (${recomputedCommitment.slice(0, 16)}...).`
        : `Mismatch: computed ${recomputedCommitment.slice(0, 16)}... vs leaf ${bundle.public_leaf.commitment_hash.slice(0, 16)}...`,
    });
  } catch (err) {
    checks.push({
      name: 'Salted SHA-256 Commitment',
      passed: false,
      detail: err instanceof Error ? err.message : 'Commitment calculation failed.',
    });
  }

  // 2. Verify issuer Ed25519 signature over commitment
  const sigValid = verifyCommitmentSignature(
    bundle.public_leaf.commitment_hash,
    bundle.issuer_signature_hex,
    bundle.embedded_public_keys.issuer.public_key_hex,
  );
  const issuerKeyStatus = bundle.embedded_public_keys.issuer.status;
  checks.push({
    name: 'Issuer Ed25519 Signature',
    passed: sigValid && issuerKeyStatus !== 'REVOKED',
    detail: !sigValid
      ? `Ed25519 signature failed verification for key ${bundle.embedded_public_keys.issuer.kid}.`
      : issuerKeyStatus === 'REVOKED'
        ? `Key ${bundle.embedded_public_keys.issuer.kid} is marked REVOKED in bundle.`
        : `Valid Ed25519 signature verified under ${bundle.embedded_public_keys.issuer.kid} (${issuerKeyStatus}).`,
  });

  // 3. Reconstruct leaf hash & check inclusion proof
  const recomputedLeafHash = computeLeafHash(bundle.public_leaf);
  const leafHashMatchesProof =
    recomputedLeafHash.toLowerCase() === bundle.inclusion_proof.leaf_hash.toLowerCase();
  const rootMatchesCheckpoint =
    bundle.inclusion_proof.root_hash.toLowerCase() === bundle.checkpoint.root_hash.toLowerCase();
  const proofPasses =
    leafHashMatchesProof &&
    rootMatchesCheckpoint &&
    bundle.inclusion_proof.tree_size === bundle.checkpoint.tree_size &&
    verifyInclusionProof(bundle.inclusion_proof);

  checks.push({
    name: 'Merkle Leaf & Inclusion Proof',
    passed: proofPasses,
    detail: proofPasses
      ? `Leaf #${bundle.inclusion_proof.leaf_index} verified along ${bundle.inclusion_proof.hashes.length}-step RFC 6962 path to checkpoint root.`
      : !leafHashMatchesProof
        ? 'Recomputed SHA-256(0x00 || leaf_bytes) does not match inclusion proof leaf hash.'
        : !rootMatchesCheckpoint
          ? 'Inclusion proof root hash does not match checkpoint root hash.'
          : 'Merkle inclusion proof failed to reconstruct the checkpoint root hash.',
  });

  // 4. Verify checkpoint log signature
  const checkpointSigValid = verifyCheckpointSignature(
    bundle.checkpoint,
    bundle.checkpoint.log_signature,
    bundle.embedded_public_keys.log_authority.public_key_hex,
  );
  checks.push({
    name: 'Checkpoint Log Signature',
    passed: checkpointSigValid,
    detail: checkpointSigValid
      ? `Checkpoint #${bundle.checkpoint.checkpoint_id} (tree size ${bundle.checkpoint.tree_size}) signed by ${bundle.embedded_public_keys.log_authority.log_id}.`
      : 'Checkpoint log signature failed verification.',
  });

  // 5. Verify embedded witness co-signatures
  const witnessResults = (bundle.checkpoint.witness_signatures || []).map((ws) => {
    const keyInfo = bundle.embedded_public_keys.witnesses.find(
      (w) => w.witness_id === ws.witness_id,
    );
    const verified =
      ws.status === 'SIGNED' &&
      Boolean(keyInfo?.public_key_hex) &&
      verifyWitnessCheckpointSignature(
        ws.witness_id,
        bundle.checkpoint,
        ws.signature_hex,
        keyInfo!.public_key_hex,
      );
    return {
      witness_id: ws.witness_id,
      name: keyInfo?.name || ws.witness_id,
      verified,
      status: ws.status,
    };
  });
  const verifiedWitnessCount = witnessResults.filter((w) => w.verified).length;
  const witnessPassed = verifiedWitnessCount >= 1;
  checks.push({
    name: 'Witness Co-Signatures',
    passed: witnessPassed,
    detail: witnessPassed
      ? `${verifiedWitnessCount} independent witness co-signature(s) cryptographically verified.`
      : 'No valid witness co-signatures verified against embedded witness keys.',
  });

  // 6. Zero-PII check on public leaf
  const piiViolations = findPiiViolations(bundle.public_leaf);
  checks.push({
    name: 'Public Leaf Zero-PII Boundary',
    passed: piiViolations.length === 0,
    detail:
      piiViolations.length === 0
        ? 'Confirmed zero personal data (PII) in public Merkle leaf.'
        : `PII fields detected in public leaf: ${piiViolations.join(', ')}`,
  });

  // Determine exact PRD outcome
  let outcome: VerificationOutcome = 'VERIFIED';
  if (!commitmentValid) {
    outcome = 'COMMITMENT MISMATCH';
  } else if (!sigValid || issuerKeyStatus === 'REVOKED') {
    outcome = 'INVALID SIGNATURE';
  } else if (!proofPasses || !checkpointSigValid) {
    outcome = 'MERKLE PROOF FAILED';
  } else if (bundle.public_leaf.entry_kind === 'REVOKED') {
    outcome = 'REVOKED';
  } else if (!witnessPassed || piiViolations.length > 0) {
    outcome = 'UNVERIFIABLE';
  }

  return {
    outcome,
    valid: outcome === 'VERIFIED',
    record_id: bundle.record_id,
    version_label: bundle.version_label,
    dept_id: bundle.public_leaf.dept_id,
    kid: bundle.public_leaf.kid,
    checkpoint_id: bundle.checkpoint.checkpoint_id,
    checkpoint_timestamp: bundle.checkpoint.timestamp,
    tree_size: bundle.checkpoint.tree_size,
    root_hash: bundle.checkpoint.root_hash,
    leaf_index: bundle.inclusion_proof.leaf_index,
    commitment_hash: bundle.public_leaf.commitment_hash,
    checks,
    witness_results: witnessResults,
    offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
  };
}

function buildFailureReport(
  outcome: VerificationOutcome,
  b: Partial<OfflineBundleV1> | null,
  checks: OfflineCheckResult[],
): OfflineVerificationReport {
  return {
    outcome,
    valid: false,
    record_id: b?.record_id || 'UNKNOWN',
    version_label: b?.version_label || 'UNKNOWN',
    dept_id: b?.public_leaf?.dept_id || 'UNKNOWN',
    kid: b?.public_leaf?.kid || 'UNKNOWN',
    checkpoint_id: b?.checkpoint?.checkpoint_id ?? 0,
    checkpoint_timestamp: b?.checkpoint?.timestamp || 'UNKNOWN',
    tree_size: b?.checkpoint?.tree_size ?? 0,
    root_hash: b?.checkpoint?.root_hash || '',
    leaf_index: b?.inclusion_proof?.leaf_index ?? -1,
    commitment_hash: b?.public_leaf?.commitment_hash || '',
    checks,
    witness_results: [],
    offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
  };
}
