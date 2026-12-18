import { useCallback, useEffect, useState } from 'react';
import { Compass, Sparkles, CalendarPlus, Save, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';
import type { AIResult, Platform } from '../types';

interface EditablePlanItem {
  dayOffset: number;
  title: string;
  platform: Platform;
  category: string;
  format: string;
  caption: string;
  hashtags: string[];
}

export function StrategyPage({
  workspaceName,
  workspaceIndustry,
  onSavedToCalendar,
  notify,
}: {
  workspaceName: string;
  workspaceIndustry: string;
  onSavedToCalendar: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [brandVoice, setBrandVoice] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [pillarsText, setPillarsText] = useState('');
  const [competitorsText, setCompetitorsText] = useState('');

  // AI 30-day generator
  const [goal, setGoal] = useState('Build authority & inbound leads');
  const [frequencyPerWeek, setFrequencyPerWeek] = useState(4);
  const [tone, setTone] = useState<'Professional' | 'Friendly' | 'Educational' | 'Promotional'>('Professional');
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>(['Instagram', 'LinkedIn']);
  const [generating, setGenerating] = useState(false);
  const [planItems, setPlanItems] = useState<EditablePlanItem[]>([]);
  const [savingPlan, setSavingPlan] = useState(false);

  const loadStrategy = useCallback(async () => {
    try {
      const res = await apiRequest<{
        brandSettings: {
          brand_voice: string;
          target_audience: string;
          pillars_json: string;
          competitors_json: string;
        } | null;
      }>('/api/strategy');
      if (res.brandSettings) {
        setBrandVoice(res.brandSettings.brand_voice || '');
        setTargetAudience(res.brandSettings.target_audience || '');
        try {
          setPillarsText(JSON.parse(res.brandSettings.pillars_json || '[]').join(', '));
          setCompetitorsText(JSON.parse(res.brandSettings.competitors_json || '[]').join(', '));
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadStrategy();
  }, [loadStrategy]);

  async function saveBrandStrategy(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/brand', {
        method: 'PATCH',
        body: JSON.stringify({
          brandVoice,
          targetAudience,
          pillars: pillarsText.split(',').map((s) => s.trim()).filter(Boolean),
          competitors: competitorsText.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      notify('success', 'Brand strategy & pillars saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not save brand settings.');
    }
  }

  async function generate30DayPlan() {
    setGenerating(true);
    try {
      const res = await apiRequest<{ result: AIResult }>('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'strategy_calendar',
          contentType: '30-Day Content Calendar',
          businessName: workspaceName,
          industry: workspaceIndustry,
          targetAudience: targetAudience || 'Brand Audience',
          platform: selectedPlatforms[0] || 'Instagram',
          topic: goal,
          tone,
          language: 'English',
          frequencyPerWeek,
        }),
      });
      if (res.result.strategyPlan && res.result.strategyPlan.length > 0) {
        setPlanItems(res.result.strategyPlan);
        notify('success', `Generated ${res.result.strategyPlan.length} editable calendar entries!`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate 30-day plan.');
    } finally {
      setGenerating(false);
    }
  }

  async function savePlanToCalendar() {
    if (planItems.length === 0) return;
    setSavingPlan(true);
    try {
      const res = await apiRequest<{ createdPostsCount: number }>('/api/strategy/plans', {
        method: 'POST',
        body: JSON.stringify({
          title: `${workspaceName} 30-Day Strategy`,
          businessName: workspaceName,
          industry: workspaceIndustry,
          goal,
          platforms: selectedPlatforms,
          planItems,
          saveToCalendar: true,
        }),
      });
      notify('success', `Added ${res.createdPostsCount} posts to your Content Calendar!`);
      setPlanItems([]);
      onSavedToCalendar();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save plan to calendar.');
    } finally {
      setSavingPlan(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Brand Strategy & Pillars */}
        <form onSubmit={saveBrandStrategy} className="lux-card space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Compass className="h-4 w-4 text-[#3730A3]" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Brand Voice, Pillars &amp; Competitors
            </h3>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Brand Voice</label>
            <textarea
              rows={2}
              value={brandVoice}
              onChange={(e) => setBrandVoice(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Target Audience Profile</label>
            <textarea
              rows={2}
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Content Pillars (comma-separated)
            </label>
            <input
              value={pillarsText}
              onChange={(e) => setPillarsText(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Tracked Competitors
            </label>
            <input
              value={competitorsText}
              onChange={(e) => setCompetitorsText(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <button type="submit" className="lux-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
            <Save className="h-3.5 w-3.5 text-[#3730A3]" /> Save Strategy Profile
          </button>
        </form>

        {/* AI 30-Day Content Plan Generator */}
        <div className="lux-card space-y-4 p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#3730A3]" />
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                AI 30-Day Content Calendar Generator
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Marketing Goal</label>
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Posts / Week</label>
              <input
                type="number"
                min={1}
                max={14}
                value={frequencyPerWeek}
                onChange={(e) => setFrequencyPerWeek(Number(e.target.value))}
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.slice(0, 6).map((p) => {
                const active = selectedPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setSelectedPlatforms((prev) =>
                        active ? prev.filter((x) => x !== p) : [...prev, p]
                      )
                    }
                    className={`rounded-[8px] border px-2.5 py-1 text-xs font-medium ${
                      active
                        ? 'border-[#3730A3] bg-[#F1F5F9] text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as typeof tone)}
              className="lux-input px-3 py-1.5 text-xs"
            >
              <option value="Professional">Professional</option>
              <option value="Friendly">Friendly</option>
              <option value="Educational">Educational</option>
              <option value="Promotional">Promotional</option>
            </select>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={generate30DayPlan}
            className="lux-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? 'Generating 30-Day Plan...' : 'Generate Editable 30-Day Plan'}
          </button>

          {planItems.length > 0 && (
            <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Edit Plan Before Saving ({planItems.length} posts)
                </span>
                <button
                  type="button"
                  disabled={savingPlan}
                  onClick={savePlanToCalendar}
                  className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  {savingPlan ? 'Saving...' : 'Save All to Calendar'}
                </button>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {planItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#3730A3]">Day +{item.dayOffset}</span>
                      <input
                        value={item.title}
                        onChange={(e) =>
                          setPlanItems((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                          )
                        }
                        className="lux-input flex-1 bg-white px-2.5 py-1 text-xs font-semibold"
                      />
                      <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-medium">
                        {item.platform} • {item.format}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={item.caption}
                      onChange={(e) =>
                        setPlanItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, caption: e.target.value } : x))
                        )
                      }
                      className="lux-input w-full bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#15803D]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Every post above can be edited before adding to your workspace calendar.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
