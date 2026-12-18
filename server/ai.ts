import { z } from 'zod';

const ALL_PLATFORMS = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'TikTok',
  'Pinterest',
  'X',
  'Threads',
] as const;

export const aiGenerateSchema = z.object({
  mode: z
    .enum([
      'caption',
      'reel_script',
      'content_ideas',
      'hashtags',
      'repurpose',
      'creative_assistant',
      'quality_check',
      'strategy_calendar',
    ])
    .optional()
    .default('caption'),
  contentType: z.string().min(1).max(120).default('Instagram Captions'),
  businessName: z.string().min(1).max(120),
  industry: z.string().min(1).max(120),
  targetAudience: z.string().min(1).max(200),
  platform: z.enum(ALL_PLATFORMS),
  topic: z.string().min(2).max(2000),
  tone: z.enum(['Professional', 'Friendly', 'Funny', 'Educational', 'Promotional', 'Conversational']),
  language: z.enum(['English', 'Hindi', 'Hinglish']),
  primaryKeyword: z.string().max(100).optional().default(''),
  durationSeconds: z.enum(['15', '30', '60', '90']).optional().default('30'),
  sourceContent: z.string().max(4000).optional().default(''),
  repurposeTarget: z.string().max(120).optional().default('LinkedIn Post'),
  ideaHorizon: z.enum(['7-day', '30-day', 'Festival', 'Trending']).optional().default('30-day'),
  frequencyPerWeek: z.number().int().min(1).max(14).optional().default(4),
});

export type AIGenerateInput = z.infer<typeof aiGenerateSchema>;

export interface QualityScore {
  overallScore: number;
  hookStrength: string;
  readability: string;
  ctaQuality: string;
  brandToneFit: string;
  platformSuitability: string;
  issues: string[];
  improvedVersion: string;
}

export interface StrategyPlanItem {
  dayOffset: number;
  title: string;
  platform: (typeof ALL_PLATFORMS)[number];
  category: string;
  format: string;
  caption: string;
  hashtags: string[];
}

export interface AIGenerateResult {
  provider: 'gemini' | 'template-fallback';
  model: string;
  notice?: string;
  headline: string;
  content: string;
  variations: string[];
  suggestedHashtags: string[];
  ctaSuggestions: string[];
  qualityReport?: QualityScore;
  strategyPlan?: StrategyPlanItem[];
}

