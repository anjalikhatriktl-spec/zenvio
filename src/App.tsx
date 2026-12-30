import { useCallback, useEffect, useState } from 'react';
import { AgencyProvider, useAgency } from './context/AgencyContext';
import { AgencyLayout } from './components/AgencyLayout';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { ToastContainer, type ToastItem } from './components/ui/ToastContainer';
import { SuperAdminControlCenter } from './pages/agency/SuperAdminControlCenter';
import { TeamPage } from './pages/agency/TeamPage';
import { ClientsPage } from './pages/agency/ClientsPage';
import { ContentStudioHubPage } from './pages/agency/ContentStudioHubPage';
import { ClientApprovalsView } from './pages/agency/ClientApprovalsAndPortalPage';
import { ClientCalendarPage } from './pages/agency/ClientCalendarPage';
import {
  AgencyDashboardPage,
  AgencySettingsPage,
  ClientAnalyticsReportsPage,
  ClientMediaPage,
} from './pages/agency/TasksAndOperationsPages';
import { ProjectsTasksPage } from './pages/agency/ProjectsTasksPage';
import { CommunicationHubPage } from './pages/agency/CommunicationHubPage';
import { FinanceBillingPage } from './pages/agency/FinanceBillingPage';
import { EmployeeDashboardPage } from './pages/agency/EmployeeDashboardPage';
import { PortalLoginScreen } from './pages/portals/PortalLoginPages';
import { ForcePasswordChangeScreen } from './pages/portals/ForcePasswordChangeScreen';
import { SuperAdminDashboardShell } from './pages/portals/SuperAdminDashboardShell';
import { EmployeeWorkspaceShell } from './pages/portals/EmployeeWorkspaceShell';
import {
  ClientPortalShell,
  type ClientPortalTab,
} from './pages/portals/ClientPortalShell';
import {
  canAccessNav,
  getDefaultDashboardPath,
  isPermanentSuperAdminOwner,
  isPlatformAdminRole,
} from './services/rbac';
import type {
  AgencyNavId,
  AgencyPost,
  PortalLoginKind,
  SocialChannel,
} from './types/agency';

const VALID_NAVS: AgencyNavId[] = [
  'dashboard',
  'communication',
  'calendar',
  'posts',
  'clients',
  'approvals',
  'ai-studio',
  'media',
  'team',
  'roles-permissions',
  'projects',
  'tasks',
  'campaigns',
  'finance',
  'invoices',
  'analytics',
  'automations',
  'workspace-settings',
  'agency-profile',
  'profile-settings',
  'owner-console',
  'super-admin',
];

function normalizePath(p: string): string {
  const clean = p.toLowerCase().replace(/\/+$/, '');
  return clean || '/';
}

function getLoginPortalFromPath(path: string): PortalLoginKind | null {
  const p = normalizePath(path);
  if (p === '/super-admin/login') return 'super-admin';
  if (p === '/agency/login' || p === '/login') return 'agency';
  if (p === '/employee/login') return 'employee';
  if (p === '/client/login') return 'client';
  return null;
}

