import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  PlusSquare,
  Sparkles,
  Share2,
  Hash,
  BarChart3,
  FolderOpen,
  Users,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  Plus,
  CheckCheck,
  ChevronsUpDown,
  Clock3,
  LayoutGrid,
  Megaphone,
  Inbox,
  Radio,
  Compass,
  Zap,
  FileBarChart,
  Check,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  UserCheck,
  User,
  Plug,
  CheckSquare,
  LifeBuoy,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { UserAvatar } from './UserAvatar';
import type { AuthState, NavSection, NotificationItem, Post } from '../types';

interface LayoutProps {
  auth: AuthState;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickCreate: () => void;
  onLogout: () => void;
  onAuthChanged: (nextAuth: AuthState) => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{
  id: string;
  title: string;
  items: NavItem[];
}> = [
  {
    id: 'workspace',
    title: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
      { id: 'scheduling', label: 'Publishing Queue', icon: Clock3 },
      { id: 'create-post', label: 'Post Composer', icon: PlusSquare },
    ],
  },
  {
    id: 'content-studio',
    title: 'CONTENT STUDIO',
    items: [
      { id: 'ai-generator', label: 'AI Content Studio', icon: Sparkles },
      { id: 'strategy', label: 'Content Strategy', icon: Compass },
      { id: 'media', label: 'Media Library', icon: FolderOpen },
      { id: 'hashtags', label: 'Hashtags & Categories', icon: Hash },
      { id: 'ig-grid', label: 'Instagram Grid Planner', icon: LayoutGrid },
    ],
  },
  {
    id: 'social',
    title: 'SOCIAL MANAGEMENT',
    items: [
      { id: 'social-accounts', label: 'Social Accounts', icon: Share2 },
      { id: 'inbox', label: 'Unified Inbox', icon: Inbox },
      { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
    ],
  },
  {
    id: 'analytics',
    title: 'ANALYTICS',
    items: [
      { id: 'analytics', label: 'Performance Overview', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: FileBarChart },
      { id: 'listening', label: 'Social Listening', icon: Radio },
    ],
  },
  {
    id: 'team-automation',
    title: 'TEAM & AUTOMATION',
    items: [
      { id: 'team', label: 'Team Management', icon: Users },
      { id: 'approvals', label: 'Approval Center', icon: CheckSquare },
      { id: 'automations', label: 'Automation Center', icon: Zap },
    ],
  },
  {
    id: 'settings',
    title: 'SETTINGS',
    items: [
      { id: 'settings', label: 'Workspace Settings', icon: Settings },
      { id: 'profile-settings', label: 'Profile Settings', icon: User },
      { id: 'integrations-settings', label: 'Integrations', icon: Plug },
    ],
  },
];

interface ActiveSupportSession {
  id: string;
  requested_by_name: string;
  reason: string;
  expires_at: number;
  status: string;
}

export function Layout({
  auth,
  activeSection,
  onNavigate,
  onQuickCreate,
  onLogout,
  onAuthChanged,
  themeMode,
  onToggleTheme,
  notifications,
  onMarkAllRead,
  notify,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sf_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    workspace: true,
    'content-studio': true,
    social: true,
    analytics: true,
    'team-automation': true,
    settings: false,
  });

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsIndustry, setNewWsIndustry] = useState('Brand & Marketing');
  const [switchingWs, setSwitchingWs] = useState(false);

  // Header Global Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchablePosts, setSearchablePosts] = useState<Post[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Active customer-authorized support session banner
  const [activeSupport, setActiveSupport] = useState<ActiveSupportSession | null>(null);
  const [pendingSupportCount, setPendingSupportCount] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem('sf_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  // Auto-open the nav group containing the active route
  useEffect(() => {
    const ownerGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeSection));
    if (ownerGroup) {
      setOpenGroups((prev) => ({ ...prev, [ownerGroup.id]: true }));
    }
  }, [activeSection]);

  // Cmd+K shortcut for global search
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setWsDropdownOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load lightweight search index + check active support access banner
  useEffect(() => {
    apiRequest<{ posts: Post[] }>('/api/posts')
      .then((res) => setSearchablePosts(res.posts.slice(0, 40)))
      .catch(() => {});
    apiRequest<{ sessions: ActiveSupportSession[] }>('/api/support/access-requests')
      .then((res) => {
        const active = res.sessions.find((s) => s.status === 'active') || null;
        const pending = res.sessions.filter((s) => s.status === 'pending_customer').length;
        setActiveSupport(active);
        setPendingSupportCount(pending);
      })
      .catch(() => {});
  }, [auth.workspace.id, activeSection]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const { activeGroupTitle, activeLabel } = useMemo(() => {
    if (activeSection === 'support') {
      return { activeGroupTitle: 'SUPPORT', activeLabel: 'Support Center' };
    }
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.id === activeSection);
      if (found) return { activeGroupTitle: g.title, activeLabel: found.label };
    }
    return { activeGroupTitle: 'WORKSPACE', activeLabel: 'Dashboard' };
  }, [activeSection]);

  const searchResults = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const allNav = [
      ...NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title }))),
      { id: 'support' as NavSection, label: 'Support Center', icon: LifeBuoy, group: 'SUPPORT' },
    ];
    const navMatches = allNav
      .filter((item) => !q || item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q))
      .slice(0, q ? 5 : 4);
    const postMatches = q
      ? searchablePosts
          .filter(
            (p) =>
              p.title.toLowerCase().includes(q) ||
              p.platform.toLowerCase().includes(q) ||
              p.status.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    return { navMatches, postMatches };
  }, [searchQuery, searchablePosts]);

  async function handleSwitchWorkspace(workspaceId: string) {
    if (workspaceId === auth.workspace.id) {
      setWsDropdownOpen(false);
      return;
    }
    setSwitchingWs(true);
    try {
      const next = await apiRequest<AuthState>('/api/auth/switch-workspace', {
        method: 'POST',
        body: JSON.stringify({ workspaceId }),
      });
      onAuthChanged(next);
      setWsDropdownOpen(false);
      notify('success', `Switched to ${next.workspace.name}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to switch workspace.');
    } finally {
      setSwitchingWs(false);
    }
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setSwitchingWs(true);
    try {
      const next = await apiRequest<AuthState>('/api/auth/workspaces', {
        method: 'POST',
        body: JSON.stringify({
          name: newWsName.trim(),
          industry: newWsIndustry.trim() || 'Brand & Marketing',
        }),
      });
      onAuthChanged(next);
      setNewWsName('');
      setNewWsModalOpen(false);
      setWsDropdownOpen(false);
      notify('success', `Created workspace "${next.workspace.name}"`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create workspace.');
    } finally {
      setSwitchingWs(false);
    }
  }

  async function handleRevokeSupportSession(id: string) {
    try {
      await apiRequest(`/api/support/access-requests/${id}/revoke`, { method: 'POST' });
      setActiveSupport(null);
      notify('info', 'Authorized support access has been revoked.');
    } catch {
      notify('error', 'Failed to revoke support access.');
    }
  }

  const SidebarContent = ({ collapsed }: { collapsed: boolean }) => (
    <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white">
      {/* Brand Header + Collapse Toggle */}
      <div
        className={`flex h-[60px] shrink-0 items-center border-b border-[#E2E8F0] ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!collapsed ? (
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#3730A3]">
              <Sparkles className="h-3.5 w-3.5 stroke-[1.75]" />
            </div>
            <div>
              <div className="font-display text-[14px] font-bold tracking-[0.14em] text-[#0F172A]">
                ZENVIO
              </div>
              <div className="text-[10px] font-medium text-[#64748B]">One Platform. Total Control.</div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#3730A3]"
          >
            <Sparkles className="h-4 w-4 stroke-[1.75]" />
          </button>
        )}

        <div className="flex items-center gap-1">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              title="Collapse sidebar"
              className="hidden rounded-[7px] p-1.5 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] lg:inline-flex"
            >
              <PanelLeftClose className="h-4 w-4 stroke-[1.6]" />
            </button>
          )}
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-[7px] p-1.5 text-[#64748B] hover:bg-[#F8FAFC] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Workspace Switcher */}
      <div className={`relative shrink-0 border-b border-[#E2E8F0] ${collapsed ? 'p-2' : 'px-3 py-2.5'}`}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title={`Workspace: ${auth.workspace.name} (Click to expand)`}
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#0F172A] hover:border-[#3730A3]"
            >
              {auth.workspace.name.slice(0, 2).toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expand sidebar"
              className="hidden rounded-[7px] p-1 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] lg:inline-flex"
            >
              <PanelLeftOpen className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setWsDropdownOpen((o) => !o)}
              className="flex w-full items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
            >
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                  {auth.workspace.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#64748B]">
                  <span className="font-medium text-[#3730A3]">{auth.role}</span>
                  <span>•</span>
                  <span className="truncate">{auth.workspace.plan_tier || 'Starter'}</span>
                </div>
              </div>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
            </button>

            {wsDropdownOpen && (
              <div className="lux-card absolute right-3 left-3 z-50 mt-1.5 p-2 shadow-lg">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Workspaces ({auth.workspaces?.length || 1})
                </div>
                <div className="max-h-48 space-y-1 overflow-y-auto py-1">
                  {(auth.workspaces || [auth.workspace]).map((ws) => {
                    const active = ws.id === auth.workspace.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        disabled={switchingWs}
                        onClick={() => handleSwitchWorkspace(ws.id)}
                        className={`flex w-full items-center justify-between rounded-[7px] px-2.5 py-1.5 text-left text-xs transition ${
                          active
                            ? 'bg-[#F1F5F9]/80 font-semibold text-[#0F172A]'
                            : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{ws.name}</div>
                          <div className="truncate text-[10px] text-[#64748B]">{ws.industry}</div>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 border-t border-[#E2E8F0] pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWsDropdownOpen(false);
                      setNewWsModalOpen(true);
                    }}
                    className="flex w-full items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-xs font-semibold text-[#3730A3] hover:bg-[#F8FAFC]"
                  >
                    <Plus className="h-3.5 w-3.5" /> New Brand Workspace
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Independent Scrollable Collapsible Navigation */}
      <nav className={`flex-1 space-y-3 overflow-y-auto py-3 ${collapsed ? 'px-2' : 'px-3'}`}>
        {NAV_GROUPS.map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          return (
            <div key={group.id}>
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                  }
                  className="mb-1 flex w-full items-center justify-between px-2 py-1 text-[10px] font-semibold tracking-[0.07em] text-[#64748B] transition hover:text-[#0F172A]"
                >
                  <span>{group.title}</span>
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 opacity-70" />
                  ) : (
                    <ChevronRight className="h-3 w-3 opacity-70" />
                  )}
                </button>
              ) : (
                <div className="my-1.5 h-px bg-[#E2E8F0]" />
              )}

              {(collapsed || isOpen) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={collapsed ? item.label : undefined}
                        onClick={() => {
                          onNavigate(item.id);
                          setMobileOpen(false);
                        }}
                        className={`group relative flex w-full items-center rounded-[8px] transition-colors ${
                          collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-2.5 py-1.5 text-[12.5px]'
                        } ${
                          isActive
                            ? 'bg-[#F1F5F9]/85 font-semibold text-[#0F172A]'
                            : 'font-medium text-[#0F172A]/80 hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 stroke-[1.6] ${
                            isActive ? 'text-[#3730A3]' : 'text-[#64748B] group-hover:text-[#0F172A]'
                          }`}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {collapsed && (
                          <span className="pointer-events-none absolute left-full z-50 ml-2 hidden rounded-[6px] bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md group-hover:block">
                            {item.label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Support Link + Profile Footer */}
      <div className={`shrink-0 border-t border-[#E2E8F0] ${collapsed ? 'space-y-2 p-2' : 'space-y-2 p-3'}`}>
        <button
          type="button"
          title={collapsed ? 'Support Center' : undefined}
          onClick={() => {
            onNavigate('support');
            setMobileOpen(false);
          }}
          className={`group relative flex w-full items-center rounded-[8px] border transition ${
            collapsed ? 'justify-center p-2' : 'justify-between px-2.5 py-1.5 text-xs'
          } ${
            activeSection === 'support'
              ? 'border-[#3730A3]/50 bg-[#F1F5F9]/70 font-semibold text-[#0F172A]'
              : 'border-[#E2E8F0] bg-[#F8FAFC] font-medium text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <span className="flex items-center gap-2">
            <LifeBuoy
              className={`h-4 w-4 shrink-0 stroke-[1.6] ${
                activeSection === 'support' ? 'text-[#3730A3]' : 'text-[#64748B]'
              }`}
            />
            {!collapsed && <span>Support Center</span>}
          </span>
          {!collapsed && pendingSupportCount > 0 && (
            <span className="rounded-full bg-[#3730A3] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {pendingSupportCount}
            </span>
          )}
          {collapsed && (
            <span className="pointer-events-none absolute left-full z-50 ml-2 hidden rounded-[6px] bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md group-hover:block">
              Support Center
            </span>
          )}
        </button>

        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate('profile-settings')}
              title={`${auth.user.full_name} (${auth.user.email})`}
            >
              <UserAvatar fullName={auth.user.full_name} avatarUrl={auth.user.avatar_url} size="sm" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
              className="rounded-[7px] p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#B91C1C]"
            >
              <LogOut className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2">
            <button
              type="button"
              onClick={() => {
                onNavigate('profile-settings');
                setMobileOpen(false);
              }}
              title="Open Profile Settings"
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <UserAvatar fullName={auth.user.full_name} avatarUrl={auth.user.avatar_url} />
              <div className="min-w-0">
                <div className="truncate text-[12px] font-semibold text-[#0F172A]">
                  {auth.user.full_name}
                </div>
                <div className="truncate text-[10.5px] text-[#64748B]">{auth.user.email}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
              className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9]/60 hover:text-[#B91C1C]"
            >
              <LogOut className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <SidebarContent collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">
            <SidebarContent collapsed={false} />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Consistent Enterprise Header */}
        <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-[8px] border border-[#E2E8F0] p-1.5 text-[#64748B] hover:bg-[#F8FAFC] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="hidden items-center gap-1.5 text-[11px] text-[#64748B] sm:flex">
                <span className="truncate font-medium text-[#0F172A]">{auth.workspace.name}</span>
                <span>/</span>
                <span className="uppercase tracking-wider">{activeGroupTitle}</span>
                <span>/</span>
                <span className="truncate text-[#3730A3]">{activeLabel}</span>
              </div>
              <h1 className="truncate font-display text-[15px] font-semibold text-[#0F172A]">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search pages or posts (Ctrl+K)"
                className="lux-input h-8 w-56 pr-3 pl-8 text-xs lg:w-64"
              />
              {searchOpen && (
                <div className="lux-card absolute right-0 z-50 mt-1.5 w-80 p-2 shadow-xl">
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <span>Quick Jump</span>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      className="text-[#64748B] hover:text-[#0F172A]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {searchResults.navMatches.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onNavigate(item.id);
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center justify-between rounded-[7px] px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                        >
                          <span className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 text-[#3730A3]" />
                            {item.label}
                          </span>
                          <span className="text-[10px] text-[#64748B]">{item.group}</span>
                        </button>
                      );
                    })}
                  </div>
                  {searchResults.postMatches.length > 0 && (
                    <>
                      <div className="mt-1.5 border-t border-[#E2E8F0] px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Posts
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.postMatches.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              onNavigate('calendar');
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between rounded-[7px] px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                          >
                            <span className="truncate">{p.title}</span>
                            <span className="ml-2 shrink-0 text-[10px] text-[#64748B]">
                              {p.platform}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Luxury mode`}
              className="rounded-[8px] border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              {themeMode === 'light' ? (
                <Moon className="h-4 w-4 stroke-[1.6]" />
              ) : (
                <Sun className="h-4 w-4 stroke-[1.6] text-[#3730A3]" />
              )}
            </button>

            {auth.permissions.createPosts && (
              <button
                onClick={onQuickCreate}
                className="lux-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2]" />
                <span className="hidden sm:inline">Quick Create Post</span>
                <span className="sm:hidden">New</span>
              </button>
            )}

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="relative rounded-[8px] border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4 stroke-[1.6]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#3730A3] text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="lux-card absolute right-0 z-40 mt-2 w-80 p-3 shadow-lg">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Notifications
                    </span>
                    <button
                      onClick={onMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#3730A3] hover:text-[#312E81]"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-[8px] border p-2.5 text-xs ${
                            n.is_read
                              ? 'border-transparent bg-[#F8FAFC] text-[#64748B]'
                              : 'border-[#3730A3]/30 bg-[#F8FAFC] text-[#0F172A]'
                          }`}
                        >
                          <div className="font-semibold">{n.title}</div>
                          <div className="mt-0.5 text-[#64748B]">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Open profile menu"
                className="flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-white py-1 pr-2 pl-1.5 text-left transition hover:bg-[#F8FAFC]"
              >
                <UserAvatar
                  fullName={auth.user.full_name}
                  avatarUrl={auth.user.avatar_url}
                  size="sm"
                />
                <span className="hidden max-w-[110px] truncate text-xs font-semibold text-[#0F172A] xl:inline">
                  {auth.user.full_name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
              </button>

              {profileMenuOpen && (
                <div className="lux-card absolute right-0 z-40 mt-2 w-64 p-2 shadow-lg">
                  <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-2.5 py-2">
                    <UserAvatar fullName={auth.user.full_name} avatarUrl={auth.user.avatar_url} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-[#0F172A]">
                        {auth.user.full_name}
                      </div>
                      <div className="truncate text-[11px] text-[#64748B]">{auth.user.email}</div>
                      <div className="mt-1 inline-flex items-center gap-1 rounded bg-[#F1F5F9]/70 px-1.5 py-0.5 text-[10px] font-medium text-[#0F172A]">
                        {auth.user.email_verified ? (
                          <>
                            <ShieldCheck className="h-3 w-3 text-[#15803D]" /> Verified Account
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3 w-3 text-[#3730A3]" /> {auth.role}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('profile-settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <User className="h-3.5 w-3.5 text-[#64748B]" />
                      Account Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('support');
                      }}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <LifeBuoy className="h-3.5 w-3.5 text-[#64748B]" />
                      Support Center
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-[#B91C1C] hover:bg-[#B91C1C]/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Visible Customer-Authorized Support Session Banner */}
        {activeSupport && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B45309]/40 bg-[#FDF7EC] px-4 py-2 text-xs text-[#0F172A] sm:px-6">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#3730A3]" />
              <span>
                <strong>Customer-Authorized Support Access Active:</strong>{' '}
                {activeSupport.requested_by_name} ({activeSupport.reason}) • Expires{' '}
                {new Date(activeSupport.expires_at).toLocaleTimeString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleRevokeSupportSession(activeSupport.id)}
              className="rounded-[7px] border border-[#B91C1C]/50 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10"
            >
              Revoke Access Now
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>

      {/* New Client Brand Workspace Modal */}
      {newWsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={handleCreateWorkspace} className="lux-card w-full max-w-md space-y-4 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Create Brand Workspace
              </h3>
              <button
                type="button"
                onClick={() => setNewWsModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Each workspace maintains isolated social accounts, calendars, posts, media assets,
              analytics, and team permissions.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Brand Name</label>
              <input
                type="text"
                required
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="e.g., Studio Editorial"
                className="lux-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Industry</label>
              <input
                type="text"
                value={newWsIndustry}
                onChange={(e) => setNewWsIndustry(e.target.value)}
                placeholder="e.g., SaaS & Technology"
                className="lux-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewWsModalOpen(false)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={switchingWs}
                className="lux-btn-primary px-4 py-2 text-xs"
              >
                {switchingWs ? 'Creating...' : 'Create & Switch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
