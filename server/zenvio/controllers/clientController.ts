import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { db } from '../../db.ts';
import {
  assertClientScope,
  getAccessibleClientIds,
  mapDbUserRow,
  type ZenvioAuthedRequest,
} from '../middleware/zenvioAuth.ts';
import { zenvioClientSaveSchema } from '../validators/zenvioValidators.ts';
import { isClientRole, PERMANENT_OWNER_ID } from '../../../src/services/rbac.ts';
import { SAMPLE_CLIENT_ANALYTICS } from '../../../src/data/agencySeed.ts';
import {
  buildOAuthAuthorizationUrl,
  exchangeOAuthCallbackCode,
  getOAuthReadinessSummary,
  isTokenExpired,
  OAUTH_PLATFORM_SPECS,
  refreshStoredOAuthAccount,
} from '../services/socialOAuthService.ts';
import { fetchRealClientAnalytics } from '../services/socialAnalyticsService.ts';
import { getInfrastructureStatus } from '../adapters/databaseAdapter.ts';
import { migrateSqliteToMongo, scheduleMongoSync } from '../db/migrateSqliteToMongo.ts';
import { isMongoConnected } from '../db/mongoConnection.ts';
import {
  connectAndVerifyFirebase,
  disconnectFirebaseIntegration,
  getPublicFirebaseClientConfig,
  testExistingFirebaseConnection,
} from '../services/firebaseService.ts';
import {
  connectAndVerifyRender,
  disconnectRenderIntegration,
  listRenderServiceDeploys,
  testExistingRenderConnection,
  triggerRenderServiceDeploy,
} from '../services/renderService.ts';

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

export function getOAuthReadinessList() {
  return getOAuthReadinessSummary();
}

