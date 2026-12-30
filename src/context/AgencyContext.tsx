import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_WORKSPACE_SETTINGS,
  PERMANENT_OWNER_EMAIL,
  PERMANENT_OWNER_ID,
  ROLE_PERMISSION_PRESETS,
  SAMPLE_CLIENT_ANALYTICS,
} from '../data/agencySeed';
import {
  getUserExperience,
  isClientRole,
  isPermanentSuperAdminOwner,
} from '../services/rbac';
import { zenvioApi, ZenvioApiError } from '../lib/zenvioApi';
import type { ZenvioPersistedState } from '../services/zenvioDataService';
import type {
  AgencyCampaign,
  AgencyMediaAsset,
  AgencyNotification,
  AgencyPermissions,
  AgencyPost,
  AgencyProject,
  AgencyRole,
  AgencyTask,
  AgencyWorkspaceSettings,
  ClientAccount,
  ClientAnalyticsSample,
  FinanceExpense,
  FinanceInvoice,
  InvitationStatus,
  PaymentRecord,
  PlatformAdminAccount,
  PlatformAgencyRecord,
  PlatformSupportTicket,
  PortalLoginKind,
  SavedAIContent,
  TeamMemberProfile,
  UserAccountStatus,
  UserExperienceMode,
  WorkflowRule,
} from '../types/agency';

export interface OAuthReadinessItem {
  platform: string;
  configured: boolean;
  requiredEnvVars: string[];
  scopes: string[];
  publishingCapabilities?: string[];
  note: string;
}

const FALLBACK_USER: TeamMemberProfile = {
  id: 'anon',
  fullName: 'Guest User',
  email: '',
  avatarUrl: '',
  role: 'Viewer' as AgencyRole,
  jobTitle: '',
  isPermanentOwner: false,
  invitationStatus: 'Pending',
  accountStatus: 'Pending Activation',
  assignedClientIds: [],
  assignedProjectIds: [],
  permissions: { ...ROLE_PERMISSION_PRESETS['Client Viewer'] },
  joinedAt: '',
};

const FALLBACK_CLIENT: ClientAccount = {
  id: 'cli_loading',
  status: 'Active',
  crmStage: 'Onboarding',
  monthlyRetainer: 0,
  monthlyPostGoal: 20,
  socialAccounts: [],
  businessName: 'ZENVIO Workspace',
  businessLogo: '',
  industry: 'Agency Operations',
  businessWebsite: '',
  contactPerson: '',
  email: '',
  phoneNumber: '',
  businessAddress: '',
  targetAudience: '',
  targetLocation: '',
  businessDescription: '',
  brandVoice: '',
  primaryMarketingGoal: '',
  competitors: '',
  mainServices: '',
  products: '',
  primaryKeywords: '',
  socialPlatforms: ['Instagram'],
  brandColours: ['#A98558', '#252525'],
  preferredFonts: 'Inter, Manrope',
  contentTone: 'Professional',
  wordsToAvoid: '',
  brandInstructions: '',
  assignedMemberIds: [],
  subscriptionPlan: 'Starter',
  createdAt: '',
};

function buildEmptyState(): ZenvioPersistedState {
  return {
    clients: [],
    team: [],
    projects: [],
    posts: [],
    tasks: [],
    campaigns: [],
    media: [],
    savedAI: [],
    activity: [],
    threads: [],
    invoices: [],
    payments: [],
    expenses: [],
    automations: [],
    automationLogs: [],
    notifications: [],
    platformAgencies: [],
    platformTickets: [],
    platformAdmins: [],
    platformAuditLogs: [],
    passwordResetTokens: [],
    accountAuditLogs: [],
    workspaceSettings: INITIAL_WORKSPACE_SETTINGS,
    activeClientId: '',
    session: {
      isAuthenticated: false,
      portalType: 'agency',
      memberId: '',
      viewMode: 'agency',
      portalClientId: '',
      rememberMe: true,
      mustChangePassword: false,
    },
  };
}

