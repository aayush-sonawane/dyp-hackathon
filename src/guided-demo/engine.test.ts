import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyOfflineBundle } from '../crypto/verifyBundle.ts';
import { verifyConsistencyProof, verifyInclusionProof } from '../crypto/merkle.ts';
import {
  correctSandboxCertificate,
  createGuidedDemoSandbox,
  DEMO_RECORD_ID,
  evaluateStaleCheckpoint,
  generateSyntheticAnomalyDataset,
  issueSandboxCertificate,
  revokeSandboxCertificateIsolated,
  simulatePayloadTamper,
  simulateWitnessAndConflict,
} from './engine.ts';

test('Guided demo issues valid EDU-2026-0491 certificate with real Ed25519 + Merkle proof + offline bundle', () => {
  let sb = createGuidedDemoSandbox();
  assert.equal(sb.leafHashes.length, 3);

  sb = issueSandboxCertificate(sb);
  assert.ok(sb.v1Entry);
  assert.equal(sb.v1Entry.public_leaf.record_id, DEMO_RECORD_ID);
  assert.equal(sb.v1Entry.leaf_index, 3);
  assert.equal(sb.v1Entry.checkpoint.tree_size, 4);
  assert.equal(sb.lastIssuanceTrace.length, 7);
  assert.equal(verifyInclusionProof(sb.v1Entry.inclusion_proof), true);

  const report = verifyOfflineBundle(sb.v1Entry.offline_bundle);
  assert.equal(report.valid, true);
  assert.equal(report.outcome, 'VERIFIED');
  assert.equal(report.witness_results.filter((w) => w.verified).length, 3);
});

test('Guided demo correction appends linked v2 and proves RFC 6962 consistency without mutating v1', () => {
  let sb = createGuidedDemoSandbox();
  sb = issueSandboxCertificate(sb);
  const v1Commitment = sb.v1Entry!.commitment_hash;

  sb = correctSandboxCertificate(sb, { institution: 'Updated Institute (Demo)' }, 'Institutional suffix update');
  assert.ok(sb.v2Entry);
  assert.equal(sb.v1Entry!.commitment_hash, v1Commitment);
  assert.equal(sb.v1Entry!.superseded_by_leaf_index, sb.v2Entry.leaf_index);
  assert.equal(sb.v2Entry.public_leaf.supersedes_leaf_index, sb.v1Entry!.leaf_index);
  assert.ok(sb.consistencyV1ToV2);
  assert.equal(verifyConsistencyProof(sb.consistencyV1ToV2!), true);

  const v1Report = verifyOfflineBundle(sb.v1Entry!.offline_bundle);
  const v2Report = verifyOfflineBundle(sb.v2Entry.offline_bundle);
  assert.equal(v1Report.valid, true);
  assert.equal(v2Report.valid, true);
});

test('Tamper simulation detects commitment mismatch while keeping original record intact', () => {
  let sb = createGuidedDemoSandbox();
  sb = issueSandboxCertificate(sb);
  const res = simulatePayloadTamper(sb.v1Entry!, 'cgpa', '9.95');

  assert.notEqual(res.originalCommitment, res.tamperedCommitment);
  assert.equal(res.report.valid, false);
  assert.equal(res.report.outcome, 'COMMITMENT MISMATCH');

  // Original bundle remains valid
  const origReport = verifyOfflineBundle(sb.v1Entry!.offline_bundle);
  assert.equal(origReport.valid, true);
});

test('Isolated revocation branch appends REVOKED entry without overwriting v1/v2 valid history', () => {
  let sb = createGuidedDemoSandbox();
  sb = issueSandboxCertificate(sb);
  sb = correctSandboxCertificate(sb, {}, 'Clerical update');
  sb = revokeSandboxCertificateIsolated(sb, 'Synthetic duplicate issuance revocation');

  assert.ok(sb.revocationBranch);
  assert.equal(sb.revocationBranch.revokedEntry.entry_kind, 'REVOKED');
  assert.equal(verifyConsistencyProof(sb.revocationBranch.consistencyProof), true);

  const revokedReport = verifyOfflineBundle(sb.revocationBranch.revokedEntry.offline_bundle);
  assert.equal(revokedReport.outcome, 'REVOKED');
  assert.equal(sb.v2Entry!.entry_kind, 'CORRECTED');
});

test('Stale checkpoint detection flags outdated proof without calling it invalid', () => {
  let sb = createGuidedDemoSandbox();
  sb = issueSandboxCertificate(sb);
  sb = correctSandboxCertificate(sb, {}, 'Clerical update');

  const stale = evaluateStaleCheckpoint(sb.v1Entry!.offline_bundle, sb.v2Entry!.checkpoint);
  assert.equal(stale.isStale, true);
  assert.equal(stale.offlineReportValid, true);
  assert.equal(stale.statusLabel, 'OUTDATED PROOF');
  assert.equal(stale.missingLeavesCount, 1);
});

test('Witness simulation validates 3/3 valid signatures and rejects conflicting split-view checkpoint', () => {
  let sb = createGuidedDemoSandbox();
  sb = issueSandboxCertificate(sb);
  const result = simulateWitnessAndConflict(sb);

  assert.equal(result.validWitnessChecks.filter((w) => w.verified).length, 3);
  assert.notEqual(result.validCheckpoint.root_hash, result.conflictingCheckpoint.root_hash);
  assert.equal(result.conflictChecks.filter((w) => w.verdict === 'REJECTED').length, 3);
});

test('Synthetic anomaly dataset flags unusual issuance/revocation burst', () => {
  const dataset = generateSyntheticAnomalyDataset(1);
  const flagged = dataset.filter((d) => d.flagged);
  assert.ok(flagged.length >= 1);
  assert.equal(flagged[0].date, 'Jun 15');
});