function sanitizeHashtagWord(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function evaluateQualityLocal(text: string, platform: string, tone: string): QualityScore {
  const len = text.trim().length;
  const hasQuestionOrCTA = /\?|comment|save|share|link|dm|try|learn|watch|click/i.test(text);
  const hasHashtags = /#[a-zA-Z0-9_]+/.test(text);
  const lineBreaks = (text.match(/\n/g) || []).length;

  const issues: string[] = [];
  if (len < 40) issues.push('Copy is quite short; add one clear proof point or context line.');
  if (platform === 'X' && len > 280)
    issues.push(`Exceeds X 280-character limit (${len} chars). Trim or split into a thread.`);
  if (!hasQuestionOrCTA) issues.push('Add a specific Call-to-Action (save, comment, or link prompt).');
  if (lineBreaks === 0 && len > 140)
    issues.push('Add line breaks for stronger mobile readability.');
  if (!hasHashtags && (platform === 'Instagram' || platform === 'TikTok'))
    issues.push(`Include 3–6 relevant ${platform} hashtags for discovery.`);

  const score = Math.max(52, Math.min(96, 88 - issues.length * 9 + (hasQuestionOrCTA ? 5 : 0)));

  return {
    overallScore: score,
    hookStrength: len > 25 ? 'Strong opening framing' : 'Needs sharper opening hook',
    readability: lineBreaks >= 1 || len < 140 ? 'Clean scannable structure' : 'Dense paragraph',
    ctaQuality: hasQuestionOrCTA ? 'Clear action prompt detected' : 'Missing explicit CTA',
    brandToneFit: `Aligned with ${tone} editorial voice`,
    platformSuitability:
      platform === 'X' && len > 280 ? 'Exceeds X character cap' : `Well-sized for ${platform}`,
    issues,
    improvedVersion: `${text.trim()}\n\nSave this for your next sprint — what would you add?`,
  };
}

function buildStrategyCalendarFallback(input: AIGenerateInput): StrategyPlanItem[] {
  const count = Math.min(12, Math.max(6, input.frequencyPerWeek * 2));
  const pillars = ['Educational', 'Product Showcase', 'Behind the Scenes', 'Testimonials', 'Reels'];
  const formats = ['Carousel', 'Reel', 'Text Post', 'Single Image', 'Short Video'];
  const items: StrategyPlanItem[] = [];
  for (let i = 0; i < count; i++) {
    const dayOffset = Math.round((i * 28) / count) + 1;
    const cat = pillars[i % pillars.length];
    const fmt = formats[i % formats.length];
    const plat = ALL_PLATFORMS[i % 4];
    items.push({
      dayOffset,
      title: `Day ${dayOffset}: ${input.topic.slice(0, 32)} (${cat})`,
      platform: plat,
      category: cat,
      format: fmt,
      caption: `[${input.tone} • ${input.language}] ${cat} post for ${input.businessName}: Practical insight on ${input.topic} tailored for ${input.targetAudience}.`,
      hashtags: [
        `#${sanitizeHashtagWord(input.businessName) || 'Brand'}`,
        `#${sanitizeHashtagWord(cat)}`,
        '#SocialFlowAI',
      ],
    });
  }
  return items;
}

function buildFallbackOutput(input: AIGenerateInput): AIGenerateResult {
  const kw = input.primaryKeyword?.trim() || input.topic.split(' ').slice(0, 3).join(' ');
  const kwTag = `#${sanitizeHashtagWord(kw) || 'SocialGrowth'}`;
  const brandTag = `#${sanitizeHashtagWord(input.businessName) || 'Brand'}`;
  const indTag = `#${sanitizeHashtagWord(input.industry) || 'Marketing'}`;

  const suggestedHashtags = Array.from(
    new Set([
      kwTag,
      brandTag,
      indTag,
      `#${input.platform}Strategy`,
      '#ContentMarketing',
      '#SocialMediaGrowth',
      '#DigitalCreator',
    ])
  ).slice(0, 7);

  const toneGreetings: Record<AIGenerateInput['tone'], Record<AIGenerateInput['language'], string>> = {
    Professional: {
      English: `At ${input.businessName}, we see ${input.targetAudience} prioritizing ${input.topic}.`,
      Hindi: `${input.businessName} में हम देख रहे हैं कि ${input.targetAudience} के लिए ${input.topic} अब एक मुख्य प्राथमिकता है।`,
      Hinglish: `${input.businessName} mein hum dekh rahe hain ki ${input.targetAudience} ke liye ${input.topic} ab game-changer ban chuka hai.`,
    },
    Friendly: {
      English: `Hey ${input.targetAudience}! Let's simplify ${input.topic} together with ${input.businessName}.`,
      Hindi: `नमस्ते! आज बात करते हैं ${input.topic} के बारे में — जो हर ${input.targetAudience} के लिए मददगार है।`,
      Hinglish: `Hey dost! Aaj baat karte hain ${input.topic} ke baare mein — aur kaise ${input.businessName} ise super easy banata hai!`,
    },
    Funny: {
      English: `Me: "I'll wing ${input.topic} today." Also me 3 hours later thanking ${input.businessName}.`,
      Hindi: `जब आप सोचें कि ${input.topic} बिना प्लान के हो जाएगा, और फिर ${input.businessName} काम आसान कर दे!`,
      Hinglish: `Jab aap sochein ki ${input.topic} bina strategy ke ho jayega... aur phir yaad aaye ki ${input.businessName} hai na!`,
    },
    Educational: {
      English: `3 practical lessons on ${input.topic} every ${input.targetAudience} in ${input.industry} can apply today:`,
      Hindi: `${input.industry} में ${input.targetAudience} के लिए ${input.topic} पर 3 ज़रूरी टिप्स:`,
      Hinglish: `${input.industry} ke ${input.targetAudience} ke liye ${input.topic} par 3 actionable tips jo aaj hi try karein:`,
    },
    Promotional: {
      English: `Ready to elevate ${input.topic}? See how ${input.businessName} empowers ${input.targetAudience}.`,
      Hindi: `क्या आप ${input.topic} को अगले स्तर पर ले जाने के लिए तैयार हैं? ${input.businessName} के साथ बेहतर परिणाम पाएँ।`,
      Hinglish: `Ready ho ${input.topic} ko next level par le jaane ke liye? ${input.businessName} ke saath pao faster results!`,
    },
    Conversational: {
      English: `Quick question for ${input.targetAudience}: what is your biggest challenge with ${input.topic}?`,
      Hindi: `एक छोटा सवाल — ${input.topic} में आपकी सबसे बड़ी चुनौती क्या है?`,
      Hinglish: `Ek honest sawaal — ${input.topic} mein aapko sabse zyada time kis cheez mein lagta hai?`,
    },
  };

  const ctasByLang: Record<AIGenerateInput['language'], string[]> = {
    English: [
      `Save this post for your next ${input.topic} sprint and share it with your team.`,
      `Comment "${kw.toUpperCase().slice(0, 12)}" below for our full checklist.`,
      `Explore ${input.businessName} via the link in bio.`,
    ],
    Hindi: [
      `इस पोस्ट को सेव करें और अपनी टीम के साथ शेयर करें।`,
      `नीचे कमेंट करें और बताएँ आप कौन-सा स्टेप पहले अपनाएँगे।`,
      `आज ही ${input.businessName} से जुड़ें — बायो में लिंक देखें।`,
    ],
    Hinglish: [
      `Is post ko save karein aur team ke saath share karein!`,
      `Comment mein apna favourite tip batao 👇`,
      `Aaj hi ${input.businessName} try karein — link bio mein hai!`,
    ],
  };

  const intro = toneGreetings[input.tone][input.language];
  const ctas = ctasByLang[input.language];
  let content = '';
  let variations: string[] = [];
  let qualityReport: QualityScore | undefined;
  let strategyPlan: StrategyPlanItem[] | undefined;

  if (input.mode === 'quality_check') {
    const textToCheck = input.sourceContent.trim() || input.topic;
    qualityReport = evaluateQualityLocal(textToCheck, input.platform, input.tone);
    content = qualityReport.improvedVersion;
    variations = [
      `Concise Rewrite: ${textToCheck.slice(0, 160)} — ${ctas[1]}`,
    ];
  } else if (input.mode === 'strategy_calendar') {
    strategyPlan = buildStrategyCalendarFallback(input);
    content = strategyPlan
      .map((s) => `Day ${s.dayOffset} [${s.platform} • ${s.format}]: ${s.title}`)
      .join('\n');
    variations = ['You can edit any generated day below before saving directly to your Calendar.'];
  } else if (input.mode === 'reel_script' || input.contentType === 'Instagram Reel Scripts') {
    const dur = input.durationSeconds || '30';
    content = `[${dur}s REEL / SHORT SCRIPT]\n\n0–3s HOOK (On-Screen Text + Voiceover):\n"${intro}"\n\n3–${Math.round(Number(dur) * 0.7)}s SCENE-BY-SCENE VALUE:\n• Scene 1 (Tight close-up): Call out the common mistake in ${kw}.\n• Scene 2 (Screen share / B-roll): Show 3-step workflow inside ${input.businessName}.\n• Scene 3 (Result frame): Highlight measurable outcome for ${input.targetAudience}.\n\nFINAL SECONDS CTA:\n"${ctas[0]}"`;
    variations = [
      `Viral Hook 1: "Stop planning ${input.topic} the slow way — watch these ${dur} seconds."`,
      `Viral Hook 2: "3 things ${input.targetAudience} wish they knew about ${kw} sooner."`,
    ];
  } else if (input.mode === 'repurpose') {
    const src = input.sourceContent.trim() || input.topic;
    content = `Repurposed for ${input.repurposeTarget} (${input.platform} • ${input.tone}):\n\n${intro}\n\nKey Takeaway from Source:\n"${src.slice(0, 260)}${src.length > 260 ? '...' : ''}"\n\n• Actionable Insight 1: Turn this core idea into a repeatable ${kw} checklist.\n• Actionable Insight 2: Share proof with ${input.targetAudience}.\n\n${ctas[0]}`;
    variations = [
      `X / Threads Angle: ${src.slice(0, 180)} — Key lesson for ${input.targetAudience}. ${ctas[1]}`,
      `Short-Form Video Hook: "Here is the 1-minute breakdown of: ${src.slice(0, 70)}..."`,
    ];
  } else if (input.mode === 'creative_assistant') {
    content = `CREATIVE BRIEF & VISUAL PROMPT (${input.platform})\n\n1. Visual Concept:\nEditorial flat-lay / clean SaaS showcase highlighting "${input.topic}" in warm minimal aesthetic.\n\n2. Image Generation Prompt:\n"Minimalist editorial studio photography for ${input.businessName}, warm ivory backdrop, refined bronze accents, clean typography space, soft natural daylight, ultra-crisp 4K composition."\n\n3. Carousel / Poster Text Overlay:\nSlide 1 (Cover): "The ${kw} Blueprint for ${input.targetAudience}"\nSlide 2: "Where teams lose 5+ hours weekly"\nSlide 3: "The 3-step ${input.businessName} system"\nSlide 4: "${ctas[1]}"\n\n4. Thumbnail Text Ideas:\n• "STOP DOING THIS"\n• "3-STEP ${kw.toUpperCase()}"`;
    variations = [
      `Poster Headline Option B: "${input.topic}: Built for ${input.targetAudience}"`,
      `Thumbnail Option B: "2027 ${kw} Playbook"`,
    ];
  } else if (input.mode === 'content_ideas' || input.contentType === 'Content Ideas') {
    content = `${input.ideaHorizon} Content Ideas for ${input.businessName} (${input.platform}):\n\n1. Pillar Carousel: "5 Steps to Master ${input.topic}"\n2. Customer Proof Story: How ${input.targetAudience} saved time using ${kw}\n3. Behind-the-Scenes: Inside our weekly ${input.industry} planning ritual\n4. Myth vs Reality: Debunking common ${input.topic} misconceptions\n5. Festival / Seasonal Tie-In: Special ${input.industry} checklist & offer\n6. Interactive Poll / Q&A: Ask ${input.targetAudience} their #1 ${kw} hurdle`;
    variations = [
      `Weekly Series: "#${sanitizeHashtagWord(kw)}Brief" every Tuesday.`,
      `Collab Concept: Live breakdown with a partner in ${input.industry}.`,
    ];
  } else if (input.mode === 'hashtags' || input.contentType === 'Hashtags') {
    content = `Grouped ${input.platform} Hashtags for "${input.topic}":\n\nNiche & High-Intent:\n${suggestedHashtags.slice(0, 3).join(' ')}\n\nBranded & Location/Industry:\n${brandTag} ${indTag} #IndiaBusiness #GlobalSaaS\n\nDiscovery Stack:\n${suggestedHashtags.slice(3).join(' ')}`;
    variations = [
      `Minimalist Stack (LinkedIn / X): ${suggestedHashtags.slice(0, 3).join(' ')}`,
      `Full Reach Stack (Instagram / TikTok): ${suggestedHashtags.join(' ')}`,
    ];
  } else {
    content = `${intro}\n\nWhen it comes to ${input.topic}, focusing on ${kw} helps ${input.targetAudience} eliminate guesswork and stay consistent across ${input.platform}.\n\n• Clarify your core weekly pillar\n• Batch-create in a ${input.tone.toLowerCase()} editorial voice\n• Track saves, replies, and meaningful conversions\n\n${ctas[0]}`;
    variations = [
      `Short Punchy Version:\n${intro} Focus on ${kw} and let ${input.businessName} streamline your workflow. ${ctas[1]}`,
      `Storytelling Version:\nLast quarter, ${input.targetAudience} told us ${input.topic} felt fragmented. That's why ${input.businessName} built a calmer system around ${kw}. ${ctas[2]}`,
    ];
  }

  return {
    provider: 'template-fallback',
    model: 'local-smart-studio',
    notice:
      'Running in Local Smart Studio mode because GEMINI_API_KEY is not configured in .env. Add GEMINI_API_KEY on the server for live Google Gemini AI generation.',
    headline: `${input.contentType} • ${input.platform} (${input.language})`,
    content,
    variations,
    suggestedHashtags,
    ctaSuggestions: ctas,
    qualityReport,
    strategyPlan,
  };
}

export async function generateAIContent(input: AIGenerateInput): Promise<AIGenerateResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  if (!apiKey) {
    return buildFallbackOutput(input);
  }

  const systemInstruction = `You are SocialFlow AI, a senior social media strategist, copywriter, and creative director.
Return ONLY valid JSON matching this shape (no markdown code fences):
{
  "headline": "short descriptive title",
  "content": "the primary generated output ready to use",
  "variations": ["variation 1", "variation 2"],
  "suggestedHashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5"],
  "ctaSuggestions": ["cta 1", "cta 2", "cta 3"],
  "qualityReport": null,
  "strategyPlan": null
}
If mode is "quality_check", populate "qualityReport" with {"overallScore": 0-100, "hookStrength": "...", "readability": "...", "ctaQuality": "...", "brandToneFit": "...", "platformSuitability": "...", "issues": ["..."], "improvedVersion": "..."}.
If mode is "strategy_calendar", populate "strategyPlan" with an array of 8 to 12 items: [{"dayOffset": 1, "title": "...", "platform": "Instagram", "category": "Educational", "format": "Carousel", "caption": "...", "hashtags": ["#Tag"]}].
Language rules: English (crisp natural English), Hindi (Devanagari script), Hinglish (natural conversational Hindi in Latin script mixed with English).`;

  const userPrompt = JSON.stringify(input);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const fallback = buildFallbackOutput(input);
      fallback.notice = `Gemini API returned status ${response.status}; used Local Smart Studio fallback.`;
      return fallback;
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<AIGenerateResult>;

    return {
      provider: 'gemini',
      model,
      headline: parsed.headline || `${input.contentType} • ${input.platform}`,
      content: parsed.content || buildFallbackOutput(input).content,
      variations: Array.isArray(parsed.variations) ? parsed.variations : [],
      suggestedHashtags: Array.isArray(parsed.suggestedHashtags) ? parsed.suggestedHashtags : [],
      ctaSuggestions: Array.isArray(parsed.ctaSuggestions) ? parsed.ctaSuggestions : [],
      qualityReport: parsed.qualityReport || undefined,
      strategyPlan: Array.isArray(parsed.strategyPlan) ? parsed.strategyPlan : undefined,
    };
  } catch (err) {
    console.error('Gemini request failed:', err);
    const fallback = buildFallbackOutput(input);
    fallback.notice = 'Could not reach Gemini API; used Local Smart Studio fallback.';
    return fallback;
  }
}

