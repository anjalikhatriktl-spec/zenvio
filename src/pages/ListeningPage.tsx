import { useCallback, useEffect, useState } from 'react';
import { Radio, Plus, Trash2, BellRing, Info, ThumbsUp, ThumbsDown, Minus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Platform } from '../types';

interface Monitor {
  id: string;
  keyword: string;
  kind: 'Brand' | 'Competitor' | 'Hashtag' | 'Keyword';
}

interface Mention {
  id: string;
  platform: Platform;
  author_handle: string;
  content: string;
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  is_alert: number;
  is_sample_data: number;
  mentioned_at: string;
}

export function ListeningPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [summary, setSummary] = useState({ total: 0, positive: 0, negative: 0, neutral: 0, alerts: 0 });
  const [coverageNotice, setCoverageNotice] = useState('');
  const [keyword, setKeyword] = useState('');
  const [kind, setKind] = useState<Monitor['kind']>('Brand');

  const loadListening = useCallback(async () => {
    try {
      const res = await apiRequest<{
        monitors: Monitor[];
        mentions: Mention[];
        summary: typeof summary;
        coverageNotice: string;
      }>('/api/listening');
      setMonitors(res.monitors);
      setMentions(res.mentions);
      setSummary(res.summary);
      setCoverageNotice(res.coverageNotice);
    } catch {
      notify('error', 'Failed to load Social Listening.');
    }
  }, [notify]);

  useEffect(() => {
    loadListening();
  }, [loadListening]);

  async function addMonitor(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim()) return;
    try {
      await apiRequest('/api/listening/monitors', {
        method: 'POST',
        body: JSON.stringify({ keyword: keyword.trim(), kind }),
      });
      setKeyword('');
      notify('success', `Monitoring "${keyword.trim()}"`);
      loadListening();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add monitor.');
    }
  }

  async function removeMonitor(id: string) {
    await apiRequest(`/api/listening/monitors/${id}`, { method: 'DELETE' });
    loadListening();
  }

  return (
    <div className="space-y-6">
      {coverageNotice && (
        <div className="lux-card flex items-start gap-2.5 p-4 text-xs text-[#64748B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3730A3]" />
          <span>{coverageNotice}</span>
        </div>
      )}

      {/* Sentiment KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total Mentions', val: summary.total, icon: Radio, color: 'text-[#3730A3]' },
          { label: 'Positive', val: summary.positive, icon: ThumbsUp, color: 'text-[#15803D]' },
          { label: 'Neutral', val: summary.neutral, icon: Minus, color: 'text-[#64748B]' },
          { label: 'Negative', val: summary.negative, icon: ThumbsDown, color: 'text-[#B91C1C]' },
          { label: 'Priority Alerts', val: summary.alerts, icon: BellRing, color: 'text-[#B45309]' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="lux-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#64748B]">{k.label}</span>
                <Icon className={`h-4 w-4 ${k.color}`} />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-[#0F172A]">{k.val}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Tracked Keywords & Competitors */}
        <div className="lux-card space-y-4 p-5 lg:col-span-4">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Tracked Keywords &amp; Brands
          </h3>
          <form onSubmit={addMonitor} className="space-y-2.5">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Brand, competitor, or #hashtag..."
              className="lux-input w-full px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as Monitor['kind'])}
                className="lux-input flex-1 px-3 py-2 text-xs"
              >
                <option value="Brand">Brand Name</option>
                <option value="Competitor">Competitor</option>
                <option value="Hashtag">Campaign Hashtag</option>
                <option value="Keyword">Industry Topic</option>
              </select>
              <button type="submit" className="lux-btn-primary inline-flex items-center gap-1 px-4 py-2 text-xs">
                <Plus className="h-3.5 w-3.5" /> Track
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {monitors.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0F172A]">{m.keyword}</div>
                  <div className="text-[10px] text-[#64748B]">{m.kind}</div>
                </div>
                <button
                  onClick={() => removeMonitor(m.id)}
                  className="text-[#64748B] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Mention Feed */}
        <div className="lux-card space-y-3 p-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Authorized Mentions Stream (Sample)
            </h3>
          </div>
          {mentions.map((m) => (
            <div
              key={m.id}
              className="rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <PlatformIcon platform={m.platform} size="sm" />
                  <span className="text-xs font-semibold text-[#0F172A]">{m.author_handle}</span>
                  {Boolean(m.is_alert) && (
                    <span className="rounded bg-[#B45309]/18 px-2 py-0.5 text-[10px] font-semibold text-[#312E81]">
                      Alert
                    </span>
                  )}
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    m.sentiment === 'Positive'
                      ? 'bg-[#15803D]/15 text-[#15803D]'
                      : m.sentiment === 'Negative'
                        ? 'bg-[#B91C1C]/15 text-[#B91C1C]'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {m.sentiment}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#0F172A]">{m.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
