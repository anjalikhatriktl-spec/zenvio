import { useEffect, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Copy,
  BookmarkPlus,
  Send,
  Trash2,
  Info,
  Check,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  AlertCircle,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';
import type { AIResult, Platform } from '../types';

type StudioTab =
  | 'caption'
  | 'reel_script'
  | 'content_ideas'
  | 'hashtags'
  | 'repurpose'
  | 'creative_assistant'
  | 'quality_check';

const WORKFLOW_CATEGORIES: Array<{
  group: string;
  items: Array<{ id: StudioTab; label: string; hint: string }>;
}> = [
  {
    group: 'Copywriting',
    items: [
      { id: 'caption', label: 'Captions', hint: 'Platform-native hooks, copy, and CTAs' },
      { id: 'reel_script', label: 'Reel Scripts', hint: 'Timed scene-by-scene video scripts' },
      { id: 'hashtags', label: 'Hashtags', hint: 'Niche, reach, and branded tag sets' },
    ],
  },
  {
    group: 'Strategy & Repurpose',
    items: [
      { id: 'content_ideas', label: 'Content Ideas', hint: '7-day, 30-day, or campaign roadmaps' },
      { id: 'repurpose', label: 'Repurpose', hint: 'Convert blogs/videos into multi-channel copy' },
      { id: 'creative_assistant', label: 'Creative Brief', hint: 'Visual direction and shoot checklists' },
    ],
  },
  {
    group: 'Quality Review',
    items: [
      { id: 'quality_check', label: 'Quality Check', hint: 'Audit hook, readability, CTA & brand fit' },
    ],
  },
];

const ALL_WORKFLOWS = WORKFLOW_CATEGORIES.flatMap((c) => c.items);

const STARTER_TEMPLATES: Array<{
  title: string;
  tab: StudioTab;
  platform: Platform;
  topic: string;
  tone: (typeof TONES)[number];
}> = [
  {
    title: 'Product Feature Launch Carousel',
    tab: 'caption',
    platform: 'Instagram',
    topic: '3 ways our automated editorial calendar saves marketing teams 6 hours every week',
    tone: 'Professional',
  },
  {
    title: '30-Second Founder POV Reel',
    tab: 'reel_script',
    platform: 'Instagram',
    topic: 'Behind the scenes of planning an entire month of social content in one calm session',
    tone: 'Conversational',
  },
  {
    title: '30-Day LinkedIn Authority Plan',
    tab: 'content_ideas',
    platform: 'LinkedIn',
    topic: 'B2B SaaS growth lessons, customer stories, and product workflow breakdowns',
    tone: 'Educational',
  },
];

const TONES = ['Professional', 'Friendly', 'Funny', 'Educational', 'Promotional', 'Conversational'] as const;
const LANGUAGES = ['English', 'Hindi', 'Hinglish'] as const;

interface SavedAIItem {
  id: string;
  content_type: string;
  platform: Platform;
  topic: string;
  tone: string;
  language: string;
  output_text: string;
  provider: string;
  created_at: string;
}

interface AIGeneratorPageProps {
  workspaceName: string;
  workspaceIndustry: string;
  onUseInComposer: (data: {
    platform: Platform;
    title: string;
    caption: string;
    hashtags: string[];
  }) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function AIGeneratorPage({
  workspaceName,
  workspaceIndustry,
  onUseInComposer,
  notify,
}: AIGeneratorPageProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('caption');
  const [contentType, setContentType] = useState('Instagram Captions');
  const [businessName, setBusinessName] = useState(workspaceName || 'ZENVIO Studio');
  const [industry, setIndustry] = useState(workspaceIndustry || 'SaaS & Marketing Tech');
  const [targetAudience, setTargetAudience] = useState('Startup Founders & Marketing Managers');
  const [showBrandContext, setShowBrandContext] = useState(false);

  const [platform, setPlatform] = useState<Platform>('Instagram');
  const [topic, setTopic] = useState('Weekly editorial content calendar workflow');
  const [tone, setTone] = useState<(typeof TONES)[number]>('Professional');
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>('English');
  const [primaryKeyword, setPrimaryKeyword] = useState('Content Calendar');

  const [durationSeconds, setDurationSeconds] = useState<'15' | '30' | '60' | '90'>('30');
  const [ideaHorizon, setIdeaHorizon] = useState<'7-day' | '30-day' | 'Festival' | 'Trending'>('30-day');
  const [sourceContent, setSourceContent] = useState('');
  const [repurposeTarget, setRepurposeTarget] = useState('LinkedIn Post');

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [result, setResult] = useState<AIResult | null>(null);
  const [editableOutput, setEditableOutput] = useState('');
  const [savedItems, setSavedItems] = useState<SavedAIItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ items: SavedAIItem[] }>('/api/ai/saved')
      .then((res) => setSavedItems(res.items))
      .catch(() => {});
  }, []);

  const activeWorkflow = ALL_WORKFLOWS.find((w) => w.id === studioTab) || ALL_WORKFLOWS[0];

  async function runGeneration() {
    setAiError('');
    if (studioTab === 'quality_check' && !sourceContent.trim()) {
      const msg = 'Paste your draft caption in the text box to run the Quality Audit.';
      setAiError(msg);
      notify('error', msg);
      return;
    }
    if (studioTab === 'repurpose' && !sourceContent.trim()) {
      const msg = 'Paste source blog, video, or caption text to repurpose.';
      setAiError(msg);
      notify('error', msg);
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{ result: AIResult }>('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: studioTab,
          contentType: studioTab === 'caption' ? contentType : activeWorkflow.label,
          businessName,
          industry,
          targetAudience,
          platform,
          topic: topic.trim() || sourceContent.slice(0, 80) || 'Brand growth',
          tone,
          language,
          primaryKeyword,
          durationSeconds,
          ideaHorizon,
          sourceContent,
          repurposeTarget,
        }),
      });
      setResult(res.result);
      setEditableOutput(res.result.content);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation failed.';
      setAiError(msg);
      notify('error', msg);
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify('success', 'Copied to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('error', 'Clipboard unavailable.');
    }
  }

  async function handleSave() {
    if (!result) return;
    setSaving(true);
    try {
      const fullText = [
        editableOutput || result.content,
        result.suggestedHashtags.length ? `\n\n${result.suggestedHashtags.join(' ')}` : '',
      ].join('');
      const res = await apiRequest<{ item: SavedAIItem }>('/api/ai/saved', {
        method: 'POST',
        body: JSON.stringify({
          contentType: activeWorkflow.label,
          platform,
          topic: topic || 'Studio Output',
          tone,
          language,
          outputText: fullText,
          provider: result.provider,
          inputs: { businessName, industry, targetAudience, primaryKeyword },
        }),
      });
      setSavedItems((prev) => [res.item, ...prev]);
      setHistoryOpen(true);
      notify('success', 'Saved generation to workspace history.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not save generation.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteSaved(id: string) {
    try {
      await apiRequest(`/api/ai/saved/${id}`, { method: 'DELETE' });
      setSavedItems((prev) => prev.filter((i) => i.id !== id));
      notify('info', 'Removed saved generation.');
    } catch {
      notify('error', 'Failed to remove item.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Categorized Workflow Bar */}
      <div className="lux-card p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {WORKFLOW_CATEGORIES.map((cat) => (
            <div key={cat.group} className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                {cat.group}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cat.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setStudioTab(item.id);
                      setAiError('');
                    }}
                    className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold transition ${
                      studioTab === item.id
                        ? 'bg-[#3730A3] text-white'
                        : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Compact Input Form */}
        <div className="lux-card space-y-4 p-5 xl:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {activeWorkflow.label}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">{activeWorkflow.hint}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowBrandContext((v) => !v)}
              className="lux-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-[11px]"
            >
              <SlidersHorizontal className="h-3 w-3 text-[#3730A3]" />
              Brand Context
            </button>
          </div>

          {showBrandContext && (
            <div className="space-y-2.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                    Brand Name
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="lux-input w-full bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="lux-input w-full bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="lux-input w-full bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as Platform)}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as (typeof TONES)[number])}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as (typeof LANGUAGES)[number])}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {studioTab === 'caption' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Caption Focus
              </label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value)}
                className="lux-input w-full px-3 py-1.5 text-xs"
              >
                {[
                  'Instagram Captions',
                  'Facebook Captions',
                  'LinkedIn Captions',
                  'YouTube Descriptions',
                  'Promotional Captions',
                  'Educational Captions',
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {studioTab === 'reel_script' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Script Duration
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(['15', '30', '60', '90'] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSeconds(sec)}
                    className={`rounded-[7px] border py-1.5 text-xs font-semibold ${
                      durationSeconds === sec
                        ? 'border-[#3730A3] bg-[#3730A3] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          )}

          {studioTab === 'content_ideas' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Planning Horizon
              </label>
              <select
                value={ideaHorizon}
                onChange={(e) => setIdeaHorizon(e.target.value as typeof ideaHorizon)}
                className="lux-input w-full px-3 py-1.5 text-xs"
              >
                <option value="30-day">30-Day Content Ideas</option>
                <option value="7-day">Weekly Content Plan</option>
                <option value="Festival">Festival Content Ideas</option>
                <option value="Trending">Trending Topic Ideas</option>
              </select>
            </div>
          )}

          {studioTab === 'repurpose' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Target Format
              </label>
              <select
                value={repurposeTarget}
                onChange={(e) => setRepurposeTarget(e.target.value)}
                className="lux-input w-full px-3 py-1.5 text-xs"
              >
                <option value="LinkedIn Post">Instagram Reel → LinkedIn Post</option>
                <option value="Social Media Captions">Blog Article → Social Captions</option>
                <option value="Short-Form Video Ideas">YouTube Video → Short-Form Ideas</option>
                <option value="Multi-Platform Variations">One Caption → Multi-Platform</option>
              </select>
            </div>
          )}

          {(studioTab === 'repurpose' || studioTab === 'quality_check') && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                {studioTab === 'quality_check' ? 'Draft Copy to Audit' : 'Source Content'}
              </label>
              <textarea
                rows={4}
                value={sourceContent}
                onChange={(e) => setSourceContent(e.target.value)}
                placeholder="Paste your blog excerpt, script, or draft caption here..."
                className="lux-input w-full p-2.5 text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Topic / Campaign Angle
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="lux-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#0F172A]">
                Primary Keyword
              </label>
              <input
                type="text"
                value={primaryKeyword}
                onChange={(e) => setPrimaryKeyword(e.target.value)}
                className="lux-input w-full px-3 py-2 text-xs"
              />
            </div>
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-[8px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={runGeneration}
            className="lux-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
          >
            {generating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {generating
              ? 'Generating...'
              : studioTab === 'quality_check'
                ? 'Run Quality Audit'
                : `Generate ${activeWorkflow.label}`}
          </button>
        </div>

        {/* Right Output Panel */}
        <div className="space-y-4 xl:col-span-7">
          <div className="lux-card p-5">
            {generating && !result ? (
              <div className="space-y-3 py-8">
                <div className="h-4 w-48 animate-pulse rounded bg-[#F1F5F9]" />
                <div className="h-24 w-full animate-pulse rounded bg-[#F8FAFC]" />
                <div className="h-16 w-3/4 animate-pulse rounded bg-[#F8FAFC]" />
              </div>
            ) : !result ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-[#3730A3]" />
                    <h3 className="font-display text-sm font-bold text-[#0F172A]">
                      Quick-Start Prompt Templates
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#64748B]">Click a starter to prefill</span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {STARTER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => {
                        setStudioTab(tpl.tab);
                        setPlatform(tpl.platform);
                        setTopic(tpl.topic);
                        setTone(tpl.tone);
                      }}
                      className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left transition hover:border-[#3730A3]"
                    >
                      <div className="text-xs font-semibold text-[#0F172A]">{tpl.title}</div>
                      <div className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">
                        {tpl.topic}
                      </div>
                      <div className="mt-2 text-[10px] font-semibold text-[#3730A3]">
                        {tpl.platform} • {tpl.tone}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#64748B]">
                  <strong className="text-[#0F172A]">Workflow Tip:</strong> Generated drafts are
                  immediately editable in place, include alternative variations and hashtags, and can
                  be sent straight to the <strong>Post Composer</strong> in one click.
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0F172A]">
                      {result.headline}
                    </h3>
                    <span
                      className={`mt-1 inline-flex items-center rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                        result.provider === 'gemini'
                          ? 'bg-[#15803D]/15 text-[#15803D]'
                          : 'bg-[#B45309]/15 text-[#312E81]'
                      }`}
                    >
                      {result.provider === 'gemini'
                        ? `Gemini API (${result.model})`
                        : 'Local Studio Fallback'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={runGeneration}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <RefreshCw className={`h-3 w-3 ${generating ? 'animate-spin' : ''}`} />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(editableOutput)}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-[#15803D]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <BookmarkPlus className="h-3 w-3 text-[#3730A3]" />
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUseInComposer({
                          platform,
                          title: topic.slice(0, 70),
                          caption: editableOutput,
                          hashtags: result.suggestedHashtags,
                        })
                      }
                      className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                    >
                      <Send className="h-3 w-3" />
                      Use in Post
                    </button>
                  </div>
                </div>

                {result.notice && (
                  <div className="flex items-start gap-2 rounded-[8px] border border-[#B45309]/35 bg-[#B45309]/10 p-2.5 text-xs text-[#312E81]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
                    <span>{result.notice}</span>
                  </div>
                )}

                {result.qualityReport && (
                  <div className="space-y-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A]">
                        <ShieldCheck className="h-4 w-4 text-[#15803D]" /> Quality Scorecard
                      </span>
                      <span className="rounded bg-[#3730A3] px-2 py-0.5 font-bold text-white">
                        {result.qualityReport.overallScore} / 100
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <strong>Hook:</strong> {result.qualityReport.hookStrength}
                      </div>
                      <div>
                        <strong>Readability:</strong> {result.qualityReport.readability}
                      </div>
                      <div>
                        <strong>CTA:</strong> {result.qualityReport.ctaQuality}
                      </div>
                      <div>
                        <strong>Brand Tone:</strong> {result.qualityReport.brandToneFit}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Edit Generated Output
                  </label>
                  <textarea
                    rows={8}
                    value={editableOutput}
                    onChange={(e) => setEditableOutput(e.target.value)}
                    className="lux-input w-full p-3.5 text-sm leading-relaxed"
                  />
                </div>

                {result.suggestedHashtags.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Suggested Hashtags
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.suggestedHashtags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleCopy(tag)}
                          className="rounded-[6px] border border-[#E2E8F0] bg-[#F1F5F9]/60 px-2 py-0.5 text-xs font-medium text-[#0F172A]"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.variations.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Variations
                    </div>
                    {result.variations.map((v, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs text-[#0F172A]"
                      >
                        <span className="whitespace-pre-line">{v}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(v)}
                          className="shrink-0 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Saved History Section */}
          <div className="lux-card overflow-hidden">
            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-[#F8FAFC]"
            >
              <span className="text-xs font-semibold text-[#0F172A]">
                Saved AI Generations ({savedItems.length})
              </span>
              {historyOpen ? (
                <ChevronUp className="h-4 w-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              )}
            </button>

            {historyOpen && (
              <div className="space-y-2 border-t border-[#E2E8F0] p-4">
                {savedItems.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Saved generations will be stored here for quick reuse.
                  </p>
                ) : (
                  savedItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          {item.content_type} • {item.platform} ({item.language})
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditableOutput(item.output_text)}
                            className="rounded px-2 py-0.5 text-[11px] font-medium text-[#3730A3] hover:bg-[#F1F5F9]/60"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.output_text)}
                            className="p-1 text-[#64748B] hover:text-[#0F172A]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSaved(item.id)}
                            className="p-1 text-[#64748B] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{item.output_text}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
