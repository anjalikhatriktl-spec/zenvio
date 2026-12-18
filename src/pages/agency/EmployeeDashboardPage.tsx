import { Plus, Sparkles, MessageSquare, Bell, Clock } from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { PageHeader, StatusBadge, EmptyState } from '../../components/ui/DesignSystem';
import type { AgencyNavId } from '../../types/agency';

export function EmployeeDashboardPage({
  onNavigate,
  onQuickCreatePost,
}: {
  onNavigate: (nav: AgencyNavId) => void;
  onQuickCreatePost: () => void;
}) {
  const {
    state,
    currentUser,
    accessibleClients,
    activeClient,
    setActiveClientId,
    updateTaskStatus,
  } = useAgency();

  const myClientIds = new Set(accessibleClients.map((c) => c.id));
  const myTasks = state.tasks
    .filter(
      (t) =>
        myClientIds.has(t.clientId) &&
        (t.assignedMemberId === currentUser.id || currentUser.role === 'Account Manager')
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const myOpenTasks = myTasks.filter((t) => t.status !== 'Completed');
  const myProjects = state.projects.filter(
    (p) => myClientIds.has(p.clientId) && p.assignedMemberIds.includes(currentUser.id)
  );
  const myPostsRevisions = state.posts.filter(
    (p) =>
      myClientIds.has(p.clientId) &&
      (p.assignedMemberId === currentUser.id ||
        p.status === 'Pending Approval' ||
        p.status === 'Changes Requested')
  );
  const myNotifications = state.notifications.slice(0, 4);
  const recentlyAssignedTasks = [...myTasks].slice(0, 4);

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`${todayFormatted} • ${currentUser.role}`}
        title={`Good day, ${currentUser.fullName.split(' ')[0]}`}
        subtitle={`Focused execution view for your ${accessibleClients.length} assigned client workspace${
          accessibleClients.length === 1 ? '' : 's'
        }.`}
        actions={
          <>
            {currentUser.permissions.generateAIContent && (
              <button
                type="button"
                onClick={() => onNavigate('ai-studio')}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#3730A3]" /> Content Studio
              </button>
            )}
            {currentUser.permissions.createPosts && (
              <button
                type="button"
                onClick={onQuickCreatePost}
                className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> New Post
              </button>
            )}
          </>
        }
      />

      {/* Focused 4-Metric Strip */}
      <div className="lux-card grid grid-cols-2 divide-y divide-[#E2E8F0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: 'Assigned Clients', value: accessibleClients.length },
          { label: 'My Open Tasks', value: myOpenTasks.length },
          { label: 'Active Projects', value: myProjects.length },
          { label: 'Content Queue & Edits', value: myPostsRevisions.length },
        ].map((kpi) => (
          <div key={kpi.label} className="px-4 py-3.5">
            <div className="text-[11px] font-medium text-[#64748B]">{kpi.label}</div>
            <div className="font-display mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* My Task Queue */}
        <div className="lux-card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              My Deliverable Queue
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-[#3730A3] hover:underline"
            >
              Open Kanban →
            </button>
          </div>
          {myTasks.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No tasks assigned"
                description="Tasks assigned to you across your client workspaces will appear here."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {myTasks.slice(0, 6).map((t) => {
                const client = state.clients.find((c) => c.id === t.clientId);
                return (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#0F172A]">{t.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#64748B]">
                        <span>{client?.businessName}</span>
                        <span>•</span>
                        <span>Due {t.dueDate}</span>
                        <StatusBadge label={t.priority} />
                      </div>
                    </div>
                    <select
                      value={t.status}
                      onChange={(e) =>
                        updateTaskStatus(t.id, e.target.value as typeof t.status)
                      }
                      className="lux-input w-auto text-xs font-medium"
                    >
                      {(['To Do', 'In Progress', 'Under Review', 'Completed'] as const).map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Assigned Workspaces + Projects */}
        <div className="space-y-5 lg:col-span-5">
          <div className="lux-card space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Pending Submissions &amp; Recently Assigned
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                Calendar →
              </button>
            </div>
            {myPostsRevisions.length === 0 && recentlyAssignedTasks.length === 0 ? (
              <p className="text-xs text-[#64748B]">No pending submissions or recent assignments.</p>
            ) : (
              <div className="space-y-1.5">
                {myPostsRevisions.slice(0, 3).map((post) => (
                  <div
                    key={post.id}
                    className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#0F172A]">{post.title}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {post.platform} • {post.scheduledDate}
                      </div>
                    </div>
                    <StatusBadge label={post.status} />
                  </div>
                ))}
                {recentlyAssignedTasks.slice(0, 2).map((t) => (
                  <div
                    key={`rec_${t.id}`}
                    className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
                      <span className="truncate font-medium text-[#0F172A]">{t.title}</span>
                    </div>
                    <StatusBadge label={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lux-card space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#0F172A]">
                <Bell className="h-3.5 w-3.5 text-[#3730A3]" /> Notifications
              </h3>
              <span className="text-[11px] text-[#64748B]">
                {state.notifications.filter((n) => !n.read).length} unread
              </span>
            </div>
            {myNotifications.length === 0 ? (
              <p className="text-xs text-[#64748B]">You are all caught up.</p>
            ) : (
              <div className="space-y-1.5">
                {myNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[6px] border px-3 py-2 text-xs ${
                      n.read ? 'border-[#E2E8F0] bg-white' : 'border-[#3730A3]/40 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-medium text-[#0F172A]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">{n.body}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lux-card space-y-2.5 p-4">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Assigned Client Workspaces
            </h3>
            <div className="space-y-1.5">
              {accessibleClients.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveClientId(c.id)}
                  className={`flex w-full items-center justify-between rounded-[6px] border px-3 py-2 text-left text-xs transition ${
                    activeClient.id === c.id
                      ? 'border-[#3730A3] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div>
                    <div className="font-medium text-[#0F172A]">{c.businessName}</div>
                    <div className="text-[11px] text-[#64748B]">{c.industry}</div>
                  </div>
                  <StatusBadge
                    label={activeClient.id === c.id ? 'Active' : 'Switch'}
                    tone={activeClient.id === c.id ? 'bronze' : 'neutral'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="lux-card space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Pending Submissions &amp; Recently Assigned
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[#3730A3] hover:underline"
              >
                Calendar →
              </button>
            </div>
            {myPostsRevisions.length === 0 && recentlyAssignedTasks.length === 0 ? (
              <p className="text-xs text-[#64748B]">No pending submissions or recent assignments.</p>
            ) : (
              <div className="space-y-1.5">
                {myPostsRevisions.slice(0, 3).map((post) => (
                  <div
                    key={post.id}
                    className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#0F172A]">{post.title}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {post.platform} • {post.scheduledDate}
                      </div>
                    </div>
                    <StatusBadge label={post.status} />
                  </div>
                ))}
                {recentlyAssignedTasks.slice(0, 2).map((t) => (
                  <div
                    key={`rec_${t.id}`}
                    className="flex items-center justify-between gap-2 rounded-[6px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
                      <span className="truncate font-medium text-[#0F172A]">{t.title}</span>
                    </div>
                    <StatusBadge label={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lux-card space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#0F172A]">
                <Bell className="h-3.5 w-3.5 text-[#3730A3]" /> Notifications
              </h3>
              <span className="text-[11px] text-[#64748B]">
                {state.notifications.filter((n) => !n.read).length} unread
              </span>
            </div>
            {myNotifications.length === 0 ? (
              <p className="text-xs text-[#64748B]">You are all caught up.</p>
            ) : (
              <div className="space-y-1.5">
                {myNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[6px] border px-3 py-2 text-xs ${
                      n.read ? 'border-[#E2E8F0] bg-white' : 'border-[#3730A3]/40 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-medium text-[#0F172A]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">{n.body}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lux-card space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Assigned Projects
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('communication')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#3730A3] hover:underline"
              >
                <MessageSquare className="h-3.5 w-3.5" /> Team Chat
              </button>
            </div>
            <div className="space-y-2">
              {myProjects.map((p) => {
                const doneMs = p.milestones.filter((m) => m.completed).length;
                return (
                  <div
                    key={p.id}
                    className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">{p.name}</span>
                      <StatusBadge label={p.status} />
                    </div>
                    <div className="mt-1 text-[11px] text-[#64748B]">
                      Milestones {doneMs}/{p.milestones.length} • Due {p.dueDate}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
