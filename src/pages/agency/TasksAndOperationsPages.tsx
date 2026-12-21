import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Plus,
  Paperclip,
  Upload,
  Trash2,
  Grid,
  List,
  Download,
  Printer,
  BarChart3,
  AlertCircle,
  RotateCcw,
  UserCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Send,
  Search,
  Edit3,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { useAgency } from '../../context/AgencyContext';
import { zenvioApi } from '../../lib/zenvioApi';
import { PERMANENT_OWNER_EMAIL, ROLE_PERMISSION_PRESETS } from '../../data/agencySeed';
import { UserAvatar } from '../../components/UserAvatar';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { EmptyState, PageHeader, StatusBadge } from '../../components/ui/DesignSystem';
import { WorkflowAutomationPage } from './WorkflowAutomationPage';
import type {
  AgencyMediaAsset,
  AgencyNavId,
  AgencyTask,
  SocialChannel,
  TaskPriority,
  TaskStatus,
} from '../../types/agency';

const CHANNELS: SocialChannel[] = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'Twitter/X',
  'Threads',
  'Pinterest',
  'TikTok',
];

const TASK_STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Under Review', 'Completed'];
const TASK_PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

/* ============================================================================
 * 1. AGENCY DASHBOARD
 * ========================================================================== */
