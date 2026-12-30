import crypto from 'node:crypto';
import { db } from '../../db.ts';
import { hashPasswordBcrypt, hashSha256 } from '../utils/cryptoUtils.ts';
import { PERMANENT_OWNER_EMAIL } from '../../../src/services/rbac.ts';
import {
  INITIAL_ACCOUNT_AUDIT_LOGS,
  INITIAL_ACTIVITY,
  INITIAL_AI_SAVED,
  INITIAL_AUTOMATIONS,
  INITIAL_CAMPAIGNS,
  INITIAL_CLIENTS,
  INITIAL_EXPENSES,
  INITIAL_INVOICES,
  INITIAL_MEDIA,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYMENTS,
  INITIAL_PLATFORM_ADMINS,
  INITIAL_PLATFORM_AGENCIES,
  INITIAL_PLATFORM_AUDIT_LOGS,
  INITIAL_PLATFORM_TICKETS,
  INITIAL_POSTS,
  INITIAL_PROJECTS,
  INITIAL_TASKS,
  INITIAL_TEAM,
  INITIAL_THREADS,
  INITIAL_WORKSPACE_SETTINGS,
} from '../../../src/data/agencySeed.ts';

export function initZenvioSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS z_users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      role TEXT NOT NULL,
      job_title TEXT DEFAULT '',
      is_permanent_owner INTEGER NOT NULL DEFAULT 0,
      invitation_status TEXT NOT NULL DEFAULT 'Accepted',
      account_status TEXT NOT NULL DEFAULT 'Active',
      assigned_client_ids_json TEXT NOT NULL DEFAULT '[]',
      assigned_project_ids_json TEXT NOT NULL DEFAULT '[]',
      permissions_json TEXT NOT NULL DEFAULT '{}',
      joined_at TEXT NOT NULL,
      last_login_at TEXT DEFAULT 'Never',
      must_change_password INTEGER NOT NULL DEFAULT 0,
      temp_password_expires_at TEXT DEFAULT '',
      invite_sent_at TEXT DEFAULT '',
      created_by_email TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_platform_admins (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      is_permanent_platform_owner INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      last_login_at TEXT DEFAULT 'Never',
      must_change_password INTEGER NOT NULL DEFAULT 0,
      temp_password_expires_at TEXT DEFAULT '',
      invite_sent_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_platform_agencies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'Starter',
      status TEXT NOT NULL DEFAULT 'Active',
      monthly_price INTEGER NOT NULL DEFAULT 3999,
      clients_count INTEGER NOT NULL DEFAULT 1,
      team_count INTEGER NOT NULL DEFAULT 1,
      registered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_clients (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'Active',
      crm_stage TEXT NOT NULL DEFAULT 'Active Retainer',
      monthly_retainer INTEGER NOT NULL DEFAULT 0,
      monthly_post_goal INTEGER NOT NULL DEFAULT 20,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_social_accounts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      account_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Planning Profile',
      followers_count INTEGER NOT NULL DEFAULT 0,
      profile_url TEXT DEFAULT '',
      connection_mode TEXT NOT NULL DEFAULT 'planning_profile',
      oauth_token_enc TEXT DEFAULT '',
      token_expires_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS z_projects (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      lead_member_id TEXT NOT NULL,
      assigned_member_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Active',
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      milestones_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_campaigns (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      objective TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      platforms_json TEXT NOT NULL DEFAULT '[]',
      budget_label TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_posts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      hashtags_json TEXT NOT NULL DEFAULT '[]',
      platform TEXT NOT NULL,
      content_type TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Educational',
      status TEXT NOT NULL DEFAULT 'Draft',
      scheduled_date TEXT DEFAULT '',
      scheduled_time TEXT DEFAULT '10:00',
      timezone TEXT DEFAULT 'Asia/Kolkata',
      assigned_member_id TEXT DEFAULT '',
      media_url TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      campaign_id TEXT DEFAULT '',
      comments_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_tasks (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      project_id TEXT DEFAULT '',
      milestone_id TEXT DEFAULT '',
      title TEXT NOT NULL,
      assigned_member_id TEXT DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'Medium',
      due_date TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'To Do',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      comments_json TEXT NOT NULL DEFAULT '[]',
      history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_media_assets (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      folder TEXT NOT NULL DEFAULT 'Campaigns',
      url TEXT NOT NULL,
      size_label TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT DEFAULT '',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_saved_ai (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      workflow TEXT NOT NULL,
      platform TEXT NOT NULL,
      language TEXT NOT NULL,
      tone TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_threads (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      channel_type TEXT NOT NULL,
      project_id TEXT DEFAULT '',
      participant_ids_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_thread_messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL REFERENCES z_threads(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'Client Visible',
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL UNIQUE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      retainer_label TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      tax_pct INTEGER NOT NULL DEFAULT 18,
      total_amount INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_payments (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES z_invoices(id) ON DELETE CASCADE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      method TEXT NOT NULL,
      paid_at TEXT NOT NULL,
      reference TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_expenses (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL,
      date TEXT NOT NULL,
      billable INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS z_notifications (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL,
      target_nav TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_activity_logs (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_account_audit_logs (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_email TEXT NOT NULL,
      target_role TEXT DEFAULT '',
      detail TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_platform_audit_logs (
      id TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Info',
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_password_reset_tokens (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      portal_scope TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_support_tickets (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL,
      agency_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      requester_email TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      last_reply TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_workflow_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      client_id TEXT NOT NULL,
      trigger_name TEXT NOT NULL,
      condition_name TEXT NOT NULL,
      action_name TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      run_count INTEGER NOT NULL DEFAULT 0,
      last_run_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_workspace_settings (
      id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_scheduled_jobs (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES z_posts(id) ON DELETE CASCADE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      run_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_message TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_integrations (
      provider TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'disconnected',
      config_json TEXT NOT NULL DEFAULT '{}',
      secrets_enc TEXT DEFAULT '',
      last_verified_at TEXT DEFAULT '',
      last_error TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_sessions (
      jti TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      portal_type TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_login_attempts (
      bucket_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      first_failed_at INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_security_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_z_users_email ON z_users(email);
    CREATE INDEX IF NOT EXISTS idx_z_posts_client_date ON z_posts(client_id, scheduled_date);
    CREATE INDEX IF NOT EXISTS idx_z_tasks_client_assignee ON z_tasks(client_id, assigned_member_id);
    CREATE INDEX IF NOT EXISTS idx_z_media_client ON z_media_assets(client_id, folder);
    CREATE INDEX IF NOT EXISTS idx_z_jobs_status ON z_scheduled_jobs(status, run_at);
    CREATE INDEX IF NOT EXISTS idx_z_sessions_user ON z_sessions(user_id, revoked_at);
  `);

  // Safe incremental schema additions for existing SQLite databases
  const cols = db.prepare(`PRAGMA table_info(z_social_accounts)`).all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('refresh_token_enc')) {
    db.exec(`ALTER TABLE z_social_accounts ADD COLUMN refresh_token_enc TEXT DEFAULT ''`);
  }
  if (!colNames.has('last_error')) {
    db.exec(`ALTER TABLE z_social_accounts ADD COLUMN last_error TEXT DEFAULT ''`);
  }

  const mediaCols = db.prepare(`PRAGMA table_info(z_media_assets)`).all() as Array<{ name: string }>;
  if (!new Set(mediaCols.map((c) => c.name)).has('cloudinary_public_id')) {
    db.exec(`ALTER TABLE z_media_assets ADD COLUMN cloudinary_public_id TEXT DEFAULT ''`);
  }
}

export function applyAdminInitialPasswordFromEnv(): void {
  const initialPw = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!initialPw) return;

  const forceFirstChange = process.env.ADMIN_FORCE_PASSWORD_CHANGE === 'true' ? 1 : 0;
  const digest = `${hashSha256(initialPw)}:force=${forceFirstChange}`;
  const existing = db
    .prepare(`SELECT value FROM z_security_state WHERE key = 'admin_initial_pw_digest'`)
    .get() as { value: string } | undefined;

  if (existing?.value === digest) return;

  const bcryptHash = hashPasswordBcrypt(initialPw);
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');

  db.prepare(
    `UPDATE z_users
     SET password_hash = ?, must_change_password = ?, temp_password_expires_at = ''
     WHERE id = 'tm_owner_anjali' OR (LOWER(email) = ? AND is_permanent_owner = 1)`
  ).run(bcryptHash, forceFirstChange, PERMANENT_OWNER_EMAIL);

  db.prepare(
    `UPDATE z_platform_admins
     SET password_hash = ?, must_change_password = ?, temp_password_expires_at = ''
     WHERE id = 'pa_owner_anjali' OR (LOWER(email) = ? AND is_permanent_platform_owner = 1)`
  ).run(bcryptHash, forceFirstChange, PERMANENT_OWNER_EMAIL);

  db.prepare(
    `UPDATE users SET password_hash = ? WHERE id = 'usr_demo_01' OR LOWER(email) = ?`
  ).run(bcryptHash, PERMANENT_OWNER_EMAIL);

  db.prepare(
    `UPDATE admin_users SET password_hash = ?, email = ?, full_name = 'Anjali Khatri', mfa_enabled = 0
     WHERE id = 'adm_super_01'`
  ).run(bcryptHash, PERMANENT_OWNER_EMAIL);

  // Revoke any pre-existing sessions so Admin signs in cleanly with the newly applied password
  db.prepare(`UPDATE z_sessions SET revoked_at = ? WHERE revoked_at = ''`).run(now);
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE revoked_at = ''`).run();
  db.prepare(`UPDATE admin_sessions SET revoked_at = datetime('now') WHERE revoked_at = ''`).run();

  db.prepare(
    `INSERT INTO z_security_state (key, value, updated_at)
     VALUES ('admin_initial_pw_digest', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(digest, now);
}

export function seedZenvioWorkspace(): void {
  const existingUser = db.prepare(`SELECT id FROM z_users LIMIT 1`).get();
  if (existingUser) {
    applyAdminInitialPasswordFromEnv();
    return;
  }

  const unguessableRandomHash = () => hashPasswordBcrypt(crypto.randomBytes(32).toString('hex'));

  // Seed Clients first so FK references succeed cleanly
  const insertClient = db.prepare(
    `INSERT INTO z_clients (id, status, crm_stage, monthly_retainer, monthly_post_goal, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertSocial = db.prepare(
    `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, profile_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of INITIAL_CLIENTS) {
    insertClient.run(
      c.id,
      c.status,
      c.crmStage || 'Active Retainer',
      c.monthlyRetainer || 0,
      c.monthlyPostGoal,
      JSON.stringify(c),
      c.createdAt
    );
    for (const acc of c.socialAccounts || []) {
      insertSocial.run(
        acc.id,
        c.id,
        acc.platform,
        acc.accountName,
        acc.handle,
        acc.status,
        acc.followersCount,
        acc.profileUrl || ''
      );
    }
  }

  // Seed Team / Agency / Client Users with scrypt hashes
  const insertUser = db.prepare(
    `INSERT INTO z_users (id, full_name, email, password_hash, avatar_url, role, job_title, is_permanent_owner, invitation_status, account_status, assigned_client_ids_json, assigned_project_ids_json, permissions_json, joined_at, last_login_at, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  );
  for (const u of INITIAL_TEAM) {
    insertUser.run(
      u.id,
      u.fullName,
      u.email.toLowerCase(),
      unguessableRandomHash(),
      u.avatarUrl || '',
      u.role,
      u.jobTitle || '',
      u.isPermanentOwner ? 1 : 0,
      u.invitationStatus,
      u.accountStatus || 'Active',
      JSON.stringify(u.assignedClientIds || []),
      JSON.stringify(u.assignedProjectIds || []),
      JSON.stringify(u.permissions || {}),
      u.joinedAt,
      u.lastLoginAt || 'Never'
    );
  }

  // Seed Platform Admins
  const insertAdmin = db.prepare(
    `INSERT INTO z_platform_admins (id, full_name, email, password_hash, role, is_permanent_platform_owner, status, last_login_at, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
  );
  for (const a of INITIAL_PLATFORM_ADMINS) {
    insertAdmin.run(
      a.id,
      a.fullName,
      a.email.toLowerCase(),
      unguessableRandomHash(),
      a.role,
      a.isPermanentPlatformOwner ? 1 : 0,
      a.status,
      a.lastLoginAt
    );
  }

  // Seed Platform Agencies
  const insertAgency = db.prepare(
    `INSERT INTO z_platform_agencies (id, name, owner_name, owner_email, plan, status, monthly_price, clients_count, team_count, registered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const ag of INITIAL_PLATFORM_AGENCIES) {
    insertAgency.run(
      ag.id,
      ag.name,
      ag.ownerName,
      ag.ownerEmail,
      ag.plan,
      ag.status,
      ag.monthlyPrice,
      ag.clientsCount,
      ag.teamCount,
      ag.registeredAt
    );
  }

  // Seed Projects, Campaigns, Posts, Tasks, Media, SavedAI
  const insertProj = db.prepare(
    `INSERT INTO z_projects (id, client_id, name, description, lead_member_id, assigned_member_ids_json, status, start_date, due_date, milestones_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_PROJECTS) {
    insertProj.run(
      p.id,
      p.clientId,
      p.name,
      p.description,
      p.leadMemberId,
      JSON.stringify(p.assignedMemberIds),
      p.status,
      p.startDate,
      p.dueDate,
      JSON.stringify(p.milestones),
      p.createdAt
    );
  }

  const insertCamp = db.prepare(
    `INSERT INTO z_campaigns (id, client_id, name, objective, status, start_date, end_date, platforms_json, budget_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of INITIAL_CAMPAIGNS) {
    insertCamp.run(
      c.id,
      c.clientId,
      c.name,
      c.objective,
      c.status,
      c.startDate,
      c.endDate,
      JSON.stringify(c.platforms),
      c.budgetLabel
    );
  }

  const insertPost = db.prepare(
    `INSERT INTO z_posts (id, client_id, title, caption, hashtags_json, platform, content_type, category, status, scheduled_date, scheduled_time, timezone, assigned_member_id, media_url, notes, campaign_id, comments_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_POSTS) {
    insertPost.run(
      p.id,
      p.clientId,
      p.title,
      p.caption,
      JSON.stringify(p.hashtags),
      p.platform,
      p.contentType,
      p.category,
      p.status,
      p.scheduledDate,
      p.scheduledTime,
      p.assignedMemberId,
      p.mediaUrl || '',
      p.notes || '',
      p.campaignId || '',
      JSON.stringify(p.comments || []),
      p.updatedAt
    );
  }

  const insertTask = db.prepare(
    `INSERT INTO z_tasks (id, client_id, project_id, milestone_id, title, assigned_member_id, priority, due_date, description, status, attachments_json, comments_json, history_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of INITIAL_TASKS) {
    insertTask.run(
      t.id,
      t.clientId,
      t.projectId || '',
      t.milestoneId || '',
      t.title,
      t.assignedMemberId,
      t.priority,
      t.dueDate,
      t.description,
      t.status,
      JSON.stringify(t.attachments || []),
      JSON.stringify(t.comments || []),
      JSON.stringify(t.history || []),
      t.createdAt
    );
  }

  const insertMedia = db.prepare(
    `INSERT INTO z_media_assets (id, client_id, name, kind, folder, url, size_label, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const m of INITIAL_MEDIA) {
    insertMedia.run(
      m.id,
      m.clientId,
      m.name,
      m.kind,
      m.folder,
      m.url,
      m.sizeLabel,
      m.uploadedBy,
      m.createdAt
    );
  }

  const insertAI = db.prepare(
    `INSERT INTO z_saved_ai (id, client_id, workflow, platform, language, tone, title, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of INITIAL_AI_SAVED) {
    insertAI.run(
      s.id,
      s.clientId,
      s.workflow,
      s.platform,
      s.language,
      s.tone,
      s.title,
      s.content,
      s.createdAt
    );
  }

  const insertThread = db.prepare(
    `INSERT INTO z_threads (id, client_id, title, channel_type, project_id, participant_ids_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertMsg = db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const th of INITIAL_THREADS) {
    insertThread.run(
      th.id,
      th.clientId,
      th.title,
      th.channelType,
      th.projectId || '',
      JSON.stringify(th.participantIds),
      th.updatedAt
    );
    for (const msg of th.messages) {
      insertMsg.run(
        msg.id,
        th.id,
        msg.senderId,
        msg.senderName,
        msg.senderRole,
        msg.visibility,
        msg.body,
        msg.createdAt
      );
    }
  }

  const insertInv = db.prepare(
    `INSERT INTO z_invoices (id, invoice_number, client_id, retainer_label, issue_date, due_date, status, items_json, tax_pct, total_amount, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const inv of INITIAL_INVOICES) {
    insertInv.run(
      inv.id,
      inv.invoiceNumber,
      inv.clientId,
      inv.retainerLabel,
      inv.issueDate,
      inv.dueDate,
      inv.status,
      JSON.stringify(inv.items),
      inv.taxPct,
      inv.totalAmount,
      inv.notes
    );
  }

  const insertPay = db.prepare(
    `INSERT INTO z_payments (id, invoice_id, client_id, amount, method, paid_at, reference)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_PAYMENTS) {
    insertPay.run(p.id, p.invoiceId, p.clientId, p.amount, p.method, p.paidAt, p.reference);
  }

  const insertExp = db.prepare(
    `INSERT INTO z_expenses (id, client_id, category, description, amount, date, billable)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const e of INITIAL_EXPENSES) {
    insertExp.run(e.id, e.clientId || '', e.category, e.description, e.amount, e.date, e.billable ? 1 : 0);
  }

  const insertNotif = db.prepare(
    `INSERT INTO z_notifications (id, client_id, title, body, category, target_nav, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const n of INITIAL_NOTIFICATIONS) {
    insertNotif.run(
      n.id,
      n.clientId || '',
      n.title,
      n.body,
      n.category,
      n.targetNav,
      n.read ? 1 : 0,
      n.createdAt
    );
  }

  const insertAct = db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const a of INITIAL_ACTIVITY) {
    insertAct.run(a.id, a.clientId || '', a.actorName, a.actorRole, a.action, a.target, a.createdAt);
  }

  const insertAccAudit = db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const l of INITIAL_ACCOUNT_AUDIT_LOGS) {
    insertAccAudit.run(
      l.id,
      l.scope,
      l.actorEmail,
      l.actorRole,
      l.action,
      l.targetEmail,
      l.targetRole || '',
      l.detail,
      l.timestamp
    );
  }

  const insertPlatAudit = db.prepare(
    `INSERT INTO z_platform_audit_logs (id, actor_email, actor_role, action, target, severity, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const pa of INITIAL_PLATFORM_AUDIT_LOGS) {
    insertPlatAudit.run(pa.id, pa.actorEmail, pa.actorRole, pa.action, pa.target, pa.severity, pa.timestamp);
  }

  const insertTicket = db.prepare(
    `INSERT INTO z_support_tickets (id, agency_id, agency_name, subject, requester_email, priority, status, created_at, last_reply)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of INITIAL_PLATFORM_TICKETS) {
    insertTicket.run(
      t.id,
      t.agencyId,
      t.agencyName,
      t.subject,
      t.requesterEmail,
      t.priority,
      t.status,
      t.createdAt,
      t.lastReply || ''
    );
  }

  const insertRule = db.prepare(
    `INSERT INTO z_workflow_rules (id, name, client_id, trigger_name, condition_name, action_name, is_enabled, run_count, last_run_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of INITIAL_AUTOMATIONS) {
    insertRule.run(
      r.id,
      r.name,
      r.clientId,
      r.trigger,
      r.condition,
      r.action,
      r.isEnabled ? 1 : 0,
      r.runCount,
      r.lastRunAt || ''
    );
  }

  db.prepare(`INSERT INTO z_workspace_settings (id, settings_json) VALUES ('default', ?)`).run(
    JSON.stringify(INITIAL_WORKSPACE_SETTINGS)
  );

  applyAdminInitialPasswordFromEnv();
}