export interface StudioGenerateInput {
  workflow: string;
  workflowLabel: string;
  platform: string;
  duration: string;
  language: 'English' | 'Hindi' | 'Hinglish';
  tone: string;
  objective: string;
  topic: string;
  cta: string;
  productOrService: string;
  sourceText?: string;
  clientMemory: {
    businessName: string;
    industry: string;
    targetAudience: string;
    targetLocation: string;
    brandVoice: string;
    brandInstructions: string;
    wordsToAvoid: string;
    competitors: string;
    primaryKeywords: string;
  };
}

export async function generateStudioContentWithGemini(input: StudioGenerateInput): Promise<{
  provider: 'gemini' | 'template-fallback';
  model: string;
  headline: string;
  modeNotice: string;
  text: string;
  hashtags: string[];
  reelBreakdown?: Record<string, unknown>;
  adVersions?: Array<Record<string, unknown>>;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }

  const systemInstruction = `You are ZENVIO AI Creative Director & Senior Social Media Strategist.
CRITICAL RULE: Strictly use ONLY the supplied clientMemory for brand details; never invent or mention any other client or brand. Avoid words in clientMemory.wordsToAvoid.
Language rules:
- English: crisp natural modern English.
- Hindi: natural Hindi in Devanagari script.
- Hinglish: natural conversational Hindi mixed with English in Latin script.
Return ONLY valid JSON matching this schema (no markdown fences):
{
  "headline": "concise output title",
  "text": "complete formatted deliverable script, caption, strategy, ideas, or calendar ready to copy/edit",
  "hashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5", "#Tag6"],
  "reelBreakdown": null,
  "adVersions": null
}
If workflow is "reel_scripts", ALSO populate "reelBreakdown": {
  "openingHook": "...",
  "scenes": [{"timeRange":"0-3s","spokenDialogue":"...","visualDirection":"...","cameraInstruction":"...","actingExpression":"...","onScreenText":"...","transition":"..."}],
  "subtitleSuggestions": ["..."],
  "bgmDirection": "...",
  "strongCta": "...",
  "instagramCaption": "...",
  "hashtags": ["#Tag1", "#Tag2"]
}.
If workflow is "video_ad_scripts", ALSO populate "adVersions" as an array for durations "15s", "30s", "45s", "60s":
[{"duration":"15s","hook":"...","problem":"...","productIntro":"...","benefits":["...","..."],"trustMessage":"...","offer":"...","enquiryCta":"...","fullScript":"..."}].`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as {
    headline?: string;
    text?: string;
    hashtags?: string[];
    reelBreakdown?: Record<string, unknown> | null;
    adVersions?: Array<Record<string, unknown>> | null;
  };

  return {
    provider: 'gemini',
    model,
    headline: parsed.headline || `${input.clientMemory.businessName} — ${input.workflowLabel}`,
    modeNotice: `Live Google Gemini (${model}) • Isolated Client Memory: ${input.clientMemory.businessName}`,
    text: parsed.text || '',
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : [],
    reelBreakdown: parsed.reelBreakdown || undefined,
    adVersions: Array.isArray(parsed.adVersions) ? parsed.adVersions : undefined,
  };
}
