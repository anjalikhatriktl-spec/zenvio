import { db } from '../../db.ts';
import { decryptOAuthToken } from '../utils/cryptoUtils.ts';
import { isTokenExpired } from './socialOAuthService.ts';

export interface ClientAnalyticsResponse {
  clientId: string;
  range: string;
  liveMetricsAvailable: boolean;
  statusMessage: string;
  connectedAccountsCount: number;
  planningAccountsCount: number;
  accountsSummary: Array<{
    id: string;
    platform: string;
    handle: string;
    connectionMode: string;
    status: string;
    tokenExpired: boolean;
    liveMetricsSupported: boolean;
  }>;
  livePlatformMetrics: Array<{
    platform: string;
    followers: number | null;
    impressions: number | null;
    reach: number | null;
    engagement: number | null;
    sourceNote: string;
  }>;
  workspacePostCounts: {
    total: number;
    draft: number;
    pendingApproval: number;
    approved: number;
    scheduled: number;
    published: number;
  };
}

export async function fetchRealClientAnalytics(
  clientId: string,
  range = '30d'
): Promise<ClientAnalyticsResponse> {
  const socialRows = db
    .prepare(`SELECT * FROM z_social_accounts WHERE client_id = ? ORDER BY created_at DESC`)
    .all(clientId) as Array<Record<string, unknown>>;

  const postRows = db
    .prepare(`SELECT status FROM z_posts WHERE client_id = ?`)
    .all(clientId) as Array<{ status: string }>;

  const workspacePostCounts = {
    total: postRows.length,
    draft: postRows.filter((p) => p.status === 'Draft').length,
    pendingApproval: postRows.filter(
      (p) => p.status === 'Pending Approval' || p.status === 'Internal Review'
    ).length,
    approved: postRows.filter(
      (p) => p.status === 'Approved' || p.status === 'Ready to Publish'
    ).length,
    scheduled: postRows.filter((p) => p.status === 'Scheduled').length,
    published: postRows.filter((p) => p.status === 'Published').length,
  };

  let connectedCount = 0;
  let planningCount = 0;
  const livePlatformMetrics: ClientAnalyticsResponse['livePlatformMetrics'] = [];
  const accountsSummary: ClientAnalyticsResponse['accountsSummary'] = [];

  for (const row of socialRows) {
    const mode = String(row.connection_mode || 'planning_profile');
    const platform = String(row.platform);
    const enc = String(row.oauth_token_enc || '');
    const exp = String(row.token_expires_at || '');
    const expired = mode === 'oauth_connected' && isTokenExpired(exp);

    accountsSummary.push({
      id: String(row.id),
      platform,
      handle: String(row.handle),
      connectionMode: mode,
      status: expired ? 'Token Expired (Reconnect)' : String(row.status),
      tokenExpired: expired,
      liveMetricsSupported: ['Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'Pinterest'].includes(
        platform
      ),
    });

    if (mode !== 'oauth_connected' || !enc || expired) {
      planningCount += 1;
      continue;
    }

    connectedCount += 1;
    const token = decryptOAuthToken(enc);
    if (!token) {
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: 'Stored OAuth token could not be decrypted; reconnect required.',
      });
      continue;
    }

    try {
      if (platform === 'YouTube') {
        const ytRes = await fetch(
          'https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true',
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (ytRes.ok) {
          const ytJson = (await ytRes.json()) as {
            items?: Array<{ statistics?: { subscriberCount?: string; viewCount?: string } }>;
          };
          const stats = ytJson.items?.[0]?.statistics;
          livePlatformMetrics.push({
            platform,
            followers: stats?.subscriberCount ? Number(stats.subscriberCount) : null,
            impressions: stats?.viewCount ? Number(stats.viewCount) : null,
            reach: null,
            engagement: null,
            sourceNote: 'Live YouTube Data API v3',
          });
          continue;
        }
      }
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: `${platform} insights unavailable until Page/Channel API permissions are approved.`,
      });
    } catch {
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: `Could not reach ${platform} Insights API.`,
      });
    }
  }

  return {
    clientId,
    range,
    liveMetricsAvailable: livePlatformMetrics.some(
      (m) => m.followers !== null || m.impressions !== null
    ),
    statusMessage:
      connectedCount === 0
        ? 'No authorized OAuth social accounts connected for this client. Live reach/impression metrics are unavailable (never fabricated); workspace post counts below reflect real database records.'
        : 'Queried connected social accounts via official platform APIs.',
    connectedAccountsCount: connectedCount,
    planningAccountsCount: planningCount,
    accountsSummary,
    livePlatformMetrics,
    workspacePostCounts,
  };
}
