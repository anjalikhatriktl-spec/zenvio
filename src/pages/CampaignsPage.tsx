import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2, Calendar, DollarSign, Users, TrendingUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Campaign } from '../types';

const OBJECTIVES = [
  'Brand Awareness',
  'Engagement',
  'Website Traffic',
  'Lead Generation',
  'Sales',
  'Followers Growth',
];

export function CampaignsPage({
  canManage,
  notify,
}: {
  canManage: boolean;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('Brand Awareness');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [budget, setBudget] = useState(2500);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ campaigns: Campaign[] }>('/api/campaigns');
      setCampaigns(res.campaigns);
    } catch {
      notify('error', 'Failed to load campaigns.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await apiRequest('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          objective,
          description: description.trim(),
          startDate,
          endDate,
          budget: Number(budget) || 0,
        }),
      });
      setName('');
      setDescription('');
      notify('success', 'Campaign created.');
      loadCampaigns();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create campaign.');
    }
  }

  async function updateStatus(c: Campaign, status: Campaign['status']) {
    await apiRequest(`/api/campaigns/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    notify('success', `Campaign marked ${status}`);
    loadCampaigns();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    await apiRequest(`/api/campaigns/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    notify('success', 'Campaign deleted.');
    loadCampaigns();
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <form onSubmit={handleCreate} className="lux-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#3730A3]" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">Create Marketing Campaign</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Campaign Name"
              className="lux-input px-3 py-2 text-sm sm:col-span-2"
            />
            <select
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="lux-input px-3 py-2 text-sm"
            >
              {OBJECTIVES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              placeholder="Budget ($)"
              className="lux-input px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Campaign brief & deliverables..."
              className="lux-input px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="lux-input px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="lux-input px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Launch Campaign Plan
          </button>
        </form>
      )}

      {loading ? (
        <div className="lux-card h-36 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {campaigns.map((c) => (
            <div key={c.id} className="lux-card space-y-4 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10px] font-semibold text-[#3730A3]">
                    {c.objective}
                  </span>
                  <h4 className="mt-1.5 font-display text-base font-bold text-[#0F172A]">{c.name}</h4>
                  <p className="mt-0.5 text-xs text-[#64748B]">{c.description}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    disabled={!canManage}
                    value={c.status}
                    onChange={(e) => updateStatus(c, e.target.value as Campaign['status'])}
                    className="lux-input px-2 py-1 text-xs font-semibold"
                  >
                    {['Planned', 'Active', 'Paused', 'Completed'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {canManage && (
                    <button onClick={() => setDeleteTarget(c)} className="p-1.5 text-[#64748B] hover:text-[#B91C1C]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {c.start_date} → {c.end_date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <DollarSign className="h-3.5 w-3.5" /> ${c.budget.toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {c.post_count} linked posts
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-xs">
                <div>
                  <div className="text-[10px] text-[#64748B]">Reach</div>
                  <div className="font-bold text-[#0F172A]">{c.reach_metric.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Engagement</div>
                  <div className="font-bold text-[#0F172A]">{c.engagement_metric.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Clicks</div>
                  <div className="font-bold text-[#0F172A]">{c.clicks_metric.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Leads</div>
                  <div className="font-bold text-[#15803D]">{c.leads_metric.toLocaleString()}</div>
                </div>
              </div>

              {Boolean(c.is_sample_metrics) && (
                <div className="flex items-center gap-1.5 text-[10px] text-[#64748B]">
                  <TrendingUp className="h-3 w-3 text-[#3730A3]" /> Sample campaign benchmark metrics
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Campaign?"
        description={`Remove "${deleteTarget?.name}" from this workspace? Linked posts will remain intact.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
