import { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Building2,
  CalendarDays,
  FolderOpen,
  MessageSquare,
  User,
  Menu,
  X,
  LogOut,
  Plus,
  Search,
  Sun,
  Moon,
  ChevronsUpDown,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { UserAvatar } from '../../components/UserAvatar';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { NotificationBellDrawer } from '../../components/NotificationDrawer';
import type { AgencyNavId } from '../../types/agency';

interface EmployeeWorkspaceShellProps {
  activeNav: AgencyNavId;
  onNavigate: (nav: AgencyNavId) => void;
  onQuickCreatePost: () => void;
  onLogout: () => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const EMPLOYEE_NAV_ITEMS: Array<{
  id: AgencyNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: keyof import('../../types/agency').AgencyPermissions;
}> = [
  { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
  { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'clients', label: 'My Clients', icon: Building2, permission: 'viewClients' },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'media', label: 'Media Library', icon: FolderOpen, permission: 'manageMedia' },
  {
    id: 'communication',
    label: 'Team Communication',
    icon: MessageSquare,
    permission: 'useCommunicationHub',
  },
  { id: 'profile-settings', label: 'My Profile', icon: User },
];

export function EmployeeWorkspaceShell({
  activeNav,
  onNavigate,
  onQuickCreatePost,
  onLogout,
  themeMode,
  onToggleTheme,
  children,
}: EmployeeWorkspaceShellProps) {
  const {
    currentUser,
    accessibleClients,
    activeClient,
    setActiveClientId,
    state,
  } = useAgency();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [clientDropOpen, setClientDropOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  const visibleNavItems = useMemo(
    () =>
      EMPLOYEE_NAV_ITEMS.filter(
        (item) => !item.permission || Boolean(currentUser.permissions[item.permission])
      ),
    [currentUser.permissions]
  );

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const activeLabel =
    visibleNavItems.find((i) => i.id === activeNav)?.label ||
    (activeNav === 'posts'
      ? 'Post Composer'
      : activeNav === 'ai-studio'
        ? 'Content Studio'
        : 'My Dashboard');

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const allowed = new Set(accessibleClients.map((c) => c.id));
    const hits: Array<{
      id: string;
      kind: 'Client' | 'Project' | 'Task';
      title: string;
      sub: string;
      nav: AgencyNavId;
      clientId: string;
    }> = [];

    accessibleClients.forEach((c) => {
      if (c.businessName.toLowerCase().includes(q)) {
        hits.push({
          id: c.id,
          kind: 'Client',
          title: c.businessName,
          sub: c.industry,
          nav: 'clients',
          clientId: c.id,
        });
      }
    });
    state.projects.forEach((p) => {
      if (
        allowed.has(p.clientId) &&
        p.assignedMemberIds.includes(currentUser.id) &&
        p.name.toLowerCase().includes(q)
      ) {
        hits.push({
          id: p.id,
          kind: 'Project',
          title: p.name,
          sub: p.status,
          nav: 'projects',
          clientId: p.clientId,
        });
      }
    });
    state.tasks.forEach((t) => {
      if (
        allowed.has(t.clientId) &&
        (t.assignedMemberId === currentUser.id || currentUser.role === 'Account Manager') &&
        t.title.toLowerCase().includes(q)
      ) {
        hits.push({
          id: t.id,
          kind: 'Task',
          title: t.title,
          sub: `Due ${t.dueDate}`,
          nav: 'tasks',
          clientId: t.clientId,
        });
      }
    });
    return hits.slice(0, 6);
  }, [globalQuery, accessibleClients, state.projects, state.tasks, currentUser.id, currentUser.role]);

  const SidebarBody = ({ isCollapsed }: { isCollapsed: boolean }) => (
    <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white">
      <div className="shrink-0 border-b border-[#E2E8F0]">
        <div
          className={`flex h-[56px] items-center ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2">
            <ZenvioLogo size="sm" collapsed />
            {!isCollapsed && (
              <div>
                <span className="font-display block text-[14px] font-semibold tracking-[0.14em] text-[#0F172A]">
                  ZENVIO
                </span>
                <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#3730A3]">
                  Employee Workspace
                </span>
              </div>
            )}
          </div>
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden rounded-[5px] p-1 text-[#64748B] hover:bg-[#F8FAFC] lg:inline-flex"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4 stroke-[1.6]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-[5px] p-1 text-[#64748B] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={`relative pb-3 ${isCollapsed ? 'px-2' : 'px-3'}`}>
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title={`Assigned Client: ${activeClient.businessName}`}
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
            >
              <PanelLeftOpen className="h-4 w-4 text-[#64748B]" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setClientDropOpen((o) => !o)}
                className="flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left transition hover:border-[#D4CFC5]"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                    Assigned Client ({accessibleClients.length})
                  </div>
                  <div className="truncate text-xs font-semibold text-[#0F172A]">
                    {activeClient.businessName}
                  </div>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
              </button>

              {clientDropOpen && (
                <div className="lux-card absolute right-0 left-0 z-50 mt-1.5 p-1.5 shadow-lg">
                  <div className="max-h-44 space-y-0.5 overflow-y-auto">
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
                          className={`flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-xs ${
                            active
                              ? 'bg-[#F1F5F9] font-medium text-[#0F172A]'
                              : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="truncate">{c.businessName}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <nav className={`flex-1 space-y-1 overflow-y-auto py-3 ${isCollapsed ? 'px-2' : 'px-2.5'}`}>
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeNav === item.id ||
            (item.id === 'calendar' && (activeNav === 'posts' || activeNav === 'ai-studio'));
          return (
            <button
              key={item.id}
              type="button"
              title={isCollapsed ? item.label : undefined}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`group relative flex w-full items-center rounded-[6px] transition-colors ${
                isCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2 text-[12.5px]'
              } ${
                isActive
                  ? 'bg-[#F1F5F9] font-medium text-[#0F172A]'
                  : 'font-normal text-[#666666] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <Icon
                className={`h-[15px] w-[15px] shrink-0 stroke-[1.6] ${
                  isActive ? 'text-[#3730A3]' : 'text-[#64748B] group-hover:text-[#0F172A]'
                }`}
              />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
              {isCollapsed && (
                <span className="pointer-events-none absolute left-full z-50 ml-2.5 hidden rounded-[5px] bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md group-hover:block">
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className={`shrink-0 border-t border-[#E2E8F0] ${isCollapsed ? 'p-2' : 'p-3'}`}>
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
          <UserAvatar fullName={currentUser.fullName} avatarUrl={currentUser.avatarUrl} size="sm" />
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium text-[#0F172A]">
                {currentUser.fullName}
              </div>
              <div className="truncate text-[10.5px] text-[#64748B]">{currentUser.role}</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Logout"
          className={`mt-2.5 flex w-full items-center rounded-[6px] border border-[#E2E8F0] py-1.5 text-xs font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2] ${
            isCollapsed ? 'justify-center px-2' : 'justify-center gap-1.5 px-3'
          }`}
        >
          <LogOut className="h-3.5 w-3.5" />
          {!isCollapsed && 'Logout'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      <aside
        className={`hidden shrink-0 transition-[width] duration-150 lg:block ${
          collapsed ? 'w-[64px]' : 'w-[232px]'
        }`}
      >
        <SidebarBody isCollapsed={collapsed} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-[236px] max-w-[85vw]">
            <SidebarBody isCollapsed={false} />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[6px] border border-[#E2E8F0] p-1.5 text-[#64748B] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
              <span className="truncate font-medium text-[#0F172A]">{activeClient.businessName}</span>
              <span>/</span>
              <span className="truncate text-[#3730A3]">{activeLabel}</span>
            </div>
          </div>

          <div className="relative hidden max-w-xs flex-1 md:block">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search my tasks, projects, clients..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
            {globalQuery.trim().length > 0 && (
              <div className="lux-card absolute right-0 left-0 z-50 mt-1 p-1.5 shadow-lg">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#64748B]">No assigned matches found.</div>
                ) : (
                  searchResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        setActiveClientId(hit.clientId);
                        onNavigate(hit.nav);
                        setGlobalQuery('');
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
              {currentUser.role}
            </span>
            <NotificationBellDrawer onNavigate={onNavigate} />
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
              <span>Employee Execution Workspace</span>
            </div>
            <span>Scoped strictly to your assigned client workspaces and deliverables.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
