import { useEffect, useState } from 'react';
import { Sparkles, FileText, Megaphone } from 'lucide-react';
import { PageHeader } from '../../components/ui/DesignSystem';
import { AdvancedAIStudioPage } from './AdvancedAIStudioPage';
import { PostsPublishingPage } from './PostsPublishingPage';
import { ClientCampaignsPage } from './TasksAndOperationsPages';
import type { AgencyPost, SocialChannel } from '../../types/agency';

export type ContentStudioTab = 'ai-studio' | 'posts' | 'campaigns';

export function ContentStudioHubPage({
  defaultTab = 'ai-studio',
  initialPost,
  initialDate,
  prefillDraft,
  onPrefillDraft,
  onClearPrefill,
  onOpenApprovals,
  notify,
}: {
  defaultTab?: ContentStudioTab;
  initialPost?: AgencyPost | null;
  initialDate?: string;
  prefillDraft?: {
    title: string;
    caption: string;
    hashtags: string[];
    platform: SocialChannel;
    mediaUrl?: string;
  } | null;
  onPrefillDraft: (draft: {
    title: string;
    caption: string;
    hashtags: string[];
    platform: SocialChannel;
    mediaUrl?: string;
  }) => void;
  onClearPrefill: () => void;
  onOpenApprovals: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<ContentStudioTab>(defaultTab);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Creative & Publishing Operations"
        title="Content Studio"
        subtitle="Generate client-aware AI scripts, compose multi-platform posts, and organize campaigns."
        actions={
          <div className="flex rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
            {(
              [
                ['ai-studio', 'AI Studio', Sparkles],
                ['posts', 'Posts & Queue', FileText],
                ['campaigns', 'Campaigns', Megaphone],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 font-medium ${
                  tab === id ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#3730A3]" />
                {label}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'ai-studio' && (
        <AdvancedAIStudioPage
          onUseInComposer={(draft) => {
            onPrefillDraft(draft);
            setTab('posts');
            notify('info', `Loaded "${draft.title}" into Post Composer.`);
          }}
          notify={notify}
        />
      )}

      {tab === 'posts' && (
        <PostsPublishingPage
          initialPost={initialPost}
          initialDate={initialDate}
          prefillDraft={prefillDraft}
          onClearPrefill={onClearPrefill}
          onOpenApprovals={onOpenApprovals}
          notify={notify}
        />
      )}

      {tab === 'campaigns' && <ClientCampaignsPage notify={notify} />}
    </div>
  );
}
