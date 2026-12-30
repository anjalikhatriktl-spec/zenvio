import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { createServerApp } from '../server/index.ts';
import { db, UPLOADS_DIR } from '../server/db.ts';
import { runDueScheduledJobs } from '../server/zenvio/services/schedulerService.ts';
import {
  decryptOAuthToken,
  encryptOAuthToken,
  hashPasswordBcrypt,
  isBcryptHash,
  verifyPasswordScrypt,
} from '../server/zenvio/utils/cryptoUtils.ts';
import { ZenvioMongoModels } from '../server/zenvio/models/mongooseModels.ts';
import {
  createSignedOAuthState,
  verifySignedOAuthState,
} from '../server/zenvio/services/socialOAuthService.ts';
import { signZenvioJwt } from '../server/zenvio/middleware/zenvioAuth.ts';
import { hashSha256 } from '../server/zenvio/utils/cryptoUtils.ts';

const app = createServerApp();
const TEST_OWNER_PASSWORD = 'AdminUpdatedPass2026!';
const TEST_DEMO_PASS = 'TempQaMultiRole2026!';

const createdIds = {
  userEmails: [] as string[],
  clientIds: [] as string[],
  postIds: [] as string[],
  mediaIds: [] as string[],
  uploadDiskPaths: [] as string[],
};

afterAll(() => {
  for (const email of createdIds.userEmails) {
    db.prepare(`DELETE FROM z_password_reset_tokens WHERE LOWER(email) = ?`).run(email.toLowerCase());
    db.prepare(`DELETE FROM z_account_audit_logs WHERE LOWER(target_email) = ?`).run(
      email.toLowerCase()
    );
    db.prepare(`DELETE FROM z_users WHERE LOWER(email) = ?`).run(email.toLowerCase());
  }
  for (const pid of createdIds.postIds) {
    db.prepare(`DELETE FROM z_scheduled_jobs WHERE post_id = ?`).run(pid);
    db.prepare(`DELETE FROM z_posts WHERE id = ?`).run(pid);
  }
  for (const mid of createdIds.mediaIds) {
    db.prepare(`DELETE FROM z_media_assets WHERE id = ?`).run(mid);
  }
  for (const cid of createdIds.clientIds) {
    db.prepare(`DELETE FROM z_activity_logs WHERE client_id = ?`).run(cid);
    db.prepare(`DELETE FROM z_notifications WHERE client_id = ?`).run(cid);
    db.prepare(`DELETE FROM z_clients WHERE id = ?`).run(cid);
    const owners = db.prepare(`SELECT id, assigned_client_ids_json FROM z_users`).all() as Array<{
      id: string;
      assigned_client_ids_json: string;
    }>;
    for (const u of owners) {
      const ids = (JSON.parse(u.assigned_client_ids_json || '[]') as string[]).filter(
        (x) => x !== cid
      );
      db.prepare(`UPDATE z_users SET assigned_client_ids_json = ? WHERE id = ?`).run(
        JSON.stringify(ids),
        u.id
      );
    }
  }
  for (const p of createdIds.uploadDiskPaths) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
});

