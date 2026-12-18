import type { ClientAccount, SocialChannel } from '../types/agency';

export type AIWorkflowId =
  | 'instagram_captions'
  | 'reel_scripts'
  | 'video_ad_scripts'
  | 'content_ideas'
  | 'hashtag_research'
  | 'content_repurposing'
  | 'creative_briefs'
  | 'marketing_strategies'
  | 'calendar_generation'
  | 'competitor_analysis'
  | 'social_ad_copy'
  | 'video_storyboards';

export const AI_WORKFLOWS: Array<{
  id: AIWorkflowId;
  code: string;
  label: string;
  category: 'Copy & Captions' | 'Video & Scripts' | 'Strategy & Research';
  description: string;
}> = [
  {
    id: 'instagram_captions',
    code: 'A',
    label: 'Instagram Captions',
    category: 'Copy & Captions',
    description: 'Hook, story body, CTA & client-matched hashtags',
  },
  {
    id: 'reel_scripts',
    code: 'B',
    label: 'Reel Scripts',
    category: 'Video & Scripts',
    description: 'Scene-by-scene dialogue, camera, acting, text & BGM',
  },
  {
    id: 'video_ad_scripts',
    code: 'C',
    label: 'Video Advertisement Scripts',
    category: 'Video & Scripts',
    description: '15s, 30s, 45s & 60s conversion ad scripts',
  },
  {
    id: 'content_ideas',
    code: 'D',
    label: 'Content Ideas',
    category: 'Strategy & Research',
    description: 'High-intent content pillars & campaign concepts',
  },
  {
    id: 'hashtag_research',
    code: 'E',
    label: 'Hashtag Research',
    category: 'Copy & Captions',
    description: 'Niche, local, mid-tier & branded hashtag clusters',
  },
  {
    id: 'content_repurposing',
    code: 'F',
    label: 'Content Repurposing',
    category: 'Copy & Captions',
    description: 'Adapt one core message across multiple platforms',
  },
  {
    id: 'creative_briefs',
    code: 'G',
    label: 'Creative Briefs',
    category: 'Strategy & Research',
    description: 'Visual palette, typography, mood & shoot checklist',
  },
  {
    id: 'marketing_strategies',
    code: 'H',
    label: 'Marketing Strategies',
    category: 'Strategy & Research',
    description: 'Funnel roadmap tailored to client goals & location',
  },
  {
    id: 'calendar_generation',
    code: 'I',
    label: 'Content Calendar Generation',
    category: 'Strategy & Research',
    description: '2-week structured client publishing schedule',
  },
  {
    id: 'competitor_analysis',
    code: 'J',
    label: 'Competitor Content Analysis',
    category: 'Strategy & Research',
    description: 'Positioning gaps against named client competitors',
  },
  {
    id: 'social_ad_copy',
    code: 'K',
    label: 'Social Media Ad Copy',
    category: 'Copy & Captions',
    description: 'Primary text, headlines & high-CTR conversion variations',
  },
  {
    id: 'video_storyboards',
    code: 'L',
    label: 'Video Storyboards',
    category: 'Video & Scripts',
    description: 'Frame-by-frame visual shot list & motion cues',
  },
];

export const AI_TONES = [
  'Professional',
  'Funny',
  'Relatable',
  'Emotional',
  'Educational',
  'Promotional',
  'Storytelling',
  'Premium Luxury',
  'Desi Conversational',
] as const;

export const AI_LANGUAGES = ['English', 'Hindi', 'Hinglish'] as const;

export interface AIStudioInput {
  workflow: AIWorkflowId;
  client: ClientAccount;
  productOrService: string;
  platform: SocialChannel;
  duration: '15s' | '30s' | '45s' | '60s' | '90s';
  language: (typeof AI_LANGUAGES)[number];
  tone: (typeof AI_TONES)[number];
  objective: string;
  topic: string;
  cta: string;
  sourceText?: string;
}

export interface ReelScriptBreakdown {
  openingHook: string;
  scenes: Array<{
    timeRange: string;
    spokenDialogue: string;
    visualDirection: string;
    cameraInstruction: string;
    actingExpression: string;
    onScreenText: string;
    transition: string;
  }>;
  subtitleSuggestions: string[];
  bgmDirection: string;
  strongCta: string;
  instagramCaption: string;
  hashtags: string[];
}

