import type {
  AccountAuditEntry,
  ActiveSessionState,
  AgencyActivityItem,
  AgencyCampaign,
  AgencyMediaAsset,
  AgencyNotification,
  AgencyPost,
  AgencyProject,
  AgencyRole,
  AgencyTask,
  AgencyWorkspaceSettings,
  ClientAccount,
  ConversationThread,
  FinanceExpense,
  FinanceInvoice,
  PasswordResetTokenRecord,
  PaymentRecord,
  PlatformAdminAccount,
  PlatformAgencyRecord,
  PlatformAuditLog,
  PlatformSupportTicket,
  SavedAIContent,
  TeamMemberProfile,
  WorkflowLog,
  WorkflowRule,
} from '../types/agency';
import {
  normalizeMemberPermissions,
  PERMANENT_OWNER_EMAIL,
  PERMANENT_OWNER_ID,
  PERMANENT_OWNER_NAME,
  ROLE_PERMISSION_PRESETS,
} from './rbac';
import { verifySessionIntegrity } from './authService';

export const ZENVIO_STORAGE_KEY = 'socialflow_agency_state_v1';

export interface ZenvioPersistedState {
  clients: ClientAccount[];
  team: TeamMemberProfile[];
  projects: AgencyProject[];
  posts: AgencyPost[];
  tasks: AgencyTask[];
  campaigns: AgencyCampaign[];
  media: AgencyMediaAsset[];
  savedAI: SavedAIContent[];
  activity: AgencyActivityItem[];
  threads: ConversationThread[];
  invoices: FinanceInvoice[];
  payments: PaymentRecord[];
  expenses: FinanceExpense[];
  automations: WorkflowRule[];
  automationLogs: WorkflowLog[];
  notifications: AgencyNotification[];
  platformAgencies: PlatformAgencyRecord[];
  platformTickets: PlatformSupportTicket[];
  platformAdmins: PlatformAdminAccount[];
  platformAuditLogs: PlatformAuditLog[];
  passwordResetTokens: PasswordResetTokenRecord[];
  accountAuditLogs: AccountAuditEntry[];
  workspaceSettings: AgencyWorkspaceSettings;
  activeClientId: string;
  session: ActiveSessionState;
}

export interface IZenvioStorageAdapter {
  load: (defaults: ZenvioPersistedState) => ZenvioPersistedState;
  save: (state: ZenvioPersistedState) => { ok: boolean; warning?: string };
  reset: (defaults: ZenvioPersistedState) => ZenvioPersistedState;
}

/**
 * Guarantees Anjali Khatri permanently retains Owner / Super Admin authority
 * and no other team member can hold platform ownership.
 */
export function enforcePermanentOwnerInvariant(
  team: TeamMemberProfile[],
  allClientIds: string[]
): TeamMemberProfile[] {
  const existingOwner = team.find(
    (m) => m.id === PERMANENT_OWNER_ID || m.email.toLowerCase() === PERMANENT_OWNER_EMAIL
  );
  const sanitizedOthers = team
    .filter((m) => m.id !== PERMANENT_OWNER_ID && m.email.toLowerCase() !== PERMANENT_OWNER_EMAIL)
    .map((m) => {
      const safeRole: AgencyRole =
        m.role === 'Super Admin' || m.role === 'Agency Owner' ? 'Agency Admin' : m.role;
      return {
        ...m,
        isPermanentOwner: false,
        role: safeRole,
        permissions: normalizeMemberPermissions(safeRole, m.permissions),
      };
    });

  const ownerRecord: TeamMemberProfile = {
    id: PERMANENT_OWNER_ID,
    fullName: existingOwner?.fullName || PERMANENT_OWNER_NAME,
    email: PERMANENT_OWNER_EMAIL,
    avatarUrl: existingOwner?.avatarUrl || '',
    role: 'Super Admin',
    jobTitle: existingOwner?.jobTitle || 'Agency Founder & Owner',
    isPermanentOwner: true,
    invitationStatus: 'Accepted',
    accountStatus: 'Active',
    assignedClientIds: allClientIds,
    permissions: { ...ROLE_PERMISSION_PRESETS['Super Admin'] },
    joinedAt: existingOwner?.joinedAt || '2026-01-10',
    lastLoginAt: existingOwner?.lastLoginAt || '2026-12-09 09:00',
    passwordHash: existingOwner?.passwordHash,
    mustChangePassword: existingOwner?.mustChangePassword ?? false,
  };

  return [ownerRecord, ...sanitizedOthers];
}

export function enforcePermanentPlatformOwnerInvariant(
  admins: PlatformAdminAccount[]
): PlatformAdminAccount[] {
  const existingOwner = admins.find(
    (a) => a.isPermanentPlatformOwner || a.email.toLowerCase() === PERMANENT_OWNER_EMAIL
  );
  const others = admins
    .filter((a) => !a.isPermanentPlatformOwner && a.email.toLowerCase() !== PERMANENT_OWNER_EMAIL)
    .map((a) => ({ ...a, isPermanentPlatformOwner: false }));

  const ownerAdmin: PlatformAdminAccount = {
    id: 'pa_owner_anjali',
    fullName: existingOwner?.fullName || PERMANENT_OWNER_NAME,
    email: PERMANENT_OWNER_EMAIL,
    role: 'Platform Super Admin',
    isPermanentPlatformOwner: true,
    status: 'Active',
    lastLoginAt: existingOwner?.lastLoginAt || '2026-12-08 11:30',
    passwordHash: existingOwner?.passwordHash,
    mustChangePassword: existingOwner?.mustChangePassword ?? false,
  };
  return [ownerAdmin, ...others];
}