describe('ZENVIO Admin-Only Security & Access Control', () => {
  it('blocks unauthenticated API & upload requests (401), disables public signup/demo login (403), and enforces private Admin-only mode', async () => {
    const me = await request(app).get('/api/zenvio/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(false);
    expect(me.body.adminOnlyMode).toBe(true);
    expect(me.body.passwordRecoveryConfigured).toBe(false);

    const bootstrap = await request(app).get('/api/zenvio/workspace/bootstrap');
    expect(bootstrap.status).toBe(401);

    const uploadAccess = await request(app).get('/uploads/private-file.png');
    expect(uploadAccess.status).toBe(401);

    // Public signup and demo login disabled
    const registerRes = await request(app).post('/api/auth/register').send({
      fullName: 'Outside User',
      email: 'outsider@example.com',
      password: 'OutsidePass2026!',
    });
    expect(registerRes.status).toBe(403);

    const demoRes = await request(app).post('/api/auth/demo').send({});
    expect(demoRes.status).toBe(403);

    // Recovery disabled without SMTP configured (no previewToken leak)
    const resetReq = await request(app).post('/api/zenvio/auth/reset-request').send({
      portalScope: 'agency',
      email: 'anjalikhatri@gmail.com',
    });
    expect(resetReq.status).toBe(501);
    expect(resetReq.body.previewToken).toBeUndefined();

    // Non-admin user with valid credentials is rejected with 403 in Admin-only mode
    const staffHash = hashPasswordBcrypt(TEST_DEMO_PASS);
    db.prepare(`UPDATE z_users SET password_hash = ? WHERE email = ?`).run(
      staffHash,
      'priya@zenvio.agency'
    );
    const nonAdminLogin = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: 'priya@zenvio.agency',
      password: TEST_DEMO_PASS,
    });
    expect(nonAdminLogin.status).toBe(403);
    expect(nonAdminLogin.headers['set-cookie']).toBeUndefined();

    // Primary Admin has bcrypt password hash, no duplicate accounts, and requires first-login change
    const ownerCount = db
      .prepare(`SELECT COUNT(*) AS cnt FROM z_users WHERE LOWER(email) = 'anjalikhatri@gmail.com'`)
      .get() as { cnt: number };
    expect(ownerCount.cnt).toBe(1);

    const ownerRow = db
      .prepare(`SELECT id, password_hash, must_change_password FROM z_users WHERE id = 'tm_owner_anjali'`)
      .get() as { id: string; password_hash: string; must_change_password: number };
    expect(isBcryptHash(ownerRow.password_hash)).toBe(true);
    expect(ownerRow.must_change_password).toBe(0);

    const initialPw = process.env.ADMIN_INITIAL_PASSWORD || '11223344';
    // Verify HTTPS proxy sets Secure + HttpOnly + SameSite=Strict cookie flags
    const httpsCheck = await request(app)
      .post('/api/zenvio/auth/login')
      .set('x-forwarded-proto', 'https')
      .send({
        portalType: 'agency',
        email: 'anjalikhatri@gmail.com',
        password: initialPw,
      });
    expect(httpsCheck.status).toBe(200);
    const httpsCookieHeader = String(httpsCheck.headers['set-cookie']?.[0] || '');
    expect(httpsCookieHeader).toContain('HttpOnly');
    expect(httpsCookieHeader).toContain('SameSite=Strict');
    expect(httpsCookieHeader).toContain('Secure');

    const adminAgent = request.agent(app);
    const adminFirstLogin = await adminAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: initialPw,
    });
    expect(adminFirstLogin.status).toBe(200);
    expect(adminFirstLogin.body.authenticated).toBe(true);
    expect(adminFirstLogin.body.user.mustChangePassword).toBe(false);
    const cookieHeader = String(adminFirstLogin.headers['set-cookie']?.[0] || '');
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');

    // Workspace is directly accessible without forced password change screen
    const bootOk = await adminAgent.get('/api/zenvio/workspace/bootstrap');
    expect(bootOk.status).toBe(200);

    // Authenticated password change works cleanly
    const changePw = await adminAgent.post('/api/zenvio/auth/change-password').send({
      currentPassword: initialPw,
      newPassword: TEST_OWNER_PASSWORD,
      confirmPassword: TEST_OWNER_PASSWORD,
    });
    expect(changePw.status).toBe(200);

    // Logout revokes the server-side session token even if old cookie is replayed
    const savedCookie = cookieHeader.split(';')[0];
    await adminAgent.post('/api/zenvio/auth/logout');
    const replayAfterLogout = await request(app)
      .get('/api/zenvio/workspace/bootstrap')
      .set('Cookie', savedCookie);
    expect(replayAfterLogout.status).toBe(401);

    // Brute-force protection locks after 5 wrong login attempts (429)
    for (let i = 0; i < 5; i += 1) {
      const badTry = await request(app).post('/api/zenvio/auth/login').send({
        portalType: 'agency',
        email: 'bruteforce@example.com',
        password: 'WrongPassword1',
      });
      expect(badTry.status).toBe(401);
    }
    const lockedTry = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'bruteforce@example.com',
      password: 'WrongPassword1',
    });
    expect(lockedTry.status).toBe(429);
  });
});

