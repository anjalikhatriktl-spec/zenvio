import crypto from 'node:crypto';
import { db } from '../../db.ts';
import { decryptOAuthToken, encryptOAuthToken } from '../utils/cryptoUtils.ts';

const RENDER_API_BASE = 'https://api.render.com/v1';

export interface RenderServiceSummary {
  id: string;
  name: string;
  type: string;
  url: string;
  suspended: string;
  repo: string;
  updatedAt: string;
}

export interface RenderDeploySummary {
  id: string;
  status: string;
  trigger: string;
  createdAt: string;
  finishedAt: string;
  commitMessage: string;
}

export interface RenderIntegrationAdminStatus {
  connected: boolean;
  status: 'connected' | 'disconnected' | 'error';
  source: 'env' | 'workspace_encrypted' | 'none';
  hasApiKey: boolean;
  apiKeyMasked: string;
  ownerName: string;
  ownerEmail: string;
  services: RenderServiceSummary[];
  lastVerifiedAt: string;
  lastError: string;
}

function nowMinute(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

function safeJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || '')) as T;
  } catch {
    return fallback;
  }
}

function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `${clean.slice(0, 3)}***`;
  return `${clean.slice(0, 4)}***${clean.slice(-4)}`;
}

function readDbRenderRow(): Record<string, unknown> | undefined {
  return db.prepare(`SELECT * FROM z_integrations WHERE provider = 'render'`).get() as
    | Record<string, unknown>
    | undefined;
}

function resolveActiveRenderCredentials(): {
  source: 'env' | 'workspace_encrypted' | 'none';
  apiKey: string;
  ownerName: string;
  ownerEmail: string;
  services: RenderServiceSummary[];
  status: 'connected' | 'disconnected' | 'error';
  lastVerifiedAt: string;
  lastError: string;
} {
  const row = readDbRenderRow();
  if (row) {
    const cfg = safeJson<{
      ownerName?: string;
      ownerEmail?: string;
      services?: RenderServiceSummary[];
    }>(row.config_json, {});
    const secretsEnc = String(row.secrets_enc || '');
    const apiKey = secretsEnc ? decryptOAuthToken(secretsEnc).trim() : '';
    const status = String(row.status || 'disconnected') as 'connected' | 'disconnected' | 'error';
    if (status !== 'disconnected' || apiKey) {
      return {
        source: apiKey ? 'workspace_encrypted' : 'none',
        apiKey,
        ownerName: String(cfg.ownerName || ''),
        ownerEmail: String(cfg.ownerEmail || ''),
        services: Array.isArray(cfg.services) ? cfg.services : [],
        status,
        lastVerifiedAt: String(row.last_verified_at || ''),
        lastError: String(row.last_error || ''),
      };
    }
  }

  const envKey = process.env.RENDER_API_KEY?.trim() || '';
  if (envKey) {
    return {
      source: 'env',
      apiKey: envKey,
      ownerName: '',
      ownerEmail: '',
      services: [],
      status: 'connected',
      lastVerifiedAt: '',
      lastError: '',
    };
  }

  return {
    source: 'none',
    apiKey: '',
    ownerName: '',
    ownerEmail: '',
    services: [],
    status: 'disconnected',
    lastVerifiedAt: '',
    lastError: '',
  };
}

async function renderFetchJson<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${RENDER_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed !== null && 'message' in parsed
        ? String((parsed as { message?: string }).message)
        : `Render API error (${res.status})`;
    throw new Error(errMsg || `Render API request failed (${res.status})`);
  }
  return parsed as T;
}

