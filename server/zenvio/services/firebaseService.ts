import crypto from 'node:crypto';
import fs from 'node:fs';
import type { App, ServiceAccount } from 'firebase-admin/app';
import { db } from '../../db.ts';
import { decryptOAuthToken, encryptOAuthToken } from '../utils/cryptoUtils.ts';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  appId: string;
}

export interface FirebaseIntegrationPublicStatus {
  enabled: boolean;
  googleSignInReady: boolean;
  webConfig: FirebaseWebConfig | null;
}

export interface FirebaseIntegrationAdminStatus {
  connected: boolean;
  status: 'connected' | 'disconnected' | 'error';
  source: 'env' | 'workspace_encrypted' | 'none';
  projectId: string;
  storageBucket: string;
  hasServiceAccount: boolean;
  clientEmailMasked: string;
  googleSignInReady: boolean;
  webConfig: FirebaseWebConfig;
  lastVerifiedAt: string;
  lastError: string;
}

interface ParsedServiceAccount extends ServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

const RUNTIME_APP_NAME = 'zenvio-firebase-runtime';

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

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '';
  const [left, right] = email.split('@');
  return `${left.slice(0, 4)}***@${right}`;
}

function readEnvServiceAccount(): {
  projectId: string;
  storageBucket: string;
  sa: ParsedServiceAccount | null;
  webConfig: FirebaseWebConfig;
} {
  const webConfig: FirebaseWebConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY?.trim() || process.env.FIREBASE_WEB_API_KEY?.trim() || '',
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || process.env.FIREBASE_AUTH_DOMAIN?.trim() || '',
    projectId: process.env.VITE_FIREBASE_PROJECT_ID?.trim() || process.env.FIREBASE_PROJECT_ID?.trim() || '',
    storageBucket:
      process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || process.env.FIREBASE_STORAGE_BUCKET?.trim() || '',
    appId: process.env.VITE_FIREBASE_APP_ID?.trim() || process.env.FIREBASE_WEB_APP_ID?.trim() || '',
  };

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as ParsedServiceAccount;
      if (parsed.client_email && parsed.private_key) {
        const pid = String(parsed.project_id || webConfig.projectId || '');
        return {
          projectId: pid,
          storageBucket: webConfig.storageBucket || (pid ? `${pid}.appspot.com` : ''),
          sa: parsed,
          webConfig: { ...webConfig, projectId: webConfig.projectId || pid },
        };
      }
    } catch {
      // fall through
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || webConfig.projectId || '';
  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      storageBucket: webConfig.storageBucket || `${projectId}.appspot.com`,
      sa: {
        projectId,
        clientEmail,
        privateKey,
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey,
      },
      webConfig: { ...webConfig, projectId: webConfig.projectId || projectId },
    };
  }

  return {
    projectId: webConfig.projectId,
    storageBucket: webConfig.storageBucket,
    sa: null,
    webConfig,
  };
}

function readDbFirebaseRow(): Record<string, unknown> | undefined {
  return db.prepare(`SELECT * FROM z_integrations WHERE provider = 'firebase'`).get() as
    | Record<string, unknown>
    | undefined;
}

function parseServiceAccountInput(raw: string): ParsedServiceAccount {
  let parsed: ParsedServiceAccount;
  try {
    parsed = JSON.parse(raw) as ParsedServiceAccount;
  } catch {
    throw new Error('Service Account JSON must be valid JSON from Firebase Console.');
  }
  const projectId = String(parsed.project_id || parsed.projectId || '').trim();
  const clientEmail = String(parsed.client_email || parsed.clientEmail || '').trim();
  const privateKey = String(parsed.private_key || parsed.privateKey || '')
    .replace(/\\n/g, '\n')
    .trim();

  if (!projectId || !clientEmail || !privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new Error(
      'Service Account JSON is missing required fields (project_id, client_email, or private_key).'
    );
  }
  return {
    ...parsed,
    projectId,
    clientEmail,
    privateKey,
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey,
  };
}

async function getOrInitFirebaseApp(appName: string, sa: ParsedServiceAccount, storageBucket: string): Promise<App> {
  const { cert, deleteApp, getApps, initializeApp } = await import('firebase-admin/app');
  const existing = getApps().find((a) => a.name === appName);
  if (existing) {
    await deleteApp(existing);
  }
  return initializeApp(
    {
      credential: cert(sa),
      ...(storageBucket ? { storageBucket } : {}),
    },
    appName
  );
}

