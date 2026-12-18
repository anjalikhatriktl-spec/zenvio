import type {
  AgencyNavId,
  AgencyPermissions,
  AgencyRole,
  PortalLoginKind,
  TeamMemberProfile,
  UserExperienceMode,
} from '../types/agency';

export const PERMANENT_OWNER_EMAIL = 'anjalikhatri@gmail.com';
export const PERMANENT_OWNER_NAME = 'Anjali Khatri';
export const PERMANENT_OWNER_ID = 'tm_owner_anjali';

export const ASSIGNABLE_AGENCY_ROLES: AgencyRole[] = [
  'Agency Admin',
  'Account Manager',
  'Social Media Manager',
  'Content Creator',
  'Graphic Designer',
  'Video Editor',
  'Finance Manager',
  'Social Media Executive',
  'Client',
  'Client Viewer',
];

export function getCreatableAgencyRoles(actor: TeamMemberProfile): AgencyRole[] {
  if (isClientRole(actor.role)) return [];
  if (
    isPermanentSuperAdminOwner(actor) ||
    isPlatformAdminRole(actor.role) ||
    actor.role === 'Agency Owner' ||
    actor.role === 'Agency Admin' ||
    actor.role === 'Admin'
  ) {
    return ASSIGNABLE_AGENCY_ROLES;
  }
  // Authorized employees can never create admin/owner/platform accounts
  if (actor.permissions.manageTeamMembers) {
    return ASSIGNABLE_AGENCY_ROLES.filter((r) => r !== 'Agency Admin');
  }
  return [];
}

export const ALL_PERMISSION_LABELS: Array<{
  key: keyof AgencyPermissions;
  label: string;
  category: string;
}> = [
  { key: 'viewClients', label: 'View Clients', category: 'Clients' },
  { key: 'addClients', label: 'Add Clients', category: 'Clients' },
  { key: 'editClients', label: 'Edit Clients', category: 'Clients' },
  { key: 'deleteClients', label: 'Delete Clients', category: 'Clients' },
  { key: 'createPosts', label: 'Create Posts', category: 'Content' },
  { key: 'editPosts', label: 'Edit Posts', category: 'Content' },
  { key: 'approvePosts', label: 'Approve Posts', category: 'Content' },
  { key: 'schedulePosts', label: 'Schedule Posts', category: 'Content' },
  { key: 'manageProjects', label: 'Manage Projects & Tasks', category: 'Operations' },
  { key: 'manageCampaigns', label: 'Manage Campaigns', category: 'Operations' },
  { key: 'viewAnalytics', label: 'View Analytics & Reports', category: 'Operations' },
  { key: 'manageMedia', label: 'Manage Media Library', category: 'Operations' },
  { key: 'generateAIContent', label: 'Generate AI Content', category: 'Operations' },
  { key: 'useCommunicationHub', label: 'Communication Hub', category: 'Operations' },
  { key: 'manageFinance', label: 'Finance & Billing', category: 'Finance' },
  { key: 'manageAutomations', label: 'Workflow Automations', category: 'Admin' },
  { key: 'manageTeamMembers', label: 'Manage Team Members', category: 'Admin' },
];

const FULL_PERMS: AgencyPermissions = {
  viewClients: true,
  addClients: true,
  editClients: true,
  deleteClients: true,
  createPosts: true,
  editPosts: true,
  approvePosts: true,
  schedulePosts: true,
  manageCampaigns: true,
  viewAnalytics: true,
  manageMedia: true,
  generateAIContent: true,
  manageTeamMembers: true,
  manageProjects: true,
  manageFinance: true,
  manageAutomations: true,
  useCommunicationHub: true,
};

