import { useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import type { EventClickArg } from '@fullcalendar/core';
import {
  Plus,
  FolderKanban,
  List,
  CalendarDays,
  CheckCircle2,
  Circle,
  Paperclip,
  MessageSquare,
  Clock,
  X,
  Send,
  Search,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  EmptyState,
  PageHeader,
  PaginationBar,
  SortHeader,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import type {
  AgencyTask,
  ProjectMilestone,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from '../../types/agency';

const TASK_STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Under Review', 'Completed'];
const TASK_PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

function priorityBadgeClass(p: TaskPriority) {
  switch (p) {
    case 'Urgent':
      return 'bg-[#B91C1C]/15 text-[#B91C1C]';
    case 'High':
      return 'bg-[#B45309]/15 text-[#312E81]';
    case 'Medium':
      return 'bg-[#F1F5F9] text-[#0F172A]';
    default:
      return 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]';
  }
}

export function ProjectsTasksPage({
  defaultView = 'kanban',
  notify,
}: {
  defaultView?: 'kanban' | 'projects' | 'list' | 'calendar';
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    isSuperAdminOwner,
    accessibleClients,
    activeClient,
    createProject,
    toggleMilestone,
    createTask,
    updateTaskStatus,
    addTaskComment,
  } = useAgency();

  const canManageProjects =
    isSuperAdminOwner || Boolean(currentUser.permissions.manageProjects);

  const [viewMode, setViewMode] = useState<'kanban' | 'projects' | 'list' | 'calendar'>(defaultView);
  const [scope, setScope] = useState<'all-clients' | 'active-client'>('all-clients');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'title'>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 7;

  useEffect(() => {
    setViewMode(defaultView);
  }, [defaultView]);

  // Create Project Modal
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [projClientId, setProjClientId] = useState(activeClient.id);
  const [projLeadId, setProjLeadId] = useState(currentUser.id);
  const [projDesc, setProjDesc] = useState('');
  const [projStart, setProjStart] = useState(new Date().toISOString().slice(0, 10));
  const [projDue, setProjDue] = useState(new Date().toISOString().slice(0, 10));
  const [projStatus, setProjStatus] = useState<ProjectStatus>('Active');
  const [projMilestonesText, setProjMilestonesText] = useState(
    'Kickoff & Brand Alignment\nDraft Deliverables\nClient Final Sign-off'
  );

  // Create Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskClientId, setTaskClientId] = useState(activeClient.id);
  const [taskProjectId, setTaskProjectId] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState(currentUser.id);
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('Medium');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAttachments, setTaskAttachments] = useState<AgencyTask['attachments']>([]);

  // Task Detail Inspector Modal
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const allowedClientIds = useMemo(
    () => new Set(accessibleClients.map((c) => c.id)),
    [accessibleClients]
  );

  const visibleProjects = useMemo(() => {
    return state.projects.filter((p) => {
      if (!allowedClientIds.has(p.clientId)) return false;
      if (scope === 'active-client' && p.clientId !== activeClient.id) return false;
      return true;
    });
  }, [state.projects, allowedClientIds, scope, activeClient.id]);

  const visibleTasks = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = state.tasks.filter((t) => {
      if (!allowedClientIds.has(t.clientId)) return false;
      if (scope === 'active-client' && t.clientId !== activeClient.id) return false;
      if (projectFilter !== 'All' && t.projectId !== projectFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
    const priorityRank: Record<TaskPriority, number> = {
      Urgent: 0,
      High: 1,
      Medium: 2,
      Low: 3,
    };
    return [...list].sort((a, b) => {
      let cmp: number;
      if (sortBy === 'priority') cmp = priorityRank[a.priority] - priorityRank[b.priority];
      else if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
      else cmp = a.dueDate.localeCompare(b.dueDate);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [state.tasks, allowedClientIds, scope, activeClient.id, projectFilter, priorityFilter, search, sortBy, sortDir]);

  const pagedTasks = visibleTasks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function toggleTaskSort(col: 'dueDate' | 'priority' | 'title') {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  }

  const activeTask = useMemo(
    () => state.tasks.find((t) => t.id === activeTaskId) || null,
    [state.tasks, activeTaskId]
  );

  const clientProjectsForTaskForm = state.projects.filter((p) => p.clientId === taskClientId);

  function handleAttachmentSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setTaskAttachments((prev) => [
      ...prev,
      ...files.map((f) => ({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
      })),
    ]);
  }

  function submitProject(e: React.FormEvent) {
    e.preventDefault();
    if (!projName.trim()) {
      notify('error', 'Project name is required.');
      return;
    }
    const milestones: ProjectMilestone[] = projMilestonesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, i) => ({
        id: `ms_${Date.now().toString(36)}_${i}`,
        title: line,
        dueDate: projDue,
        completed: false,
      }));

    createProject({
      clientId: projClientId,
      name: projName.trim(),
      description: projDesc.trim() || 'Client campaign & deliverable execution.',
      leadMemberId: projLeadId,
      assignedMemberIds: [currentUser.id, projLeadId],
      status: projStatus,
      startDate: projStart,
      dueDate: projDue,
      milestones,
    });
    notify('success', `Project "${projName.trim()}" created.`);
    setProjName('');
    setProjDesc('');
    setProjModalOpen(false);
  }

  function submitTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) {
      notify('error', 'Task title is required.');
      return;
    }
    createTask({
      title: taskTitle.trim(),
      clientId: taskClientId,
      projectId: taskProjectId || undefined,
      assignedMemberId: taskAssigneeId,
      priority: taskPriority,
      dueDate: taskDue,
      description: taskDesc.trim(),
      status: 'To Do',
      attachments: taskAttachments,
    });
    notify('success', `Task "${taskTitle.trim()}" assigned.`);
    setTaskTitle('');
    setTaskDesc('');
    setTaskAttachments([]);
    setTaskModalOpen(false);
  }

  function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask || !commentInput.trim()) return;
    addTaskComment(activeTask.id, commentInput);
    setCommentInput('');
    notify('success', 'Comment posted to task.');
  }

  const calendarEvents = visibleTasks.map((t) => ({
    id: t.id,
    title: `${t.title} (${t.status})`,
    start: t.dueDate,
    allDay: true,
    backgroundColor:
      t.status === 'Completed'
        ? '#15803D'
        : t.priority === 'Urgent'
          ? '#B91C1C'
          : '#3730A3',
    borderColor: 'transparent',
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Delivery & Execution"
        title={viewMode === 'projects' ? 'Projects & Milestones' : 'Tasks & Deliverables'}
        subtitle="Manage client projects, track milestone completion, and execute tasks across Kanban, List, and Calendar views."
        actions={
          <>
            <div className="flex rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              {(
                [
                  ['projects', 'Projects', CheckCircle2],
                  ['kanban', 'Kanban', FolderKanban],
                  ['list', 'List', List],
                  ['calendar', 'Calendar', CalendarDays],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`inline-flex items-center gap-1 rounded-[5px] px-2.5 py-1.5 font-medium ${
                    viewMode === id ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#3730A3]" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>

            {canManageProjects && (
              <>
                <button
                  type="button"
                  onClick={() => setProjModalOpen(true)}
                  className="lux-btn-secondary inline-flex items-center gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> New Project
                </button>
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(true)}
                  className="lux-btn-primary inline-flex items-center gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Assign Task
                </button>
              </>
            )}
          </>
        }
      />

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter tasks..."
            className="lux-input py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value as 'all-clients' | 'active-client');
            setPage(1);
          }}
          className="lux-input w-auto"
        >
          <option value="all-clients">All Accessible Clients</option>
          <option value="active-client">Only {activeClient.businessName}</option>
        </select>

        <select
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(1);
          }}
          className="lux-input w-auto"
        >
          <option value="All">All Projects</option>
          {visibleProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as 'All' | TaskPriority);
            setPage(1);
          }}
          className="lux-input w-auto"
        >
          <option value="All">All Priorities</option>
          {TASK_PRIORITIES.map((pr) => (
            <option key={pr} value={pr}>
              {pr}
            </option>
          ))}
        </select>
      </div>

      {/* VIEW 1: KANBAN BOARD */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TASK_STATUSES.map((col) => {
            const colTasks = visibleTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedTaskId) {
                    updateTaskStatus(draggedTaskId, col);
                    notify('success', `Moved task to ${col}.`);
                    setDraggedTaskId(null);
                  }
                }}
                className="lux-card flex min-h-[340px] flex-col gap-3 bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    {col}
                  </span>
                  <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-bold text-[#0F172A]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((t) => {
                    const client = state.clients.find((c) => c.id === t.clientId);
                    const member = state.team.find((m) => m.id === t.assignedMemberId);
                    const project = state.projects.find((p) => p.id === t.projectId);
                    return (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={() => setDraggedTaskId(t.id)}
                        onClick={() => setActiveTaskId(t.id)}
                        className="cursor-pointer rounded-[9px] border border-[#E2E8F0] bg-white p-3 text-xs shadow-2xs transition hover:border-[#3730A3]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-[10.5px] font-semibold text-[#3730A3]">
                            {client?.businessName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(
                              t.priority
                            )}`}
                          >
                            {t.priority}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold text-[#0F172A]">{t.title}</div>
                        {project && (
                          <div className="mt-1 truncate text-[10.5px] text-[#64748B]">
                            Project: {project.name}
                          </div>
                        )}
                        <div className="mt-2.5 flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-[10.5px] text-[#64748B]">
                          <span>{member?.fullName || 'Team'}</span>
                          <div className="flex items-center gap-2">
                            {t.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <Paperclip className="h-3 w-3" /> {t.attachments.length}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5">
                              <MessageSquare className="h-3 w-3" /> {(t.comments || []).length}
                            </span>
                            <span>{t.dueDate}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: PROJECTS & MILESTONES */}
      {viewMode === 'projects' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleProjects.map((p) => {
            const client = state.clients.find((c) => c.id === p.clientId);
            const lead = state.team.find((m) => m.id === p.leadMemberId);
            const projTasks = state.tasks.filter((t) => t.projectId === p.id);
            const completedTasks = projTasks.filter((t) => t.status === 'Completed').length;
            const completedMilestones = p.milestones.filter((m) => m.completed).length;
            const totalItems = Math.max(1, projTasks.length + p.milestones.length);
            const progressPct = Math.round(((completedTasks + completedMilestones) / totalItems) * 100);

            return (
              <div key={p.id} className="lux-card space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                      {client?.businessName} • Lead: {lead?.fullName || 'Agency'}
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#0F172A]">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">{p.description}</p>
                  </div>
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-semibold">
                    {p.status}
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-[#64748B]">
                      Progress ({completedTasks}/{projTasks.length} tasks • {completedMilestones}/
                      {p.milestones.length} milestones)
                    </span>
                    <span className="font-bold text-[#3730A3]">{progressPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div className="h-full rounded-full bg-[#3730A3]" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Milestones (Due {p.dueDate})
                  </div>
                  {p.milestones.map((ms) => (
                    <button
                      key={ms.id}
                      type="button"
                      onClick={() => toggleMilestone(p.id, ms.id)}
                      className="flex w-full items-center justify-between rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-left text-xs hover:border-[#3730A3]"
                    >
                      <span className="flex items-center gap-2">
                        {ms.completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-[#64748B]" />
                        )}
                        <span className={ms.completed ? 'line-through text-[#64748B]' : 'text-[#0F172A]'}>
                          {ms.title}
                        </span>
                      </span>
                      <span className="text-[10.5px] text-[#64748B]">{ms.dueDate}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: LIST VIEW + TEAM ACTIVITY TIMELINE */}
      {viewMode === 'list' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lux-table-wrap lg:col-span-8">
            {visibleTasks.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No matching tasks"
                  description="Adjust your search or priority filters, or assign a new task."
                />
              </div>
            ) : (
              <>
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>
                        <SortHeader
                          label="Task & Project"
                          active={sortBy === 'title'}
                          direction={sortDir}
                          onClick={() => toggleTaskSort('title')}
                        />
                      </th>
                      <th>Client</th>
                      <th>Assignee</th>
                      <th>
                        <SortHeader
                          label="Priority"
                          active={sortBy === 'priority'}
                          direction={sortDir}
                          onClick={() => toggleTaskSort('priority')}
                        />
                      </th>
                      <th>Status</th>
                      <th>
                        <SortHeader
                          label="Due"
                          active={sortBy === 'dueDate'}
                          direction={sortDir}
                          onClick={() => toggleTaskSort('dueDate')}
                        />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedTasks.map((t) => {
                      const client = state.clients.find((c) => c.id === t.clientId);
                      const member = state.team.find((m) => m.id === t.assignedMemberId);
                      const proj = state.projects.find((p) => p.id === t.projectId);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => setActiveTaskId(t.id)}
                          className="cursor-pointer"
                        >
                          <td>
                            <div className="font-medium text-[#0F172A]">{t.title}</div>
                            <div className="text-[10.5px] text-[#64748B]">
                              {proj ? proj.name : 'General Task'} • {(t.comments || []).length} comments
                            </div>
                          </td>
                          <td className="text-xs text-[#64748B]">{client?.businessName}</td>
                          <td className="text-xs text-[#64748B]">{member?.fullName || 'Team'}</td>
                          <td>
                            <StatusBadge label={t.priority} />
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <select
                              value={t.status}
                              onChange={(e) => {
                                updateTaskStatus(t.id, e.target.value as TaskStatus);
                                notify('success', `Moved to ${e.target.value}.`);
                              }}
                              className="lux-input py-1 text-xs"
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="text-xs text-[#64748B] tabular-nums">{t.dueDate}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <PaginationBar
                  totalItems={visibleTasks.length}
                  page={page}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </>
            )}
          </div>

          <div className="lux-card space-y-3 p-5 lg:col-span-4">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              <Clock className="mr-1.5 inline h-4 w-4 text-[#3730A3]" />
              Agency Activity Timeline
            </h3>
            <div className="space-y-3">
              {state.activity.slice(0, 14).map((act) => (
                <div key={act.id} className="border-l-2 border-[#E2E8F0] pl-3 text-xs">
                  <div className="font-semibold text-[#0F172A]">
                    {act.actorName} <span className="font-normal text-[#64748B]">({act.actorRole})</span>
                  </div>
                  <div className="text-[#0F172A]">
                    {act.action}: <span className="text-[#3730A3]">{act.target}</span>
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">{act.createdAt}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div className="lux-card p-4">
          <FullCalendar
            plugins={[dayGridPlugin]}
            initialView="dayGridMonth"
            height="auto"
            events={calendarEvents}
            eventClick={(info: EventClickArg) => setActiveTaskId(info.event.id)}
          />
        </div>
      )}

      {/* TASK DETAIL MODAL (Comments, Attachments, Activity History) */}
      {activeTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                  {state.clients.find((c) => c.id === activeTask.clientId)?.businessName} • Due {activeTask.dueDate}
                </div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">{activeTask.title}</h3>
              </div>
              <button type="button" onClick={() => setActiveTaskId(null)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={`rounded px-2 py-0.5 font-semibold ${priorityBadgeClass(activeTask.priority)}`}>
                Priority: {activeTask.priority}
              </span>
              <select
                value={activeTask.status}
                onChange={(e) => updateTaskStatus(activeTask.id, e.target.value as TaskStatus)}
                className="lux-input w-auto text-xs font-semibold"
              >
                {TASK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
              {activeTask.description || 'No description provided.'}
            </p>

            {activeTask.attachments.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-[#64748B]">Attachments</div>
                <div className="flex flex-wrap gap-2">
                  {activeTask.attachments.map((att) => (
                    <span key={att.id} className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                      <Paperclip className="h-3 w-3 text-[#3730A3]" /> {att.name} ({att.sizeLabel})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Task Comments */}
            <div className="space-y-2 border-t border-[#E2E8F0] pt-3 text-xs">
              <div className="font-semibold text-[#0F172A]">
                Comments ({(activeTask.comments || []).length})
              </div>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {(activeTask.comments || []).map((c) => (
                  <div key={c.id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <div className="flex justify-between text-[10.5px] text-[#64748B]">
                      <strong className="text-[#0F172A]">{c.authorName} ({c.authorRole})</strong>
                      <span>{c.createdAt}</span>
                    </div>
                    <p className="mt-1 text-[#0F172A]">{c.body}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={submitComment} className="flex gap-2">
                <input
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Write a comment or feedback note..."
                  className="lux-input flex-1 text-xs"
                />
                <button type="submit" className="lux-btn-primary inline-flex items-center gap-1 text-xs">
                  <Send className="h-3.5 w-3.5" /> Post
                </button>
              </form>
            </div>

            {/* Task History */}
            <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs">
              <div className="font-semibold text-[#64748B]">Activity History</div>
              {(activeTask.history || []).map((h) => (
                <div key={h.id} className="flex justify-between text-[11px] text-[#64748B]">
                  <span>{h.summary}</span>
                  <span>{h.timestamp}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CREATE PROJECT MODAL */}
      {projModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={submitProject} className="lux-card w-full max-w-lg space-y-3 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">Create Client Project</h3>
              <button type="button" onClick={() => setProjModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Project Name *</label>
                <input value={projName} onChange={(e) => setProjName(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Client</label>
                <select value={projClientId} onChange={(e) => setProjClientId(e.target.value)} className="lux-input">
                  {accessibleClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Project Lead</label>
                <select value={projLeadId} onChange={(e) => setProjLeadId(e.target.value)} className="lux-input">
                  {state.team.map((m) => (
                    <option key={m.id} value={m.id}>{m.fullName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Start Date</label>
                <input type="date" value={projStart} onChange={(e) => setProjStart(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Target Due Date</label>
                <input type="date" value={projDue} onChange={(e) => setProjDue(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Status</label>
                <select value={projStatus} onChange={(e) => setProjStatus(e.target.value as ProjectStatus)} className="lux-input">
                  {(['Planning', 'Active', 'On Hold', 'Completed'] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Description</label>
                <textarea rows={2} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} className="lux-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Milestones (one per line)</label>
                <textarea rows={3} value={projMilestonesText} onChange={(e) => setProjMilestonesText(e.target.value)} className="lux-input" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setProjModalOpen(false)} className="lux-btn-secondary text-xs">Cancel</button>
              <button type="submit" className="lux-btn-primary text-xs">Create Project</button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGN TASK MODAL */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={submitTask} className="lux-card w-full max-w-lg space-y-3 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">Assign Task</h3>
              <button type="button" onClick={() => setTaskModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Task Name *</label>
                <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Client</label>
                <select value={taskClientId} onChange={(e) => setTaskClientId(e.target.value)} className="lux-input">
                  {accessibleClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Project (Optional)</label>
                <select value={taskProjectId} onChange={(e) => setTaskProjectId(e.target.value)} className="lux-input">
                  <option value="">General Client Task</option>
                  {clientProjectsForTaskForm.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Assignee</label>
                <select value={taskAssigneeId} onChange={(e) => setTaskAssigneeId(e.target.value)} className="lux-input">
                  {state.team.map((m) => (
                    <option key={m.id} value={m.id}>{m.fullName} ({m.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Priority</label>
                <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as TaskPriority)} className="lux-input">
                  {TASK_PRIORITIES.map((pr) => (
                    <option key={pr} value={pr}>{pr}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Due Date</label>
                <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="lux-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Description</label>
                <textarea rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} className="lux-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-semibold">
                  <Paperclip className="h-3.5 w-3.5 text-[#3730A3]" /> Attach Files
                  <input type="file" multiple className="hidden" onChange={handleAttachmentSelect} />
                </label>
                {taskAttachments.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {taskAttachments.map((a) => (
                      <span key={a.id} className="rounded border border-[#E2E8F0] px-2 py-0.5 text-[11px]">
                        {a.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTaskModalOpen(false)} className="lux-btn-secondary text-xs">Cancel</button>
              <button type="submit" className="lux-btn-primary text-xs">Create Task</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