async function fetchGoogleAccessTokenFromServiceAccount(sa: ParsedServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const header = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const signingInput = `${header}.${claim}`;
  const sig = crypto
    .createSign('RSA-SHA256')
    .update(signingInput)
    .sign(String(sa.private_key || ''))
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signingInput}.${sig}`,
    }),
  });
  const json = (await res.json()) as { access_token?: string; error_description?: string; error?: string };
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `Google OAuth token exchange failed (${res.status}).`);
  }
  return json.access_token;
}

async function verifyAdminAppConnectivity(
  app: App,
  storageBucket: string,
  sa?: ParsedServiceAccount
): Promise<{
  authUsersChecked: number;
  bucketChecked: boolean;
  bucketNote: string;
}> {
  let authUsersChecked = 0;
  try {
    const { getAuth } = await import('firebase-admin/auth');
    const listRes = await getAuth(app).listUsers(1);
    authUsersChecked = listRes.users.length;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    if ((code === 'ERR_REQUIRE_ESM' || msg.includes('ERR_REQUIRE_ESM')) && sa?.client_email && sa?.private_key) {
      const token = await fetchGoogleAccessTokenFromServiceAccount(sa);
      const pid = String(sa.project_id || sa.projectId || '');
      const queryRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(pid)}/accounts:query`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ limit: '1' }),
        }
      );
      if (!queryRes.ok) {
        const errText = await queryRes.text();
        throw new Error(`Firebase Identity Toolkit check failed (${queryRes.status}): ${errText}`);
      }
      const qJson = (await queryRes.json()) as { userInfo?: unknown[] };
      authUsersChecked = Array.isArray(qJson.userInfo) ? qJson.userInfo.length : 0;
      return {
        authUsersChecked,
        bucketChecked: false,
        bucketNote: storageBucket
          ? `Firebase Auth verified via Google OAuth2; Storage bucket "${storageBucket}" check skipped on serverless runtime.`
          : '',
      };
    }
    throw err;
  }

  let bucketChecked = false;
  let bucketNote = '';
  if (storageBucket) {
    try {
      const { getStorage } = await import('firebase-admin/storage');
      const [exists] = await getStorage(app).bucket(storageBucket).exists();
      if (exists) {
        bucketChecked = true;
      } else {
        bucketNote = `Storage bucket "${storageBucket}" is not provisioned yet in Firebase Console; local disk storage remains active.`;
      }
    } catch {
      bucketNote = `Storage bucket "${storageBucket}" is not accessible yet; local disk storage remains active.`;
    }
  }
  return { authUsersChecked, bucketChecked, bucketNote };
}

function resolveActiveFirebaseCredentials(): {
  source: 'env' | 'workspace_encrypted' | 'none';
  projectId: string;
  storageBucket: string;
  webConfig: FirebaseWebConfig;
  sa: ParsedServiceAccount | null;
  status: 'connected' | 'disconnected' | 'error';
  lastVerifiedAt: string;
  lastError: string;
} {
  const row = readDbFirebaseRow();
  if (row) {
    const cfg = safeJson<{
      projectId?: string;
      storageBucket?: string;
      webConfig?: Partial<FirebaseWebConfig>;
    }>(row.config_json, {});
    const secretsEnc = String(row.secrets_enc || '');
    const saRaw = secretsEnc ? decryptOAuthToken(secretsEnc) : '';
    let sa: ParsedServiceAccount | null = null;
    if (saRaw) {
      try {
        sa = parseServiceAccountInput(saRaw);
      } catch {
        sa = null;
      }
    }
    const pid = cfg.projectId || sa?.project_id || '';
    const bucket = cfg.storageBucket || (pid ? `${pid}.appspot.com` : '');
    const web: FirebaseWebConfig = {
      apiKey: cfg.webConfig?.apiKey || '',
      authDomain: cfg.webConfig?.authDomain || (pid ? `${pid}.firebaseapp.com` : ''),
      projectId: cfg.webConfig?.projectId || pid,
      storageBucket: cfg.webConfig?.storageBucket || bucket,
      appId: cfg.webConfig?.appId || '',
    };
    const status = String(row.status || 'disconnected') as 'connected' | 'disconnected' | 'error';
    if (status !== 'disconnected' || pid || sa) {
      return {
        source: sa ? 'workspace_encrypted' : 'none',
        projectId: pid,
        storageBucket: bucket,
        webConfig: web,
        sa,
        status,
        lastVerifiedAt: String(row.last_verified_at || ''),
        lastError: String(row.last_error || ''),
      };
    }
  }

  const envCfg = readEnvServiceAccount();
  if (envCfg.sa || envCfg.projectId) {
    return {
      source: envCfg.sa ? 'env' : 'none',
      projectId: envCfg.projectId,
      storageBucket: envCfg.storageBucket,
      webConfig: envCfg.webConfig,
      sa: envCfg.sa,
      status: envCfg.sa ? 'connected' : 'disconnected',
      lastVerifiedAt: '',
      lastError: '',
    };
  }

  return {
    source: 'none',
    projectId: '',
    storageBucket: '',
    webConfig: { apiKey: '', authDomain: '', projectId: '', storageBucket: '', appId: '' },
    sa: null,
    status: 'disconnected',
    lastVerifiedAt: '',
    lastError: '',
  };
}

