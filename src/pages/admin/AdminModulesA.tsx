import { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Building2,
  LifeBuoy,
  AlertTriangle,
  Activity,
  Search,
  CheckCircle2,
  Ban,
  RotateCcw,
  Send,
  ShieldAlert,
  Clock,
  Lock,
  Bell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiRequest } from '../../lib/api';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

type NotifyFn = (type: 'success' | 'error' | 'info', msg: string) => void;

// =======================================
// MODULE 1: SUPER ADMIN OVERVIEW
// =======================================
export function AdminOverviewView({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<{
    metrics: {
      totalUsers: number;
      activeUsers: number;
      totalWorkspaces: number;
      newRegistrations: number;
      activeSubscriptions: number;
      trialAccounts: number;
      pendingTickets: number;
      apiErrors: number;
      openSystemAlerts: number;
      systemHealthStatus: string;
      platformUsage: { totalPosts: number; totalAiCalls: number };
    };
    growthSeries: Array<{ date: string; users: number; workspaces: number }>;
    subscriptionDist: Array<{ plan: string; status: string; count: number }>;
    recentAudit: Array<Record<string, string>>;
    systemAlerts: Array<Record<string, string>>;
    recentActivity: Array<Record<string, string>>;
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof data>('/api/admin/overview')
      .then(setData)
      .catch((e) => notify('error', e instanceof Error ? e.message : 'Failed to load overview.'));
  }, [notify]);

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  const { metrics } = data;
  const cards = [
    { label: 'Total Registered Users', value: metrics.totalUsers, sub: `${metrics.activeUsers} active` },
    { label: 'Total Workspaces', value: metrics.totalWorkspaces, sub: `${metrics.newRegistrations} new users (7d)` },
    { label: 'Active Subscriptions', value: metrics.activeSubscriptions, sub: `${metrics.trialAccounts} trialing` },
    { label: 'Pending Support Tickets', value: metrics.pendingTickets, sub: `${metrics.apiErrors} API errors (24h)` },
    { label: 'System Health', value: metrics.systemHealthStatus, sub: `${metrics.openSystemAlerts} open alerts` },
    {
      label: 'Platform Usage',
      value: `${metrics.platformUsage.totalPosts} posts`,
      sub: `${metrics.platformUsage.totalAiCalls} AI generations`,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="lux-card p-4">
            <div className="text-xs font-medium text-[#64748B]">{c.label}</div>
            <div className="tabular-nums font-display mt-1.5 text-2xl font-bold text-[#0F172A]">
              {c.value}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B]">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lux-card p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                User Registrations &amp; Workspace Growth (Last 14 Days)
              </h3>
              <p className="text-xs text-[#64748B]">Live counts from SQLite users &amp; workspaces</p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.growthSeries} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Area type="monotone" dataKey="users" name="New Users" stroke="#3730A3" fill="#3730A3" fillOpacity={0.14} strokeWidth={2} />
                <Area type="monotone" dataKey="workspaces" name="New Workspaces" stroke="#15803D" fill="#15803D" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lux-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">Subscription Distribution</h3>
          <div className="space-y-2">
            {data.subscriptionDist.map((s, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#0F172A]">
                  {s.plan} <span className="font-normal text-[#64748B]">({s.status})</span>
                </span>
                <span className="tabular-nums font-bold text-[#3730A3]">{s.count}</span>
              </div>
            ))}
          </div>

          <h4 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            System Alerts
          </h4>
          <div className="space-y-1.5">
            {data.systemAlerts.length === 0 ? (
              <p className="text-xs text-[#15803D]">All systems operational.</p>
            ) : (
              data.systemAlerts.slice(0, 4).map((al) => (
                <div
                  key={al.id}
                  className="flex items-start gap-2 rounded-[7px] border border-[#B45309]/35 bg-[#EEF2FF] p-2.5 text-[11px]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
                  <div>
                    <div className="font-semibold text-[#0F172A]">{al.service}</div>
                    <div className="text-[#64748B]">{al.message}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lux-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">Recent Administrative Actions</h3>
          <div className="space-y-2">
            {data.recentAudit.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#0F172A]">{a.action}</span>
                  <div className="text-[11px] text-[#64748B]">
                    {a.admin_email} ({a.admin_role}) • {a.target_type}
                  </div>
                </div>
                <span className="text-[10px] text-[#64748B]">{a.created_at}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lux-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">Non-Sensitive Platform Activity</h3>
            <Activity className="h-4 w-4 text-[#3730A3]" />
          </div>
          <div className="space-y-2">
            {data.recentActivity.slice(0, 6).map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#0F172A]">{act.workspace_name}</span>
                  <span className="text-[#64748B]"> • {act.action}</span>
                </div>
                <span className="text-[10px] text-[#64748B]">{act.created_at}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// =======================================
// MODULE 2: USER MANAGEMENT
// =======================================
export function AdminUsersView({ notify }: { notify: NotifyFn }) {
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    user: Record<string, unknown>;
    workspaces: Array<Record<string, unknown>>;
    activeSessionCount: number;
    tickets: Array<Record<string, unknown>>;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    userId: string;
    email: string;
    nextStatus: 'active' | 'suspended';
  } | null>(null);
  const [suspendReason, setSuspendReason] = useState('Policy / Terms compliance review');

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await apiRequest<{ users: Array<Record<string, unknown>> }>(
        `/api/admin/users?${params.toString()}`
      );
      setUsers(res.users);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load users.');
    }
  }, [q, statusFilter, notify]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function inspectUser(id: string) {
    setSelectedUserId(id);
    try {
      const res = await apiRequest<NonNullable<typeof detail>>(`/api/admin/users/${id}`);
      setDetail(res);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not load user profile.');
    }
  }

  async function executeStatusChange() {
    if (!confirmAction) return;
    try {
      await apiRequest(`/api/admin/users/${confirmAction.userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          accountStatus: confirmAction.nextStatus,
          reason: confirmAction.nextStatus === 'suspended' ? suspendReason : '',
        }),
      });
      notify(
        'success',
        confirmAction.nextStatus === 'suspended'
          ? `Suspended ${confirmAction.email}`
          : `Reactivated ${confirmAction.email}`
      );
      setConfirmAction(null);
      await loadUsers();
      if (selectedUserId === confirmAction.userId) await inspectUser(confirmAction.userId);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Status update failed.');
    }
  }

  async function revokeUserSessions(id: string) {
    try {
      await apiRequest(`/api/admin/users/${id}/revoke-sessions`, { method: 'POST' });
      notify('success', 'All active user sessions have been signed out.');
      await inspectUser(id);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to revoke sessions.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#3730A3]" />
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            Registered Users ({users.length})
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or email..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lux-input px-3 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lux-table-wrap lg:col-span-7">
          <table className="lux-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Workspaces</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={String(u.id)}
                  onClick={() => inspectUser(String(u.id))}
                  className="cursor-pointer"
                >
                  <td>
                    <div className="font-semibold text-[#0F172A]">{String(u.full_name)}</div>
                    <div className="text-[11px] text-[#64748B]">{String(u.email)}</div>
                  </td>
                  <td>
                    <span
                      className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                        u.account_status === 'suspended'
                          ? 'bg-[#B91C1C]/15 text-[#B91C1C]'
                          : 'bg-[#15803D]/15 text-[#15803D]'
                      }`}
                    >
                      {String(u.account_status)}
                    </span>
                  </td>
                  <td className="text-xs text-[#64748B]">{String(u.primary_plan || 'Starter')}</td>
                  <td className="tabular-nums text-xs">{String(u.owned_workspaces || 0)}</td>
                  <td className="text-right" onClick={(e) => e.stopPropagation()}>
                    {u.account_status === 'suspended' ? (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            userId: String(u.id),
                            email: String(u.email),
                            nextStatus: 'active',
                          })
                        }
                        className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#15803D]"
                      >
                        <RotateCcw className="h-3 w-3" /> Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            userId: String(u.id),
                            email: String(u.email),
                            nextStatus: 'suspended',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-[7px] border border-[#B91C1C]/40 px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10"
                      >
                        <Ban className="h-3 w-3" /> Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* User Detail Panel */}
        <div className="lux-card p-5 lg:col-span-5">
          {!detail ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              Select a user row to inspect profile metadata, associated workspaces, and access controls.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    {String(detail.user.full_name)}
                  </h3>
                  <p className="text-xs text-[#64748B]">{String(detail.user.email)}</p>
                </div>
                <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10px] font-semibold">
                  {detail.user.email_verified ? 'Email Verified' : 'Unverified'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <div className="text-[10px] text-[#64748B]">Registered</div>
                  <div className="font-semibold text-[#0F172A]">
                    {String(detail.user.created_at || '').slice(0, 10)}
                  </div>
                </div>
                <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <div className="text-[10px] text-[#64748B]">Active Sessions</div>
                  <div className="font-semibold text-[#0F172A]">{detail.activeSessionCount}</div>
                </div>
              </div>

              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Associated Workspaces ({detail.workspaces.length})
                </h4>
                <div className="space-y-1.5">
                  {detail.workspaces.map((w) => (
                    <div
                      key={String(w.id)}
                      className="flex items-center justify-between rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#0F172A]">{String(w.name)}</div>
                        <div className="text-[10px] text-[#64748B]">
                          {String(w.role || 'Owner')} • {String(w.plan_name || 'Starter')}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-[#3730A3]">
                        {String(w.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => revokeUserSessions(String(detail.user.id))}
                  className="lux-btn-secondary px-3 py-1.5 text-xs"
                >
                  Force Sign-Out All Sessions
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {confirmAction?.nextStatus === 'suspended' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-6">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Suspend User Account: {confirmAction.email}?
            </h3>
            <p className="text-xs text-[#64748B]">
              Suspending revokes active sessions and blocks sign-in until reactivated. This action is recorded in Audit Logs.
            </p>
            <input
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Reason for suspension"
              className="lux-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeStatusChange}
                className="rounded-[8px] bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Suspend
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmAction?.nextStatus === 'active'}
        title="Reactivate User Account?"
        description={`Restore normal sign-in access for "${confirmAction?.email}"?`}
        confirmLabel="Reactivate"
        onConfirm={executeStatusChange}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

// =======================================
// MODULE 3: WORKSPACE MANAGEMENT (Privacy-First)
// =======================================
export function AdminWorkspacesView({ notify }: { notify: NotifyFn }) {
  const [workspaces, setWorkspaces] = useState<Array<Record<string, unknown>>>([]);
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<{
    workspace: Record<string, unknown>;
    members: Array<Record<string, unknown>>;
    subscription: Record<string, unknown> | null;
    tickets: Array<Record<string, unknown>>;
    supportSessions: Array<Record<string, unknown>>;
    postCounts: Array<{ status: string; count: number }>;
  } | null>(null);
  const [statusModal, setStatusModal] = useState<{
    id: string;
    name: string;
    status: 'active' | 'restricted' | 'suspended';
  } | null>(null);
  const [restrictionNote, setRestrictionNote] = useState('');

  const loadWorkspaces = useCallback(async () => {
    try {
      const res = await apiRequest<{ workspaces: Array<Record<string, unknown>> }>(
        `/api/admin/workspaces?q=${encodeURIComponent(q.trim())}`
      );
      setWorkspaces(res.workspaces);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load workspaces.');
    }
  }, [q, notify]);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  async function inspectWorkspace(id: string) {
    try {
      const res = await apiRequest<NonNullable<typeof detail>>(`/api/admin/workspaces/${id}`);
      setDetail(res);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not load workspace.');
    }
  }

  async function updateWorkspaceStatus() {
    if (!statusModal) return;
    try {
      await apiRequest(`/api/admin/workspaces/${statusModal.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusModal.status, restrictionNote }),
      });
      notify('success', `Workspace updated to ${statusModal.status}.`);
      const id = statusModal.id;
      setStatusModal(null);
      setRestrictionNote('');
      await loadWorkspaces();
      if (detail?.workspace.id === id) await inspectWorkspace(id);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to update workspace status.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#3730A3]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Customer Workspaces ({workspaces.length})
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Private customer content is hidden by default unless explicitly authorized via a support session.
            </p>
          </div>
        </div>
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search workspace or owner..."
            className="lux-input py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lux-table-wrap lg:col-span-7">
          <table className="lux-table">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Owner</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Tickets</th>
              </tr>
            </thead>
            <tbody>
              {workspaces.map((w) => (
                <tr
                  key={String(w.id)}
                  onClick={() => inspectWorkspace(String(w.id))}
                  className="cursor-pointer"
                >
                  <td>
                    <div className="font-semibold text-[#0F172A]">{String(w.name)}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {String(w.member_count)} members • {String(w.account_count)} channels
                    </div>
                  </td>
                  <td>
                    <div className="text-xs text-[#0F172A]">{String(w.owner_name)}</div>
                    <div className="text-[11px] text-[#64748B]">{String(w.owner_email)}</div>
                  </td>
                  <td className="text-xs font-medium text-[#3730A3]">
                    {String(w.plan_name || w.plan_tier)}
                  </td>
                  <td>
                    <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A]">
                      {String(w.status)}
                    </span>
                  </td>
                  <td className="tabular-nums text-xs">{String(w.open_tickets || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lux-card p-5 lg:col-span-5">
          {!detail ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              Select a workspace to inspect membership, subscription, and restriction controls.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    {String(detail.workspace.name)}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Owner: {String(detail.workspace.owner_name)} ({String(detail.workspace.owner_email)})
                  </p>
                </div>
                <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10px] font-semibold">
                  {String(detail.workspace.status)}
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#64748B]">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
                <span>
                  Aggregate content counts only:{' '}
                  {detail.postCounts.map((c) => `${c.status}: ${c.count}`).join(', ') || 'No posts'}
                </span>
              </div>

              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Members ({detail.members.length})
                </h4>
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {detail.members.map((m) => (
                    <div
                      key={String(m.id)}
                      className="flex items-center justify-between rounded-[6px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span>{String(m.full_name)}</span>
                      <span className="text-[11px] text-[#64748B]">{String(m.role)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3">
                {(['active', 'restricted', 'suspended'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setStatusModal({
                        id: String(detail.workspace.id),
                        name: String(detail.workspace.name),
                        status: st,
                      })
                    }
                    className={`rounded-[7px] border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                      detail.workspace.status === st
                        ? 'border-[#3730A3] bg-[#3730A3] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                    }`}
                  >
                    Set {st}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {statusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-6">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Change Status of &ldquo;{statusModal.name}&rdquo; to {statusModal.status}?
            </h3>
            <input
              type="text"
              value={restrictionNote}
              onChange={(e) => setRestrictionNote(e.target.value)}
              placeholder="Audit note / reason (optional)"
              className="lux-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModal(null)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={updateWorkspaceStatus}
                className="lux-btn-primary px-4 py-2 text-xs"
              >
                Confirm &amp; Log Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =======================================
// MODULE 4 & 10: SUPPORT CENTER + ASSISTANCE TOOLS
// =======================================
export function AdminSupportView({ notify }: { notify: NotifyFn }) {
  const [tickets, setTickets] = useState<Array<Record<string, string>>>([]);
  const [agents, setAgents] = useState<Array<{ id: string; full_name: string; role_name: string }>>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [q, setQ] = useState('');

  const [selected, setSelected] = useState<Record<string, string> | null>(null);
  const [messages, setMessages] = useState<Array<Record<string, string>>>([]);
  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [resolutionSummary, setResolutionSummary] = useState('');

  // Assistance tools diagnostics
  const [diag, setDiag] = useState<{
    workspace: Record<string, string>;
    socialAccounts: Array<Record<string, string>>;
    postStatuses: Array<{ status: string; count: number }>;
    recentActivity: Array<Record<string, string>>;
    recentApiErrors: Array<Record<string, string>>;
  } | null>(null);
  const [accessReason, setAccessReason] = useState('Diagnose scheduling queue & channel sync configuration');
  const [authorizedSchedules, setAuthorizedSchedules] = useState<Array<Record<string, string>> | null>(null);
  const [notifMsg, setNotifMsg] = useState('');

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiRequest<{
        tickets: Array<Record<string, string>>;
        agents: Array<{ id: string; full_name: string; role_name: string }>;
        statuses: string[];
      }>(`/api/admin/support/tickets?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(q)}`);
      setTickets(res.tickets);
      setAgents(res.agents);
      setStatuses(res.statuses);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load tickets.');
    }
  }, [statusFilter, q, notify]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  async function openTicket(t: Record<string, string>) {
    setSelected(t);
    setResolutionSummary(t.resolution_summary || '');
    setAuthorizedSchedules(null);
    try {
      const [detailRes, diagRes] = await Promise.all([
        apiRequest<{ ticket: Record<string, string>; messages: Array<Record<string, string>> }>(
          `/api/admin/support/tickets/${t.id}`
        ),
        apiRequest<NonNullable<typeof diag>>(
          `/api/admin/support/workspaces/${t.workspace_id}/diagnostics`
        ),
      ]);
      setSelected(detailRes.ticket);
      setMessages(detailRes.messages);
      setDiag(diagRes);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not load ticket details.');
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !replyBody.trim()) return;
    try {
      await apiRequest(`/api/admin/support/tickets/${selected.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          body: replyBody.trim(),
          isInternalNote,
          resolutionSummary: resolutionSummary.trim() || undefined,
        }),
      });
      setReplyBody('');
      notify('success', isInternalNote ? 'Internal note added.' : 'Reply sent to customer.');
      await openTicket(selected);
      await loadTickets();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to post message.');
    }
  }

  async function updateTicketMeta(patch: {
    status?: string;
    priority?: string;
    assignedAdminId?: string;
    resolutionSummary?: string;
  }) {
    if (!selected) return;
    try {
      const res = await apiRequest<{ ticket: Record<string, string> }>(
        `/api/admin/support/tickets/${selected.id}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      setSelected(res.ticket);
      notify('success', 'Ticket updated.');
      await loadTickets();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to update ticket.');
    }
  }

  async function requestSupportAccess() {
    if (!selected) return;
    try {
      await apiRequest(`/api/admin/support/workspaces/${selected.workspace_id}/request-access`, {
        method: 'POST',
        body: JSON.stringify({ reason: accessReason, durationMinutes: 30 }),
      });
      notify(
        'success',
        'Support access request sent. Waiting for customer approval in their Support Center.'
      );
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not request access.');
    }
  }

  async function openAuthorizedView() {
    if (!selected) return;
    try {
      const res = await apiRequest<{ schedules: Array<Record<string, string>> }>(
        `/api/admin/support/workspaces/${selected.workspace_id}/authorized-view`
      );
      setAuthorizedSchedules(res.schedules);
      notify('info', 'Viewing customer-authorized read-only schedule diagnostics (audited).');
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Access requires customer authorization.');
    }
  }

  async function sendWorkspaceNotice() {
    if (!selected || !notifMsg.trim()) return;
    try {
      await apiRequest(`/api/admin/support/workspaces/${selected.workspace_id}/notify`, {
        method: 'POST',
        body: JSON.stringify({ title: 'ZENVIO Support Update', message: notifMsg.trim(), kind: 'info' }),
      });
      setNotifMsg('');
      notify('success', 'Notification delivered to customer workspace.');
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to notify workspace.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <LifeBuoy className="h-4 w-4 text-[#3730A3]" />
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            Support &amp; Assistance Center ({tickets.length})
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tickets..."
            className="lux-input px-3 py-1.5 text-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lux-input px-3 py-1.5 text-xs"
          >
            <option value="All">All Statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Ticket Queue */}
        <div className="lux-card space-y-2 p-4 xl:col-span-4">
          {tickets.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748B]">No tickets match filter.</p>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openTicket(t)}
                className={`w-full rounded-[8px] border p-3 text-left transition ${
                  selected?.id === t.id
                    ? 'border-[#3730A3] bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">{t.subject}</span>
                  <span className="shrink-0 rounded bg-[#F1F5F9]/70 px-1.5 py-0.5 text-[10px] font-semibold">
                    {t.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">
                  {t.workspace_name} • {t.user_email}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#3730A3]">
                  <span>{t.category}</span>
                  <span>{t.priority}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Conversation & Assistance Tools */}
        <div className="space-y-5 xl:col-span-8">
          {!selected ? (
            <div className="lux-card p-12 text-center text-xs text-[#64748B]">
              Select a ticket to respond, add internal notes, assign agents, or run workspace diagnostics.
            </div>
          ) : (
            <>
              <div className="lux-card space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0F172A]">
                      {selected.subject}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {selected.user_name} ({selected.user_email}) • Workspace: {selected.workspace_name}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={selected.status}
                      onChange={(e) => updateTicketMeta({ status: e.target.value })}
                      className="lux-input px-2.5 py-1 text-xs"
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selected.priority}
                      onChange={(e) => updateTicketMeta({ priority: e.target.value })}
                      className="lux-input px-2.5 py-1 text-xs"
                    >
                      {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selected.assigned_admin_id || ''}
                      onChange={(e) => updateTicketMeta({ assignedAdminId: e.target.value })}
                      className="lux-input px-2.5 py-1 text-xs"
                    >
                      <option value="">Assign agent...</option>
                      {agents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.full_name} ({ag.role_name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-[8px] border p-3 text-xs ${
                        m.sender_type === 'internal_note'
                          ? 'border-[#B45309]/45 bg-[#EEF2FF]'
                          : m.sender_type === 'admin'
                            ? 'border-[#3730A3]/35 bg-[#F8FAFC]'
                            : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#0F172A]">
                          {m.sender_name}{' '}
                          {m.sender_type === 'internal_note' && (
                            <span className="ml-1 rounded bg-[#B45309] px-1.5 py-0.5 text-[9px] text-white">
                              Internal Note (Hidden from Customer)
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1 text-[#64748B]">
                          <Clock className="h-3 w-3" /> {m.created_at}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-[#0F172A]">{m.body}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={sendReply} className="space-y-2.5 border-t border-[#E2E8F0] pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                        className="accent-[#3730A3]"
                      />
                      <span className="font-medium text-[#0F172A]">
                        Internal Note (staff-only, not visible to customer)
                      </span>
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={
                        isInternalNote
                          ? 'Add internal investigation note...'
                          : 'Reply to customer...'
                      }
                      className="lux-input flex-1 px-3 py-2 text-xs"
                    />
                    <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
                      <Send className="h-3.5 w-3.5" /> {isInternalNote ? 'Add Note' : 'Send Reply'}
                    </button>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                      placeholder="Resolution summary (shown when resolved)"
                      className="lux-input flex-1 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => updateTicketMeta({ status: 'Resolved', resolutionSummary })}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs text-[#15803D]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                    </button>
                  </div>
                </form>
              </div>

              {/* Assistance Tools & Customer-Authorized Support Session */}
              {diag && (
                <div className="lux-card space-y-4 p-5">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-[#3730A3]" />
                      <h4 className="font-display text-sm font-bold text-[#0F172A]">
                        Customer Assistance &amp; Diagnostic Tools
                      </h4>
                    </div>
                    <span className="text-[11px] text-[#64748B]">Zero passwords/tokens exposed</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                      <div className="font-semibold text-[#0F172A]">
                        Social Channels ({diag.socialAccounts.length})
                      </div>
                      {diag.socialAccounts.map((acc) => (
                        <div key={acc.id} className="flex items-center justify-between text-[11px]">
                          <span>
                            {acc.platform} ({acc.handle})
                          </span>
                          <span className="font-medium text-[#3730A3]">{acc.status}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                      <div className="font-semibold text-[#0F172A]">Send Support Notification</div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={notifMsg}
                          onChange={(e) => setNotifMsg(e.target.value)}
                          placeholder="Alert workspace owner..."
                          className="lux-input flex-1 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={sendWorkspaceNotice}
                          className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                        >
                          <Bell className="h-3 w-3" /> Send
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                    <div className="font-semibold text-[#0F172A]">
                      Time-Limited Support Access (Requires Customer Authorization)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={accessReason}
                        onChange={(e) => setAccessReason(e.target.value)}
                        className="lux-input min-w-[220px] flex-1 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={requestSupportAccess}
                        className="lux-btn-primary px-3 py-1.5 text-xs"
                      >
                        Request 30m Access
                      </button>
                      <button
                        type="button"
                        onClick={openAuthorizedView}
                        className="lux-btn-secondary px-3 py-1.5 text-xs"
                      >
                        Open Authorized View
                      </button>
                    </div>

                    {authorizedSchedules && (
                      <div className="mt-2 rounded-[7px] border border-[#E2E8F0] bg-white p-2.5">
                        <div className="mb-1 text-[11px] font-semibold text-[#15803D]">
                          Customer-Authorized Schedule Diagnostics ({authorizedSchedules.length})
                        </div>
                        <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                          {authorizedSchedules.map((s) => (
                            <div key={s.id} className="flex justify-between">
                              <span className="truncate">{s.title}</span>
                              <span className="text-[#64748B]">
                                {s.platform} • {s.status} ({s.scheduled_date || 'Unscheduled'})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
