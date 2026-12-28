import { useMemo, useState } from 'react';
import {
  UserPlus,
  Shield,
  X,
  CheckCircle2,
  ClipboardList,
  Upload,
  Search,
  KeyRound,
  Mail,
  History,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  ALL_PERMISSION_LABELS,
  ASSIGNABLE_AGENCY_ROLES,
  getCreatableAgencyRoles,
  ROLE_PERMISSION_PRESETS,
} from '../../services/rbac';
import { resolveAccountStatus } from '../../services/authService';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AdminPasswordResetModal,
  CreateUserAccountModal,
} from '../../components/UserAccountModals';
import {
  PageHeader,
  PaginationBar,
  SortHeader,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import type {
  AgencyPermissions,
  AgencyRole,
  TeamMemberProfile,
  UserAccountStatus,
} from '../../types/agency';

const ASSIGNABLE_ROLES: AgencyRole[] = ASSIGNABLE_AGENCY_ROLES;

export function TeamPage({
  initialFocus = 'members',
  notify,
}: {
  initialFocus?: 'members' | 'roles';
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    isSuperAdminOwner,
    inviteTeamMember,
    updateTeamMember,
    switchMemberSession,
    createManagedUser,
    changeAccountStatus,
    resendAccountSetup,
    issueTemporaryPassword,
    requestPasswordReset,
  } = useAgency();

  const creatableRoles = getCreatableAgencyRoles(currentUser);
  const canManageTeam =
    (isSuperAdminOwner || currentUser.permissions.manageTeamMembers) &&
    creatableRoles.length > 0;

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<TeamMemberProfile | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMemberProfile | null>(
    state.team[0] || null
  );
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'name' | 'role' | 'clients'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 7;

  // Invite form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [role, setRole] = useState<AgencyRole>('Content Creator');
  const [jobTitle, setJobTitle] = useState('');
  const [assignedClientIds, setAssignedClientIds] = useState<string[]>([
    state.clients[0]?.id || '',
  ].filter(Boolean));
  const [permissions, setPermissions] = useState<AgencyPermissions>({
    ...ROLE_PERMISSION_PRESETS['Content Creator'],
  });

  function handleRolePresetChange(nextRole: AgencyRole) {
    setRole(nextRole);
    setPermissions({ ...ROLE_PERMISSION_PRESETS[nextRole] });
  }

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = inviteTeamMember({
      fullName,
      email,
      avatarUrl,
      role,
      jobTitle,
      assignedClientIds,
      permissions,
    });
    if (!res.ok) {
      notify('error', res.error || 'Could not invite member.');
      return;
    }
    notify('success', `Invitation sent to ${fullName} (${role}) — Status: Pending.`);
    setFullName('');
    setEmail('');
    setAvatarUrl('');
    setJobTitle('');
    setInviteOpen(false);
  }

  const activeProfile =
    (selectedMember && state.team.find((m) => m.id === selectedMember.id)) || state.team[0];

  const memberTasks = state.tasks.filter((t) => t.assignedMemberId === activeProfile?.id);

  const filteredTeam = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = state.team.filter((m) => {
      if (roleFilter !== 'All' && m.role !== roleFilter) return false;
      if (q) {
        const hay = `${m.fullName} ${m.email} ${m.role} ${m.jobTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      let cmp: number;
      if (sortBy === 'role') cmp = a.role.localeCompare(b.role);
      else if (sortBy === 'clients') cmp = a.assignedClientIds.length - b.assignedClientIds.length;
      else cmp = a.fullName.localeCompare(b.fullName);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [state.team, search, roleFilter, sortBy, sortDir]);

  const pagedTeam = filteredTeam.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const staffWorkload = useMemo(() => {
    const openTasks = state.tasks.filter((t) => t.status !== 'Completed');
    return state.team
      .filter((m) => m.role !== 'Client Viewer' && m.role !== 'Client')
      .map((m) => ({
        id: m.id,
        name: m.fullName,
        role: m.role,
        clients: m.assignedClientIds.length,
        openCount: openTasks.filter((t) => t.assignedMemberId === m.id).length,
      }));
  }, [state.team, state.tasks]);

  function toggleSort(col: 'name' | 'role' | 'clients') {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Access Control & Staff Directory"
        title={`Team Management (${filteredTeam.length})`}
        subtitle="Configure roles, client & project assignments, invitations, and 17 granular permissions."
        actions={
          canManageTeam ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCreateUserOpen(true)}
                className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" /> Create User
              </button>
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                Invite Only
              </button>
            </div>
          ) : undefined
        }
      />

      {initialFocus === 'roles' && (
        <div className="lux-card space-y-2.5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#252525]">
                Roles &amp; Permission Presets
              </h3>
              <p className="text-xs text-[#77736C]">
                Select any team member below to fine-tune granular workspace permissions. Super Admin privileges remain locked to the permanent owner.
              </p>
            </div>
            <span className="rounded-[5px] bg-[#F6F4EF] border border-[#E9E3D9] px-2.5 py-1 text-[11px] font-medium text-[#A98555]">
              {ASSIGNABLE_ROLES.length} Agency Roles
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {ASSIGNABLE_ROLES.map((r) => {
              const count = state.team.filter((m) => m.role === r).length;
              const permCount = Object.values(ROLE_PERMISSION_PRESETS[r]).filter(Boolean).length;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRoleFilter(r);
                    setPage(1);
                  }}
                  className={`rounded-[6px] border p-2.5 text-left text-xs transition ${
                    roleFilter === r
                      ? 'border-[#A98555] bg-[#F6F4EF]'
                      : 'border-[#E9E3D9] bg-white hover:bg-[#F6F4EF]'
                  }`}
                >
                  <div className="truncate font-semibold text-[#252525]">{r}</div>
                  <div className="mt-1 text-[11px] text-[#77736C]">
                    {permCount} permissions • {count} member{count === 1 ? '' : 's'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Team Workload Distribution (relocated from Dashboard) */}
      {staffWorkload.length > 0 && initialFocus === 'members' && (
        <div className="lux-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#252525]">
              Team Workload Overview
            </h3>
            <span className="text-[11px] text-[#77736C]">
              Open assigned tasks &amp; client capacity
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {staffWorkload.map((member) => {
              const loadPct = Math.min(100, member.openCount * 28 + (member.clients > 0 ? 15 : 0));
              return (
                <div
                  key={member.id}
                  className="rounded-[6px] border border-[#E9E3D9] bg-[#FAF9F6] px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#252525]">{member.name}</span>
                    <span className="shrink-0 text-[11px] text-[#77736C] tabular-nums">
                      {member.openCount} open • {member.clients} clients
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[#77736C]">{member.role}</div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E9E3D9]">
                    <div
                      className="h-full rounded-full bg-[#A98555]"
                      style={{ width: `${loadPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#77736C]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search team member or role..."
            className="lux-input py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="lux-input w-auto text-xs"
        >
          <option value="All">All Roles</option>
          <option value="Super Admin">Super Admin</option>
          {ASSIGNABLE_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Master-Detail: Team Table + Profile/Tasks Inspector */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="lux-table-wrap xl:col-span-7">
          <table className="lux-table">
            <thead>
              <tr>
                <th>
                  <SortHeader
                    label="Member"
                    active={sortBy === 'name'}
                    direction={sortDir}
                    onClick={() => toggleSort('name')}
                  />
                </th>
                <th>
                  <SortHeader
                    label="Role"
                    active={sortBy === 'role'}
                    direction={sortDir}
                    onClick={() => toggleSort('role')}
                  />
                </th>
                <th>Account Status</th>
                <th>Last Login</th>
                <th>
                  <SortHeader
                    label="Clients"
                    active={sortBy === 'clients'}
                    direction={sortDir}
                    onClick={() => toggleSort('clients')}
                  />
                </th>
                <th className="text-right">Preview</th>
              </tr>
            </thead>
            <tbody>
              {pagedTeam.map((m) => {
                const selected = activeProfile?.id === m.id;
                return (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMember(m)}
                    className={`cursor-pointer ${selected ? 'bg-[#F5F0E7]/55' : ''}`}
                  >
                    <td>
                      <div className="flex items-center gap-2.5">
                        <UserAvatar fullName={m.fullName} avatarUrl={m.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-[#252525]">
                            <span>{m.fullName}</span>
                            {m.isPermanentOwner && (
                              <span className="rounded bg-[#252525] px-1.5 py-0.5 text-[9px] font-semibold text-[#A98555]">
                                OWNER
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#77736C]">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {m.isPermanentOwner ? (
                        <span className="rounded bg-[#F5F0E7] px-2 py-0.5 text-[11px] font-semibold text-[#A98555]">
                          Super Admin (Locked)
                        </span>
                      ) : canManageTeam ? (
                        <select
                          value={m.role}
                          onChange={(e) => {
                            const r = e.target.value as AgencyRole;
                            updateTeamMember(m.id, {
                              role: r,
                              permissions: { ...ROLE_PERMISSION_PRESETS[r] },
                            });
                            notify('success', `Updated ${m.fullName} to ${r}.`);
                          }}
                          className="lux-input px-2 py-1 text-xs"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-[#252525]">{m.role}</span>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {m.isPermanentOwner ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3D6B4F]">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <StatusBadge label={resolveAccountStatus(m)} />
                          {m.mustChangePassword && (
                            <div className="text-[10px] font-medium text-[#A98555]">
                              Temp Pw Pending
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="text-[11px] text-[#77736C] tabular-nums">
                      {m.lastLoginAt || 'Never'}
                    </td>
                    <td className="tabular-nums text-xs text-[#77736C]">
                      {m.assignedClientIds.length} client(s)
                    </td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      {m.id !== currentUser.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            switchMemberSession(m.id);
                            notify('info', `Previewing app as ${m.fullName} (${m.role})`);
                          }}
                          className="lux-btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          Switch View
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-[#A98555]">Active</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar
            totalItems={filteredTeam.length}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>

        {/* Team Member Profile & Custom Permissions */}
        {activeProfile && (
          <div className="lux-card space-y-4 p-5 xl:col-span-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#E9E3D9] pb-3.5">
              <div className="flex items-center gap-3">
                <UserAvatar
                  fullName={activeProfile.fullName}
                  avatarUrl={activeProfile.avatarUrl}
                  size="lg"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#252525]">
                    {activeProfile.fullName}
                  </h3>
                  <p className="text-xs text-[#77736C]">{activeProfile.email}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#A98555]">
                    {activeProfile.role} • {activeProfile.jobTitle}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-[#77736C]">
                    Last login: <strong className="text-[#252525]">{activeProfile.lastLoginAt || 'Never'}</strong>
                    {activeProfile.mustChangePassword && activeProfile.tempPasswordExpiresAt
                      ? ` • Temp password expires ${activeProfile.tempPasswordExpiresAt}`
                      : ''}
                  </p>
                </div>
              </div>
              <StatusBadge label={resolveAccountStatus(activeProfile)} />
            </div>

            {!activeProfile.isPermanentOwner && canManageTeam && (
              <div className="flex flex-wrap gap-1.5 rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] p-2.5">
                {resolveAccountStatus(activeProfile) !== 'Active' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await changeAccountStatus('agency', activeProfile.id, 'Active');
                      if (res.ok) notify('success', `Activated ${activeProfile.fullName}.`);
                      else notify('error', res.error || 'Could not update status.');
                    }}
                    className="lux-btn-secondary px-2.5 py-1 text-[11px] text-[#3D6B4F]"
                  >
                    Activate
                  </button>
                )}
                {resolveAccountStatus(activeProfile) === 'Active' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await changeAccountStatus('agency', activeProfile.id, 'Suspended');
                      if (res.ok) notify('info', `Suspended ${activeProfile.fullName}.`);
                      else notify('error', res.error || 'Could not suspend.');
                    }}
                    className="lux-btn-secondary px-2.5 py-1 text-[11px] text-[#946825]"
                  >
                    Suspend
                  </button>
                )}
                {resolveAccountStatus(activeProfile) !== 'Deactivated' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await changeAccountStatus('agency', activeProfile.id, 'Deactivated');
                      if (res.ok) notify('info', `Deactivated ${activeProfile.fullName}.`);
                      else notify('error', res.error || 'Could not deactivate.');
                    }}
                    className="lux-btn-secondary px-2.5 py-1 text-[11px] text-[#A34B45]"
                  >
                    Deactivate
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await resendAccountSetup('agency', activeProfile.id);
                    if (res.ok) {
                      notify(
                        'success',
                        `Setup instructions & invitation resent to ${activeProfile.email}.`
                      );
                    } else notify('error', res.error || 'Failed to resend.');
                  }}
                  className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                >
                  <Mail className="h-3 w-3 text-[#A98555]" /> Resend Setup
                </button>
                <button
                  type="button"
                  onClick={() => setResetTarget(activeProfile)}
                  className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                >
                  <KeyRound className="h-3 w-3 text-[#A98555]" /> Reset Password
                </button>
              </div>
            )}

            {/* Assigned Clients */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
                Assigned Clients ({activeProfile.assignedClientIds.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.clients.map((c) => {
                  const assigned = activeProfile.assignedClientIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={activeProfile.isPermanentOwner || !canManageTeam}
                      onClick={() => {
                        const next = assigned
                          ? activeProfile.assignedClientIds.filter((id) => id !== c.id)
                          : [...activeProfile.assignedClientIds, c.id];
                        updateTeamMember(activeProfile.id, { assignedClientIds: next });
                      }}
                      className={`rounded-[6px] border px-2.5 py-1 text-[11px] font-medium ${
                        assigned
                          ? 'border-[#A98555] bg-[#F5F0E7] text-[#252525]'
                          : 'border-[#E9E3D9] bg-[#F6F4EF] text-[#77736C]'
                      } disabled:opacity-75`}
                    >
                      {c.businessName}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assigned Projects */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
                Assigned Projects ({(activeProfile.assignedProjectIds || []).length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.projects.map((p) => {
                  const assigned =
                    (activeProfile.assignedProjectIds || []).includes(p.id) ||
                    p.assignedMemberIds.includes(activeProfile.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={activeProfile.isPermanentOwner || !canManageTeam}
                      onClick={() => {
                        const current = activeProfile.assignedProjectIds || [];
                        const next = assigned
                          ? current.filter((id) => id !== p.id)
                          : [...current, p.id];
                        updateTeamMember(activeProfile.id, { assignedProjectIds: next });
                      }}
                      className={`rounded-[6px] border px-2.5 py-1 text-[11px] font-medium ${
                        assigned
                          ? 'border-[#A98555] bg-[#F5F0E7] text-[#252525]'
                          : 'border-[#E9E3D9] bg-[#F6F4EF] text-[#77736C]'
                      } disabled:opacity-75`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Productivity Snapshot */}
            <div className="grid grid-cols-3 gap-2 rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] p-3 text-center text-xs">
              <div>
                <div className="text-[10px] text-[#77736C]">Total Tasks</div>
                <div className="font-bold text-[#252525]">{memberTasks.length}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#77736C]">Completed</div>
                <div className="font-bold text-[#3D6B4F]">
                  {memberTasks.filter((t) => t.status === 'Completed').length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#77736C]">In Progress</div>
                <div className="font-bold text-[#A98555]">
                  {memberTasks.filter((t) => t.status !== 'Completed').length}
                </div>
              </div>
            </div>

            {/* Granular 13-Permission Customizer */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
                <Shield className="h-3.5 w-3.5 text-[#A98555]" />
                {activeProfile.isPermanentOwner
                  ? 'Permanent Super Admin Permissions (Locked)'
                  : 'Custom Member Permissions'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_PERMISSION_LABELS.map((perm) => {
                  const on = Boolean(activeProfile.permissions[perm.key]);
                  return (
                    <button
                      key={perm.key}
                      type="button"
                      disabled={activeProfile.isPermanentOwner || !canManageTeam}
                      onClick={() =>
                        updateTeamMember(activeProfile.id, {
                          permissions: {
                            ...activeProfile.permissions,
                            [perm.key]: !on,
                          },
                        })
                      }
                      className={`flex items-center justify-between rounded-[6px] border px-2.5 py-1.5 text-left text-[11px] ${
                        on
                          ? 'border-[#A98555]/50 bg-[#F6F4EF] font-semibold text-[#252525]'
                          : 'border-[#E9E3D9] bg-white text-[#77736C]'
                      } disabled:opacity-75`}
                    >
                      <span className="truncate">{perm.label}</span>
                      <span className={`ml-1 h-2 w-2 shrink-0 rounded-full ${on ? 'bg-[#3D6B4F]' : 'bg-[#D8CFC0]'}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assigned Task List */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
                <ClipboardList className="h-3.5 w-3.5 text-[#A98555]" /> Assigned Tasks (
                {memberTasks.length})
              </div>
              {memberTasks.length === 0 ? (
                <p className="text-xs text-[#77736C]">No tasks assigned to this member yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {memberTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[#252525]">{t.title}</span>
                      <span className="ml-2 shrink-0 rounded bg-[#F5F0E7] px-2 py-0.5 text-[10px] font-semibold">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Invite Team Member Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleInviteSubmit}
            className="lux-card max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E9E3D9] pb-3">
              <h3 className="font-display text-base font-bold text-[#252525]">
                Invite Team Member
              </h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="text-[#77736C] hover:text-[#252525]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Aarohi Sharma"
                  className="lux-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aarohi@zenvio.agency"
                  className="lux-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Job Role</label>
                <select
                  value={role}
                  onChange={(e) => handleRolePresetChange(e.target.value as AgencyRole)}
                  className="lux-input w-full px-3 py-2 text-sm"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Custom Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Senior Reels Strategist"
                  className="lux-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <UserAvatar fullName={fullName || 'New Member'} avatarUrl={avatarUrl} />
              <label className="lux-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs">
                <Upload className="h-3.5 w-3.5" /> Upload Profile Picture
                <input type="file" accept="image/*" onChange={handleAvatarFile} className="hidden" />
              </label>
              <span className="text-[11px] text-[#77736C]">
                Invitation status starts as <strong>Pending</strong>.
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium">Assigned Clients</label>
              <div className="flex flex-wrap gap-1.5">
                {state.clients.map((c) => {
                  const selected = assignedClientIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setAssignedClientIds((prev) =>
                          selected ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`rounded-[7px] border px-2.5 py-1 text-xs ${
                        selected
                          ? 'border-[#A98555] bg-[#F5F0E7] font-semibold text-[#252525]'
                          : 'border-[#E9E3D9] bg-[#F6F4EF] text-[#77736C]'
                      }`}
                    >
                      {c.businessName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium">
                Permissions (Super Admin access is never granted by default)
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {ALL_PERMISSION_LABELS.map((p) => (
                  <label
                    key={p.key}
                    className="flex cursor-pointer items-center gap-2 rounded-[6px] border border-[#E9E3D9] bg-[#F6F4EF] px-2.5 py-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={permissions[p.key]}
                      onChange={(e) =>
                        setPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))
                      }
                      className="accent-[#A98555]"
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>

        <div className="flex justify-end gap-2 border-t border-[#E9E3D9] pt-3">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="lux-btn-primary px-5 py-2 text-xs">
                Send Invitation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Account Security & Audit History */}
      <div className="lux-table-wrap">
        <div className="flex items-center justify-between border-b border-[#E9E3D9] px-4 py-3">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#252525]">
            <History className="h-4 w-4 text-[#A98555]" />
            Account Lifecycle &amp; Security Audit History
          </h3>
          <span className="text-[11px] text-[#77736C]">
            Passwords are hashed locally and never stored or logged in plain text
          </span>
        </div>
        <table className="lux-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Event</th>
              <th>Target Account</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {state.accountAuditLogs
              .filter((a) => a.scope === 'agency')
              .slice(0, 12)
              .map((entry) => (
                <tr key={entry.id}>
                  <td className="text-xs text-[#77736C] tabular-nums">{entry.timestamp}</td>
                  <td className="text-xs font-medium text-[#252525]">{entry.actorEmail}</td>
                  <td>
                    <StatusBadge label={entry.action} tone="neutral" />
                  </td>
                  <td className="text-xs text-[#252525]">{entry.targetEmail}</td>
                  <td className="text-xs text-[#77736C]">{entry.detail}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Create User Modal (Admin-Created User Accounts) */}
      <CreateUserAccountModal
        open={createUserOpen}
        title="Create User Account"
        subtitle="Provision an employee or client account with an expiring temporary password. Users must set their own password on first login."
        availableRoles={creatableRoles}
        clients={state.clients}
        defaultRole={creatableRoles[0] || 'Content Creator'}
        onClose={() => setCreateUserOpen(false)}
        onCreate={async (payload) => {
          const res = await createManagedUser({
            fullName: payload.fullName,
            email: payload.email,
            role: payload.role as AgencyRole,
            assignedClientIds: payload.assignedClientIds,
            permissions: payload.permissions,
            temporaryPassword: payload.temporaryPassword,
            tempExpiryHours: payload.tempExpiryHours,
            accountStatus: payload.accountStatus as UserAccountStatus,
          });
          if (res.ok) {
            notify(
              'success',
              `Account created for ${payload.fullName}. First-login password change enforced.`
            );
          }
          return res;
        }}
      />

      {/* Admin Password Reset Modal */}
      {resetTarget && (
        <AdminPasswordResetModal
          open={Boolean(resetTarget)}
          targetName={resetTarget.fullName}
          targetEmail={resetTarget.email}
          portalScope={
            resetTarget.role === 'Client' || resetTarget.role === 'Client Viewer'
              ? 'client'
              : resetTarget.role === 'Agency Admin' || resetTarget.role === 'Admin'
                ? 'agency'
                : 'employee'
          }
          onClose={() => setResetTarget(null)}
          onIssueTemporaryPassword={async (tempPw, expiryHours) => {
            const res = await issueTemporaryPassword('agency', resetTarget.id, tempPw, expiryHours);
            if (res.ok) {
              notify(
                'success',
                `Expiring temporary password issued for ${resetTarget.email}.`
              );
            }
            return res;
          }}
          onSendResetToken={async (portalScope, targetEmail) => {
            const res = await requestPasswordReset(portalScope, targetEmail);
            if (res.ok) notify('info', `Single-use reset token issued for ${targetEmail}.`);
            return res;
          }}
        />
      )}
    </div>
  );
}