export function getFirebaseIntegrationStatus(): FirebaseIntegrationAdminStatus {
  const resolved = resolveActiveFirebaseCredentials();
  const googleSignInReady = Boolean(
    resolved.status === 'connected' &&
      resolved.sa &&
      resolved.webConfig.apiKey &&
      resolved.webConfig.authDomain &&
      resolved.webConfig.projectId
  );
  return {
    connected: resolved.status === 'connected' && Boolean(resolved.sa),
    status: resolved.status,
    source: resolved.source,
    projectId: resolved.projectId,
    storageBucket: resolved.storageBucket,
    hasServiceAccount: Boolean(resolved.sa),
    clientEmailMasked: maskEmail(resolved.sa?.client_email || ''),
    googleSignInReady,
    webConfig: resolved.webConfig,
    lastVerifiedAt: resolved.lastVerifiedAt,
    lastError: resolved.lastError,
  };
}

export function getPublicFirebaseClientConfig(): FirebaseIntegrationPublicStatus {
  const st = getFirebaseIntegrationStatus();
  if (!st.connected || !st.googleSignInReady) {
    return { enabled: st.connected, googleSignInReady: false, webConfig: null };
  }
  return { enabled: true, googleSignInReady: true, webConfig: st.webConfig };
}

export async function connectAndVerifyFirebase(input: {
  projectId: string;
  storageBucket?: string;
  webConfig?: Partial<FirebaseWebConfig>;
  serviceAccountJson: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{ ok: true; status: FirebaseIntegrationAdminStatus } | { ok: false; error: string }> {
  const now = nowMinute();
  const pid = input.projectId.trim();
  const bucket = (input.storageBucket || '').trim();

  let sa: ParsedServiceAccount;
  try {
    sa = parseServiceAccountInput(input.serviceAccountJson);
    if (pid && sa.project_id && sa.project_id !== pid) {
      return {
        ok: false,
        error: `Project ID mismatch: entered "${pid}", but Service Account belongs to "${sa.project_id}".`,
      };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid Service Account JSON.' };
  }

  const effectivePid = pid || String(sa.project_id || '');
  const web: FirebaseWebConfig = {
    apiKey: (input.webConfig?.apiKey || '').trim(),
    authDomain: (input.webConfig?.authDomain || '').trim() || `${effectivePid}.firebaseapp.com`,
    projectId: effectivePid,
    storageBucket: bucket || `${effectivePid}.appspot.com`,
    appId: (input.webConfig?.appId || '').trim(),
  };

  try {
    const app = await getOrInitFirebaseApp(RUNTIME_APP_NAME, sa, bucket);
    await verifyAdminAppConnectivity(app, bucket, sa);

    const encSecrets = encryptOAuthToken(JSON.stringify(sa));
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 1, 'connected', ?, ?, ?, '', ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 1,
         status = 'connected',
         config_json = excluded.config_json,
         secrets_enc = excluded.secrets_enc,
         last_verified_at = excluded.last_verified_at,
         last_error = '',
         updated_at = excluded.updated_at`
    ).run(
      JSON.stringify({ projectId: effectivePid, storageBucket: bucket, webConfig: web }),
      encSecrets,
      now,
      now
    );

    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Firebase Admin', ?, ?)`
    ).run(
      `aac_${crypto.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      effectivePid,
      `Connected and verified Firebase project "${effectivePid}" (encrypted service account stored server-side).`,
      now
    );

    return { ok: true, status: getFirebaseIntegrationStatus() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Firebase project verification failed.';
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 0, 'error', ?, '', '', ?, ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 0,
         status = 'error',
         last_error = excluded.last_error,
         updated_at = excluded.updated_at`
    ).run(JSON.stringify({ projectId: effectivePid, storageBucket: bucket, webConfig: web }), msg, now);
    return { ok: false, error: msg };
  }
}

export async function testExistingFirebaseConnection(): Promise<{
  ok: boolean;
  message: string;
  status: FirebaseIntegrationAdminStatus;
}> {
  const resolved = resolveActiveFirebaseCredentials();
  if (!resolved.sa) {
    return {
      ok: false,
      message: 'No Firebase Service Account configured. Add credentials or set FIREBASE_SERVICE_ACCOUNT_JSON in .env.',
      status: getFirebaseIntegrationStatus(),
    };
  }
  const now = nowMinute();
  try {
    const app = await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket);
    const check = await verifyAdminAppConnectivity(app, resolved.storageBucket, resolved.sa);
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 1, 'connected', ?, ?, ?, '', ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 1,
         status = 'connected',
         last_verified_at = excluded.last_verified_at,
         last_error = '',
         updated_at = excluded.updated_at`
    ).run(
      JSON.stringify({
        projectId: resolved.projectId,
        storageBucket: resolved.storageBucket,
        webConfig: resolved.webConfig,
      }),
      encryptOAuthToken(JSON.stringify(resolved.sa)),
      now,
      now
    );
    return {
      ok: true,
      message: `Verified Firebase Auth (${check.authUsersChecked} user sample)${
        check.bucketChecked
          ? ` & Storage bucket "${resolved.storageBucket}"`
          : check.bucketNote
            ? `. ${check.bucketNote}`
            : ''
      }.`,
      status: getFirebaseIntegrationStatus(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Firebase connection check failed.';
    db.prepare(
      `UPDATE z_integrations SET enabled = 0, status = 'error', last_error = ?, updated_at = ? WHERE provider = 'firebase'`
    ).run(msg, now);
    return { ok: false, message: msg, status: getFirebaseIntegrationStatus() };
  }
}

export async function disconnectFirebaseIntegration(actorEmail: string, actorRole: string): Promise<void> {
  try {
    const { deleteApp, getApps } = await import('firebase-admin/app');
    const existing = getApps().find((a) => a.name === RUNTIME_APP_NAME);
    if (existing) {
      await deleteApp(existing);
    }
  } catch {
    // ignore runtime app cleanup errors when disconnected on serverless
  }
  const now = nowMinute();
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('firebase', 0, 'disconnected', '{}', '', '', '', ?)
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
     VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', 'firebase', 'Firebase Admin', 'Disconnected Firebase integration and cleared encrypted service account credentials.', ?)`
  ).run(`aac_${crypto.randomUUID().slice(0, 8)}`, actorEmail, actorRole, now);
}

export async function verifyFirebaseGoogleIdToken(idToken: string): Promise<{
  email: string;
  emailVerified: boolean;
  uid: string;
  name: string;
}> {
  const resolved = resolveActiveFirebaseCredentials();
  if (resolved.status !== 'connected' || !resolved.sa) {
    throw new Error('Firebase Authentication is not connected on this workspace.');
  }
  try {
    const { getApps } = await import('firebase-admin/app');
    const { getAuth } = await import('firebase-admin/auth');
    const app =
      getApps().find((a) => a.name === RUNTIME_APP_NAME) ||
      (await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket));
    const decoded = await getAuth(app).verifyIdToken(idToken);
    return {
      email: String(decoded.email || '').toLowerCase().trim(),
      emailVerified: Boolean(decoded.email_verified),
      uid: decoded.uid,
      name: String(decoded.name || ''),
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    if (code !== 'ERR_REQUIRE_ESM' && !msg.includes('ERR_REQUIRE_ESM')) {
      throw err;
    }
    const { createRemoteJWKSet, jwtVerify } = await import('jose');
    const jwks = createRemoteJWKSet(
      new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
    );
    const projectId = resolved.projectId || String(resolved.sa.project_id || '');
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    return {
      email: String(payload.email || '').toLowerCase().trim(),
      emailVerified: Boolean(payload.email_verified),
      uid: String(payload.sub || payload.user_id || ''),
      name: String(payload.name || ''),
    };
  }
}

export async function uploadFileToFirebaseStorageIfReady(input: {
  localFilePath: string;
  destinationPath: string;
  mimeType: string;
}): Promise<{ url: string; storageObjectPath: string } | null> {
  const resolved = resolveActiveFirebaseCredentials();
  if (resolved.status !== 'connected' || !resolved.sa || !resolved.storageBucket) {
    return null;
  }
  const { getApps } = await import('firebase-admin/app');
  const { getStorage } = await import('firebase-admin/storage');
  const app =
    getApps().find((a) => a.name === RUNTIME_APP_NAME) ||
    (await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket));
  const bucket = getStorage(app).bucket(resolved.storageBucket);
  await bucket.upload(input.localFilePath, {
    destination: input.destinationPath,
    metadata: { contentType: input.mimeType },
  });
  const [signedUrl] = await bucket.file(input.destinationPath).getSignedUrl({
    action: 'read',
    expires: Date.now() + 7 * 24 * 3600 * 1000,
  });
  try {
    if (fs.existsSync(input.localFilePath)) fs.unlinkSync(input.localFilePath);
  } catch {
    // ignore temp cleanup
  }
  return { url: signedUrl, storageObjectPath: `firebase://${input.destinationPath}` };
}
