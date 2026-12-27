import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

interface HashDisplayProps {
  value: string;
  chars?: number;
  label?: string;
  full?: boolean;
}

export function HashDisplay({ value, chars = 14, label, full = false }: HashDisplayProps) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="font-mono text-xs text-slate-400">—</span>;

  const display = full || value.length <= chars * 2 + 3
    ? value
    : `${value.slice(0, chars)}…${value.slice(-8)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 max-w-full">
      {label && <span className="text-slate-500 font-sans">{label}:</span>}
      <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px] text-slate-800 break-all">
        {display}
      </code>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy ${label || 'hash'}`}
        title={value}
        className="text-slate-400 hover:text-[#12304A] p-1 rounded hover:bg-slate-100 shrink-0 transition-colors"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </span>
  );
}