function parseNavFromPath(path: string): AgencyNavId {
  const p = normalizePath(path);
  if (p === '/super-admin/dashboard' || p === '/super-admin') return 'super-admin';
  const stripped = p
    .replace(/^\/(agency|employee|client)\//, '')
    .replace(/^\/+/, '') as AgencyNavId;
  return VALID_NAVS.includes(stripped) ? stripped : 'dashboard';
}

function parseClientTabFromPath(path: string): ClientPortalTab {
  const p = normalizePath(path);
  const seg = p.replace(/^\/client\//, '').replace(/^\/+/, '');
  const validTabs: ClientPortalTab[] = [
    'overview',
    'projects',
    'calendar',
    'approvals',
    'files',
    'reports',
    'messages',
    'support',
  ];
  return validTabs.includes(seg as ClientPortalTab) ? (seg as ClientPortalTab) : 'overview';
}

function isInternalAdminPath(path: string): boolean {
  return normalizePath(path).startsWith('/internal-admin');
}

function AgencyShell({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    authBootstrapping,
    authConfig,
    currentUser,
    currentPlatformAdmin,
    userExperience,
    isSuperAdminOwner,
    enterClientPortal,
    signOut,
  } = useAgency();

  const [pathname, setPathname] = useState<string>(() => normalizePath(window.location.pathname));
  const [activeNav, setActiveNav] = useState<AgencyNavId>(() =>
    parseNavFromPath(window.location.pathname)
  );
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('zenvio_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [logoutOpen, setLogoutOpen] = useState(false);

  const [editingPost, setEditingPost] = useState<AgencyPost | null>(null);
  const [composerDate, setComposerDate] = useState<string>('');
  const [prefillDraft, setPrefillDraft] = useState<{
    title: string;
    caption: string;
    hashtags: string[];
    platform: SocialChannel;
    mediaUrl?: string;
  } | null>(null);

  const pushPath = useCallback((targetPath: string) => {
    const normalized = normalizePath(targetPath);
    setPathname(normalized);
    if (normalizePath(window.location.pathname) !== normalized) {
      window.history.pushState(null, '', normalized);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const next = normalizePath(window.location.pathname);
      setPathname(next);
      setActiveNav(parseNavFromPath(next));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback(
    (nav: AgencyNavId) => {
      if ((nav === 'super-admin' || nav === 'owner-console') && !isSuperAdminOwner) {
        notify('error', 'Only Anjali Khatri (Permanent Owner) can access the Owner Control Center.');
        setActiveNav('dashboard');
        return;
      }
      if (!canAccessNav(currentUser, nav)) {
        notify('error', `Your role (${currentUser.role}) does not have access to this module.`);
        setActiveNav('dashboard');
        return;
      }
      setActiveNav(nav);
      const prefix = userExperience === 'employee' ? '/employee' : '/agency';
      pushPath(`${prefix}/${nav}`);
    },
    [currentUser, isSuperAdminOwner, notify, pushPath, userExperience]
  );

  // Redirect unauthenticated direct route accesses cleanly to the Admin login route
  useEffect(() => {
    if (authBootstrapping || state.session.isAuthenticated) return;
    if (pathname === '/super-admin/login') return;
    if (pathname !== '/agency/login') {
      setPathname('/agency/login');
      if (normalizePath(window.location.pathname) !== '/agency/login') {
        window.history.replaceState(null, '', '/agency/login');
      }
    }
  }, [authBootstrapping, pathname, state.session.isAuthenticated]);

  // Enforce strict role-to-portal route isolation whenever URL or auth state changes
  useEffect(() => {
    if (!state.session.isAuthenticated) return;

    const loginPortalAtPath = getLoginPortalFromPath(pathname);
    const defaultDash = getDefaultDashboardPath(userExperience);

    // If user is on root or a login route while already signed in, send to their role dashboard
    if (pathname === '/' || loginPortalAtPath) {
      pushPath(defaultDash);
      setActiveNav('dashboard');
      return;
    }

    // Never allow non-platform-admins onto /super-admin/dashboard
    if (pathname.startsWith('/super-admin') && userExperience !== 'super-admin') {
      notify('error', 'Access denied: Platform Super Admin portal requires Super Admin clearance.');
      pushPath(defaultDash);
      setActiveNav('dashboard');
      return;
    }

    // Never allow clients outside /client/*
    if (userExperience === 'client' && !pathname.startsWith('/client')) {
      pushPath('/client/dashboard');
      return;
    }

    // Never allow employees into /agency/* or /super-admin/*
    if (
      userExperience === 'employee' &&
      (pathname.startsWith('/agency') || pathname.startsWith('/super-admin'))
    ) {
      notify('error', 'Restricted: Employees cannot open Agency Owner administration routes.');
      pushPath('/employee/dashboard');
      setActiveNav('dashboard');
      return;
    }

    // Ensure regular agency admins cannot bypass into employee-only mismatch or invalid nav
    if ((activeNav === 'super-admin' || activeNav === 'owner-console') && !isSuperAdminOwner) {
      setActiveNav('dashboard');
      pushPath('/agency/dashboard');
    } else if (!canAccessNav(currentUser, activeNav) && activeNav !== 'dashboard') {
      setActiveNav('dashboard');
      pushPath(defaultDash);
    }
  }, [
    state.session.isAuthenticated,
    pathname,
    userExperience,
    activeNav,
    currentUser,
    isSuperAdminOwner,
    notify,
    pushPath,
  ]);

  // Automatically lock Client / Client Viewer into Client Portal workspace
  useEffect(() => {
    if (
      state.session.isAuthenticated &&
      userExperience === 'client' &&
      state.session.viewMode !== 'client-portal'
    ) {
      const assignedClientId = currentUser.assignedClientIds[0];
      if (assignedClientId) {
        enterClientPortal(assignedClientId);
      }
    }
  }, [
    state.session.isAuthenticated,
    state.session.viewMode,
    userExperience,
    currentUser.assignedClientIds,
    enterClientPortal,
  ]);

  // Document title sync
  useEffect(() => {
    const loginKind = getLoginPortalFromPath(pathname);
    if (!state.session.isAuthenticated) {
      const titleByLogin: Record<PortalLoginKind, string> = {
        'super-admin': 'Platform Admin Sign In — ZENVIO',
        agency: 'Agency Sign In — ZENVIO | One Platform. Total Control.',
        employee: 'Employee Sign In — ZENVIO',
        client: 'Client Portal Sign In — ZENVIO',
      };
      document.title = titleByLogin[loginKind || 'agency'];
      return;
    }
    if (userExperience === 'super-admin' && pathname.startsWith('/super-admin')) {
      document.title = 'Super Admin Portal — ZENVIO';
      return;
    }
    if (userExperience === 'client' || state.session.viewMode === 'client-portal') {
      document.title = 'Client Portal — ZENVIO';
      return;
    }
    if (userExperience === 'employee') {
      document.title = 'Employee Workspace — ZENVIO';
      return;
    }
    document.title = 'Agency Workspace — ZENVIO';
  }, [pathname, state.session.isAuthenticated, state.session.viewMode, userExperience]);

  useEffect(() => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark-luxury');
    } else {
      document.documentElement.classList.remove('dark-luxury');
    }
    try {
      localStorage.setItem('zenvio_theme_mode', themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  function openQuickCreateForDate(dateStr?: string) {
    setEditingPost(null);
    setPrefillDraft(null);
    setComposerDate(dateStr || new Date().toISOString().slice(0, 10));
    navigate('posts');
  }

  async function confirmSignOut() {
    setLogoutOpen(false);
    const portalKind = await signOut();
    const loginRoute = `/${portalKind}/login`;
    pushPath(loginRoute);
    notify('info', 'Signed out securely from ZENVIO.');
  }

  if (authBootstrapping) {
    return (
      <div className="flex h-screen bg-[#F6F4EF] text-xs text-[#77736C]">
        <div className="hidden w-[236px] shrink-0 border-r border-[#E9E3D9] bg-white p-4 lg:block">
          <div className="h-7 w-28 animate-pulse rounded bg-[#E9E3D9]" />
          <div className="mt-4 h-9 w-full animate-pulse rounded bg-[#EFECE5]" />
          <div className="mt-6 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-6 w-full animate-pulse rounded bg-[#EFECE5]" />
            ))}
          </div>
        </div>
        <div className="flex-1 p-6">
          <div className="flex items-center justify-between border-b border-[#E9E3D9] pb-4">
            <div className="space-y-1.5">
              <div className="h-3 w-36 animate-pulse rounded bg-[#E9E3D9]" />
              <div className="h-5 w-52 animate-pulse rounded bg-[#E9E3D9]" />
            </div>
            <div className="h-8 w-28 animate-pulse rounded bg-[#E9E3D9]" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="lux-card h-20 animate-pulse p-4">
                <div className="h-3 w-20 rounded bg-[#E9E3D9]" />
                <div className="mt-3 h-6 w-12 rounded bg-[#EFECE5]" />
              </div>
            ))}
          </div>
          <div className="lux-card mt-5 h-56 animate-pulse p-4">
            <div className="h-4 w-40 rounded bg-[#E9E3D9]" />
            <div className="mt-4 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-8 w-full rounded bg-[#EFECE5]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 1. UNAUTHENTICATED: route directly to Admin login (/agency/login, or /super-admin/login)
  if (!state.session.isAuthenticated) {
    const explicitPortal = getLoginPortalFromPath(pathname);
    const resolvedPortal: PortalLoginKind =
      explicitPortal === 'super-admin'
        ? 'super-admin'
        : authConfig.adminOnlyMode
          ? 'agency'
          : explicitPortal || 'agency';

    return (
      <PortalLoginScreen
        portalKind={resolvedPortal}
        onSwitchPortalPath={(nextPath) => pushPath(nextPath)}
        onAuthenticated={(dashboardPath) => {
          setActiveNav('dashboard');
          pushPath(dashboardPath);
        }}
        notify={notify}
      />
    );
  }

  // 1B. MANDATORY FIRST-LOGIN PASSWORD CHANGE GATE (blocks all dashboards until updated)
  if (state.session.mustChangePassword) {
    const activeEmail = currentPlatformAdmin?.email || currentUser.email;
    const activeName = currentPlatformAdmin?.fullName || currentUser.fullName;
    const activeRole = currentPlatformAdmin?.role || currentUser.role;
    return (
      <ForcePasswordChangeScreen
        userEmail={activeEmail}
        userName={activeName}
        roleLabel={activeRole}
        onLogout={confirmSignOut}
        notify={notify}
      />
    );
  }

  // 2. SUPER ADMIN PORTAL (/super-admin/dashboard) — strictly authorized platform admins / permanent owner
  if (
    userExperience === 'super-admin' &&
    currentPlatformAdmin &&
    (isPlatformAdminRole(currentPlatformAdmin.role) || isPermanentSuperAdminOwner(currentUser)) &&
    pathname.startsWith('/super-admin')
  ) {
    return (
      <>
        <SuperAdminDashboardShell onLogout={() => setLogoutOpen(true)} notify={notify} />
        <LogoutConfirmModal
          open={logoutOpen}
          userEmail={currentPlatformAdmin.email}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={confirmSignOut}
        />
      </>
    );
  }

  // 3. CLIENT PORTAL DASHBOARD (/client/dashboard or agency preview mode)
  if (userExperience === 'client' || state.session.viewMode === 'client-portal') {
    return (
      <>
        <ClientPortalShell
          initialTab={parseClientTabFromPath(pathname)}
          onLogout={() => setLogoutOpen(true)}
          themeMode={themeMode}
          onToggleTheme={() => setThemeMode((t) => (t === 'light' ? 'dark' : 'light'))}
          notify={notify}
        />
        <LogoutConfirmModal
          open={logoutOpen}
          userEmail={currentUser.email}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={confirmSignOut}
        />
      </>
    );
  }

  // Shared content renderer for Agency & Employee workspaces (scoped internally via RBAC + accessibleClients)
  function renderWorkspaceView() {
    switch (activeNav) {
      case 'owner-console':
      case 'super-admin':
        return <SuperAdminControlCenter onNavigate={navigate} notify={notify} />;
      case 'dashboard':
        return userExperience === 'employee' ? (
          <EmployeeDashboardPage
            onNavigate={navigate}
            onQuickCreatePost={() => openQuickCreateForDate()}
          />
        ) : (
          <AgencyDashboardPage
            onNavigate={navigate}
            onQuickCreatePost={() => openQuickCreateForDate()}
          />
        );
      case 'communication':
        return <CommunicationHubPage notify={notify} />;
      case 'finance':
        return <FinanceBillingPage key="fin-ov" defaultTab="overview" notify={notify} />;
      case 'invoices':
        return <FinanceBillingPage key="fin-inv" defaultTab="invoices" notify={notify} />;
      case 'automations':
        return <AgencySettingsPage key="auto" defaultTab="automation" notify={notify} />;
      case 'calendar':
        return (
          <ClientCalendarPage
            onQuickCreateForDate={(d) => openQuickCreateForDate(d)}
            onEditPost={(post) => {
              setPrefillDraft(null);
              setComposerDate('');
              setEditingPost(post);
              navigate('posts');
            }}
            notify={notify}
          />
        );
      case 'posts':
      case 'ai-studio':
      case 'campaigns':
        return (
          <ContentStudioHubPage
            defaultTab={
              activeNav === 'posts'
                ? 'posts'
                : activeNav === 'campaigns'
                  ? 'campaigns'
                  : 'ai-studio'
            }
            initialPost={editingPost}
            initialDate={composerDate}
            prefillDraft={prefillDraft}
            onPrefillDraft={(draft) => {
              setEditingPost(null);
              setComposerDate('');
              setPrefillDraft(draft);
            }}
            onClearPrefill={() => {
              setEditingPost(null);
              setComposerDate('');
              setPrefillDraft(null);
            }}
            onOpenApprovals={() => navigate('approvals')}
            notify={notify}
          />
        );
      case 'clients':
        return <ClientsPage onNavigate={navigate} notify={notify} />;
      case 'approvals':
        return <ClientApprovalsView notify={notify} />;
      case 'media':
        return (
          <ClientMediaPage
            onUseInPost={(asset) => {
              setEditingPost(null);
              setComposerDate('');
              setPrefillDraft({
                title: asset.name.replace(/\.[^.]+$/, ''),
                caption: '',
                hashtags: [],
                platform: 'Instagram',
                mediaUrl: asset.url,
              });
              navigate('posts');
            }}
            notify={notify}
          />
        );
      case 'team':
        return <TeamPage key="team-members" initialFocus="members" notify={notify} />;
      case 'roles-permissions':
        return <TeamPage key="team-roles" initialFocus="roles" notify={notify} />;
      case 'projects':
        return <ProjectsTasksPage defaultView="projects" notify={notify} />;
      case 'tasks':
        return <ProjectsTasksPage defaultView="kanban" notify={notify} />;
      case 'analytics':
        return <ClientAnalyticsReportsPage notify={notify} />;
      case 'agency-profile':
      case 'workspace-settings':
        return <AgencySettingsPage key="ws" defaultTab="workspace" notify={notify} />;
      case 'profile-settings':
        return <AgencySettingsPage key="prof" defaultTab="profile" notify={notify} />;
      default:
        return userExperience === 'employee' ? (
          <EmployeeDashboardPage
            onNavigate={navigate}
            onQuickCreatePost={() => openQuickCreateForDate()}
          />
        ) : (
          <AgencyDashboardPage
            onNavigate={navigate}
            onQuickCreatePost={() => openQuickCreateForDate()}
          />
        );
    }
  }

  // 4. EMPLOYEE DASHBOARD EXPERIENCE (/employee/dashboard)
  if (userExperience === 'employee') {
    return (
      <>
        <EmployeeWorkspaceShell
          activeNav={activeNav}
          onNavigate={navigate}
          onQuickCreatePost={() => openQuickCreateForDate()}
          onLogout={() => setLogoutOpen(true)}
          themeMode={themeMode}
          onToggleTheme={() => setThemeMode((t) => (t === 'light' ? 'dark' : 'light'))}
        >
          {renderWorkspaceView()}
        </EmployeeWorkspaceShell>

        <LogoutConfirmModal
          open={logoutOpen}
          userEmail={currentUser.email}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={confirmSignOut}
        />
      </>
    );
  }

  // 5. AGENCY OWNER & ADMIN DASHBOARD (/agency/dashboard)
  return (
    <>
      <AgencyLayout
        activeNav={activeNav}
        onNavigate={navigate}
        onQuickCreatePost={() => openQuickCreateForDate()}
        onLogout={() => setLogoutOpen(true)}
        themeMode={themeMode}
        onToggleTheme={() => setThemeMode((t) => (t === 'light' ? 'dark' : 'light'))}
      >
        {renderWorkspaceView()}
      </AgencyLayout>

      <LogoutConfirmModal
        open={logoutOpen}
        userEmail={currentUser.email}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={confirmSignOut}
      />
    </>
  );
}

export function App() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [internalAdminMode] = useState<boolean>(() =>
    isInternalAdminPath(window.location.pathname)
  );

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  if (internalAdminMode) {
    window.history.replaceState(null, '', '/super-admin/login');
  }

  return (
    <AgencyProvider>
      <AgencyShell notify={notify} />
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </AgencyProvider>
  );
}

export default App;
