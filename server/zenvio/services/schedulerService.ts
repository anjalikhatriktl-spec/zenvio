import crypto from 'node:crypto';
import { db } from '../../db.ts';
import { attemptOfficialPlatformPublish, isTokenExpired } from './socialOAuthService.ts';

function nowMinute(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

export function enqueueOrUpdateScheduledJob(input: {
  postId: string;
  clientId: string;
  platform: string;
  scheduledDate: string;
  scheduledTime: string;
}): void {
  if (!input.scheduledDate) return;
  const runAt = `${input.scheduledDate} ${input.scheduledTime || '10:00'}`;
  const now = nowMinute();

  const existing = db
    .prepare(
      `SELECT id FROM z_scheduled_jobs WHERE post_id = ? AND status IN ('queued', 'blocked_oauth', 'failed') LIMIT 1`
    )
    .get(input.postId) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE z_scheduled_jobs SET run_at = ?, platform = ?, status = 'queued', last_message = 'Rescheduled in durable queue.', updated_at = ? WHERE id = ?`
    ).run(runAt, input.platform, now, existing.id);
    return;
  }

  db.prepare(
    `INSERT INTO z_scheduled_jobs (id, post_id, client_id, platform, run_at, status, attempts, last_message, updated_at)
     VALUES (?, ?, ?, ?, ?, 'queued', 0, 'Queued for scheduled slot verification.', ?)`
  ).run(`job_${crypto.randomUUID().slice(0, 8)}`, input.postId, input.clientId, input.platform, runAt, now);
}

export function cancelScheduledJob(postId: string): void {
  db.prepare(
    `UPDATE z_scheduled_jobs SET status = 'cancelled', last_message = 'Cancelled by user or status change.', updated_at = ? WHERE post_id = ? AND status = 'queued'`
  ).run(nowMinute(), postId);
}

export function runDueScheduledJobs(): { processed: number; blockedOAuth: number } {
  const now = nowMinute();
  const dueJobs = db
    .prepare(
      `SELECT j.*, p.title AS post_title, p.status AS post_status
       FROM z_scheduled_jobs j
       JOIN z_posts p ON p.id = j.post_id
       WHERE j.status = 'queued' AND j.run_at <= ?
       ORDER BY j.run_at ASC
       LIMIT 25`
    )
    .all(now) as Array<{
    id: string;
    post_id: string;
    client_id: string;
    platform: string;
    post_title: string;
    post_status: string;
  }>;

  let processed = 0;
  let blockedOAuth = 0;

  for (const job of dueJobs) {
    processed += 1;
    // Approval gate enforcement: never auto-publish unapproved content
    const approvedStates = ['Approved', 'Ready to Publish', 'Scheduled'];
    if (!approvedStates.includes(job.post_status)) {
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'failed', attempts = attempts + 1, last_message = 'Blocked: client approval required before publishing.', updated_at = ? WHERE id = ?`
      ).run(now, job.id);
      continue;
    }

    const oauthAcc = db
      .prepare(
        `SELECT * FROM z_social_accounts WHERE client_id = ? AND platform = ? AND connection_mode = 'oauth_connected' AND oauth_token_enc != '' LIMIT 1`
      )
      .get(job.client_id, job.platform) as Record<string, unknown> | undefined;

    if (!oauthAcc) {
      blockedOAuth += 1;
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'blocked_oauth', attempts = attempts + 1, last_message = 'Pending OAuth configuration: official platform API token not connected (post not falsely marked Published).', updated_at = ? WHERE id = ?`
      ).run(now, job.id);

      db.prepare(
        `INSERT INTO z_notifications (id, client_id, title, body, category, target_nav, read, created_at)
         VALUES (?, ?, ?, ?, 'Approval', 'posts', 0, ?)`
      ).run(
        `ntf_${crypto.randomUUID().slice(0, 8)}`,
        job.client_id,
        `Auto-Publish Blocked (${job.platform} OAuth Missing)`,
        `"${job.post_title}" reached its scheduled time but requires an authorized ${job.platform} OAuth connection to publish externally.`,
        now
      );
    } else if (isTokenExpired(String(oauthAcc.token_expires_at || ''))) {
      blockedOAuth += 1;
      db.prepare(
        `UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = 'Token expired before scheduled publish.' WHERE id = ?`
      ).run(String(oauthAcc.id));
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'blocked_oauth', attempts = attempts + 1, last_message = 'OAuth token expired; reconnect required before publishing.', updated_at = ? WHERE id = ?`
      ).run(now, job.id);
    } else {
      const postRow = db.prepare(`SELECT title, caption, media_url FROM z_posts WHERE id = ?`).get(job.post_id) as
        | { title: string; caption: string; media_url: string }
        | undefined;
      void attemptOfficialPlatformPublish({
        accountRow: oauthAcc,
        post: {
          title: postRow?.title || job.post_title,
          caption: postRow?.caption || '',
          mediaUrl: postRow?.media_url || '',
        },
      }).then((pubRes) => {
        if (!pubRes.ok) {
          db.prepare(
            `UPDATE z_scheduled_jobs SET status = 'failed', attempts = attempts + 1, last_message = ?, updated_at = ? WHERE id = ?`
          ).run(pubRes.message, nowMinute(), job.id);
        } else {
          db.prepare(`UPDATE z_posts SET status = 'Published', updated_at = ? WHERE id = ?`).run(
            nowMinute(),
            job.post_id
          );
          db.prepare(
            `UPDATE z_scheduled_jobs SET status = 'completed', attempts = attempts + 1, last_message = ?, updated_at = ? WHERE id = ?`
          ).run(pubRes.message, nowMinute(), job.id);
        }
      });
    }
  }

  return { processed, blockedOAuth };
}

let schedulerStarted = false;

export function startZenvioScheduler(): void {
  if (schedulerStarted || process.env.VITEST === 'true') return;
  schedulerStarted = true;
  // Recover any missed jobs on startup and check periodically every 60s
  try {
    runDueScheduledJobs();
  } catch {
    // ignore startup tick errors
  }
  const timer = setInterval(() => {
    try {
      runDueScheduledJobs();
    } catch {
      // ignore interval errors
    }
  }, 60_000);
  timer.unref();
}
