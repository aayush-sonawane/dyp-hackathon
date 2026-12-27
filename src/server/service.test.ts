import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from './db.ts';
import { seedDemoDatabase } from './seed.ts';
import {
  buildOfflineBundleForRecord,
  commitRecord,
  getAuditStatus,
  getConsistencyBetweenCheckpoints,
  getLatestCheckpoint,
  getLineage,
  getPublicLeafRows,
  revokeSigningKey,
  runAuditSimulation,
  verifyRecordOnline,
  witnessVerifyAndCosign,
} from './service.ts';
import { verifyOfflineBundle } from '../crypto/verifyBundle.ts';
import type { AuthActor } from './service.ts';

const eduActor: AuthActor = {
  user_id: 'usr-edu',
  username: 'official.education',
  display_name: 'Prof. Meera Joshi',
  role: 'DEPARTMENT_OFFICIAL',
  dept_id: 'EDU-MH',
  witness_id: null,
};

const adminActor: AuthActor = {
  user_id: 'usr-admin',
  username: 'admin.govct',
  display_name: 'Dr. Vikram Kulkarni',
  role: 'SUPER_ADMIN',
  dept_id: null,
  witness_id: null,
};

test('Seeded demo database has 15 leaves, 3 checkpoints, HEALTHY audit status, and valid online/offline verification', () => {
  const db = openDatabase(':memory:');
  seedDemoDatabase(db, true);

  const leaves = getPublicLeafRows(db);
  assert.equal(leaves.length, 15);

  const cp = getLatestCheckpoint(db);
  assert.ok(cp);
  assert.equal(cp.tree_size, 15);

  const audit = getAuditStatus(db);
  assert.equal(audit.status, 'HEALTHY');
  assert.equal(audit.live_log_verified, true);

  // Verify active record
  const eduVerify = verifyRecordOnline(db, 'EDU-CERT-2026-001');
  assert.equal(eduVerify.outcome, 'VERIFIED');
  assert.equal(eduVerify.valid, true);

  // Verify v1 vs v2 of corrected record
  const landV1 = verifyRecordOnline(db, 'LAND-MH-2026-001', 0);
  assert.equal(landV1.outcome, 'SUPERSEDED');
  const landV2 = verifyRecordOnline(db, 'LAND-MH-2026-001');
  assert.equal(landV2.outcome, 'VERIFIED');

  // Verify revoked record
  const revokedRes = verifyRecordOnline(db, 'MUNI-CERT-2026-003');
  assert.equal(revokedRes.outcome, 'REVOKED');

  // Offline bundle export & zero-network verification
  const bundle = buildOfflineBundleForRecord(db, 'EDU-CERT-2026-001');
  assert.ok(bundle);
  const offlineRes = verifyOfflineBundle(bundle);
  assert.equal(offlineRes.outcome, 'VERIFIED');
  assert.equal(offlineRes.valid, true);

  db.close();
});

test('Issuing, correcting, and revoking preserves append-only lineage and blocks PII & revoked keys', () => {
  const db = openDatabase(':memory:');
  seedDemoDatabase(db, true);

  // Issue new record
  const issued = commitRecord(db, eduActor, {
    record_id: 'EDU-BON-2026-099',
    dept_id: 'EDU-MH',
    record_category: 'CERTIFICATE',
    entry_kind: 'ISSUED',
    payload: {
      certificate_type: 'Bonafide Certificate',
      student_name: 'Kiran Deshmukh',
      institution: 'VJTI Mumbai',
      academic_year: '2026-27',
      issue_date: '2026-12-06',
      issuing_authority: 'Registrar, VJTI Mumbai',
    },
    metadata: {
      board: 'VJTI Autonomous',
      division: 'Mumbai',
      academic_year: '2026-27',
    },
  });
  assert.equal(issued.leaf_index, 15);
  assert.equal(issued.version_label, 'v1');

  // Correction creates v2 linked to leaf 15
  const corrected = commitRecord(db, eduActor, {
    record_id: 'EDU-BON-2026-099',
    dept_id: 'EDU-MH',
    record_category: 'CERTIFICATE',
    entry_kind: 'CORRECTED',
    reason: 'Corrected academic year typo',
    payload: {
      certificate_type: 'Bonafide Certificate',
      student_name: 'Kiran Deshmukh',
      institution: 'VJTI Mumbai',
      academic_year: '2025-26',
      issue_date: '2026-12-06',
      issuing_authority: 'Registrar, VJTI Mumbai',
    },
    metadata: {
      board: 'VJTI Autonomous',
      division: 'Mumbai',
      academic_year: '2025-26',
    },
  });
  assert.equal(corrected.leaf_index, 16);
  assert.equal(corrected.version_label, 'v2');

  const lineage = getLineage(db, 'EDU-BON-2026-099');
  assert.ok(lineage);
  assert.equal(lineage.lineage.length, 2);
  assert.equal(lineage.lineage[1].supersedes_leaf_index, 15);

  // Reject PII in public metadata
  assert.throws(
    () =>
      commitRecord(db, eduActor, {
        record_id: 'EDU-BON-2026-100',
        dept_id: 'EDU-MH',
        record_category: 'CERTIFICATE',
        entry_kind: 'ISSUED',
        payload: { student_name: 'Private Person' },
        metadata: { student_name: 'Private Person' },
      }),
    /Zero-PII/,
  );

  // Revoke key blocks future commitments
  revokeSigningKey(db, adminActor, 'EDU-MH-K2026-01', 'Drill compromise');
  assert.throws(
    () =>
      commitRecord(db, eduActor, {
        record_id: 'EDU-BON-2026-101',
        dept_id: 'EDU-MH',
        record_category: 'CERTIFICATE',
        entry_kind: 'ISSUED',
        payload: { student_name: 'Blocked' },
        metadata: { division: 'Pune' },
        kid: 'EDU-MH-K2026-01',
      }),
    /REVOKED/,
  );

  db.close();
});

test('Consistency proofs, witness rejection, and isolated audit simulations detect tampering & split-view', () => {
  const db = openDatabase(':memory:');
  seedDemoDatabase(db, true);

  const consistency = getConsistencyBetweenCheckpoints(db, 5, 15);
  assert.equal(consistency.verified, true);

  // Witness rejects non-monotonic checkpoint
  const rejected = witnessVerifyAndCosign(db, 'WITNESS-IITB-LOG', 3, {
    simulateNonMonotonicSize: 4,
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.status, 'REJECTED');

  // Witness accepts genuine Checkpoint 3
  const accepted = witnessVerifyAndCosign(db, 'WITNESS-IITB-LOG', 3);
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.status, 'SIGNED');

  // Audit simulations detect tampering and split-view without corrupting live log
  const simTamper = runAuditSimulation(db, 'TAMPER', 'EDU-CERT-2026-001');
  assert.equal(simTamper.detected, true);
  const simSplit = runAuditSimulation(db, 'SPLIT_VIEW');
  assert.equal(simSplit.detected, true);

  const audit = getAuditStatus(db);
  assert.equal(audit.status, 'CRITICAL');
  // Live log itself remains cryptographically intact!
  assert.equal(audit.live_log_verified, true);
  assert.equal(verifyRecordOnline(db, 'EDU-CERT-2026-001').outcome, 'VERIFIED');

  db.close();
});
