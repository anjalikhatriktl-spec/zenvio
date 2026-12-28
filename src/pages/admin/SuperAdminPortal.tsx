import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  LifeBuoy,
  CreditCard,
  ShieldCheck,
  BarChart3,
  Plug,
  HeartPulse,
  Flag,
  FileSearch,
  Lock,
  LogOut,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { LogoutConfirmModal } from '../../components/LogoutConfirmModal';
import { ToastContainer, type ToastItem } from '../../components/ui/ToastContainer';
import { SuperAdminAuth, type AdminProfile } from './SuperAdminAuth';
import {
  AdminOverviewView,
  AdminUsersView,
  AdminWorkspacesView,
  AdminSupportView,
} from './AdminModulesA';
import {
  AdminSubscriptionsView,
  AdminTeamView,
  AdminPlatformAnalyticsView,
  AdminIntegrationsView,
  AdminSystemHealthView,
  AdminFeaturesView,
  AdminAuditLogsView,
  AdminSecurityView,
} from './AdminModulesB';

type AdminSectionId =
  | 'overview'
  | 'users'
  | 'workspaces'
  | 'support'
  | 'subscriptions'
  | 'team'
  | 'analytics'
  | 'integrations'
  | 'system-health'
  | 'features'
  | 'audit-logs'
  | 'security';

const ADMIN_NAV: Array<{
  id: AdminSectionId;
  label: string;
  permission?: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', permission: 'viewOverview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', permission: 'manageUsers', icon: Users },
  { id: 'workspaces', label: 'Workspace Management', permission: 'manageWorkspaces', icon: Building2 },
  { id: 'support', label: 'Support Center', permission: 'manageSupport', icon: LifeBuoy },
  { id: 'subscriptions', label: 'Subscription Management', permission: 'manageSubscriptions', icon: CreditCard },
  { id: 'team', label: 'Team Management', permission: 'manageAdminTeam', icon: ShieldCheck },
  { id: 'analytics', label: 'Platform Analytics', permission: 'viewPlatformAnalytics', icon: BarChart3 },
  { id: 'integrations', label: 'API & Integrations', permission: 'viewIntegrations', icon: Plug },
  { id: 'system-health', label: 'System Health', permission: 'manageSystemHealth', icon: HeartPulse },
  { id: 'features', label: 'Feature Management', permission: 'manageFeatures', icon: Flag },
  { id: 'audit-logs', label: 'Audit Logs', permission: 'viewAuditLogs', icon: FileSearch },
  { id: 'security', label: 'Security Settings', icon: Lock },
];

export function SuperAdminPortal() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    apiRequest<{ admin: AdminProfile }>('/api/admin/auth/me')
      .then((res) => setAdmin(res.admin))
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  }, []);

  const visibleNav = useMemo(() => {
    if (!admin) return [];
    return ADMIN_NAV.filter((n) => !n.permission || Boolean(admin.permissions?.[n.permission]));
  }, [admin]);

  useEffect(() => {
    if (visibleNav.length > 0 && !visibleNav.some((v) => v.id === section)) {
      setSection(visibleNav[0].id);
    }
  }, [visibleNav, section]);

  async function confirmAdminLogout() {
    setLoggingOut(true);
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setLoggingOut(false);
      setLogoutModal(false);
      setAdmin(null);
      notify('info', 'Signed out of Super Admin Portal.');
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EF]">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#E9E3D9] border-t-[#A98555]" />
      </div>
    );
  }

  if (!admin) {
    return (
      <>
        <SuperAdminAuth
          onAuthenticated={(loggedAdmin) => {
            setAdmin(loggedAdmin);
            setSection('overview');
            notify('success', `Authenticated as ${loggedAdmin.full_name} (${loggedAdmin.role_name}).`);
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const activeNav = ADMIN_NAV.find((n) => n.id === section) || ADMIN_NAV[0];

  const Sidebar = () => (
    <div className="flex h-full flex-col border-r border-[#E9E3D9] bg-white">
      <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#E9E3D9] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[#252525] text-[#A98555]">
            <Shield className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="font-display text-[13px] font-bold tracking-[0.14em] text-[#252525]">
              ZENVIO
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A98555]">
              Super Admin Portal
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-[#77736C] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[12.5px] transition ${
                active
                  ? 'bg-[#EFECE5]/85 font-semibold text-[#252525]'
                  : 'font-medium text-[#252525]/80 hover:bg-[#F6F4EF]'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#A98555]' : 'text-[#77736C]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-[#E9E3D9] p-3">
        <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#252525]">{admin.full_name}</div>
            <div className="truncate text-[10.5px] font-medium text-[#A98555]">
              {admin.role_name}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLogoutModal(true)}
            title="Log out of Super Admin Portal"
            className="rounded p-1.5 text-[#77736C] hover:bg-[#EFECE5]/60 hover:text-[#A34B45]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F6F4EF]">
      <aside className="hidden w-64 shrink-0 lg:block">
        <Sidebar />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#252525]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">
            <Sidebar />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9E3D9] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[8px] border border-[#E9E3D9] p-1.5 text-[#77736C] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="text-[10.5px] font-medium uppercase tracking-wider text-[#77736C]">
                ZENVIO • Super Admin Portal /{' '}
                <span className="text-[#A98555]">{activeNav.label}</span>
              </div>
              <h1 className="font-display text-[15px] font-bold text-[#252525]">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-full border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-1 text-[11px] font-semibold text-[#252525] sm:inline-flex">
              {admin.role_name}
            </span>
            <button
              type="button"
              onClick={() => setLogoutModal(true)}
              className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#A34B45]"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {section === 'overview' && <AdminOverviewView notify={notify} />}
          {section === 'users' && <AdminUsersView notify={notify} />}
          {section === 'workspaces' && <AdminWorkspacesView notify={notify} />}
          {section === 'support' && <AdminSupportView notify={notify} />}
          {section === 'subscriptions' && <AdminSubscriptionsView notify={notify} />}
          {section === 'team' && <AdminTeamView notify={notify} />}
          {section === 'analytics' && <AdminPlatformAnalyticsView notify={notify} />}
          {section === 'integrations' && <AdminIntegrationsView notify={notify} />}
          {section === 'system-health' && <AdminSystemHealthView notify={notify} />}
          {section === 'features' && <AdminFeaturesView notify={notify} />}
          {section === 'audit-logs' && <AdminAuditLogsView notify={notify} />}
          {section === 'security' && <AdminSecurityView notify={notify} />}
        </main>
      </div>

      <LogoutConfirmModal
        open={logoutModal}
        loading={loggingOut}
        userEmail={admin.email}
        onCancel={() => setLogoutModal(false)}
        onConfirm={confirmAdminLogout}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />
    </div>
  );
}
