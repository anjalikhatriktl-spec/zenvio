import { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  BarChart3,
  LifeBuoy,
  ShieldCheck,
  Plug,
  HeartPulse,
  FileSearch,
  Lock,
  LogOut,
  Menu,
  X,
  Plus,
  Shield,
  UserPlus,
  KeyRound,
  Mail,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAgency } from '../../context/AgencyContext';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { PageHeader, StatusBadge } from '../../components/ui/DesignSystem';
import { resolveAccountStatus } from '../../services/authService';
import {
  AdminPasswordResetModal,
  CreateUserAccountModal,
} from '../../components/UserAccountModals';
import type {
  PlatformAgencyRecord,
  PlatformSupportTicket,
  UserAccountStatus,
} from '../../types/agency';

type PlatformNavId =
  | 'overview'
  | 'agencies'
  | 'users'
  | 'subscriptions'
  | 'analytics'
  | 'support'
  | 'platform-team'
  | 'integrations'
  | 'system-health'
  | 'audit-logs'
  | 'security';

const PLATFORM_NAV: Array<{
  id: PlatformNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'agencies', label: 'Agency Management', icon: Building2 },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'subscriptions', label: 'Subscription Management', icon: CreditCard },
  { id: 'analytics', label: 'Platform Analytics', icon: BarChart3 },
  { id: 'support', label: 'Support Center', icon: LifeBuoy },
  { id: 'platform-team', label: 'Platform Team', icon: ShieldCheck },
  { id: 'integrations', label: 'API & Integrations', icon: Plug },
  { id: 'system-health', label: 'System Health', icon: HeartPulse },
  { id: 'audit-logs', label: 'Audit Logs', icon: FileSearch },
  { id: 'security', label: 'Security Settings', icon: Lock },
];