export function getWorkspaceBootstrap(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const allowedIds = getAccessibleClientIds(auth);
  const isClient = isClientRole(auth.user.role);
  const isSuperAdmin = Boolean(auth.platformAdmin) || auth.user.isPermanentOwner;
  const canSeeFinance = isSuperAdmin || Boolean(auth.user.permissions.manageFinance);

  const clientRows = db.prepare(`SELECT * FROM z_clients ORDER BY created_at DESC`).all() as Array<
    Record<string, unknown>
  >;
  const socialRows = db
    .prepare(`SELECT * FROM z_social_accounts ORDER BY created_at DESC`)
    .all() as Array<Record<string, unknown>>;

  const allClients = clientRows.map((row) => {
    const data = safeJson<Record<string, unknown>>(row.data_json, {});
    const cid = String(row.id);
    const clientSocials = socialRows
      .filter((s) => String(s.client_id) === cid)
      .map((s) => ({
        id: String(s.id),
        clientId: cid,
        platform: String(s.platform),
        accountName: String(s.account_name),
        handle: String(s.handle),
        status: String(s.status),
        followersCount: Number(s.followers_count || 0),
        profileUrl: String(s.profile_url || ''),
        connectionMode: String(s.connection_mode || 'planning_profile'),
        tokenExpiresAt: String(s.token_expires_at || ''),
        tokenExpired:
          String(s.connection_mode || '') === 'oauth_connected' &&
          isTokenExpired(String(s.token_expires_at || '')),
        lastError: String(s.last_error || ''),
      }));
    return {
      ...data,
      id: cid,
      status: String(row.status),
      crmStage: String(row.crm_stage),
      monthlyRetainer: isClient ? undefined : Number(row.monthly_retainer || 0),
      monthlyPostGoal: Number(row.monthly_post_goal || 20),
      socialAccounts: clientSocials,
      createdAt: String(row.created_at),
    };
  });

  const clients = allClients.filter((c) => allowedIds.includes(c.id));

  // Team: clients only see limited lead/contact names, never other users' private audit emails unless Agency Staff/Owner
  const userRows = db.prepare(`SELECT * FROM z_users ORDER BY joined_at ASC`).all() as Array<
    Record<string, unknown>
  >;
  const team = userRows
    .map(mapDbUserRow)
    .filter((u) => !isClient || u.id === auth.user.id || u.role === 'Account Manager' || u.isPermanentOwner);

  const inAllowed = (cid: unknown) => allowedIds.includes(String(cid || ''));

  const projects = (
    db.prepare(`SELECT * FROM z_projects ORDER BY created_at DESC`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter((p) => inAllowed(p.client_id))
    .map((p) => ({
      id: String(p.id),
      clientId: String(p.client_id),
      name: String(p.name),
      description: String(p.description || ''),
      leadMemberId: String(p.lead_member_id),
      assignedMemberIds: safeJson<string[]>(p.assigned_member_ids_json, []),
      status: String(p.status),
      startDate: String(p.start_date),
      dueDate: String(p.due_date),
      milestones: safeJson(p.milestones_json, []),
      createdAt: String(p.created_at),
    }));

  const campaigns = (
    db.prepare(`SELECT * FROM z_campaigns`).all() as Array<Record<string, unknown>>
  )
    .filter((c) => inAllowed(c.client_id))
    .map((c) => ({
      id: String(c.id),
      clientId: String(c.client_id),
      name: String(c.name),
      objective: String(c.objective || ''),
      status: String(c.status),
      startDate: String(c.start_date),
      endDate: String(c.end_date),
      platforms: safeJson<string[]>(c.platforms_json, []),
      budgetLabel: isClient ? '' : String(c.budget_label || ''),
    }));

  const posts = (
    db.prepare(`SELECT * FROM z_posts ORDER BY scheduled_date ASC, updated_at DESC`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter((p) => inAllowed(p.client_id))
    .map((p) => ({
      id: String(p.id),
      clientId: String(p.client_id),
      title: String(p.title),
      caption: String(p.caption),
      hashtags: safeJson<string[]>(p.hashtags_json, []),
      platform: String(p.platform),
      contentType: String(p.content_type),
      category: String(p.category),
      status: String(p.status),
      scheduledDate: String(p.scheduled_date || ''),
      scheduledTime: String(p.scheduled_time || '10:00'),
      timezone: String(p.timezone || 'Asia/Kolkata'),
      assignedMemberId: String(p.assigned_member_id || ''),
      mediaUrl: String(p.media_url || ''),
      notes: isClient ? '' : String(p.notes || ''),
      campaignId: String(p.campaign_id || ''),
      comments: safeJson(p.comments_json, []),
      updatedAt: String(p.updated_at),
    }));

  const tasks = isClient
    ? []
    : (
        db.prepare(`SELECT * FROM z_tasks ORDER BY due_date ASC`).all() as Array<
          Record<string, unknown>
        >
      )
        .filter((t) => inAllowed(t.client_id))
        .map((t) => ({
          id: String(t.id),
          clientId: String(t.client_id),
          projectId: String(t.project_id || '') || undefined,
          milestoneId: String(t.milestone_id || '') || undefined,
          title: String(t.title),
          assignedMemberId: String(t.assigned_member_id || ''),
          priority: String(t.priority),
          dueDate: String(t.due_date),
          description: String(t.description || ''),
          status: String(t.status),
          attachments: safeJson(t.attachments_json, []),
          comments: safeJson(t.comments_json, []),
          history: safeJson(t.history_json, []),
          createdAt: String(t.created_at),
        }));

  const media = (
    db.prepare(`SELECT * FROM z_media_assets ORDER BY created_at DESC`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter((m) => inAllowed(m.client_id))
    .map((m) => ({
      id: String(m.id),
      clientId: String(m.client_id),
      name: String(m.name),
      kind: String(m.kind),
      folder: String(m.folder),
      url: String(m.url),
      sizeLabel: String(m.size_label),
      mimeType: String(m.mime_type || ''),
      uploadedBy: String(m.uploaded_by),
      createdAt: String(m.created_at),
    }));

  const savedAI = isClient
    ? []
    : (
        db.prepare(`SELECT * FROM z_saved_ai ORDER BY created_at DESC`).all() as Array<
          Record<string, unknown>
        >
      )
        .filter((s) => inAllowed(s.client_id))
        .map((s) => ({
          id: String(s.id),
          clientId: String(s.client_id),
          workflow: String(s.workflow),
          platform: String(s.platform),
          language: String(s.language),
          tone: String(s.tone),
          title: String(s.title),
          content: String(s.content),
          createdAt: String(s.created_at),
        }));

  const msgRows = db
    .prepare(`SELECT * FROM z_thread_messages ORDER BY created_at ASC`)
    .all() as Array<Record<string, unknown>>;

  const threads = (
    db.prepare(`SELECT * FROM z_threads ORDER BY updated_at DESC`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter((th) => inAllowed(th.client_id) && (!isClient || th.channel_type === 'Client Thread'))
    .map((th) => ({
      id: String(th.id),
      clientId: String(th.client_id),
      title: String(th.title),
      channelType: String(th.channel_type),
      projectId: String(th.project_id || '') || undefined,
      participantIds: safeJson<string[]>(th.participant_ids_json, []),
      updatedAt: String(th.updated_at),
      messages: msgRows
        .filter(
          (m) =>
            String(m.thread_id) === String(th.id) &&
            (!isClient || String(m.visibility) === 'Client Visible')
        )
        .map((m) => ({
          id: String(m.id),
          senderId: String(m.sender_id),
          senderName: String(m.sender_name),
          senderRole: String(m.sender_role),
          visibility: String(m.visibility),
          body: String(m.body),
          createdAt: String(m.created_at),
        })),
    }));

  const invoices =
    canSeeFinance || isClient
      ? (
          db.prepare(`SELECT * FROM z_invoices ORDER BY due_date DESC`).all() as Array<
            Record<string, unknown>
          >
        )
          .filter((inv) => inAllowed(inv.client_id))
          .map((inv) => ({
            id: String(inv.id),
            invoiceNumber: String(inv.invoice_number),
            clientId: String(inv.client_id),
            retainerLabel: String(inv.retainer_label),
            issueDate: String(inv.issue_date),
            dueDate: String(inv.due_date),
            status: String(inv.status),
            items: safeJson(inv.items_json, []),
            taxPct: Number(inv.tax_pct || 18),
            totalAmount: Number(inv.total_amount || 0),
            notes: String(inv.notes || ''),
          }))
      : [];

  const payments = canSeeFinance
    ? (
        db.prepare(`SELECT * FROM z_payments ORDER BY paid_at DESC`).all() as Array<
          Record<string, unknown>
        >
      ).map((p) => ({
        id: String(p.id),
        invoiceId: String(p.invoice_id),
        clientId: String(p.client_id),
        amount: Number(p.amount),
        method: String(p.method),
        paidAt: String(p.paid_at),
        reference: String(p.reference),
      }))
    : [];

  const expenses = canSeeFinance
    ? (
        db.prepare(`SELECT * FROM z_expenses ORDER BY date DESC`).all() as Array<
          Record<string, unknown>
        >
      ).map((e) => ({
        id: String(e.id),
        clientId: String(e.client_id || '') || undefined,
        category: String(e.category),
        description: String(e.description),
        amount: Number(e.amount),
        date: String(e.date),
        billable: Boolean(e.billable),
      }))
    : [];

  const notifications = (
    db.prepare(`SELECT * FROM z_notifications ORDER BY created_at DESC LIMIT 40`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter((n) => !n.client_id || inAllowed(n.client_id))
    .map((n) => ({
      id: String(n.id),
      clientId: String(n.client_id || '') || undefined,
      title: String(n.title),
      body: String(n.body),
      category: String(n.category),
      targetNav: String(n.target_nav),
      read: Boolean(n.read),
      createdAt: String(n.created_at),
    }));

  const activity = isClient
    ? []
    : (
        db.prepare(`SELECT * FROM z_activity_logs ORDER BY created_at DESC LIMIT 60`).all() as Array<
          Record<string, unknown>
        >
      )
        .filter((a) => !a.client_id || inAllowed(a.client_id))
        .map((a) => ({
          id: String(a.id),
          clientId: String(a.client_id || '') || undefined,
          actorName: String(a.actor_name),
          actorRole: String(a.actor_role),
          action: String(a.action),
          target: String(a.target),
          createdAt: String(a.created_at),
        }));

  const accountAuditLogs = isClient
    ? []
    : (
        db
          .prepare(`SELECT * FROM z_account_audit_logs ORDER BY timestamp DESC LIMIT 80`)
          .all() as Array<Record<string, unknown>>
      )
        .filter((l) => isSuperAdmin || String(l.scope) === 'agency')
        .map((l) => ({
          id: String(l.id),
          scope: String(l.scope),
          actorEmail: String(l.actor_email),
          actorRole: String(l.actor_role),
          action: String(l.action),
          targetEmail: String(l.target_email),
          targetRole: String(l.target_role || ''),
          detail: String(l.detail),
          timestamp: String(l.timestamp),
        }));

  const platformAgencies = isSuperAdmin
    ? (
        db.prepare(`SELECT * FROM z_platform_agencies ORDER BY registered_at DESC`).all() as Array<
          Record<string, unknown>
        >
      ).map((a) => ({
        id: String(a.id),
        name: String(a.name),
        ownerName: String(a.owner_name),
        ownerEmail: String(a.owner_email),
        plan: String(a.plan),
        status: String(a.status),
        monthlyPrice: Number(a.monthly_price),
        clientsCount: Number(a.clients_count),
        teamCount: Number(a.team_count),
        registeredAt: String(a.registered_at),
      }))
    : [];

  const platformAdmins = isSuperAdmin
    ? (
        db.prepare(`SELECT * FROM z_platform_admins`).all() as Array<Record<string, unknown>>
      ).map((pa) => ({
        id: String(pa.id),
        fullName: String(pa.full_name),
        email: String(pa.email),
        role: String(pa.role),
        isPermanentPlatformOwner: Boolean(pa.is_permanent_platform_owner),
        status: String(pa.status),
        lastLoginAt: String(pa.last_login_at || 'Never'),
        mustChangePassword: Boolean(pa.must_change_password),
      }))
    : [];

  const platformTickets = (
    db.prepare(`SELECT * FROM z_support_tickets ORDER BY created_at DESC`).all() as Array<
      Record<string, unknown>
    >
  )
    .filter(
      (tk) =>
        isSuperAdmin ||
        String(tk.requester_email).toLowerCase() === auth.user.email.toLowerCase() ||
        clients.some((c) => String((c as { email?: string }).email || '').toLowerCase() === String(tk.requester_email).toLowerCase())
    )
    .map((tk) => ({
      id: String(tk.id),
      agencyId: String(tk.agency_id),
      agencyName: String(tk.agency_name),
      subject: String(tk.subject),
      requesterEmail: String(tk.requester_email),
      priority: String(tk.priority),
      status: String(tk.status),
      createdAt: String(tk.created_at),
      lastReply: String(tk.last_reply || '') || undefined,
    }));

  const platformAuditLogs = isSuperAdmin
    ? (
        db
          .prepare(`SELECT * FROM z_platform_audit_logs ORDER BY timestamp DESC LIMIT 60`)
          .all() as Array<Record<string, unknown>>
      ).map((l) => ({
        id: String(l.id),
        actorEmail: String(l.actor_email),
        actorRole: String(l.actor_role),
        action: String(l.action),
        target: String(l.target),
        severity: String(l.severity),
        timestamp: String(l.timestamp),
      }))
    : [];

  const automations = isClient
    ? []
    : (
        db.prepare(`SELECT * FROM z_workflow_rules`).all() as Array<Record<string, unknown>>
      ).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        clientId: String(r.client_id),
        trigger: String(r.trigger_name),
        condition: String(r.condition_name),
        action: String(r.action_name),
        isEnabled: Boolean(r.is_enabled),
        runCount: Number(r.run_count || 0),
        lastRunAt: String(r.last_run_at || '') || undefined,
      }));

  const scheduledJobs = isClient
    ? []
    : (
        db.prepare(`SELECT * FROM z_scheduled_jobs ORDER BY run_at ASC`).all() as Array<
          Record<string, unknown>
        >
      ).filter((j) => inAllowed(j.client_id));

  const wsRow = db.prepare(`SELECT settings_json FROM z_workspace_settings WHERE id = 'default'`).get() as
    | { settings_json: string }
    | undefined;

  res.json({
    clients,
    team,
    projects,
    campaigns,
    posts,
    tasks,
    media,
    savedAI,
    threads,
    invoices,
    payments,
    expenses,
    notifications,
    activity,
    accountAuditLogs,
    platformAgencies,
    platformAdmins,
    platformTickets,
    platformAuditLogs,
    automations,
    scheduledJobs,
    oauthReadiness: getOAuthReadinessList(),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    sampleAnalyticsByClient: SAMPLE_CLIENT_ANALYTICS,
    workspaceSettings: wsRow ? safeJson(wsRow.settings_json, {}) : {},
  });
}

export function saveClientHandler(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioClientSaveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client payload.' });
    return;
  }
  const auth = req.zAuth!;
  const d = parsed.data;
  const now = nowMinute();

  if (d.id) {
    if (!assertClientScope(req, res, d.id)) return;
    if (!auth.user.isPermanentOwner && !auth.user.permissions.editClients) {
      res.status(403).json({ error: 'Missing editClients permission.' });
      return;
    }
    const existing = db.prepare(`SELECT created_at FROM z_clients WHERE id = ?`).get(d.id) as
      | { created_at: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    db.prepare(
      `UPDATE z_clients SET status = ?, crm_stage = ?, monthly_retainer = ?, monthly_post_goal = ?, data_json = ? WHERE id = ?`
    ).run(d.status, d.crmStage, d.monthlyRetainer, d.monthlyPostGoal, JSON.stringify(d), d.id);

    scheduleMongoSync();
    res.json({ ok: true, client: { ...d, id: d.id, createdAt: existing.created_at } });
    return;
  }

  if (!auth.user.isPermanentOwner && !auth.user.permissions.addClients) {
    res.status(403).json({ error: 'Missing addClients permission.' });
    return;
  }

  const newId = `cli_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = now.slice(0, 10);
  const memberIds = Array.from(
    new Set([PERMANENT_OWNER_ID, auth.user.id, ...(d.assignedMemberIds || [])])
  );
  const fullClient = { ...d, id: newId, assignedMemberIds: memberIds, createdAt };

  db.prepare(
    `INSERT INTO z_clients (id, status, crm_stage, monthly_retainer, monthly_post_goal, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId,
    d.status,
    d.crmStage,
    d.monthlyRetainer,
    d.monthlyPostGoal,
    JSON.stringify(fullClient),
    createdAt
  );

  // Sync creator/owner client assignments
  for (const mId of memberIds) {
    const u = db.prepare(`SELECT assigned_client_ids_json FROM z_users WHERE id = ?`).get(mId) as
      | { assigned_client_ids_json: string }
      | undefined;
    if (u) {
      const next = Array.from(new Set([...safeJson<string[]>(u.assigned_client_ids_json, []), newId]));
      db.prepare(`UPDATE z_users SET assigned_client_ids_json = ? WHERE id = ?`).run(
        JSON.stringify(next),
        mId
      );
    }
  }

  db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, 'Added Client Workspace', ?, ?)`
  ).run(
    `act_${crypto.randomUUID().slice(0, 8)}`,
    newId,
    auth.user.fullName,
    auth.user.role,
    d.businessName,
    now
  );

  scheduleMongoSync();
  res.status(201).json({ ok: true, client: fullClient });
}

export function toggleArchiveClientHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  if (!assertClientScope(req, res, id)) return;
  const row = db.prepare(`SELECT status, data_json FROM z_clients WHERE id = ?`).get(id) as
    | { status: string; data_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }
  const nextStatus = row.status === 'Active' ? 'Archived' : 'Active';
  const data = safeJson<Record<string, unknown>>(row.data_json, {});
  data.status = nextStatus;
  db.prepare(`UPDATE z_clients SET status = ?, data_json = ? WHERE id = ?`).run(
    nextStatus,
    JSON.stringify(data),
    id
  );
  res.json({ ok: true, status: nextStatus });
}

export function addSocialAccountHandler(req: ZenvioAuthedRequest, res: Response): void {
  const clientId = String(req.params.clientId);
  if (!assertClientScope(req, res, clientId)) return;
  const { platform, accountName, handle, followersCount = 0 } = req.body as {
    platform: string;
    accountName: string;
    handle: string;
    followersCount?: number;
  };
  if (!platform || !accountName?.trim() || !handle?.trim()) {
    res.status(400).json({ error: 'Platform, account name, and handle are required.' });
    return;
  }
  const id = `sa_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, connection_mode)
     VALUES (?, ?, ?, ?, ?, 'Planning Profile', ?, 'planning_profile')`
  ).run(id, clientId, platform, accountName.trim(), handle.trim(), Number(followersCount || 0));

  res.status(201).json({
    ok: true,
    account: {
      id,
      clientId,
      platform,
      accountName: accountName.trim(),
      handle: handle.trim(),
      status: 'Planning Profile',
      followersCount: Number(followersCount || 0),
    },
  });
}

export function removeSocialAccountHandler(req: ZenvioAuthedRequest, res: Response): void {
  const { clientId, accountId } = req.params as { clientId: string; accountId: string };
  if (!assertClientScope(req, res, clientId)) return;
  db.prepare(`DELETE FROM z_social_accounts WHERE id = ? AND client_id = ?`).run(accountId, clientId);
  scheduleMongoSync();
  res.json({ ok: true });
}

export function initiateOAuthConnectHandler(req: ZenvioAuthedRequest, res: Response): void {
  const platform = String(req.params.platform);
  const clientId = String(req.body?.clientId || req.query?.clientId || req.zAuth?.user.assignedClientIds[0] || '');
  if (clientId && !assertClientScope(req, res, clientId)) return;

  if (!OAUTH_PLATFORM_SPECS[platform]) {
    res.status(400).json({ error: `Unsupported OAuth platform "${platform}".` });
    return;
  }

  const appUrl = process.env.APP_URL || 'http://localhost:4000';
  const result = buildOAuthAuthorizationUrl({
    platform,
    clientId,
    actorId: req.zAuth!.user.id,
    appUrl,
  });

  if (!result.configured) {
    res.status(501).json({
      configured: false,
      platform,
      error: `${platform} OAuth credentials are not configured (${result.spec.envId} / ${result.spec.envSecret} missing in server environment). Account remains in Planning Profile mode — never simulated as connected.`,
      requiredEnvVars: [result.spec.envId, result.spec.envSecret],
      scopes: result.spec.scopes,
      publishingCapabilities: result.spec.publishingCapabilities,
      note: result.spec.limitationsNote,
    });
    return;
  }
  res.json({
    configured: true,
    platform,
    authorizationUrl: result.authorizationUrl,
    scopes: result.scopes,
  });
}

export async function oauthCallbackHandler(req: Request, res: Response): Promise<void> {
  const platform = String(req.params.platform || '');
  const code = String(req.query.code || '');
  const stateToken = String(req.query.state || '');
  const oauthError = String(req.query.error || '');

  if (oauthError) {
    res.status(400).json({ ok: false, error: `${platform} OAuth denied: ${oauthError}` });
    return;
  }
  if (!code || !stateToken) {
    res.status(400).json({ ok: false, error: 'Missing OAuth code or signed state parameter.' });
    return;
  }

  const appUrl = process.env.APP_URL || 'http://localhost:4000';
  const result = await exchangeOAuthCallbackCode({ platform, code, stateToken, appUrl });
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  res.json({
    ok: true,
    platform,
    accountId: result.accountId,
    clientId: result.clientId,
    status: 'Connected',
    expiresAt: result.expiresAt,
  });
}

export async function refreshSocialAccountHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const { clientId, accountId } = req.params as { clientId: string; accountId: string };
  if (!assertClientScope(req, res, clientId)) return;
  const result = await refreshStoredOAuthAccount(accountId, clientId);
  res.status(result.ok ? 200 : 400).json(result);
}

export async function getClientAnalyticsHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const clientId = String(req.params.clientId || '');
  const range = String(req.query.range || '30d');
  if (!assertClientScope(req, res, clientId)) return;
  const analytics = await fetchRealClientAnalytics(clientId, range);
  res.json(analytics);
}

export function getInfrastructureStatusHandler(_req: ZenvioAuthedRequest, res: Response): void {
  res.json(getInfrastructureStatus());
}

export async function mongoMigrateHandler(_req: ZenvioAuthedRequest, res: Response): Promise<void> {
  if (!isMongoConnected()) {
    res.status(501).json({
      ok: false,
      error: 'MONGODB_URI is not connected. Add MONGODB_URI to .env and restart the server.',
    });
    return;
  }
  const summary = await migrateSqliteToMongo();
  res.json({ ok: true, migrated: summary });
}

export function getFirebasePublicConfigHandler(_req: Request, res: Response): void {
  res.json(getPublicFirebaseClientConfig());
}

export async function connectFirebaseHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const body = req.body as {
    projectId?: string;
    storageBucket?: string;
    serviceAccountJson?: string;
    webConfig?: { apiKey?: string; authDomain?: string; projectId?: string; storageBucket?: string; appId?: string };
  };
  if (!body?.serviceAccountJson?.trim()) {
    res.status(400).json({ ok: false, error: 'Firebase Service Account JSON is required for backend verification.' });
    return;
  }
  const auth = req.zAuth!;
  const resConnect = await connectAndVerifyFirebase({
    projectId: String(body.projectId || ''),
    storageBucket: body.storageBucket,
    webConfig: body.webConfig,
    serviceAccountJson: body.serviceAccountJson,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
  });
  if (!resConnect.ok) {
    res.status(400).json({ ok: false, error: resConnect.error });
    return;
  }
  res.json({ ok: true, firebase: resConnect.status });
}

export async function testFirebaseHandler(_req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const result = await testExistingFirebaseConnection();
  res.status(result.ok ? 200 : 400).json(result);
}

export async function disconnectFirebaseHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const auth = req.zAuth!;
  await disconnectFirebaseIntegration(auth.user.email, auth.user.role);
  res.json({ ok: true, status: 'disconnected' });
}

export async function connectRenderHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const body = req.body as { apiKey?: string };
  if (!body?.apiKey?.trim()) {
    res.status(400).json({ ok: false, error: 'Render API key is required.' });
    return;
  }
  const auth = req.zAuth!;
  const resConnect = await connectAndVerifyRender({
    apiKey: body.apiKey,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
  });
  if (!resConnect.ok) {
    res.status(400).json({ ok: false, error: resConnect.error });
    return;
  }
  res.json({ ok: true, render: resConnect.status });
}

export async function testRenderHandler(_req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const result = await testExistingRenderConnection();
  res.status(result.ok ? 200 : 400).json(result);
}

export async function listRenderDeploysHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const serviceId = String(req.params.serviceId || '').trim();
  if (!serviceId) {
    res.status(400).json({ ok: false, error: 'Render serviceId is required.' });
    return;
  }
  const result = await listRenderServiceDeploys(serviceId);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, deploys: result.deploys || [] });
}

export async function triggerRenderDeployHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const { serviceId } = req.body as { serviceId?: string };
  if (!serviceId?.trim()) {
    res.status(400).json({ ok: false, error: 'Render serviceId is required.' });
    return;
  }
  const auth = req.zAuth!;
  const result = await triggerRenderServiceDeploy({
    serviceId: serviceId.trim(),
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
  });
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, deploy: result.deploy });
}

export function disconnectRenderHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  disconnectRenderIntegration(auth.user.email, auth.user.role);
  res.json({ ok: true, status: 'disconnected' });
}

export function createAgencyHandler(req: ZenvioAuthedRequest, res: Response): void {
  const { name, ownerName, ownerEmail, plan = 'Starter' } = req.body as {
    name: string;
    ownerName: string;
    ownerEmail: string;
    plan?: 'Starter' | 'Growth' | 'Enterprise';
  };
  if (!name?.trim() || !ownerName?.trim() || !ownerEmail?.trim()) {
    res.status(400).json({ error: 'Agency name, owner name, and email are required.' });
    return;
  }
  const id = `ag_${crypto.randomUUID().slice(0, 8)}`;
  const monthlyPrice = plan === 'Enterprise' ? 24999 : plan === 'Growth' ? 9999 : 3999;
  const now = nowMinute();
  db.prepare(
    `INSERT INTO z_platform_agencies (id, name, owner_name, owner_email, plan, status, monthly_price, clients_count, team_count, registered_at)
     VALUES (?, ?, ?, ?, ?, 'Active', ?, 1, 1, ?)`
  ).run(id, name.trim(), ownerName.trim(), ownerEmail.toLowerCase().trim(), plan, monthlyPrice, now.slice(0, 10));
  res.status(201).json({ ok: true, id });
}

export function updateAgencyStatusHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const status = String(req.body?.status || 'Active');
  db.prepare(`UPDATE z_platform_agencies SET status = ? WHERE id = ?`).run(status, id);
  res.json({ ok: true });
}

export function updateAgencyPlanHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const { plan, monthlyPrice } = req.body as { plan: string; monthlyPrice: number };
  db.prepare(`UPDATE z_platform_agencies SET plan = ?, monthly_price = ? WHERE id = ?`).run(
    plan,
    Number(monthlyPrice || 3999),
    id
  );
  res.json({ ok: true });
}

export function submitSupportTicketHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const subject = String(req.body?.subject || '').trim();
  if (!subject) {
    res.status(400).json({ error: 'Support subject is required.' });
    return;
  }
  const clientId = auth.user.assignedClientIds[0] || '';
  const clientRow = clientId
    ? (db.prepare(`SELECT data_json FROM z_clients WHERE id = ?`).get(clientId) as
        | { data_json: string }
        | undefined)
    : undefined;
  const clientData = clientRow ? safeJson<{ businessName?: string }>(clientRow.data_json, {}) : {};
  const id = `tkt_${crypto.randomUUID().slice(0, 8)}`;
  const now = nowMinute();
  db.prepare(
    `INSERT INTO z_support_tickets (id, agency_id, agency_name, subject, requester_email, priority, status, created_at)
     VALUES (?, 'ag_zenvio_flagship', ?, ?, ?, 'Medium', 'Open', ?)`
  ).run(id, clientData.businessName || 'ZENVIO Client', subject, auth.user.email, now);
  res.status(201).json({ ok: true, id });
}

export function replySupportTicketHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const { reply, status } = req.body as { reply?: string; status: string };
  db.prepare(`UPDATE z_support_tickets SET status = ?, last_reply = COALESCE(NULLIF(?, ''), last_reply) WHERE id = ?`).run(
    status,
    (reply || '').trim(),
    id
  );
  res.json({ ok: true });
}
