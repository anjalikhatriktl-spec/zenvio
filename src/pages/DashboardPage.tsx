import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  FileEdit,
  Share2,
  TrendingUp,
  Plus,
  CalendarDays,
  ArrowUpRight,
  Activity,
  ShieldAlert,
  Eye,
  UserPlus,
  CheckSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { STATUS_META } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import type { NavSection, Platform, PostStatus } from '../types';

interface DashboardData {
  range: { startDate: string; endDate: string };
  stats: {
    totalPosts: number;
    scheduledPosts: number;
    publishedPosts: number;
    draftPosts: number;
    pendingApprovals: number;
    approvedPosts: number;
    totalSocialAccounts: number;
    totalReach: number;
    totalEngagement: number;
    followerGrowth: number;
    engagementRate: number;
    isSampleAnalytics: boolean;
    monthlyProgress: {
      completed: number;
      goal: number;
      percentage: number;
    };
  };
  weeklyPerformance: Array<{
    metric_date: string;
    reach: number;
    impressions: number;
    engagements: number;
  }>;
  engagementTrends: Array<{
    metric_date: string;
    reach: number;
    engagements: number;
  }>;
  platformDistribution: Array<{ platform: Platform; count: number }>;
  bestPerformingPlatforms: Array<{
    platform: Platform;
    reach: number;
    engagements: number;
    followersGained: number;
  }>;
  accountComparison: Array<{
    id: string;
    platform: Platform;
    account_name: string;
    handle: string;
    followers_count: number;
    connection_mode: string;
    planned_posts: number;
  }>;
  todaysScheduledPosts: Array<{
    id: string;
    title: string;
    platform: Platform;
    status: PostStatus;
    scheduled_time: string;
    account_handle: string | null;
  }>;
  upcomingPosts: Array<{
    id: string;
    title: string;
    platform: Platform;
    status: PostStatus;
    category: string;
    scheduled_date: string;
    scheduled_time: string;
    account_handle: string | null;
  }>;
  pendingTasks: Array<{
    id: string;
    title: string;
    assignee_name: string;
    due_date: string;
    priority: string;
    status: string;
  }>;
  recentActivity: Array<{
    id: string;
    actor_name: string;
    action: string;
    entity_type: string;
    entity_title: string;
    created_at: string;
  }>;
  topPerformingPosts: Array<{
    id: string;
    title: string;
    platform: Platform;
    status: PostStatus;
    sampleReach: number;
    sampleEngagement: number;
  }>;
}