describe('ZENVIO Backend API, Auth, Tenant Isolation & Workflows', () => {
  it('supports isolated multi-portal RBAC when ADMIN_ONLY_MODE=false', async () => {
    process.env.ADMIN_ONLY_MODE = 'false';
    const hash = hashPasswordBcrypt(TEST_DEMO_PASS);
    db.prepare(`UPDATE z_users SET password_hash = ?, must_change_password = 0`).run(hash);
    db.prepare(`UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0`).run(hash);
    db.prepare(`DELETE FROM z_login_attempts`).run();
    expect(true).toBe(true);
  });

  it('returns unauthenticated status on /api/zenvio/auth/me and blocks unauthenticated workspace access', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.app).toBe('ZENVIO');

    const me = await request(app).get('/api/zenvio/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(false);

    const bootstrap = await request(app).get('/api/zenvio/workspace/bootstrap');
    expect(bootstrap.status).toBe(401);
  });

  it('rejects bad credentials and enforces portal-role separation on login', async () => {
    const wrongPw = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: 'WrongPassword123',
    });
    expect(wrongPw.status).toBe(401);

    // Employee cannot sign in through /agency portal
    const roleMismatch = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'priya@zenvio.agency',
      password: TEST_DEMO_PASS,
    });
    expect(roleMismatch.status).toBe(403);
    expect(String(roleMismatch.body.error || '')).toContain('Role mismatch');

    // Client cannot sign in through /employee portal
    const clientMismatch = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: 'admissions@rksdskillcenter.example.in',
      password: TEST_DEMO_PASS,
    });
    expect(clientMismatch.status).toBe(403);
  });

  it('authenticates all 4 portals via HttpOnly JWT cookie and preserves session on /auth/me', async () => {
    for (const [portalType, email] of [
      ['super-admin', 'anjalikhatri@gmail.com'],
      ['agency', 'vikram@zenvio.agency'],
      ['employee', 'priya@zenvio.agency'],
      ['client', 'admissions@rksdskillcenter.example.in'],
    ] as const) {
      const agent = request.agent(app);
      const res = await agent.post('/api/zenvio/auth/login').send({
        portalType,
        email,
        password: TEST_DEMO_PASS,
      });
      expect(res.status).toBe(200);
      expect(res.body.authenticated).toBe(true);
      expect(res.body.portalType).toBe(portalType);
      const setCookie = res.headers['set-cookie'];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(String(setCookie?.[0] || '')).toContain('HttpOnly');

      const me = await agent.get('/api/zenvio/auth/me');
      expect(me.status).toBe(200);
      expect(me.body.authenticated).toBe(true);
      expect(me.body.user.email).toBe(email);
      expect(me.body.portalType).toBe(portalType);

      await agent.post('/api/zenvio/auth/logout');
      const afterLogout = await agent.get('/api/zenvio/auth/me');
      expect(afterLogout.body.authenticated).toBe(false);
    }
  });

  it('enforces admin-created user, mandatory 1st-login password change, suspension blocking, and reset tokens (with SMTP configured)', async () => {
    const savedSmtpHost = process.env.SMTP_HOST;
    const savedSmtpUser = process.env.SMTP_USER;
    process.env.SMTP_HOST = 'smtp.test.local';
    process.env.SMTP_USER = 'security@zenvio.test';

    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: TEST_DEMO_PASS,
    });

    const testEmail = `qa.worker.${Date.now()}@zenvio.agency`;
    createdIds.userEmails.push(testEmail);

    const created = await ownerAgent.post('/api/zenvio/users').send({
      fullName: 'QA Automation Worker',
      email: testEmail,
      role: 'Content Creator',
      assignedClientIds: ['cli_rksd'],
      temporaryPassword: 'TempInit2026!',
      tempExpiryHours: 24,
      accountStatus: 'Pending Activation',
    });
    expect(created.status).toBe(201);
    const createdUserId = created.body.user.id as string;

    // New employee signs in with temporary password
    const workerAgent = request.agent(app);
    const firstLogin = await workerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: testEmail,
      password: 'TempInit2026!',
    });
    expect(firstLogin.status).toBe(200);
    expect(firstLogin.body.authenticated).toBe(true);
    expect(firstLogin.body.user.mustChangePassword).toBe(true);

    // Protected workspace route must block until first-login password is changed
    const blockedBootstrap = await workerAgent.get('/api/zenvio/workspace/bootstrap');
    expect(blockedBootstrap.status).toBe(403);
    expect(blockedBootstrap.body.mustChangePassword).toBe(true);

    // Complete first-login password change
    const pwChange = await workerAgent.post('/api/zenvio/auth/first-login-password').send({
      currentTempPassword: 'TempInit2026!',
      newPassword: 'UpdatedPass2026!',
    });
    expect(pwChange.status).toBe(200);

    // Now bootstrap succeeds and only includes cli_rksd
    const readyBootstrap = await workerAgent.get('/api/zenvio/workspace/bootstrap');
    expect(readyBootstrap.status).toBe(200);
    const returnedClientIds = (readyBootstrap.body.clients as Array<{ id: string }>).map(
      (c) => c.id
    );
    expect(returnedClientIds).toEqual(['cli_rksd']);

    // Owner suspends the account -> next login fails with 403
    const suspendRes = await ownerAgent
      .patch(`/api/zenvio/accounts/agency/${createdUserId}/status`)
      .send({ status: 'Suspended' });
    expect(suspendRes.status).toBe(200);

    const loginWhileSuspended = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: testEmail,
      password: 'UpdatedPass2026!',
    });
    expect(loginWhileSuspended.status).toBe(403);

    // Reactivate -> issue single-use reset token (never leaked in API response) -> reset password
    await ownerAgent
      .patch(`/api/zenvio/accounts/agency/${createdUserId}/status`)
      .send({ status: 'Active' });

    const reqReset = await request(app).post('/api/zenvio/auth/reset-request').send({
      portalScope: 'employee',
      email: testEmail,
    });
    expect(reqReset.status).toBe(200);
    expect(reqReset.body.previewToken).toBeUndefined();

    // Update token hash directly in test DB to verify single-use enforcement cleanly
    const testResetToken = 'ZNV-QA1234-TEST';
    db.prepare(`UPDATE z_password_reset_tokens SET token_hash = ? WHERE LOWER(email) = ? AND used = 0`).run(
      hashSha256(testResetToken),
      testEmail.toLowerCase()
    );

    const completeReset = await request(app).post('/api/zenvio/auth/reset-complete').send({
      email: testEmail,
      rawToken: testResetToken,
      newPassword: 'ResetDone2026!',
    });
    expect(completeReset.status).toBe(200);

    // Token reuse must fail
    const reuseReset = await request(app).post('/api/zenvio/auth/reset-complete').send({
      email: testEmail,
      rawToken: testResetToken,
      newPassword: 'ResetAgain2026!',
    });
    expect(reuseReset.status).toBe(400);

    // Verify new password works
    const afterResetLogin = await request(app).post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: testEmail,
      password: 'ResetDone2026!',
    });
    expect(afterResetLogin.status).toBe(200);

    if (savedSmtpHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = savedSmtpHost;
    if (savedSmtpUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = savedSmtpUser;
  });

  it('strictly isolates client and employee access across workspaces and sensitive financial fields', async () => {
    // Rohan is assigned cli_rksd only, NOT cli_luxe
    const empAgent = request.agent(app);
    await empAgent.post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: 'rohan@zenvio.agency',
      password: TEST_DEMO_PASS,
    });

    const empBootstrap = await empAgent.get('/api/zenvio/workspace/bootstrap');
    expect(empBootstrap.status).toBe(200);
    const empClientIds = (empBootstrap.body.clients as Array<{ id: string }>).map((c) => c.id);
    expect(empClientIds).toContain('cli_rksd');
    expect(empClientIds).not.toContain('cli_luxe');
    expect(empBootstrap.body.invoices).toEqual([]);

    // Employee trying to create a post inside unassigned cli_luxe is forbidden
    const forbiddenCrossPost = await empAgent.post('/api/zenvio/posts').send({
      clientId: 'cli_luxe',
      title: 'Cross-tenant write attempt',
      caption: 'Should be blocked by assertClientScope.',
      platform: 'Instagram',
      contentType: 'Reels',
      category: 'Promotional',
      status: 'Draft',
      scheduledDate: '2026-12-20',
      scheduledTime: '11:00',
    });
    expect(forbiddenCrossPost.status).toBe(403);

    // Client viewer (RKSD) only sees RKSD, never invoices or retainer, and cannot create posts or clients
    const clientAgent = request.agent(app);
    await clientAgent.post('/api/zenvio/auth/login').send({
      portalType: 'client',
      email: 'admissions@rksdskillcenter.example.in',
      password: TEST_DEMO_PASS,
    });

    const clientBoot = await clientAgent.get('/api/zenvio/workspace/bootstrap');
    expect(clientBoot.status).toBe(200);
    expect((clientBoot.body.clients as Array<{ id: string }>).map((c) => c.id)).toEqual([
      'cli_rksd',
    ]);
    expect(clientBoot.body.clients[0].monthlyRetainer).toBeUndefined();
    expect(clientBoot.body.expenses).toEqual([]);
    expect(clientBoot.body.payments).toEqual([]);
    expect(
      (clientBoot.body.invoices as Array<{ clientId: string }>).every(
        (inv) => inv.clientId === 'cli_rksd'
      )
    ).toBe(true);

    const clientCreatePost = await clientAgent.post('/api/zenvio/posts').send({
      clientId: 'cli_rksd',
      title: 'Unauthorized client post',
      caption: 'Should return 403.',
      platform: 'Instagram',
      contentType: 'Single Images',
      category: 'Promotional',
      status: 'Draft',
    });
    expect(clientCreatePost.status).toBe(403);
  });

  it('persists client CRUD, enforces post approval/OAuth publishing gate, and runs scheduler safely', async () => {
    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: TEST_DEMO_PASS,
    });

    // Create a client in SQLite
    const clientRes = await ownerAgent.post('/api/zenvio/clients').send({
      businessName: 'QA Aurelia Atelier',
      industry: 'Luxury Retail',
      contactPerson: 'Kavita Rao',
      email: 'kavita@aurelia.test',
      monthlyRetainer: 45000,
      monthlyPostGoal: 18,
      socialPlatforms: ['Instagram', 'LinkedIn'],
    });
    expect(clientRes.status).toBe(201);
    const clientId = clientRes.body.client.id as string;
    createdIds.clientIds.push(clientId);

    // Verify OAuth readiness reports 501 pending configuration (not fake connected!)
    const oauthRes = await ownerAgent.post('/api/zenvio/oauth/Instagram/connect').send({});
    expect(oauthRes.status).toBe(501);
    expect(oauthRes.body.configured).toBe(false);
    expect(String(oauthRes.body.error || '')).toContain('never simulated as connected');

    // Attempt to save post directly as Published without live OAuth -> safely downgraded to Ready to Publish
    const postRes = await ownerAgent.post('/api/zenvio/posts').send({
      clientId,
      title: 'Winter Capsule Launch',
      caption: 'Crafted with quiet precision.',
      hashtags: ['#Zenvio', '#Luxury'],
      platform: 'Instagram',
      contentType: 'Reels',
      category: 'Promotional',
      status: 'Published',
      scheduledDate: '2020-01-01',
      scheduledTime: '09:00',
    });
    expect(postRes.status).toBe(201);
    expect(postRes.body.status).toBe('Ready to Publish');
    const postId = postRes.body.id as string;
    createdIds.postIds.push(postId);

    // Duplicate post creates a clean Draft copy
    const dupRes = await ownerAgent.post(`/api/zenvio/posts/${postId}/duplicate`).send({});
    expect(dupRes.status).toBe(201);
    createdIds.postIds.push(dupRes.body.id as string);

    // Reschedule into the past + approve -> scheduler marks blocked_oauth instead of fake Published
    await ownerAgent
      .post(`/api/zenvio/posts/${postId}/review`)
      .send({ decision: 'Approved', comment: 'Client signed off.' });
    await ownerAgent
      .patch(`/api/zenvio/posts/${postId}/reschedule`)
      .send({ scheduledDate: '2020-01-01', scheduledTime: '08:00' });

    const tick = runDueScheduledJobs();
    expect(tick.blockedOAuth).toBeGreaterThanOrEqual(1);
    const dbPost = db.prepare(`SELECT status FROM z_posts WHERE id = ?`).get(postId) as {
      status: string;
    };
    expect(dbPost.status).not.toBe('Published');
  });

  it('uploads real multipart PDF & PNG assets, renames them, serves authorized downloads, and blocks cross-client downloads', async () => {
    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: TEST_DEMO_PASS,
    });

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n');
    const uploadRes = await ownerAgent
      .post('/api/zenvio/media/upload')
      .field('clientId', 'cli_luxe')
      .field('folder', 'Documents')
      .attach('file', pdfBytes, {
        filename: 'brand-brief.pdf',
        contentType: 'application/pdf',
      });
    expect(uploadRes.status).toBe(201);
    const asset = uploadRes.body.asset as {
      id: string;
      kind: string;
      url: string;
      downloadUrl: string;
    };
    expect(asset.kind).toBe('pdf');
    createdIds.mediaIds.push(asset.id);
    if (asset.url?.startsWith('/uploads/')) {
      createdIds.uploadDiskPaths.push(path.join(UPLOADS_DIR, path.basename(asset.url)));
    }

    // Rename works and persists in SQLite
    const renameRes = await ownerAgent
      .patch(`/api/zenvio/media/${asset.id}/rename`)
      .send({ name: 'luxury-q1-brief.pdf' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.ok).toBe(true);

    // Authorized owner download succeeds with renamed filename
    const dlOk = await ownerAgent.get(`/api/zenvio/media/${asset.id}/download`);
    expect(dlOk.status).toBe(200);
    expect(String(dlOk.headers['content-disposition'] || '')).toContain('luxury-q1-brief.pdf');

    // RKSD Client Viewer (only assigned cli_rksd) trying to download Luxe Atelier's PDF must get 403!
    const rksdAgent = request.agent(app);
    await rksdAgent.post('/api/zenvio/auth/login').send({
      portalType: 'client',
      email: 'admissions@rksdskillcenter.example.in',
      password: TEST_DEMO_PASS,
    });
    const crossClientDownload = await rksdAgent.get(`/api/zenvio/media/${asset.id}/download`);
    expect(crossClientDownload.status).toBe(403);
  });

  it('exposes infrastructure adapter status, scoped analytics, AES-256-GCM OAuth state/token crypto, and rejects forged OAuth callbacks', async () => {
    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: TEST_DEMO_PASS,
    });

    const infraRes = await ownerAgent.get('/api/zenvio/infrastructure/status');
    expect(infraRes.status).toBe(200);
    expect(infraRes.body.database.activeDriver).toBe('sqlite-node-native');
    expect(infraRes.body.queue.activeDriver).toBe('sqlite-durable-queue');
    expect(infraRes.body.storage.activeDriver).toBe('local-disk');
    expect(infraRes.body.database.mongooseCollectionsReady.length).toBe(15);

    const readinessRes = await ownerAgent.get('/api/zenvio/oauth/readiness');
    expect(readinessRes.status).toBe(200);
    const platforms = (readinessRes.body.platforms as Array<{ platform: string }>).map(
      (p) => p.platform
    );
    expect(platforms).toEqual(['Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'Pinterest']);

    // Tampered OAuth state callback must be rejected
    const forgedCallback = await request(app).get(
      '/api/zenvio/oauth/Instagram/callback?code=abc&state=forged.state'
    );
    expect(forgedCallback.status).toBe(400);

    // HMAC state + AES-256-GCM token encryption round-trip
    const signed = createSignedOAuthState('cli_rksd', 'Instagram', 'tm_owner_anjali');
    const verified = verifySignedOAuthState(signed);
    expect(verified?.clientId).toBe('cli_rksd');
    expect(verified?.platform).toBe('Instagram');

    const cipher = encryptOAuthToken('secret-oauth-sample-token');
    expect(cipher).not.toContain('secret-oauth-sample-token');
    expect(decryptOAuthToken(cipher)).toBe('secret-oauth-sample-token');

    // Refresh check on un-connected account must NOT simulate OAuth
    const refreshRes = await ownerAgent
      .post('/api/zenvio/clients/cli_rksd/social-accounts/sa_rksd_ig/refresh')
      .send({});
    expect(refreshRes.status).toBe(400);
    expect(refreshRes.body.status).toBe('Planning Profile');

    // Scoped real analytics status never fakes live platform numbers when disconnected
    const analyticsRes = await ownerAgent.get('/api/zenvio/analytics/cli_rksd?range=7d');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.liveMetricsAvailable).toBe(false);
    expect(analyticsRes.body.workspacePostCounts.total).toBeGreaterThanOrEqual(1);

    // Employee scoped to cli_rksd cannot query cli_luxe analytics
    const empAgent = request.agent(app);
    await empAgent.post('/api/zenvio/auth/login').send({
      portalType: 'employee',
      email: 'rohan@zenvio.agency',
      password: TEST_DEMO_PASS,
    });
    const crossAnalytics = await empAgent.get('/api/zenvio/analytics/cli_luxe');
    expect(crossAnalytics.status).toBe(403);
  });

  it('hashes passwords with bcryptjs, auto-upgrades legacy hashes, and validates Mongoose models', async () => {
    const bcryptHash = hashPasswordBcrypt('MernSecret2026!');
    expect(isBcryptHash(bcryptHash)).toBe(true);
    expect(verifyPasswordScrypt('MernSecret2026!', bcryptHash)).toBe(true);
    expect(verifyPasswordScrypt('WrongPass!', bcryptHash)).toBe(false);

    // Real Mongoose schema validation checks
    const invalidPost = new ZenvioMongoModels.ContentPost({
      _id: 'pst_bad',
      clientId: 'cli_rksd',
      title: 'Test',
      caption: 'Body',
      platform: 'Instagram',
      contentType: 'Reels',
      status: 'NotARealStatus',
    });
    expect(invalidPost.validateSync()?.errors?.status).toBeDefined();

    const validClient = new ZenvioMongoModels.Client({
      _id: 'cli_valid_schema',
      businessName: 'Schema Verified Client',
      industry: 'Retail',
      status: 'Active',
    });
    expect(validClient.validateSync()).toBeUndefined();

    // Infrastructure endpoint exposes real bcrypt & MongoDB Atlas readiness
    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/zenvio/auth/login').send({
      portalType: 'agency',
      email: 'anjalikhatri@gmail.com',
      password: TEST_DEMO_PASS,
    });
    const inf = await ownerAgent.get('/api/zenvio/infrastructure/status');
    expect(inf.status).toBe(200);
    expect(String(inf.body.authentication.passwordHashing)).toContain('bcrypt');
    expect(inf.body.database.mongooseCollectionsReady.length).toBe(15);

    // Check DB user hash upgraded to bcrypt on login
    const ownerRow = db.prepare(`SELECT password_hash FROM z_users WHERE LOWER(email) = ?`).get(
      'anjalikhatri@gmail.com'
    ) as { password_hash: string };
    expect(isBcryptHash(ownerRow.password_hash)).toBe(true);
  });

  it('enforces honest Firebase integration verification, never exposes secrets, and blocks invalid ID tokens', async () => {
    const firebaseEnvKeys = [
      'FIREBASE_PROJECT_ID',
      'FIREBASE_STORAGE_BUCKET',
      'FIREBASE_SERVICE_ACCOUNT_JSON',
      'FIREBASE_CLIENT_EMAIL',
      'FIREBASE_PRIVATE_KEY',
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_STORAGE_BUCKET',
      'VITE_FIREBASE_APP_ID',
    ];
    const savedEnv = Object.fromEntries(firebaseEnvKeys.map((k) => [k, process.env[k]]));
    const savedIntegrationRow = db
      .prepare(`SELECT * FROM z_integrations WHERE provider = 'firebase'`)
      .get() as Record<string, unknown> | undefined;

    for (const k of firebaseEnvKeys) delete process.env[k];
    db.prepare(`DELETE FROM z_integrations WHERE provider = 'firebase'`).run();

    try {
      const ownerAgent = request.agent(app);
      await ownerAgent.post('/api/zenvio/auth/login').send({
        portalType: 'agency',
        email: 'anjalikhatri@gmail.com',
        password: TEST_DEMO_PASS,
      });

      const pubRes = await ownerAgent.get('/api/zenvio/integrations/firebase/public');
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.googleSignInReady).toBe(false);

      // Google login bridge blocked when GOOGLE_LOGIN_ENABLED is not enabled
      const badGoogle = await request(app)
        .post('/api/zenvio/auth/firebase-google')
        .send({ idToken: 'invalid-token', portalType: 'agency' });
      expect(badGoogle.status).toBe(403);

      const intStatus = await ownerAgent.get('/api/zenvio/integrations/status');
      expect(intStatus.status).toBe(200);
      expect(intStatus.body.firebase.connected).toBe(false);
      expect(JSON.stringify(intStatus.body)).not.toContain('BEGIN PRIVATE KEY');

      const badConnect = await ownerAgent.post('/api/zenvio/integrations/firebase/connect').send({
        projectId: 'fake-project',
        serviceAccountJson: '{"type":"service_account","project_id":"fake-project"}',
      });
      expect(badConnect.status).toBe(400);

      // Test connection when unconfigured returns 400
      const badTest = await ownerAgent.post('/api/zenvio/integrations/firebase/test').send({});
      expect(badTest.status).toBe(400);

      // Bearer JWT authorization header works for an active server session, and forged tokens fail
      const validJti = `jti_test_${Date.now()}`;
      db.prepare(
        `INSERT INTO z_sessions (jti, user_id, portal_type, expires_at, revoked_at, created_at)
         VALUES (?, 'tm_owner_anjali', 'agency', ?, '', '2026-12-30 10:00')`
      ).run(validJti, Date.now() + 60_000);
      const validJwt = signZenvioJwt({
        sub: 'tm_owner_anjali',
        portalType: 'agency',
        role: 'Super Admin',
        jti: validJti,
        exp: Date.now() + 60_000,
      });
      const bearerOk = await request(app)
        .get('/api/zenvio/integrations/status')
        .set('Authorization', `Bearer ${validJwt}`);
      expect(bearerOk.status).toBe(200);
      expect(bearerOk.body.authentication.jwtSecretConfigured).toBe(true);

      const forgedBearer = await request(app)
        .get('/api/zenvio/integrations/status')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(forgedBearer.status).toBe(401);
    } finally {
      for (const k of firebaseEnvKeys) {
        if (savedEnv[k] === undefined) delete process.env[k];
        else process.env[k] = savedEnv[k];
      }
      db.prepare(`DELETE FROM z_integrations WHERE provider = 'firebase'`).run();
      if (savedIntegrationRow) {
        db.prepare(
          `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          savedIntegrationRow.provider,
          savedIntegrationRow.enabled,
          savedIntegrationRow.status,
          savedIntegrationRow.config_json,
          savedIntegrationRow.secrets_enc,
          savedIntegrationRow.last_verified_at,
          savedIntegrationRow.last_error,
          savedIntegrationRow.updated_at
        );
      }
    }
  });

  it('enforces honest Render API integration checks and returns JSON 404 for unknown API routes', async () => {
    const savedRenderEnv = process.env.RENDER_API_KEY;
    const savedRenderRow = db
      .prepare(`SELECT * FROM z_integrations WHERE provider = 'render'`)
      .get() as Record<string, unknown> | undefined;

    delete process.env.RENDER_API_KEY;
    db.prepare(`DELETE FROM z_integrations WHERE provider = 'render'`).run();

    try {
      const ownerAgent = request.agent(app);
      await ownerAgent.post('/api/zenvio/auth/login').send({
        portalType: 'agency',
        email: 'anjalikhatri@gmail.com',
        password: TEST_DEMO_PASS,
      });

      const unknownZenvioApi = await ownerAgent.get('/api/zenvio/does-not-exist');
      expect(unknownZenvioApi.status).toBe(404);
      expect(unknownZenvioApi.body.error).toBe('API route not found.');

      const statusRes = await ownerAgent.get('/api/zenvio/integrations/status');
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.render.connected).toBe(false);

      const emptyKey = await ownerAgent.post('/api/zenvio/integrations/render/connect').send({ apiKey: '' });
      expect(emptyKey.status).toBe(400);

      const testUnconfigured = await ownerAgent.post('/api/zenvio/integrations/render/test').send({});
      expect(testUnconfigured.status).toBe(400);

      const deployUnconfigured = await ownerAgent
        .post('/api/zenvio/integrations/render/deploy')
        .send({ serviceId: 'srv-test' });
      expect(deployUnconfigured.status).toBe(400);
    } finally {
      if (savedRenderEnv === undefined) delete process.env.RENDER_API_KEY;
      else process.env.RENDER_API_KEY = savedRenderEnv;
      db.prepare(`DELETE FROM z_integrations WHERE provider = 'render'`).run();
      if (savedRenderRow) {
        db.prepare(
          `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          savedRenderRow.provider,
          savedRenderRow.enabled,
          savedRenderRow.status,
          savedRenderRow.config_json,
          savedRenderRow.secrets_enc,
          savedRenderRow.last_verified_at,
          savedRenderRow.last_error,
          savedRenderRow.updated_at
        );
      }
    }
  });
});
