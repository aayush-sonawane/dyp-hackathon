import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, canonicalizeJson, concatBytes, hexToBytes, utf8ToBytes } from './core.ts';
import type { ConsistencyProof, InclusionProof, PublicLeaf } from './types.ts';

/**
 * FR-2: Leaf hash = SHA-256(0x00 || leaf_bytes)
 */
export function computeLeafHash(leaf: PublicLeaf | string): string {
  const canonical = typeof leaf === 'string' ? leaf : canonicalizeJson(leaf);
  const input = concatBytes(new Uint8Array([0x00]), utf8ToBytes(canonical));
  return bytesToHex(sha256(input));
}

/**
 * FR-2: Internal parent hash = SHA-256(0x01 || left || right)
 */
export function computeParentHash(leftHex: string, rightHex: string): string {
  const left = hexToBytes(leftHex);
  const right = hexToBytes(rightHex);
  const input = concatBytes(new Uint8Array([0x01]), left, right);
  return bytesToHex(sha256(input));
}

export function largestPowerOfTwoLessThan(n: number): number {
  if (n <= 1) return 0;
  let k = 1;
  while (k * 2 < n) {
    k *= 2;
  }
  return k;
}

export function computeMerkleRoot(leafHashes: string[]): string {
  const n = leafHashes.length;
  if (n === 0) {
    return bytesToHex(sha256(new Uint8Array(0)));
  }
  if (n === 1) {
    return leafHashes[0].toLowerCase();
  }
  const k = largestPowerOfTwoLessThan(n);
  const left = computeMerkleRoot(leafHashes.slice(0, k));
  const right = computeMerkleRoot(leafHashes.slice(k));
  return computeParentHash(left, right);
}

function auditPath(index: number, leafHashes: string[]): string[] {
  const n = leafHashes.length;
  if (n <= 1) return [];
  const k = largestPowerOfTwoLessThan(n);
  if (index < k) {
    return [...auditPath(index, leafHashes.slice(0, k)), computeMerkleRoot(leafHashes.slice(k))];
  }
  return [
    ...auditPath(index - k, leafHashes.slice(k)),
    computeMerkleRoot(leafHashes.slice(0, k)),
  ];
}

export function generateInclusionProof(
  leafHashes: string[],
  leafIndex: number,
): InclusionProof {
  if (leafIndex < 0 || leafIndex >= leafHashes.length) {
    throw new Error(`Leaf index ${leafIndex} out of bounds for tree size ${leafHashes.length}`);
  }
  return {
    leaf_index: leafIndex,
    tree_size: leafHashes.length,
    leaf_hash: leafHashes[leafIndex].toLowerCase(),
    root_hash: computeMerkleRoot(leafHashes),
    hashes: auditPath(leafIndex, leafHashes),
  };
}

function reconstructRootFromInclusion(
  leafHash: string,
  index: number,
  size: number,
  hashes: string[],
  offset: number,
): { root: string; consumed: number } {
  if (size === 1) {
    return { root: leafHash.toLowerCase(), consumed: 0 };
  }
  const k = largestPowerOfTwoLessThan(size);
  if (index < k) {
    const sub = reconstructRootFromInclusion(leafHash, index, k, hashes, offset);
    if (offset + sub.consumed >= hashes.length) {
      throw new Error('Inclusion proof truncated');
    }
    const rightHash = hashes[offset + sub.consumed].toLowerCase();
    return {
      root: computeParentHash(sub.root, rightHash),
      consumed: sub.consumed + 1,
    };
  }
  const sub = reconstructRootFromInclusion(leafHash, index - k, size - k, hashes, offset);
  if (offset + sub.consumed >= hashes.length) {
    throw new Error('Inclusion proof truncated');
  }
  const leftHash = hashes[offset + sub.consumed].toLowerCase();
  return {
    root: computeParentHash(leftHash, sub.root),
    consumed: sub.consumed + 1,
  };
}

export function verifyInclusionProof(proof: InclusionProof): boolean {
  try {
    if (
      proof.tree_size <= 0 ||
      proof.leaf_index < 0 ||
      proof.leaf_index >= proof.tree_size
    ) {
      return false;
    }
    const res = reconstructRootFromInclusion(
      proof.leaf_hash,
      proof.leaf_index,
      proof.tree_size,
      proof.hashes,
      0,
    );
    if (res.consumed !== proof.hashes.length) return false;
    return res.root.toLowerCase() === proof.root_hash.toLowerCase();
  } catch {
    return false;
  }
}

function subproof(m: number, leafHashes: string[], b: boolean): string[] {
  const n = leafHashes.length;
  if (m === n) {
    return b ? [] : [computeMerkleRoot(leafHashes)];
  }
  const k = largestPowerOfTwoLessThan(n);
  if (m <= k) {
    return [...subproof(m, leafHashes.slice(0, k), b), computeMerkleRoot(leafHashes.slice(k))];
  }
  return [
    ...subproof(m - k, leafHashes.slice(k), false),
    computeMerkleRoot(leafHashes.slice(0, k)),
  ];
}