export function DashboardPage({
  onNavigate,
  onQuickCreate,
}: {
  onNavigate: (section: NavSection) => void;
  onQuickCreate: () => void;
}) {
  const [range, setRange] = useState<'today' | '7d' | '30d' | '90d' | 'custom'>('30d');
  const [start, setStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [end, setEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom') {
        params.set('start', start);
        params.set('end', end);
      }
      const res = await apiRequest<DashboardData>(`/api/dashboard?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [range, start, end]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div key={idx} className="lux-card h-28 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-[12px] border border-[#A34B45]/40 bg-[#A34B45]/10 p-6 text-sm text-[#A34B45]">
        {error || 'Unable to load dashboard.'}
      </div>
    );
  }

  const { stats } = data;

  const primaryKpis = [
    { label: 'Total Posts', value: stats.totalPosts, sub: `${stats.publishedPosts} published`, icon: FileText },
    { label: 'Scheduled Posts', value: stats.scheduledPosts, sub: `${stats.approvedPosts} approved ready`, icon: Clock },
    { label: 'Pending Approvals', value: stats.pendingApprovals, sub: `${stats.draftPosts} drafts & ideas`, icon: ShieldAlert },
    {
      label: 'Total Engagement',
      value: stats.totalEngagement.toLocaleString(),
      sub: `${stats.engagementRate}% eng. rate ${stats.isSampleAnalytics ? '(Sample)' : ''}`,
      icon: TrendingUp,
    },
  ];

  const secondaryStats = [
    { label: 'Published', value: stats.publishedPosts, icon: CheckCircle2 },
    { label: 'Drafts & Ideas', value: stats.draftPosts, icon: FileEdit },
    { label: 'Social Channels', value: stats.totalSocialAccounts, icon: Share2 },
    { label: 'Reach', value: stats.totalReach.toLocaleString(), icon: Eye },
    { label: 'Follower Growth', value: `+${stats.followerGrowth.toLocaleString()}`, icon: UserPlus },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Command Toolbar + Date Filters */}
      <div className="lux-card flex flex-col justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#252525]">
              Content Command Center
            </h2>
            <p className="text-xs text-[#77736C]">
              Schedules, approvals, team tasks, and channel growth across your active workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigate('calendar')}
              className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <CalendarDays className="h-3.5 w-3.5 text-[#77736C]" />
              Calendar
            </button>
            <button
              onClick={onQuickCreate}
              className="lux-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2]" />
              Quick Create Post
            </button>
          </div>
        </div>

        {/* Date Range Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E9E3D9] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['today', 'Today'],
                ['7d', 'Last 7 Days'],
                ['30d', 'Last 30 Days'],
                ['90d', 'Last 90 Days'],
                ['custom', 'Custom Range'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`rounded-[7px] px-2.5 py-1 text-xs font-semibold transition ${
                  range === k
                    ? 'bg-[#A98555] text-white'
                    : 'bg-[#F6F4EF] text-[#77736C] hover:text-[#252525]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="lux-input px-2.5 py-1 text-xs"
              />
              <span className="text-xs text-[#77736C]">to</span>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="lux-input px-2.5 py-1 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* Compact Primary KPI Row + Operational Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {primaryKpis.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="lux-card flex flex-col justify-between p-4 transition hover:border-[#D8CFC0]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#77736C]">{card.label}</p>
                <Icon className="h-4 w-4 text-[#A98555] stroke-[1.6]" />
              </div>
              <div className="mt-2">
                <p className="tabular-nums font-display text-2xl font-bold leading-none text-[#252525]">
                  {card.value}
                </p>
                <p className="mt-1.5 text-[11px] text-[#77736C]">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="lux-card grid grid-cols-2 divide-x divide-[#E9E3D9] sm:grid-cols-5">
        {secondaryStats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[11px] text-[#77736C]">{s.label}</div>
                <div className="tabular-nums text-sm font-bold text-[#252525]">{s.value}</div>
              </div>
              <Icon className="h-3.5 w-3.5 text-[#77736C]" />
            </div>
          );
        })}
      </div>

      {/* Monthly Publishing Goal */}
      <div className="lux-card p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-[#252525]">Monthly Publishing Goal</h3>
            <p className="mt-0.5 text-xs text-[#77736C]">
              {stats.monthlyProgress.completed} of {stats.monthlyProgress.goal} scheduled or
              published posts toward your monthly target
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] px-2.5 py-1 text-xs font-semibold text-[#252525]">
            {stats.monthlyProgress.percentage}% Achieved
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EFECE5]">
          <div
            className="h-full rounded-full bg-[#A98555] transition-all duration-500"
            style={{ width: `${stats.monthlyProgress.percentage}%` }}
          />
        </div>
      </div>

      {/* Charts: Engagement Trends & Weekly Publishing / Platform Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lux-card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#252525]">
                  Engagement Trends & Weekly Publishing Overview
                </h3>
                {stats.isSampleAnalytics && (
                  <span className="rounded-md border border-[#E9E3D9] bg-[#F6F4EF] px-2 py-0.5 text-[10px] font-medium text-[#77736C]">
                    Sample Data
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#77736C]">
                Reach and engagement across selected date range
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A98555] hover:text-[#8F6D40]"
            >
              Analytics <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.engagementTrends.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-[10px] bg-[#F6F4EF] text-xs text-[#77736C]">
              No engagement telemetry yet for this workspace. Connect OAuth accounts to sync.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.engagementTrends}
                  margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="dashReach" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#A98555" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#A98555" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashEng" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3D6B4F" stopOpacity={0.16} />
                      <stop offset="100%" stopColor="#3D6B4F" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E3D9" vertical={false} />
                  <XAxis
                    dataKey="metric_date"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => String(v).slice(5)}
                    tick={{ fontSize: 11, fill: '#77736C' }}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#77736C' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '10px',
                      border: '1px solid #E9E3D9',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="reach" name="Reach" stroke="#A98555" strokeWidth={2} fill="url(#dashReach)" />
                  <Area type="monotone" dataKey="engagements" name="Engagements" stroke="#3D6B4F" strokeWidth={2} fill="url(#dashEng)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Best Performing Platforms */}
        <div className="lux-card p-6">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#252525]">Best Performing Platforms</h3>
            <p className="mt-0.5 text-xs text-[#77736C]">
              {data.bestPerformingPlatforms.length > 0
                ? 'Engagement volume by platform (Sample)'
                : 'Planned posts by platform'}
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={
                  data.bestPerformingPlatforms.length > 0
                    ? data.bestPerformingPlatforms
                    : data.platformDistribution
                }
                layout="vertical"
                margin={{ left: 4, right: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E3D9" horizontal={false} />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#77736C' }} />
                <YAxis
                  type="category"
                  dataKey="platform"
                  width={72}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#252525', fontWeight: 500 }}
                />
                <Tooltip
                  cursor={{ fill: '#F6F4EF' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E9E3D9',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey={data.bestPerformingPlatforms.length > 0 ? 'engagements' : 'count'}
                  name={data.bestPerformingPlatforms.length > 0 ? 'Engagements' : 'Posts'}
                  fill="#A98555"
                  barSize={15}
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Today's Scheduled + Upcoming Posts + Pending Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Today's Scheduled Posts */}
        <div className="lux-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#252525]">Today&apos;s Scheduled Posts</h3>
            <span className="rounded-md bg-[#EFECE5]/70 px-2 py-0.5 text-[11px] font-semibold text-[#252525]">
              {data.todaysScheduledPosts.length}
            </span>
          </div>
          <div className="space-y-2">
            {data.todaysScheduledPosts.length === 0 ? (
              <p className="rounded-[10px] bg-[#F6F4EF] p-4 text-center text-xs text-[#77736C]">
                No posts scheduled for today.
              </p>
            ) : (
              data.todaysScheduledPosts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlatformIcon platform={p.platform} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#252525]">{p.title}</div>
                      <div className="text-[11px] text-[#77736C]">Today at {p.scheduled_time}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-[#A98555]">{p.status}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Posts */}
        <div className="lux-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#252525]">Upcoming Posts</h3>
            <button
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-[#A98555] hover:text-[#8F6D40]"
            >
              Calendar →
            </button>
          </div>
          <div className="space-y-2">
            {data.upcomingPosts.slice(0, 4).map((post) => {
              const st = STATUS_META[post.status] || STATUS_META.Draft;
              return (
                <div
                  key={post.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlatformIcon platform={post.platform} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#252525]">
                        {post.title}
                      </div>
                      <div className="text-[11px] text-[#77736C]">
                        {post.scheduled_date} • {post.scheduled_time}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-[7px] border px-2 py-0.5 text-[10px] font-medium ${st.bg} ${st.text} ${st.border}`}
                  >
                    {post.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Tasks */}
        <div className="lux-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#252525]">Pending Team Tasks</h3>
            <button
              onClick={() => onNavigate('team')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A98555]"
            >
              <CheckSquare className="h-3.5 w-3.5" /> Manage
            </button>
          </div>
          <div className="space-y-2">
            {data.pendingTasks.length === 0 ? (
              <p className="rounded-[10px] bg-[#F6F4EF] p-4 text-center text-xs text-[#77736C]">
                No pending tasks.
              </p>
            ) : (
              data.pendingTasks.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
                >
                  <div className="font-semibold text-[#252525]">{t.title}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#77736C]">
                    <span>{t.assignee_name || 'Unassigned'}</span>
                    <span>
                      {t.priority} • {t.due_date || 'No due date'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Top Performing Posts, Account Comparison, Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Top Performing Posts */}
        <div className="lux-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#252525]">
            Top Performing Posts {stats.isSampleAnalytics ? '(Sample)' : ''}
          </h3>
          <div className="space-y-2">
            {data.topPerformingPosts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <PlatformIcon platform={p.platform} size="sm" />
                  <span className="truncate text-xs font-semibold text-[#252525]">{p.title}</span>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[#A98555]">
                  {p.sampleReach.toLocaleString()} reach
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Account Performance Comparison */}
        <div className="lux-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#252525]">
            Account Performance Comparison
          </h3>
          <div className="space-y-2">
            {data.accountComparison.slice(0, 5).map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <PlatformIcon platform={acc.platform} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#252525]">{acc.account_name}</div>
                    <div className="text-[10px] text-[#77736C]">
                      {acc.followers_count.toLocaleString()} followers • {acc.planned_posts} posts
                    </div>
                  </div>
                </div>
                <span className="rounded bg-[#EFECE5]/70 px-1.5 py-0.5 text-[10px] font-medium text-[#77736C]">
                  {acc.connection_mode === 'oauth_connected' ? 'Live' : 'Plan'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lux-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#252525]">Recent Activity</h3>
            <Activity className="h-4 w-4 text-[#77736C]" />
          </div>
          <div className="space-y-2">
            {data.recentActivity.slice(0, 5).map((a) => (
              <div
                key={a.id}
                className="flex items-start gap-2.5 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#A98555]" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#252525]">
                    {a.actor_name} • {a.action}
                  </div>
                  {a.entity_title && (
                    <div className="truncate text-[11px] text-[#77736C]">{a.entity_title}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