export function SuperAdminDashboardShell({
  onLogout,
  notify,
}: {
  onLogout: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentPlatformAdmin,
    updatePlatformAgencyStatus,
    updatePlatformAgencyPlan,
    createPlatformAgency,
    replyPlatformTicket,
    invitePlatformAdmin,
    createPlatformManagedUser,
    changeAccountStatus,
    resendAccountSetup,
    issueTemporaryPassword,
    requestPasswordReset,
  } = useAgency();

  const [nav, setNav] = useState<PlatformNavId>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createDefaultRole, setCreateDefaultRole] = useState<
    'Platform Support Admin' | 'Agency Owner' | 'Agency Admin'
  >('Agency Owner');
  const [resetAccount, setResetAccount] = useState<{
    scope: 'platform' | 'agency';
    id: string;
    name: string;
    email: string;
    portalScope: 'super-admin' | 'agency' | 'employee' | 'client';
  } | null>(null);

  // New Agency modal/inline state
  const [agName, setAgName] = useState('');
  const [agOwnerName, setAgOwnerName] = useState('');
  const [agOwnerEmail, setAgOwnerEmail] = useState('');
  const [agPlan, setAgPlan] = useState<PlatformAgencyRecord['plan']>('Growth');

  // Support ticket reply state
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  // Invite platform admin
  const [paName, setPaName] = useState('');
  const [paEmail, setPaEmail] = useState('');

  if (!currentPlatformAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="lux-card max-w-md space-y-3 p-6">
          <div className="flex items-center gap-2 text-[#B91C1C]">
            <Shield className="h-5 w-5" />
            <h2 className="font-display text-base font-semibold">Super Admin Access Restricted</h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Authorized Platform Super Admin session required. Please sign in at{' '}
            <code>/super-admin/login</code>.
          </p>
          <button type="button" onClick={onLogout} className="lux-btn-primary text-xs">
            Go to Super Admin Login
          </button>
        </div>
      </div>
    );
  }

  const totalAgencies = state.platformAgencies.length;
  const activeAgencies = state.platformAgencies.filter((a) => a.status === 'Active').length;
  const totalUsers = state.team.length + state.platformAdmins.length;
  const activeSubscriptions = activeAgencies;
  const newRegistrations = state.platformAgencies.filter((a) =>
    a.registeredAt.startsWith('2026-')
  ).length;
  const monthlyRevenue = state.platformAgencies
    .filter((a) => a.status === 'Active')
    .reduce((acc, a) => acc + a.monthlyPrice, 0);
  const openTickets = state.platformTickets.filter((t) => t.status !== 'Resolved').length;

  function handleCreateAgency(e: React.FormEvent) {
    e.preventDefault();
    if (!agName.trim() || !agOwnerName.trim() || !agOwnerEmail.trim()) {
      notify('error', 'Agency name, owner name, and email are required.');
      return;
    }
    createPlatformAgency({
      name: agName,
      ownerName: agOwnerName,
      ownerEmail: agOwnerEmail,
      plan: agPlan,
    });
    notify('success', `Agency "${agName.trim()}" registered (Sample Data).`);
    setAgName('');
    setAgOwnerName('');
    setAgOwnerEmail('');
  }

  function handleInvitePlatformAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!paName.trim() || !paEmail.trim()) {
      notify('error', 'Admin full name and email are required.');
      return;
    }
    const res = invitePlatformAdmin({
      fullName: paName,
      email: paEmail,
      role: 'Platform Support Admin',
    });
    if (!res.ok) {
      notify('error', res.error || 'Could not add platform admin.');
      return;
    }
    notify('success', `Added ${paName.trim()} as Platform Support Admin.`);
    setPaName('');
    setPaEmail('');
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col border-r border-[#33322E] bg-[#1E1D1B] text-[#E2E8F0]">
      <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#33322E] px-4">
        <div className="flex items-center gap-2.5">
          <ZenvioLogo size="sm" collapsed />
          <div>
            <div className="font-display text-xs font-bold tracking-[0.16em] text-white">ZENVIO</div>
            <div className="text-[10px] font-medium text-[#6366F1]">Platform Super Admin</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-[#A3A09A] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {PLATFORM_NAV.map((item) => {
          const Icon = item.icon;
          const active = nav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setNav(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-left text-[12.5px] transition ${
                active
                  ? 'bg-[#2E2C28] font-medium text-white'
                  : 'text-[#A3A09A] hover:bg-[#282623] hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#6366F1]' : 'text-[#88857F]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-[#33322E] p-3">
        <div className="flex items-center justify-between gap-2 rounded-[6px] bg-[#282623] px-2.5 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-white">
              {currentPlatformAdmin.fullName}
            </div>
            <div className="truncate text-[10px] text-[#6366F1]">
              {currentPlatformAdmin.role}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Logout from Super Admin"
            className="rounded p-1 text-[#A3A09A] hover:bg-[#35332E] hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      <aside className="hidden w-[236px] shrink-0 lg:block">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/35"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-[236px]">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[6px] border border-[#E2E8F0] p-1.5 text-[#64748B] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs font-medium text-[#64748B]">
              ZENVIO Platform Administration /{' '}
              <span className="font-semibold text-[#0F172A]">
                {PLATFORM_NAV.find((n) => n.id === nav)?.label}
              </span>
            </div>
          </div>
          <span className="rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#3730A3]">
            Route: /super-admin/dashboard
          </span>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[1400px] space-y-5">
            {nav === 'overview' && (
              <>
                <PageHeader
                  meta={`Platform Owner: ${currentPlatformAdmin.email}`}
                  title="Platform Super Admin Overview"
                  subtitle="Internal platform governance across registered agencies, subscriptions, support, and audit telemetry."
                />

                <div className="lux-card grid grid-cols-2 divide-y divide-[#E2E8F0] sm:grid-cols-4 lg:grid-cols-8 sm:divide-x sm:divide-y-0">
                  {[
                    { label: 'Total Agencies', value: totalAgencies },
                    { label: 'Total Users', value: totalUsers },
                    { label: 'Active Agencies', value: activeAgencies },
                    { label: 'Active Subscriptions', value: activeSubscriptions },
                    { label: 'New Registrations', value: newRegistrations },
                    { label: 'Monthly Revenue (Sample)', value: `₹${monthlyRevenue.toLocaleString()}` },
                    { label: 'Open Support Tickets', value: openTickets },
                    { label: 'Platform Activity', value: state.platformAuditLogs.length },
                  ].map((m) => (
                    <div key={m.label} className="px-3.5 py-3">
                      <div className="text-[10.5px] font-medium text-[#64748B]">{m.label}</div>
                      <div className="font-display mt-1 text-lg font-semibold text-[#0F172A] tabular-nums">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="lux-table-wrap lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                      <h3 className="font-display text-sm font-semibold">Registered Agencies</h3>
                      <button
                        type="button"
                        onClick={() => setNav('agencies')}
                        className="text-xs font-medium text-[#3730A3] hover:underline"
                      >
                        Manage →
                      </button>
                    </div>
                    <table className="lux-table">
                      <thead>
                        <tr>
                          <th>Agency</th>
                          <th>Owner</th>
                          <th>Plan</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {state.platformAgencies.map((a) => (
                          <tr key={a.id}>
                            <td className="font-medium text-[#0F172A]">{a.name}</td>
                            <td className="text-xs text-[#64748B]">{a.ownerEmail}</td>
                            <td className="text-xs">{a.plan}</td>
                            <td>
                              <StatusBadge label={a.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="lux-card space-y-2.5 p-4 lg:col-span-5">
                    <h3 className="font-display text-sm font-semibold">Recent Platform Audit Logs</h3>
                    {state.platformAuditLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="border-l-2 border-[#E2E8F0] pl-2.5 text-xs">
                        <div className="font-medium text-[#0F172A]">{log.action}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {log.actorEmail} → {log.target}
                        </div>
                        <div className="text-[10px] text-[#64748B]">{log.timestamp}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {nav === 'agencies' && (
              <>
                <PageHeader
                  meta="Platform Governance"
                  title="Agency Management"
                  subtitle="Activate, suspend, or deactivate agency accounts across the ZENVIO platform."
                />

                <form onSubmit={handleCreateAgency} className="lux-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-5">
                  <input
                    value={agName}
                    onChange={(e) => setAgName(e.target.value)}
                    placeholder="Agency Name *"
                    className="lux-input text-xs"
                  />
                  <input
                    value={agOwnerName}
                    onChange={(e) => setAgOwnerName(e.target.value)}
                    placeholder="Owner Full Name *"
                    className="lux-input text-xs"
                  />
                  <input
                    type="email"
                    value={agOwnerEmail}
                    onChange={(e) => setAgOwnerEmail(e.target.value)}
                    placeholder="Owner Email *"
                    className="lux-input text-xs"
                  />
                  <select
                    value={agPlan}
                    onChange={(e) => setAgPlan(e.target.value as PlatformAgencyRecord['plan'])}
                    className="lux-input text-xs"
                  >
                    <option value="Starter">Starter</option>
                    <option value="Growth">Growth</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                  <button type="submit" className="lux-btn-primary inline-flex items-center justify-center gap-1 text-xs">
                    <Plus className="h-3.5 w-3.5" /> Add Agency
                  </button>
                </form>

                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Agency Name</th>
                        <th>Owner</th>
                        <th>Plan (Sample)</th>
                        <th>Clients / Staff</th>
                        <th>Status</th>
                        <th className="text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.platformAgencies.map((a) => (
                        <tr key={a.id}>
                          <td className="font-medium text-[#0F172A]">{a.name}</td>
                          <td className="text-xs text-[#64748B]">
                            <div>{a.ownerName}</div>
                            <div>{a.ownerEmail}</div>
                          </td>
                          <td className="text-xs">
                            {a.plan} (₹{a.monthlyPrice.toLocaleString()}/mo)
                          </td>
                          <td className="text-xs text-[#64748B] tabular-nums">
                            {a.clientsCount} clients • {a.teamCount} staff
                          </td>
                          <td>
                            <StatusBadge label={a.status} />
                          </td>
                          <td className="text-right">
                            <div className="inline-flex gap-1.5">
                              {a.status !== 'Active' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updatePlatformAgencyStatus(a.id, 'Active');
                                    notify('success', `Activated ${a.name}.`);
                                  }}
                                  className="lux-btn-secondary px-2 py-1 text-[11px] text-[#15803D]"
                                >
                                  Activate
                                </button>
                              )}
                              {a.status === 'Active' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updatePlatformAgencyStatus(a.id, 'Suspended');
                                    notify('info', `Suspended ${a.name}.`);
                                  }}
                                  className="lux-btn-secondary px-2 py-1 text-[11px] text-[#946825]"
                                >
                                  Suspend
                                </button>
                              )}
                              {a.status !== 'Deactivated' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updatePlatformAgencyStatus(a.id, 'Deactivated');
                                    notify('info', `Deactivated ${a.name}.`);
                                  }}
                                  className="lux-btn-secondary px-2 py-1 text-[11px] text-[#B91C1C]"
                                >
                                  Deactivate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {nav === 'users' && (
              <>
                <PageHeader
                  meta="Global Identity Directory"
                  title="Platform User Management"
                  subtitle="Create Agency Owners, Agency Admins, and Platform Support Admins; manage account statuses, temporary passwords, and audit history."
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setCreateDefaultRole('Agency Owner');
                        setCreateModalOpen(true);
                      }}
                      className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Create User
                    </button>
                  }
                />
                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Last Login</th>
                        <th>Clients</th>
                        <th className="text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.team.map((u) => {
                        const accStatus = resolveAccountStatus(u);
                        return (
                          <tr key={u.id}>
                            <td className="font-medium text-[#0F172A]">
                              {u.fullName}{' '}
                              {u.isPermanentOwner && (
                                <StatusBadge label="Primary Owner (Protected)" tone="bronze" />
                              )}
                            </td>
                            <td className="text-xs text-[#64748B]">{u.email}</td>
                            <td className="text-xs">
                              <div>{u.role}</div>
                              {u.mustChangePassword && (
                                <div className="text-[10px] text-[#3730A3]">
                                  Temp Pw Pending
                                </div>
                              )}
                            </td>
                            <td>
                              <StatusBadge label={accStatus} />
                            </td>
                            <td className="text-xs text-[#64748B] tabular-nums">
                              {u.lastLoginAt || 'Never'}
                            </td>
                            <td className="text-xs tabular-nums">{u.assignedClientIds.length}</td>
                            <td className="text-right">
                              {u.isPermanentOwner ? (
                                <span className="text-[11px] text-[#3730A3]">Immutable Owner</span>
                              ) : (
                                <div className="inline-flex flex-wrap justify-end gap-1">
                                  {accStatus !== 'Active' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const res = await changeAccountStatus('agency', u.id, 'Active');
                                        if (res.ok) notify('success', `Activated ${u.email}.`);
                                        else notify('error', res.error || 'Failed to activate.');
                                      }}
                                      className="lux-btn-secondary px-2 py-1 text-[10.5px] text-[#15803D]"
                                    >
                                      Activate
                                    </button>
                                  )}
                                  {accStatus === 'Active' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const res = await changeAccountStatus('agency', u.id, 'Suspended');
                                        if (res.ok) notify('info', `Suspended ${u.email}.`);
                                        else notify('error', res.error || 'Failed to suspend.');
                                      }}
                                      className="lux-btn-secondary px-2 py-1 text-[10.5px] text-[#946825]"
                                    >
                                      Suspend
                                    </button>
                                  )}
                                  {accStatus !== 'Deactivated' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const res = await changeAccountStatus('agency', u.id, 'Deactivated');
                                        if (res.ok) notify('info', `Deactivated ${u.email}.`);
                                        else notify('error', res.error || 'Failed to deactivate.');
                                      }}
                                      className="lux-btn-secondary px-2 py-1 text-[10.5px] text-[#B91C1C]"
                                    >
                                      Deactivate
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await resendAccountSetup('agency', u.id);
                                      if (res.ok) notify('info', `Resent setup instructions to ${u.email}.`);
                                      else notify('error', res.error || 'Failed to resend.');
                                    }}
                                    title="Resend Setup Instructions"
                                    className="lux-btn-secondary px-2 py-1 text-[10.5px]"
                                  >
                                    <Mail className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResetAccount({
                                        scope: 'agency',
                                        id: u.id,
                                        name: u.fullName,
                                        email: u.email,
                                        portalScope:
                                          u.role === 'Client' || u.role === 'Client Viewer'
                                            ? 'client'
                                            : u.role === 'Agency Owner' ||
                                                u.role === 'Agency Admin' ||
                                                u.role === 'Admin'
                                              ? 'agency'
                                              : 'employee',
                                      })
                                    }
                                    title="Reset Password"
                                    className="lux-btn-secondary px-2 py-1 text-[10.5px]"
                                  >
                                    <KeyRound className="h-3 w-3 text-[#3730A3]" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Account Lifecycle Audit Trail */}
                <div className="lux-table-wrap">
                  <div className="border-b border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F172A]">
                    Account Creation, Reset &amp; Status Audit History
                  </div>
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Actor</th>
                        <th>Event</th>
                        <th>Target</th>
                        <th>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.accountAuditLogs.slice(0, 15).map((log) => (
                        <tr key={log.id}>
                          <td className="text-xs text-[#64748B] tabular-nums">{log.timestamp}</td>
                          <td className="text-xs font-medium">{log.actorEmail}</td>
                          <td>
                            <StatusBadge label={log.action} tone="neutral" />
                          </td>
                          <td className="text-xs text-[#0F172A]">{log.targetEmail}</td>
                          <td className="text-xs text-[#64748B]">{log.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {nav === 'subscriptions' && (
              <>
                <PageHeader
                  meta="Billing Plans (Sample Data)"
                  title="Subscription Management"
                  subtitle="Manage agency SaaS tiers without executing real payment charges."
                />
                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Agency</th>
                        <th>Plan</th>
                        <th>Monthly Price (Sample)</th>
                        <th>Status</th>
                        <th>Switch Plan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.platformAgencies.map((a) => (
                        <tr key={a.id}>
                          <td className="font-medium">{a.name}</td>
                          <td>
                            <StatusBadge label={a.plan} tone="bronze" />
                          </td>
                          <td className="text-xs font-semibold tabular-nums">
                            ₹{a.monthlyPrice.toLocaleString()}
                          </td>
                          <td>
                            <StatusBadge label={a.status} />
                          </td>
                          <td>
                            <select
                              value={a.plan}
                              onChange={(e) => {
                                const p = e.target.value as PlatformAgencyRecord['plan'];
                                const price = p === 'Enterprise' ? 24999 : p === 'Growth' ? 9999 : 3999;
                                updatePlatformAgencyPlan(a.id, p, price);
                                notify('success', `Updated ${a.name} to ${p} plan.`);
                              }}
                              className="lux-input w-auto text-xs"
                            >
                              <option value="Starter">Starter (₹3,999)</option>
                              <option value="Growth">Growth (₹9,999)</option>
                              <option value="Enterprise">Enterprise (₹24,999)</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {nav === 'analytics' && (
              <>
                <PageHeader
                  meta="Telemetry (Sample Data)"
                  title="Platform Analytics"
                  subtitle="Monthly SaaS recurring revenue and agency workspace distribution (sample values)."
                />
                <div className="lux-card p-5">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={state.platformAgencies.map((a) => ({
                          name: a.name.split(' ')[0],
                          revenue: a.monthlyPrice,
                          clients: a.clientsCount * 1000,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="revenue" name="Monthly Plan (₹)" fill="#3730A3" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}

            {nav === 'support' && (
              <>
                <PageHeader
                  meta="Customer Helpdesk"
                  title="Platform Support Center"
                  subtitle="Review and resolve agency & client support requests."
                />
                <div className="space-y-3">
                  {state.platformTickets.map((t) => (
                    <div key={t.id} className="lux-card space-y-2.5 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#0F172A]">
                            {t.id.toUpperCase()} • {t.subject}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {t.agencyName} • {t.requesterEmail} • {t.createdAt}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge label={t.priority} />
                          <StatusBadge label={t.status} />
                        </div>
                      </div>
                      {t.lastReply && (
                        <div className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#64748B]">
                          Latest note: {t.lastReply}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={ticketReplies[t.id] || ''}
                          onChange={(e) =>
                            setTicketReplies((p) => ({ ...p, [t.id]: e.target.value }))
                          }
                          placeholder="Add support response..."
                          className="lux-input flex-1 text-xs"
                        />
                        {(['In Progress', 'Resolved'] as PlatformSupportTicket['status'][]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                replyPlatformTicket(t.id, ticketReplies[t.id] || '', st);
                                setTicketReplies((p) => ({ ...p, [t.id]: '' }));
                                notify('success', `Ticket ${t.id} marked ${st}.`);
                              }}
                              className="lux-btn-secondary text-xs"
                            >
                              Mark {st}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {nav === 'platform-team' && (
              <>
                <PageHeader
                  meta="Internal Administrators"
                  title="Platform Team"
                  subtitle="Manage internal platform administrators. The primary owner Anjali Khatri cannot be removed or demoted."
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setCreateDefaultRole('Platform Support Admin');
                        setCreateModalOpen(true);
                      }}
                      className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Create User
                    </button>
                  }
                />
                <form
                  onSubmit={handleInvitePlatformAdmin}
                  className="lux-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3"
                >
                  <input
                    value={paName}
                    onChange={(e) => setPaName(e.target.value)}
                    placeholder="Admin Full Name *"
                    className="lux-input text-xs"
                  />
                  <input
                    type="email"
                    value={paEmail}
                    onChange={(e) => setPaEmail(e.target.value)}
                    placeholder="support.staff@zenvio.internal *"
                    className="lux-input text-xs"
                  />
                  <button type="submit" className="lux-btn-primary text-xs">
                    Add Platform Support Admin
                  </button>
                </form>

                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Administrator</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Last Login</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.platformAdmins.map((a) => (
                        <tr key={a.id}>
                          <td className="font-medium text-[#0F172A]">
                            {a.fullName}{' '}
                            {a.isPermanentPlatformOwner && (
                              <StatusBadge label="Protected Primary Owner" tone="bronze" />
                            )}
                          </td>
                          <td className="text-xs text-[#64748B]">{a.email}</td>
                          <td className="text-xs">{a.role}</td>
                          <td>
                            <StatusBadge label={a.status} />
                          </td>
                          <td className="text-xs text-[#64748B]">{a.lastLoginAt}</td>
                          <td className="text-right">
                            {a.isPermanentPlatformOwner ? (
                              <span className="text-[11px] text-[#3730A3]">Immutable</span>
                            ) : (
                              <div className="inline-flex flex-wrap justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextStatus: UserAccountStatus =
                                      a.status === 'Active' ? 'Suspended' : 'Active';
                                    const res = await changeAccountStatus('platform', a.id, nextStatus);
                                    if (res.ok) notify('info', `Set ${a.email} status to ${nextStatus}.`);
                                    else notify('error', res.error || 'Failed to update status.');
                                  }}
                                  className="lux-btn-secondary px-2 py-1 text-[10.5px]"
                                >
                                  {a.status === 'Active' ? 'Suspend' : 'Activate'}
                                </button>
                                {a.status !== 'Deactivated' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await changeAccountStatus('platform', a.id, 'Deactivated');
                                      if (res.ok) notify('info', `Deactivated ${a.email}.`);
                                      else notify('error', res.error || 'Failed to deactivate.');
                                    }}
                                    className="lux-btn-secondary px-2 py-1 text-[10.5px] text-[#B91C1C]"
                                  >
                                    Deactivate
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await resendAccountSetup('platform', a.id);
                                    if (res.ok) notify('info', `Resent setup notice to ${a.email}.`);
                                    else notify('error', res.error || 'Failed to resend.');
                                  }}
                                  className="lux-btn-secondary px-2 py-1 text-[10.5px]"
                                  title="Resend Setup Instructions"
                                >
                                  <Mail className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setResetAccount({
                                      scope: 'platform',
                                      id: a.id,
                                      name: a.fullName,
                                      email: a.email,
                                      portalScope: 'super-admin',
                                    })
                                  }
                                  className="lux-btn-secondary px-2 py-1 text-[10.5px]"
                                  title="Reset Password"
                                >
                                  <KeyRound className="h-3 w-3 text-[#3730A3]" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {nav === 'integrations' && (
              <>
                <PageHeader
                  meta="Platform Connectors"
                  title="API & Integrations"
                  subtitle="Status of platform-level external providers (no secret keys or credentials are displayed)."
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    { name: 'Database Persistence Adapter', status: 'Local Browser Storage (Prototype)' },
                    { name: 'AI Creative Studio Engine', status: 'Local Demo Provider (Not Live)' },
                    { name: 'Social OAuth Connectors (Meta/LinkedIn/YouTube)', status: 'Not Configured (Mock Phase)' },
                    { name: 'Payment Gateway (Stripe / Razorpay)', status: 'Not Configured (Sample Invoices)' },
                  ].map((item) => (
                    <div key={item.name} className="lux-card flex items-center justify-between p-4 text-xs">
                      <span className="font-medium text-[#0F172A]">{item.name}</span>
                      <StatusBadge label={item.status} tone="neutral" />
                    </div>
                  ))}
                </div>
              </>
            )}

            {nav === 'system-health' && (
              <>
                <PageHeader
                  meta="Platform Telemetry"
                  title="System Health"
                  subtitle="Mock runtime health checks for frontend prototype services."
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    { title: 'Frontend Application Shell', state: 'Operational', detail: 'Vite + React 18 bundle loaded' },
                    { title: 'Role & Session Integrity Guard', state: 'Active', detail: 'Portal-role signature enforcement enabled' },
                    { title: 'Background Publishing Queue', state: 'Prototype Mode', detail: 'Simulated scheduling without external webhooks' },
                  ].map((s) => (
                    <div key={s.title} className="lux-card space-y-1.5 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <strong className="text-[#0F172A]">{s.title}</strong>
                        <StatusBadge label={s.state} tone="success" />
                      </div>
                      <p className="text-[#64748B]">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {nav === 'audit-logs' && (
              <>
                <PageHeader
                  meta="Governance & Compliance"
                  title="Platform Audit Logs"
                  subtitle="Chronological trace of platform-wide administrative and security events."
                />
                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Actor</th>
                        <th>Role</th>
                        <th>Action</th>
                        <th>Target</th>
                        <th>Severity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.platformAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="text-xs text-[#64748B] tabular-nums">{log.timestamp}</td>
                          <td className="text-xs font-medium">{log.actorEmail}</td>
                          <td className="text-xs text-[#64748B]">{log.actorRole}</td>
                          <td className="text-xs font-medium text-[#0F172A]">{log.action}</td>
                          <td className="text-xs text-[#64748B]">{log.target}</td>
                          <td>
                            <StatusBadge
                              label={log.severity}
                              tone={
                                log.severity === 'Critical'
                                  ? 'error'
                                  : log.severity === 'Warning'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {nav === 'security' && (
              <>
                <PageHeader
                  meta="Platform Security Policy"
                  title="Security Settings"
                  subtitle="Role isolation rules, owner immutability, and future backend auth readiness."
                />
                <div className="lux-card space-y-2.5 p-5 text-xs text-[#64748B]">
                  <p>
                    • <strong className="text-[#0F172A]">Primary Owner Lock:</strong>{' '}
                    <code>anjalikhatri@gmail.com</code> is permanently locked as{' '}
                    <code>Platform Super Admin</code> and cannot be demoted or suspended.
                  </p>
                  <p>
                    • <strong className="text-[#0F172A]">Role-Portal Separation:</strong> Super Admin,
                    Agency Owner/Admin, Employee, and Client accounts can only authenticate into their
                    respective login routes.
                  </p>
                  <p>
                    • <strong className="text-[#0F172A]">Session Integrity Verification:</strong> Local
                    prototype sessions validate checksum signatures against the canonical account directory
                    so manual <code>localStorage</code> edits cannot escalate roles.
                  </p>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Super Admin Create User Modal (Platform Admin or Agency Owner/Admin) */}
      <CreateUserAccountModal
        key={createDefaultRole}
        open={createModalOpen}
        title="Create Platform or Agency Owner Account"
        subtitle="Provision a Platform Support Admin or Agency Owner/Admin with a hashed temporary password."
        availableRoles={['Platform Support Admin', 'Agency Owner', 'Agency Admin']}
        clients={state.clients}
        defaultRole={createDefaultRole}
        allowAgencyNameField
        onClose={() => setCreateModalOpen(false)}
        onCreate={async (payload) => {
          const res = await createPlatformManagedUser({
            fullName: payload.fullName,
            email: payload.email,
            role: payload.role as 'Platform Support Admin' | 'Agency Owner' | 'Agency Admin',
            agencyName: payload.agencyName,
            assignedClientIds: payload.assignedClientIds,
            temporaryPassword: payload.temporaryPassword,
            tempExpiryHours: payload.tempExpiryHours,
            accountStatus: payload.accountStatus,
          });
          if (res.ok) {
            notify(
              'success',
              `Account provisioned for ${payload.email} (${payload.role}). First-login password change enforced.`
            );
          }
          return res;
        }}
      />

      {resetAccount && (
        <AdminPasswordResetModal
          open={Boolean(resetAccount)}
          targetName={resetAccount.name}
          targetEmail={resetAccount.email}
          portalScope={resetAccount.portalScope}
          onClose={() => setResetAccount(null)}
          onIssueTemporaryPassword={async (tempPw, expiryHours) => {
            const res = await issueTemporaryPassword(
              resetAccount.scope,
              resetAccount.id,
              tempPw,
              expiryHours
            );
            if (res.ok) {
              notify('success', `Temporary password issued for ${resetAccount.email}.`);
            }
            return res;
          }}
          onSendResetToken={async (portalScope, email) => {
            const res = await requestPasswordReset(portalScope, email);
            if (res.ok) notify('info', `Single-use reset token generated for ${email}.`);
            return res;
          }}
        />
      )}
    </div>
  );
}
