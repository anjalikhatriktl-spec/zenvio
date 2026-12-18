import { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Shield,
  CheckCircle2,
  XCircle,
  Trash2,
  ClipboardList,
  RotateCcw,
  History,
  MessageSquare,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { STATUS_META } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Post, TeamMember, TeamRole } from '../types';

const ROLES: TeamRole[] = [
  'Super Admin',
  'Workspace Owner',
  'Admin',
  'Manager',
  'Content Creator',
  'Designer',
  'Reviewer',
  'Client',
  'Viewer',
];

interface TeamTask {
  id: string;
  post_id: string;
  assignee_name: string;
  title: string;
  due_date: string;
  priority: string;
  status: 'Open' | 'In Progress' | 'Completed';
}

interface ActivityItem {
  id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_title: string;
  created_at: string;
}

export function TeamManagementPage({
  initialSection = 'team',
  canManageTeam,
  canApprove,
  notify,
}: {
  initialSection?: 'team' | 'approvals';
  canManageTeam: boolean;
  canApprove: boolean;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeSubView, setActiveSubView] = useState<'team' | 'approvals'>(initialSection);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [tasks, setTasks] = useState<TeamTask[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('Content Creator');

  const [taskTitle, setTaskTitle] = useState('');
  const [assignPostId, setAssignPostId] = useState('');
  const [assignMemberId, setAssignMemberId] = useState('');
  const [taskPriority, setTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, pRes] = await Promise.all([
        apiRequest<{
          members: TeamMember[];
          tasks: TeamTask[];
          activityLogs: ActivityItem[];
        }>('/api/team'),
        apiRequest<{ posts: Post[] }>('/api/posts'),
      ]);
      setMembers(tRes.members);
      setTasks(tRes.tasks || []);
      setActivityLogs(tRes.activityLogs || []);
      setPosts(pRes.posts);
      if (pRes.posts.length > 0 && !assignPostId) setAssignPostId(pRes.posts[0].id);
      if (tRes.members.length > 0 && !assignMemberId) setAssignMemberId(tRes.members[0].id);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load team.');
    } finally {
      setLoading(false);
    }
  }, [notify, assignPostId, assignMemberId]);

  useEffect(() => {
    setActiveSubView(initialSection);
  }, [initialSection]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    try {
      await apiRequest('/api/team/invite', {
        method: 'POST',
        body: JSON.stringify({
          fullName: inviteName.trim(),
          email: inviteEmail.trim(),
          role: inviteRole,
        }),
      });
      setInviteName('');
      setInviteEmail('');
      notify('success', `Invited ${inviteName} as ${inviteRole}.`);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to invite member.');
    }
  }

  async function updateMemberRole(member: TeamMember, role: TeamRole) {
    try {
      await apiRequest(`/api/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      notify('success', `Updated ${member.full_name} to ${role}.`);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update role.');
    }
  }

  async function togglePermission(member: TeamMember, key: string) {
    const nextPerms = { ...member.permissions, [key]: !member.permissions[key] };
    await apiRequest(`/api/team/${member.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions: nextPerms }),
    });
    setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, permissions: nextPerms } : m)));
    notify('success', 'Permissions updated.');
  }

  async function handleAssignTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const member = members.find((m) => m.id === assignMemberId);
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: taskTitle.trim(),
          postId: assignPostId,
          assigneeId: assignMemberId,
          assigneeName: member?.full_name || '',
          priority: taskPriority,
        }),
      });
      setTaskTitle('');
      notify('success', `Task assigned to ${member?.full_name || 'team member'}.`);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to assign task.');
    }
  }

  async function updateTaskStatus(id: string, status: TeamTask['status']) {
    await apiRequest(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  }

  async function handleReviewDecision(
    post: Post,
    decision: 'Approved' | 'Revision Required' | 'Rejected'
  ) {
    try {
      const note = feedbackNotes[post.id] || `Marked ${decision} in Team Review.`;
      await apiRequest(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: decision, reviewNotes: note }),
      });
      notify(decision === 'Approved' ? 'success' : 'info', `${post.title} → ${decision}`);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update review decision.');
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return;
    await apiRequest(`/api/team/${deleteTarget.id}`, { method: 'DELETE' });
    setMembers((prev) => prev.filter((m) => m.id !== deleteTarget.id));
    notify('success', `Removed ${deleteTarget.full_name}`);
    setDeleteTarget(null);
  }

  const reviewQueue = posts.filter(
    (p) => p.status === 'In Review' || p.status === 'Revision Required' || p.status === 'Draft'
  );

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            {activeSubView === 'approvals' ? 'Editorial Approval Center' : 'Team & Permissions'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {activeSubView === 'approvals'
              ? 'Review, approve, or request revisions across workspace submissions.'
              : 'Manage workspace members, granular permissions, and content task assignments.'}
          </p>
        </div>
        <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveSubView('team')}
            className={`rounded-[6px] px-3 py-1.5 font-semibold ${
              activeSubView === 'team' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            Team ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('approvals')}
            className={`rounded-[6px] px-3 py-1.5 font-semibold ${
              activeSubView === 'approvals' ? 'bg-white text-[#3730A3] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            Approval Queue ({reviewQueue.length})
          </button>
        </div>
      </div>

      {activeSubView === 'team' && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canManageTeam && (
          <form onSubmit={handleInvite} className="lux-card space-y-4 p-5">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#3730A3]" />
              <h3 className="font-display text-sm font-bold text-[#0F172A]">Invite Team Member</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Full Name"
                className="lux-input px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="lux-input px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-3">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as TeamRole)}
                className="lux-input flex-1 px-3 py-2 text-sm"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button type="submit" className="lux-btn-primary px-5 py-2 text-xs">
                Send Invite
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleAssignTask} className="lux-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#3730A3]" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">Assign Content Task</h3>
          </div>
          <input
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task description (e.g., Design carousel cover slides)"
            className="lux-input w-full px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select value={assignPostId} onChange={(e) => setAssignPostId(e.target.value)} className="lux-input px-3 py-2 text-xs">
              {posts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <select value={assignMemberId} onChange={(e) => setAssignMemberId(e.target.value)} className="lux-input px-3 py-2 text-xs">
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.role})
                </option>
              ))}
            </select>
            <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)} className="lux-input px-3 py-2 text-xs">
              <option value="Low">Low Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="High">High Priority</option>
            </select>
          </div>
          <button type="submit" className="lux-btn-secondary px-5 py-2 text-xs">
            Create &amp; Assign Task
          </button>
        </form>
      </div>

      {/* Team Members & 9-Role Permissions */}
      <div className="lux-card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#3730A3]" />
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Team Members &amp; Role Permissions ({members.length})
          </h3>
        </div>
        {loading ? (
          <div className="h-32 animate-pulse rounded-[10px] bg-[#F8FAFC]" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                  <th className="py-2.5 pr-4">Member</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Permissions</th>
                  {canManageTeam && <th className="py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#0F172A]">{m.full_name}</div>
                      <div className="text-[#64748B]">{m.email}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {canManageTeam ? (
                        <select
                          value={m.role}
                          onChange={(e) => updateMemberRole(m, e.target.value as TeamRole)}
                          className="lux-input px-2.5 py-1 font-semibold"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-[#0F172A]">{m.role}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold">
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['createPosts', 'Create'],
                            ['approvePosts', 'Approve'],
                            ['deletePosts', 'Delete'],
                            ['manageCampaigns', 'Campaigns'],
                            ['manageTeam', 'Team'],
                          ] as const
                        ).map(([k, label]) => (
                          <button
                            key={k}
                            type="button"
                            disabled={!canManageTeam}
                            onClick={() => togglePermission(m, k)}
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              m.permissions[k]
                                ? 'border-[#3730A3]/40 bg-[#F1F5F9]/80 text-[#0F172A]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </td>
                    {canManageTeam && (
                      <td className="py-3 text-right">
                        <button onClick={() => setDeleteTarget(m)} className="p-1.5 text-[#64748B] hover:text-[#B91C1C]">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {activeSubView === 'approvals' && (
      <div className="lux-card p-6">
        <h3 className="font-display text-sm font-bold text-[#0F172A]">
          Editorial Approval Workflow ({reviewQueue.length})
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Idea → Draft → In Review → Revision Required → Approved → Scheduled → Published
        </p>
        <div className="mt-4 space-y-3">
          {reviewQueue.map((post) => {
            const st = STATUS_META[post.status] || STATUS_META.Draft;
            return (
              <div key={post.id} className="space-y-2.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <PlatformIcon platform={post.platform} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">{post.title}</span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${st.bg} ${st.text} ${st.border}`}>
                          {post.status}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{post.caption}</p>
                    </div>
                  </div>
                  {canApprove && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewDecision(post, 'Approved')}
                        className="inline-flex items-center gap-1 rounded-[9px] bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewDecision(post, 'Revision Required')}
                        className="inline-flex items-center gap-1 rounded-[9px] border border-[#B45309]/40 bg-[#B45309]/12 px-3 py-1.5 text-xs font-semibold text-[#312E81]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Request Revision
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewDecision(post, 'Rejected')}
                        className="inline-flex items-center gap-1 rounded-[9px] border border-[#B91C1C]/40 bg-[#B91C1C]/12 px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
                {canApprove && (
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-3.5 w-3.5 text-[#64748B]" />
                    <input
                      value={feedbackNotes[post.id] || ''}
                      onChange={(e) => setFeedbackNotes((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder="Add internal feedback or revision instructions..."
                      className="lux-input flex-1 bg-white px-3 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Tasks & Activity Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="lux-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">Team Tasks ({tasks.length})</h3>
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
                <div>
                  <div className="font-semibold text-[#0F172A]">{t.title}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {t.assignee_name || 'Unassigned'} • {t.priority}
                  </div>
                </div>
                <select
                  value={t.status}
                  onChange={(e) => updateTaskStatus(t.id, e.target.value as TeamTask['status'])}
                  className="lux-input px-2 py-1 text-[11px]"
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="lux-card p-5">
          <div className="mb-3 flex items-center gap-1.5">
            <History className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">Workspace Activity Logs</h3>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {activityLogs.map((l) => (
              <div key={l.id} className="rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
                <span className="font-semibold text-[#0F172A]">{l.actor_name}</span>{' '}
                <span className="text-[#64748B]">{l.action}</span>{' '}
                {l.entity_title && <span className="font-medium text-[#3730A3]">• {l.entity_title}</span>}
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Team Member?"
        description={`Remove "${deleteTarget?.full_name}" (${deleteTarget?.email}) from this workspace?`}
        confirmLabel="Remove"
        onConfirm={confirmRemove}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
