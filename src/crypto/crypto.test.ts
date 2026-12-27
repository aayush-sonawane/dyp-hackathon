import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertZeroPiiLeaf,
  canonicalizeJson,
  computeSaltedCommitment,
  generateEd25519Keypair,
  generateSaltHex,
  signCheckpoint,
  signCommitment,
  signWitnessCheckpoint,
  verifyCheckpointSignature,
  verifyCommitmentSignature,
  verifyWitnessCheckpointSignature,
} from './core.ts';
import {
  buildMerkleTreeVisualization,
  computeLeafHash,
  computeMerkleRoot,
  generateConsistencyProof,
  generateInclusionProof,
  verifyConsistencyProof,
  verifyInclusionProof,
} from './merkle.ts';
import { verifyOfflineBundle } from './verifyBundle.ts';
import { OFFLINE_CONSISTENCY_NOTICE } from './types.ts';
import type { OfflineBundleV1, PublicLeaf, SignedCheckpoint } from './types.ts';

function makeLeaf(idx: number, keypair: { privateKeyHex: string; publicKeyHex: string }): {
  payload: Record<string, unknown>;
  salt: string;
  sig: string;
  leaf: PublicLeaf;
  leafHash: string;
} {
  const payload = {
    record_id: `EDU-CERT-2026-00${idx}`,
    student_name: `Aarav Deshmukh ${idx}`,
    institution: 'COEP Technological University, Pune',
    academic_year: '2025-26',
    issue_date: '2026-03-10',
  };
  const salt = generateSaltHex(16);
  const commitment = computeSaltedCommitment(salt, payload);
  const sig = signCommitment(commitment, keypair.privateKeyHex);
  const leaf: PublicLeaf = {
    dept_id: 'EDU-MH',
    kid: 'EDU-MH-K2026-01',
    record_id: `EDU-CERT-2026-00${idx}`,
    record_category: 'CERTIFICATE',
    version_label: 'v1',
    entry_kind: 'ISSUED',
    supersedes_record_id: null,
    supersedes_leaf_index: null,
    commitment_hash: commitment,
    metadata: {
      certificate_type: 'Bonafide Certificate',
      district: 'Pune',
      academic_year: '2025-26',
    },
  };
  return { payload, salt, sig, leaf, leafHash: computeLeafHash(leaf) };
}

test('canonicalizeJson sorts keys deterministically regardless of insertion order', () => {
  const a = { b: 2, a: { z: 'hello', y: [3, 1, 2] }, c: null };
  const b = { c: null, a: { y: [3, 1, 2], z: 'hello' }, b: 2 };
  assert.equal(canonicalizeJson(a), canonicalizeJson(b));
});

test('salted commitment and Ed25519 signature detect tampering', () => {
  const kp = generateEd25519Keypair();
  const item = makeLeaf(1, kp);

  assert.equal(
    computeSaltedCommitment(item.salt, item.payload),
    item.leaf.commitment_hash,
  );
  assert.equal(
    verifyCommitmentSignature(item.leaf.commitment_hash, item.sig, kp.publicKeyHex),
    true,
  );

  // Tamper payload -> commitment mismatch
  const tamperedPayload = { ...item.payload, student_name: 'Tampered Name' };
  assert.notEqual(
    computeSaltedCommitment(item.salt, tamperedPayload),
    item.leaf.commitment_hash,
  );

  // Wrong public key -> invalid signature
  const otherKp = generateEd25519Keypair();
  assert.equal(
    verifyCommitmentSignature(item.leaf.commitment_hash, item.sig, otherKp.publicKeyHex),
    false,
  );
});

test('Zero-PII policy blocks personal fields in public leaves', () => {
  const kp = generateEd25519Keypair();
  const item = makeLeaf(1, kp);
  assert.doesNotThrow(() => assertZeroPiiLeaf(item.leaf));

  const leakyLeaf: PublicLeaf = {
    ...item.leaf,
    metadata: { ...item.leaf.metadata, student_name: 'Aarav Deshmukh' },
  };
  assert.throws(() => assertZeroPiiLeaf(leakyLeaf), /Zero-PII/);
});

test('Merkle tree inclusion proofs verify for all indices across odd and even tree sizes', () => {
  const kp = generateEd25519Keypair();
  for (const size of [1, 2, 3, 4, 5, 7, 15]) {
    const leaves = Array.from({ length: size }, (_, i) => makeLeaf(i + 1, kp).leafHash);
    const root = computeMerkleRoot(leaves);
    for (let idx = 0; idx < size; idx++) {
      const proof = generateInclusionProof(leaves, idx);
      assert.equal(proof.root_hash, root);
      assert.equal(verifyInclusionProof(proof), true);

      // Modify leaf hash -> proof fails
      const badProof = { ...proof, leaf_hash: '00'.repeat(32) };
      assert.equal(verifyInclusionProof(badProof), false);
    }
  }
});

test('Reordered leaves produce a different Merkle root and fail inclusion proof', () => {
  const kp = generateEd25519Keypair();
  const leaves = Array.from({ length: 5 }, (_, i) => makeLeaf(i + 1, kp).leafHash);
  const originalRoot = computeMerkleRoot(leaves);
  const reordered = [leaves[1], leaves[0], ...leaves.slice(2)];
  const reorderedRoot = computeMerkleRoot(reordered);
  assert.notEqual(originalRoot, reorderedRoot);

  const proofForOriginal = generateInclusionProof(leaves, 0);
  assert.equal(verifyInclusionProof({ ...proofForOriginal, root_hash: reorderedRoot }), false);
});

