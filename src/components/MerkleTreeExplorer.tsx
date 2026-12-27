import { useMemo, useState } from 'react';
import { GitFork, Info } from 'lucide-react';
import { HashDisplay } from './HashDisplay';
import type { MerkleTreeVisualModel, MerkleVisualNode } from '../crypto/merkle';

interface MerkleLeafMeta {
  leaf_index: number;
  record_id: string;
  dept_id: string;
  version_label: string;
  entry_kind: string;
  commitment_hash: string;
  leaf_hash: string;
}

interface MerkleTreeExplorerProps {
  tree: MerkleTreeVisualModel;
  leaves: MerkleLeafMeta[];
  initialSelectedLeaf?: number;
}

export function MerkleTreeExplorer({
  tree,
  leaves,
  initialSelectedLeaf = 0,
}: MerkleTreeExplorerProps) {
  const [selectedLeaf, setSelectedLeaf] = useState<number>(initialSelectedLeaf);
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);

  const nodeMap = useMemo(() => {
    const map = new Map<string, MerkleVisualNode>();
    for (const n of tree.nodes) {
      map.set(n.id, n);
    }
    return map;
  }, [tree.nodes]);

  const { pathNodeIds, siblingNodeIds } = useMemo(() => {
    const path = new Set<string>();
    const siblings = new Set<string>();
    const leafNode = tree.nodes.find(
      (n) => n.startLeaf === selectedLeaf && n.endLeaf === selectedLeaf + 1,
    );
    let curr: MerkleVisualNode | undefined = leafNode;
    while (curr) {
      path.add(curr.id);
      if (curr.parentId) {
        const parent = nodeMap.get(curr.parentId);
        if (parent) {
          if (parent.leftChildId && parent.leftChildId !== curr.id) {
            siblings.add(parent.leftChildId);
          }
          if (parent.rightChildId && parent.rightChildId !== curr.id) {
            siblings.add(parent.rightChildId);
          }
        }
        curr = parent;
      } else {
        curr = undefined;
      }
    }
    return { pathNodeIds: path, siblingNodeIds: siblings };
  }, [tree.nodes, nodeMap, selectedLeaf]);

  const layers = useMemo(() => {
    const byDepth = new Map<number, MerkleVisualNode[]>();
    for (const n of tree.nodes) {
      const arr = byDepth.get(n.depth) || [];
      arr.push(n);
      byDepth.set(n.depth, arr);
    }
    return Array.from(byDepth.entries())
      .sort(([a], [b]) => a - b)
      .map(([depth, nodes]) => ({
        depth,
        nodes: [...nodes].sort((x, y) => x.startLeaf - y.startLeaf),
      }));
  }, [tree.nodes]);

  const inspectedNode =
    (inspectedNodeId ? nodeMap.get(inspectedNodeId) : undefined) ||
    tree.nodes.find((n) => n.startLeaf === selectedLeaf && n.endLeaf === selectedLeaf + 1) ||
    tree.nodes.find((n) => n.kind === 'ROOT');

  const selectedLeafMeta = leaves.find((l) => l.leaf_index === selectedLeaf);

  if (tree.treeSize === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
        No leaves committed to the Merkle tree yet.
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GitFork className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Interactive Domain-Separated Merkle Tree
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Select any leaf below to trace its O(log N) inclusion path to the signed Merkle root. Leaves hash with <code className="font-mono bg-slate-100 px-1 rounded">0x00 || leaf_bytes</code> and internal parents hash with <code className="font-mono bg-slate-100 px-1 rounded">0x01 || left || right</code>.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums shrink-0">
          <span>
            Tree Size: <strong className="text-[#0B1F33]">{tree.treeSize}</strong>
          </span>
          <span>
            Max Depth: <strong className="text-[#0B1F33]">{tree.maxDepth}</strong>
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 border-y border-slate-100 py-2.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#0F766E] inline-block" />
          Selected Leaf &amp; Inclusion Path to Root
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#D97706] inline-block" />
          Sibling Audit Proof Hashes (Required for Verification)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-slate-200 inline-block" />
          Unrelated Subtree Nodes
        </span>
      </div>

      {/* Layered Tree Grid */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[680px] space-y-3">
          {layers.map((layer) => (
            <div key={layer.depth} className="space-y-1">
              <div className="text-[11px] font-medium text-slate-400">
                {layer.depth === 0
                  ? 'Level 0 · Signed Merkle Root'
                  : `Level ${layer.depth}`}
              </div>
              <div className="flex flex-wrap gap-2">
                {layer.nodes.map((node) => {
                  const isPath = pathNodeIds.has(node.id);
                  const isSibling = siblingNodeIds.has(node.id);
                  const isLeaf = node.endLeaf - node.startLeaf === 1;
                  const leafInfo = isLeaf ? leaves[node.startLeaf] : null;
                  const isInspected = inspectedNode?.id === node.id;

                  let style = 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400';
                  if (isPath) {
                    style = 'bg-[#0F766E]/10 border-[#0F766E] text-[#0B1F33] font-semibold';
                  } else if (isSibling) {
                    style = 'bg-amber-50 border-[#D97706] text-amber-950 font-medium';
                  }

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        setInspectedNodeId(node.id);
                        if (isLeaf) setSelectedLeaf(node.startLeaf);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${style} ${
                        isInspected ? 'ring-2 ring-[#12304A]/30' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-mono">
                          {isLeaf
                            ? `Leaf #${node.startLeaf}`
                            : node.depth === 0
                              ? `Root [0..${node.endLeaf - 1}]`
                              : `H[${node.startLeaf}..${node.endLeaf - 1}]`}
                        </span>
                        {leafInfo && (
                          <span className="text-[10px] text-slate-500 truncate max-w-[115px]">
                            · {leafInfo.record_id}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                        {node.hash.slice(0, 10)}…
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Node Inspector & Educational Explanation */}
      {inspectedNode && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F33]">
              <Info className="w-4 h-4 text-[#0F766E]" />
              <span>
                Inspected Node: {inspectedNode.kind} (Leaves {inspectedNode.startLeaf}–{inspectedNode.endLeaf - 1})
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Cryptographic Node Hash (SHA-256)</span>
              <HashDisplay value={inspectedNode.hash} full />
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap gap-4 pt-1">
              <span>
                Left Child:{' '}
                <code className="font-mono text-[11px] text-slate-800">
                  {inspectedNode.leftChildId || 'None (Leaf)'}
                </code>
              </span>
              <span>
                Right Child:{' '}
                <code className="font-mono text-[11px] text-slate-800">
                  {inspectedNode.rightChildId || 'None (Leaf)'}
                </code>
              </span>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1.5 border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-4">
            <p className="font-semibold text-[#0B1F33]">
              Why Tampering Is Cryptographically Visible
            </p>
            <p className="leading-relaxed">
              Modifying even one character in{' '}
              <strong className="text-slate-900">
                {selectedLeafMeta?.record_id || `Leaf #${selectedLeaf}`}
              </strong>{' '}
              changes its leaf hash, which cascades upward through all{' '}
              <strong className="text-slate-900">{pathNodeIds.size - 1}</strong> highlighted parent nodes and invalidates the signed Merkle root held by independent witnesses.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
