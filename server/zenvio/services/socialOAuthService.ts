import crypto from 'node:crypto';
import { db } from '../../db.ts';
import { decryptOAuthToken, encryptOAuthToken } from '../utils/cryptoUtils.ts';

export interface OAuthPlatformSpec {
  platform: 'Instagram' | 'Facebook' | 'LinkedIn' | 'YouTube' | 'Pinterest';
  envId: string;
  envSecret: string;
  authBaseUrl: string;
  tokenEndpoint: string;
  scopes: string[];
  publishingCapabilities: string[];
  limitationsNote: string;
}

export const OAUTH_PLATFORM_SPECS: Record<string, OAuthPlatformSpec> = {
  Instagram: {
    platform: 'Instagram',
    envId: 'META_CLIENT_ID',
    envSecret: 'META_CLIENT_SECRET',
    authBaseUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    tokenEndpoint: 'https://graph.facebook.com/v21.0/oauth/access_token',
    scopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list', 'instagram_manage_insights'],
    publishingCapabilities: ['Single Image', 'Carousel', 'Reels (with public video URL)'],
    limitationsNote:
      'Requires Meta Business or Creator Instagram account linked to a Facebook Page + Meta App Review.',
  },
  Facebook: {
    platform: 'Facebook',
    envId: 'META_CLIENT_ID',
    envSecret: 'META_CLIENT_SECRET',
    authBaseUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    tokenEndpoint: 'https://graph.facebook.com/v21.0/oauth/access_token',
    scopes: ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list'],
    publishingCapabilities: ['Text/Link Post', 'Single Image', 'Video'],
    limitationsNote: 'Requires Meta App Review for Page posting and Page insights.',
  },
  LinkedIn: {
    platform: 'LinkedIn',
    envId: 'LINKEDIN_CLIENT_ID',
    envSecret: 'LINKEDIN_CLIENT_SECRET',
    authBaseUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenEndpoint: 'https://www.linkedin.com/oauth/v2/accessToken',
    scopes: ['openid', 'profile', 'w_member_social'],
    publishingCapabilities: ['Text/Link Post', 'Image Share'],
    limitationsNote: 'Organization/Company Page analytics require LinkedIn Community Management API approval.',
  },
  YouTube: {
    platform: 'YouTube',
    envId: 'GOOGLE_CLIENT_ID',
    envSecret: 'GOOGLE_CLIENT_SECRET',
    authBaseUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
    ],
    publishingCapabilities: ['Videos', 'Shorts'],
    limitationsNote: 'Unverified Google OAuth apps restrict uploaded videos to private mode until verified.',
  },
  Pinterest: {
    platform: 'Pinterest',
    envId: 'PINTEREST_CLIENT_ID',
    envSecret: 'PINTEREST_CLIENT_SECRET',
    authBaseUrl: 'https://www.pinterest.com/oauth/',
    tokenEndpoint: 'https://api.pinterest.com/v5/oauth/token',
    scopes: ['boards:read', 'pins:read', 'pins:write'],
    publishingCapabilities: ['Pins (Image or Video with target Board ID)'],
    limitationsNote: 'Requires Pinterest API v5 Standard Access for production publishing.',
  },
};

const STATE_SECRET =
  process.env.OAUTH_STATE_SECRET ||
  process.env.SESSION_SECRET ||
  'zenvio-dev-secret-change-in-production-2026';

export interface OAuthStatePayload {
  clientId: string;
  platform: string;
  actorId: string;
  nonce: string;
  exp: number;
}

