import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuditMonitoringPage } from './pages/AuditMonitoringPage';
import { CheckpointsPage } from './pages/CheckpointsPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { GuidedDemoPage } from './pages/GuidedDemoPage';
import { IssueRecordPage } from './pages/IssueRecordPage';
import { KeyRegistryPage } from './pages/KeyRegistryPage';
import { LineagePage } from './pages/LineagePage';
import { LoginPage } from './pages/LoginPage';
import { OfflineVerificationPage } from './pages/OfflineVerificationPage';
import { OverviewPage } from './pages/OverviewPage';
import { PublicLogPage } from './pages/PublicLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { VerifyRecordPage } from './pages/VerifyRecordPage';
import { WitnessNetworkPage } from './pages/WitnessNetworkPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/departments" element={<DepartmentsPage />} />
                <Route path="/issue" element={<IssueRecordPage />} />
                <Route path="/log" element={<PublicLogPage />} />
                <Route path="/verify" element={<VerifyRecordPage />} />
                <Route path="/lineage/:recordId" element={<LineagePage />} />
                <Route path="/checkpoints" element={<CheckpointsPage />} />
                <Route path="/witnesses" element={<WitnessNetworkPage />} />
                <Route path="/audit" element={<AuditMonitoringPage />} />
                <Route path="/keys" element={<KeyRegistryPage />} />
                <Route path="/offline" element={<OfflineVerificationPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/guided-demo" element={<GuidedDemoPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
