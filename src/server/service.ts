import type { DatabaseSync } from 'node:sqlite';
import {
  assertZeroPiiLeaf,
  canonicalizeJson,
  computeSaltedCommitment,
  findPiiViolations,
  generateEd25519Keypair,
  generateSaltHex,
  signCheckpoint,
  signCommitment,
  signWitnessCheckpoint,
  verifyCheckpointSignature,
  verifyCommitmentSignature,
  verifyWitnessCheckpointSignature,
} from '../crypto/core.ts';
import {
  buildMerkleTreeVisualization,
  computeLeafHash,
  computeMerkleRoot,
  generateConsistencyProof,
  generateInclusionProof,
  verifyConsistencyProof,
  verifyInclusionProof,
} from '../crypto/merkle.ts';
import {
  LEGAL_BOUNDARY_DISCLAIMER,
  OFFLINE_CONSISTENCY_NOTICE,
} from '../crypto/types.ts';
import type {
  AuditStatusLevel,
  DepartmentId,
  EntryKind,
  KeyStatus,
  OfflineBundleV1,
  PublicLeaf,
  RecordCategory,
  SignedCheckpoint,
  UserRole,
  VerificationOutcome,
} from '../crypto/types.ts';
import { LOG_ID } from './seed.ts';

export interface AuthActor {
  user_id: string;
  username: string;
  display_name: string;
  role: UserRole;
  dept_id: string | null;
  witness_id: string | null;
}

export interface CommitRecordInput {
  record_id: string;
  dept_id: DepartmentId;
  record_category: RecordCategory;
  entry_kind: EntryKind;
  payload: Record<string, unknown>;
  metadata: Record<string, string | number | boolean>;
  reason?: string;
  kid?: string;
}

export function getPublicLeafRows(db: DatabaseSync) {
  return db
    .prepare(
      `SELECT l.*, d.short_name as dept_short_name, d.name as dept_name
       FROM public_log_leaves l
       JOIN departments d ON d.dept_id = l.dept_id
       ORDER BY l.leaf_index ASC`,
    )
    .all() as Array<{
    leaf_index: number;
    dept_id: DepartmentId;
    dept_short_name: string;
    dept_name: string;
    kid: string;
    record_id: string;
    record_category: RecordCategory;
    version_label: string;
    entry_kind: EntryKind;
    supersedes_record_id: string | null;
    supersedes_leaf_index: number | null;
    commitment_hash: string;
    metadata_json: string;
    leaf_hash: string;
    checkpoint_id: number;
    committed_at: string;
  }>;
}

export function toPublicLeafObject(row: {
  dept_id: DepartmentId;
  kid: string;
  record_id: string;
  record_category: RecordCategory;
  version_label: string;
  entry_kind: EntryKind;
  supersedes_record_id: string | null;
  supersedes_leaf_index: number | null;
  commitment_hash: string;
  metadata_json: string;
}): PublicLeaf {
  return {
    dept_id: row.dept_id,
    kid: row.kid,
    record_id: row.record_id,
    record_category: row.record_category,
    version_label: row.version_label,
    entry_kind: row.entry_kind,
    supersedes_record_id: row.supersedes_record_id,
    supersedes_leaf_index: row.supersedes_leaf_index,
    commitment_hash: row.commitment_hash,
    metadata: JSON.parse(row.metadata_json),
  };
}

export function getCheckpointById(db: DatabaseSync, checkpointId: number): SignedCheckpoint | null {
  const cp = db
    .prepare('SELECT * FROM checkpoints WHERE checkpoint_id = ?')
    .get(checkpointId) as
    | {
        checkpoint_id: number;
        log_id: string;
        tree_size: number;
        root_hash: string;
        timestamp: string;
        log_signature: string;
        status: string;
      }
    | undefined;
  if (!cp) return null;

  const sigs = db
    .prepare(
      `SELECT ws.witness_id, w.name as witness_name, w.public_key_hex, ws.signature_hex, ws.status, ws.reason, ws.signed_at
       FROM witness_signatures ws
       JOIN witnesses w ON w.witness_id = ws.witness_id
       WHERE ws.checkpoint_id = ?
       ORDER BY ws.id ASC`,
    )
    .all(checkpointId) as unknown as SignedCheckpoint['witness_signatures'];

  return {
    checkpoint_id: cp.checkpoint_id,
    log_id: cp.log_id,
    tree_size: cp.tree_size,
    root_hash: cp.root_hash,
    timestamp: cp.timestamp,
    log_signature: cp.log_signature,
    status: cp.status,
    witness_signatures: sigs,
  };
}

export function getLatestCheckpoint(db: DatabaseSync): SignedCheckpoint | null {
  const row = db
    .prepare('SELECT checkpoint_id FROM checkpoints ORDER BY checkpoint_id DESC LIMIT 1')
    .get() as { checkpoint_id: number } | undefined;
  if (!row) return null;
  return getCheckpointById(db, row.checkpoint_id);
}

export function getAllCheckpoints(db: DatabaseSync): SignedCheckpoint[] {
  const rows = db
    .prepare('SELECT checkpoint_id FROM checkpoints ORDER BY checkpoint_id DESC')
    .all() as Array<{ checkpoint_id: number }>;
  return rows
    .map((r) => getCheckpointById(db, r.checkpoint_id))
    .filter((x): x is SignedCheckpoint => x !== null);
}

