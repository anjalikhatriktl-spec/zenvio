import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  FolderKanban,
  CheckSquare,
  CalendarDays,
  Users,
  Sparkles,
  FileCheck2,
  FolderOpen,
  MessageSquare,
  BarChart3,
  Receipt,
  FileSpreadsheet,
  Settings,
  User,
  KeyRound,
  Building,
  Shield,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LogOut,
  ChevronsUpDown,
  Check,
  Plus,
  ExternalLink,
  Sun,
  Moon,
  Search,
  Megaphone,
  FileText,
} from 'lucide-react';
import { useAgency } from '../context/AgencyContext';
import { canAccessNav } from '../services/rbac';
import { UserAvatar } from './UserAvatar';
import { ZenvioLogo } from './ZenvioLogo';
import { NotificationBellDrawer } from './NotificationDrawer';
import type { AgencyNavId } from '../types/agency';

interface AgencyLayoutProps {
  activeNav: AgencyNavId;
  onNavigate: (nav: AgencyNavId) => void;
  onQuickCreatePost: () => void;
  onLogout: () => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: AgencyNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Building2 },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
];

const SIDEBAR_GROUPS: Array<{
  id: 'production' | 'operations' | 'business' | 'settings';
  title: string;
  items: Array<{ id: AgencyNavId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    id: 'production',
    title: 'CONTENT STUDIO',
    items: [
      { id: 'ai-studio', label: 'AI Studio', icon: Sparkles },
      { id: 'posts', label: 'Posts & Queue', icon: FileText },
      { id: 'approvals', label: 'Approvals', icon: FileCheck2 },
      { id: 'media', label: 'Media Library', icon: FolderOpen },
      { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
    ],
  },
  {
    id: 'operations',
    title: 'OPERATIONS',
    items: [
      { id: 'tasks', label: 'Tasks & Projects', icon: CheckSquare },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'team', label: 'Team Management', icon: Users },
      { id: 'communication', label: 'Communication', icon: MessageSquare },
    ],
  },
  {
    id: 'business',
    title: 'BUSINESS',
    items: [
      { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { id: 'finance', label: 'Billing & Finance', icon: Receipt },
      { id: 'invoices', label: 'Invoices', icon: FileSpreadsheet },
    ],
  },
  {
    id: 'settings',
    title: 'SETTINGS',
    items: [
      { id: 'workspace-settings', label: 'Settings', icon: Settings },
      { id: 'agency-profile', label: 'Agency Profile', icon: Building },
      { id: 'roles-permissions', label: 'Roles & Permissions', icon: KeyRound },
    ],
  },
];

const ALL_NAV_ITEMS = [
  ...PRIMARY_NAV_ITEMS,
  ...SIDEBAR_GROUPS.flatMap((g) => g.items),
];

function isNavItemActive(itemNav: AgencyNavId, currentNav: AgencyNavId): boolean {
  if (itemNav === currentNav) return true;
  if (
    itemNav === 'workspace-settings' &&
    (currentNav === 'profile-settings' || currentNav === 'automations')
  ) {
    return true;
  }
  return false;
}

export function AgencyLayout({
  activeNav,
  onNavigate,
  onQuickCreatePost,
  onLogout,
  themeMode,
  onToggleTheme,
  children,
}: AgencyLayoutProps) {
  const {
    currentUser,
    userExperience,
    isSuperAdminOwner,
    accessibleClients,
    activeClient,
    setActiveClientId,
    enterClientPortal,
    state,
  } = useAgency();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sf_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    production: true,
    operations: true,
    business: true,
    settings: false,
  });
  const [clientDropOpen, setClientDropOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [hoveredTip, setHoveredTip] = useState<{ label: string; top: number; left: number } | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem('sf_sidebar_collapsed', String(collapsed));
    } catch {
      // ignore
    }
  }, [collapsed]);

  const activeLabel =
    activeNav === 'super-admin' || activeNav === 'owner-console'
      ? 'Owner Control Center'
      : activeNav === 'posts'
        ? 'Content Studio • Posts'
        : activeNav === 'campaigns'
          ? 'Content Studio • Campaigns'
          : activeNav === 'profile-settings'
            ? 'Workspace Settings • Profile'
            : activeNav === 'automations'
              ? 'Workspace Settings • Automation'
              : activeNav === 'invoices'
                ? 'Invoices'
                : activeNav === 'agency-profile'
                  ? 'Agency Profile'
                  : activeNav === 'roles-permissions'
                    ? 'Roles & Permissions'
                    : ALL_NAV_ITEMS.find((i) => i.id === activeNav)?.label || 'Dashboard';

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const allowed = new Set(accessibleClients.map((c) => c.id));
    const hits: Array<{
      id: string;
      kind: 'Client' | 'Project' | 'Task' | 'Post';
      title: string;
      sub: string;
      nav: AgencyNavId;
      clientId: string;
    }> = [];

    accessibleClients.forEach((c) => {
      if (c.businessName.toLowerCase().includes(q) || c.industry.toLowerCase().includes(q)) {
        hits.push({
          id: `c_${c.id}`,
          kind: 'Client',
          title: c.businessName,
          sub: c.industry,
          nav: 'clients',
          clientId: c.id,
        });
      }
    });
    state.projects.forEach((p) => {
      if (allowed.has(p.clientId) && p.name.toLowerCase().includes(q)) {
        hits.push({
          id: `p_${p.id}`,
          kind: 'Project',
          title: p.name,
          sub: p.status,
          nav: 'projects',
          clientId: p.clientId,
        });
      }
    });
    state.tasks.forEach((t) => {
      if (allowed.has(t.clientId) && t.title.toLowerCase().includes(q)) {
        hits.push({
          id: `t_${t.id}`,
          kind: 'Task',
          title: t.title,
          sub: `${t.status} • Due ${t.dueDate}`,
          nav: 'tasks',
          clientId: t.clientId,
        });
      }
    });
    state.posts.forEach((post) => {
      if (allowed.has(post.clientId) && post.title.toLowerCase().includes(q)) {
        hits.push({
          id: `po_${post.id}`,
          kind: 'Post',
          title: post.title,
          sub: `${post.platform} • ${post.status}`,
          nav: 'posts',
          clientId: post.clientId,
        });
      }
    });

    return hits.slice(0, 7);
  }, [globalQuery, accessibleClients, state.projects, state.tasks, state.posts]);

  function go(id: AgencyNavId) {
    onNavigate(id);
    setMobileOpen(false);
    setProfileMenuOpen(false);
    setClientDropOpen(false);
    setHoveredTip(null);
    setGlobalQuery('');
  }

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  function showFloatingTip(e: React.MouseEvent<HTMLElement>, label: string, enabled: boolean) {
    if (!enabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTip({ label, top: rect.top + rect.height / 2, left: rect.right + 10 });
  }

  const SidebarBody = ({
    isCollapsed,
    allowExpandToggle = true,
  }: {
    isCollapsed: boolean;
    allowExpandToggle?: boolean;
  }) => {
    const visiblePrimary = PRIMARY_NAV_ITEMS.filter((item) => canAccessNav(currentUser, item.id));

    return (
      <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white select-none">
        {/* Top Header: ZENVIO Lockup + Agency/Client Switcher */}
        <div className={`shrink-0 ${isCollapsed ? 'px-2 pt-3 pb-2' : 'px-3 pt-3 pb-2'}`}>
          <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
            <button
              type="button"
              onClick={() => go('dashboard')}
              className="min-w-0 text-left focus:outline-none"
            >
              <ZenvioLogo
                collapsed={isCollapsed}
                size="sm"
                subtitle={
                  state.workspaceSettings.agencyName &&
                  state.workspaceSettings.agencyName !== 'ZENVIO'
                    ? state.workspaceSettings.agencyName
                    : 'Agency OS'
                }
              />
            </button>

            {!isCollapsed && allowExpandToggle && (
              <button
                type="button"
                onClick={() => {
                  setHoveredTip(null);
                  setCollapsed(true);
                }}
                title="Collapse sidebar"
                className="hidden rounded-[6px] p-1 text-[#64748B] transition-colors hover:bg-[#EEF2FF] hover:text-[#0F172A] lg:inline-flex"
              >
                <PanelLeftClose className="h-3.5 w-3.5 stroke-[1.5]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-[6px] p-1 text-[#64748B] hover:bg-[#EEF2FF] md:hidden"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Compact Agency / Workspace Switcher */}
          <div className="relative mt-2.5">
            {isCollapsed ? (
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onMouseEnter={(e) =>
                    showFloatingTip(
                      e,
                      `${activeClient.businessName} (${activeClient.industry})`,
                      true
                    )
                  }
                  onMouseLeave={() => setHoveredTip(null)}
                  onClick={() => {
                    if (allowExpandToggle) {
                      setHoveredTip(null);
                      setCollapsed(false);
                    } else {
                      setMobileOpen(true);
                    }
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[#E2E8F0] bg-white text-[10.5px] font-semibold text-[#0F172A] transition-colors hover:border-[#3730A3]"
                >
                  {activeClient.businessName.slice(0, 2).toUpperCase()}
                </button>
                {allowExpandToggle && (
                  <button
                    type="button"
                    onMouseEnter={(e) => showFloatingTip(e, 'Expand sidebar', true)}
                    onMouseLeave={() => setHoveredTip(null)}
                    onClick={() => {
                      setHoveredTip(null);
                      setCollapsed(false);
                    }}
                    className="hidden rounded-[5px] p-1 text-[#64748B] transition-colors hover:bg-[#EEF2FF] hover:text-[#0F172A] lg:inline-flex"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5 stroke-[1.5]" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setClientDropOpen((o) => !o)}
                  className="flex w-full items-center gap-2 rounded-[6px] border border-[#E2E8F0] bg-white px-2 py-1.5 text-left transition-colors hover:border-[#CBD5E1]"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-[#F1F5F9] text-[9.5px] font-semibold text-[#3730A3]">
                    {activeClient.businessName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-medium leading-tight text-[#0F172A]">
                      {activeClient.businessName}
                    </div>
                    <div className="truncate text-[10px] leading-tight text-[#64748B]">
                      {activeClient.industry}
                    </div>
                  </div>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                </button>

                {clientDropOpen && (
                  <div className="lux-card absolute right-0 left-0 z-50 mt-1.5 p-1.5 shadow-lg">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Agency Workspaces ({accessibleClients.length})
                    </div>
                    <div className="max-h-48 space-y-0.5 overflow-y-auto py-0.5">
                      {accessibleClients.map((c) => {
                        const active = c.id === activeClient.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setActiveClientId(c.id);
                              setClientDropOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? 'bg-[#EEF2FF] font-medium text-[#0F172A]'
                                : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="truncate">{c.businessName}</div>
                              <div className="truncate text-[10px] text-[#64748B]">{c.industry}</div>
                            </div>
                            {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />}
                          </button>
                        );
                      })}
                    </div>
                    {currentUser.permissions.addClients && (
                      <div className="mt-1 border-t border-[#E2E8F0] pt-1">
                        <button
                          type="button"
                          onClick={() => go('clients')}
                          className="flex w-full items-center gap-1.5 rounded-[5px] px-2 py-1.5 text-xs font-medium text-[#3730A3] hover:bg-[#F8FAFC]"
                        >
                          <Plus className="h-3.5 w-3.5" /> Manage All Clients
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Independent Scrollable Navigation */}
        <nav
          className={`flex-1 space-y-3 overflow-y-auto overflow-x-hidden py-2 ${
            isCollapsed ? 'px-2' : 'px-2.5'
          }`}
        >
          {/* Primary Navigation (Always Visible) */}
          {visiblePrimary.length > 0 && (
            <div className="space-y-0.5">
              {visiblePrimary.map((item) => {
                const Icon = item.icon;
                const isActive = isNavItemActive(item.id, activeNav);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={(e) => showFloatingTip(e, item.label, isCollapsed)}
                    onMouseLeave={() => setHoveredTip(null)}
                    onClick={() => go(item.id)}
                    className={`group relative flex h-7 w-full items-center rounded-[5px] transition-all duration-150 ${
                      isCollapsed ? 'justify-center px-0' : 'gap-2 px-2 text-[12px]'
                    } ${
                      isActive
                        ? 'bg-[#EEF2FF] font-medium text-[#0F172A]'
                        : 'font-normal text-[#475569] hover:bg-[#F1F5F9]/70 hover:text-[#0F172A]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 bottom-1 left-0 w-[2px] rounded-r-full bg-[#3730A3]"
                      />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 stroke-[1.5] transition-colors ${
                        isActive ? 'text-[#3730A3]' : 'text-[#64748B] group-hover:text-[#0F172A]'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Clean Collapsible Sections: WORKSPACE, BUSINESS, SETTINGS */}
          {SIDEBAR_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => canAccessNav(currentUser, item.id));
            if (visibleItems.length === 0) return null;
            const containsActive = visibleItems.some((item) => isNavItemActive(item.id, activeNav));
            const isOpen = openGroups[group.id] || containsActive;

            return (
              <div key={group.id}>
                {!isCollapsed && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [group.id]: !isOpen }))
                    }
                    className="mb-1 flex w-full items-center justify-between px-2 py-0.5 text-[9.5px] font-medium tracking-[0.07em] text-[#64748B] transition-colors hover:text-[#0F172A]"
                  >
                    <span>{group.title}</span>
                    {isOpen ? (
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    ) : (
                      <ChevronRight className="h-3 w-3 opacity-60" />
                    )}
                  </button>
                )}

                {(isCollapsed || isOpen) && (
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = isNavItemActive(item.id, activeNav);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={(e) => showFloatingTip(e, item.label, isCollapsed)}
                          onMouseLeave={() => setHoveredTip(null)}
                          onClick={() => go(item.id)}
                          className={`group relative flex h-7 w-full items-center rounded-[5px] transition-all duration-150 ${
                            isCollapsed ? 'justify-center px-0' : 'gap-2 px-2 text-[12px]'
                          } ${
                            isActive
                              ? 'bg-[#EEF2FF] font-medium text-[#0F172A]'
                              : 'font-normal text-[#475569] hover:bg-[#F1F5F9]/70 hover:text-[#0F172A]'
                          }`}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1 bottom-1 left-0 w-[2px] rounded-r-full bg-[#3730A3]"
                            />
                          )}
                          <Icon
                            className={`h-4 w-4 shrink-0 stroke-[1.5] transition-colors ${
                              isActive
                                ? 'text-[#3730A3]'
                                : 'text-[#64748B] group-hover:text-[#0F172A]'
                            }`}
                          />
                          {!isCollapsed && <span className="truncate">{item.label}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Separated Administration Section — ONLY visible to Permanent Owner */}
          {isSuperAdminOwner && (
            <div className="border-t border-[#E2E8F0] pt-2.5">
              {!isCollapsed && (
                <div className="mb-1 px-2 text-[9.5px] font-semibold tracking-[0.07em] text-[#64748B]">
                  ADMINISTRATION
                </div>
              )}
              <button
                type="button"
                onMouseEnter={(e) => showFloatingTip(e, 'Super Admin Console', isCollapsed)}
                onMouseLeave={() => setHoveredTip(null)}
                onClick={() => go('owner-console')}
                className={`group relative flex h-7 w-full items-center rounded-[5px] transition-all duration-150 ${
                  isCollapsed ? 'justify-center px-0' : 'gap-2 px-2 text-[12px]'
                } ${
                  activeNav === 'owner-console' || activeNav === 'super-admin'
                    ? 'bg-[#EEF2FF] font-medium text-[#0F172A]'
                    : 'font-medium text-[#3730A3] hover:bg-[#F1F5F9]/70'
                }`}
              >
                {(activeNav === 'owner-console' || activeNav === 'super-admin') && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 bottom-1 left-0 w-[2px] rounded-r-full bg-[#3730A3]"
                  />
                )}
                <Shield className="h-4 w-4 shrink-0 stroke-[1.5] text-[#3730A3]" />
                {!isCollapsed && <span className="truncate">Super Admin</span>}
              </button>
            </div>
          )}
        </nav>

        {/* Fixed Bottom Profile Section */}
        <div
          className={`relative shrink-0 border-t border-[#E2E8F0] bg-white ${
            isCollapsed ? 'p-1.5' : 'p-2'
          }`}
        >
          {profileMenuOpen && (
            <div
              className={`lux-card absolute z-50 p-1.5 shadow-lg ${
                isCollapsed
                  ? 'bottom-2 left-full ml-2 w-56'
                  : 'right-3 bottom-full left-3 mb-1.5'
              }`}
            >
              <div className="border-b border-[#E2E8F0] px-2.5 py-2">
                <div className="truncate text-xs font-semibold text-[#0F172A]">
                  {currentUser.fullName}
                </div>
                <div className="truncate text-[11px] text-[#64748B]">{currentUser.email}</div>
                <div className="mt-0.5 text-[10px] font-medium text-[#3730A3]">
                  {currentUser.role}
                  {isSuperAdminOwner ? ' (Permanent Owner)' : ''}
                </div>
              </div>
              <div className="space-y-0.5 pt-1">
                <button
                  type="button"
                  onClick={() => go('profile-settings')}
                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <User className="h-3.5 w-3.5 text-[#64748B]" />
                  My Profile
                </button>
                <button
                  type="button"
                  onClick={() => go('workspace-settings')}
                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <Settings className="h-3.5 w-3.5 text-[#64748B]" />
                  Workspace Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    enterClientPortal(activeClient.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs font-medium text-[#3730A3] hover:bg-[#F8FAFC]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Client Portal Preview
                </button>
                <div className="my-1 h-px bg-[#E2E8F0]" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onMouseEnter={(e) =>
              showFloatingTip(e, `${currentUser.fullName} • ${currentUser.email}`, isCollapsed)
            }
            onMouseLeave={() => setHoveredTip(null)}
            onClick={() => setProfileMenuOpen((o) => !o)}
            className={`flex w-full items-center rounded-[6px] transition-colors hover:bg-[#EEF2FF]/70 ${
              isCollapsed ? 'justify-center p-1' : 'justify-between gap-2 px-1.5 py-1 text-left'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <UserAvatar
                fullName={currentUser.fullName}
                avatarUrl={currentUser.avatarUrl}
                size="sm"
              />
              {!isCollapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-medium leading-tight text-[#0F172A]">
                    {currentUser.fullName}
                  </div>
                  <div className="truncate text-[10px] leading-tight text-[#64748B]">
                    {currentUser.email}
                  </div>
                </div>
              )}
            </div>
            {!isCollapsed && <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      {/* Desktop Sidebar (Full 236px or Collapsed 64px with Smooth Animation) */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${
          collapsed ? 'w-[64px]' : 'w-[236px]'
        }`}
      >
        <SidebarBody isCollapsed={collapsed} allowExpandToggle />
      </aside>

      {/* Tablet Sidebar (Always Compact 64px Icon Rail with Hover Tooltips) */}
      <aside className="hidden w-[64px] shrink-0 md:block lg:hidden">
        <SidebarBody isCollapsed allowExpandToggle={false} />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-[228px] max-w-[85vw] shadow-xl">
            <SidebarBody isCollapsed={false} allowExpandToggle={false} />
          </aside>
        </div>
      )}

      {/* Unclipped Floating Tooltip for Collapsed / Tablet Mode */}
      {hoveredTip && (
        <div
          style={{ top: hoveredTip.top, left: hoveredTip.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-[5px] bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md"
        >
          {hoveredTip.label}
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Enterprise Header */}
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[6px] border border-[#E2E8F0] p-1.5 text-[#64748B] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                <span className="truncate font-medium text-[#0F172A]">
                  {activeClient.businessName}
                </span>
                <span>/</span>
                <span className="truncate text-[#3730A3]">{activeLabel}</span>
              </div>
            </div>
          </div>

          {/* Global Workspace Search */}
          <div className="relative hidden max-w-xs flex-1 md:block lg:max-w-sm">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search clients, projects, tasks, posts..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
            {globalQuery.trim().length > 0 && (
              <div className="lux-card absolute right-0 left-0 z-50 mt-1 p-1.5 shadow-lg">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#64748B]">No matching items found.</div>
                ) : (
                  searchResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        setActiveClientId(hit.clientId);
                        go(hit.nav);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs hover:bg-[#F8FAFC]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#0F172A]">{hit.title}</div>
                        <div className="truncate text-[10.5px] text-[#64748B]">{hit.sub}</div>
                      </div>
                      <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">
                        {hit.kind}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] font-medium text-[#64748B] xl:inline">
              {formattedDate}
            </span>
            <span className="hidden rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10.5px] font-medium text-[#64748B] sm:inline-flex">
              {userExperience === 'owner-admin' ? 'Agency Owner' : 'Employee'}
            </span>
            <NotificationBellDrawer onNavigate={go} />
            <button
              type="button"
              onClick={() => enterClientPortal(activeClient.id)}
              className="lux-btn-secondary hidden items-center gap-1.5 px-2.5 py-1.5 text-xs sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#3730A3]" />
              Client Portal
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              title="Toggle Light / Dark Mode"
              className="rounded-[6px] border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
            >
              {themeMode === 'light' ? (
                <Moon className="h-3.5 w-3.5 stroke-[1.6]" />
              ) : (
                <Sun className="h-3.5 w-3.5 stroke-[1.6] text-[#3730A3]" />
              )}
            </button>
            {currentUser.permissions.createPosts && (
              <button
                type="button"
                onClick={onQuickCreatePost}
                className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Post</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-between overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          <footer className="mx-auto mt-8 flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-[11px] text-[#64748B]">
            <div className="flex items-center gap-2">
              <span className="font-display font-semibold tracking-[0.14em] text-[#0F172A]">
                ZENVIO
              </span>
              <span>•</span>
              <span>One Platform. Total Control.</span>
            </div>
            <span>Your All-in-One Agency Management &amp; Social Media Workspace.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