interface AgencyContextValue {
  state: ZenvioPersistedState;
  authBootstrapping: boolean;
  oauthReadiness: OAuthReadinessItem[];
  aiConfigured: boolean;
  currentUser: TeamMemberProfile;
  currentPlatformAdmin: PlatformAdminAccount | null;
  userExperience: UserExperienceMode;
  isSuperAdminOwner: boolean;
  accessibleClients: ClientAccount[];
  activeClient: ClientAccount;
  activeClientProjects: AgencyProject[];
  activeClientPosts: AgencyPost[];
  activeClientTasks: AgencyTask[];
  activeClientCampaigns: AgencyCampaign[];
  activeClientMedia: AgencyMediaAsset[];
  activeClientSavedAI: SavedAIContent[];
  activeClientActivity: ZenvioPersistedState['activity'];
  activeClientThreads: ZenvioPersistedState['threads'];
  activeClientInvoices: FinanceInvoice[];
  unreadNotificationsCount: number;
  getAnalyticsForClient: (clientId: string) => ClientAnalyticsSample;
  refreshWorkspace: () => Promise<void>;
  setActiveClientId: (clientId: string) => void;
  switchMemberSession: (memberId: string) => void;
  enterClientPortal: (clientId: string) => void;
  exitClientPortal: () => void;
  signInDemo: (email: string) => { ok: boolean; error?: string };
  signInToPortal: (
    portalType: PortalLoginKind,
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; error?: string; experience?: UserExperienceMode }>;
  signOut: () => Promise<PortalLoginKind>;
  updateOwnerOrMemberProfile: (patch: { fullName?: string; jobTitle?: string; avatarUrl?: string }) => Promise<void>;
  updateWorkspaceSettings: (patch: Partial<AgencyWorkspaceSettings>) => Promise<void>;
  saveClient: (client: Omit<ClientAccount, 'id' | 'createdAt'> & { id?: string }) => Promise<ClientAccount>;
  toggleArchiveClient: (clientId: string) => Promise<void>;
  assignMembersToClient: (clientId: string, memberIds: string[]) => void;
  addSocialAccountToClient: (
    clientId: string,
    acc: { platform: string; accountName: string; handle: string; followersCount: number }
  ) => Promise<{ ok: boolean; error?: string }>;
  removeSocialAccountFromClient: (clientId: string, accountId: string) => Promise<void>;
  refreshSocialAccount: (
    clientId: string,
    accountId: string
  ) => Promise<{ ok: boolean; status: string; message: string }>;
  initiateSocialOAuth: (
    platform: string,
    clientId?: string
  ) => Promise<{ ok: boolean; configured: boolean; message: string; authorizationUrl?: string }>;
  inviteTeamMember: (input: {
    fullName: string;
    email: string;
    avatarUrl: string;
    role: AgencyRole;
    jobTitle: string;
    assignedClientIds: string[];
    assignedProjectIds?: string[];
    permissions: AgencyPermissions;
  }) => { ok: boolean; error?: string };
  updateTeamMember: (
    memberId: string,
    patch: {
      role?: AgencyRole;
      permissions?: AgencyPermissions;
      assignedClientIds?: string[];
      assignedProjectIds?: string[];
      invitationStatus?: InvitationStatus;
      jobTitle?: string;
    }
  ) => Promise<void>;
  upsertPost: (post: Omit<AgencyPost, 'id' | 'updatedAt' | 'comments'> & { id?: string }) => Promise<AgencyPost>;
  duplicatePost: (postId: string) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  reschedulePost: (postId: string, scheduledDate: string, scheduledTime?: string) => Promise<void>;
  reviewPost: (
    postId: string,
    decision: AgencyPost['status'],
    comment: string
  ) => Promise<void>;
  addPostComment: (postId: string, comment: string) => Promise<void>;
  createTask: (task: Omit<AgencyTask, 'id' | 'createdAt'>) => Promise<void>;
  updateTaskStatus: (taskId: string, status: AgencyTask['status']) => Promise<void>;
  createCampaign: (camp: Omit<AgencyCampaign, 'id'>) => Promise<void>;
  addMediaAsset: (asset: Omit<AgencyMediaAsset, 'id' | 'createdAt'>) => void;
  uploadMediaFile: (clientId: string, file: File, folder: string) => Promise<{ ok: boolean; error?: string }>;
  renameMediaAsset: (id: string, name: string) => Promise<void>;
  deleteMediaAsset: (id: string) => Promise<void>;
  saveAIOutput: (item: Omit<SavedAIContent, 'id' | 'createdAt'>) => Promise<void>;
  deleteAIOutput: (id: string) => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  addNotification: (item: Omit<AgencyNotification, 'id' | 'read' | 'createdAt'>) => void;
  createProject: (project: Omit<AgencyProject, 'id' | 'createdAt'>) => Promise<void>;
  toggleMilestone: (projectId: string, milestoneId: string) => Promise<void>;
  addTaskComment: (taskId: string, body: string) => Promise<void>;
  sendThreadMessage: (
    threadId: string,
    body: string,
    visibility: 'Client Visible' | 'Internal Only'
  ) => Promise<void>;
  createThread: (input: {
    clientId: string;
    title: string;
    channelType: 'Client Thread' | 'Internal Team';
    initialMessage: string;
  }) => Promise<void>;
  createInvoice: (invoice: Omit<FinanceInvoice, 'id'>) => Promise<void>;
  markInvoicePaid: (invoiceId: string, method: PaymentRecord['method']) => Promise<void>;
  addExpense: (expense: Omit<FinanceExpense, 'id'>) => Promise<void>;
  createAutomationRule: (rule: Omit<WorkflowRule, 'id' | 'runCount'>) => void;
  toggleAutomationRule: (ruleId: string) => void;
  simulateAutomationRule: (ruleId: string) => void;
  updatePlatformAgencyStatus: (agencyId: string, status: PlatformAgencyRecord['status']) => Promise<void>;
  updatePlatformAgencyPlan: (agencyId: string, plan: PlatformAgencyRecord['plan'], monthlyPrice: number) => Promise<void>;
  createPlatformAgency: (input: { name: string; ownerName: string; ownerEmail: string; plan: PlatformAgencyRecord['plan'] }) => Promise<void>;
  replyPlatformTicket: (ticketId: string, reply: string, status: PlatformSupportTicket['status']) => Promise<void>;
  submitClientSupportTicket: (subject: string) => Promise<void>;
  invitePlatformAdmin: (input: { fullName: string; email: string; role: 'Platform Support Admin' }) => { ok: boolean; error?: string };
  togglePlatformAdminStatus: (adminId: string) => void;
  createManagedUser: (input: {
    fullName: string;
    email: string;
    avatarUrl?: string;
    role: AgencyRole;
    jobTitle?: string;
    assignedClientIds: string[];
    assignedProjectIds?: string[];
    permissions: AgencyPermissions;
    temporaryPassword: string;
    tempExpiryHours?: number;
    accountStatus: UserAccountStatus;
  }) => Promise<{ ok: boolean; error?: string }>;
  createPlatformManagedUser: (input: {
    fullName: string;
    email: string;
    role: 'Platform Support Admin' | 'Agency Owner' | 'Agency Admin';
    agencyName?: string;
    assignedClientIds?: string[];
    temporaryPassword: string;
    tempExpiryHours?: number;
    accountStatus: UserAccountStatus;
  }) => Promise<{ ok: boolean; error?: string }>;
  changeAccountStatus: (
    scope: 'agency' | 'platform',
    targetId: string,
    status: UserAccountStatus
  ) => Promise<{ ok: boolean; error?: string }>;
  resendAccountSetup: (scope: 'agency' | 'platform', targetId: string) => Promise<{ ok: boolean; error?: string }>;
  issueTemporaryPassword: (
    scope: 'agency' | 'platform',
    targetId: string,
    temporaryPassword: string,
    expiryHours?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (
    portalScope: PortalLoginKind,
    email: string
  ) => Promise<{ ok: boolean; error?: string; previewToken?: string; expiresAt?: string }>;
  completePasswordReset: (
    email: string,
    rawToken: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  completeFirstLoginPasswordChange: (
    currentTempPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  authConfig: {
    adminOnlyMode: boolean;
    passwordRecoveryConfigured: boolean;
  };
  resetDemoWorkspace: () => void;
}

const AgencyContext = createContext<AgencyContextValue | null>(null);

export function AgencyProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ZenvioPersistedState>(buildEmptyState);
  const [authBootstrapping, setAuthBootstrapping] = useState(true);
  const [authedUser, setAuthedUser] = useState<TeamMemberProfile | null>(null);
  const [authedAdmin, setAuthedAdmin] = useState<PlatformAdminAccount | null>(null);
  const [oauthReadiness, setOAuthReadiness] = useState<OAuthReadinessItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [authConfig, setAuthConfig] = useState<{
    adminOnlyMode: boolean;
    passwordRecoveryConfigured: boolean;
  }>({
    adminOnlyMode: true,
    passwordRecoveryConfigured: false,
  });

  const refreshWorkspace = useCallback(async () => {
    try {
      const data = await zenvioApi<Partial<ZenvioPersistedState> & {
        oauthReadiness?: OAuthReadinessItem[];
        aiConfigured?: boolean;
      }>('/workspace/bootstrap');

      setOAuthReadiness(data.oauthReadiness || []);
      setAiConfigured(Boolean(data.aiConfigured));
      setState((prev) => ({
        ...prev,
        clients: data.clients || [],
        team: data.team || [],
        projects: data.projects || [],
        campaigns: data.campaigns || [],
        posts: data.posts || [],
        tasks: data.tasks || [],
        media: data.media || [],
        savedAI: data.savedAI || [],
        threads: data.threads || [],
        invoices: data.invoices || [],
        payments: data.payments || [],
        expenses: data.expenses || [],
        notifications: data.notifications || [],
        activity: data.activity || [],
        accountAuditLogs: data.accountAuditLogs || [],
        platformAgencies: data.platformAgencies || [],
        platformAdmins: data.platformAdmins || [],
        platformTickets: data.platformTickets || [],
        platformAuditLogs: data.platformAuditLogs || [],
        automations: data.automations || [],
        workspaceSettings: data.workspaceSettings || prev.workspaceSettings,
        activeClientId:
          prev.activeClientId && (data.clients || []).some((c) => c.id === prev.activeClientId)
            ? prev.activeClientId
            : (data.clients || [])[0]?.id || '',
      }));
    } catch {
      // If mustChangePassword or 401, skip bootstrap silently
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await zenvioApi<{
          authenticated: boolean;
          adminOnlyMode?: boolean;
          passwordRecoveryConfigured?: boolean;
          portalType?: PortalLoginKind;
          user?: TeamMemberProfile;
          platformAdmin?: PlatformAdminAccount | null;
        }>('/auth/me');
        if (!active) return;
        setAuthConfig({
          adminOnlyMode: me.adminOnlyMode ?? true,
          passwordRecoveryConfigured: Boolean(me.passwordRecoveryConfigured),
        });
        if (!me.authenticated || !me.user) {
          setAuthedUser(null);
          setAuthedAdmin(null);
          setState(buildEmptyState());
          return;
        }
        setAuthedUser(me.user);
        setAuthedAdmin(me.platformAdmin || null);
        const mustChange = Boolean(
          me.platformAdmin ? me.platformAdmin.mustChangePassword : me.user.mustChangePassword
        );
        setState((prev) => ({
          ...prev,
          session: {
            isAuthenticated: true,
            portalType: me.portalType || 'agency',
            memberId: me.platformAdmin?.id || me.user!.id,
            viewMode: isClientRole(me.user!.role) ? 'client-portal' : 'agency',
            portalClientId: me.user!.assignedClientIds[0] || '',
            rememberMe: true,
            mustChangePassword: mustChange,
          },
        }));
        if (!mustChange) {
          await refreshWorkspace();
        }
      } catch {
        if (!active) return;
        setState(buildEmptyState());
      } finally {
        if (active) setAuthBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshWorkspace]);

  const currentPlatformAdmin = useMemo(() => {
    if (state.session.portalType !== 'super-admin') return null;
    return authedAdmin || state.platformAdmins.find((a) => a.id === state.session.memberId) || null;
  }, [authedAdmin, state.platformAdmins, state.session.portalType, state.session.memberId]);

  const currentUser = useMemo(() => {
    const matched = state.team.find((m) => m.id === (authedUser?.id || state.session.memberId));
    return matched || authedUser || FALLBACK_USER;
  }, [authedUser, state.team, state.session.memberId]);

  const isSuperAdminOwner = useMemo(
    () =>
      isPermanentSuperAdminOwner(currentUser) ||
      Boolean(currentPlatformAdmin?.isPermanentPlatformOwner),
    [currentUser, currentPlatformAdmin]
  );

  const userExperience = useMemo(
    () =>
      currentPlatformAdmin
        ? ('super-admin' as UserExperienceMode)
        : getUserExperience(currentUser, state.session.portalType),
    [currentUser, currentPlatformAdmin, state.session.portalType]
  );

  const accessibleClients = useMemo(() => {
    if (state.session.viewMode === 'client-portal' && state.session.portalClientId) {
      return state.clients.filter((c) => c.id === state.session.portalClientId);
    }
    return state.clients;
  }, [state.clients, state.session.viewMode, state.session.portalClientId]);

  const activeClient = useMemo(
    () =>
      accessibleClients.find((c) => c.id === state.activeClientId) ||
      accessibleClients[0] ||
      state.clients[0] ||
      FALLBACK_CLIENT,
    [accessibleClients, state.activeClientId, state.clients]
  );

  const activeClientProjects = useMemo(
    () => state.projects.filter((p) => p.clientId === activeClient.id),
    [state.projects, activeClient.id]
  );
  const activeClientPosts = useMemo(
    () => state.posts.filter((p) => p.clientId === activeClient.id),
    [state.posts, activeClient.id]
  );
  const activeClientTasks = useMemo(
    () => state.tasks.filter((t) => t.clientId === activeClient.id),
    [state.tasks, activeClient.id]
  );
  const activeClientCampaigns = useMemo(
    () => state.campaigns.filter((c) => c.clientId === activeClient.id),
    [state.campaigns, activeClient.id]
  );
  const activeClientMedia = useMemo(
    () => state.media.filter((m) => m.clientId === activeClient.id),
    [state.media, activeClient.id]
  );
  const activeClientSavedAI = useMemo(
    () => state.savedAI.filter((s) => s.clientId === activeClient.id),
    [state.savedAI, activeClient.id]
  );
  const activeClientActivity = useMemo(
    () => state.activity.filter((a) => !a.clientId || a.clientId === activeClient.id),
    [state.activity, activeClient.id]
  );
  const activeClientThreads = useMemo(
    () => state.threads.filter((t) => t.clientId === activeClient.id),
    [state.threads, activeClient.id]
  );
  const activeClientInvoices = useMemo(
    () => state.invoices.filter((i) => i.clientId === activeClient.id),
    [state.invoices, activeClient.id]
  );
  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const getAnalyticsForClient = useCallback(
    (clientId: string): ClientAnalyticsSample => {
      const preset = SAMPLE_CLIENT_ANALYTICS[clientId];
      if (preset) return preset;
      const clientPosts = state.posts.filter((p) => p.clientId === clientId);
      const published = clientPosts.filter((p) => p.status === 'Published').length;
      const client = state.clients.find((c) => c.id === clientId);
      return {
        clientId,
        isSampleData: true,
        postsPublished: published,
        totalReach: 0,
        engagement: 0,
        followerGrowth: 0,
        monthlyCompletionPct: Math.min(
          100,
          Math.round(((clientPosts.length || 0) / (client?.monthlyPostGoal || 20)) * 100)
        ),
        platformBreakdown: [],
        weeklySeries: [],
        bestPosts: [],
      };
    },
    [state.posts, state.clients]
  );

  const value: AgencyContextValue = {
    state,
    authBootstrapping,
    oauthReadiness,
    aiConfigured,
    currentUser,
    currentPlatformAdmin,
    userExperience,
    isSuperAdminOwner,
    accessibleClients,
    activeClient,
    activeClientProjects,
    activeClientPosts,
    activeClientTasks,
    activeClientCampaigns,
    activeClientMedia,
    activeClientSavedAI,
    activeClientActivity,
    activeClientThreads,
    activeClientInvoices,
    unreadNotificationsCount,
    getAnalyticsForClient,
    refreshWorkspace,

    setActiveClientId: (clientId) =>
      setState((prev) => ({ ...prev, activeClientId: clientId })),

    switchMemberSession: (memberId) => {
      // Role switching is strictly preview-only inside owner view when inspecting permissions
      const target = state.team.find((m) => m.id === memberId);
      if (!target) return;
      setAuthedUser(target);
      setState((prev) => ({
        ...prev,
        activeClientId: target.assignedClientIds[0] || prev.clients[0]?.id || '',
        session: {
          ...prev.session,
          memberId: target.id,
          viewMode: isClientRole(target.role) ? 'client-portal' : 'agency',
          portalClientId: target.assignedClientIds[0] || '',
        },
      }));
    },

    enterClientPortal: (clientId) =>
      setState((prev) => ({
        ...prev,
        activeClientId: clientId,
        session: { ...prev.session, viewMode: 'client-portal', portalClientId: clientId },
      })),

    exitClientPortal: () =>
      setState((prev) => ({
        ...prev,
        session: { ...prev.session, viewMode: 'agency' },
      })),

    signInDemo: () => ({ ok: false, error: 'Use signInToPortal for server-verified login.' }),

    signInToPortal: async (portalType, email, password, rememberMe = true) => {
      try {
        const res = await zenvioApi<{
          authenticated: boolean;
          portalType: PortalLoginKind;
          user: TeamMemberProfile;
          platformAdmin?: PlatformAdminAccount | null;
        }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ portalType, email, password, rememberMe }),
        });

        setAuthedUser(res.user);
        setAuthedAdmin(res.platformAdmin || null);
        const mustChange = Boolean(
          res.platformAdmin ? res.platformAdmin.mustChangePassword : res.user.mustChangePassword
        );
        const exp = res.platformAdmin
          ? ('super-admin' as UserExperienceMode)
          : getUserExperience(res.user, portalType);

        setState((prev) => ({
          ...prev,
          activeClientId: res.user.assignedClientIds[0] || '',
          session: {
            isAuthenticated: true,
            portalType,
            memberId: res.platformAdmin?.id || res.user.id,
            viewMode: exp === 'client' ? 'client-portal' : 'agency',
            portalClientId: res.user.assignedClientIds[0] || '',
            rememberMe,
            mustChangePassword: mustChange,
          },
        }));

        if (!mustChange) {
          await refreshWorkspace();
        }
        return { ok: true, experience: exp };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof ZenvioApiError ? err.message : 'Sign-in failed.',
        };
      }
    },

    signOut: async () => {
      const currentPortal = state.session.portalType || 'agency';
      try {
        await zenvioApi('/auth/logout', { method: 'POST' });
      } catch {
        // ignore network errors during sign out
      }
      setAuthedUser(null);
      setAuthedAdmin(null);
      setState(buildEmptyState());
      return currentPortal;
    },

    updateOwnerOrMemberProfile: async (patch) => {
      await zenvioApi('/profile', { method: 'PATCH', body: JSON.stringify(patch) });
      setAuthedUser((u) => (u ? { ...u, ...patch } : u));
      await refreshWorkspace();
    },

    updateWorkspaceSettings: async (patch) => {
      await zenvioApi('/workspace-settings', { method: 'PATCH', body: JSON.stringify(patch) });
      await refreshWorkspace();
    },

    saveClient: async (input) => {
      const res = await zenvioApi<{ client: ClientAccount }>('/clients', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await refreshWorkspace();
      return res.client;
    },

    toggleArchiveClient: async (clientId) => {
      await zenvioApi(`/clients/${clientId}/archive`, { method: 'PATCH' });
      await refreshWorkspace();
    },

    assignMembersToClient: () => {
      // Handled through member assignment API updates
      void refreshWorkspace();
    },

    addSocialAccountToClient: async (clientId, acc) => {
      try {
        await zenvioApi(`/clients/${clientId}/social-accounts`, {
          method: 'POST',
          body: JSON.stringify(acc),
        });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to add profile.' };
      }
    },

    removeSocialAccountFromClient: async (clientId, accountId) => {
      await zenvioApi(`/clients/${clientId}/social-accounts/${accountId}`, { method: 'DELETE' });
      await refreshWorkspace();
    },

    refreshSocialAccount: async (clientId, accountId) => {
      try {
        const res = await zenvioApi<{ ok: boolean; status: string; message: string }>(
          `/clients/${clientId}/social-accounts/${accountId}/refresh`,
          { method: 'POST' }
        );
        await refreshWorkspace();
        return res;
      } catch (err) {
        return {
          ok: false,
          status: 'Token Expired (Reconnect)',
          message: err instanceof Error ? err.message : 'Refresh check failed.',
        };
      }
    },

    initiateSocialOAuth: async (platform, clientId) => {
      try {
        const res = await zenvioApi<{ configured: boolean; authorizationUrl?: string }>(
          `/oauth/${encodeURIComponent(platform)}/connect`,
          { method: 'POST', body: JSON.stringify({ clientId }) }
        );
        return {
          ok: true,
          configured: res.configured,
          message: 'OAuth URL ready.',
          authorizationUrl: res.authorizationUrl,
        };
      } catch (err) {
        return {
          ok: false,
          configured: false,
          message: err instanceof Error ? err.message : 'OAuth is pending configuration.',
        };
      }
    },

    inviteTeamMember: () => ({ ok: false, error: 'Use Create User modal.' }),

    updateTeamMember: async (memberId, patch) => {
      await zenvioApi(`/users/${memberId}`, { method: 'PATCH', body: JSON.stringify(patch) });
      await refreshWorkspace();
    },

    upsertPost: async (post) => {
      const res = await zenvioApi<{ id: string; status: AgencyPost['status'] }>('/posts', {
        method: 'POST',
        body: JSON.stringify(post),
      });
      await refreshWorkspace();
      return {
        ...post,
        id: res.id,
        status: res.status,
        comments: [],
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
    },

    duplicatePost: async (postId) => {
      await zenvioApi(`/posts/${postId}/duplicate`, { method: 'POST' });
      await refreshWorkspace();
    },

    deletePost: async (postId) => {
      await zenvioApi(`/posts/${postId}`, { method: 'DELETE' });
      await refreshWorkspace();
    },

    reschedulePost: async (postId, scheduledDate, scheduledTime) => {
      await zenvioApi(`/posts/${postId}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledDate, scheduledTime }),
      });
      await refreshWorkspace();
    },

    reviewPost: async (postId, decision, comment) => {
      await zenvioApi(`/posts/${postId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment }),
      });
      await refreshWorkspace();
    },

    addPostComment: async (postId, comment) => {
      const existing = state.posts.find((p) => p.id === postId);
      await zenvioApi(`/posts/${postId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: existing?.status || 'Pending Approval',
          comment,
        }),
      });
      await refreshWorkspace();
    },

    createTask: async (task) => {
      await zenvioApi('/tasks', { method: 'POST', body: JSON.stringify(task) });
      await refreshWorkspace();
    },

    updateTaskStatus: async (taskId, status) => {
      await zenvioApi(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshWorkspace();
    },

    createCampaign: async (camp) => {
      await zenvioApi('/campaigns', { method: 'POST', body: JSON.stringify(camp) });
      await refreshWorkspace();
    },

    addMediaAsset: () => {
      void refreshWorkspace();
    },

    uploadMediaFile: async (clientId, file, folder) => {
      try {
        const fd = new FormData();
        fd.append('clientId', clientId);
        fd.append('folder', folder);
        fd.append('file', file);
        await zenvioApi('/media/upload', { method: 'POST', body: fd });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Upload failed.',
        };
      }
    },

    renameMediaAsset: async (id, name) => {
      await zenvioApi(`/media/${id}/rename`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      await refreshWorkspace();
    },

    deleteMediaAsset: async (id) => {
      await zenvioApi(`/media/${id}`, { method: 'DELETE' });
      await refreshWorkspace();
    },

    saveAIOutput: async (item) => {
      await zenvioApi('/ai/saved', { method: 'POST', body: JSON.stringify(item) });
      await refreshWorkspace();
    },

    deleteAIOutput: (id) =>
      setState((prev) => ({ ...prev, savedAI: prev.savedAI.filter((s) => s.id !== id) })),

    markNotificationRead: async (id) => {
      await zenvioApi(`/notifications/${id}/read`, { method: 'PATCH' });
      await refreshWorkspace();
    },

    markAllNotificationsRead: async () => {
      await zenvioApi('/notifications/read-all', { method: 'PATCH' });
      await refreshWorkspace();
    },

    addNotification: () => {},

    createProject: async (project) => {
      await zenvioApi('/projects', { method: 'POST', body: JSON.stringify(project) });
      await refreshWorkspace();
    },

    toggleMilestone: async (projectId, milestoneId) => {
      await zenvioApi(`/projects/${projectId}/milestones/${milestoneId}/toggle`, {
        method: 'PATCH',
      });
      await refreshWorkspace();
    },

    addTaskComment: async (taskId, body) => {
      await zenvioApi(`/tasks/${taskId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      await refreshWorkspace();
    },

    sendThreadMessage: async (threadId, body, visibility) => {
      await zenvioApi(`/threads/${threadId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body, visibility }),
      });
      await refreshWorkspace();
    },

    createThread: async (input) => {
      await zenvioApi('/threads', { method: 'POST', body: JSON.stringify(input) });
      await refreshWorkspace();
    },

    createInvoice: async (invoice) => {
      await zenvioApi('/invoices', { method: 'POST', body: JSON.stringify(invoice) });
      await refreshWorkspace();
    },

    markInvoicePaid: async (invoiceId, method) => {
      await zenvioApi(`/invoices/${invoiceId}/mark-paid`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      });
      await refreshWorkspace();
    },

    addExpense: async (expense) => {
      await zenvioApi('/expenses', { method: 'POST', body: JSON.stringify(expense) });
      await refreshWorkspace();
    },

    createAutomationRule: (rule) =>
      setState((prev) => ({
        ...prev,
        automations: [{ ...rule, id: `auto_${Date.now()}`, runCount: 0 }, ...prev.automations],
      })),

    toggleAutomationRule: (ruleId) =>
      setState((prev) => ({
        ...prev,
        automations: prev.automations.map((r) =>
          r.id === ruleId ? { ...r, isEnabled: !r.isEnabled } : r
        ),
      })),

    simulateAutomationRule: async (ruleId) => {
      await zenvioApi('/scheduler/tick', { method: 'POST' });
      setState((prev) => ({
        ...prev,
        automations: prev.automations.map((r) =>
          r.id === ruleId
            ? { ...r, runCount: r.runCount + 1, lastRunAt: new Date().toISOString().slice(0, 16) }
            : r
        ),
      }));
    },

    updatePlatformAgencyStatus: async (agencyId, status) => {
      await zenvioApi(`/platform/agencies/${agencyId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshWorkspace();
    },

    updatePlatformAgencyPlan: async (agencyId, plan, monthlyPrice) => {
      await zenvioApi(`/platform/agencies/${agencyId}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ plan, monthlyPrice }),
      });
      await refreshWorkspace();
    },

    createPlatformAgency: async (input) => {
      await zenvioApi('/platform/agencies', { method: 'POST', body: JSON.stringify(input) });
      await refreshWorkspace();
    },

    replyPlatformTicket: async (ticketId, reply, status) => {
      await zenvioApi(`/platform/tickets/${ticketId}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ reply, status }),
      });
      await refreshWorkspace();
    },

    submitClientSupportTicket: async (subject) => {
      await zenvioApi('/support/tickets', { method: 'POST', body: JSON.stringify({ subject }) });
      await refreshWorkspace();
    },

    invitePlatformAdmin: () => ({ ok: false, error: 'Use Create User.' }),

    togglePlatformAdminStatus: () => {},

    createManagedUser: async (input) => {
      try {
        await zenvioApi('/users', { method: 'POST', body: JSON.stringify(input) });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to create user.' };
      }
    },

    createPlatformManagedUser: async (input) => {
      try {
        await zenvioApi('/users', { method: 'POST', body: JSON.stringify(input) });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to create user.' };
      }
    },

    changeAccountStatus: async (scope, targetId, status) => {
      try {
        await zenvioApi(`/accounts/${scope}/${targetId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Status update failed.' };
      }
    },

    resendAccountSetup: async (scope, targetId) => {
      try {
        await zenvioApi(`/accounts/${scope}/${targetId}/resend-setup`, { method: 'POST' });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Resend failed.' };
      }
    },

    issueTemporaryPassword: async (scope, targetId, temporaryPassword, expiryHours = 48) => {
      try {
        await zenvioApi(`/accounts/${scope}/${targetId}/temp-password`, {
          method: 'POST',
          body: JSON.stringify({ temporaryPassword, expiryHours }),
        });
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Reset failed.' };
      }
    },

    requestPasswordReset: async (portalScope, email) => {
      try {
        const res = await zenvioApi<{ ok: boolean; previewToken?: string; expiresAt?: string }>(
          '/auth/reset-request',
          { method: 'POST', body: JSON.stringify({ portalScope, email }) }
        );
        return { ok: true, previewToken: res.previewToken, expiresAt: res.expiresAt };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Reset request failed.' };
      }
    },

    completePasswordReset: async (email, rawToken, newPassword) => {
      try {
        await zenvioApi('/auth/reset-complete', {
          method: 'POST',
          body: JSON.stringify({ email, rawToken, newPassword }),
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Reset failed.' };
      }
    },

    completeFirstLoginPasswordChange: async (currentTempPassword, newPassword) => {
      try {
        await zenvioApi('/auth/first-login-password', {
          method: 'POST',
          body: JSON.stringify({ currentTempPassword, newPassword }),
        });
        setAuthedUser((u) =>
          u ? { ...u, mustChangePassword: false, accountStatus: 'Active' } : u
        );
        setAuthedAdmin((a) =>
          a ? { ...a, mustChangePassword: false, status: 'Active' } : a
        );
        setState((prev) => ({
          ...prev,
          session: { ...prev.session, mustChangePassword: false },
        }));
        await refreshWorkspace();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Update failed.' };
      }
    },

    changePassword: async (currentPassword, newPassword, confirmPassword) => {
      try {
        await zenvioApi('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Password change failed.' };
      }
    },

    authConfig,

    resetDemoWorkspace: () => {
      void refreshWorkspace();
    },
  };

  // Silence unused constant lint cleanly while preserving reference
  void PERMANENT_OWNER_EMAIL;
  void PERMANENT_OWNER_ID;

  return <AgencyContext.Provider value={value}>{children}</AgencyContext.Provider>;
}

export function useAgency() {
  const ctx = useContext(AgencyContext);
  if (!ctx) throw new Error('useAgency must be used inside AgencyProvider');
  return ctx;
}