export const ROLE_PERMISSION_PRESETS: Record<AgencyRole, AgencyPermissions> = {
  'Platform Super Admin': { ...FULL_PERMS },
  'Platform Support Admin': {
    ...FULL_PERMS,
    deleteClients: false,
    manageFinance: false,
  },
  'Super Admin': { ...FULL_PERMS },
  'Agency Owner': { ...FULL_PERMS },
  'Agency Admin': {
    ...FULL_PERMS,
    deleteClients: false,
  },
  Admin: {
    ...FULL_PERMS,
    deleteClients: false,
  },
  'Account Manager': {
    viewClients: true,
    addClients: true,
    editClients: true,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: true,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: true,
    manageFinance: false,
    manageAutomations: true,
    useCommunicationHub: true,
  },
  'Social Media Manager': {
    viewClients: true,
    addClients: false,
    editClients: true,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: true,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: true,
    manageFinance: false,
    manageAutomations: true,
    useCommunicationHub: true,
  },
  'Content Creator': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  'Graphic Designer': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: false,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  'Video Editor': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: false,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  'Finance Manager': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: false,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: true,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  'Social Media Executive': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: false,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  Client: {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: true,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
  'Client Viewer': {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: true,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true,
  },
};

export function normalizeMemberPermissions(
  role: AgencyRole,
  partial?: Partial<AgencyPermissions>
): AgencyPermissions {
  const preset = ROLE_PERMISSION_PRESETS[role] || ROLE_PERMISSION_PRESETS['Content Creator'];
  return {
    ...preset,
    ...(partial || {}),
  };
}

export function isPermanentSuperAdminOwner(member: TeamMemberProfile): boolean {
  return (
    member.isPermanentOwner &&
    member.email.toLowerCase() === PERMANENT_OWNER_EMAIL &&
    (member.role === 'Super Admin' ||
      member.role === 'Platform Super Admin' ||
      member.role === 'Agency Owner')
  );
}

export function isPlatformAdminRole(role: AgencyRole): boolean {
  return role === 'Platform Super Admin' || role === 'Platform Support Admin';
}

export function isClientRole(role: AgencyRole): boolean {
  return role === 'Client' || role === 'Client Viewer';
}

export function getAllowedPortalForRole(role: AgencyRole): PortalLoginKind {
  if (isPlatformAdminRole(role)) return 'super-admin';
  if (isClientRole(role)) return 'client';
  if (role === 'Super Admin' || role === 'Agency Owner' || role === 'Agency Admin' || role === 'Admin') {
    return 'agency';
  }
  return 'employee';
}

export function getDefaultDashboardPath(exp: UserExperienceMode): string {
  switch (exp) {
    case 'super-admin':
      return '/super-admin/dashboard';
    case 'owner-admin':
      return '/agency/dashboard';
    case 'employee':
      return '/employee/dashboard';
    case 'client':
      return '/client/dashboard';
  }
}

export function getUserExperience(
  member: TeamMemberProfile,
  portalType?: PortalLoginKind
): UserExperienceMode {
  if (portalType === 'super-admin' && isPermanentSuperAdminOwner(member)) {
    return 'super-admin';
  }
  if (isPlatformAdminRole(member.role)) return 'super-admin';
  if (isClientRole(member.role)) return 'client';
  if (
    isPermanentSuperAdminOwner(member) ||
    member.role === 'Agency Owner' ||
    member.role === 'Agency Admin' ||
    member.role === 'Admin'
  ) {
    return 'owner-admin';
  }
  return 'employee';
}

export function canAccessNav(member: TeamMemberProfile, nav: AgencyNavId): boolean {
  if (isPermanentSuperAdminOwner(member)) return true;
  if (nav === 'owner-console' || nav === 'super-admin') return false;
  if (isClientRole(member.role)) {
    return nav === 'client-portal';
  }
  switch (nav) {
    case 'finance':
    case 'invoices':
      return Boolean(member.permissions.manageFinance);
    case 'team':
    case 'roles-permissions':
      return Boolean(member.permissions.manageTeamMembers);
    case 'automations':
      return Boolean(member.permissions.manageAutomations);
    case 'analytics':
      return Boolean(member.permissions.viewAnalytics);
    case 'ai-studio':
      return Boolean(member.permissions.generateAIContent);
    case 'media':
      return Boolean(member.permissions.manageMedia);
    case 'workspace-settings':
    case 'agency-profile':
      return member.role === 'Agency Admin' || member.role === 'Admin';
    default:
      return true;
  }
}