export interface AdScriptVersion {
  duration: '15s' | '30s' | '45s' | '60s';
  hook: string;
  problem: string;
  productIntro: string;
  benefits: string[];
  trustMessage: string;
  offer: string;
  enquiryCta: string;
  fullScript: string;
}

export interface AIStudioOutput {
  headline: string;
  modeNotice: string;
  promptTemplateUsed: string;
  text: string;
  hashtags: string[];
  reelBreakdown?: ReelScriptBreakdown;
  adVersions?: AdScriptVersion[];
}

function buildHashtags(client: ClientAccount, topic: string): string[] {
  const brandTag = `#${client.businessName.replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`;
  const kwTags = client.primaryKeywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => `#${k.replace(/[^A-Za-z0-9]/g, '')}`);
  const topicTag = `#${topic
    .split(/\s+/)
    .slice(0, 2)
    .join('')
    .replace(/[^A-Za-z0-9]/g, '')}`;
  const locTag = `#${client.targetLocation.split(',')[0].replace(/[^A-Za-z0-9]/g, '')}`;
  return Array.from(
    new Set([brandTag, ...kwTags, topicTag, locTag, '#ZENVIO'].filter((t) => t.length > 2))
  ).slice(0, 10);
}

function voiceLine(
  lang: 'English' | 'Hindi' | 'Hinglish',
  en: string,
  hi: string,
  hinglish: string
): string {
  if (lang === 'Hindi') return hi;
  if (lang === 'Hinglish') return hinglish;
  return en;
}