export function createSignedOAuthState(clientId: string, platform: string, actorId: string): string {
  const payload: OAuthStatePayload = {
    clientId,
    platform,
    actorId,
    nonce: crypto.randomBytes(10).toString('hex'),
    exp: Date.now() + 15 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', STATE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedOAuthState(stateToken: string): OAuthStatePayload | null {
  if (!stateToken || !stateToken.includes('.')) return null;
  const [encoded, sig] = stateToken.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', STATE_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OAuthStatePayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getOAuthReadinessSummary() {
  return Object.values(OAUTH_PLATFORM_SPECS).map((spec) => ({
    platform: spec.platform,
    configured: Boolean(process.env[spec.envId]?.trim() && process.env[spec.envSecret]?.trim()),
    requiredEnvVars: [spec.envId, spec.envSecret],
    scopes: spec.scopes,
    publishingCapabilities: spec.publishingCapabilities,
    note: spec.limitationsNote,
  }));
}

export function buildOAuthAuthorizationUrl(input: {
  platform: string;
  clientId: string;
  actorId: string;
  appUrl: string;
}):
  | { configured: true; authorizationUrl: string; state: string; scopes: string[] }
  | { configured: false; spec: OAuthPlatformSpec } {
  const spec = OAUTH_PLATFORM_SPECS[input.platform];
  if (!spec) {
    throw new Error(`Unsupported OAuth platform "${input.platform}".`);
  }
  const clientKey = process.env[spec.envId]?.trim();
  const clientSecret = process.env[spec.envSecret]?.trim();
  if (!clientKey || !clientSecret) {
    return { configured: false, spec };
  }

  const state = createSignedOAuthState(input.clientId, input.platform, input.actorId);
  const redirectUri = `${input.appUrl}/api/zenvio/oauth/${encodeURIComponent(input.platform)}/callback`;
  const params = new URLSearchParams({
    client_id: clientKey,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: spec.scopes.join(' '),
    state,
  });
  if (input.platform === 'YouTube') {
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
  }
  return {
    configured: true,
    authorizationUrl: `${spec.authBaseUrl}?${params.toString()}`,
    state,
    scopes: spec.scopes,
  };
}

export async function exchangeOAuthCallbackCode(input: {
  platform: string;
  code: string;
  stateToken: string;
  appUrl: string;
}): Promise<{ ok: true; accountId: string; clientId: string; expiresAt: string } | { ok: false; error: string; status: number }> {
  const spec = OAUTH_PLATFORM_SPECS[input.platform];
  if (!spec) return { ok: false, error: 'Unsupported OAuth platform.', status: 400 };

  const statePayload = verifySignedOAuthState(input.stateToken);
  if (!statePayload || statePayload.platform !== input.platform) {
    return { ok: false, error: 'Invalid or expired OAuth state parameter.', status: 400 };
  }

  const clientKey = process.env[spec.envId]?.trim();
  const clientSecret = process.env[spec.envSecret]?.trim();
  if (!clientKey || !clientSecret) {
    return {
      ok: false,
      error: `${input.platform} OAuth credentials (${spec.envId} / ${spec.envSecret}) are not configured on the server.`,
      status: 501,
    };
  }

  const redirectUri = `${input.appUrl}/api/zenvio/oauth/${encodeURIComponent(input.platform)}/callback`;
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: redirectUri,
      client_id: clientKey,
      client_secret: clientSecret,
    });

    const tokenRes = await fetch(spec.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      return {
        ok: false,
        error: `${input.platform} OAuth token exchange failed (HTTP ${tokenRes.status}): ${txt.slice(0, 160)}`,
        status: 502,
      };
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokenJson.access_token) {
      return { ok: false, error: `${input.platform} response did not include an access_token.`, status: 502 };
    }

    const expiresAt = tokenJson.expires_in
      ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
      : new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString();

    const encAccess = encryptOAuthToken(tokenJson.access_token);
    const encRefresh = tokenJson.refresh_token ? encryptOAuthToken(tokenJson.refresh_token) : '';

    const existing = db
      .prepare(`SELECT id FROM z_social_accounts WHERE client_id = ? AND platform = ? LIMIT 1`)
      .get(statePayload.clientId, input.platform) as { id: string } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE z_social_accounts
         SET connection_mode = 'oauth_connected', status = 'Connected', oauth_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?, last_error = ''
         WHERE id = ?`
      ).run(encAccess, encRefresh, expiresAt, existing.id);
      return { ok: true, accountId: existing.id, clientId: statePayload.clientId, expiresAt };
    }

    const newId = `sa_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, connection_mode, oauth_token_enc, refresh_token_enc, token_expires_at)
       VALUES (?, ?, ?, ?, ?, 'Connected', 0, 'oauth_connected', ?, ?, ?)`
    ).run(
      newId,
      statePayload.clientId,
      input.platform,
      `${input.platform} Official Account`,
      `@${input.platform.toLowerCase()}`,
      encAccess,
      encRefresh,
      expiresAt
    );
    return { ok: true, accountId: newId, clientId: statePayload.clientId, expiresAt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during OAuth exchange.',
      status: 502,
    };
  }
}

export function isTokenExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  return !Number.isNaN(parsed) && Date.now() >= parsed;
}

export async function refreshStoredOAuthAccount(
  accountId: string,
  clientId: string
): Promise<{ ok: boolean; status: string; message: string }> {
  const row = db
    .prepare(`SELECT * FROM z_social_accounts WHERE id = ? AND client_id = ?`)
    .get(accountId, clientId) as Record<string, unknown> | undefined;
  if (!row) return { ok: false, status: 'Not Found', message: 'Social account not found.' };

  const platform = String(row.platform);
  const spec = OAUTH_PLATFORM_SPECS[platform];
  const mode = String(row.connection_mode || 'planning_profile');
  if (mode !== 'oauth_connected' || !row.oauth_token_enc) {
    return {
      ok: false,
      status: 'Planning Profile',
      message: `${platform} is in Planning Profile mode — connect official OAuth first (never simulated).`,
    };
  }

  const refreshEnc = String(row.refresh_token_enc || '');
  const expiresAt = String(row.token_expires_at || '');
  if (!refreshEnc) {
    if (isTokenExpired(expiresAt)) {
      db.prepare(`UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = 'Access token expired and no refresh token is available.' WHERE id = ?`).run(
        accountId
      );
      return {
        ok: false,
        status: 'Token Expired (Reconnect)',
        message: `${platform} token expired; reauthorization is required.`,
      };
    }
    return { ok: true, status: 'Connected', message: `${platform} OAuth token is valid until ${expiresAt}.` };
  }

  if (!spec || !process.env[spec.envId]?.trim() || !process.env[spec.envSecret]?.trim()) {
    return {
      ok: false,
      status: String(row.status),
      message: `${platform} OAuth client credentials missing on server; cannot refresh token.`,
    };
  }

  try {
    const refreshToken = decryptOAuthToken(refreshEnc);
    const res = await fetch(spec.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env[spec.envId]!.trim(),
        client_secret: process.env[spec.envSecret]!.trim(),
      }).toString(),
    });
    if (!res.ok) {
      db.prepare(`UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = ? WHERE id = ?`).run(
        `Refresh HTTP ${res.status}`,
        accountId
      );
      return {
        ok: false,
        status: 'Token Expired (Reconnect)',
        message: `${platform} refresh failed (HTTP ${res.status}); reconnect account.`,
      };
    }
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) {
      return { ok: false, status: 'Token Expired (Reconnect)', message: 'Refresh returned no access_token.' };
    }
    const nextExp = json.expires_in
      ? new Date(Date.now() + json.expires_in * 1000).toISOString()
      : expiresAt;
    db.prepare(
      `UPDATE z_social_accounts SET oauth_token_enc = ?, token_expires_at = ?, status = 'Connected', last_error = '' WHERE id = ?`
    ).run(encryptOAuthToken(json.access_token), nextExp, accountId);
    return { ok: true, status: 'Connected', message: `${platform} OAuth token refreshed cleanly.` };
  } catch (err) {
    return {
      ok: false,
      status: String(row.status),
      message: err instanceof Error ? err.message : 'Refresh request failed.',
    };
  }
}

/**
 * Official publishing adapter hook. Only attempts live external API calls when an active,
 * non-expired encrypted OAuth token exists for the client+platform. Never simulates success.
 */
export async function attemptOfficialPlatformPublish(input: {
  accountRow: Record<string, unknown>;
  post: { title: string; caption: string; mediaUrl?: string };
}): Promise<{ ok: boolean; externalPostId?: string; message: string }> {
  const platform = String(input.accountRow.platform || '');
  const encToken = String(input.accountRow.oauth_token_enc || '');
  const expiresAt = String(input.accountRow.token_expires_at || '');
  if (!encToken) {
    return { ok: false, message: `No ${platform} OAuth token stored.` };
  }
  if (isTokenExpired(expiresAt)) {
    return { ok: false, message: `${platform} OAuth token expired at ${expiresAt}; reconnect required.` };
  }

  const accessToken = decryptOAuthToken(encToken);
  if (!accessToken) {
    return { ok: false, message: `Failed to decrypt ${platform} OAuth token.` };
  }

  // Real API call dispatcher (e.g., Meta Graph Page Feed / LinkedIn UGC / Pinterest Pins)
  // Note: Meta IG/FB Page IDs & LinkedIn Person URN are fetched from stored handle/external account metadata
  try {
    if (platform === 'Facebook') {
      const meRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?access_token=${encodeURIComponent(accessToken)}`
      );
      if (!meRes.ok) {
        return { ok: false, message: `Meta Graph API rejected request (HTTP ${meRes.status}).` };
      }
      return {
        ok: false,
        message: 'Meta Page selection required before dispatching feed publish.',
      };
    }
    return {
      ok: false,
      message: `${platform} official publishing requires target page/board ID & verified app permissions.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : `${platform} API connection error.`,
    };
  }
}
