import { CheckCircle2, ChevronDown, ChevronRight, FilePlus2, Lock, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { HashDisplay } from '../../components/HashDisplay';
import { StatusChip } from '../../components/StatusChip';
import { DEFAULT_DEMO_PAYLOAD } from '../engine';
import type { DemoCertificatePayload, SandboxState } from '../types';

interface CertificateIssuanceDemoProps {
  sandbox: SandboxState;
  onIssue: (payload: Partial<DemoCertificatePayload>) => void;
}

export function CertificateIssuanceDemo({ sandbox, onIssue }: CertificateIssuanceDemoProps) {
  const [studentName, setStudentName] = useState(
    sandbox.v1Entry?.payload.student_name || DEFAULT_DEMO_PAYLOAD.student_name,
  );
  const [program, setProgram] = useState(
    sandbox.v1Entry?.payload.program || DEFAULT_DEMO_PAYLOAD.program,
  );
  const [institution, setInstitution] = useState(
    sandbox.v1Entry?.payload.institution || DEFAULT_DEMO_PAYLOAD.institution,
  );
  const [cgpa, setCgpa] = useState(sandbox.v1Entry?.payload.cgpa || DEFAULT_DEMO_PAYLOAD.cgpa);
  const [degreeClass, setDegreeClass] = useState(
    sandbox.v1Entry?.payload.degree_class || DEFAULT_DEMO_PAYLOAD.degree_class,
  );
  const [issuing, setIssuing] = useState(false);
  const [visibleSteps, setVisibleSteps] = useState(sandbox.v1Entry ? 7 : 0);
  const [expandedStep, setExpandedStep] = useState<number | null>(sandbox.v1Entry ? 4 : null);

  function handleIssueClick() {
    if (sandbox.v1Entry) return;
    setIssuing(true);
    setVisibleSteps(0);
    onIssue({
      student_name: studentName.trim() || DEFAULT_DEMO_PAYLOAD.student_name,
      program: program.trim() || DEFAULT_DEMO_PAYLOAD.program,
      institution: institution.trim() || DEFAULT_DEMO_PAYLOAD.institution,
      cgpa: cgpa.trim() || DEFAULT_DEMO_PAYLOAD.cgpa,
      degree_class: degreeClass.trim() || DEFAULT_DEMO_PAYLOAD.degree_class,
    });
    // Smoothly step through the real 7-step issuance trace
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      setVisibleSteps(step);
      if (step >= 7) {
        window.clearInterval(timer);
        setIssuing(false);
        setExpandedStep(4);
      }
    }, 180);
  }

  const issued = sandbox.v1Entry;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#0B1F33]">
              Education Department — Record Issuance Console
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Key ID: {sandbox.publicKeys.issuer_kid} · Synthetic Demo Data
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label htmlFor="gd-dept" className="block font-semibold text-slate-700 mb-1">
              Department
            </label>
            <input
              id="gd-dept"
              type="text"
              readOnly
              value="Education Department (EDU-MH)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
            />
          </div>
          <div>
            <label htmlFor="gd-record-id" className="block font-semibold text-slate-700 mb-1">
              Record ID
            </label>
            <input
              id="gd-record-id"
              type="text"
              readOnly
              value="EDU-2026-0491"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[#0B1F33] font-semibold"
            />
          </div>
          <div>
            <label htmlFor="gd-cert-type" className="block font-semibold text-slate-700 mb-1">
              Certificate Type
            </label>
            <input
              id="gd-cert-type"
              type="text"
              readOnly
              value="Degree Certificate (v1)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
            />
          </div>
          <div>
            <label htmlFor="gd-student" className="block font-semibold text-slate-700 mb-1">
              Student Name (Synthetic Demo)
            </label>
            <input
              id="gd-student"
              type="text"
              disabled={Boolean(issued)}
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50 disabled:text-slate-600"
            />
          </div>
          <div>
            <label htmlFor="gd-issue-date" className="block font-semibold text-slate-700 mb-1">
              Issue Date
            </label>
            <input
              id="gd-issue-date"
              type="text"
              readOnly
              value="2026-06-14"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-slate-700"
            />
          </div>
          <div>
            <label htmlFor="gd-cgpa" className="block font-semibold text-slate-700 mb-1">
              CGPA / Class
            </label>
            <div className="flex gap-2">
              <input
                id="gd-cgpa"
                type="text"
                disabled={Boolean(issued)}
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                aria-label="CGPA"
                className="w-16 px-2 py-2 rounded-lg border border-slate-300 font-mono bg-white disabled:bg-slate-50 shrink-0"
              />
              <input
                type="text"
                disabled={Boolean(issued)}
                value={degreeClass}
                onChange={(e) => setDegreeClass(e.target.value)}
                aria-label="Degree class"
                title={degreeClass}
                className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="gd-program" className="block font-semibold text-slate-700 mb-1">
                Program
              </label>
              <input
                id="gd-program"
                type="text"
                disabled={Boolean(issued)}
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>
            <div>
              <label htmlFor="gd-inst" className="block font-semibold text-slate-700 mb-1">
                Institution
              </label>
              <input
                id="gd-inst"
                type="text"
                disabled={Boolean(issued)}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
            <span>Private keys remain isolated server/sandbox-side and are never displayed.</span>
          </div>

          {issued ? (
            <div className="flex items-center gap-2">
              <StatusChip status="ISSUED" />
              <span className="text-xs font-mono text-[#0B1F33]">
                Leaf #{issued.leaf_index} · CP #{issued.checkpoint.checkpoint_id}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleIssueClick}
              disabled={issuing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {issuing ? 'Executing Cryptographic Pipeline…' : 'Issue Certificate'}
            </button>
          )}
        </div>
      </div>

      {/* 7-Step Real Operation Sequence */}
      {sandbox.lastIssuanceTrace.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0B1F33]">
              Cryptographic Issuance Sequence (Real Browser Crypto Outputs)
            </h3>
            <span className="text-[11px] font-mono text-[#15803D]">
              {Math.min(visibleSteps, 7)}/7 steps completed
            </span>
          </div>

          <div className="space-y-2">
            {sandbox.lastIssuanceTrace.slice(0, Math.max(visibleSteps, issued ? 7 : 0)).map((item) => {
              const isOpen = expandedStep === item.step;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2 }}
                  className="border border-slate-200 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedStep(isOpen ? null : item.step)}
                    aria-expanded={isOpen}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left bg-slate-50/70 hover:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span className="font-mono text-xs font-bold text-[#0B1F33] shrink-0">
                        {item.step}.
                      </span>
                      <span className="text-xs font-semibold text-[#0B1F33] truncate">
                        {item.label}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3.5 py-3 border-t border-slate-200 bg-white space-y-2 text-xs">
                      <p className="text-slate-600">{item.detail}</p>
                      <pre className="bg-[#0B1F33] text-slate-100 p-3 rounded-lg font-mono text-[11px] overflow-x-auto break-all whitespace-pre-wrap">
                        {item.outputPreview}
                      </pre>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>

          {issued && visibleSteps >= 7 && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-500">Salted Commitment:</span>
                <HashDisplay value={issued.commitment_hash} chars={14} />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-500">Checkpoint Root:</span>
                <HashDisplay value={issued.checkpoint.root_hash} chars={14} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