export function generateConsistencyProof(
  leafHashes: string[],
  fromSize: number,
  toSize: number,
): ConsistencyProof {
  if (fromSize <= 0 || toSize <= 0 || fromSize > toSize || toSize > leafHashes.length) {
    throw new Error(
      `Invalid consistency proof range from=${fromSize} to=${toSize} (log size=${leafHashes.length})`,
    );
  }
  const sliceTo = leafHashes.slice(0, toSize);
  const sliceFrom = leafHashes.slice(0, fromSize);
  return {
    from_size: fromSize,
    to_size: toSize,
    from_root: computeMerkleRoot(sliceFrom),
    to_root: computeMerkleRoot(sliceTo),
    hashes: fromSize === toSize ? [] : subproof(fromSize, sliceTo, true),
  };
}

function verifyConsistencyRec(
  m: number,
  n: number,
  b: boolean,
  oldRoot: string,
  hashes: string[],
  offset: number,
): { oldHash: string; newHash: string; consumed: number } {
  if (m === n) {
    if (b) {
      return { oldHash: oldRoot.toLowerCase(), newHash: oldRoot.toLowerCase(), consumed: 0 };
    }
    if (offset >= hashes.length) {
      throw new Error('Consistency proof truncated');
    }
    const h = hashes[offset].toLowerCase();
    return { oldHash: h, newHash: h, consumed: 1 };
  }
  const k = largestPowerOfTwoLessThan(n);
  if (m <= k) {
    const sub = verifyConsistencyRec(m, k, b, oldRoot, hashes, offset);
    if (offset + sub.consumed >= hashes.length) {
      throw new Error('Consistency proof truncated');
    }
    const rightHash = hashes[offset + sub.consumed].toLowerCase();
    return {
      oldHash: sub.oldHash,
      newHash: computeParentHash(sub.newHash, rightHash),
      consumed: sub.consumed + 1,
    };
  }
  const sub = verifyConsistencyRec(m - k, n - k, false, oldRoot, hashes, offset);
  if (offset + sub.consumed >= hashes.length) {
    throw new Error('Consistency proof truncated');
  }
  const leftHash = hashes[offset + sub.consumed].toLowerCase();
  return {
    oldHash: computeParentHash(leftHash, sub.oldHash),
    newHash: computeParentHash(leftHash, sub.newHash),
    consumed: sub.consumed + 1,
  };
}

export function verifyConsistencyProof(proof: ConsistencyProof): boolean {
  try {
    if (proof.from_size <= 0 || proof.to_size <= 0 || proof.from_size > proof.to_size) {
      return false;
    }
    if (proof.from_size === proof.to_size) {
      return (
        proof.hashes.length === 0 &&
        proof.from_root.toLowerCase() === proof.to_root.toLowerCase()
      );
    }
    const res = verifyConsistencyRec(
      proof.from_size,
      proof.to_size,
      true,
      proof.from_root,
      proof.hashes,
      0,
    );
    if (res.consumed !== proof.hashes.length) return false;
    return (
      res.oldHash === proof.from_root.toLowerCase() &&
      res.newHash === proof.to_root.toLowerCase()
    );
  } catch {
    return false;
  }
}

export interface MerkleVisualNode {
  id: string;
  startLeaf: number;
  endLeaf: number; // exclusive
  depth: number; // 0 = root
  hash: string;
  kind: 'ROOT' | 'INTERNAL' | 'LEAF';
  leftChildId: string | null;
  rightChildId: string | null;
  parentId: string | null;
}

export interface MerkleTreeVisualModel {
  treeSize: number;
  maxDepth: number;
  rootHash: string;
  nodes: MerkleVisualNode[];
}

export function buildMerkleTreeVisualization(leafHashes: string[]): MerkleTreeVisualModel {
  const n = leafHashes.length;
  if (n === 0) {
    return {
      treeSize: 0,
      maxDepth: 0,
      rootHash: computeMerkleRoot([]),
      nodes: [],
    };
  }

  const nodes: MerkleVisualNode[] = [];
  let maxDepth = 0;

  function build(start: number, end: number, depth: number, parentId: string | null): MerkleVisualNode {
    if (depth > maxDepth) maxDepth = depth;
    const count = end - start;
    const id = `n-${start}-${end}`;
    if (count === 1) {
      const node: MerkleVisualNode = {
        id,
        startLeaf: start,
        endLeaf: end,
        depth,
        hash: leafHashes[start].toLowerCase(),
        kind: depth === 0 ? 'ROOT' : 'LEAF',
        leftChildId: null,
        rightChildId: null,
        parentId,
      };
      nodes.push(node);
      return node;
    }
    const k = largestPowerOfTwoLessThan(count);
    const leftNode = build(start, start + k, depth + 1, id);
    const rightNode = build(start + k, end, depth + 1, id);
    const hash = computeParentHash(leftNode.hash, rightNode.hash);
    const node: MerkleVisualNode = {
      id,
      startLeaf: start,
      endLeaf: end,
      depth,
      hash,
      kind: depth === 0 ? 'ROOT' : 'INTERNAL',
      leftChildId: leftNode.id,
      rightChildId: rightNode.id,
      parentId,
    };
    nodes.push(node);
    return node;
  }

  const root = build(0, n, 0, null);
  return {
    treeSize: n,
    maxDepth,
    rootHash: root.hash,
    nodes,
  };
}
