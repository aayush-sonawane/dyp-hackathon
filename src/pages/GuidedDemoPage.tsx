import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { DemoStepLayout } from '../guided-demo/DemoStepLayout';
import {
  correctSandboxCertificate,
  createGuidedDemoSandbox,
  issueSandboxCertificate,
  revokeSandboxCertificateIsolated,
} from '../guided-demo/engine';
import { AIAnomalyDemo } from '../guided-demo/steps/AIAnomalyDemo';
import { CertificateAndQRDemo } from '../guided-demo/steps/CertificateAndQRDemo';
import { CertificateIssuanceDemo } from '../guided-demo/steps/CertificateIssuanceDemo';
import { CryptographicPipelineDemo } from '../guided-demo/steps/CryptographicPipelineDemo';
import { DemoCompletion } from '../guided-demo/steps/DemoCompletion';
import { DemoIntroduction } from '../guided-demo/steps/DemoIntroduction';
import { IndependentVerificationDemo } from '../guided-demo/steps/IndependentVerificationDemo';
import { OfflineVerificationDemo } from '../guided-demo/steps/OfflineVerificationDemo';
import { RevocationDemo } from '../guided-demo/steps/RevocationDemo';
import { TamperingDemo } from '../guided-demo/steps/TamperingDemo';
import { VersionLineageDemo } from '../guided-demo/steps/VersionLineageDemo';
import { WitnessMonitoringDemo } from '../guided-demo/steps/WitnessMonitoringDemo';
import { DEMO_STEPS } from '../guided-demo/types';
import type { DemoCertificatePayload, SandboxState } from '../guided-demo/types';

export function GuidedDemoPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [currentStep, setCurrentStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => new Set());
  const [sandbox, setSandbox] = useState<SandboxState>(() => createGuidedDemoSandbox());

  function markCompleted(step: number) {
    setCompletedSteps((prev) => {
      if (prev.has(step)) return prev;
      const next = new Set(prev);
      next.add(step);
      return next;
    });
  }

  function ensureIssued(targetState: SandboxState): SandboxState {
    if (targetState.v1Entry) return targetState;
    return issueSandboxCertificate(targetState);
  }

  function goToStep(stepNumber: number) {
    const clamped = Math.max(1, Math.min(DEMO_STEPS.length, stepNumber));
    // Auto-issue EDU-2026-0491 inside the isolated sandbox if user jumps ahead to steps 3-11
    if (clamped >= 3 && !sandbox.v1Entry) {
      setSandbox((prev) => ensureIssued(prev));
    }
    setCurrentStep(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNext() {
    markCompleted(currentStep);
    goToStep(currentStep + 1);
  }

  function handlePrev() {
    goToStep(currentStep - 1);
  }

  function handleSkip() {
    goToStep(currentStep + 1);
  }

  function handleRestart() {
    setSandbox(createGuidedDemoSandbox());
    setCompletedSteps(new Set());
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    pushToast({
      type: 'info',
      title: 'Guided Demo Restarted',
      message: 'Fresh isolated cryptographic sandbox initialized.',
    });
  }

  function handleExit() {
    navigate('/');
  }

  function handleIssue(payload: Partial<DemoCertificatePayload>) {
    setSandbox((prev) => issueSandboxCertificate(prev, payload));
    markCompleted(2);
    pushToast({
      type: 'success',
      title: 'Issued EDU-2026-0491 (Sandbox)',
      message: 'Real SHA-256 commitment, Ed25519 signature, and RFC 6962 leaf appended.',
    });
  }

  function handleCreateCorrection(
    updates: { institution: string; program: string },
    reason: string,
  ) {
    setSandbox((prev) => correctSandboxCertificate(ensureIssued(prev), updates, reason));
    markCompleted(6);
    pushToast({
      type: 'success',
      title: 'Linked Correction Appended (v2)',
      message: 'v1 remains permanently verifiable as Superseded; consistency proof verified.',
    });
  }

  function handleRevokeIsolated(reason: string) {
    setSandbox((prev) => revokeSandboxCertificateIsolated(ensureIssued(prev), reason));
    markCompleted(8);
    pushToast({
      type: 'info',
      title: 'Isolated Revocation Recorded',
      message: 'Revocation branch created without altering the valid v1/v2 demo record.',
    });
  }

  function handleEnsureV2ForStale() {
    setSandbox((prev) => {
      const issued = ensureIssued(prev);
      if (issued.v2Entry) return issued;
      return correctSandboxCertificate(
        issued,
        {
          institution: 'Maharashtra Institute of Public Technology, Pune (Demo)',
          program: 'B.Tech — Computer Science & Engineering (Honours)',
        },
        'Clerical update logged after v1 offline bundle export',
      );
    });
    markCompleted(9);
  }

  const meta = DEMO_STEPS[currentStep - 1];

  function renderStep() {
    switch (currentStep) {
      case 1:
        return <DemoIntroduction onStart={handleNext} />;
      case 2:
        return <CertificateIssuanceDemo sandbox={sandbox} onIssue={handleIssue} />;
      case 3:
        return <CryptographicPipelineDemo sandbox={ensureIssued(sandbox)} />;
      case 4:
        return (
          <CertificateAndQRDemo
            sandbox={ensureIssued(sandbox)}
            onBundleGenerated={() => markCompleted(4)}
          />
        );
      case 5:
        return (
          <IndependentVerificationDemo
            sandbox={ensureIssued(sandbox)}
            onVerified={() => markCompleted(5)}
          />
        );
      case 6:
        return (
          <VersionLineageDemo
            sandbox={ensureIssued(sandbox)}
            onCreateCorrection={handleCreateCorrection}
          />
        );
      case 7:
        return (
          <TamperingDemo
            sandbox={ensureIssued(sandbox)}
            onTamperTested={() => markCompleted(7)}
          />
        );
      case 8:
        return (
          <RevocationDemo
            sandbox={ensureIssued(sandbox)}
            onRevokeIsolated={handleRevokeIsolated}
          />
        );
      case 9:
        return (
          <OfflineVerificationDemo
            sandbox={ensureIssued(sandbox)}
            onEnsureV2={handleEnsureV2ForStale}
          />
        );
      case 10:
        return <WitnessMonitoringDemo sandbox={ensureIssued(sandbox)} />;
      case 11:
        return <AIAnomalyDemo />;
      case 12:
        return (
          <DemoCompletion
            onRestart={handleRestart}
            onReturnDashboard={handleExit}
          />
        );
      default:
        return <DemoIntroduction onStart={handleNext} />;
    }
  }

  return (
    <DemoStepLayout
      meta={meta}
      completedSteps={completedSteps}
      onPrev={handlePrev}
      onNext={handleNext}
      onSkip={handleSkip}
      onSelectStep={goToStep}
      onRestart={handleRestart}
      onExit={handleExit}
      hideFooterNav={currentStep === 1 || currentStep === 12}
      nextLabel={currentStep === 11 ? 'Finish & View Summary' : undefined}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          {renderStep()}
        </motion.div>
      </AnimatePresence>
    </DemoStepLayout>
  );
}