export function generateAgencyAIContent(input: AIStudioInput): AIStudioOutput {
  const { client, workflow, productOrService, platform, duration, language, tone, objective, topic, cta } =
    input;
  const prod = productOrService.trim() || client.products || client.mainServices;
  const hashtags = buildHashtags(client, topic || prod);
  const firstLocation = client.targetLocation.split(',')[0].trim();

  const promptTemplateUsed = [
    `[SYSTEM MEMORY — CLIENT ISOLATED: ${client.businessName}]`,
    `Industry: ${client.industry} | Audience: ${client.targetAudience} | Location: ${client.targetLocation}`,
    `Products/Services: ${prod} | Brand Voice: ${client.brandVoice} | Tone: ${tone}`,
    `Goal: ${objective || client.primaryMarketingGoal} | Avoid: ${client.wordsToAvoid || 'None'}`,
    `Guidelines: ${client.brandInstructions}`,
    `[TASK]: Workflow=${workflow} | Platform=${platform} | Duration=${duration} | Language=${language} | Topic=${topic} | CTA=${cta}`,
  ].join('\n');

  const modeNotice = `Demo Generation (Local Client Memory for "${client.businessName}" — No external Gemini/AI API connected yet)`;

  if (workflow === 'reel_scripts') {
    const hook = voiceLine(
      language,
      `Stop scrolling if you are in ${firstLocation} and looking for trusted ${prod}!`,
      `${firstLocation} में अगर आप सही ${prod} ढूँढ रहे हैं, तो यह 30 सेकंड आपका निर्णय बदल सकते हैं!`,
      `${firstLocation} mein agar aap best ${prod} dhoondh rahe hain, toh yeh video miss mat kijiye!`
    );
    const mid = voiceLine(
      language,
      `At ${client.businessName}, ${topic || prod} is built specifically for ${client.targetAudience}—combining ${client.mainServices}.`,
      `${client.businessName} में हम ${client.targetAudience} के लिए ${prod} और ${client.mainServices} पर विशेष ध्यान देते हैं।`,
      `${client.businessName} mein hum ${client.targetAudience} ke liye ${prod} aur ${client.mainServices} practical tareeke se deliver karte hain.`
    );
    const closeLine = voiceLine(
      language,
      `${cta || client.primaryMarketingGoal} — message ${client.businessName} (${client.phoneNumber || 'DM us'}) today.`,
      `${cta || client.primaryMarketingGoal} — आज ही ${client.businessName} (${client.phoneNumber || 'DM'}) पर संपर्क करें।`,
      `${cta || client.primaryMarketingGoal} — aaj hi ${client.businessName} ko DM ya ${client.phoneNumber || 'call'} kijiye!`
    );

    const reelBreakdown: ReelScriptBreakdown = {
      openingHook: hook,
      scenes: [
        {
          timeRange: '0:00 – 0:04',
          spokenDialogue: hook,
          visualDirection: `Founder or presenter steps into frame inside ${client.businessName} workspace/studio`,
          cameraInstruction: 'Eye-level close-up (50mm), slight push-in to 105%',
          actingExpression: 'Confident eye contact, raised eyebrow on hook question',
          onScreenText: `${firstLocation}: Wait Before You Choose!`,
          transition: 'Snap whip-pan cut to B-roll',
        },
        {
          timeRange: '0:04 – 0:18',
          spokenDialogue: mid,
          visualDirection: `Show real proof: ${prod} in action + ${client.mainServices} highlights`,
          cameraInstruction: 'Smooth gimbal medium shot + 2s macro detail cutaways',
          actingExpression: 'Warm, reassuring smile; open-hand gesture explaining value',
          onScreenText: `Why ${client.businessName} • ${tone} Approach`,
          transition: 'Clean match-cut synced to beat drop',
        },
        {
          timeRange: '0:18 – ' + (duration === '15s' ? '0:15' : `0:${duration.replace('s', '')}`),
          spokenDialogue: closeLine,
          visualDirection: `Display brand colors (${client.brandColours.join(', ')}), address & contact CTA card`,
          cameraInstruction: 'Static locked hero frame with clean bottom lower-third space',
          actingExpression: 'Direct nod, pointing gently toward caption/CTA overlay',
          onScreenText: cta || client.primaryMarketingGoal,
          transition: 'Smooth cross-fade into end logo card',
        },
      ],
      subtitleSuggestions: [
        'Use bold clean subtitles in high-contrast charcoal (#292824) on warm ivory pill background',
        `Highlight keywords ("${client.primaryKeywords.split(',')[0] || prod}") in ${client.brandColours[0] || '#B08D57'}`,
      ],
      bgmDirection:
        tone === 'Premium Luxury'
          ? 'Minimal acoustic piano & warm ambient pulse (90 BPM, -18dB under dialogue)'
          : 'Upbeat modern indie-lo-fi groove (108 BPM) with subtle whoosh SFX on cuts',
      strongCta: closeLine,
      instagramCaption: `${hook}\n\n${mid}\n\n${client.brandInstructions}\n\n👉 ${closeLine}`,
      hashtags,
    };

    const text = [
      `REEL SCRIPT (${duration} • ${language} • ${tone} Tone)`,
      `Client Memory: ${client.businessName} (${client.industry})`,
      `\n1. STRONG OPENING HOOK:\n${reelBreakdown.openingHook}`,
      `\n2. SCENE-BY-SCENE BREAKDOWN:`,
      ...reelBreakdown.scenes.map(
        (s, idx) =>
          `\n[Scene ${idx + 1} | ${s.timeRange}]\nDialogue: "${s.spokenDialogue}"\nVisual: ${s.visualDirection}\nCamera: ${s.cameraInstruction}\nActing: ${s.actingExpression}\nOn-Screen Text: ${s.onScreenText}\nTransition: ${s.transition}`
      ),
      `\n3. SUBTITLES & BGM:\n- Subtitles: ${reelBreakdown.subtitleSuggestions.join(' ')}\n- Music: ${reelBreakdown.bgmDirection}`,
      `\n4. INSTAGRAM CAPTION:\n${reelBreakdown.instagramCaption}`,
      `\n5. HASHTAGS:\n${hashtags.join(' ')}`,
    ].join('\n');

    return {
      headline: `${client.businessName} — ${duration} ${language} Reel Script`,
      modeNotice,
      promptTemplateUsed,
      text,
      hashtags,
      reelBreakdown,
    };
  }

  if (workflow === 'video_ad_scripts') {
    const durations: Array<'15s' | '30s' | '45s' | '60s'> = ['15s', '30s', '45s', '60s'];
    const adVersions: AdScriptVersion[] = durations.map((d) => {
      const hook = voiceLine(
        language,
        `Still struggling to find reliable ${prod} in ${firstLocation}?`,
        `${firstLocation} में भरोसेमंद ${prod} की तलाश खत्म हुई!`,
        `${firstLocation} mein sahi ${prod} dhoondhte hue thak gaye hain?`
      );
      const problem = `Most ${client.targetAudience} waste time and budget without structured results or guidance.`;
      const intro = `Meet ${client.businessName} — ${client.businessDescription}`;
      const benefits = [
        `Tailored ${prod} built for ${client.targetAudience}`,
        client.mainServices,
        `Backed by ${client.brandVoice} local support in ${firstLocation}`,
      ];
      const trust = `Trusted across ${firstLocation} with transparent guidance and real outcomes.`;
      const offer =
        d === '15s'
          ? `Book your priority consultation with ${client.businessName} this week.`
          : `Limited-seat intake & complimentary discovery walkthrough at ${client.businessAddress || client.businessName}.`;
      const enquiryCta = cta || `${client.primaryMarketingGoal} — Call/WhatsApp ${client.phoneNumber || 'us'} now!`;
      const fullScript = [
        `[${d.toUpperCase()} AD SCRIPT — ${client.businessName} | ${language} | ${tone}]`,
        `• HOOK: ${hook}`,
        `• PROBLEM: ${problem}`,
        `• INTRO: ${intro}`,
        `• BENEFITS: ${benefits.join(' | ')}`,
        `• TRUST: ${trust}`,
        ...(d !== '15s' ? [`• OFFER: ${offer}`] : []),
        `• ENQUIRY CTA: ${enquiryCta}`,
      ].join('\n');
      return {
        duration: d,
        hook,
        problem,
        productIntro: intro,
        benefits,
        trustMessage: trust,
        offer,
        enquiryCta,
        fullScript,
      };
    });

    return {
      headline: `${client.businessName} — Video Ad Script Suite (15s / 30s / 45s / 60s)`,
      modeNotice,
      promptTemplateUsed,
      text: adVersions.map((v) => v.fullScript).join('\n\n---\n\n'),
      hashtags,
      adVersions,
    };
  }

  const label = AI_WORKFLOWS.find((w) => w.id === workflow)?.label || 'AI Studio';
  const bodies: Record<Exclude<AIWorkflowId, 'reel_scripts' | 'video_ad_scripts'>, string> = {
    instagram_captions: [
      voiceLine(
        language,
        `Why ${client.targetAudience} in ${firstLocation} choose ${client.businessName} for ${topic || prod}:`,
        `${firstLocation} में ${client.targetAudience} के लिए ${client.businessName} क्यों है सबसे भरोसेमंद विकल्प:`,
        `${firstLocation} mein ${client.targetAudience} ke liye ${client.businessName} kyun best choice hai:`
      ),
      `\n• ${prod}\n• ${client.mainServices}\n• Built with a ${tone.toLowerCase()} approach (${client.brandVoice})`,
      `\n📌 ${cta || client.primaryMarketingGoal}\n${client.businessAddress ? `📍 ${client.businessAddress}` : ''} ${client.phoneNumber ? `| 📞 ${client.phoneNumber}` : ''}`,
      `\nNote: Avoids restricted phrases (${client.wordsToAvoid || 'none listed'}).`,
    ].join('\n'),
    content_ideas: [
      `5 CLIENT-TAILORED CONTENT IDEAS FOR ${client.businessName.toUpperCase()}:`,
      `1. [Reel] Behind-the-scenes look at ${prod} for ${client.targetAudience}`,
      `2. [Carousel] Top 5 mistakes ${client.targetAudience} make before choosing ${client.industry}`,
      `3. [Testimonial] Real outcome spotlight from ${firstLocation}`,
      `4. [Educational Post] Quick checklist covering ${client.primaryKeywords}`,
      `5. [Promotional CTA] Direct walkthrough of ${client.mainServices} — CTA: ${cta || client.primaryMarketingGoal}`,
    ].join('\n'),
    hashtag_research: [
      `CURATED HASHTAG CLUSTERS FOR ${client.businessName}:`,
      `• Branded: #${client.businessName.replace(/[^A-Za-z0-9]/g, '')}`,
      `• Local Intent (${firstLocation}): #${firstLocation.replace(/[^A-Za-z0-9]/g, '')} #${firstLocation.replace(/[^A-Za-z0-9]/g, '')}Business`,
      `• Core Keywords: ${hashtags.join(' ')}`,
    ].join('\n'),
    content_repurposing: [
      `REPURPOSED MULTI-PLATFORM PACK (${client.businessName}):`,
      `Source: "${(input.sourceText || topic || prod).slice(0, 140)}"`,
      `\n[Instagram Carousel]: Slide 1 Hook + 3 takeaway bullets + "${cta || client.primaryMarketingGoal}"`,
      `\n[LinkedIn Post]: Strategic breakdown for ${client.targetAudience} focusing on ${objective || client.primaryMarketingGoal}.`,
      `\n[Threads / X]: Crisp 220-char insight + enquiry link (${client.businessWebsite || 'DM'}).`,
    ].join('\n'),
    creative_briefs: [
      `CREATIVE BRIEF — ${client.businessName}`,
      `• Campaign Goal: ${objective || client.primaryMarketingGoal}`,
      `• Target Persona: ${client.targetAudience} (${client.targetLocation})`,
      `• Visual Palette: ${client.brandColours.join(', ')} | Fonts: ${client.preferredFonts}`,
      `• Copy Tone: ${tone} (${client.brandVoice})`,
      `• Guardrails: ${client.brandInstructions} | Avoid: ${client.wordsToAvoid}`,
    ].join('\n'),
    marketing_strategies: [
      `30-DAY FUNNEL STRATEGY FOR ${client.businessName}:`,
      `• Top of Funnel (40%): Relatable Reels & educational posts targeting ${firstLocation}`,
      `• Middle of Funnel (35%): Proof carousels showcasing ${prod} & ${client.mainServices}`,
      `• Bottom of Funnel (25%): Direct enquiry Stories & conversion ads ("${cta || client.primaryMarketingGoal}")`,
    ].join('\n'),
    calendar_generation: [
      `2-WEEK CLIENT CALENDAR PLAN — ${client.businessName}:`,
      `Week 1 Mon (${platform}): Educational Carousel — ${topic || prod}`,
      `Week 1 Wed (Instagram): 30s ${language} Reel — ${client.mainServices}`,
      `Week 1 Fri (${platform}): Proof / Testimonial Post — ${firstLocation} Highlight`,
      `Week 2 Mon (${platform}): Myth vs Fact Guide — ${client.primaryKeywords}`,
      `Week 2 Thu (${platform}): Direct Offer / CTA Post — ${cta || client.primaryMarketingGoal}`,
    ].join('\n'),
    competitor_analysis: [
      `COMPETITOR CONTENT BENCHMARK — ${client.businessName}`,
      `Tracked Competitors: ${client.competitors || 'Regional category leaders'}`,
      `• Gap Opportunity: Most competitors post generic flyers; ${client.businessName} can win with ${language} ${tone} storytelling + clear proof of ${prod}.`,
      `• Differentiator to Highlight: ${client.brandInstructions}`,
    ].join('\n'),
    social_ad_copy: [
      `PRIMARY AD COPY (${platform} • ${tone}):`,
      `"${topic || prod} designed for ${client.targetAudience} in ${firstLocation}. Experience ${client.mainServices} at ${client.businessName}."`,
      `• Headline A: ${client.businessName} — ${prod.split(',')[0]}`,
      `• Headline B: ${cta || client.primaryMarketingGoal}`,
      `• Description: ${client.businessAddress || firstLocation} | ${client.phoneNumber || 'Book Now'}`,
    ].join('\n'),
    video_storyboards: [
      `FRAME-BY-FRAME STORYBOARD — ${client.businessName} (${duration})`,
      `Frame 1 (0–4s): Wide establishing shot + bold ${client.preferredFonts} title card`,
      `Frame 2 (4–12s): Over-the-shoulder detail of ${prod} in real environment`,
      `Frame 3 (12–22s): Presenter explains benefit #1 & #2 with clean lower-thirds`,
      `Frame 4 (End): Brand end-slate in ${client.brandColours[0] || '#B08D57'} with ${cta || client.primaryMarketingGoal}`,
    ].join('\n'),
  };

  return {
    headline: `${client.businessName} — ${label}`,
    modeNotice,
    promptTemplateUsed,
    text: bodies[workflow],
    hashtags,
  };
}

export interface IAIProvider {
  providerId: string;
  displayName: string;
  isLive: boolean;
  generate: (input: Parameters<typeof generateAgencyAIContent>[0]) => AIStudioOutput;
}

export const LocalDemoAIProvider: IAIProvider = {
  providerId: 'zenvio-local-demo',
  displayName: 'ZENVIO Local Demo Studio',
  isLive: false,
  generate: generateAgencyAIContent,
};

export function getActiveAIProvider(): IAIProvider {
  return LocalDemoAIProvider;
}
