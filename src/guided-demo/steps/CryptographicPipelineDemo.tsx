import { ArrowRight, ChevronDown, ChevronRight, Code2, Cpu, KeyRound, ListTree, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import type { SandboxState } from '../types';

interface CryptographicPipelineDemoProps {
  sandbox: SandboxState;
}

export function CryptographicPipelineDemo({ sandbox }: CryptographicPipelineDemoProps) {
  const entry = sandbox.v1Entry!;
  const [activeStage, setActiveStage] = useState(2);
  const [showTechDetails, setShowTechDetails] = useState(false);

  const stages = [
    {
      id: 0,
      short: 'Raw Record',
      title: '1. Raw Certificate Data',
      icon: Code2,
      formula: 'Form input object (contains private PII)',
      what: 'Structured degree record entered by the Education Department officer.',
      why: 'Captures all academic fields including student identity, CGPA, and issue date before hashing.',
      significance: 'Remains off-log in private storage / user bundle; never published verbatim to the public Merkle log.',
      output: JSON.stringify(entry.payload, null, 2),
      badge: 'PRIVATE · OFF-LOG',
    },
    {
      id: 1,
      short: 'Canonical JSON',
      title: '2. Deterministic Canonical JSON',
      icon: Cpu,
      formula: 'canonicalizeJson(payload) — RFC 8785 sorted keys',
      what: 'Normalizes whitespace and sorts object keys lexicographically so serialization never drifts.',
      why: 'If two servers serialize the same fields in different key orders, their hashes would falsely mismatch.',
      significance: 'Guarantees identical byte representation during issuance and future independent verification.',
      output: entry.canonical_json,
      badge: 'REAL OUTPUT',
    },
    {
      id: 2,
      short: 'Salted SHA-256',
      title: '3. Salted SHA-256 Commitment',
      icon: Lock,
      formula: 'SHA-256(salt || 0x00 || canonical_payload)',
      what: 'Prepends a 128-bit random salt and domain-separator byte (0x00) before hashing with SHA-256.',
      why: 'Prevents rainbow-table or guessing attacks against predictable fields like names, dates, or CGPA.',
      significance: 'A 1-character change produces a completely different 256-bit commitment digest.',
      output: `salt_hex (128-bit CSPRNG):\n${entry.salt_hex}\n\ncommitment_hash (SHA-256):\n${entry.commitment_hash}`,
      badge: 'REAL OUTPUT',
    },
    {
      id: 3,
      short: 'Ed25519 Signature',
      title: '4. Ed25519 Issuer Signature',
      icon: KeyRound,
      formula: 'Ed25519.sign("govct:commitment:" + hash, dept_priv_key)',
      what: `Department key ${entry.kid} signs the domain-prefixed commitment hash.`,
      why: 'Proves the commitment originated from the authorized Education Department key (non-repudiation).',
      significance: 'Verifiable using only the public key; private key stays isolated and is never shown or exported.',
      output: `kid: ${entry.kid}\npublic_key_hex: ${sandbox.publicKeys.issuer_public_key_hex}\n\nissuer_signature_hex (64 bytes):\n${entry.issuer_signature_hex}`,
      badge: 'REAL OUTPUT',
    },
    {
      id: 4,
      short: 'Merkle Leaf',
      title: '5. RFC 6962 Domain-Separated Leaf',
      icon: ShieldCheck,
      formula: 'SHA-256(0x00 || canonicalizeJson(public_leaf))',
      what: 'Builds a Zero-PII public leaf containing only commitment hash, key ID, version, and non-personal metadata.',
      why: 'Prefix 0x00 for leaves vs 0x01 for internal nodes prevents second-preimage attacks on the Merkle tree.',
      significance: 'Enforces DPDPA-aligned privacy: zero student name, email, or personal ID enters the public log.',
      output: `leaf_index: ${entry.leaf_index}\nleaf_hash: ${entry.leaf_hash}\n\npublic_leaf:\n${JSON.stringify(entry.public_leaf, null, 2)}`,
      badge: 'ZERO-PII PUBLIC',
    },
    {
      id: 5,
      short: 'Transparency Log',
      title: '6. Append-Only Merkle Log & Checkpoint',
      icon: ListTree,
      formula: `Tree Size = ${entry.checkpoint.tree_size} · Audit Path = ${entry.inclusion_proof.hashes.length} hash(es)`,
      what: 'Leaf is appended permanently and anchored into a signed tree head (checkpoint) with 3/3 simulated witness signatures.',
      why: 'Internal nodes bind every prior leaf into a single 32-byte Merkle root hash.',
      significance: 'Rewriting, deleting, or reordering any earlier leaf invalidates the checkpoint root immediately.',
      output: `checkpoint_id: ${entry.checkpoint.checkpoint_id}\ntree_size: ${entry.checkpoint.tree_size}\nroot_hash: ${entry.checkpoint.root_hash}\nlog_signature: ${entry.checkpoint.log_signature}\ninclusion_proof_hashes (${entry.inclusion_proof.hashes.length}):\n${entry.inclusion_proof.hashes.join('\n') || '(empty)'}`,
      badge: 'REAL OUTPUT',
    },
  ];

  const current = stages[activeStage];

  return (
    <div className="space-y-4">
      {/* Interactive Pipeline Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B1F33]">
              Cryptographic Transformation Pipeline
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select any stage to inspect real outputs computed for <code className="font-mono">{entry.public_leaf.record_id}</code>.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#15803D] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md shrink-0">
            Real @noble/ed25519 + SHA-256
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="flex items-center gap-1.5 min-w-max">
            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              const selected = activeStage === stage.id;
              return (
                <div key={stage.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveStage(stage.id)}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors min-w-[126px] ${
                      selected
                        ? 'bg-[#0B1F33] border-[#0B1F33] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F766E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className={`w-4 h-4 ${selected ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />
                      <span className="font-mono text-[10px] opacity-75">0{idx + 1}</span>
                    </div>
                    <p className="text-xs font-bold mt-1.5 whitespace-nowrap">{stage.short}</p>
                  </button>
                  {idx < stages.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Stage Deep Dive */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-[#0B1F33]">{current.title}</h3>
            <p className="font-mono text-xs text-[#0F766E] mt-0.5">{current.formula}</p>
          </div>
          <span className="text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded shrink-0">
            {current.badge}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-bold text-[#0B1F33]">What happens</p>
            <p className="text-slate-600 mt-1 leading-relaxed">{current.what}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-bold text-[#0B1F33]">Why it is necessary</p>
            <p className="text-slate-600 mt-1 leading-relaxed">{current.why}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <p className="font-bold text-[#15803D]">Integrity significance</p>
            <p className="text-slate-700 mt-1 leading-relaxed">{current.significance}</p>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-1.5">Generated Output</p>
          <pre className="bg-[#0B1F33] text-slate-100 p-3.5 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed whitespace-pre-wrap break-all">
            {current.output}
          </pre>
        </div>

        {/* Summary Quick Hash Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs">
          <HashDisplay label="Commitment" value={entry.commitment_hash} chars={12} />
          <HashDisplay label="Leaf Hash" value={entry.leaf_hash} chars={12} />
          <HashDisplay label="Merkle Root" value={entry.checkpoint.root_hash} chars={12} />
        </div>
      </div>

      {/* Expandable Technical Details for Judges */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechDetails((s) => !s)}
          aria-expanded={showTechDetails}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <span className="text-sm font-bold text-[#0B1F33]">
            Technical Details for Judges (Cryptographic Primitives &amp; Honest Simulation Scope)
          </span>
          {showTechDetails ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>
        {showTechDetails && (
          <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/60 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
            <div className="space-y-1.5">
              <p className="font-bold text-[#0B1F33]">Real Cryptographic Operations (Live in Sandbox)</p>
              <ul className="space-y-1 leading-relaxed">
                <li>• <strong>Canonicalization:</strong> RFC 8785-style deterministic key sorting</li>
                <li>• <strong>Commitment:</strong> SHA-256(128-bit CSPRNG salt || 0x00 || canonical_json)</li>
                <li>• <strong>Signatures:</strong> Ed25519 via <code className="font-mono">@noble/ed25519</code> + <code className="font-mono">@noble/hashes</code></li>
                <li>• <strong>Merkle Tree:</strong> RFC 6962 domain-separated (0x00 leaves, 0x01 parents)</li>
                <li>• <strong>Proofs:</strong> Real O(log N) inclusion and consistency proofs</li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-[#0B1F33]">Simulated Prototype Components (Clearly Labeled)</p>
              <ul className="space-y-1 leading-relaxed">
                <li>• <strong>Identity &amp; Record:</strong> Synthetic student Aarav Sharma (EDU-2026-0491)</li>
                <li>• <strong>Witness Network:</strong> 3 synthetic witness nodes executing real Ed25519 co-signatures inside an isolated browser sandbox</li>
                <li>• <strong>Key Custody:</strong> Ephemeral in-memory keys (production requires HSM / KMS)</li>
                <li>• <strong>Anomaly Monitor (Step 11):</strong> Deterministic simulated Isolation Forest-style scoring (not a live Python scikit-learn service)</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