export function commitRecord(db: DatabaseSync, actor: AuthActor, input: CommitRecordInput) {
  // RBAC check
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'DEPARTMENT_OFFICIAL') {
    throw new Error('Unauthorized: only Department Officials or Super Administrators may commit records.');
  }
  if (actor.role === 'DEPARTMENT_OFFICIAL' && actor.dept_id !== input.dept_id) {
    throw new Error(`Unauthorized: official assigned to ${actor.dept_id} cannot issue records for ${input.dept_id}.`);
  }

  const recordId = input.record_id.trim();
  if (!recordId || recordId.length < 4) {
    throw new Error('Record ID must be at least 4 characters.');
  }

  // Locate signing key
  const keyRow = input.kid
    ? (db
        .prepare('SELECT * FROM issuer_keys WHERE kid = ? AND dept_id = ?')
        .get(input.kid, input.dept_id) as
        | { kid: string; dept_id: string; public_key_hex: string; private_key_hex_demo: string; status: KeyStatus }
        | undefined)
    : (db
        .prepare("SELECT * FROM issuer_keys WHERE dept_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1")
        .get(input.dept_id) as
        | { kid: string; dept_id: string; public_key_hex: string; private_key_hex_demo: string; status: KeyStatus }
        | undefined);

  if (!keyRow) {
    throw new Error(`No signing key found for department ${input.dept_id}.`);
  }
  if (keyRow.status !== 'ACTIVE') {
    throw new Error(
      `Signing rejected: key ${keyRow.kid} is ${keyRow.status}. Only ACTIVE keys may sign new commitments.`,
    );
  }

  // Validate existing record state for ISSUED vs CORRECTED vs REVOKED
  const existingRecord = db
    .prepare('SELECT * FROM records WHERE record_id = ?')
    .get(recordId) as
    | { record_id: string; dept_id: DepartmentId; current_version: string; current_status: EntryKind }
    | undefined;

  let versionLabel = 'v1';
  let supersedesRecordId: string | null = null;
  let supersedesLeafIndex: number | null = null;

  if (input.entry_kind === 'ISSUED') {
    if (existingRecord) {
      throw new Error(`Record ${recordId} already exists. Use CORRECTED or REVOKED to append a linked entry.`);
    }
  } else {
    if (!existingRecord) {
      throw new Error(`Cannot issue ${input.entry_kind} for ${recordId}: original record not found.`);
    }
    if (existingRecord.dept_id !== input.dept_id) {
      throw new Error(`Department mismatch for ${recordId}: belongs to ${existingRecord.dept_id}.`);
    }
    const latestLeaf = db
      .prepare('SELECT leaf_index, version_label FROM public_log_leaves WHERE record_id = ? ORDER BY leaf_index DESC LIMIT 1')
      .get(recordId) as { leaf_index: number; version_label: string };
    supersedesRecordId = recordId;
    supersedesLeafIndex = latestLeaf.leaf_index;

    if (input.entry_kind === 'REVOKED') {
      versionLabel = 'revoked';
    } else {
      const countRows = db
        .prepare('SELECT COUNT(*) as cnt FROM public_log_leaves WHERE record_id = ?')
        .get(recordId) as { cnt: number };
      versionLabel = `v${countRows.cnt + 1}`;
    }
  }

  const now = new Date().toISOString();
  const payloadWithId = { ...input.payload, record_id: recordId };
  const canonicalPayload = canonicalizeJson(payloadWithId);
  const saltHex = generateSaltHex(16);
  const commitmentHash = computeSaltedCommitment(saltHex, canonicalPayload);
  const issuerSigHex = signCommitment(commitmentHash, keyRow.private_key_hex_demo);

  const publicLeaf: PublicLeaf = {
    dept_id: input.dept_id,
    kid: keyRow.kid,
    record_id: recordId,
    record_category: input.record_category,
    version_label: versionLabel,
    entry_kind: input.entry_kind,
    supersedes_record_id: supersedesRecordId,
    supersedes_leaf_index: supersedesLeafIndex,
    commitment_hash: commitmentHash,
    metadata: input.metadata || {},
  };

  // Enforce Zero-PII rule before appending to public Merkle log
  assertZeroPiiLeaf(publicLeaf);

  const leafHash = computeLeafHash(publicLeaf);
  const existingLeaves = getPublicLeafRows(db);
  const allLeafHashes = [...existingLeaves.map((r) => r.leaf_hash), leafHash];
  const leafIndex = allLeafHashes.length - 1;
  const newTreeSize = allLeafHashes.length;
  const newRootHash = computeMerkleRoot(allLeafHashes);

  const logAuth = db
    .prepare('SELECT * FROM log_authorities WHERE log_id = ?')
    .get(LOG_ID) as { log_id: string; public_key_hex: string; private_key_hex_demo: string };

  const cpBase = {
    log_id: LOG_ID,
    tree_size: newTreeSize,
    root_hash: newRootHash,
    timestamp: now,
  };
  const logSignature = signCheckpoint(cpBase, logAuth.private_key_hex_demo);

  db.exec('BEGIN TRANSACTION;');
  try {
    const cpRes = db
      .prepare(
        `INSERT INTO checkpoints (log_id, tree_size, root_hash, timestamp, log_signature, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'COSIGNED', ?)`,
      )
      .run(LOG_ID, newTreeSize, newRootHash, now, logSignature, now);
    const checkpointId = Number(cpRes.lastInsertRowid);

    if (!existingRecord) {
      db.prepare(
        `INSERT INTO records (record_id, dept_id, record_category, current_version, current_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(recordId, input.dept_id, input.record_category, versionLabel, input.entry_kind, now, now);
    } else {
      db.prepare(
        `UPDATE records SET current_version = ?, current_status = ?, updated_at = ? WHERE record_id = ?`,
      ).run(versionLabel, input.entry_kind, now, recordId);
    }

    db.prepare(
      `INSERT INTO record_payloads (record_id, version_label, canonical_payload_json, salt_hex, issuer_signature_hex, kid, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(recordId, versionLabel, canonicalPayload, saltHex, issuerSigHex, keyRow.kid, now);

    db.prepare(
      `INSERT INTO public_log_leaves (
        leaf_index, dept_id, kid, record_id, record_category, version_label, entry_kind,
        supersedes_record_id, supersedes_leaf_index, commitment_hash, metadata_json, leaf_hash, checkpoint_id, committed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      leafIndex,
      input.dept_id,
      keyRow.kid,
      recordId,
      input.record_category,
      versionLabel,
      input.entry_kind,
      supersedesRecordId,
      supersedesLeafIndex,
      commitmentHash,
      canonicalizeJson(publicLeaf.metadata),
      leafHash,
      checkpointId,
      now,
    );

    db.prepare(
      `INSERT INTO record_lineage (
        record_id, version_label, entry_kind, leaf_index, commitment_hash,
        supersedes_record_id, supersedes_leaf_index, reason, issuer_kid, committed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      recordId,
      versionLabel,
      input.entry_kind,
      leafIndex,
      commitmentHash,
      supersedesRecordId,
      supersedesLeafIndex,
      input.reason ||
        (input.entry_kind === 'ISSUED'
          ? 'Initial certified record commitment'
          : input.entry_kind === 'CORRECTED'
            ? 'Official administrative correction'
            : 'Official revocation order'),
      keyRow.kid,
      now,
    );

    const visual = buildMerkleTreeVisualization(allLeafHashes);
    const insertNode = db.prepare(
      `INSERT OR REPLACE INTO merkle_nodes (node_id, checkpoint_id, depth, start_leaf, end_leaf, node_hash)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const node of visual.nodes) {
      insertNode.run(`cp${checkpointId}-${node.id}`, checkpointId, node.depth, node.startLeaf, node.endLeaf, node.hash);
    }

    db.prepare(
      `UPDATE issuer_keys SET signed_count = signed_count + 1, last_used_at = ? WHERE kid = ?`,
    ).run(now, keyRow.kid);

    // Witness verification & co-signing (first 2 active witnesses verify consistency automatically)
    const activeWitnesses = db
      .prepare("SELECT * FROM witnesses WHERE status = 'ACTIVE' ORDER BY witness_id ASC")
      .all() as Array<{
      witness_id: string;
      public_key_hex: string;
      private_key_hex_demo: string;
      last_signed_tree_size: number;
      last_signed_root_hash: string | null;
    }>;

    for (const w of activeWitnesses.slice(0, 2)) {
      const sigOk = verifyCheckpointSignature(cpBase, logSignature, logAuth.public_key_hex);
      const monotonicOk = newTreeSize > w.last_signed_tree_size;
      let consistencyOk = true;
      if (w.last_signed_tree_size > 0 && w.last_signed_root_hash) {
        const cProof = generateConsistencyProof(allLeafHashes, w.last_signed_tree_size, newTreeSize);
        consistencyOk =
          cProof.from_root === w.last_signed_root_hash && verifyConsistencyProof(cProof);
      }

      if (sigOk && monotonicOk && consistencyOk) {
        const wSig = signWitnessCheckpoint(w.witness_id, cpBase, w.private_key_hex_demo);
        db.prepare(
          `INSERT INTO witness_signatures (checkpoint_id, witness_id, signature_hex, status, reason, signed_at)
           VALUES (?, ?, ?, 'SIGNED', ?, ?)`,
        ).run(
          checkpointId,
          w.witness_id,
          wSig,
          `Verified monotonic growth ${w.last_signed_tree_size} → ${newTreeSize} & consistency proof.`,
          now,
        );
        db.prepare(
          `UPDATE witnesses SET last_signed_checkpoint_id = ?, last_signed_tree_size = ?, last_signed_root_hash = ? WHERE witness_id = ?`,
        ).run(checkpointId, newTreeSize, newRootHash, w.witness_id);
      }
    }

    const eventType =
      input.entry_kind === 'ISSUED'
        ? 'RECORD_COMMITTED'
        : input.entry_kind === 'CORRECTED'
          ? 'RECORD_CORRECTED'
          : 'RECORD_REVOKED';
    db.prepare(
      `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      eventType,
      `${input.entry_kind === 'ISSUED' ? 'Committed' : input.entry_kind === 'CORRECTED' ? 'Corrected' : 'Revoked'} ${recordId} (${versionLabel})`,
      `${input.dept_id} committed ${input.record_category} at Leaf #${leafIndex} under key ${keyRow.kid}.`,
      actor.role,
      recordId,
      checkpointId,
      now,
    );

    db.exec('COMMIT;');

    const inclusionProof = generateInclusionProof(allLeafHashes, leafIndex);
    const checkpoint = getCheckpointById(db, checkpointId)!;

    return {
      record_id: recordId,
      version_label: versionLabel,
      entry_kind: input.entry_kind,
      leaf_index: leafIndex,
      commitment_hash: commitmentHash,
      issuer_signature_hex: issuerSigHex,
      kid: keyRow.kid,
      signed_inclusion_proof: inclusionProof,
      checkpoint,
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getLineage(db: DatabaseSync, recordId: string) {
  const record = db.prepare('SELECT * FROM records WHERE record_id = ?').get(recordId) as
    | {
        record_id: string;
        dept_id: DepartmentId;
        record_category: RecordCategory;
        current_version: string;
        current_status: EntryKind;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!record) return null;

  const entries = db
    .prepare(
      `SELECT rl.*, pl.checkpoint_id, pl.kid, pl.leaf_hash, pl.metadata_json
       FROM record_lineage rl
       JOIN public_log_leaves pl ON pl.leaf_index = rl.leaf_index
       WHERE rl.record_id = ?
       ORDER BY rl.leaf_index ASC`,
    )
    .all(recordId) as Array<{
    id: number;
    record_id: string;
    version_label: string;
    entry_kind: EntryKind;
    leaf_index: number;
    commitment_hash: string;
    supersedes_record_id: string | null;
    supersedes_leaf_index: number | null;
    reason: string;
    issuer_kid: string;
    committed_at: string;
    checkpoint_id: number;
    kid: string;
    leaf_hash: string;
    metadata_json: string;
  }>;

  const latestCheckpoint = getLatestCheckpoint(db);
  return {
    record,
    lineage: entries.map((e) => ({
      ...e,
      metadata: JSON.parse(e.metadata_json),
    })),
    latest_checkpoint: latestCheckpoint,
  };
}

export function verifyRecordOnline(
  db: DatabaseSync,
  recordId: string,
  leafIndexOverride?: number,
  mode: 'ONLINE' | 'QR' = 'ONLINE',
) {
  const leaves = getPublicLeafRows(db);
  const targetRow =
    leafIndexOverride !== undefined
      ? leaves.find((l) => l.record_id === recordId && l.leaf_index === leafIndexOverride)
      : [...leaves].reverse().find((l) => l.record_id === recordId);

  if (!targetRow) {
    return {
      outcome: 'UNVERIFIABLE' as VerificationOutcome,
      valid: false,
      record_id: recordId,
      message: `Record ${recordId} was not found in the public transparency log.`,
      checks: [],
      legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
    };
  }

  const payloadRow = db
    .prepare(
      `SELECT * FROM record_payloads WHERE record_id = ? AND version_label = ? ORDER BY payload_id DESC LIMIT 1`,
    )
    .get(targetRow.record_id, targetRow.version_label) as
    | {
        canonical_payload_json: string;
        salt_hex: string;
        issuer_signature_hex: string;
        kid: string;
      }
    | undefined;

  const keyRow = db
    .prepare('SELECT kid, dept_id, public_key_hex, status, revoked_reason FROM issuer_keys WHERE kid = ?')
    .get(targetRow.kid) as
    | {
        kid: string;
        dept_id: string;
        public_key_hex: string;
        status: KeyStatus;
        revoked_reason: string | null;
      }
    | undefined;

  const logAuth = db
    .prepare('SELECT log_id, public_key_hex FROM log_authorities WHERE log_id = ?')
    .get(LOG_ID) as { log_id: string; public_key_hex: string };

  const latestCheckpoint = getLatestCheckpoint(db);
  if (!payloadRow || !keyRow || !latestCheckpoint) {
    return {
      outcome: 'UNVERIFIABLE' as VerificationOutcome,
      valid: false,
      record_id: recordId,
      message: 'Required payload, key material, or checkpoint is missing.',
      checks: [],
      legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
    };
  }

  const publicLeaf = toPublicLeafObject(targetRow);
  const recomputedCommitment = computeSaltedCommitment(
    payloadRow.salt_hex,
    payloadRow.canonical_payload_json,
  );
  const commitmentValid =
    recomputedCommitment.toLowerCase() === targetRow.commitment_hash.toLowerCase();

  const signatureValid = verifyCommitmentSignature(
    targetRow.commitment_hash,
    payloadRow.issuer_signature_hex,
    keyRow.public_key_hex,
  );

  const leafHashes = leaves.map((l) => l.leaf_hash);
  const recomputedLeafHash = computeLeafHash(publicLeaf);
  const leafMatches = recomputedLeafHash.toLowerCase() === targetRow.leaf_hash.toLowerCase();
  const inclusionProof = generateInclusionProof(
    leafHashes.slice(0, latestCheckpoint.tree_size),
    targetRow.leaf_index,
  );
  const merkleValid =
    leafMatches &&
    inclusionProof.root_hash.toLowerCase() === latestCheckpoint.root_hash.toLowerCase() &&
    verifyInclusionProof(inclusionProof);

  const checkpointSigValid = verifyCheckpointSignature(
    latestCheckpoint,
    latestCheckpoint.log_signature,
    logAuth.public_key_hex,
  );

  const witnessChecks = latestCheckpoint.witness_signatures.map((ws) => {
    const verified =
      ws.status === 'SIGNED' &&
      Boolean(ws.public_key_hex) &&
      verifyWitnessCheckpointSignature(
        ws.witness_id,
        latestCheckpoint,
        ws.signature_hex,
        ws.public_key_hex!,
      );
    return {
      witness_id: ws.witness_id,
      witness_name: ws.witness_name || ws.witness_id,
      status: ws.status,
      verified,
    };
  });
  const witnessesValid = witnessChecks.filter((w) => w.verified).length >= 1;

  const piiViolations = findPiiViolations(publicLeaf);
  const zeroPiiValid = piiViolations.length === 0;

  const lineageData = getLineage(db, recordId);
  const lineageEntries = lineageData?.lineage ?? [];
  const latestEntry = lineageEntries[lineageEntries.length - 1];
  const isSuperseded = Boolean(latestEntry && latestEntry.leaf_index > targetRow.leaf_index);
  const isRevoked =
    targetRow.entry_kind === 'REVOKED' || latestEntry?.entry_kind === 'REVOKED';

  let outcome: VerificationOutcome = 'VERIFIED';
  if (!commitmentValid) {
    outcome = 'COMMITMENT MISMATCH';
  } else if (!signatureValid || keyRow.status === 'REVOKED') {
    outcome = 'INVALID SIGNATURE';
  } else if (!merkleValid || !checkpointSigValid) {
    outcome = 'MERKLE PROOF FAILED';
  } else if (isRevoked) {
    outcome = 'REVOKED';
  } else if (isSuperseded) {
    outcome = 'SUPERSEDED';
  } else if (!witnessesValid || !zeroPiiValid) {
    outcome = 'UNVERIFIABLE';
  }

  const checks = [
    {
      name: 'Salted Commitment Verification',
      passed: commitmentValid,
      detail: commitmentValid
        ? 'SHA-256(salt || 0x00 || canonical_payload) matches published commitment hash.'
        : 'Computed salted commitment differs from public leaf commitment.',
    },
    {
      name: 'Issuer Ed25519 Digital Signature',
      passed: signatureValid && keyRow.status !== 'REVOKED',
      detail:
        keyRow.status === 'REVOKED'
          ? `Issuer key ${keyRow.kid} has status REVOKED.`
          : signatureValid
            ? `Signature verified with ${keyRow.kid} (${keyRow.status}).`
            : 'Ed25519 signature verification failed.',
    },
    {
      name: 'Merkle Inclusion Proof (RFC 6962)',
      passed: merkleValid,
      detail: merkleValid
        ? `Leaf #${targetRow.leaf_index} verified via ${inclusionProof.hashes.length}-hash proof to Checkpoint #${latestCheckpoint.checkpoint_id}.`
        : 'Inclusion proof failed to reconstruct checkpoint Merkle root.',
    },
    {
      name: 'Signed Checkpoint & Witness Co-Signatures',
      passed: checkpointSigValid && witnessesValid,
      detail:
        checkpointSigValid && witnessesValid
          ? `Checkpoint #${latestCheckpoint.checkpoint_id} signed by log and ${witnessChecks.filter((w) => w.verified).length} independent witness(es).`
          : 'Checkpoint log signature or witness co-signature check failed.',
    },
    {
      name: 'Zero-PII Public Leaf Compliance',
      passed: zeroPiiValid,
      detail: zeroPiiValid
        ? 'Public log leaf contains zero personal identifiable information.'
        : `PII detected: ${piiViolations.join(', ')}`,
    },
    {
      name: 'Record Lineage Currency',
      passed: !isRevoked && !isSuperseded,
      detail: isRevoked
        ? 'Record has a linked REVOKED entry in its append-only lineage.'
        : isSuperseded
          ? `This ${targetRow.version_label} entry has been superseded by ${latestEntry.version_label} (Leaf #${latestEntry.leaf_index}).`
          : `Active latest version (${targetRow.version_label}) with no superseding revocation.`,
    },
  ];

  // Persist verification session
  db.prepare(
    `INSERT INTO verification_sessions (session_id, record_id, mode, outcome, details_json, verified_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    `VER-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    recordId,
    mode,
    outcome,
    JSON.stringify({ leaf_index: targetRow.leaf_index, checkpoint_id: latestCheckpoint.checkpoint_id }),
    new Date().toISOString(),
  );

  return {
    outcome,
    valid: outcome === 'VERIFIED',
    record_id: targetRow.record_id,
    dept_id: targetRow.dept_id,
    dept_name: targetRow.dept_name,
    record_category: targetRow.record_category,
    version_label: targetRow.version_label,
    entry_kind: targetRow.entry_kind,
    kid: keyRow.kid,
    key_status: keyRow.status,
    leaf_index: targetRow.leaf_index,
    commitment_hash: targetRow.commitment_hash,
    leaf_hash: targetRow.leaf_hash,
    committed_at: targetRow.committed_at,
    public_metadata: publicLeaf.metadata,
    canonical_payload: JSON.parse(payloadRow.canonical_payload_json),
    inclusion_proof: inclusionProof,
    checkpoint: latestCheckpoint,
    witness_checks: witnessChecks,
    lineage: lineageEntries,
    checks,
    legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
  };
}

export function buildOfflineBundleForRecord(
  db: DatabaseSync,
  recordId: string,
  leafIndexOverride?: number,
): OfflineBundleV1 | null {
  const leaves = getPublicLeafRows(db);
  const targetRow =
    leafIndexOverride !== undefined
      ? leaves.find((l) => l.record_id === recordId && l.leaf_index === leafIndexOverride)
      : [...leaves].reverse().find((l) => l.record_id === recordId);

  if (!targetRow) return null;

  const payloadRow = db
    .prepare(
      `SELECT * FROM record_payloads WHERE record_id = ? AND version_label = ? ORDER BY payload_id DESC LIMIT 1`,
    )
    .get(targetRow.record_id, targetRow.version_label) as
    | {
        canonical_payload_json: string;
        salt_hex: string;
        issuer_signature_hex: string;
        kid: string;
      }
    | undefined;

  const keyRow = db
    .prepare('SELECT kid, dept_id, public_key_hex, status FROM issuer_keys WHERE kid = ?')
    .get(targetRow.kid) as
    | { kid: string; dept_id: string; public_key_hex: string; status: KeyStatus }
    | undefined;

  const logAuth = db
    .prepare('SELECT log_id, public_key_hex FROM log_authorities WHERE log_id = ?')
    .get(LOG_ID) as { log_id: string; public_key_hex: string };

  const checkpoint = getLatestCheckpoint(db);
  if (!payloadRow || !keyRow || !checkpoint) return null;

  const leafHashes = leaves.slice(0, checkpoint.tree_size).map((l) => l.leaf_hash);
  const inclusionProof = generateInclusionProof(leafHashes, targetRow.leaf_index);
  const witnesses = db
    .prepare('SELECT witness_id, name, public_key_hex FROM witnesses')
    .all() as Array<{ witness_id: string; name: string; public_key_hex: string }>;

  return {
    bundle_version: 'govct-offline-bundle.v1',
    exported_at: new Date().toISOString(),
    offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    record_id: targetRow.record_id,
    version_label: targetRow.version_label,
    canonical_payload: JSON.parse(payloadRow.canonical_payload_json),
    salt_hex: payloadRow.salt_hex,
    issuer_signature_hex: payloadRow.issuer_signature_hex,
    public_leaf: toPublicLeafObject(targetRow),
    inclusion_proof: inclusionProof,
    checkpoint,
    embedded_public_keys: {
      issuer: {
        kid: keyRow.kid,
        dept_id: keyRow.dept_id,
        public_key_hex: keyRow.public_key_hex,
        status: keyRow.status,
      },
      log_authority: {
        log_id: logAuth.log_id,
        public_key_hex: logAuth.public_key_hex,
      },
      witnesses,
    },
  };
}

export function getConsistencyBetweenCheckpoints(db: DatabaseSync, fromSize: number, toSize: number) {
  const leaves = getPublicLeafRows(db);
  const leafHashes = leaves.map((l) => l.leaf_hash);
  if (fromSize <= 0 || toSize <= 0 || fromSize > toSize || toSize > leafHashes.length) {
    throw new Error(`Invalid tree sizes from=${fromSize} to=${toSize} (current size=${leafHashes.length}).`);
  }
  const proof = generateConsistencyProof(leafHashes, fromSize, toSize);
  const verified = verifyConsistencyProof(proof);
  return {
    ...proof,
    verified,
    growth_delta: toSize - fromSize,
    monotonic: toSize >= fromSize,
  };
}

export function witnessVerifyAndCosign(
  db: DatabaseSync,
  witnessId: string,
  checkpointId: number,
  options?: { simulateCorruptedRoot?: string; simulateNonMonotonicSize?: number },
) {
  const witness = db
    .prepare('SELECT * FROM witnesses WHERE witness_id = ?')
    .get(witnessId) as
    | {
        witness_id: string;
        name: string;
        public_key_hex: string;
        private_key_hex_demo: string;
        last_signed_checkpoint_id: number | null;
        last_signed_tree_size: number;
        last_signed_root_hash: string | null;
      }
    | undefined;
  if (!witness) throw new Error(`Witness ${witnessId} not found.`);

  const checkpoint = getCheckpointById(db, checkpointId);
  if (!checkpoint) throw new Error(`Checkpoint #${checkpointId} not found.`);

  const logAuth = db
    .prepare('SELECT log_id, public_key_hex FROM log_authorities WHERE log_id = ?')
    .get(LOG_ID) as { log_id: string; public_key_hex: string };

  const targetCpPayload = {
    log_id: checkpoint.log_id,
    tree_size: options?.simulateNonMonotonicSize ?? checkpoint.tree_size,
    root_hash: options?.simulateCorruptedRoot ?? checkpoint.root_hash,
    timestamp: checkpoint.timestamp,
  };

  // Step 1: Verify log signature
  const sigValid = verifyCheckpointSignature(
    targetCpPayload,
    checkpoint.log_signature,
    logAuth.public_key_hex,
  );

  // Step 2: Check monotonic growth vs previously accepted witness state
  const prevSize = witness.last_signed_tree_size;
  const monotonicValid =
    prevSize === 0 || targetCpPayload.tree_size >= prevSize;

  // Step 3: Verify consistency proof from prevSize -> targetSize
  let consistencyValid = true;
  let consistencyDetail = 'Genesis verification (no prior witness checkpoint).';
  const leaves = getPublicLeafRows(db).map((l) => l.leaf_hash);

  if (!monotonicValid) {
    consistencyValid = false;
    consistencyDetail = `Non-monotonic regression rejected: proposed tree_size=${targetCpPayload.tree_size} < witness last accepted size=${prevSize}.`;
  } else if (prevSize > 0 && witness.last_signed_root_hash) {
    if (targetCpPayload.tree_size <= leaves.length) {
      const proof = generateConsistencyProof(
        leaves,
        prevSize,
        targetCpPayload.tree_size,
      );
      const customProof = {
        ...proof,
        from_root: witness.last_signed_root_hash,
        to_root: targetCpPayload.root_hash,
      };
      consistencyValid = verifyConsistencyProof(customProof);
      consistencyDetail = consistencyValid
        ? `RFC 6962 consistency proof (${prevSize} → ${targetCpPayload.tree_size}) verified.`
        : `Consistency proof failed: proposed root does not extend witness accepted root at size ${prevSize}.`;
    } else {
      consistencyValid = false;
      consistencyDetail = 'Proposed tree size exceeds observable public log.';
    }
  }

  const now = new Date().toISOString();
  const isSimulatedAttack = Boolean(options?.simulateCorruptedRoot || options?.simulateNonMonotonicSize);

  if (!sigValid || !monotonicValid || !consistencyValid) {
    const rejectionReason = !sigValid
      ? 'Log signature verification failed on proposed checkpoint.'
      : consistencyDetail;

    if (!isSimulatedAttack) {
      db.prepare(
        `INSERT INTO witness_signatures (checkpoint_id, witness_id, signature_hex, status, reason, signed_at)
         VALUES (?, ?, '', 'REJECTED', ?, ?)`,
      ).run(checkpointId, witnessId, rejectionReason, now);
    }

    return {
      accepted: false,
      status: 'REJECTED' as const,
      witness_id: witnessId,
      checkpoint_id: checkpointId,
      checks: { sigValid, monotonicValid, consistencyValid },
      reason: rejectionReason,
    };
  }

  // Prevent duplicate signature in real log
  const alreadySigned = db
    .prepare(
      "SELECT id FROM witness_signatures WHERE checkpoint_id = ? AND witness_id = ? AND status = 'SIGNED'",
    )
    .get(checkpointId, witnessId);
  if (alreadySigned) {
    return {
      accepted: true,
      status: 'SIGNED' as const,
      witness_id: witnessId,
      checkpoint_id: checkpointId,
      checks: { sigValid, monotonicValid, consistencyValid },
      reason: 'Witness already verified and co-signed this checkpoint.',
    };
  }

  const wSig = signWitnessCheckpoint(witnessId, targetCpPayload, witness.private_key_hex_demo);
  db.prepare(
    `INSERT INTO witness_signatures (checkpoint_id, witness_id, signature_hex, status, reason, signed_at)
     VALUES (?, ?, ?, 'SIGNED', ?, ?)`,
  ).run(checkpointId, witnessId, wSig, consistencyDetail, now);

  db.prepare(
    `UPDATE witnesses SET last_signed_checkpoint_id = ?, last_signed_tree_size = ?, last_signed_root_hash = ? WHERE witness_id = ?`,
  ).run(checkpointId, targetCpPayload.tree_size, targetCpPayload.root_hash, witnessId);

  db.prepare(
    `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
     VALUES ('WITNESS_COSIGNED', ?, ?, 'WITNESS', NULL, ?, ?)`,
  ).run(
    `Witness ${witnessId} co-signed Checkpoint #${checkpointId}`,
    consistencyDetail,
    checkpointId,
    now,
  );

  return {
    accepted: true,
    status: 'SIGNED' as const,
    witness_id: witnessId,
    checkpoint_id: checkpointId,
    signature_hex: wSig,
    checks: { sigValid, monotonicValid, consistencyValid },
    reason: consistencyDetail,
  };
}

export function getAuditStatus(db: DatabaseSync) {
  const leaves = getPublicLeafRows(db);
  const checkpoints = getAllCheckpoints(db).reverse(); // chronological
  const logAuth = db
    .prepare('SELECT log_id, public_key_hex FROM log_authorities WHERE log_id = ?')
    .get(LOG_ID) as { log_id: string; public_key_hex: string };

  const leafHashes = leaves.map((l) => l.leaf_hash);
  let liveConsistencyOk = true;
  let zeroPiiOk = true;
  let allSignaturesOk = true;

  for (const l of leaves) {
    const leafObj = toPublicLeafObject(l);
    if (findPiiViolations(leafObj).length > 0) zeroPiiOk = false;
    if (computeLeafHash(leafObj) !== l.leaf_hash) liveConsistencyOk = false;
  }

  let prevSize = 0;
  let prevRoot = '';
  for (const cp of checkpoints) {
    if (!verifyCheckpointSignature(cp, cp.log_signature, logAuth.public_key_hex)) {
      allSignaturesOk = false;
    }
    const expectedRoot = computeMerkleRoot(leafHashes.slice(0, cp.tree_size));
    if (expectedRoot !== cp.root_hash) {
      liveConsistencyOk = false;
    }
    if (prevSize > 0) {
      const cProof = generateConsistencyProof(leafHashes, prevSize, cp.tree_size);
      if (cProof.from_root !== prevRoot || !verifyConsistencyProof(cProof)) {
        liveConsistencyOk = false;
      }
    }
    prevSize = cp.tree_size;
    prevRoot = cp.root_hash;
  }

  const events = db
    .prepare('SELECT * FROM audit_events ORDER BY detected_at DESC, rowid DESC')
    .all() as Array<{
    event_id: string;
    threat_type: string;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    affected_record_id: string | null;
    affected_checkpoint_id: number | null;
    monitor_result: string;
    evidence_json: string;
    is_simulation: number;
    detected_at: string;
  }>;

  const hasCritical =
    !liveConsistencyOk ||
    !zeroPiiOk ||
    !allSignaturesOk ||
    events.some((e) => e.severity === 'CRITICAL');
  const hasWarning = events.some((e) => e.severity === 'WARNING');

  const status: AuditStatusLevel = hasCritical
    ? 'CRITICAL'
    : hasWarning
      ? 'WARNING'
      : 'HEALTHY';

  const parsedEvents = events.map((e) => ({
    ...e,
    is_simulation: Boolean(e.is_simulation),
    evidence: JSON.parse(e.evidence_json),
  }));

  return {
    status,
    live_log_verified: liveConsistencyOk && zeroPiiOk && allSignaturesOk,
    checks: {
      merkle_root_and_consistency: liveConsistencyOk,
      checkpoint_signatures: allSignaturesOk,
      zero_pii_leaves: zeroPiiOk,
      tree_size: leaves.length,
      checkpoint_count: checkpoints.length,
    },
    last_audit_at: events[0]?.detected_at || new Date().toISOString(),
    split_view_alerts: parsedEvents.filter((e) => e.threat_type === 'SPLIT_VIEW_EQUIVOCATION'),
    tamper_alerts: parsedEvents.filter((e) => e.threat_type === 'RECORD_TAMPERING'),
    reorder_alerts: parsedEvents.filter((e) => e.threat_type === 'RECORD_REORDERING'),
    deletion_alerts: parsedEvents.filter((e) => e.threat_type === 'RECORD_DELETION'),
    events: parsedEvents,
  };
}

export function runLiveAuditCheck(db: DatabaseSync) {
  const status = getAuditStatus(db);
  const now = new Date().toISOString();
  const eventId = `AUD-${Date.now()}`;
  const severity = status.live_log_verified ? 'INFO' : 'CRITICAL';
  const resultMsg = status.live_log_verified
    ? `PASS — Verified ${status.checks.checkpoint_count} checkpoints, ${status.checks.tree_size} leaves, RFC 6962 consistency proofs, and zero-PII boundary.`
    : 'FAIL — Inconsistency detected in live transparency log.';

  db.prepare(
    `INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
     VALUES (?, 'ON_DEMAND_MONITOR_AUDIT', ?, NULL, ?, ?, ?, 0, ?)`,
  ).run(
    eventId,
    severity,
    status.checks.checkpoint_count,
    resultMsg,
    JSON.stringify(status.checks),
    now,
  );

  db.prepare(
    `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
     VALUES ('AUDIT_COMPLETED', 'On-Demand Audit Check Completed', ?, 'AUDITOR', NULL, ?, ?)`,
  ).run(resultMsg, status.checks.checkpoint_count, now);

  return getAuditStatus(db);
}

export function runAuditSimulation(
  db: DatabaseSync,
  scenario: 'TAMPER' | 'DELETION' | 'REORDER' | 'SPLIT_VIEW',
  targetRecordId?: string,
) {
  const leaves = getPublicLeafRows(db);
  const latestCp = getLatestCheckpoint(db)!;
  const leafHashes = leaves.map((l) => l.leaf_hash);
  const now = new Date().toISOString();
  const targetLeaf =
    (targetRecordId ? leaves.find((l) => l.record_id === targetRecordId) : leaves[0]) || leaves[0];

  if (scenario === 'TAMPER') {
    const payloadRow = db
      .prepare(
        'SELECT canonical_payload_json, salt_hex FROM record_payloads WHERE record_id = ? AND version_label = ?',
      )
      .get(targetLeaf.record_id, targetLeaf.version_label) as {
      canonical_payload_json: string;
      salt_hex: string;
    };
    const originalPayload = JSON.parse(payloadRow.canonical_payload_json);
    const tamperedPayload = { ...originalPayload, tampered_field: 'UNAUTHORIZED_BACKDATED_EDIT' };
    const tamperedCommitment = computeSaltedCommitment(payloadRow.salt_hex, tamperedPayload);
    const tamperedLeaf: PublicLeaf = {
      ...toPublicLeafObject(targetLeaf),
      commitment_hash: tamperedCommitment,
    };
    const tamperedLeafHash = computeLeafHash(tamperedLeaf);
    const tamperedTreeHashes = [...leafHashes];
    tamperedTreeHashes[targetLeaf.leaf_index] = tamperedLeafHash;
    const tamperedRoot = computeMerkleRoot(tamperedTreeHashes);
    const inclusionAgainstTrusted = verifyInclusionProof({
      ...generateInclusionProof(leafHashes, targetLeaf.leaf_index),
      leaf_hash: tamperedLeafHash,
    });

    const evidence = {
      sandbox_isolated: true,
      target_record_id: targetLeaf.record_id,
      target_leaf_index: targetLeaf.leaf_index,
      original_commitment: targetLeaf.commitment_hash,
      tampered_commitment: tamperedCommitment,
      commitment_match: false,
      inclusion_proof_against_trusted_root: inclusionAgainstTrusted,
      trusted_root: latestCp.root_hash,
      tampered_root: tamperedRoot,
      root_match: latestCp.root_hash === tamperedRoot,
    };

    const eventId = `SIM-TAMPER-${Date.now()}`;
    db.prepare(
      `INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
       VALUES (?, 'RECORD_TAMPERING', 'CRITICAL', ?, ?, ?, ?, 1, ?)`,
    ).run(
      eventId,
      targetLeaf.record_id,
      latestCp.checkpoint_id,
      'DETECTED — Commitment mismatch & Merkle inclusion failure against trusted checkpoint root.',
      JSON.stringify(evidence),
      now,
    );

    db.prepare(
      `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
       VALUES ('TAMPER_SIMULATION', ?, ?, 'AUDITOR', ?, ?, ?)`,
    ).run(
      `Tamper Simulation Detected on ${targetLeaf.record_id}`,
      'Isolated sandbox modification caused commitment mismatch and Merkle proof failure.',
      targetLeaf.record_id,
      latestCp.checkpoint_id,
      now,
    );

    return { scenario, event_id: eventId, detected: true, evidence };
  }

  if (scenario === 'DELETION') {
    // Remove targetLeaf from isolated sandbox copy
    const truncatedHashes = leafHashes.filter((_, idx) => idx !== targetLeaf.leaf_index);
    const newRoot = computeMerkleRoot(truncatedHashes);
    const oldProof = generateInclusionProof(leafHashes, targetLeaf.leaf_index);
    const proofAgainstTruncated = verifyInclusionProof({
      ...oldProof,
      tree_size: truncatedHashes.length,
      root_hash: newRoot,
    });

    const evidence = {
      sandbox_isolated: true,
      deleted_record_id: targetLeaf.record_id,
      missing_leaf_index: targetLeaf.leaf_index,
      expected_tree_size: latestCp.tree_size,
      observed_sandbox_size: truncatedHashes.length,
      expected_root: latestCp.root_hash,
      observed_sandbox_root: newRoot,
      monotonic_check_passed: truncatedHashes.length >= latestCp.tree_size,
      inclusion_proof_passed: proofAgainstTruncated,
    };

    const eventId = `SIM-DELETE-${Date.now()}`;
    db.prepare(
      `INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
       VALUES (?, 'RECORD_DELETION', 'CRITICAL', ?, ?, ?, ?, 1, ?)`,
    ).run(
      eventId,
      targetLeaf.record_id,
      latestCp.checkpoint_id,
      `DETECTED — Missing Leaf #${targetLeaf.leaf_index}; non-monotonic tree shrinkage (${latestCp.tree_size} → ${truncatedHashes.length}) & root mismatch.`,
      JSON.stringify(evidence),
      now,
    );

    db.prepare(
      `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
       VALUES ('TAMPER_SIMULATION', ?, ?, 'AUDITOR', ?, ?, ?)`,
    ).run(
      `Deletion Simulation Detected (${targetLeaf.record_id})`,
      `Monitor flagged missing Leaf #${targetLeaf.leaf_index} and tree shrinkage in sandbox.`,
      targetLeaf.record_id,
      latestCp.checkpoint_id,
      now,
    );

    return { scenario, event_id: eventId, detected: true, evidence };
  }

  if (scenario === 'REORDER') {
    const reordered = [...leafHashes];
    const swapIdx = reordered.length > 1 ? 1 : 0;
    const tmp = reordered[0];
    reordered[0] = reordered[swapIdx];
    reordered[swapIdx] = tmp;
    const reorderedRoot = computeMerkleRoot(reordered);

    // Check consistency against Checkpoint #1 (size 5)
    const cp1 = getCheckpointById(db, 1)!;
    const cProofReordered = generateConsistencyProof(reordered, cp1.tree_size, reordered.length);
    const matchesAcceptedCp1 = cProofReordered.from_root === cp1.root_hash;

    const evidence = {
      sandbox_isolated: true,
      swapped_leaf_indices: [0, swapIdx],
      trusted_root: latestCp.root_hash,
      reordered_root: reorderedRoot,
      root_match: latestCp.root_hash === reorderedRoot,
      checkpoint_1_root: cp1.root_hash,
      reordered_prefix_root_at_size_5: cProofReordered.from_root,
      consistency_with_prior_checkpoint: matchesAcceptedCp1,
    };

    const eventId = `SIM-REORDER-${Date.now()}`;
    db.prepare(
      `INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
       VALUES (?, 'RECORD_REORDERING', 'CRITICAL', ?, ?, ?, ?, 1, ?)`,
    ).run(
      eventId,
      leaves[0].record_id,
      latestCp.checkpoint_id,
      'DETECTED — Leaf swap altered Merkle root and broke consistency against Checkpoint #1.',
      JSON.stringify(evidence),
      now,
    );

    db.prepare(
      `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
       VALUES ('TAMPER_SIMULATION', 'Reorder Simulation Detected', 'Swapping leaves 0 and 1 broke Merkle root and prior checkpoint consistency.', 'AUDITOR', NULL, ?, ?)`,
    ).run(latestCp.checkpoint_id, now);

    return { scenario, event_id: eventId, detected: true, evidence };
  }

  // SPLIT_VIEW
  const altHashes = [...leafHashes];
  const forkLeaf: PublicLeaf = {
    ...toPublicLeafObject(leaves[leaves.length - 1]),
    commitment_hash: computeSaltedCommitment(generateSaltHex(16), {
      forged_split_view: true,
      record_id: 'FORK-HIDDEN-ENTRY',
    }),
  };
  altHashes[altHashes.length - 1] = computeLeafHash(forkLeaf);
  const equivocatedRoot = computeMerkleRoot(altHashes);

  const witnessRejections = ['WITNESS-NIC-IN', 'WITNESS-CAG-OBS'].map((wid) =>
    witnessVerifyAndCosign(db, wid, latestCp.checkpoint_id, {
      simulateCorruptedRoot: equivocatedRoot,
    }),
  );

  const evidence = {
    sandbox_isolated: true,
    tree_size: latestCp.tree_size,
    honest_root_hash: latestCp.root_hash,
    equivocated_root_hash: equivocatedRoot,
    roots_equal: latestCp.root_hash === equivocatedRoot,
    witness_rejections: witnessRejections,
  };

  const eventId = `SIM-SPLIT-${Date.now()}`;
  db.prepare(
    `INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
     VALUES (?, 'SPLIT_VIEW_EQUIVOCATION', 'CRITICAL', NULL, ?, ?, ?, 1, ?)`,
  ).run(
    eventId,
    latestCp.checkpoint_id,
    `CRITICAL — Split-view equivocation at tree_size=${latestCp.tree_size}: conflicting roots detected & rejected by ${witnessRejections.length} witnesses.`,
    JSON.stringify(evidence),
    now,
  );

  db.prepare(
    `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
     VALUES ('SPLIT_VIEW_DETECTED', 'Split-View Equivocation Detected', ?, 'AUDITOR', NULL, ?, ?)`,
  ).run(
    `Two conflicting Merkle roots observed at tree_size=${latestCp.tree_size}. Witnesses rejected equivocated checkpoint.`,
    latestCp.checkpoint_id,
    now,
  );

  return { scenario, event_id: eventId, detected: true, evidence };
}

export function clearAuditSimulations(db: DatabaseSync) {
  db.prepare('DELETE FROM audit_events WHERE is_simulation = 1').run();
  db.prepare("DELETE FROM activity_logs WHERE event_type IN ('TAMPER_SIMULATION', 'SPLIT_VIEW_DETECTED')").run();
  return getAuditStatus(db);
}

export function rotateDepartmentKey(db: DatabaseSync, actor: AuthActor, kid: string) {
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'DEPARTMENT_OFFICIAL') {
    throw new Error('Unauthorized to rotate signing keys.');
  }
  const existing = db.prepare('SELECT * FROM issuer_keys WHERE kid = ?').get(kid) as
    | { kid: string; dept_id: string; status: KeyStatus }
    | undefined;
  if (!existing) throw new Error(`Key ${kid} not found.`);
  if (actor.role === 'DEPARTMENT_OFFICIAL' && actor.dept_id !== existing.dept_id) {
    throw new Error('Cannot rotate keys belonging to another department.');
  }

  const now = new Date().toISOString();
  const newKp = generateEd25519Keypair();
  const newKid = `${existing.dept_id}-K2026-${String(Math.floor(10 + Math.random() * 89))}`;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("UPDATE issuer_keys SET status = 'RETIRED' WHERE kid = ? AND status = 'ACTIVE'").run(kid);
    db.prepare(
      `INSERT INTO issuer_keys (kid, dept_id, public_key_hex, private_key_hex_demo, status, created_at, signed_count)
       VALUES (?, ?, ?, ?, 'ACTIVE', ?, 0)`,
    ).run(newKid, existing.dept_id, newKp.publicKeyHex, newKp.privateKeyHex, now);
    db.prepare(
      `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
       VALUES ('KEY_ROTATED', ?, ?, ?, NULL, NULL, ?)`,
    ).run(
      `Rotated ${existing.dept_id} key ${kid} → ${newKid}`,
      `Previous key ${kid} marked RETIRED (historical verification preserved); ${newKid} is now ACTIVE.`,
      actor.role,
      now,
    );
    db.exec('COMMIT;');
    return { retired_kid: kid, new_kid: newKid, public_key_hex: newKp.publicKeyHex };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function revokeSigningKey(db: DatabaseSync, actor: AuthActor, kid: string, reason: string) {
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'DEPARTMENT_OFFICIAL') {
    throw new Error('Unauthorized to revoke signing keys.');
  }
  const existing = db.prepare('SELECT * FROM issuer_keys WHERE kid = ?').get(kid) as
    | { kid: string; dept_id: string; status: KeyStatus }
    | undefined;
  if (!existing) throw new Error(`Key ${kid} not found.`);
  if (actor.role === 'DEPARTMENT_OFFICIAL' && actor.dept_id !== existing.dept_id) {
    throw new Error('Cannot revoke keys belonging to another department.');
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE issuer_keys SET status = 'REVOKED', revoked_reason = ? WHERE kid = ?").run(
    reason || 'Administrative key revocation due to suspected compromise.',
    kid,
  );
  db.prepare(
    `INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
     VALUES ('KEY_REVOKED', ?, ?, ?, NULL, NULL, ?)`,
  ).run(
    `Revoked signing key ${kid}`,
    reason || 'Key marked REVOKED; all future commitments under this key are blocked.',
    actor.role,
    now,
  );
  return { kid, status: 'REVOKED' };
}
