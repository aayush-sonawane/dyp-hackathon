import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  FileCheck2,
  FilePlus2,
  GitCommitHorizontal,
  KeyRound,
  LayoutDashboard,
  ListTree,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const NAV_ITEMS = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/departments', label: 'Departments', icon: Building2 },
  { path: '/issue', label: 'Issue Record', icon: FilePlus2 },
  { path: '/log', label: 'Public Records Log', icon: ListTree },
  { path: '/verify', label: 'Verify Record', icon: FileCheck2 },
  { path: '/checkpoints', label: 'Checkpoints', icon: GitCommitHorizontal },
  { path: '/witnesses', label: 'Witness Network', icon: Users },
  { path: '/audit', label: 'Audit & Monitoring', icon: ShieldAlert },
  { path: '/keys', label: 'Key Registry', icon: KeyRound },
  { path: '/offline', label: 'Offline Verification', icon: WifiOff },
  { path: '/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/settings', label: 'Settings', icon: Settings },
] as const;

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path),
    ) ||
    (location.pathname.startsWith('/guided-demo')
      ? { path: '/guided-demo', label: 'Guided Demo', icon: Activity }
      : location.pathname.startsWith('/lineage')
        ? { path: '/lineage', label: 'Record Lineage', icon: Activity }
        : location.pathname.startsWith('/login')
          ? { path: '/login', label: 'Demo Role Sign-In', icon: UserCheck }
          : { path: '/', label: 'Overview', icon: LayoutDashboard });

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] text-[#1E293B]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Persistent Desktop & Mobile Drawer Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1F33] text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Subtle 2px institutional civic accent rule */}
        <div className="h-0.5 w-full flex shrink-0">
          <div className="w-1/3 bg-[#E07A1F]" />
          <div className="w-1/3 bg-white" />
          <div className="w-1/3 bg-[#15803D]" />
        </div>

        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="w-8 h-8 rounded-lg bg-[#0F766E] flex items-center justify-center text-white shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display font-bold text-base tracking-tight text-white block leading-none">
                GovCT
              </span>
              <span className="text-[11px] text-slate-400 block mt-1">
                Public Transparency Log
              </span>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.path === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#12304A] text-white border border-white/10'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2DD4BF]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-400">
          <p className="font-medium text-slate-200 truncate">
            {user ? user.display_name : 'Citizen (Unauthenticated)'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            {user ? `${user.role.replace('_', ' ')}${user.dept_id ? ` · ${user.dept_id}` : ''}` : 'Public Verification Access'}
          </p>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              navigate('/login');
            }}
            className="mt-2.5 w-full py-1.5 px-3 rounded-md bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors"
          >
            Switch Demo Role
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3 zones) */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          {/* Zone 1: Mobile Menu + Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden text-slate-600 hover:text-slate-900 p-1.5 rounded-md border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <Link to="/" className="text-slate-500 hover:text-[#12304A] whitespace-nowrap">
                GovCT
              </Link>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-[#0B1F33] truncate">{currentNav.label}</span>
            </nav>
          </div>

          {/* Zone 2: Active Role Indicator */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap shrink-0">
            <span>Demo Session:</span>
            <Link
              to="/login"
              className="font-medium text-[#12304A] hover:underline whitespace-nowrap"
            >
              {user ? `${user.display_name} (${user.role})` : 'Public Citizen Mode'}
            </Link>
          </div>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/verify')}
              className="px-3.5 py-1.5 rounded-lg bg-[#12304A] hover:bg-[#0B1F33] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Verify Record
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3.5 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>
            GovCT Prototype · Maharashtra Multi-Department Transparency Architecture (DPDPA 2023 / IT Act 2000 / BSA 2023 Context)
          </span>
          <div className="flex items-center gap-4">
            <Link to="/verify" className="hover:text-[#12304A]">Public Portal</Link>
            <Link to="/offline" className="hover:text-[#12304A]">Offline Verifier</Link>
            <Link to="/settings" className="hover:text-[#12304A]">Legal Guardrails</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