test('Merkle consistency proofs verify for all 0 < m <= n pairs up to size 15', () => {
  const kp = generateEd25519Keypair();
  const leaves = Array.from({ length: 15 }, (_, i) => makeLeaf(i + 1, kp).leafHash);

  for (let m = 1; m <= 15; m++) {
    for (let n = m; n <= 15; n++) {
      const proof = generateConsistencyProof(leaves, m, n);
      assert.equal(verifyConsistencyProof(proof), true, `Expected valid proof for m=${m}, n=${n}`);

      // Equivocation / split-view check: altered old root fails consistency
      if (m < n) {
        assert.equal(
          verifyConsistencyProof({ ...proof, from_root: 'ff'.repeat(32) }),
          false,
        );
      }
    }
  }
});

test('Offline bundle verification passes for valid bundle and catches tampering', () => {
  const issuerKp = generateEd25519Keypair();
  const logKp = generateEd25519Keypair();
  const witnessKp = generateEd25519Keypair();

  const items = Array.from({ length: 4 }, (_, i) => makeLeaf(i + 1, issuerKp));
  const leafHashes = items.map((it) => it.leafHash);
  const target = items[2];
  const inclusionProof = generateInclusionProof(leafHashes, 2);

  const cpBase = {
    log_id: 'govct-in-mh-log-2026',
    tree_size: 4,
    root_hash: inclusionProof.root_hash,
    timestamp: '2026-12-06T10:00:00.000Z',
  };
  const logSignature = signCheckpoint(cpBase, logKp.privateKeyHex);
  const witnessSig = signWitnessCheckpoint('WITNESS-NIC-IN', cpBase, witnessKp.privateKeyHex);

  assert.equal(verifyCheckpointSignature(cpBase, logSignature, logKp.publicKeyHex), true);
  assert.equal(
    verifyWitnessCheckpointSignature('WITNESS-NIC-IN', cpBase, witnessSig, witnessKp.publicKeyHex),
    true,
  );

  const checkpoint: SignedCheckpoint = {
    ...cpBase,
    checkpoint_id: 1,
    log_signature: logSignature,
    status: 'COSIGNED',
    witness_signatures: [
      {
        witness_id: 'WITNESS-NIC-IN',
        signature_hex: witnessSig,
        status: 'SIGNED',
        signed_at: '2026-12-06T10:00:01.000Z',
      },
    ],
  };

  const bundle: OfflineBundleV1 = {
    bundle_version: 'govct-offline-bundle.v1',
    exported_at: '2026-12-06T10:05:00.000Z',
    offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    record_id: target.leaf.record_id,
    version_label: target.leaf.version_label,
    canonical_payload: target.payload,
    salt_hex: target.salt,
    issuer_signature_hex: target.sig,
    public_leaf: target.leaf,
    inclusion_proof: inclusionProof,
    checkpoint,
    embedded_public_keys: {
      issuer: {
        kid: target.leaf.kid,
        dept_id: target.leaf.dept_id,
        public_key_hex: issuerKp.publicKeyHex,
        status: 'ACTIVE',
      },
      log_authority: {
        log_id: cpBase.log_id,
        public_key_hex: logKp.publicKeyHex,
      },
      witnesses: [
        {
          witness_id: 'WITNESS-NIC-IN',
          name: 'NIC Audit Witness',
          public_key_hex: witnessKp.publicKeyHex,
        },
      ],
    },
  };

  const validRes = verifyOfflineBundle(bundle);
  assert.equal(validRes.outcome, 'VERIFIED');
  assert.equal(validRes.valid, true);

  // Tamper canonical payload
  const tamperedPayloadBundle: OfflineBundleV1 = {
    ...bundle,
    canonical_payload: { ...bundle.canonical_payload, student_name: 'Altered Student' },
  };
  const tamperedRes = verifyOfflineBundle(tamperedPayloadBundle);
  assert.equal(tamperedRes.outcome, 'COMMITMENT MISMATCH');
  assert.equal(tamperedRes.valid, false);

  // Tamper signature
  const tamperedSigBundle: OfflineBundleV1 = {
    ...bundle,
    issuer_signature_hex: '00'.repeat(64),
  };
  const sigRes = verifyOfflineBundle(tamperedSigBundle);
  assert.equal(sigRes.outcome, 'INVALID SIGNATURE');

  // Tamper inclusion proof
  const tamperedProofBundle: OfflineBundleV1 = {
    ...bundle,
    inclusion_proof: {
      ...bundle.inclusion_proof,
      hashes: bundle.inclusion_proof.hashes.map(() => 'aa'.repeat(32)),
    },
  };
  const proofRes = verifyOfflineBundle(tamperedProofBundle);
  assert.equal(proofRes.outcome, 'MERKLE PROOF FAILED');

  // Verify visual tree model consistency
  const visual = buildMerkleTreeVisualization(leafHashes);
  assert.equal(visual.rootHash, inclusionProof.root_hash);
  assert.equal(visual.treeSize, 4);
});