async function verifyRenderAccountLive(apiKey: string): Promise<{
  ownerName: string;
  ownerEmail: string;
  services: RenderServiceSummary[];
}> {
  const ownersRaw = await renderFetchJson<
    Array<{ owner?: { id?: string; name?: string; email?: string; type?: string } }>
  >(apiKey, '/owners?limit=5');
  const firstOwner = Array.isArray(ownersRaw) ? ownersRaw[0]?.owner : undefined;

  const servicesRaw = await renderFetchJson<
    Array<{
      service?: {
        id?: string;
        name?: string;
        type?: string;
        suspended?: string;
        repo?: string;
        updatedAt?: string;
        serviceDetails?: { url?: string };
      };
    }>
  >(apiKey, '/services?limit=20');

  const services: RenderServiceSummary[] = (Array.isArray(servicesRaw) ? servicesRaw : [])
    .map((item) => item?.service)
    .filter((svc): svc is NonNullable<typeof svc> => Boolean(svc?.id && svc?.name))
    .map((svc) => ({
      id: String(svc.id),
      name: String(svc.name),
      type: String(svc.type || 'web_service'),
      url: String(svc.serviceDetails?.url || ''),
      suspended: String(svc.suspended || 'not_suspended'),
      repo: String(svc.repo || ''),
      updatedAt: String(svc.updatedAt || ''),
    }));

  return {
    ownerName: String(firstOwner?.name || 'Render Workspace'),
    ownerEmail: String(firstOwner?.email || ''),
    services,
  };
}