export class LocalStorageZenvioAdapter implements IZenvioStorageAdapter {
  load(defaults: ZenvioPersistedState): ZenvioPersistedState {
    try {
      const raw = localStorage.getItem(ZENVIO_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<ZenvioPersistedState>;

      const clients =
        Array.isArray(parsed.clients) && parsed.clients.length ? parsed.clients : defaults.clients;
      const hydratedClients = clients.map((c) => {
        const seedMatch = defaults.clients.find((sc) => sc.id === c.id);
        return {
          ...c,
          crmStage: c.crmStage || seedMatch?.crmStage || (c.status === 'Archived' ? 'Archived' : 'Active Retainer'),
          monthlyRetainer: c.monthlyRetainer ?? seedMatch?.monthlyRetainer ?? 35000,
          socialAccounts: c.socialAccounts || seedMatch?.socialAccounts || [],
        };
      });

      const team = enforcePermanentOwnerInvariant(
        Array.isArray(parsed.team) && parsed.team.length ? parsed.team : defaults.team,
        hydratedClients.map((c) => c.id)
      );

      const platformAdmins = enforcePermanentPlatformOwnerInvariant(
        Array.isArray(parsed.platformAdmins) && parsed.platformAdmins.length
          ? parsed.platformAdmins
          : defaults.platformAdmins
      );

      const verified = verifySessionIntegrity(parsed.session, team, platformAdmins);
      const safeSession: ActiveSessionState = verified.valid
        ? (parsed.session as ActiveSessionState)
        : parsed.session && parsed.session.isAuthenticated === false
          ? parsed.session
          : defaults.session;

      const wsSettings =
        parsed.workspaceSettings &&
        !parsed.workspaceSettings.agencyName.toLowerCase().includes('socialflow')
          ? parsed.workspaceSettings
          : defaults.workspaceSettings;

      return {
        clients: hydratedClients,
        team,
        projects:
          Array.isArray(parsed.projects) && parsed.projects.length
            ? parsed.projects
            : defaults.projects,
        posts: Array.isArray(parsed.posts) ? parsed.posts : defaults.posts,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
        campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : defaults.campaigns,
        media: Array.isArray(parsed.media) ? parsed.media : defaults.media,
        savedAI: Array.isArray(parsed.savedAI) ? parsed.savedAI : defaults.savedAI,
        activity: Array.isArray(parsed.activity) ? parsed.activity : defaults.activity,
        threads:
          Array.isArray(parsed.threads) && parsed.threads.length
            ? parsed.threads
            : defaults.threads,
        invoices:
          Array.isArray(parsed.invoices) && parsed.invoices.length
            ? parsed.invoices
            : defaults.invoices,
        payments:
          Array.isArray(parsed.payments) && parsed.payments.length
            ? parsed.payments
            : defaults.payments,
        expenses:
          Array.isArray(parsed.expenses) && parsed.expenses.length
            ? parsed.expenses
            : defaults.expenses,
        automations:
          Array.isArray(parsed.automations) && parsed.automations.length
            ? parsed.automations
            : defaults.automations,
        automationLogs: Array.isArray(parsed.automationLogs)
          ? parsed.automationLogs
          : defaults.automationLogs,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : defaults.notifications,
        platformAgencies:
          Array.isArray(parsed.platformAgencies) && parsed.platformAgencies.length
            ? parsed.platformAgencies
            : defaults.platformAgencies,
        platformTickets:
          Array.isArray(parsed.platformTickets) && parsed.platformTickets.length
            ? parsed.platformTickets
            : defaults.platformTickets,
        platformAdmins,
        platformAuditLogs: Array.isArray(parsed.platformAuditLogs)
          ? parsed.platformAuditLogs
          : defaults.platformAuditLogs,
        passwordResetTokens: Array.isArray(parsed.passwordResetTokens)
          ? parsed.passwordResetTokens
          : defaults.passwordResetTokens,
        accountAuditLogs: Array.isArray(parsed.accountAuditLogs)
          ? parsed.accountAuditLogs
          : defaults.accountAuditLogs,
        workspaceSettings: wsSettings,
        activeClientId:
          parsed.activeClientId && hydratedClients.some((c) => c.id === parsed.activeClientId)
            ? parsed.activeClientId
            : hydratedClients[0].id,
        session: safeSession,
      };
    } catch {
      return defaults;
    }
  }

  save(state: ZenvioPersistedState): { ok: boolean; warning?: string } {
    try {
      localStorage.setItem(ZENVIO_STORAGE_KEY, JSON.stringify(state));
      return { ok: true };
    } catch {
      return {
        ok: false,
        warning: 'Browser localStorage quota reached; large media previews may not persist.',
      };
    }
  }

  reset(defaults: ZenvioPersistedState): ZenvioPersistedState {
    this.save(defaults);
    return defaults;
  }
}

export const zenvioDataService: IZenvioStorageAdapter = new LocalStorageZenvioAdapter();
