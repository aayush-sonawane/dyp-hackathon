import { AlertTriangle, Scale } from 'lucide-react';
import { LEGAL_BOUNDARY_DISCLAIMER, OFFLINE_CONSISTENCY_NOTICE } from '../crypto/types';

export function LegalBoundaryNotice() {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex items-start gap-3">
      <Scale className="w-4 h-4 text-[#12304A] shrink-0 mt-0.5" />
      <div className="text-xs text-slate-600 leading-relaxed">
        <span className="font-semibold text-slate-800">Legal &amp; Integrity Boundary: </span>
        {LEGAL_BOUNDARY_DISCLAIMER}
      </div>
    </div>
  );
}

export function OfflineConsistencyNotice({ checkpointTimestamp }: { checkpointTimestamp?: string }) {
  return (
    <div
      role="alert"
      className="bg-amber-50 border border-amber-300 rounded-lg p-4 flex items-start gap-3"
    >
      <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
      <div className="text-sm text-amber-950 leading-relaxed">
        <p className="font-semibold">Mandatory Offline Consistency Notice</p>
        <p className="mt-1">{OFFLINE_CONSISTENCY_NOTICE}</p>
        {checkpointTimestamp && (
          <p className="mt-2 text-xs font-mono text-amber-900">
            Trusted Checkpoint Anchor Timestamp: {new Date(checkpointTimestamp).toLocaleString()} ({checkpointTimestamp})
          </p>
        )}
      </div>
    </div>
  );
}
