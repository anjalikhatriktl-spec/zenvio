import { useEffect, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  BookmarkPlus,
  Send,
  Trash2,
  Info,
  Film,
  Megaphone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { zenvioApi } from '../../lib/zenvioApi';
import {
  AI_LANGUAGES,
  AI_TONES,
  AI_WORKFLOWS,
  generateAgencyAIContent,
  type AIStudioOutput,
  type AIWorkflowId,
} from '../../services/aiStudioGenerator';
import type { SocialChannel } from '../../types/agency';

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

export function AdvancedAIStudioPage({
  onUseInComposer,
  notify,
}: {
  onUseInComposer: (draft: {
    title: string;
    caption: string;
    hashtags: string[];
    platform: SocialChannel;
  }) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    accessibleClients,
    activeClient,
    setActiveClientId,
    activeClientSavedAI,
    aiConfigured,
    saveAIOutput,
    deleteAIOutput,
    state,
  } = useAgency();

  const [workflow, setWorkflow] = useState<AIWorkflowId>('reel_scripts');
  const [productOrService, setProductOrService] = useState(activeClient.products);
  const [platform, setPlatform] = useState<SocialChannel>(activeClient.socialPlatforms[0] || 'Instagram');
  const [duration, setDuration] = useState<'15s' | '30s' | '45s' | '60s' | '90s'>('30s');
  const [language, setLanguage] = useState<(typeof AI_LANGUAGES)[number]>(
    state.workspaceSettings.aiConfig.defaultLanguage || 'Hinglish'
  );
  const [tone, setTone] = useState<(typeof AI_TONES)[number]>('Desi Conversational');
  const [objective, setObjective] = useState(activeClient.primaryMarketingGoal);
  const [topic, setTopic] = useState(activeClient.mainServices.split(',')[0] || 'Featured Service');
  const [cta, setCta] = useState('DM or Call us today');
  const [brandVoice, setBrandVoice] = useState(activeClient.brandVoice);
  const [targetAudience, setTargetAudience] = useState(activeClient.targetAudience);
  const [sourceText, setSourceText] = useState('');

  const [output, setOutput] = useState<AIStudioOutput | null>(null);
  const [editableText, setEditableText] = useState('');
  const [sections, setSections] = useState({
    hook: '',
    openingScene: '',
    mainScript: '',
    voiceover: '',
    onScreenText: '',
    ctaText: '',
    caption: '',
    hashtags: '',
  });
  const [adDurationTab, setAdDurationTab] = useState<'15s' | '30s' | '45s' | '60s'>('30s');
  const [copied, setCopied] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  function populateStructuredSections(out: AIStudioOutput) {
    const rb = out.reelBreakdown;
    const firstScene = rb?.scenes?.[0];
    setSections({
      hook: rb?.openingHook || out.headline || '',
      openingScene: firstScene
        ? `${firstScene.timeRange}: ${firstScene.visualDirection} (${firstScene.cameraInstruction})`
        : `Introduce ${topic} for ${targetAudience || activeClient.targetAudience}`,
      mainScript: rb?.scenes?.map((s, idx) => `Scene ${idx + 1}: ${s.spokenDialogue}`).join('\n') || out.text,
      voiceover: rb?.scenes?.map((s) => s.spokenDialogue).join(' ') || out.text,
      onScreenText: rb?.scenes?.map((s) => s.onScreenText).filter(Boolean).join(' | ') || '',
      ctaText: rb?.strongCta || cta,
      caption: rb?.instagramCaption || out.text,
      hashtags: (out.hashtags || []).join(' '),
    });
  }

  // Strict Client-Specific AI Memory sync when switching clients
  useEffect(() => {
    setProductOrService(activeClient.products || activeClient.mainServices);
    setPlatform(activeClient.socialPlatforms[0] || 'Instagram');
    setObjective(activeClient.primaryMarketingGoal);
    setBrandVoice(activeClient.brandVoice);
    setTargetAudience(activeClient.targetAudience);
    setTopic(activeClient.mainServices.split(',')[0]?.trim() || activeClient.businessName);
    const matchingTone = AI_TONES.find(
      (t) => t.toLowerCase() === activeClient.contentTone.toLowerCase()
    );
    if (matchingTone) setTone(matchingTone);
    setOutput(null);
    setEditableText('');
  }, [activeClient]);

  async function handleGenerate() {
    const wfMeta = AI_WORKFLOWS.find((w) => w.id === workflow) || AI_WORKFLOWS[0];
    setGenerating(true);
    try {
      if (aiConfigured) {
        const live = await zenvioApi<AIStudioOutput & { ok: boolean; provider: string }>('/ai/studio', {
          method: 'POST',
          body: JSON.stringify({
            clientId: activeClient.id,
            workflow,
            workflowLabel: wfMeta.label,
            platform,
            duration,
            language,
            tone,
            objective,
            topic,
            cta,
            productOrService,
            sourceText,
            clientMemory: {
              businessName: activeClient.businessName,
              industry: activeClient.industry,
              targetAudience: targetAudience || activeClient.targetAudience,
              targetLocation: activeClient.targetLocation,
              brandVoice: brandVoice || activeClient.brandVoice,
              brandInstructions: activeClient.brandInstructions,
              wordsToAvoid: activeClient.wordsToAvoid,
              competitors: activeClient.competitors,
              primaryKeywords: activeClient.primaryKeywords,
            },
          }),
        });
        const nextOut: AIStudioOutput = {
          headline: live.headline,
          modeNotice: live.modeNotice,
          promptTemplateUsed: `Live Gemini • ${wfMeta.label}`,
          text: live.text,
          hashtags: live.hashtags || [],
          reelBreakdown: live.reelBreakdown,
          adVersions: live.adVersions,
        };
        setOutput(nextOut);
        setEditableText(nextOut.text);
        populateStructuredSections(nextOut);
        notify('success', `Generated live Gemini output for ${activeClient.businessName}.`);
        return;
      }
    } catch (err) {
      notify(
        'info',
        `${err instanceof Error ? err.message : 'Live Gemini unavailable'} — switched to Local Studio fallback.`
      );
    } finally {
      setGenerating(false);
    }

    const generated = generateAgencyAIContent({
      workflow,
      client: activeClient,
      productOrService,
      platform,
      duration,
      language,
      tone,
      objective,
      topic,
      cta,
      sourceText,
    });
    setOutput(generated);
    setEditableText(generated.text);
    populateStructuredSections(generated);
  }

  async function copyText(val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      notify('success', 'Copied generated content to clipboard.');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      notify('error', 'Clipboard unavailable.');
    }
  }

  async function handleSaveToClient() {
    if (!output) return;
    const wfMeta = AI_WORKFLOWS.find((w) => w.id === workflow);
    try {
      await saveAIOutput({
        clientId: activeClient.id,
        workflow: wfMeta?.label || workflow,
        platform,
        language,
        tone,
        title: `${topic} (${wfMeta?.label})`,
        content: editableText || output.text,
      });
      setSavedOpen(true);
      notify('success', `Saved to ${activeClient.businessName}'s isolated AI library.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save AI output.');
    }
  }

  const activeWf = AI_WORKFLOWS.find((w) => w.id === workflow) || AI_WORKFLOWS[0];

  return (
    <div className="space-y-5">
      {/* Honest Demo Notice + Client AI Memory Bar */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 border-[#B45309]/40 bg-[#EEF2FF] px-4 py-3 text-xs">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3730A3]" />
          <div>
            <strong className="text-[#0F172A]">
              {aiConfigured
                ? 'Live Google Gemini AI Studio Connected:'
                : 'Local Demo AI & Script Studio (No External AI API Connected):'}
            </strong>{' '}
            <span className="text-[#64748B]">
              Outputs use isolated <strong>Client AI Memory</strong>{' '}
              {aiConfigured ? 'powered by server-side Google Gemini' : '+ structured prompt templates'} for{' '}
              <strong>{activeClient.businessName}</strong> only.
            </span>
          </div>
        </div>
        <select
          value={activeClient.id}
          onChange={(e) => setActiveClientId(e.target.value)}
          className="lux-input bg-white px-3 py-1.5 text-xs font-semibold"
        >
          {accessibleClients.map((c) => (
            <option key={c.id} value={c.id}>
              Client Memory: {c.businessName}
            </option>
          ))}
        </select>
      </div>

      {/* 12 Workflows Categorized Selector */}
      <div className="lux-card p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(['Video & Scripts', 'Copy & Captions', 'Strategy & Research'] as const).map((cat) => (
            <div key={cat} className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                {cat}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AI_WORKFLOWS.filter((w) => w.category === cat).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWorkflow(w.id)}
                    className={`rounded-[7px] px-2.5 py-1.5 text-xs font-semibold transition ${
                      workflow === w.id
                        ? 'bg-[#3730A3] text-white'
                        : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {w.code}. {w.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Inputs + Auto Client AI Memory */}
        <div className="lux-card space-y-3.5 p-5 xl:col-span-5">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              {activeWf.code}. {activeWf.label}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">{activeWf.description}</p>
          </div>

          {/* Client-Specific AI Memory Card (Read-only auto-loaded per client) */}
          <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B]">
            <div className="font-semibold text-[#0F172A]">
              Active Client Memory: {activeClient.businessName}
            </div>
            <div className="mt-1 grid grid-cols-2 gap-1">
              <span><strong>Industry:</strong> {activeClient.industry}</span>
              <span><strong>Location:</strong> {activeClient.targetLocation}</span>
              <span className="col-span-2 truncate">
                <strong>Audience:</strong> {activeClient.targetAudience}
              </span>
              <span className="col-span-2 truncate">
                <strong>Guidelines:</strong> {activeClient.brandInstructions}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium">Product or Service</label>
              <input
                value={productOrService}
                onChange={(e) => setProductOrService(e.target.value)}
                className="lux-input w-full px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Social Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialChannel)}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as (typeof AI_LANGUAGES)[number])}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {AI_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as (typeof AI_TONES)[number])}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {AI_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Video Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value as typeof duration)}
                className="lux-input w-full px-2.5 py-1.5 text-xs"
              >
                {(['15s', '30s', '45s', '60s', '90s'] as const).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Campaign Objective</label>
              <input
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="lux-input w-full px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium">Brand Voice</label>
            <input
              value={brandVoice}
              onChange={(e) => setBrandVoice(e.target.value)}
              className="lux-input w-full px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium">Target Audience</label>
            <input
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="lux-input w-full px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium">Topic / Script Requirements</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="lux-input w-full px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium">Call to Action (CTA)</label>
            <input
              value={cta}
              onChange={(e) => setCta(e.target.value)}
              className="lux-input w-full px-3 py-1.5 text-xs"
            />
          </div>

          {workflow === 'content_repurposing' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium">Source Content to Repurpose</label>
              <textarea
                rows={3}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Paste existing blog post, video transcript, or long caption..."
                className="lux-input w-full p-2.5 text-xs"
              />
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="lux-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {generating
              ? 'Generating with Google Gemini...'
              : `Generate ${activeWf.label}${aiConfigured ? ' (Gemini AI)' : ' (Demo)'}`}
          </button>
        </div>

        {/* Right Structured Preview & Output Editor */}
        <div className="space-y-4 xl:col-span-7">
          <div className="lux-card p-5">
            {!output ? (
              <div className="space-y-3 py-8 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-[#3730A3]" />
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Ready to Generate for {activeClient.businessName}
                </h3>
                <p className="mx-auto max-w-md text-xs text-[#64748B]">
                  Click <strong>Generate {activeWf.label}</strong> to build full scene-by-scene Reel
                  scripts, 15s/30s/45s/60s video ad scripts, or client-specific campaigns using only{' '}
                  {activeClient.businessName}&apos;s brand memory.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-bold text-[#0F172A]">
                        {output.headline}
                      </h3>
                      <span className="rounded border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#3730A3]">
                        AI Draft Suggestion (Unsaved)
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#3730A3]">{output.modeNotice}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => void handleGenerate()}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs disabled:opacity-60"
                    >
                      <RefreshCw className="h-3 w-3" /> Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(editableText)}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      {copied ? <Check className="h-3 w-3 text-[#15803D]" /> : <Copy className="h-3 w-3" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveToClient()}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <BookmarkPlus className="h-3 w-3 text-[#3730A3]" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUseInComposer({
                          title: `${activeClient.businessName}: ${topic}`,
                          caption: output.reelBreakdown?.instagramCaption || editableText,
                          hashtags: output.hashtags,
                          platform,
                        })
                      }
                      className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                    >
                      <Send className="h-3 w-3" /> Use in Post
                    </button>
                  </div>
                </div>

                {/* Detailed Reel Script Scene Table */}
                {output.reelBreakdown && (
                  <div className="space-y-3 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                      <Film className="h-4 w-4 text-[#3730A3]" /> Scene-by-Scene Production Sheet
                    </div>
                    <div className="rounded bg-white p-2.5 border border-[#E2E8F0]">
                      <strong>Opening Hook:</strong> {output.reelBreakdown.openingHook}
                    </div>
                    <div className="space-y-2">
                      {output.reelBreakdown.scenes.map((sc, i) => (
                        <div key={i} className="rounded-[7px] border border-[#E2E8F0] bg-white p-3 space-y-1">
                          <div className="font-bold text-[#3730A3]">
                            Scene {i + 1} ({sc.timeRange}) — Text: &ldquo;{sc.onScreenText}&rdquo;
                          </div>
                          <div><strong>Spoken Dialogue:</strong> {sc.spokenDialogue}</div>
                          <div><strong>Visual &amp; Camera:</strong> {sc.visualDirection} ({sc.cameraInstruction})</div>
                          <div><strong>Acting &amp; Transition:</strong> {sc.actingExpression} • {sc.transition}</div>
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      <strong>BGM:</strong> {output.reelBreakdown.bgmDirection} |{' '}
                      <strong>Subtitles:</strong> {output.reelBreakdown.subtitleSuggestions[0]}
                    </div>
                  </div>
                )}

                {/* 15s / 30s / 45s / 60s Ad Versions Tabs */}
                {output.adVersions && (
                  <div className="space-y-3 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                        <Megaphone className="h-4 w-4 text-[#3730A3]" /> Ad Script Variations
                      </div>
                      <div className="flex gap-1">
                        {(['15s', '30s', '45s', '60s'] as const).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setAdDurationTab(d)}
                            className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                              adDurationTab === d
                                ? 'bg-[#3730A3] text-white'
                                : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                            }`}
                          >
                            {d} Ad
                          </button>
                        ))}
                      </div>
                    </div>
                    {(() => {
                      const v = output.adVersions.find((x) => x.duration === adDurationTab);
                      if (!v) return null;
                      return (
                        <div className="space-y-1.5 rounded border border-[#E2E8F0] bg-white p-3">
                          <div><strong>Hook:</strong> {v.hook}</div>
                          <div><strong>Problem:</strong> {v.problem}</div>
                          <div><strong>Intro:</strong> {v.productIntro}</div>
                          <div><strong>Benefits:</strong> {v.benefits.join(' • ')}</div>
                          <div><strong>Trust:</strong> {v.trustMessage}</div>
                          <div><strong>Offer:</strong> {v.offer}</div>
                          <div><strong>Enquiry CTA:</strong> {v.enquiryCta}</div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Structured Production Sections with Individual Copy & Edit */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['hook', 'Hook', 2],
                      ['openingScene', 'Opening Scene', 2],
                      ['mainScript', 'Main Script', 4],
                      ['voiceover', 'Voiceover', 4],
                      ['onScreenText', 'On-Screen Text', 2],
                      ['ctaText', 'Call to Action (CTA)', 2],
                      ['caption', 'Caption', 3],
                      ['hashtags', 'Hashtags', 2],
                    ] as const
                  ).map(([field, label, rows]) => (
                    <div
                      key={field}
                      className={`rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 ${
                        field === 'mainScript' || field === 'voiceover' ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                          {label}
                        </label>
                        <button
                          type="button"
                          onClick={() => void copyText(sections[field])}
                          className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Copy className="h-2.5 w-2.5" /> Copy
                        </button>
                      </div>
                      <textarea
                        rows={rows}
                        value={sections[field]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSections((prev) => ({ ...prev, [field]: val }));
                        }}
                        className="lux-input w-full bg-white p-2 text-xs leading-relaxed"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Combined Editable Deliverable
                  </label>
                  <textarea
                    rows={6}
                    value={editableText}
                    onChange={(e) => setEditableText(e.target.value)}
                    className="lux-input w-full p-3 text-xs leading-relaxed"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Saved Client AI Generations */}
          <div className="lux-card overflow-hidden">
            <button
              type="button"
              onClick={() => setSavedOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <span>
                Saved AI Outputs for {activeClient.businessName} ({activeClientSavedAI.length})
              </span>
              {savedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {savedOpen && (
              <div className="space-y-2 border-t border-[#E2E8F0] p-4">
                {activeClientSavedAI.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A]">
                        {item.title} • {item.language}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditableText(item.content)}
                          className="text-[11px] font-semibold text-[#3730A3]"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAIOutput(item.id)}
                          className="text-[#64748B] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">{item.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
