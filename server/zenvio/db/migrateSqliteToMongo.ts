import { db } from '../../db.ts';
import { isMongoConnected } from './mongoConnection.ts';
import { ZenvioMongoModels } from '../models/mongooseModels.ts';

function safeJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || '')) as T;
  } catch {
    return fallback;
  }
}

export interface MongoMigrationSummary {
  clients: number;
  users: number;
  platformAdmins: number;
  platformAgencies: number;
  socialAccounts: number;
  projects: number;
  campaigns: number;
  posts: number;
  tasks: number;
  mediaAssets: number;
  invoices: number;
}

/**
 * Idempotent migration from SQLite (data/socialflow.db) into MongoDB Atlas.
 * Preserves existing string IDs (cli_rksd, cli_luxe, tm_owner_anjali, etc.) so URLs & tokens stay intact.
 */
export async function migrateSqliteToMongo(): Promise<MongoMigrationSummary> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB is not connected; configure MONGODB_URI first.');
  }

  const clientRows = db.prepare(`SELECT * FROM z_clients`).all() as Array<Record<string, unknown>>;
  if (clientRows.length > 0) {
    await ZenvioMongoModels.Client.bulkWrite(
      clientRows.map((row) => {
        const d = safeJson<Record<string, unknown>>(row.data_json, {});
        return {
          updateOne: {
            filter: { _id: String(row.id) },
            update: {
              $set: {
                status: String(row.status),
                crmStage: String(row.crm_stage),
                monthlyRetainer: Number(row.monthly_retainer || 0),
                monthlyPostGoal: Number(row.monthly_post_goal || 20),
                businessName: String(d.businessName || 'Client'),
                businessLogo: String(d.businessLogo || ''),
                industry: String(d.industry || 'Marketing'),
                businessWebsite: String(d.businessWebsite || ''),
                contactPerson: String(d.contactPerson || ''),
                email: String(d.email || ''),
                phoneNumber: String(d.phoneNumber || ''),
                businessAddress: String(d.businessAddress || ''),
                targetAudience: String(d.targetAudience || ''),
                targetLocation: String(d.targetLocation || ''),
                businessDescription: String(d.businessDescription || ''),
                brandVoice: String(d.brandVoice || ''),
                primaryMarketingGoal: String(d.primaryMarketingGoal || ''),
                competitors: String(d.competitors || ''),
                mainServices: String(d.mainServices || ''),
                products: String(d.products || ''),
                primaryKeywords: String(d.primaryKeywords || ''),
                socialPlatforms: Array.isArray(d.socialPlatforms) ? d.socialPlatforms : [],
                brandColours: Array.isArray(d.brandColours) ? d.brandColours : [],
                preferredFonts: String(d.preferredFonts || ''),
                contentTone: String(d.contentTone || ''),
                wordsToAvoid: String(d.wordsToAvoid || ''),
                brandInstructions: String(d.brandInstructions || ''),
                assignedMemberIds: Array.isArray(d.assignedMemberIds) ? d.assignedMemberIds : [],
                subscriptionPlan: String(d.subscriptionPlan || 'Starter'),
                createdAtDate: String(row.created_at),
              },
            },
            upsert: true,
          },
        };
      })
    );
  }

  const userRows = db.prepare(`SELECT * FROM z_users`).all() as Array<Record<string, unknown>>;
  if (userRows.length > 0) {
    await ZenvioMongoModels.User.bulkWrite(
      userRows.map((r) => ({
        updateOne: {
          filter: { _id: String(r.id) },
          update: {
            $set: {
              fullName: String(r.full_name),
              email: String(r.email).toLowerCase(),
              passwordHash: String(r.password_hash),
              avatarUrl: String(r.avatar_url || ''),
              role: String(r.role),
              jobTitle: String(r.job_title || ''),
              isPermanentOwner: Boolean(r.is_permanent_owner),
              invitationStatus: String(r.invitation_status || 'Accepted'),
              accountStatus: String(r.account_status || 'Active'),
              assignedClientIds: safeJson<string[]>(r.assigned_client_ids_json, []),
              assignedProjectIds: safeJson<string[]>(r.assigned_project_ids_json, []),
              permissions: safeJson<Record<string, boolean>>(r.permissions_json, {}),
              joinedAt: String(r.joined_at || ''),
              lastLoginAt: String(r.last_login_at || 'Never'),
              mustChangePassword: Boolean(r.must_change_password),
              tempPasswordExpiresAt: String(r.temp_password_expires_at || ''),
              inviteSentAt: String(r.invite_sent_at || ''),
              createdByEmail: String(r.created_by_email || ''),
            },
          },
          upsert: true,
        },
      }))
    );

    const assignmentOps: Array<{
      updateOne: {
        filter: { userId: string; clientId: string };
        update: { $set: { _id: string; userId: string; clientId: string; roleScope: string } };
        upsert: true;
      };
    }> = [];
    for (const u of userRows) {
      const uid = String(u.id);
      const clients = safeJson<string[]>(u.assigned_client_ids_json, []);
      for (const cid of clients) {
        assignmentOps.push({
          updateOne: {
            filter: { userId: uid, clientId: cid },
            update: {
              $set: { _id: `${uid}__${cid}`, userId: uid, clientId: cid, roleScope: String(u.role) },
            },
            upsert: true,
          },
        });
      }
    }
    if (assignmentOps.length > 0) {
      await ZenvioMongoModels.TeamAssignment.bulkWrite(assignmentOps);
    }
  }

  const adminRows = db.prepare(`SELECT * FROM z_platform_admins`).all() as Array<
    Record<string, unknown>
  >;
  if (adminRows.length > 0) {
    await ZenvioMongoModels.PlatformAdmin.bulkWrite(
      adminRows.map((a) => ({
        updateOne: {
          filter: { _id: String(a.id) },
          update: {
            $set: {
              fullName: String(a.full_name),
              email: String(a.email).toLowerCase(),
              passwordHash: String(a.password_hash),
              role: String(a.role),
              isPermanentPlatformOwner: Boolean(a.is_permanent_platform_owner),
              status: String(a.status || 'Active'),
              lastLoginAt: String(a.last_login_at || 'Never'),
              mustChangePassword: Boolean(a.must_change_password),
              tempPasswordExpiresAt: String(a.temp_password_expires_at || ''),
              inviteSentAt: String(a.invite_sent_at || ''),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const agencyRows = db.prepare(`SELECT * FROM z_platform_agencies`).all() as Array<
    Record<string, unknown>
  >;
  if (agencyRows.length > 0) {
    await ZenvioMongoModels.PlatformAgency.bulkWrite(
      agencyRows.map((ag) => ({
        updateOne: {
          filter: { _id: String(ag.id) },
          update: {
            $set: {
              name: String(ag.name),
              ownerName: String(ag.owner_name),
              ownerEmail: String(ag.owner_email),
              plan: String(ag.plan),
              status: String(ag.status),
              monthlyPrice: Number(ag.monthly_price || 3999),
              clientsCount: Number(ag.clients_count || 1),
              teamCount: Number(ag.team_count || 1),
              registeredAt: String(ag.registered_at),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const socialRows = db.prepare(`SELECT * FROM z_social_accounts`).all() as Array<
    Record<string, unknown>
  >;
  if (socialRows.length > 0) {
    await ZenvioMongoModels.SocialAccount.bulkWrite(
      socialRows.map((s) => ({
        updateOne: {
          filter: { _id: String(s.id) },
          update: {
            $set: {
              clientId: String(s.client_id),
              platform: String(s.platform),
              accountName: String(s.account_name),
              handle: String(s.handle),
              status: String(s.status),
              followersCount: Number(s.followers_count || 0),
              profileUrl: String(s.profile_url || ''),
              connectionMode: String(s.connection_mode || 'planning_profile'),
              oauthTokenEnc: String(s.oauth_token_enc || ''),
              refreshTokenEnc: String(s.refresh_token_enc || ''),
              tokenExpiresAt: String(s.token_expires_at || ''),
              lastError: String(s.last_error || ''),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const projectRows = db.prepare(`SELECT * FROM z_projects`).all() as Array<Record<string, unknown>>;
  if (projectRows.length > 0) {
    await ZenvioMongoModels.Project.bulkWrite(
      projectRows.map((p) => ({
        updateOne: {
          filter: { _id: String(p.id) },
          update: {
            $set: {
              clientId: String(p.client_id),
              name: String(p.name),
              description: String(p.description || ''),
              leadMemberId: String(p.lead_member_id),
              assignedMemberIds: safeJson(p.assigned_member_ids_json, []),
              status: String(p.status),
              startDate: String(p.start_date),
              dueDate: String(p.due_date),
              milestones: safeJson(p.milestones_json, []),
              createdAtDate: String(p.created_at),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const campRows = db.prepare(`SELECT * FROM z_campaigns`).all() as Array<Record<string, unknown>>;
  if (campRows.length > 0) {
    await ZenvioMongoModels.Campaign.bulkWrite(
      campRows.map((c) => ({
        updateOne: {
          filter: { _id: String(c.id) },
          update: {
            $set: {
              clientId: String(c.client_id),
              name: String(c.name),
              objective: String(c.objective),
              status: String(c.status),
              startDate: String(c.start_date),
              endDate: String(c.end_date),
              platforms: safeJson(c.platforms_json, []),
              budgetLabel: String(c.budget_label || ''),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const postRows = db.prepare(`SELECT * FROM z_posts`).all() as Array<Record<string, unknown>>;
  if (postRows.length > 0) {
    await ZenvioMongoModels.ContentPost.bulkWrite(
      postRows.map((p) => ({
        updateOne: {
          filter: { _id: String(p.id) },
          update: {
            $set: {
              clientId: String(p.client_id),
              title: String(p.title),
              caption: String(p.caption),
              hashtags: safeJson(p.hashtags_json, []),
              platform: String(p.platform),
              contentType: String(p.content_type),
              category: String(p.category || 'Educational'),
              status: String(p.status),
              scheduledDate: String(p.scheduled_date || ''),
              scheduledTime: String(p.scheduled_time || '10:00'),
              timezone: String(p.timezone || 'Asia/Kolkata'),
              assignedMemberId: String(p.assigned_member_id || ''),
              mediaUrl: String(p.media_url || ''),
              notes: String(p.notes || ''),
              campaignId: String(p.campaign_id || ''),
              comments: safeJson(p.comments_json, []),
              updatedAtLabel: String(p.updated_at || ''),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const taskRows = db.prepare(`SELECT * FROM z_tasks`).all() as Array<Record<string, unknown>>;
  if (taskRows.length > 0) {
    await ZenvioMongoModels.Task.bulkWrite(
      taskRows.map((t) => ({
        updateOne: {
          filter: { _id: String(t.id) },
          update: {
            $set: {
              title: String(t.title),
              clientId: String(t.client_id),
              projectId: String(t.project_id || ''),
              assignedMemberId: String(t.assigned_member_id),
              priority: String(t.priority),
              dueDate: String(t.due_date),
              description: String(t.description || ''),
              status: String(t.status),
              attachments: safeJson(t.attachments_json, []),
              comments: safeJson(t.comments_json, []),
              history: safeJson(t.history_json, []),
              createdAtDate: String(t.created_at),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const mediaRows = db.prepare(`SELECT * FROM z_media_assets`).all() as Array<
    Record<string, unknown>
  >;
  if (mediaRows.length > 0) {
    await ZenvioMongoModels.MediaAsset.bulkWrite(
      mediaRows.map((m) => ({
        updateOne: {
          filter: { _id: String(m.id) },
          update: {
            $set: {
              clientId: String(m.client_id),
              name: String(m.name),
              kind: String(m.kind),
              mimeType: String(m.mime_type || 'application/octet-stream'),
              sizeBytes: Number(m.size_bytes || 0),
              folder: String(m.folder || 'Campaigns'),
              url: String(m.url || ''),
              cloudinaryPublicId: String(m.cloudinary_public_id || ''),
              sizeLabel: String(m.size_label),
              uploadedBy: String(m.uploaded_by),
              createdAtDate: String(m.created_at),
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const invRows = db.prepare(`SELECT * FROM z_invoices`).all() as Array<Record<string, unknown>>;
  if (invRows.length > 0) {
    await ZenvioMongoModels.Invoice.bulkWrite(
      invRows.map((inv) => ({
        updateOne: {
          filter: { _id: String(inv.id) },
          update: {
            $set: {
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
            },
          },
          upsert: true,
        },
      }))
    );
  }

  return {
    clients: clientRows.length,
    users: userRows.length,
    platformAdmins: adminRows.length,
    platformAgencies: agencyRows.length,
    socialAccounts: socialRows.length,
    projects: projectRows.length,
    campaigns: campRows.length,
    posts: postRows.length,
    tasks: taskRows.length,
    mediaAssets: mediaRows.length,
    invoices: invRows.length,
  };
}

/**
 * Mirrors an updated SQLite collection cleanly into MongoDB when MONGODB_URI is active.
 */
export function scheduleMongoSync(): void {
  if (!isMongoConnected()) return;
  void migrateSqliteToMongo().catch((err) => {
    console.error('MongoDB background sync warning:', err);
  });
}
