import {
  AlertOctagon,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface StatusChipProps {
  status: string;
}

export function StatusChip({ status }: StatusChipProps) {
  const norm = status.toUpperCase();

  let classes = 'bg-slate-100 text-slate-700 border-slate-200';
  let Icon = Clock;

  if (
    ['VERIFIED', 'HEALTHY', 'ACTIVE', 'COSIGNED', 'SIGNED', 'PASS', 'ISSUED'].includes(norm) ||
    /^\d+\s+SIGNED$/.test(norm)
  ) {
    classes = 'bg-emerald-50 text-[#15803D] border-emerald-200';
    Icon = norm === 'HEALTHY' || norm === 'VERIFIED' ? ShieldCheck : CheckCircle2;
  } else if (['WARNING', 'SUPERSEDED', 'CORRECTED', 'RETIRED', 'OUTDATED PROOF'].includes(norm)) {
    classes = 'bg-amber-50 text-[#B45309] border-amber-200';
    Icon = norm === 'RETIRED' ? Archive : norm === 'OUTDATED PROOF' ? Clock : AlertTriangle;
  } else if (
    [
      'CRITICAL',
      'REVOKED',
      'INVALID',
      'INVALID SIGNATURE',
      'COMMITMENT MISMATCH',
      'MERKLE PROOF FAILED',
      'REJECTED',
      'FAIL',
      'UNVERIFIABLE',
    ].includes(norm)
  ) {
    classes = 'bg-red-50 text-[#DC2626] border-red-200';
    Icon = norm === 'CRITICAL' || norm === 'REVOKED' ? AlertOctagon : norm === 'REJECTED' ? XCircle : ShieldAlert;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
