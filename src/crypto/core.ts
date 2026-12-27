import * as ed from '@noble/ed25519';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { PII_FORBIDDEN_FIELDS } from './types.ts';
import type { CheckpointPayload, PublicLeaf } from './types.ts';

// Configure synchronous SHA-512 provider for @noble/ed25519 v3
ed.hashes.sha512 = sha512;

const textEncoder = new TextEncoder();

export function utf8ToBytes(input: string): Uint8Array {
  return textEncoder.encode(input);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/.test(clean)) {
    throw new Error(`Invalid hex string: length=${clean.length}`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

/**
 * Deterministic JSON canonicalization (RFC 8785 style):
 * - Object keys sorted lexicographically by UTF-16 code unit
 * - Undefined object properties omitted
 * - Arrays preserve order
 * - Finite numbers enforced
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Non-finite numbers are not allowed in canonical JSON');
    }
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const items = value.map((item) => (item === undefined ? 'null' : canonicalizeJson(item)));
    return `[${items.join(',')}]`;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    const parts = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
    return `{${parts.join(',')}}`;
  }
  throw new Error(`Unsupported value type in canonical JSON: ${typeof value}`);
}

export function generateSaltHex(byteLength = 16): string {
  if (byteLength < 16) {
    throw new Error('Salt must be at least 128 bits (16 bytes)');
  }
  const buf = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

/**
 * FR-1: commitment_hash = SHA-256(salt || 0x00 || canonical_payload)
 */
export function computeSaltedCommitment(
  saltHex: string,
  payload: Record<string, unknown> | string,
): string {
  const saltBytes = hexToBytes(saltHex);
  if (saltBytes.length < 16) {
    throw new Error('Commitment salt must be at least 16 bytes (128-bit)');
  }
  const canonical = typeof payload === 'string' ? payload : canonicalizeJson(payload);
  const input = concatBytes(saltBytes, new Uint8Array([0x00]), utf8ToBytes(canonical));
  return bytesToHex(sha256(input));
}

export function generateEd25519Keypair(): { privateKeyHex: string; publicKeyHex: string } {
  const secretKey = ed.utils.randomSecretKey();
  const publicKey = ed.getPublicKey(secretKey);
  return {
    privateKeyHex: bytesToHex(secretKey),
    publicKeyHex: bytesToHex(publicKey),
  };
}

export function deriveEd25519PublicKeyHex(privateKeyHex: string): string {
  return bytesToHex(ed.getPublicKey(hexToBytes(privateKeyHex)));
}

export function signMessageHex(messageUtf8: string, privateKeyHex: string): string {
  const sig = ed.sign(utf8ToBytes(messageUtf8), hexToBytes(privateKeyHex));
  return bytesToHex(sig);
}

export function verifyMessageSignature(
  messageUtf8: string,
  signatureHex: string,
  publicKeyHex: string,
): boolean {
  try {
    const sig = hexToBytes(signatureHex);
    const pub = hexToBytes(publicKeyHex);
    if (sig.length !== 64 || pub.length !== 32) return false;
    return ed.verify(sig, utf8ToBytes(messageUtf8), pub);
  } catch {
    return false;
  }
}

export function signCommitment(commitmentHashHex: string, privateKeyHex: string): string {
  return signMessageHex(`govct:commitment:${commitmentHashHex.toLowerCase()}`, privateKeyHex);
}

export function verifyCommitmentSignature(
  commitmentHashHex: string,
  signatureHex: string,
  publicKeyHex: string,
): boolean {
  return verifyMessageSignature(
    `govct:commitment:${commitmentHashHex.toLowerCase()}`,
    signatureHex,
    publicKeyHex,
  );
}

export function checkpointSigningMessage(cp: CheckpointPayload): string {
  return canonicalizeJson({
    log_id: cp.log_id,
    root_hash: cp.root_hash.toLowerCase(),
    timestamp: cp.timestamp,
    tree_size: cp.tree_size,
  });
}

export function signCheckpoint(cp: CheckpointPayload, privateKeyHex: string): string {
  return signMessageHex(checkpointSigningMessage(cp), privateKeyHex);
}

export function verifyCheckpointSignature(
  cp: CheckpointPayload,
  signatureHex: string,
  publicKeyHex: string,
): boolean {
  return verifyMessageSignature(checkpointSigningMessage(cp), signatureHex, publicKeyHex);
}

export function signWitnessCheckpoint(
  witnessId: string,
  cp: CheckpointPayload,
  privateKeyHex: string,
): string {
  const payload = canonicalizeJson({
    log_id: cp.log_id,
    root_hash: cp.root_hash.toLowerCase(),
    timestamp: cp.timestamp,
    tree_size: cp.tree_size,
    witness_id: witnessId,
  });
  return signMessageHex(payload, privateKeyHex);
}

export function verifyWitnessCheckpointSignature(
  witnessId: string,
  cp: CheckpointPayload,
  signatureHex: string,
  publicKeyHex: string,
): boolean {
  const payload = canonicalizeJson({
    log_id: cp.log_id,
    root_hash: cp.root_hash.toLowerCase(),
    timestamp: cp.timestamp,
    tree_size: cp.tree_size,
    witness_id: witnessId,
  });
  return verifyMessageSignature(payload, signatureHex, publicKeyHex);
}

export function findPiiViolations(obj: unknown, path = ''): string[] {
  const violations: string[] = [];
  if (!obj || typeof obj !== 'object') return violations;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      violations.push(...findPiiViolations(item, `${path}[${idx}]`));
    });
    return violations;
  }
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const lower = key.toLowerCase();
    const fullPath = path ? `${path}.${key}` : key;
    if ((PII_FORBIDDEN_FIELDS as readonly string[]).includes(lower)) {
      violations.push(fullPath);
    }
    const val = record[key];
    if (typeof val === 'string') {
      // Detect Aadhaar 12-digit patterns or email patterns in public metadata
      if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(val) && lower !== 'commitment_hash') {
        violations.push(`${fullPath}(aadhaar-pattern)`);
      }
      if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) {
        violations.push(`${fullPath}(email-pattern)`);
      }
    } else if (val && typeof val === 'object') {
      violations.push(...findPiiViolations(val, fullPath));
    }
  }
  return violations;
}

export function assertZeroPiiLeaf(leaf: PublicLeaf): void {
  const violations = findPiiViolations(leaf);
  if (violations.length > 0) {
    throw new Error(`Zero-PII policy violation in public leaf: ${violations.join(', ')}`);
  }
}

export function sha256Hex(bytes: Uint8Array): string {
  return bytesToHex(sha256(bytes));
}