function saveRenderIntegrationState(input: {
  enabled: boolean;
  status: 'connected' | 'disconnected' | 'error';
  apiKey: string;
  ownerName?: string;
  ownerEmail?: string;
  services?: RenderServiceSummary[];
  lastVerifiedAt?: string;
  lastError?: string;
}): void {
  const now = nowMinute();
  const encKey = input.apiKey ? encryptOAuthToken(input.apiKey) : '';
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('render', ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET
       enabled = excluded.enabled,
       status = excluded.status,
       config_json = excluded.config_json,
       secrets_enc = CASE WHEN excluded.secrets_enc != '' THEN excluded.secrets_enc ELSE z_integrations.secrets_enc END,
       last_verified_at = excluded.last_verified_at,
       last_error = excluded.last_error,
       updated_at = excluded.updated_at`
  ).run(
    input.enabled ? 1 : 0,
    input.status,
    JSON.stringify({
      ownerName: input.ownerName || '',
      ownerEmail: input.ownerEmail || '',
      services: input.services || [],
    }),
    encKey,
    input.lastVerifiedAt || '',
    input.lastError || '',
    now
  );
}

export function getRenderIntegrationStatus(): RenderIntegrationAdminStatus {
  const resolved = resolveActiveRenderCredentials();
  return {
    connected: resolved.status === 'connected' && Boolean(resolved.apiKey),
    status: resolved.status,
    source: resolved.source,
    hasApiKey: Boolean(resolved.apiKey),
    apiKeyMasked: maskApiKey(resolved.apiKey),
    ownerName: resolved.ownerName,
    ownerEmail: resolved.ownerEmail,
    services: resolved.services,
    lastVerifiedAt: resolved.lastVerifiedAt,
    lastError: resolved.lastError,
  };
}

export async function connectAndVerifyRender(input: {
  apiKey: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{ ok: true; status: RenderIntegrationAdminStatus } | { ok: false; error: string }> {
  const cleanKey = input.apiKey.trim();
  if (!cleanKey) {
    return { ok: false, error: 'Render API key is required.' };
  }
  const now = nowMinute();
  try {
    const info = await verifyRenderAccountLive(cleanKey);
    saveRenderIntegrationState({
      enabled: true,
      status: 'connected',
      apiKey: cleanKey,
      ownerName: info.ownerName,
      ownerEmail: info.ownerEmail,
      services: info.services,
      lastVerifiedAt: now,
      lastError: '',
    });

    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Render Cloud', ?, ?)`
    ).run(
      `aac_${crypto.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      info.ownerName,
      `Connected and verified Render account "${info.ownerName}" (${info.services.length} services loaded).`,
      now
    );

    return { ok: true, status: getRenderIntegrationStatus() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Render API verification failed.';
    saveRenderIntegrationState({
      enabled: false,
      status: 'error',
      apiKey: '',
      lastError: msg,
    });
    return { ok: false, error: msg };
  }
}

export async function testExistingRenderConnection(): Promise<{
  ok: boolean;
  message: string;
  status: RenderIntegrationAdminStatus;
}> {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey) {
    return {
      ok: false,
      message: 'No Render API key configured. Enter your Render API key or set RENDER_API_KEY in .env.',
      status: getRenderIntegrationStatus(),
    };
  }
  const now = nowMinute();
  try {
    const info = await verifyRenderAccountLive(resolved.apiKey);
    saveRenderIntegrationState({
      enabled: true,
      status: 'connected',
      apiKey: resolved.apiKey,
      ownerName: info.ownerName,
      ownerEmail: info.ownerEmail,
      services: info.services,
      lastVerifiedAt: now,
      lastError: '',
    });
    return {
      ok: true,
      message: `Verified Render account "${info.ownerName}" (${info.services.length} service(s) found).`,
      status: getRenderIntegrationStatus(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Render API connection test failed.';
    db.prepare(
      `UPDATE z_integrations SET enabled = 0, status = 'error', last_error = ?, updated_at = ? WHERE provider = 'render'`
    ).run(msg, now);
    return {
      ok: false,
      message: msg,
      status: getRenderIntegrationStatus(),
    };
  }
}

export async function listRenderServiceDeploys(serviceId: string): Promise<{
  ok: boolean;
  deploys?: RenderDeploySummary[];
  error?: string;
}> {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey || resolved.status !== 'connected') {
    return { ok: false, error: 'Render is not connected.' };
  }
  try {
    const raw = await renderFetchJson<
      Array<{
        deploy?: {
          id?: string;
          status?: string;
          trigger?: string;
          createdAt?: string;
          finishedAt?: string;
          commit?: { message?: string };
        };
      }>
    >(resolved.apiKey, `/services/${encodeURIComponent(serviceId)}/deploys?limit=5`);

    const deploys: RenderDeploySummary[] = (Array.isArray(raw) ? raw : [])
      .map((item) => item?.deploy)
      .filter((d): d is NonNullable<typeof d> => Boolean(d?.id))
      .map((d) => ({
        id: String(d.id),
        status: String(d.status || 'unknown'),
        trigger: String(d.trigger || 'manual'),
        createdAt: String(d.createdAt || ''),
        finishedAt: String(d.finishedAt || ''),
        commitMessage: String(d.commit?.message || ''),
      }));

    return { ok: true, deploys };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to fetch Render deploys.' };
  }
}

export async function triggerRenderServiceDeploy(input: {
  serviceId: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{ ok: true; deploy: RenderDeploySummary } | { ok: false; error: string }> {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey || resolved.status !== 'connected') {
    return { ok: false, error: 'Render is not connected.' };
  }
  try {
    const raw = await renderFetchJson<{
      id?: string;
      status?: string;
      trigger?: string;
      createdAt?: string;
      finishedAt?: string;
      commit?: { message?: string };
    }>(resolved.apiKey, `/services/${encodeURIComponent(input.serviceId)}/deploys`, {
      method: 'POST',
      body: JSON.stringify({ clearCache: 'do_not_clear' }),
    });

    const deploy: RenderDeploySummary = {
      id: String(raw.id || ''),
      status: String(raw.status || 'created'),
      trigger: String(raw.trigger || 'api'),
      createdAt: String(raw.createdAt || ''),
      finishedAt: String(raw.finishedAt || ''),
      commitMessage: String(raw.commit?.message || ''),
    };

    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Render Deploy', ?, ?)`
    ).run(
      `aac_${crypto.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      input.serviceId,
      `Triggered Render deployment (${deploy.id}) for service ${input.serviceId}.`,
      nowMinute()
    );

    return { ok: true, deploy };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Render deploy failed.' };
  }
}

export function disconnectRenderIntegration(actorEmail: string, actorRole: string): void {
  const now = nowMinute();
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('render', 0, 'disconnected', '{}', '', '', '', ?)
     ON CONFLICT(provider) DO UPDATE SET
       enabled = 0,
       status = 'disconnected',
       config_json = '{}',
       secrets_enc = '',
       last_verified_at = '',
       last_error = '',
       updated_at = excluded.updated_at`
  ).run(now);

  db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', 'render', 'Render Cloud', 'Disconnected Render integration and cleared encrypted API key.', ?)`
  ).run(`aac_${crypto.randomUUID().slice(0, 8)}`, actorEmail, actorRole, now);
}
