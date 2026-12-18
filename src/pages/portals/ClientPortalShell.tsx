import { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  CalendarDays,
  FileCheck2,
  FolderOpen,
  BarChart3,
  MessageSquare,
  LifeBuoy,
  LogOut,
  CheckCircle2,
  RotateCcw,
  XCircle,
  Send,
  Upload,
  Download,
  ArrowLeft,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { UserAvatar } from '../../components/UserAvatar';
import { EmptyState, PageHeader, StatusBadge } from '../../components/ui/DesignSystem';

export type ClientPortalTab =
  | 'overview'
  | 'projects'
  | 'calendar'
  | 'approvals'
  | 'files'
  | 'reports'
  | 'messages'
  | 'support';

const CLIENT_SIDEBAR_ITEMS: Array<{
  id: ClientPortalTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'approvals', label: 'Pending Approvals', icon: FileCheck2 },
  { id: 'files', label: 'Files & Documents', icon: FolderOpen },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'support', label: 'Support', icon: LifeBuoy },
];

export function ClientPortalShell({
  initialTab = 'overview',
  onLogout,
  themeMode,
  onToggleTheme,
  notify,
}: {
  initialTab?: ClientPortalTab;
  onLogout: () => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    activeClient,
    activeClientProjects,
    activeClientPosts,
    activeClientMedia,
    activeClientThreads,
    activeClientInvoices,
    getAnalyticsForClient,
    reviewPost,
    addPostComment,
    uploadMediaFile,
    sendThreadMessage,
    createThread,
    submitClientSupportTicket,
    exitClientPortal,
  } = useAgency();

  const [tab, setTab] = useState<ClientPortalTab>(initialTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [approvalComments, setApprovalComments] = useState<Record<string, string>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [newMessageSubject, setNewMessageSubject] = useState('');
  const [newMessageBody, setNewMessageBody] = useState('');
  const [supportSubject, setSupportSubject] = useState('');

  const isPreviewMode =
    currentUser.role !== 'Client' && currentUser.role !== 'Client Viewer';

  const pendingApprovals = useMemo(
    () =>
      activeClientPosts.filter(
        (p) => p.status === 'Pending Approval' || p.status === 'Changes Requested'
      ),
    [activeClientPosts]
  );

  const scheduledOrPublished = useMemo(
    () =>
      activeClientPosts
        .filter((p) => p.status === 'Scheduled' || p.status === 'Approved' || p.status === 'Published')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [activeClientPosts]
  );

  const clientVisibleThreads = useMemo(
    () => activeClientThreads.filter((t) => t.channelType === 'Client Thread'),
    [activeClientThreads]
  );

  const clientTickets = useMemo(
    () =>
      state.platformTickets.filter(
        (t) =>
          t.requesterEmail.toLowerCase() === currentUser.email.toLowerCase() ||
          t.requesterEmail.toLowerCase() === activeClient.email.toLowerCase()
      ),
    [state.platformTickets, activeClient.email, currentUser.email]
  );

  const analytics = getAnalyticsForClient(activeClient.id);
  const accountManager =
    state.team.find((m) =>
      activeClient.assignedMemberIds.includes(m.id) && m.role === 'Account Manager'
    ) || state.team[0];

  function selectTab(next: ClientPortalTab) {
    setTab(next);
    setMobileOpen(false);
    const targetPath = next === 'overview' ? '/client/dashboard' : `/client/${next}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }

  async function handleClientAssetUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadMediaFile(activeClient.id, file, 'Client Uploads');
      notify('success', `Uploaded "${file.name}" to ${activeClient.businessName} files.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      e.target.value = '';
    }
  }

  function downloadClientCsv() {
    const csv = [
      `Client,${activeClient.businessName}`,
      `Posts Published (Sample),${analytics.postsPublished}`,
      `Total Reach (Sample),${analytics.totalReach}`,
      `Engagement (Sample),${analytics.engagement}`,
      `Follower Growth (Sample),${analytics.followerGrowth}`,
      `Monthly Completion,${analytics.monthlyCompletionPct}%`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.businessName.toLowerCase().replace(/\s+/g, '-')}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('info', 'Downloaded sample client performance CSV.');
  }

  const SidebarBody = () => (
    <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white">
      <div className="shrink-0 border-b border-[#E2E8F0] px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ZenvioLogo size="sm" collapsed />
            <div>
              <span className="font-display block text-[14px] font-semibold tracking-[0.14em] text-[#0F172A]">
                ZENVIO
              </span>
              <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#3730A3]">
                Client Portal
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-[5px] p-1 text-[#64748B] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
            Client Workspace
          </div>
          <div className="truncate text-xs font-semibold text-[#0F172A]">
            {activeClient.businessName}
          </div>
          <div className="truncate text-[10.5px] text-[#64748B]">{activeClient.industry}</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {CLIENT_SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-[12.5px] transition-colors ${
                active
                  ? 'bg-[#F1F5F9] font-medium text-[#0F172A]'
                  : 'font-normal text-[#666666] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-[15px] w-[15px] stroke-[1.6] ${
                    active ? 'text-[#3730A3]' : 'text-[#64748B]'
                  }`}
                />
                {item.label}
              </span>
              {item.id === 'approvals' && pendingApprovals.length > 0 && (
                <span className="rounded-full bg-[#3730A3] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  {pendingApprovals.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-[#E2E8F0] p-3">
        {isPreviewMode && (
          <button
            type="button"
            onClick={exitClientPortal}
            className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#3730A3]/40 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#3730A3]" />
            Back to Agency View
          </button>
        )}
        <div className="flex items-center gap-2.5">
          <UserAvatar fullName={currentUser.fullName} avatarUrl={currentUser.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium text-[#0F172A]">
              {currentUser.fullName}
            </div>
            <div className="truncate text-[10.5px] text-[#64748B]">{currentUser.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#E2E8F0] py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
        >
          <LogOut className="h-3.5 w-3.5" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      <aside className="hidden w-[232px] shrink-0 lg:block">
        <SidebarBody />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-[236px] max-w-[85vw]">
            <SidebarBody />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[6px] border border-[#E2E8F0] p-1.5 text-[#64748B] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs text-[#64748B]">
              <span className="font-semibold text-[#0F172A]">{activeClient.businessName}</span>
              <span className="mx-1.5">/</span>
              <span className="text-[#3730A3]">
                {CLIENT_SIDEBAR_ITEMS.find((i) => i.id === tab)?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {accountManager && (
              <span className="hidden rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] text-[#64748B] sm:inline-flex">
                Account Lead: <strong className="ml-1 text-[#0F172A]">{accountManager.fullName}</strong>
              </span>
            )}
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
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-between overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1320px] space-y-5">
            {tab === 'overview' && (
              <div className="space-y-5">
                <PageHeader
                  meta={`Dedicated Client Workspace • ${activeClient.crmStage}`}
                  title={`Welcome, ${activeClient.contactPerson || activeClient.businessName}`}
                  subtitle="Review submitted social deliverables, track project milestones, access shared files, and message your agency team."
                  actions={
                    pendingApprovals.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => selectTab('approvals')}
                        className="lux-btn-primary text-xs"
                      >
                        Review {pendingApprovals.length} Pending Approval
                        {pendingApprovals.length === 1 ? '' : 's'}
                      </button>
                    ) : undefined
                  }
                />

                <div className="lux-card grid grid-cols-2 divide-y divide-[#E2E8F0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  {[
                    { label: 'Active Projects', value: activeClientProjects.length },
                    { label: 'Pending Approvals', value: pendingApprovals.length },
                    { label: 'Scheduled Deliverables', value: scheduledOrPublished.length },
                    { label: 'Shared Files', value: activeClientMedia.length },
                  ].map((k) => (
                    <div key={k.label} className="px-4 py-3.5">
                      <div className="text-[11px] font-medium text-[#64748B]">{k.label}</div>
                      <div className="font-display mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
                        {k.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    {/* Current Projects & Progress */}
                    <div className="lux-card overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                          Current Projects &amp; Progress
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('projects')}
                          className="text-xs font-medium text-[#3730A3] hover:underline"
                        >
                          All Projects →
                        </button>
                      </div>
                      <div className="divide-y divide-[#E2E8F0]">
                        {activeClientProjects.length === 0 ? (
                          <p className="p-4 text-xs text-[#64748B]">No active projects yet.</p>
                        ) : (
                          activeClientProjects.map((p) => {
                            const doneMs = p.milestones.filter((m) => m.completed).length;
                            const pct = Math.round(
                              (doneMs / Math.max(1, p.milestones.length)) * 100
                            );
                            return (
                              <div key={p.id} className="space-y-1.5 px-4 py-3 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-[#0F172A]">{p.name}</span>
                                  <StatusBadge label={p.status} />
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F1F5F9]">
                                    <div
                                      className="h-full rounded-full bg-[#3730A3]"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] text-[#64748B] tabular-nums">
                                    {doneMs}/{p.milestones.length} milestones ({pct}%)
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Pending Content Approvals + Upcoming Deliverables */}
                    <div className="lux-card overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                          Pending Content Approvals &amp; Upcoming Deliverables
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('approvals')}
                          className="text-xs font-medium text-[#3730A3] hover:underline"
                        >
                          Open Approvals →
                        </button>
                      </div>
                      <div className="divide-y divide-[#E2E8F0]">
                        {activeClientPosts.slice(0, 5).map((post) => (
                          <div
                            key={post.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[#0F172A]">{post.title}</div>
                              <div className="mt-0.5 text-[11px] text-[#64748B]">
                                {post.platform} • {post.contentType} • {post.scheduledDate}
                              </div>
                            </div>
                            <StatusBadge label={post.status} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-5 lg:col-span-5">
                    {/* Latest Report Snapshot */}
                    <div className="lux-card space-y-3 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                          Latest Performance Summary (Sample)
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('reports')}
                          className="text-xs font-medium text-[#3730A3] hover:underline"
                        >
                          Full Report →
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <div className="text-[11px] text-[#64748B]">Total Reach (Sample)</div>
                          <div className="font-display mt-0.5 text-base font-semibold text-[#0F172A] tabular-nums">
                            {analytics.totalReach.toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <div className="text-[11px] text-[#64748B]">Engagement (Sample)</div>
                          <div className="font-display mt-0.5 text-base font-semibold text-[#0F172A] tabular-nums">
                            {analytics.engagement.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Recent Messages */}
                    <div className="lux-card overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                          Recent Messages
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('messages')}
                          className="text-xs font-medium text-[#3730A3] hover:underline"
                        >
                          Inbox →
                        </button>
                      </div>
                      <div className="divide-y divide-[#E2E8F0]">
                        {clientVisibleThreads.length === 0 ? (
                          <p className="p-4 text-xs text-[#64748B]">No client conversations yet.</p>
                        ) : (
                          clientVisibleThreads.slice(0, 3).map((th) => {
                            const last = th.messages[th.messages.length - 1];
                            return (
                              <div key={th.id} className="px-4 py-3 text-xs">
                                <div className="font-medium text-[#0F172A]">{th.title}</div>
                                {last && (
                                  <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                                    {last.senderName}: {last.body}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'projects' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="My Projects"
                  subtitle="Track active campaigns, deliverables, and milestone completion."
                />
                {activeClientProjects.length === 0 ? (
                  <EmptyState
                    title="No projects assigned"
                    description="Projects created for your workspace will appear here."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {activeClientProjects.map((proj) => {
                      const lead = state.team.find((m) => m.id === proj.leadMemberId);
                      return (
                        <div key={proj.id} className="lux-card space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                                {proj.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#64748B]">{proj.description}</p>
                            </div>
                            <StatusBadge label={proj.status} />
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            Lead: <strong className="text-[#0F172A]">{lead?.fullName || 'Agency'}</strong> • Due {proj.dueDate}
                          </div>
                          <div className="space-y-1.5 border-t border-[#E2E8F0] pt-2.5">
                            {proj.milestones.map((ms) => (
                              <div
                                key={ms.id}
                                className="flex items-center justify-between text-xs"
                              >
                                <span
                                  className={
                                    ms.completed ? 'text-[#64748B] line-through' : 'text-[#0F172A]'
                                  }
                                >
                                  {ms.title}
                                </span>
                                <span className="text-[11px] text-[#64748B] tabular-nums">
                                  {ms.dueDate}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'calendar' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="Content Calendar"
                  subtitle="Scheduled and upcoming content dates across your connected social platforms."
                />
                <div className="lux-table-wrap">
                  <table className="lux-table">
                    <thead>
                      <tr>
                        <th>Date &amp; Time</th>
                        <th>Title</th>
                        <th>Platform</th>
                        <th>Format</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeClientPosts.map((p) => (
                        <tr key={p.id}>
                          <td className="text-xs font-medium text-[#0F172A] tabular-nums">
                            {p.scheduledDate} • {p.scheduledTime}
                          </td>
                          <td>
                            <div className="font-medium text-[#0F172A]">{p.title}</div>
                            <div className="max-w-md truncate text-[11px] text-[#64748B]">
                              {p.caption}
                            </div>
                          </td>
                          <td className="text-xs text-[#64748B]">{p.platform}</td>
                          <td className="text-xs text-[#64748B]">{p.contentType}</td>
                          <td>
                            <StatusBadge label={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'approvals' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="Pending Content Approvals"
                  subtitle="Preview post creatives, captions, and approve deliverables or request edits."
                />
                {activeClientPosts.length === 0 ? (
                  <EmptyState
                    title="No posts awaiting review"
                    description="New content deliverables submitted by your agency will appear here."
                  />
                ) : (
                  <div className="space-y-4">
                    {activeClientPosts.map((post) => (
                      <div key={post.id} className="lux-card space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                                {post.title}
                              </h3>
                              <StatusBadge label={post.status} />
                            </div>
                            <div className="mt-0.5 text-xs text-[#64748B]">
                              {post.platform} • {post.contentType} • Target {post.scheduledDate}{' '}
                              {post.scheduledTime}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          <div className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] lg:col-span-7">
                            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                              Caption Preview
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed">{post.caption}</p>
                            {post.hashtags.length > 0 && (
                              <div className="mt-2 text-[11px] text-[#3730A3]">
                                {post.hashtags.join(' ')}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5 lg:col-span-5">
                            {post.comments.length > 0 && (
                              <div className="max-h-28 space-y-1.5 overflow-y-auto rounded-[6px] border border-[#E2E8F0] p-2.5 text-[11px]">
                                {post.comments.map((c) => (
                                  <div key={c.id}>
                                    <strong className="text-[#0F172A]">{c.authorName}:</strong>{' '}
                                    <span className="text-[#64748B]">{c.comment}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            <textarea
                              rows={2}
                              value={approvalComments[post.id] || ''}
                              onChange={(e) =>
                                setApprovalComments((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder="Add feedback or revision notes..."
                              className="lux-input w-full text-xs"
                            />
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  reviewPost(
                                    post.id,
                                    'Approved',
                                    approvalComments[post.id] || 'Approved by client'
                                  );
                                  setApprovalComments((p) => ({ ...p, [post.id]: '' }));
                                  notify('success', `"${post.title}" approved.`);
                                }}
                                className="inline-flex items-center gap-1 rounded-[6px] bg-[#15803D] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  reviewPost(
                                    post.id,
                                    'Changes Requested',
                                    approvalComments[post.id] || 'Requested caption/creative revision'
                                  );
                                  setApprovalComments((p) => ({ ...p, [post.id]: '' }));
                                  notify('info', `Revision requested for "${post.title}".`);
                                }}
                                className="inline-flex items-center gap-1 rounded-[6px] border border-[#3730A3]/50 bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#8C6A3E]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> Request Changes
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  reviewPost(
                                    post.id,
                                    'Rejected',
                                    approvalComments[post.id] || 'Rejected in Client Portal'
                                  );
                                  setApprovalComments((p) => ({ ...p, [post.id]: '' }));
                                  notify('error', `Rejected "${post.title}".`);
                                }}
                                className="inline-flex items-center gap-1 rounded-[6px] border border-[#B91C1C]/40 bg-white px-2.5 py-1.5 text-xs font-medium text-[#B91C1C]"
                              >
                                <XCircle className="h-3.5 w-3.5" /> Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const txt = (approvalComments[post.id] || '').trim();
                                  if (!txt) return;
                                  addPostComment(post.id, txt);
                                  setApprovalComments((p) => ({ ...p, [post.id]: '' }));
                                  notify('info', 'Comment posted.');
                                }}
                                className="lux-btn-secondary px-2.5 py-1.5 text-xs"
                              >
                                Comment
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'files' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="Files & Documents"
                  subtitle="Access agency-delivered brand assets and upload raw photos or brief documents for upcoming campaigns."
                  actions={
                    <label className="lux-btn-primary inline-flex cursor-pointer items-center gap-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" /> Upload Asset
                      <input
                        type="file"
                        accept="image/*,video/*,.pdf,application/pdf"
                        onChange={handleClientAssetUpload}
                        className="hidden"
                      />
                    </label>
                  }
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {activeClientMedia.map((asset) => (
                    <div key={asset.id} className="lux-card overflow-hidden">
                      <div className="flex h-36 items-center justify-center bg-[#F8FAFC] border-b border-[#E2E8F0]">
                        {asset.kind === 'image' && asset.url ? (
                          <img
                            src={asset.url}
                            alt={asset.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <FolderOpen className="h-8 w-8 text-[#3730A3]" />
                        )}
                      </div>
                      <div className="p-3 text-xs">
                        <div className="truncate font-semibold text-[#0F172A]">{asset.name}</div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>{asset.folder}</span>
                          <span>{asset.sizeLabel}</span>
                        </div>
                        {(asset.downloadUrl || asset.url) && (
                          <div className="mt-2 pt-2 border-t border-[#E2E8F0] flex justify-end">
                            <a
                              href={asset.downloadUrl || asset.url}
                              download={asset.name}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3730A3] hover:underline"
                            >
                              <Download className="h-3 w-3" /> Download
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'reports' && (
              <div className="space-y-4">
                <PageHeader
                  meta="Sample Demo Analytics (Not Connected to Live Social APIs)"
                  title="Performance Reports"
                  subtitle={`Scheduled content and sample analytics summary for ${activeClient.businessName}.`}
                  actions={
                    <button
                      type="button"
                      onClick={downloadClientCsv}
                      className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                  }
                />
                <div className="lux-card grid grid-cols-2 divide-y divide-[#E2E8F0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  {[
                    { label: 'Posts Published', value: analytics.postsPublished },
                    { label: 'Total Reach', value: analytics.totalReach.toLocaleString() },
                    { label: 'Engagement', value: analytics.engagement.toLocaleString() },
                    { label: 'Follower Growth', value: `+${analytics.followerGrowth}` },
                  ].map((m) => (
                    <div key={m.label} className="px-4 py-3.5">
                      <div className="text-[11px] text-[#64748B]">{m.label} (Sample)</div>
                      <div className="font-display mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                {activeClientInvoices.length > 0 && (
                  <div className="lux-table-wrap">
                    <div className="border-b border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F172A]">
                      Retainer Statements (Sample Billing)
                    </div>
                    <table className="lux-table">
                      <thead>
                        <tr>
                          <th>Invoice #</th>
                          <th>Period</th>
                          <th>Due Date</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeClientInvoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="font-medium text-[#0F172A]">{inv.invoiceNumber}</td>
                            <td className="text-xs text-[#64748B]">{inv.retainerLabel}</td>
                            <td className="text-xs text-[#64748B]">{inv.dueDate}</td>
                            <td className="text-xs font-medium text-[#0F172A]">
                              ₹{inv.totalAmount.toLocaleString()}
                            </td>
                            <td>
                              <StatusBadge label={inv.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'messages' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="Messages with Account Team"
                  subtitle="Direct client-visible communication with your dedicated account manager. Internal agency notes remain private."
                />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newMessageSubject.trim() || !newMessageBody.trim()) return;
                    createThread({
                      clientId: activeClient.id,
                      title: newMessageSubject.trim(),
                      channelType: 'Client Thread',
                      initialMessage: newMessageBody.trim(),
                    });
                    setNewMessageSubject('');
                    setNewMessageBody('');
                    notify('success', 'Message sent to your account manager.');
                  }}
                  className="lux-card grid grid-cols-1 gap-3 p-4 md:grid-cols-12"
                >
                  <input
                    value={newMessageSubject}
                    onChange={(e) => setNewMessageSubject(e.target.value)}
                    placeholder="Conversation subject..."
                    className="lux-input text-xs md:col-span-4"
                  />
                  <input
                    value={newMessageBody}
                    onChange={(e) => setNewMessageBody(e.target.value)}
                    placeholder="Write a message to your account lead..."
                    className="lux-input text-xs md:col-span-6"
                  />
                  <button
                    type="submit"
                    className="lux-btn-primary inline-flex items-center justify-center gap-1.5 text-xs md:col-span-2"
                  >
                    <Send className="h-3.5 w-3.5" /> Start Thread
                  </button>
                </form>

                <div className="space-y-3">
                  {clientVisibleThreads.map((th) => (
                    <div key={th.id} className="lux-card space-y-2.5 p-4">
                      <div className="font-display text-sm font-semibold text-[#0F172A]">
                        {th.title}
                      </div>
                      <div className="space-y-2">
                        {th.messages.map((m) => (
                          <div
                            key={m.id}
                            className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                          >
                            <div className="flex justify-between text-[11px] text-[#64748B]">
                              <strong className="text-[#0F172A]">{m.senderName}</strong>
                              <span>{m.createdAt}</span>
                            </div>
                            <p className="mt-1 text-[#0F172A]">{m.body}</p>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={replyText[th.id] || ''}
                          onChange={(e) =>
                            setReplyText((p) => ({ ...p, [th.id]: e.target.value }))
                          }
                          placeholder="Reply..."
                          className="lux-input flex-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const txt = (replyText[th.id] || '').trim();
                            if (!txt) return;
                            sendThreadMessage(th.id, txt, 'Client Visible');
                            setReplyText((p) => ({ ...p, [th.id]: '' }));
                            notify('success', 'Reply sent.');
                          }}
                          className="lux-btn-primary text-xs"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'support' && (
              <div className="space-y-4">
                <PageHeader
                  meta={activeClient.businessName}
                  title="Help & Support"
                  subtitle="Submit a portal, billing, or scheduling request directly to ZENVIO Platform Support."
                />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!supportSubject.trim()) return;
                    submitClientSupportTicket(supportSubject.trim());
                    setSupportSubject('');
                    notify('success', 'Support ticket submitted.');
                  }}
                  className="lux-card flex flex-col gap-3 p-4 sm:flex-row"
                >
                  <input
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Describe your question or issue..."
                    className="lux-input flex-1 text-xs"
                  />
                  <button type="submit" className="lux-btn-primary text-xs">
                    Submit Ticket
                  </button>
                </form>

                <div className="space-y-2.5">
                  {clientTickets.length === 0 ? (
                    <EmptyState
                      title="No support tickets yet"
                      description="Use the form above if you need assistance with approvals, files, or scheduling."
                    />
                  ) : (
                    clientTickets.map((tk) => (
                      <div key={tk.id} className="lux-card space-y-1.5 p-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F172A]">{tk.subject}</span>
                          <StatusBadge label={tk.status} />
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {tk.agencyName} • Priority: {tk.priority} • Created {tk.createdAt}
                        </div>
                        {tk.lastReply && (
                          <div className="rounded-[5px] bg-[#F8FAFC] p-2 text-[11px] text-[#0F172A]">
                            Support response: {tk.lastReply}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <footer className="mx-auto mt-8 flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-[11px] text-[#64748B]">
            <div className="flex items-center gap-2">
              <span className="font-display font-semibold tracking-[0.14em] text-[#0F172A]">
                ZENVIO
              </span>
              <span>•</span>
              <span>Client Portal</span>
            </div>
            <span>Private client workspace — isolated from other client accounts.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
