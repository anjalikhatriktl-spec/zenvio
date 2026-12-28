import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Shield,
  BarChart3,
  Plug,
  HeartPulse,
  Flag,
  FileSearch,
  Lock,
  Download,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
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

type NotifyFn = (type: 'success' | 'error' | 'info', msg: string) => void;

// =======================================
// MODULE 5: SUBSCRIPTION MANAGEMENT
// =======================================
export function AdminSubscriptionsView({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<{
    subscriptions: Array<Record<string, unknown>>;
    history: Array<Record<string, string>>;
    plans: Record<string, { seats: number; accounts: number; aiCredits: number; storageMb: number; priceLabel: string }>;
  } | null>(null);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [planName, setPlanName] = useState('Professional');
  const [status, setStatus] = useState('active');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<NonNullable<typeof data>>('/api/admin/subscriptions');
      setData(res);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load subscriptions.');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiRequest(`/api/admin/subscriptions/${String(editing.workspace_id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ planName, status, notes }),
      });
      notify('success', 'Subscription entitlements updated.');
      setEditing(null);
      setNotes('');
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Update failed.');
    }
  }

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#A98555]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#252525]">
              Subscription &amp; Entitlement Administration
            </h2>
            <p className="text-[11px] text-[#77736C]">
              Plan changes update workspace quotas and entitlements only; no real payment gateway charge is executed.
            </p>
          </div>
        </div>
      </div>

      {/* Plan Catalog Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Object.entries(data.plans).map(([name, spec]) => (
          <div key={name} className="lux-card p-3.5 text-xs">
            <div className="font-bold text-[#252525]">{name}</div>
            <div className="mt-0.5 font-display text-base font-bold text-[#A98555]">
              {spec.priceLabel}
            </div>
            <div className="mt-1.5 text-[11px] text-[#77736C]">
              {spec.seats} seats • {spec.accounts} channels • {spec.aiCredits} AI/mo
            </div>
          </div>
        ))}
      </div>

      <div className="lux-table-wrap">
        <table className="lux-table">
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Owner</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Quotas</th>
              <th className="text-right">Manage</th>
            </tr>
          </thead>
          <tbody>
            {data.subscriptions.map((sub) => (
              <tr key={String(sub.id)}>
                <td className="font-semibold text-[#252525]">{String(sub.workspace_name)}</td>
                <td className="text-xs text-[#77736C]">{String(sub.owner_email)}</td>
                <td>
                  <span className="rounded bg-[#EFECE5]/70 px-2 py-0.5 text-xs font-semibold text-[#252525]">
                    {String(sub.plan_name)}
                  </span>
                </td>
                <td className="text-xs capitalize text-[#252525]">{String(sub.status)}</td>
                <td className="text-[11px] text-[#77736C]">
                  {String(sub.seats_limit)} seats / {String(sub.accounts_limit)} channels /{' '}
                  {String(sub.ai_credits_limit)} AI
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(sub);
                      setPlanName(String(sub.plan_name));
                      setStatus(String(sub.status));
                      setNotes(String(sub.notes || ''));
                    }}
                    className="lux-btn-secondary px-3 py-1 text-xs"
                  >
                    Edit Plan
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lux-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-[#252525]">Subscription Audit Ledger</h3>
        <div className="space-y-1.5">
          {data.history.slice(0, 8).map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
            >
              <span>
                <strong>{ev.workspace_name}</strong> — {ev.event_type} ({ev.plan_name})
              </span>
              <span className="text-[11px] text-[#77736C]">
                {ev.actor} • {ev.created_at}
              </span>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={saveSubscription} className="lux-card w-full max-w-md space-y-4 p-6">
            <h3 className="font-display text-sm font-bold text-[#252525]">
              Edit Subscription: {String(editing.workspace_name)}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium">Plan</label>
              <select
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                className="lux-input w-full px-3 py-2 text-sm"
              >
                {Object.keys(data.plans).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="lux-input w-full px-3 py-2 text-sm"
              >
                {['trialing', 'active', 'past_due', 'expired', 'canceled'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Administrative Note</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="lux-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="lux-btn-primary px-4 py-2 text-xs">
                Save Plan Entitlements
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =======================================
// MODULE 6: INTERNAL ADMIN TEAM MANAGEMENT
// =======================================
export function AdminTeamView({ notify }: { notify: NotifyFn }) {
  const [admins, setAdmins] = useState<Array<Record<string, string>>>([]);
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [roleName, setRoleName] = useState('Support Admin');
  const [password, setPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        admins: Array<Record<string, string>>;
        permissionMatrix: Record<string, Record<string, boolean>>;
      }>('/api/admin/team');
      setAdmins(res.admins);
      setMatrix(res.permissionMatrix);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load internal admin team.');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/team', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, roleName, password }),
      });
      setFullName('');
      setEmail('');
      setPassword('');
      notify('success', `Internal administrator ${fullName} added.`);
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not create admin account.');
    }
  }

  async function updateAdmin(id: string, patch: { roleName?: string; status?: 'active' | 'suspended' }) {
    try {
      await apiRequest(`/api/admin/team/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      notify('success', 'Internal admin updated.');
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to update admin.');
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={createAdmin} className="lux-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#A98555]" />
          <h2 className="font-display text-sm font-bold text-[#252525]">
            Add Internal Administrator
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name"
            className="lux-input px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@zenvio.internal"
            className="lux-input px-3 py-2 text-xs"
          />
          <select
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            className="lux-input px-3 py-2 text-xs"
          >
            {['Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Initial Password (10+ chars)"
            className="lux-input px-3 py-2 text-xs"
          />
          <button type="submit" className="lux-btn-primary px-4 py-2 text-xs">
            Create Admin
          </button>
        </div>
      </form>

      <div className="lux-table-wrap">
        <table className="lux-table">
          <thead>
            <tr>
              <th>Administrator</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last Login</th>
              <th className="text-right">Access Control</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id}>
                <td>
                  <div className="font-semibold text-[#252525]">{a.full_name}</div>
                  <div className="text-[11px] text-[#77736C]">{a.email}</div>
                </td>
                <td>
                  <select
                    value={a.role_name}
                    onChange={(e) => updateAdmin(a.id, { roleName: e.target.value })}
                    className="lux-input px-2.5 py-1 text-xs"
                  >
                    {['Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin'].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <span
                    className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                      a.status === 'suspended'
                        ? 'bg-[#A34B45]/15 text-[#A34B45]'
                        : 'bg-[#3D6B4F]/15 text-[#3D6B4F]'
                    }`}
                  >
                    {a.status}
                  </span>
                </td>
                <td className="text-xs text-[#77736C]">{a.last_login_at || 'Never'}</td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() =>
                      updateAdmin(a.id, {
                        status: a.status === 'active' ? 'suspended' : 'active',
                      })
                    }
                    className="lux-btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    {a.status === 'active' ? 'Suspend' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role Permissions Reference */}
      <div className="lux-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#A98555]" />
          <h3 className="text-sm font-semibold text-[#252525]">Internal Role Permission Matrix</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {Object.entries(matrix).map(([rName, perms]) => (
            <div key={rName} className="rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] p-3 text-xs">
              <div className="font-bold text-[#252525]">{rName}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {Object.entries(perms)
                  .filter(([, allowed]) => allowed)
                  .map(([p]) => (
                    <span
                      key={p}
                      className="rounded bg-[#EFECE5]/80 px-1.5 py-0.5 text-[10px] font-medium text-[#252525]"
                    >
                      {p}
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// =======================================
// MODULE 7: PLATFORM ANALYTICS
// =======================================
export function AdminPlatformAnalyticsView({ notify }: { notify: NotifyFn }) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    activitySeries: Array<{ date: string; posts: number; aiGenerations: number }>;
  } | null>(null);

  useEffect(() => {
    apiRequest<NonNullable<typeof data>>(`/api/admin/analytics?days=${days}`)
      .then(setData)
      .catch((e) => notify('error', e instanceof Error ? e.message : 'Failed to load analytics.'));
  }, [days, notify]);

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  const k = data.kpis;
  const items = [
    ['Daily Active Users', k.dau],
    ['Monthly Active Users', k.mau],
    [`New Registrations (${days}d)`, k.newUsers],
    [`Workspaces Created (${days}d)`, k.newWorkspaces],
    [`AI Generations (${days}d)`, k.aiGenerations],
    [`Posts Created (${days}d)`, k.postsCreated],
    ['Scheduled Posts', k.scheduledPosts],
    ['Media Storage (MB)', k.storageMb],
    ['API Requests Logged', k.apiTotal],
    ['API Error Rate (%)', `${k.errorRate}%`],
  ];

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#A98555]" />
          <h2 className="font-display text-sm font-bold text-[#252525]">
            Platform Usage Analytics
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold ${
                days === d ? 'bg-[#A98555] text-white' : 'bg-[#F6F4EF] text-[#77736C]'
              }`}
            >
              Last {d}d
            </button>
          ))}
          <button
            type="button"
            onClick={() => window.open('/api/admin/analytics/export.csv', '_blank')}
            className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {items.map(([label, val]) => (
          <div key={String(label)} className="lux-card p-3.5">
            <div className="text-[11px] text-[#77736C]">{label}</div>
            <div className="tabular-nums font-display mt-1 text-lg font-bold text-[#252525]">
              {val}
            </div>
          </div>
        ))}
      </div>

      <div className="lux-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-[#252525]">
          Daily Post Creation vs AI Generation Volume
        </h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.activitySeries} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E9E3D9" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#77736C' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#77736C' }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Area type="monotone" dataKey="posts" name="Posts Created" stroke="#A98555" fill="#A98555" fillOpacity={0.14} strokeWidth={2} />
              <Area type="monotone" dataKey="aiGenerations" name="AI Generations" stroke="#A98555" fill="#A98555" fillOpacity={0.12} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// =======================================
// MODULE 8: API & INTEGRATION MONITORING
// =======================================
export function AdminIntegrationsView({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<{
    integrations: Array<Record<string, unknown>>;
    errorLogs: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    apiRequest<NonNullable<typeof data>>('/api/admin/integrations')
      .then(setData)
      .catch((e) => notify('error', e instanceof Error ? e.message : 'Failed to load integrations.'));
  }, [notify]);

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="lux-card flex items-center justify-between p-4">
        <div className="flex items-center gap-2">
          <Plug className="h-4 w-4 text-[#A98555]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#252525]">
              API &amp; Integration Monitoring Center
            </h2>
            <p className="text-[11px] text-[#77736C]">
              Configuration and telemetry status across AI &amp; social connectors. Secret API keys and OAuth tokens are never displayed.
            </p>
          </div>
        </div>
      </div>

      <div className="lux-table-wrap">
        <table className="lux-table">
          <thead>
            <tr>
              <th>Integration</th>
              <th>Configuration</th>
              <th>Status</th>
              <th>Requests</th>
              <th>Errors</th>
              <th>Avg Latency</th>
              <th>Rate Limit</th>
              <th>Last Sync</th>
            </tr>
          </thead>
          <tbody>
            {data.integrations.map((i) => (
              <tr key={String(i.provider)}>
                <td className="font-semibold text-[#252525]">{String(i.provider)}</td>
                <td>
                  <span
                    className={`rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                      i.configured
                        ? 'bg-[#3D6B4F]/15 text-[#3D6B4F]'
                        : 'bg-[#EFECE5]/80 text-[#77736C]'
                    }`}
                  >
                    {String(i.connectionStatus)}
                  </span>
                </td>
                <td className="text-xs font-medium text-[#252525]">{String(i.apiResponseStatus)}</td>
                <td className="tabular-nums text-xs">{String(i.requests)}</td>
                <td className="tabular-nums text-xs text-[#A34B45]">{String(i.errors)}</td>
                <td className="tabular-nums text-xs text-[#77736C]">{String(i.avgLatencyMs)} ms</td>
                <td className="text-xs">{String(i.rateLimitWarning)}</td>
                <td className="text-[11px] text-[#77736C]">{String(i.lastSync)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lux-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-[#252525]">
          Recent API Error Logs ({data.errorLogs.length})
        </h3>
        {data.errorLogs.length === 0 ? (
          <p className="text-xs text-[#3D6B4F]">No recent integration errors logged.</p>
        ) : (
          <div className="space-y-1.5">
            {data.errorLogs.map((e) => (
              <div
                key={String(e.id)}
                className="flex items-center justify-between rounded-[7px] border border-[#A34B45]/30 bg-[#A34B45]/5 px-3 py-2 text-xs"
              >
                <span>
                  <strong>{String(e.provider)}</strong> {String(e.endpoint)} ({String(e.status_code)}) —{' '}
                  {String(e.error_message)}
                </span>
                <span className="text-[11px] text-[#77736C]">{String(e.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// =======================================
// MODULE 9: SYSTEM HEALTH
// =======================================
export function AdminSystemHealthView({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<{
    services: Array<{ name: string; status: string; detail: string }>;
    events: Array<Record<string, string>>;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<NonNullable<typeof data>>('/api/admin/system-health');
      setData(res);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load system health.');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateEvent(id: string, status: 'open' | 'investigating' | 'resolved') {
    try {
      await apiRequest(`/api/admin/system-health/events/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `Event marked ${status}.`);
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Update failed.');
    }
  }

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="lux-card flex items-center gap-2 p-4">
        <HeartPulse className="h-4 w-4 text-[#A98555]" />
        <h2 className="font-display text-sm font-bold text-[#252525]">
          System Health &amp; Service Diagnostics
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {data.services.map((s) => (
          <div key={s.name} className="lux-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#252525]">{s.name}</span>
              {s.status === 'Healthy' ? (
                <CheckCircle2 className="h-4 w-4 text-[#3D6B4F]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#9E6E2E]" />
              )}
            </div>
            <div className="mt-1.5 text-sm font-bold text-[#252525]">{s.status}</div>
            <div className="mt-0.5 text-[11px] text-[#77736C]">{s.detail}</div>
          </div>
        ))}
      </div>

      <div className="lux-table-wrap">
        <table className="lux-table">
          <thead>
            <tr>
              <th>Service</th>
              <th>Severity</th>
              <th>Message</th>
              <th>Status</th>
              <th>Timestamp</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {data.events.map((ev) => (
              <tr key={ev.id}>
                <td className="font-semibold text-[#252525]">{ev.service}</td>
                <td className="uppercase text-[11px] font-semibold text-[#A98555]">{ev.severity}</td>
                <td className="text-xs text-[#252525]">{ev.message}</td>
                <td className="text-xs capitalize">{ev.status}</td>
                <td className="text-[11px] text-[#77736C]">{ev.created_at}</td>
                <td className="text-right">
                  {ev.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => updateEvent(ev.id, 'resolved')}
                      className="lux-btn-secondary px-2.5 py-1 text-[11px]"
                    >
                      Mark Resolved
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =======================================
// MODULE 10: FEATURE MANAGEMENT
// =======================================
export function AdminFeaturesView({ notify }: { notify: NotifyFn }) {
  const [flags, setFlags] = useState<Array<Record<string, unknown>>>([]);
  const [plans, setPlans] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ flags: Array<Record<string, unknown>>; plans: string[] }>(
        '/api/admin/features'
      );
      setFlags(res.flags);
      setPlans(res.plans);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load feature flags.');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function patchFlag(id: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/admin/features/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      notify('success', 'Feature flag configuration updated.');
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not update feature flag.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex items-center justify-between p-4">
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-[#A98555]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#252525]">
              Feature Flags &amp; Plan Entitlements
            </h2>
            <p className="text-[11px] text-[#77736C]">
              Control feature rollouts safely by plan tier. Flags never bypass authentication or workspace permissions.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {flags.map((f) => {
          let allowed: string[] = [];
          try {
            allowed = JSON.parse(String(f.allowed_plans_json || '[]')) as string[];
          } catch {
            allowed = [];
          }
          return (
            <div key={String(f.id)} className="lux-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#252525]">{String(f.name)}</span>
                    <code className="rounded bg-[#F6F4EF] px-1.5 py-0.5 text-[10px] text-[#77736C]">
                      {String(f.key)}
                    </code>
                    {Boolean(f.is_beta) && (
                      <span className="rounded bg-[#9E6E2E]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8F6D40]">
                        BETA
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#77736C]">{String(f.description)}</p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[11px] text-[#77736C]">
                    Usage: {String(f.usage_count || 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => patchFlag(String(f.id), { isBeta: !f.is_beta })}
                    className="lux-btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    {f.is_beta ? 'Remove Beta' : 'Mark Beta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchFlag(String(f.id), { isEnabled: !f.is_enabled })}
                    className={`rounded-[7px] px-3 py-1 text-xs font-semibold ${
                      f.is_enabled
                        ? 'bg-[#3D6B4F] text-white'
                        : 'border border-[#E9E3D9] bg-[#F6F4EF] text-[#77736C]'
                    }`}
                  >
                    {f.is_enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E9E3D9] pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#77736C]">Allowed Plans:</span>
                  {plans.map((p) => {
                    const active = allowed.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          const next = active ? allowed.filter((x) => x !== p) : [...allowed, p];
                          patchFlag(String(f.id), { allowedPlans: next });
                        }}
                        className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                          active
                            ? 'border-[#A98555]/50 bg-[#EFECE5]/80 text-[#252525]'
                            : 'border-[#E9E3D9] bg-white text-[#77736C]'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-[#77736C]">Rollout: {String(f.rollout_percentage)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    value={Number(f.rollout_percentage || 100)}
                    onChange={(e) =>
                      patchFlag(String(f.id), { rolloutPercentage: Number(e.target.value) })
                    }
                    className="accent-[#A98555]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =======================================
// MODULE 11: AUDIT LOGS
// =======================================
export function AdminAuditLogsView({ notify }: { notify: NotifyFn }) {
  const [logs, setLogs] = useState<Array<Record<string, string>>>([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    apiRequest<{ logs: Array<Record<string, string>> }>(
      `/api/admin/audit-logs?q=${encodeURIComponent(q)}`
    )
      .then((res) => setLogs(res.logs))
      .catch((e) => notify('error', e instanceof Error ? e.message : 'Failed to load audit logs.'));
  }, [q, notify]);

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <FileSearch className="h-4 w-4 text-[#A98555]" />
          <h2 className="font-display text-sm font-bold text-[#252525]">
            Administrative Audit Trail ({logs.length})
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by admin, action, or target..."
            className="lux-input px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => window.open('/api/admin/audit-logs/export.csv', '_blank')}
            className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="lux-table-wrap">
        <table className="lux-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Administrator</th>
              <th>Role</th>
              <th>Action</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="text-[11px] text-[#77736C]">{l.created_at}</td>
                <td className="text-xs font-semibold text-[#252525]">{l.admin_email}</td>
                <td className="text-xs text-[#A98555]">{l.admin_role}</td>
                <td className="text-xs font-medium text-[#252525]">{l.action}</td>
                <td className="text-[11px] text-[#77736C]">
                  {l.target_type} {l.target_id ? `(${l.target_id})` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =======================================
// MODULE 12: SECURITY SETTINGS
// =======================================
export function AdminSecurityView({ notify }: { notify: NotifyFn }) {
  const [data, setData] = useState<{
    adminRow: { mfa_enabled: number; last_login_at: string };
    sessions: Array<{
      id: string;
      token_jti: string;
      user_agent: string;
      created_at: string;
      isCurrent: boolean;
    }>;
  } | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<NonNullable<typeof data>>('/api/admin/security');
      setData(res);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to load security settings.');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleMfa(next: boolean) {
    try {
      await apiRequest('/api/admin/security/mfa', {
        method: 'PATCH',
        body: JSON.stringify({ mfaEnabled: next }),
      });
      notify('success', next ? 'MFA enabled.' : 'MFA disabled.');
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to update MFA.');
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/security/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('success', 'Administrator password updated cleanly.');
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Could not update password.');
    }
  }

  async function revokeSession(jti: string) {
    try {
      await apiRequest(`/api/admin/security/sessions/${encodeURIComponent(jti)}`, {
        method: 'DELETE',
      });
      notify('success', 'Admin session revoked.');
      load();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Failed to revoke session.');
    }
  }

  if (!data) return <div className="lux-card h-64 animate-pulse" />;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <form onSubmit={changePassword} className="lux-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#A98555]" />
          <h3 className="font-display text-sm font-bold text-[#252525]">
            Administrator Security &amp; MFA
          </h3>
        </div>
        <label className="flex items-center justify-between rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] p-3 text-xs">
          <div>
            <div className="font-semibold text-[#252525]">Multi-Factor Authentication (MFA)</div>
            <div className="text-[#77736C]">Required 6-digit verification step on sign-in</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(data.adminRow.mfa_enabled)}
            onChange={(e) => toggleMfa(e.target.checked)}
            className="h-4 w-4 accent-[#A98555]"
          />
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="lux-input w-full px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">New Admin Password (10+ chars)</label>
          <input
            type="password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="lux-input w-full px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="lux-btn-primary px-4 py-2 text-xs">
          Update Admin Password
        </button>
      </form>

      <div className="lux-card space-y-3 p-5">
        <h3 className="font-display text-sm font-bold text-[#252525]">
          Active Admin Sessions ({data.sessions.length})
        </h3>
        <div className="space-y-2">
          {data.sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#252525]">
                  {s.user_agent || 'Admin Browser Session'}{' '}
                  {s.isCurrent && (
                    <span className="ml-1 rounded bg-[#3D6B4F]/15 px-1.5 py-0.5 text-[10px] text-[#3D6B4F]">
                      Current
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#77736C]">Started {s.created_at}</div>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => revokeSession(s.token_jti)}
                  className="lux-btn-secondary px-2.5 py-1 text-[11px] text-[#A34B45]"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
