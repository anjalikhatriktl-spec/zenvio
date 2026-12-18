import { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  Heart,
  MessageCircle,
  Share2,
  TrendingUp,
  UserPlus,
  Info,
  BarChart3,
  Download,
  Printer,
  Bookmark,
  MousePointerClick,
  PlayCircle,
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
  Legend,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { PLATFORMS, STATUS_META } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Platform, PostStatus } from '../types';

interface AnalyticsResponse {
  isSampleData: boolean;
  dataNotice: string;
  range: { startDate: string; endDate: string };
  totals: {
    reach: number;
    impressions: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    clicks: number;
    videoViews: number;
    profileVisits: number;
    watchTimeMins: number;
    followersGained: number;
    engagementRate: number;
  };
  series: Array<Record<string, number | string>>;
  platformBreakdown: Array<{
    platform: Platform;
    reach: number;
    impressions: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    clicks: number;
    videoViews: number;
    profileVisits: number;
    watchTimeMins: number;
    followersGained: number;
  }>;
  categoryPerformance: Array<{ category: string; postCount: number }>;
  topPosts: Array<{
    id: string;
    title: string;
    platform: Platform;
    status: PostStatus;
    category: string;
    sampleReach: number;
    sampleEngagementRate: number;
  }>;
}

export function AnalyticsPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const [platform, setPlatform] = useState<string>('All');
  const [start, setStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [end, setEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range, platform });
      if (range === 'custom') {
        params.set('start', start);
        params.set('end', end);
      }
      const res = await apiRequest<AnalyticsResponse>(`/api/analytics?${params.toString()}`);
      setData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [range, platform, start, end, notify]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  function exportCsv() {
    const params = new URLSearchParams({ range });
    if (range === 'custom') {
      params.set('start', start);
      params.set('end', end);
    }
    window.open(`/api/analytics/export.csv?${params.toString()}`, '_blank');
  }

  function exportPdfPrint() {
    window.print();
  }

  const totals = data?.totals;

  return (
    <div className="space-y-6">
      {data && (
        <div className="lux-card flex items-start justify-between gap-3 border-[#B45309]/35 bg-[#FDF9F2] p-4 text-xs text-[#0F172A]">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3730A3]" />
            <div>
              <span className="font-semibold">
                {data.isSampleData
                  ? 'Sample / Demo Analytics Dataset Active'
                  : 'No External Analytics Synced'}
              </span>
              <p className="mt-0.5 text-[#64748B]">{data.dataNotice}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-[#3730A3]" /> CSV
            </button>
            <button
              type="button"
              onClick={exportPdfPrint}
              className="lux-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="lux-card flex flex-col justify-between gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['7d', 'Last 7 Days'],
              ['30d', 'Last 30 Days'],
              ['90d', 'Last 90 Days'],
              ['custom', 'Custom Date Range'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
                range === key
                  ? 'bg-[#3730A3] text-white'
                  : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {range === 'custom' && (
            <>
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="lux-input px-3 py-1.5 text-xs" />
              <span className="text-xs text-[#64748B]">to</span>
              <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="lux-input px-3 py-1.5 text-xs" />
            </>
          )}
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="lux-input px-3 py-1.5 text-xs font-medium"
          >
            <option value="All">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !totals ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="lux-card h-24 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Comprehensive Cross-Platform KPIs */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Reach', val: totals.reach.toLocaleString(), icon: Eye },
              { label: 'Impressions', val: totals.impressions.toLocaleString(), icon: BarChart3 },
              { label: 'Engagement Rate', val: `${totals.engagementRate}%`, icon: TrendingUp },
              { label: 'Likes / Reactions', val: totals.likes.toLocaleString(), icon: Heart },
              { label: 'Comments', val: totals.comments.toLocaleString(), icon: MessageCircle },
              { label: 'Shares', val: totals.shares.toLocaleString(), icon: Share2 },
              { label: 'Saves (IG)', val: totals.saves.toLocaleString(), icon: Bookmark },
              { label: 'Link Clicks (LI)', val: totals.clicks.toLocaleString(), icon: MousePointerClick },
              { label: 'Video / Reel Views', val: totals.videoViews.toLocaleString(), icon: PlayCircle },
              { label: 'Followers Growth', val: `+${totals.followersGained.toLocaleString()}`, icon: UserPlus },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.label} className="lux-card p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#64748B]">{m.label}</span>
                    <Icon className="h-3.5 w-3.5 text-[#3730A3]" />
                  </div>
                  <div className="mt-2 font-display text-xl font-bold tracking-tight text-[#0F172A]">
                    {m.val}
                  </div>
                  {data.isSampleData && (
                    <span className="mt-1 inline-block text-[10px] text-[#64748B]">Sample metric</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="lux-card p-6">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Audience Reach &amp; Impressions {data.isSampleData ? '(Sample)' : ''}
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">Daily reach vs total impressions</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.series} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tickFormatter={(v) => String(v).slice(5)} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#64748B' }} />
                    <Area type="monotone" dataKey="impressions" name="Impressions" stroke="#89867F" strokeWidth={1.75} fill="#89867F" fillOpacity={0.12} />
                    <Area type="monotone" dataKey="reach" name="Reach" stroke="#3730A3" strokeWidth={2} fill="#3730A3" fillOpacity={0.18} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lux-card p-6">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Platform-wise Performance {data.isSampleData ? '(Sample)' : ''}
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">Reach, likes, and video views per network</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.platformBreakdown} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="platform" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip cursor={{ fill: '#F8FAFC' }} contentStyle={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#64748B' }} />
                    <Bar dataKey="reach" name="Reach" fill="#3730A3" barSize={16} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="videoViews" name="Video Views" fill="#3730A3" barSize={16} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="likes" name="Likes" fill="#15803D" barSize={16} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Platform Metrics Breakdown Table */}
          <div className="lux-card p-6">
            <h3 className="mb-4 text-sm font-semibold text-[#0F172A]">
              Platform-Specific Metric Matrix {data.isSampleData ? '(Sample)' : ''}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2 pr-3">Platform</th>
                    <th className="py-2 pr-3 text-right">Reach</th>
                    <th className="py-2 pr-3 text-right">Impressions</th>
                    <th className="py-2 pr-3 text-right">Likes</th>
                    <th className="py-2 pr-3 text-right">Saves</th>
                    <th className="py-2 pr-3 text-right">Clicks</th>
                    <th className="py-2 pr-3 text-right">Video Views</th>
                    <th className="py-2 text-right">Watch Time (m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.platformBreakdown.map((row) => (
                    <tr key={row.platform} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A]">{row.platform}</td>
                      <td className="py-2.5 pr-3 text-right">{row.reach.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right">{row.impressions.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right">{row.likes.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right">{row.saves.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right">{row.clicks.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right">{row.videoViews.toLocaleString()}</td>
                      <td className="py-2.5 text-right">{row.watchTimeMins.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top & Category Posts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lux-card p-6 lg:col-span-2">
              <h3 className="mb-4 text-sm font-semibold text-[#0F172A]">
                Top Workspace Posts {data.isSampleData ? '(Sample Benchmarks)' : ''}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                      <th className="py-2 pr-3">Post</th>
                      <th className="py-2 pr-3">Platform</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Reach</th>
                      <th className="py-2 text-right">Eng. Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.topPosts.map((p) => {
                      const st = STATUS_META[p.status] || STATUS_META.Draft;
                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-semibold text-[#0F172A]">{p.title}</td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1.5">
                              <PlatformIcon platform={p.platform} size="sm" /> {p.platform}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-medium ${st.bg} ${st.text} ${st.border}`}>
                              {p.status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-semibold">{p.sampleReach.toLocaleString()}</td>
                          <td className="py-2.5 text-right font-semibold text-[#15803D]">{p.sampleEngagementRate}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lux-card p-6">
              <h3 className="mb-4 text-sm font-semibold text-[#0F172A]">Content Category Mix</h3>
              <div className="space-y-2.5">
                {data.categoryPerformance.map((c) => (
                  <div key={c.category} className="flex items-center justify-between rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
                    <span className="font-medium text-[#0F172A]">{c.category}</span>
                    <span className="font-semibold text-[#3730A3]">{c.postCount} posts</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