export function AgencyDashboardPage({
  onNavigate,
  onQuickCreatePost,
}: {
  onNavigate: (nav: AgencyNavId) => void;
  onQuickCreatePost: () => void;
}) {
  const {
    state,
    currentUser,
    accessibleClients,
    activeClient,
    setActiveClientId,
    enterClientPortal,
  } = useAgency();

  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | '90d'>('30d');
  const todayIso = new Date().toISOString().slice(0, 10);

  const allowedClientIds = new Set(accessibleClients.map((c) => c.id));
  const activeClientsList = accessibleClients.filter((c) => c.status === 'Active');
  const agencyProjects = state.projects.filter((p) => allowedClientIds.has(p.clientId));
  const agencyTasks = state.tasks.filter((t) => allowedClientIds.has(t.clientId));
  const pendingTasks = agencyTasks.filter((t) => t.status !== 'Completed');
  const overdueTasks = pendingTasks.filter((t) => t.dueDate && t.dueDate < todayIso);
  const scheduledPosts = state.posts.filter(
    (p) =>
      allowedClientIds.has(p.clientId) &&
      (p.status === 'Scheduled' || p.status === 'Ready to Publish' || p.status === 'Approved')
  );
  const pendingApprovals = state.posts.filter(
    (p) =>
      allowedClientIds.has(p.clientId) &&
      (p.status === 'Pending Approval' ||
        p.status === 'Internal Review' ||
        p.status === 'Changes Requested')
  );
  const monthlyRevenue = activeClientsList.reduce(
    (sum, c) => sum + (c.monthlyRetainer || 0),
    0
  );
  const recentInvoices = [...state.invoices]
    .filter((inv) => allowedClientIds.has(inv.clientId))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
    .slice(0, 4);

  const rangeDays = dateRange === 'today' ? 1 : dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + rangeDays);
  const maxDateIso = maxDate.toISOString().slice(0, 10);
  const upcomingContent = scheduledPosts
    .filter((p) => !p.scheduledDate || p.scheduledDate <= maxDateIso)
    .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''))
    .slice(0, 5);

  const clientPerfRows = activeClientsList.map((c) => {
    const cPosts = state.posts.filter((p) => p.clientId === c.id);
    const cScheduled = cPosts.filter((p) => p.status === 'Scheduled' || p.status === 'Ready to Publish').length;
    const cPending = cPosts.filter(
      (p) => p.status === 'Pending Approval' || p.status === 'Internal Review'
    ).length;
    const cOpenTasks = agencyTasks.filter((t) => t.clientId === c.id && t.status !== 'Completed').length;
    return {
      id: c.id,
      name: c.businessName,
      industry: c.industry,
      totalPosts: cPosts.length,
      scheduled: cScheduled,
      pending: cPending,
      openTasks: cOpenTasks,
      goal: c.monthlyPostGoal || 20,
    };
  });

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const taskDist = {
    'To Do': agencyTasks.filter((t) => t.status === 'To Do').length,
    'In Progress': agencyTasks.filter((t) => t.status === 'In Progress').length,
    'Under Review': agencyTasks.filter((t) => t.status === 'Under Review').length,
    Completed: agencyTasks.filter((t) => t.status === 'Completed').length,
  };
  const totalTasksCount = Math.max(1, agencyTasks.length);

  const upcomingDeadlines = [...pendingTasks]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const staffWorkload = state.team
    .filter((m) => m.role !== 'Client Viewer' && m.role !== 'Client')
    .map((m) => {
      const openCount = pendingTasks.filter((t) => t.assignedMemberId === m.id).length;
      const doneCount = agencyTasks.filter(
        (t) => t.assignedMemberId === m.id && t.status === 'Completed'
      ).length;
      return {
        id: m.id,
        name: m.fullName,
        role: m.role,
        clients: m.assignedClientIds.length,
        openCount,
        doneCount,
      };
    });

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`${todayFormatted} • ${activeClient.businessName}`}
        title={`Welcome back, ${currentUser.fullName.split(' ')[0]}`}
        subtitle="Operations command across client retainers, scheduled content, approvals, and delivery workload."
        actions={
          <>
            <select
              value={activeClient.id}
              onChange={(e) => setActiveClientId(e.target.value)}
              aria-label="Select active organization"
              className="lux-input w-auto py-1.5 text-xs font-medium"
            >
              {accessibleClients.map((c) => (
                <option key={c.id} value={c.id}>
                  Org: {c.businessName}
                </option>
              ))}
            </select>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'today' | '7d' | '30d' | '90d')}
              aria-label="Dashboard date range"
              className="lux-input w-auto py-1.5 text-xs"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Project
            </button>
            <button
              type="button"
              onClick={onQuickCreatePost}
              className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> New Post
            </button>
          </>
        }
      />

      {/* Compact Operational Metrics Strip */}
      <div className="lux-card grid grid-cols-2 divide-y divide-[#E2E8F0] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {[
          {
            label: 'Total Active Clients',
            value: activeClientsList.length,
            note: `${accessibleClients.length} total workspaces`,
          },
          {
            label: 'Content Scheduled',
            value: scheduledPosts.length,
            note: `${upcomingContent.length} in selected window`,
          },
          {
            label: 'Pending Approvals',
            value: pendingApprovals.length,
            note: 'Awaiting review or client sign-off',
          },
          {
            label: 'Overdue Tasks',
            value: overdueTasks.length,
            note: `${pendingTasks.length} total open tasks`,
          },
          {
            label: 'Monthly Retainers',
            value: `₹${monthlyRevenue.toLocaleString()}`,
            note: `${agencyProjects.length} active client projects`,
          },
        ].map((metric) => (
          <div key={metric.label} className="px-4 py-3">
            <div className="text-[11px] font-medium text-[#64748B]">{metric.label}</div>
            <div className="font-display mt-0.5 text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
              {metric.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B]">{metric.note}</div>
          </div>
        ))}
      </div>

      {/* Main Operations Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 8 Columns: Projects, Deadlines & Client Approvals */}
        <div className="space-y-5 lg:col-span-8">
          {/* Project Overview Table */}
          <div className="lux-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Project Overview
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                View all projects →
              </button>
            </div>
            {agencyProjects.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No active projects"
                  description="Create your first client project to track milestones and team deliverables."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Client</th>
                      <th>Lead</th>
                      <th>Progress</th>
                      <th>Due Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agencyProjects.slice(0, 5).map((p) => {
                      const client = state.clients.find((c) => c.id === p.clientId);
                      const lead = state.team.find((m) => m.id === p.leadMemberId);
                      const pTasks = state.tasks.filter((t) => t.projectId === p.id);
                      const done = pTasks.filter((t) => t.status === 'Completed').length;
                      const msDone = p.milestones.filter((m) => m.completed).length;
                      const pct = Math.round(
                        ((done + msDone) / Math.max(1, pTasks.length + p.milestones.length)) * 100
                      );
                      return (
                        <tr
                          key={p.id}
                          onClick={() => {
                            setActiveClientId(p.clientId);
                            onNavigate('projects');
                          }}
                          className="cursor-pointer"
                        >
                          <td className="font-medium text-[#0F172A]">{p.name}</td>
                          <td className="text-xs text-[#64748B]">{client?.businessName}</td>
                          <td className="text-xs text-[#64748B]">{lead?.fullName || 'Agency'}</td>
                          <td className="w-32">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F1F5F9]">
                                <div
                                  className="h-full rounded-full bg-[#3730A3]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                                {pct}%
                              </span>
                            </div>
                          </td>
                          <td className="text-xs text-[#64748B] tabular-nums">{p.dueDate}</td>
                          <td>
                            <StatusBadge label={p.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Client Performance Overview Table & Restrained Chart */}
          <div className="lux-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Client Performance Overview
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                Manage Clients →
              </button>
            </div>
            <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] md:grid-cols-12 md:divide-x md:divide-y-0">
              <div className="overflow-x-auto md:col-span-7">
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Scheduled</th>
                      <th>Pending</th>
                      <th>Open Tasks</th>
                      <th>Goal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientPerfRows.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setActiveClientId(row.id)}
                        className="cursor-pointer"
                      >
                        <td>
                          <div className="font-medium text-[#0F172A]">{row.name}</div>
                          <div className="text-[10.5px] text-[#64748B]">{row.industry}</div>
                        </td>
                        <td className="tabular-nums">{row.scheduled}</td>
                        <td className="tabular-nums">{row.pending}</td>
                        <td className="tabular-nums">{row.openTasks}</td>
                        <td className="tabular-nums text-[#64748B]">
                          {row.totalPosts}/{row.goal}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="h-44 p-3 md:col-span-5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clientPerfRows} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} tickFormatter={(v: string) => v.split(' ')[0]} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748B' }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="totalPosts" name="Posts" fill="#3730A3" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="openTasks" name="Open Tasks" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Upcoming Content & Upcoming Deadlines */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="lux-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Upcoming Content
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="text-xs font-medium text-[#3730A3] hover:underline"
                >
                  Calendar →
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {upcomingContent.length === 0 ? (
                  <p className="p-4 text-xs text-[#64748B]">No scheduled content in this date window.</p>
                ) : (
                  upcomingContent.map((post) => {
                    const client = state.clients.find((c) => c.id === post.clientId);
                    return (
                      <div key={post.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#0F172A]">{post.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {client?.businessName} • {post.platform} • {post.scheduledDate || 'Unscheduled'}
                          </div>
                        </div>
                        <StatusBadge label={post.status} />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lux-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Upcoming Deadlines
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-medium text-[#3730A3] hover:underline"
                >
                  Tasks →
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {upcomingDeadlines.length === 0 ? (
                  <p className="p-4 text-xs text-[#64748B]">No upcoming task deadlines.</p>
                ) : (
                  upcomingDeadlines.map((t) => {
                    const client = state.clients.find((c) => c.id === t.clientId);
                    const member = state.team.find((m) => m.id === t.assignedMemberId);
                    return (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#0F172A]">{t.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {client?.businessName} • {member?.fullName}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[11px] font-medium text-[#0F172A] tabular-nums">
                            {t.dueDate}
                          </div>
                          <div className="mt-0.5">
                            <StatusBadge label={t.priority} />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Pending Client Approvals */}
          <div className="lux-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Pending Client Approvals
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                Review Queue →
              </button>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {pendingApprovals.length === 0 ? (
                <p className="p-4 text-xs text-[#64748B]">All client content is reviewed.</p>
              ) : (
                pendingApprovals.slice(0, 4).map((post) => {
                  const client = state.clients.find((c) => c.id === post.clientId);
                  return (
                    <div key={post.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#0F172A]">{post.title}</div>
                        <div className="mt-0.5 text-[11px] text-[#64748B]">
                          {client?.businessName} • {post.platform}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusBadge label={post.status} />
                        <button
                          type="button"
                          onClick={() => enterClientPortal(post.clientId)}
                          className="rounded-[5px] border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                        >
                          Portal
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Recent Invoices */}
          {currentUser.permissions.manageFinance && (
            <div className="lux-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Recent Invoices (Sample Billing)
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('invoices')}
                  className="text-xs font-medium text-[#3730A3] hover:underline"
                >
                  All Invoices →
                </button>
              </div>
              {recentInvoices.length === 0 ? (
                <p className="p-4 text-xs text-[#64748B]">No client invoices recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Client</th>
                        <th>Due Date</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentInvoices.map((inv) => {
                        const c = state.clients.find((cl) => cl.id === inv.clientId);
                        return (
                          <tr key={inv.id}>
                            <td className="font-medium text-[#0F172A] tabular-nums">
                              {inv.invoiceNumber}
                            </td>
                            <td className="text-xs text-[#64748B]">
                              {c?.businessName || 'Client'}
                            </td>
                            <td className="text-xs text-[#64748B] tabular-nums">{inv.dueDate}</td>
                            <td className="text-xs font-medium text-[#0F172A] tabular-nums">
                              ₹{inv.totalAmount.toLocaleString()}
                            </td>
                            <td>
                              <StatusBadge label={inv.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 Columns: Task Distribution, Team Workload & Activity */}
        <div className="space-y-5 lg:col-span-4">
          {/* Task Status Distribution */}
          <div className="lux-card space-y-3 p-4">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Task Status Distribution
            </h3>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                className="bg-[#64748B]"
                style={{ width: `${(taskDist['To Do'] / totalTasksCount) * 100}%` }}
                title="To Do"
              />
              <div
                className="bg-[#3730A3]"
                style={{ width: `${(taskDist['In Progress'] / totalTasksCount) * 100}%` }}
                title="In Progress"
              />
              <div
                className="bg-[#3730A3]"
                style={{ width: `${(taskDist['Under Review'] / totalTasksCount) * 100}%` }}
                title="Under Review"
              />
              <div
                className="bg-[#15803D]"
                style={{ width: `${(taskDist.Completed / totalTasksCount) * 100}%` }}
                title="Completed"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['To Do', taskDist['To Do'], 'bg-[#64748B]'],
                  ['In Progress', taskDist['In Progress'], 'bg-[#3730A3]'],
                  ['Under Review', taskDist['Under Review'], 'bg-[#3730A3]'],
                  ['Completed', taskDist.Completed, 'bg-[#15803D]'],
                ] as const
              ).map(([label, count, dot]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <span className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                    <span className={`h-2 w-2 rounded-full ${dot}`} />
                    {label}
                  </span>
                  <strong className="font-semibold text-[#0F172A] tabular-nums">{count}</strong>
                </div>
              ))}
            </div>
          </div>

          {/* Team Workload */}
          <div className="lux-card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">Team Workload</h3>
              <button
                type="button"
                onClick={() => onNavigate('team')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                Team →
              </button>
            </div>
            <div className="space-y-2.5">
              {staffWorkload.slice(0, 5).map((member) => {
                const loadPct = Math.min(100, member.openCount * 28 + (member.clients > 0 ? 15 : 0));
                return (
                  <div key={member.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#0F172A]">
                        {member.name}{' '}
                        <span className="text-[10.5px] font-normal text-[#64748B]">
                          ({member.role})
                        </span>
                      </span>
                      <span className="text-[11px] text-[#64748B] tabular-nums">
                        {member.openCount} open • {member.clients} clients
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#0F172A]/75"
                        style={{ width: `${loadPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="lux-card space-y-3 p-4">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">Recent Activity</h3>
            <div className="space-y-2.5 text-xs">
              {state.activity.slice(0, 6).map((a) => (
                <div key={a.id} className="border-l-2 border-[#E2E8F0] pl-2.5">
                  <div className="text-[#0F172A]">
                    <strong className="font-medium">{a.actorName}</strong>{' '}
                    <span className="text-[#64748B]">{a.action}:</span>{' '}
                    <span className="font-medium text-[#3730A3]">{a.target}</span>
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">{a.createdAt}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. MODULE 7 — TASK MANAGEMENT & TEAM ACTIVITY TIMELINE
 * ========================================================================== */
export function TasksProjectsPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    isSuperAdminOwner,
    accessibleClients,
    activeClient,
    createTask,
    updateTaskStatus,
  } = useAgency();

  const canAssignTasks =
    isSuperAdminOwner ||
    currentUser.role === 'Super Admin' ||
    currentUser.role === 'Admin' ||
    currentUser.role === 'Account Manager';

  const [scope, setScope] = useState<'active-client' | 'all-clients'>('all-clients');
  const [statusFilter, setStatusFilter] = useState<'All' | TaskStatus>('All');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState(activeClient.id);
  const [assignedMemberId, setAssignedMemberId] = useState(state.team[0]?.id || currentUser.id);
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<AgencyTask['attachments']>([]);

  const visibleTasks = useMemo(() => {
    const allowedIds = new Set(accessibleClients.map((c) => c.id));
    return state.tasks.filter((t) => {
      if (!allowedIds.has(t.clientId)) return false;
      if (scope === 'active-client' && t.clientId !== activeClient.id) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      return true;
    });
  }, [state.tasks, accessibleClients, scope, activeClient.id, statusFilter]);

  function handleAttachmentSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setAttachments((prev) => [
      ...prev,
      ...files.map((f) => ({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
      })),
    ]);
  }

  function submitTask(e: React.FormEvent) {
    e.preventDefault();
    if (!canAssignTasks) {
      notify('error', 'Only Super Admin, Admins, or Account Managers can assign tasks.');
      return;
    }
    if (!title.trim()) {
      notify('error', 'Task name is required.');
      return;
    }
    createTask({
      title: title.trim(),
      clientId,
      assignedMemberId,
      priority,
      dueDate,
      description: description.trim(),
      status: 'To Do',
      attachments,
    });
    notify('success', `Task "${title.trim()}" assigned.`);
    setTitle('');
    setDescription('');
    setAttachments([]);
    setShowCreate(false);
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Tasks &amp; Agency Deliverables
          </h2>
          <p className="text-xs text-[#64748B]">
            Assign design, video editing, and content tasks across clients and track progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'active-client' | 'all-clients')}
            className="lux-input w-auto text-xs"
          >
            <option value="all-clients">All Accessible Clients</option>
            <option value="active-client">Only {activeClient.businessName}</option>
          </select>

          {canAssignTasks && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Assign Task
            </button>
          )}
        </div>
      </div>

      {showCreate && canAssignTasks && (
        <form onSubmit={submitTask} className="lux-card space-y-4 p-5">
          <div className="font-display text-sm font-bold text-[#0F172A]">Assign New Task</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Task Name *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Edit 30s Hindi Admission Reel"
                className="lux-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Client</label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="lux-input"
              >
                {accessibleClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.businessName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Assigned Member</label>
              <select
                value={assignedMemberId}
                onChange={(e) => setAssignedMemberId(e.target.value)}
                className="lux-input"
              >
                {state.team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="lux-input"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="lux-input"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Description / Brief</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Specifications, dimensions, brand instructions..."
                className="lux-input"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Attachments</label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A]">
                <Paperclip className="h-3.5 w-3.5 text-[#3730A3]" /> Attach Files
                <input type="file" multiple className="hidden" onChange={handleAttachmentSelect} />
              </label>
              {attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <span
                      key={att.id}
                      className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] text-[#64748B]"
                    >
                      {att.name} ({att.sizeLabel})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="lux-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="lux-btn-primary text-xs">
              Create &amp; Assign Task
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Tasks List */}
        <div className="lux-card space-y-4 p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', ...TASK_STATUSES] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  statusFilter === s
                    ? 'bg-[#0F172A] text-[#F8FAFC]'
                    : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {visibleTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                No tasks match this filter.
              </div>
            ) : (
              visibleTasks.map((t) => {
                const client = state.clients.find((c) => c.id === t.clientId);
                const member = state.team.find((m) => m.id === t.assignedMemberId);
                return (
                  <div key={t.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#0F172A]">{t.title}</span>
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A]">
                            {t.priority}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[#64748B]">
                          Client: <strong className="text-[#0F172A]">{client?.businessName || 'Client'}</strong> • Assignee:{' '}
                          <strong className="text-[#0F172A]">{member?.fullName || 'Team'}</strong> • Due: {t.dueDate}
                        </div>
                        {t.description && (
                          <p className="mt-2 text-xs text-[#64748B]">{t.description}</p>
                        )}
                        {t.attachments.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {t.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] text-[#64748B]"
                              >
                                <Paperclip className="h-3 w-3 text-[#3730A3]" /> {att.name} ({att.sizeLabel})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <select
                        value={t.status}
                        onChange={(e) => {
                          updateTaskStatus(t.id, e.target.value as TaskStatus);
                          notify('success', `Task moved to ${e.target.value}.`);
                        }}
                        className="lux-input w-auto text-xs font-semibold"
                      >
                        {TASK_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Team Activity Timeline */}
        <div className="lux-card space-y-3 p-5 lg:col-span-4">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            <Clock className="mr-1.5 inline h-4 w-4 text-[#3730A3]" />
            Team Activity Timeline
          </h3>
          <div className="space-y-3">
            {state.activity.slice(0, 14).map((act) => (
              <div key={act.id} className="relative border-l-2 border-[#E2E8F0] pl-3 text-xs">
                <div className="font-semibold text-[#0F172A]">
                  {act.actorName} <span className="font-normal text-[#64748B]">({act.actorRole})</span>
                </div>
                <div className="text-[#0F172A]">
                  {act.action}: <span className="text-[#3730A3]">{act.target}</span>
                </div>
                <div className="text-[10.5px] text-[#64748B]">{act.createdAt}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. CLIENT CAMPAIGNS PAGE
 * ========================================================================== */
export function ClientCampaignsPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const { activeClient, activeClientCampaigns, activeClientPosts, createCampaign, currentUser } =
    useAgency();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [status, setStatus] = useState<'Active' | 'Planned' | 'Completed'>('Active');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [budgetLabel, setBudgetLabel] = useState('');
  const [platforms, setPlatforms] = useState<SocialChannel[]>(['Instagram', 'Facebook']);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser.permissions.manageCampaigns) {
      notify('error', 'Your role does not have permission to manage campaigns.');
      return;
    }
    if (!name.trim()) {
      notify('error', 'Campaign name is required.');
      return;
    }
    createCampaign({
      clientId: activeClient.id,
      name: name.trim(),
      objective: objective.trim() || 'Lead Generation & Reach',
      status,
      startDate,
      endDate,
      platforms,
      budgetLabel: budgetLabel.trim() || 'Organic',
    });
    notify('success', `Campaign "${name.trim()}" created for ${activeClient.businessName}.`);
    setName('');
    setObjective('');
    setBudgetLabel('');
    setOpen(false);
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
            Campaigns • {activeClient.businessName}
          </div>
          <p className="text-xs text-[#64748B]">
            Client-isolated promotional and brand awareness campaigns.
          </p>
        </div>
        {currentUser.permissions.manageCampaigns && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Campaign
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={handleCreate} className="lux-card space-y-3 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Campaign Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Objective</label>
              <input value={objective} onChange={(e) => setObjective(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Budget</label>
              <input
                value={budgetLabel}
                onChange={(e) => setBudgetLabel(e.target.value)}
                placeholder="e.g. ₹25,000 / Organic"
                className="lux-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Planned' | 'Completed')}
                className="lux-input"
              >
                <option value="Active">Active</option>
                <option value="Planned">Planned</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">End Date</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="lux-input" />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CHANNELS.map((ch) => {
              const active = platforms.includes(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() =>
                    setPlatforms((prev) =>
                      prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]
                    )
                  }
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    active ? 'bg-[#0F172A] text-[#F8FAFC]' : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="lux-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="lux-btn-primary text-xs">
              Save Campaign
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {activeClientCampaigns.map((c) => {
          const linkedPosts = activeClientPosts.filter((p) => p.campaignId === c.id).length;
          return (
            <div key={c.id} className="lux-card space-y-2 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">{c.name}</h3>
                  <p className="text-xs text-[#64748B]">{c.objective}</p>
                </div>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                  {c.status}
                </span>
              </div>
              <div className="text-xs text-[#64748B]">
                {c.startDate} → {c.endDate} • Budget: <strong className="text-[#0F172A]">{c.budgetLabel}</strong>
              </div>
              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-xs">
                <span className="text-[#64748B]">{c.platforms.join(', ')}</span>
                <span className="font-semibold text-[#3730A3]">{linkedPosts} linked posts</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. CLIENT-ISOLATED MEDIA LIBRARY
 * ========================================================================== */
export function ClientMediaPage({
  onUseInPost,
  notify,
}: {
  onUseInPost: (asset: AgencyMediaAsset) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    activeClient,
    activeClientMedia,
    currentUser,
    uploadMediaFile,
    renameMediaAsset,
    deleteMediaAsset,
  } = useAgency();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [folderFilter, setFolderFilter] = useState('All');
  const [uploadFolder, setUploadFolder] = useState('Campaigns');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const folders = useMemo(() => {
    const set = new Set(activeClientMedia.map((m) => m.folder));
    return ['All', ...Array.from(set)];
  }, [activeClientMedia]);

  const filtered = activeClientMedia.filter((m) => {
    if (folderFilter !== 'All' && m.folder !== folderFilter) return false;
    if (searchQuery.trim() && !m.name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!currentUser.permissions.manageMedia) {
      notify('error', 'Your role does not have permission to upload media.');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadMediaFile(activeClient.id, file, uploadFolder);
      notify('success', `Uploaded ${file.name} to ${activeClient.businessName}'s library.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to upload file.');
    } finally {
      e.target.value = '';
    }
  }

  async function commitRename(id: string) {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      await renameMediaAsset(id, renameValue.trim());
      notify('success', `Renamed media asset to "${renameValue.trim()}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Rename failed.');
    } finally {
      setRenamingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
            Media Library • {activeClient.businessName}
          </div>
          <p className="text-xs text-[#64748B]">
            Client-specific brand creatives, reel assets, and campaign PDFs stored in the agency workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search media..."
              className="lux-input w-44 pl-8 text-xs"
            />
          </div>
          <select
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value)}
            className="lux-input w-auto text-xs"
          >
            <option value="Campaigns">Campaigns</option>
            <option value="Reels">Reels</option>
            <option value="Brand Kit">Brand Kit</option>
            <option value="Graphics">Graphics</option>
            <option value="Documents">Documents</option>
          </select>

          {currentUser.permissions.manageMedia && (
            <label className="lux-btn-primary inline-flex cursor-pointer items-center gap-1.5 text-xs">
              <Upload className="h-3.5 w-3.5" /> Upload Creative / PDF
              <input
                type="file"
                accept="image/*,video/*,.pdf,application/pdf"
                className="hidden"
                onChange={handleFileUpload}
              />
            </label>
          )}

          <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-[6px] p-1.5 ${viewMode === 'grid' ? 'bg-white text-[#0F172A]' : 'text-[#64748B]'}`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-[6px] p-1.5 ${viewMode === 'list' ? 'bg-white text-[#0F172A]' : 'text-[#64748B]'}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {folders.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFolderFilter(f)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              folderFilter === f
                ? 'bg-[#0F172A] text-[#F8FAFC]'
                : 'border border-[#E2E8F0] bg-white text-[#64748B]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((m) => (
            <div key={m.id} className="lux-card overflow-hidden">
              <div className="flex h-36 items-center justify-center bg-[#F1F5F9]/50">
                {m.kind === 'image' && m.url ? (
                  <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
                ) : m.kind === 'pdf' ? (
                  <div className="flex flex-col items-center gap-1 px-3 text-center text-xs font-semibold text-[#64748B]">
                    <FileText className="h-6 w-6 text-[#3730A3]" />
                    <span>PDF • {m.name}</span>
                  </div>
                ) : (
                  <div className="px-3 text-center text-xs font-semibold text-[#64748B]">
                    {m.kind.toUpperCase()} • {m.name}
                  </div>
                )}
              </div>
              <div className="space-y-2 p-3">
                {renamingId === m.id ? (
                  <div className="flex gap-1">
                    <input
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitRename(m.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="lux-input py-1 text-xs"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => void commitRename(m.id)}
                      className="lux-btn-primary px-2 py-1 text-[10px]"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="truncate text-xs font-bold text-[#0F172A]">{m.name}</div>
                )}
                <div className="text-[11px] text-[#64748B]">
                  {m.folder} • {m.sizeLabel}
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onUseInPost(m)}
                    className="lux-btn-secondary flex-1 py-1 text-[11px]"
                  >
                    Use in Post
                  </button>
                  {(m.downloadUrl || m.url) && (
                    <a
                      href={m.downloadUrl || m.url}
                      download={m.name}
                      title="Download asset"
                      className="rounded border border-[#E2E8F0] p-1.5 text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {currentUser.permissions.manageMedia && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(m.id);
                          setRenameValue(m.name);
                        }}
                        title="Rename asset"
                        className="rounded border border-[#E2E8F0] p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteMediaAsset(m.id);
                          notify('info', `Removed ${m.name}.`);
                        }}
                        className="rounded border border-[#E2E8F0] p-1.5 text-[#B91C1C] hover:bg-[#F8FAFC]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="lux-card lux-table-wrap p-4">
          <table className="lux-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Folder</th>
                <th>Type</th>
                <th>Uploaded By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => (
                <tr key={m.id}>
                  <td className="font-semibold text-[#0F172A]">{m.name}</td>
                  <td className="text-xs text-[#64748B]">{m.folder}</td>
                  <td className="text-xs text-[#64748B]">{m.kind} ({m.sizeLabel})</td>
                  <td className="text-xs text-[#64748B]">{m.uploadedBy}</td>
                  <td>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onUseInPost(m)}
                        className="text-xs font-semibold text-[#3730A3] hover:underline"
                      >
                        Use in Post
                      </button>
                      {(m.downloadUrl || m.url) && (
                        <a
                          href={m.downloadUrl || m.url}
                          download={m.name}
                          className="text-xs font-medium text-[#0F172A] hover:underline"
                        >
                          Download
                        </a>
                      )}
                      {currentUser.permissions.manageMedia && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(m.id);
                              setRenameValue(m.name);
                              setViewMode('grid');
                            }}
                            className="text-xs text-[#64748B] hover:underline"
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMediaAsset(m.id)}
                            className="text-xs text-[#B91C1C] hover:underline"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. MODULE 8 — CLIENT-SPECIFIC REPORTS & ANALYTICS
 * ========================================================================== */
export function ClientAnalyticsReportsPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const { state, accessibleClients, activeClient, activeClientCampaigns, getAnalyticsForClient } =
    useAgency();
  const analytics = getAnalyticsForClient(activeClient.id);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [reportTab, setReportTab] = useState<'client' | 'projects' | 'productivity'>('client');
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | '90d'>('30d');
  const [liveStatus, setLiveStatus] = useState<{
    liveMetricsAvailable: boolean;
    statusMessage: string;
    connectedAccountsCount: number;
    planningAccountsCount: number;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    zenvioApi<{
      liveMetricsAvailable: boolean;
      statusMessage: string;
      connectedAccountsCount: number;
      planningAccountsCount: number;
    }>(`/analytics/${encodeURIComponent(activeClient.id)}?range=${dateRange}`)
      .then((res) => {
        if (mounted) setLiveStatus(res);
      })
      .catch(() => {
        if (mounted) setLiveStatus(null);
      });
    return () => {
      mounted = false;
    };
  }, [activeClient.id, dateRange]);

  const projectRows = useMemo(() => {
    const allowed = new Set(accessibleClients.map((c) => c.id));
    return state.projects
      .filter((p) => allowed.has(p.clientId))
      .map((p) => {
        const client = state.clients.find((c) => c.id === p.clientId);
        const tasks = state.tasks.filter((t) => t.projectId === p.id);
        const doneTasks = tasks.filter((t) => t.status === 'Completed').length;
        const doneMs = p.milestones.filter((m) => m.completed).length;
        const pct = Math.round(
          ((doneTasks + doneMs) / Math.max(1, tasks.length + p.milestones.length)) * 100
        );
        return {
          id: p.id,
          name: p.name,
          clientName: client?.businessName || 'Client',
          status: p.status,
          tasksSummary: `${doneTasks}/${tasks.length}`,
          milestonesSummary: `${doneMs}/${p.milestones.length}`,
          pct,
          dueDate: p.dueDate,
        };
      });
  }, [state.projects, state.clients, state.tasks, accessibleClients]);

  const employeeStats = useMemo(() => {
    return state.team
      .filter((m) => m.role !== 'Client Viewer')
      .map((m) => {
        const assignedTasks = state.tasks.filter((t) => t.assignedMemberId === m.id);
        const completed = assignedTasks.filter((t) => t.status === 'Completed').length;
        const postsCreated = state.posts.filter((p) => p.assignedMemberId === m.id).length;
        return {
          id: m.id,
          name: m.fullName,
          role: m.role,
          assigned: assignedTasks.length,
          completed,
          open: assignedTasks.length - completed,
          postsCreated,
        };
      });
  }, [state.team, state.tasks, state.posts]);

  function exportCsv() {
    const lines = [
      `Client,${activeClient.businessName}`,
      `Data Mode,Sample Prototype Data`,
      `Posts Published,${analytics.postsPublished}`,
      `Total Reach,${analytics.totalReach}`,
      `Engagement,${analytics.engagement}`,
      `Follower Growth,${analytics.followerGrowth}`,
      `Monthly Content Completion,${analytics.monthlyCompletionPct}%`,
      '',
      'Platform,Reach,Engagement,Posts',
      ...analytics.platformBreakdown.map((p) => `${p.platform},${p.reach},${p.engagement},${p.posts}`),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.businessName.toLowerCase().replace(/\s+/g, '-')}-analytics-sample.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Downloaded client analytics CSV.');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B45309]/40 bg-[#F8FAFC] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#0F172A]">
          <AlertCircle className="h-4 w-4 text-[#B45309]" />
          <span>
            <strong>
              {liveStatus?.liveMetricsAvailable
                ? 'Live Platform Analytics Active:'
                : 'Sample Benchmark Metrics (Official OAuth Disconnected):'}
            </strong>{' '}
            {liveStatus?.statusMessage ||
              `Displaying client sample metrics for ${activeClient.businessName} until real Meta / YouTube / LinkedIn OAuth tokens are connected.`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as 'today' | '7d' | '30d' | '90d')}
            aria-label="Analytics date range"
            className="lux-input bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#3730A3]" />
            {previewOpen ? 'Hide Report Preview' : 'Preview Client Report'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Download CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-[8px] border border-[#E2E8F0] bg-white p-0.5 text-xs">
          {(
            [
              ['client', 'Client Performance'],
              ['projects', 'Project Reports'],
              ['productivity', 'Employee Productivity'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setReportTab(id)}
              className={`rounded-[6px] px-3 py-1.5 font-semibold ${
                reportTab === id ? 'bg-[#EEF2FF] text-[#0F172A]' : 'text-[#64748B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {reportTab === 'projects' && (
        <div className="lux-card lux-table-wrap space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Agency Project Progress Report (Workspace Prototype Data)
            </h3>
            <button type="button" onClick={() => window.print()} className="lux-btn-secondary text-xs">
              <Printer className="mr-1 inline h-3.5 w-3.5" /> Export PDF
            </button>
          </div>
          <table className="lux-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Client</th>
                <th>Status</th>
                <th>Tasks Done</th>
                <th>Milestones</th>
                <th>Completion</th>
                <th>Due Date</th>
              </tr>
            </thead>
            <tbody>
              {projectRows.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold text-[#0F172A]">{r.name}</td>
                  <td className="text-xs">{r.clientName}</td>
                  <td className="text-xs">{r.status}</td>
                  <td className="text-xs">{r.tasksSummary}</td>
                  <td className="text-xs">{r.milestonesSummary}</td>
                  <td className="text-xs font-bold text-[#3730A3]">{r.pct}%</td>
                  <td className="text-xs text-[#64748B]">{r.dueDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reportTab === 'productivity' && (
        <div className="space-y-5">
          <div className="lux-card p-5">
            <h3 className="font-display mb-3 text-sm font-bold text-[#0F172A]">
              Team Deliverable &amp; Content Volume (Sample / Workspace Data)
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={employeeStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="postsCreated" name="Posts Assigned" fill="#3730A3" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="assigned" name="Tasks Assigned" fill="#0F172A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lux-card lux-table-wrap p-4">
            <table className="lux-table">
              <thead>
                <tr>
                  <th>Team Member</th>
                  <th>Role</th>
                  <th>Tasks Assigned</th>
                  <th>Completed</th>
                  <th>Open</th>
                  <th>Posts Produced</th>
                </tr>
              </thead>
              <tbody>
                {employeeStats.map((e) => (
                  <tr key={e.id}>
                    <td className="font-semibold text-[#0F172A]">{e.name}</td>
                    <td className="text-xs text-[#64748B]">{e.role}</td>
                    <td className="text-xs">{e.assigned}</td>
                    <td className="text-xs font-semibold text-[#15803D]">{e.completed}</td>
                    <td className="text-xs">{e.open}</td>
                    <td className="text-xs font-bold text-[#3730A3]">{e.postsCreated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reportTab === 'client' && (
      <>
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        {[
          { label: 'Posts Published', value: analytics.postsPublished },
          { label: 'Total Reach', value: analytics.totalReach.toLocaleString() },
          { label: 'Engagement', value: analytics.engagement.toLocaleString() },
          { label: 'Follower Growth', value: `+${analytics.followerGrowth}` },
          { label: 'Monthly Completion', value: `${analytics.monthlyCompletionPct}%` },
        ].map((k) => (
          <div key={k.label} className="lux-card p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              {k.label} (Sample)
            </div>
            <div className="font-display mt-1 text-2xl font-bold text-[#0F172A]">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lux-card p-5">
          <h3 className="font-display mb-3 text-sm font-bold text-[#0F172A]">
            Weekly Reach &amp; Engagement (Sample Data)
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="reach" stroke="#3730A3" fill="#F1F5F9" strokeWidth={2} />
                <Area type="monotone" dataKey="engagement" stroke="#0F172A" fill="#0F172A22" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lux-card p-5">
          <h3 className="font-display mb-3 text-sm font-bold text-[#0F172A]">
            Platform Performance (Sample Data)
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.platformBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="platform" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="reach" fill="#3730A3" radius={[4, 4, 0, 0]} />
                <Bar dataKey="engagement" fill="#0F172A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Best Performing & Campaign Summary */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lux-card space-y-3 p-5">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Best Performing Content (Sample)
          </h3>
          <div className="lux-table-wrap">
            <table className="lux-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Platform</th>
                  <th>Reach</th>
                  <th>Eng. Rate</th>
                </tr>
              </thead>
              <tbody>
                {analytics.bestPosts.map((bp, i) => (
                  <tr key={i}>
                    <td className="font-semibold text-[#0F172A]">{bp.title}</td>
                    <td className="text-xs text-[#64748B]">{bp.platform}</td>
                    <td className="text-xs font-medium text-[#0F172A]">{bp.reach.toLocaleString()}</td>
                    <td className="text-xs font-semibold text-[#15803D]">{bp.engagementRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lux-card space-y-3 p-5">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Campaign Performance ({activeClient.businessName})
          </h3>
          <div className="space-y-2">
            {activeClientCampaigns.map((c) => (
              <div key={c.id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-[#0F172A]">{c.name}</strong>
                  <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold">
                    {c.status}
                  </span>
                </div>
                <div className="mt-1 text-[#64748B]">
                  {c.objective} • {c.budgetLabel}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {previewOpen && (
        <div className="lux-card space-y-4 border-2 border-[#3730A3]/40 p-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                Client Monthly Performance Report Preview (Sample Data)
              </div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {activeClient.businessName} — Executive Summary
              </h3>
            </div>
            <button type="button" onClick={() => window.print()} className="lux-btn-primary text-xs">
              Print / Save PDF
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#64748B]">
            Prepared for <strong className="text-[#0F172A]">{activeClient.contactPerson}</strong> ({activeClient.email}). This month {activeClient.businessName} achieved{' '}
            <strong className="text-[#0F172A]">{analytics.totalReach.toLocaleString()}</strong> total reach across{' '}
            <strong className="text-[#0F172A]">{analytics.postsPublished}</strong> published posts with{' '}
            <strong className="text-[#0F172A]">+{analytics.followerGrowth}</strong> follower growth and{' '}
            <strong className="text-[#0F172A]">{analytics.monthlyCompletionPct}%</strong> calendar completion.
          </p>
        </div>
      )}
      </>
      )}
    </div>
  );
}

/* ============================================================================
 * 6. WORKSPACE & PROFILE SETTINGS + RBAC PREVIEW SWITCHER
 * ========================================================================== */
export function AgencySettingsPage({
  defaultTab,
  notify,
}: {
  defaultTab: 'workspace' | 'profile' | 'automation';
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    isSuperAdminOwner,
    updateOwnerOrMemberProfile,
    updateWorkspaceSettings,
    switchMemberSession,
    resetDemoWorkspace,
  } = useAgency();

  const [tab, setTab] = useState<'workspace' | 'integrations' | 'automation' | 'profile' | 'rbac-preview'>(
    defaultTab
  );
  const [agencyName, setAgencyName] = useState(state.workspaceSettings.agencyName);
  const [agencyTagline, setAgencyTagline] = useState(state.workspaceSettings.agencyTagline);
  const [timezone, setTimezone] = useState(state.workspaceSettings.defaultTimezone);

  const [fullName, setFullName] = useState(currentUser.fullName);
  const [jobTitle, setJobTitle] = useState(currentUser.jobTitle);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl);

  const [infraStatus, setInfraStatus] = useState<{
    database?: { activeDriver: string; mongoAtlasConnected: boolean; mongoDatabaseName?: string };
    storage?: { activeDriver: string; cloudReady: boolean; configuredProvider: string };
    ai?: { configured: boolean; model: string };
    firebase?: {
      connected: boolean;
      status: string;
      source: string;
      projectId: string;
      storageBucket: string;
      hasServiceAccount: boolean;
      clientEmailMasked: string;
      googleSignInReady: boolean;
      webConfig?: { apiKey?: string; authDomain?: string; projectId?: string; storageBucket?: string; appId?: string };
      lastVerifiedAt: string;
      lastError: string;
    };
    render?: {
      connected: boolean;
      status: string;
      source: string;
      hasApiKey: boolean;
      apiKeyMasked: string;
      ownerName: string;
      ownerEmail: string;
      services: Array<{
        id: string;
        name: string;
        type: string;
        url: string;
        suspended: string;
        repo: string;
        updatedAt: string;
      }>;
      lastVerifiedAt: string;
      lastError: string;
    };
  } | null>(null);
  const [fbProjectId, setFbProjectId] = useState('');
  const [fbBucket, setFbBucket] = useState('');
  const [fbApiKey, setFbApiKey] = useState('');
  const [fbAuthDomain, setFbAuthDomain] = useState('');
  const [fbAppId, setFbAppId] = useState('');
  const [fbServiceAccountJson, setFbServiceAccountJson] = useState('');
  const [fbBusy, setFbBusy] = useState(false);

  const [renderApiKey, setRenderApiKey] = useState('');
  const [renderBusy, setRenderBusy] = useState(false);
  const [selectedRenderServiceId, setSelectedRenderServiceId] = useState('');
  const [renderDeploys, setRenderDeploys] = useState<
    Array<{ id: string; status: string; trigger: string; createdAt: string; finishedAt: string; commitMessage: string }>
  >([]);

  async function loadInfraStatus() {
    try {
      const res = await zenvioApi<typeof infraStatus>('/integrations/status');
      setInfraStatus(res);
      if (res?.firebase) {
        setFbProjectId(res.firebase.projectId || '');
        setFbBucket(res.firebase.storageBucket || '');
        setFbApiKey(res.firebase.webConfig?.apiKey || '');
        setFbAuthDomain(res.firebase.webConfig?.authDomain || '');
        setFbAppId(res.firebase.webConfig?.appId || '');
      }
    } catch {
      // ignore initial settings load errors
    }
  }

  useEffect(() => {
    void loadInfraStatus();
  }, []);

  async function handleConnectFirebase(e: React.FormEvent) {
    e.preventDefault();
    if (!fbServiceAccountJson.trim()) {
      notify('error', 'Paste your Firebase Service Account JSON to verify the connection.');
      return;
    }
    setFbBusy(true);
    try {
      const res = await zenvioApi<{ ok: boolean; firebase: NonNullable<typeof infraStatus>['firebase'] }>(
        '/integrations/firebase/connect',
        {
          method: 'POST',
          body: JSON.stringify({
            projectId: fbProjectId.trim(),
            storageBucket: fbBucket.trim(),
            serviceAccountJson: fbServiceAccountJson.trim(),
            webConfig: {
              apiKey: fbApiKey.trim(),
              authDomain: fbAuthDomain.trim(),
              projectId: fbProjectId.trim(),
              storageBucket: fbBucket.trim(),
              appId: fbAppId.trim(),
            },
          }),
        }
      );
      setFbServiceAccountJson('');
      setInfraStatus((prev) => (prev ? { ...prev, firebase: res.firebase } : prev));
      notify('success', `Verified and connected Firebase project "${res.firebase?.projectId}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Firebase verification failed.');
      await loadInfraStatus();
    } finally {
      setFbBusy(false);
    }
  }

  async function handleTestFirebase() {
    setFbBusy(true);
    try {
      const res = await zenvioApi<{ ok: boolean; message: string; status: NonNullable<typeof infraStatus>['firebase'] }>(
        '/integrations/firebase/test',
        { method: 'POST' }
      );
      setInfraStatus((prev) => (prev ? { ...prev, firebase: res.status } : prev));
      notify(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Firebase connection test failed.');
      await loadInfraStatus();
    } finally {
      setFbBusy(false);
    }
  }

  async function handleDisconnectFirebase() {
    setFbBusy(true);
    try {
      await zenvioApi('/integrations/firebase/disconnect', { method: 'POST' });
      setFbServiceAccountJson('');
      await loadInfraStatus();
      notify('info', 'Firebase integration disconnected and encrypted credentials cleared.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to disconnect Firebase.');
    } finally {
      setFbBusy(false);
    }
  }

  async function handleConnectRender(e: React.FormEvent) {
    e.preventDefault();
    if (!renderApiKey.trim()) {
      notify('error', 'Enter your Render API key (rnd_...) to verify your account.');
      return;
    }
    setRenderBusy(true);
    try {
      const res = await zenvioApi<{ ok: boolean; render: NonNullable<typeof infraStatus>['render'] }>(
        '/integrations/render/connect',
        {
          method: 'POST',
          body: JSON.stringify({ apiKey: renderApiKey.trim() }),
        }
      );
      setRenderApiKey('');
      setInfraStatus((prev) => (prev ? { ...prev, render: res.render } : prev));
      notify('success', `Verified Render account "${res.render?.ownerName || 'Workspace'}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Render verification failed.');
      await loadInfraStatus();
    } finally {
      setRenderBusy(false);
    }
  }

  async function handleTestRender() {
    setRenderBusy(true);
    try {
      const res = await zenvioApi<{ ok: boolean; message: string; status: NonNullable<typeof infraStatus>['render'] }>(
        '/integrations/render/test',
        { method: 'POST' }
      );
      setInfraStatus((prev) => (prev ? { ...prev, render: res.status } : prev));
      notify(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Render connection test failed.');
      await loadInfraStatus();
    } finally {
      setRenderBusy(false);
    }
  }

  async function handleLoadRenderDeploys(serviceId: string) {
    setSelectedRenderServiceId(serviceId);
    setRenderBusy(true);
    try {
      const res = await zenvioApi<{
        ok: boolean;
        deploys: Array<{ id: string; status: string; trigger: string; createdAt: string; finishedAt: string; commitMessage: string }>;
      }>(`/integrations/render/services/${encodeURIComponent(serviceId)}/deploys`);
      setRenderDeploys(res.deploys || []);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load Render deployments.');
    } finally {
      setRenderBusy(false);
    }
  }

  async function handleTriggerRenderDeploy(serviceId: string) {
    setRenderBusy(true);
    try {
      const res = await zenvioApi<{ ok: boolean; deploy: { id: string; status: string } }>(
        '/integrations/render/deploy',
        {
          method: 'POST',
          body: JSON.stringify({ serviceId }),
        }
      );
      notify('success', `Render deployment triggered (${res.deploy.id} • ${res.deploy.status}).`);
      await handleLoadRenderDeploys(serviceId);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to trigger Render deployment.');
    } finally {
      setRenderBusy(false);
    }
  }

  async function handleDisconnectRender() {
    setRenderBusy(true);
    try {
      await zenvioApi('/integrations/render/disconnect', { method: 'POST' });
      setRenderApiKey('');
      setRenderDeploys([]);
      setSelectedRenderServiceId('');
      await loadInfraStatus();
      notify('info', 'Render integration disconnected and encrypted API key cleared.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to disconnect Render.');
    } finally {
      setRenderBusy(false);
    }
  }

  function saveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    updateWorkspaceSettings({ agencyName, agencyTagline, defaultTimezone: timezone });
    notify('success', 'Agency workspace settings saved locally.');
  }

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    updateOwnerOrMemberProfile({ fullName, jobTitle, avatarUrl });
    notify('success', 'Profile updated.');
  }

  function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setAvatarUrl(String(reader.result || ''));
    reader.readAsDataURL(f);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`Permanent Owner: ${PERMANENT_OWNER_EMAIL}`}
        title="Workspace Settings"
        subtitle="Configure agency details, integration readiness, workflow automations, profile settings, and role preview."
        actions={
          <div className="flex flex-wrap rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
            {(
              [
                ['workspace', 'General & APIs'],
                ['integrations', 'Integrations'],
                ['automation', 'Workflow Automation'],
                ['profile', 'My Profile'],
                ['rbac-preview', 'Role Switcher & Reset'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-[5px] px-3 py-1.5 font-medium ${
                  tab === id ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'workspace' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form onSubmit={saveWorkspace} className="lux-card space-y-4 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">Agency Workspace Configuration</h3>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Agency Name</label>
              <input value={agencyName} onChange={(e) => setAgencyName(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Tagline</label>
              <input value={agencyTagline} onChange={(e) => setAgencyTagline(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Default Timezone</label>
              <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="lux-input" />
            </div>
            <button type="submit" className="lux-btn-primary text-xs">
              Save Workspace Settings
            </button>
          </form>

          <div className="lux-card space-y-3 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Live Infrastructure &amp; Integration Status
            </h3>
            <p className="text-xs text-[#64748B]">
              Real-time server adapter status. Configure optional connectors inside the{' '}
              <button
                type="button"
                onClick={() => setTab('integrations')}
                className="font-semibold text-[#3730A3] hover:underline"
              >
                Integrations
              </button>{' '}
              tab.
            </p>
            <div className="space-y-2 text-xs">
              {[
                {
                  name: 'Database (MongoDB Atlas / Mongoose)',
                  status: infraStatus?.database?.mongoAtlasConnected
                    ? `Connected (${infraStatus.database.mongoDatabaseName || 'zenvio'})`
                    : 'SQLite Fallback Active',
                  ok: Boolean(infraStatus?.database?.mongoAtlasConnected),
                },
                {
                  name: 'AI Studio (Google Gemini)',
                  status: infraStatus?.ai?.configured
                    ? `Connected (${infraStatus.ai.model})`
                    : 'Local Template Fallback',
                  ok: Boolean(infraStatus?.ai?.configured),
                },
                {
                  name: 'Firebase (Storage & Google OAuth Bridge)',
                  status: infraStatus?.firebase?.connected
                    ? `Connected (${infraStatus.firebase.projectId})`
                    : 'Disconnected',
                  ok: Boolean(infraStatus?.firebase?.connected),
                },
                {
                  name: 'Render Cloud Hosting',
                  status: infraStatus?.render?.connected
                    ? `Connected (${infraStatus.render.services.length} services)`
                    : 'Blueprint Ready (render.yaml)',
                  ok: Boolean(infraStatus?.render?.connected),
                },
                {
                  name: 'Media Storage Adapter',
                  status: infraStatus?.storage?.cloudReady
                    ? `Cloud (${infraStatus.storage.configuredProvider})`
                    : infraStatus?.firebase?.connected && infraStatus?.firebase?.storageBucket
                      ? `Firebase Storage (${infraStatus.firebase.storageBucket})`
                      : 'Local Disk (/uploads)',
                  ok: Boolean(infraStatus?.storage?.cloudReady || (infraStatus?.firebase?.connected && infraStatus?.firebase?.storageBucket)),
                },
              ].map((conn) => (
                <div
                  key={conn.name}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                >
                  <span className="font-semibold text-[#0F172A]">{conn.name}</span>
                  <StatusBadge label={conn.status} tone={conn.ok ? 'success' : 'neutral'} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form onSubmit={(e) => void handleConnectFirebase(e)} className="lux-card space-y-4 p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Firebase Integration (Auth Bridge &amp; Storage)
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Connect your Firebase project with server-side Admin SDK verification. Service account keys are AES-256-GCM encrypted at rest and never exposed to the browser.
                </p>
              </div>
              <StatusBadge
                label={
                  infraStatus?.firebase?.connected
                    ? 'Connected (Verified)'
                    : infraStatus?.firebase?.status === 'error'
                      ? 'Verification Failed'
                      : 'Disconnected'
                }
                tone={
                  infraStatus?.firebase?.connected
                    ? 'success'
                    : infraStatus?.firebase?.status === 'error'
                      ? 'error'
                      : 'neutral'
                }
              />
            </div>

            {infraStatus?.firebase?.lastError && !infraStatus.firebase.connected && (
              <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                {infraStatus.firebase.lastError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Firebase Project ID
                </label>
                <input
                  value={fbProjectId}
                  onChange={(e) => setFbProjectId(e.target.value)}
                  placeholder="my-zenvio-project"
                  className="lux-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Firebase Storage Bucket
                </label>
                <input
                  value={fbBucket}
                  onChange={(e) => setFbBucket(e.target.value)}
                  placeholder="my-zenvio-project.appspot.com"
                  className="lux-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Web API Key (for Google Sign-In)
                </label>
                <input
                  value={fbApiKey}
                  onChange={(e) => setFbApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="lux-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Auth Domain (Optional)
                </label>
                <input
                  value={fbAuthDomain}
                  onChange={(e) => setFbAuthDomain(e.target.value)}
                  placeholder="my-zenvio-project.firebaseapp.com"
                  className="lux-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Firebase Web App ID (Optional)
                </label>
                <input
                  value={fbAppId}
                  onChange={(e) => setFbAppId(e.target.value)}
                  placeholder="1:1234567890:web:abcdef..."
                  className="lux-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Service Account JSON (Server-Side Admin SDK Only)
                </label>
                <textarea
                  rows={5}
                  value={fbServiceAccountJson}
                  onChange={(e) => setFbServiceAccountJson(e.target.value)}
                  placeholder={
                    infraStatus?.firebase?.hasServiceAccount
                      ? `Encrypted service account stored (${infraStatus.firebase.clientEmailMasked}). Paste new JSON only to replace it.`
                      : '{"type":"service_account","project_id":"...","private_key":"...","client_email":"..."}'
                  }
                  className="lux-input font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="submit"
                disabled={fbBusy}
                className="lux-btn-primary text-xs"
              >
                {fbBusy ? 'Verifying...' : 'Connect & Verify Firebase'}
              </button>
              <button
                type="button"
                disabled={fbBusy}
                onClick={() => void handleTestFirebase()}
                className="lux-btn-secondary text-xs"
              >
                Test Connection
              </button>
              {infraStatus?.firebase?.connected && (
                <button
                  type="button"
                  disabled={fbBusy}
                  onClick={() => void handleDisconnectFirebase()}
                  className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  Disconnect Firebase
                </button>
              )}
            </div>
          </form>

          <div className="lux-card space-y-3 p-5 lg:col-span-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Connected Stack Summary
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                  <span>MongoDB Atlas</span>
                  <StatusBadge
                    label={infraStatus?.database?.mongoAtlasConnected ? 'Connected' : 'SQLite Mode'}
                    tone={infraStatus?.database?.mongoAtlasConnected ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">
                  Primary agency database (`{infraStatus?.database?.mongoDatabaseName || 'zenvio'}`)
                </div>
              </div>

              <div className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                  <span>Firebase Project</span>
                  <StatusBadge
                    label={infraStatus?.firebase?.connected ? 'Verified' : 'Disconnected'}
                    tone={infraStatus?.firebase?.connected ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-1 space-y-0.5 text-[11px] text-[#64748B]">
                  <div>Project ID: {infraStatus?.firebase?.projectId || 'Not configured'}</div>
                  <div>Service Account: {infraStatus?.firebase?.clientEmailMasked || 'None'}</div>
                  <div>Google OAuth Bridge: {infraStatus?.firebase?.googleSignInReady ? 'Ready' : 'Needs Web API Key'}</div>
                  {infraStatus?.firebase?.lastVerifiedAt && (
                    <div>Last Verified: {infraStatus.firebase.lastVerifiedAt}</div>
                  )}
                </div>
              </div>

              <div className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                  <span>Google Gemini AI</span>
                  <StatusBadge
                    label={infraStatus?.ai?.configured ? 'Connected' : 'Fallback'}
                    tone={infraStatus?.ai?.configured ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">
                  Model: {infraStatus?.ai?.model || 'gemini-3.5-flash-lite'}
                </div>
              </div>

              <div className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                  <span>Render Cloud</span>
                  <StatusBadge
                    label={infraStatus?.render?.connected ? 'Connected' : 'Disconnected'}
                    tone={infraStatus?.render?.connected ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-1 space-y-0.5 text-[11px] text-[#64748B]">
                  <div>Owner: {infraStatus?.render?.ownerName || 'Not connected'}</div>
                  <div>Services: {infraStatus?.render?.services?.length ?? 0}</div>
                  <div>Blueprint: render.yaml (Node 22 + Express + Vite)</div>
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handleConnectRender(e)} className="lux-card space-y-4 p-5 lg:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Render Cloud Hosting &amp; Deployments (api.render.com/v1)
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Connect your Render API key to inspect services, check live backend URLs, and trigger deployments. API keys are AES-256-GCM encrypted server-side.
                </p>
              </div>
              <StatusBadge
                label={
                  infraStatus?.render?.connected
                    ? 'Connected (Verified)'
                    : infraStatus?.render?.status === 'error'
                      ? 'Verification Failed'
                      : 'Disconnected'
                }
                tone={
                  infraStatus?.render?.connected
                    ? 'success'
                    : infraStatus?.render?.status === 'error'
                      ? 'error'
                      : 'neutral'
                }
              />
            </div>

            {infraStatus?.render?.lastError && !infraStatus.render.connected && (
              <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                {infraStatus.render.lastError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Render API Key (Server-Side Only)
                </label>
                <input
                  type="password"
                  value={renderApiKey}
                  onChange={(e) => setRenderApiKey(e.target.value)}
                  placeholder={
                    infraStatus?.render?.hasApiKey
                      ? `Encrypted key stored (${infraStatus.render.apiKeyMasked}). Enter new key only to replace.`
                      : 'rnd_...'
                  }
                  className="lux-input font-mono text-xs"
                />
              </div>
              <div className="flex flex-wrap items-end gap-2 sm:col-span-5">
                <button type="submit" disabled={renderBusy} className="lux-btn-primary text-xs">
                  {renderBusy ? 'Verifying...' : 'Connect & Verify Render'}
                </button>
                <button
                  type="button"
                  disabled={renderBusy}
                  onClick={() => void handleTestRender()}
                  className="lux-btn-secondary text-xs"
                >
                  Test Connection
                </button>
                {infraStatus?.render?.connected && (
                  <button
                    type="button"
                    disabled={renderBusy}
                    onClick={() => void handleDisconnectRender()}
                    className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </div>

            {infraStatus?.render?.connected && (
              <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
                <div className="text-xs font-semibold text-[#0F172A]">
                  Render Services ({infraStatus.render.services.length})
                </div>
                {infraStatus.render.services.length === 0 ? (
                  <div className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#64748B]">
                    No services found on this Render account yet. Deploy `anjalikhatriktl-spec/zenvio` using `render.yaml` in your Render Dashboard, then click Test Connection.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {infraStatus.render.services.map((svc) => (
                      <div key={svc.id} className="flex flex-col justify-between gap-2 rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                        <div>
                          <div className="flex items-center justify-between gap-2 font-semibold text-[#0F172A]">
                            <span>{svc.name}</span>
                            <StatusBadge
                              label={svc.suspended === 'suspended' ? 'Suspended' : svc.type}
                              tone={svc.suspended === 'suspended' ? 'warning' : 'success'}
                            />
                          </div>
                          {svc.url && (
                            <a
                              href={svc.url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 block truncate text-[11px] font-medium text-[#3730A3] hover:underline"
                            >
                              {svc.url}
                            </a>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={renderBusy}
                            onClick={() => void handleTriggerRenderDeploy(svc.id)}
                            className="lux-btn-primary px-2.5 py-1 text-[11px]"
                          >
                            Deploy Service
                          </button>
                          <button
                            type="button"
                            disabled={renderBusy}
                            onClick={() => void handleLoadRenderDeploys(svc.id)}
                            className="lux-btn-secondary px-2.5 py-1 text-[11px]"
                          >
                            View Deploys
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedRenderServiceId && renderDeploys.length > 0 && (
                  <div className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Recent Deploys ({selectedRenderServiceId})
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {renderDeploys.map((dep) => (
                        <div key={dep.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5">
                          <span className="font-mono text-[11px] text-[#0F172A]">{dep.id}</span>
                          <span className="text-[11px] text-[#64748B]">{dep.commitMessage || dep.trigger}</span>
                          <StatusBadge
                            label={dep.status}
                            tone={dep.status === 'live' ? 'success' : dep.status.includes('fail') ? 'error' : 'neutral'}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className="lux-card max-w-2xl space-y-4 p-5">
          <div className="flex items-center gap-4">
            <UserAvatar fullName={fullName} avatarUrl={avatarUrl} size="lg" />
            <div>
              <div className="text-sm font-bold text-[#0F172A]">{currentUser.fullName}</div>
              <div className="text-xs text-[#64748B]">
                {currentUser.email} • {currentUser.role}
                {isSuperAdminOwner && ' (Permanent Platform Owner)'}
              </div>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#3730A3] hover:underline">
                <Upload className="h-3.5 w-3.5" /> Change Photo
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="lux-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Job Title</label>
              <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} className="lux-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                Account Email {currentUser.isPermanentOwner ? '(Permanent Owner Locked)' : ''}
              </label>
              <input value={currentUser.email} disabled className="lux-input bg-[#F1F5F9]/40" />
            </div>
          </div>

          <button type="submit" className="lux-btn-primary text-xs">
            Update Profile
          </button>
        </form>
      )}

      {tab === 'automation' && <WorkflowAutomationPage notify={notify} />}

      {tab === 'rbac-preview' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="lux-card space-y-3 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              <UserCheck className="mr-1.5 inline h-4 w-4 text-[#3730A3]" />
              Preview App as Team Member / Role
            </h3>
            <p className="text-xs text-[#64748B]">
              Verify that only Anjali Khatri sees the Super Admin Portal and team members only see assigned clients.
            </p>
            <div className="space-y-2">
              {state.team.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      {m.fullName} {m.isPermanentOwner && '★'}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {m.role} • {m.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={currentUser.id === m.id}
                    onClick={() => {
                      switchMemberSession(m.id);
                      notify('info', `Switched active view to ${m.fullName} (${m.role}).`);
                    }}
                    className={`rounded px-2.5 py-1 font-semibold ${
                      currentUser.id === m.id
                        ? 'bg-[#0F172A] text-[#F8FAFC]'
                        : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#3730A3]'
                    }`}
                  >
                    {currentUser.id === m.id ? 'Current' : 'Switch'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lux-card space-y-3 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              <RotateCcw className="mr-1.5 inline h-4 w-4 text-[#B91C1C]" />
              Local Prototype Persistence
            </h3>
            <p className="text-xs leading-relaxed text-[#64748B]">
              All clients, team members, permissions, posts, AI scripts, media assets, and tasks are persisted locally in browser storage with zero external backend dependencies.
            </p>
            <button
              type="button"
              onClick={() => {
                resetDemoWorkspace();
                notify('info', 'Workspace reset to clean seed data with Anjali Khatri as permanent owner.');
              }}
              className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs text-[#B91C1C]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Local Demo Data
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 7. PROTOTYPE LOGIN SCREEN (FRONTEND-ONLY AUTH READY FOR REAL AUTH LATER)
 * ========================================================================== */
export function AgencyAuthScreen({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const { state, signInDemo, inviteTeamMember, accessibleClients } = useAgency();
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState(PERMANENT_OWNER_EMAIL);
  const [password, setPassword] = useState('••••••••••••');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);
    const res = signInDemo(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Sign-in failed.');
      return;
    }
    notify('success', 'Signed in to ZENVIO.');
  }

  function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!signupName.trim() || !signupEmail.trim() || signupPassword.length < 8) {
      setError('Enter your full name, valid email, and an 8+ character password.');
      return;
    }
    if (signupPassword !== signupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    if (signupEmail.trim().toLowerCase() === PERMANENT_OWNER_EMAIL) {
      setError('This email belongs to the permanent Super Admin owner.');
      return;
    }
    const created = inviteTeamMember({
      fullName: signupName.trim(),
      email: signupEmail.trim(),
      avatarUrl: '',
      role: 'Content Creator',
      jobTitle: 'Team Collaborator',
      assignedClientIds: accessibleClients.slice(0, 1).map((c) => c.id),
      permissions: { ...ROLE_PERMISSION_PRESETS['Content Creator'] },
    });
    if (!created.ok) {
      setError(created.error || 'Could not register account.');
      return;
    }
    notify('success', 'Account request registered in local ZENVIO workspace. You can now sign in.');
    setEmail(signupEmail.trim());
    setAuthTab('login');
  }

  function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!recoveryEmail.trim()) {
      setError('Enter your registered email address.');
      return;
    }
    notify('info', `Password reset instructions prepared for ${recoveryEmail.trim()} (frontend prototype mode).`);
    setAuthTab('login');
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-4 text-[#0F172A]">
      <div className="lux-card w-full max-w-md space-y-5 p-7">
        <div className="space-y-2 border-b border-[#E2E8F0] pb-4">
          <ZenvioLogo size="lg" showTagline />
          <p className="text-xs text-[#64748B]">
            Your All-in-One Agency Management &amp; Social Media Workspace.
          </p>
        </div>

        <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
          {(
            [
              ['login', 'Sign In'],
              ['signup', 'Create Account'],
              ['forgot', 'Reset Password'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setError('');
                setAuthTab(id);
              }}
              className={`flex-1 rounded-[6px] px-2.5 py-1.5 font-semibold transition ${
                authTab === id ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div>
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {authTab === 'login'
              ? 'Welcome back to ZENVIO'
              : authTab === 'signup'
                ? 'Create your ZENVIO account'
                : 'Recover workspace access'}
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {authTab === 'login'
              ? 'Sign in with the permanent Super Admin account or an invited team member email.'
              : authTab === 'signup'
                ? 'Register a new team collaborator profile inside this local workspace.'
                : 'Enter your account email to trigger a prototype password reset.'}
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-[#B91C1C]/40 bg-[#F8FAFC] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {authTab === 'login' && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#64748B]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="lux-input pl-9"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#64748B]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="lux-input pr-9 pl-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-2.5 right-3 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="lux-btn-primary flex w-full items-center justify-center gap-2 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Signing in to ZENVIO...' : 'Sign In to ZENVIO'}
            </button>
          </form>
        )}

        {authTab === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Full Name</label>
              <input
                type="text"
                value={signupName}
                onChange={(e) => setSignupName(e.target.value)}
                placeholder="Aarohi Sharma"
                className="lux-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Work Email</label>
              <input
                type="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="name@zenvio.agency"
                className="lux-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Password</label>
                <input
                  type="password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="8+ chars"
                  className="lux-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Confirm</label>
                <input
                  type="password"
                  value={signupConfirm}
                  onChange={(e) => setSignupConfirm(e.target.value)}
                  placeholder="Repeat"
                  className="lux-input"
                />
              </div>
            </div>
            <button type="submit" className="lux-btn-primary flex w-full items-center justify-center gap-2 text-xs">
              Create ZENVIO Account
            </button>
          </form>
        )}

        {authTab === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Registered Email</label>
              <input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="you@zenvio.agency"
                className="lux-input"
              />
            </div>
            <button type="submit" className="lux-btn-primary w-full text-xs">
              Send Reset Instructions
            </button>
          </form>
        )}

        <div className="border-t border-[#E2E8F0] pt-3">
          <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
            ZENVIO Frontend Prototype Quick Sign-In
          </div>
          <div className="flex flex-wrap gap-1.5">
            {state.team
              .filter((m) => m.invitationStatus === 'Accepted' || m.invitationStatus === 'Pending')
              .slice(0, 4)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    signInDemo(m.email);
                    notify('success', `Signed in to ZENVIO as ${m.fullName} (${m.role}).`);
                  }}
                  className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#3730A3]"
                >
                  {m.fullName} ({m.role})
                </button>
              ))}
          </div>
        </div>
      </div>

      <footer className="mt-5 text-center text-[11px] text-[#64748B]">
        <span className="font-display font-bold tracking-[0.16em] text-[#0F172A]">ZENVIO</span> • One
        Platform. Total Control.
      </footer>
    </div>
  );
}
