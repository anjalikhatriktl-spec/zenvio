import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin, { type DateClickArg } from '@fullcalendar/interaction';
import type { EventClickArg, EventDropArg, EventContentArg } from '@fullcalendar/core';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Copy,
  Trash2,
  Edit3,
  X,
  Calendar as CalendarIcon,
  Filter,
  Search,
  Lightbulb,
  FileEdit,
  Clock,
  ShieldAlert,
  Tag,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PLATFORMS, POST_STATUSES, STATUS_META, CONTENT_CATEGORIES } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Campaign, Platform, Post, PostStatus, SocialAccount } from '../types';

interface CalendarPageProps {
  canEdit: boolean;
  canApprove: boolean;
  canDelete: boolean;
  onAddPostForDate: (dateStr: string) => void;
  onEditPost: (post: Post) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type CalendarViewType = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek' | 'timeline';

export function CalendarPage({
  canEdit,
  canApprove,
  canDelete,
  onAddPostForDate,
  onEditPost,
  notify,
}: CalendarPageProps) {
  const calendarRef = useRef<FullCalendar | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);

  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [accountFilter, setAccountFilter] = useState<string>('All');
  const [campaignFilter, setCampaignFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [search, setSearch] = useState<string>('');

  const [activeView, setActiveView] = useState<CalendarViewType>('dayGridMonth');
  const [currentTitle, setCurrentTitle] = useState('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (platformFilter !== 'All') params.set('platform', platformFilter);
      if (accountFilter !== 'All') params.set('accountId', accountFilter);
      if (campaignFilter !== 'All') params.set('campaignId', campaignFilter);
      if (categoryFilter !== 'All') params.set('category', categoryFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const [postRes, accRes, campRes] = await Promise.all([
        apiRequest<{ posts: Post[] }>(`/api/posts?${params.toString()}`),
        apiRequest<{ accounts: SocialAccount[] }>('/api/accounts'),
        apiRequest<{ campaigns: Campaign[] }>('/api/campaigns'),
      ]);
      setPosts(postRes.posts);
      setAccounts(accRes.accounts);
      setCampaigns(campRes.campaigns);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load calendar posts.');
    } finally {
      setLoading(false);
    }
  }, [platformFilter, accountFilter, campaignFilter, categoryFilter, statusFilter, search, notify]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const events = useMemo(() => {
    return posts
      .filter((p) => p.scheduledDate)
      .map((p) => {
        const date = p.scheduledDate;
        const time = p.scheduledTime || '10:00';
        const st = STATUS_META[p.status] || STATUS_META.Draft;
        return {
          id: p.id,
          title: p.title,
          start: `${date}T${time}:00`,
          backgroundColor: st.calendarBg,
          borderColor: st.calendarBorder,
          textColor: '#0F172A',
          extendedProps: { post: p },
        };
      });
  }, [posts]);

  const sidebarIdeas = useMemo(() => posts.filter((p) => p.status === 'Idea'), [posts]);
  const sidebarDrafts = useMemo(
    () => posts.filter((p) => p.status === 'Draft' && !p.scheduledDate),
    [posts]
  );
  const sidebarUpcoming = useMemo(
    () => posts.filter((p) => p.status === 'Scheduled' || p.status === 'Approved').slice(0, 5),
    [posts]
  );
  const sidebarPending = useMemo(
    () => posts.filter((p) => p.status === 'In Review' || p.status === 'Revision Required'),
    [posts]
  );

  function switchView(view: CalendarViewType) {
    setActiveView(view);
    if (view !== 'timeline') {
      const api = calendarRef.current?.getApi();
      if (api) {
        api.changeView(view);
        setCurrentTitle(api.view.title);
      }
    }
  }

  function stepCalendar(dir: 'prev' | 'next' | 'today') {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (dir === 'prev') api.prev();
    else if (dir === 'next') api.next();
    else api.today();
    setCurrentTitle(api.view.title);
  }

  async function handleEventDrop(info: EventDropArg) {
    if (!canEdit) {
      info.revert();
      notify('error', 'Your role does not allow rescheduling posts.');
      return;
    }
    const post = info.event.extendedProps.post as Post;
    const start = info.event.start;
    if (!start) {
      info.revert();
      return;
    }

    const yyyy = start.getFullYear();
    const mm = String(start.getMonth() + 1).padStart(2, '0');
    const dd = String(start.getDate()).padStart(2, '0');
    const hh = String(start.getHours()).padStart(2, '0');
    const min = String(start.getMinutes()).padStart(2, '0');
    const newDate = `${yyyy}-${mm}-${dd}`;
    const newTime = activeView === 'dayGridMonth' ? post.scheduledTime || '10:00' : `${hh}:${min}`;

    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledDate: newDate, scheduledTime: newTime }),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      notify('success', `Moved "${post.title}" to ${newDate}`);
    } catch (err) {
      info.revert();
      notify('error', err instanceof Error ? err.message : 'Failed to reschedule post.');
    }
  }

  function handleDateClick(arg: DateClickArg) {
    if (!canEdit) return;
    onAddPostForDate(arg.dateStr.slice(0, 10));
  }

  function handleEventClick(arg: EventClickArg) {
    setSelectedPost(arg.event.extendedProps.post as Post);
  }

  async function handleStatusChange(post: Post, nextStatus: PostStatus) {
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      setSelectedPost(res.post);
      notify('success', `Status updated to ${nextStatus}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update status.');
    }
  }

  async function handleDuplicate(post: Post) {
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${post.id}/duplicate`, {
        method: 'POST',
      });
      setPosts((prev) => [...prev, res.post]);
      setSelectedPost(res.post);
      notify('success', `Duplicated "${post.title}"`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to duplicate post.');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/posts/${deleteTarget.id}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      if (selectedPost?.id === deleteTarget.id) setSelectedPost(null);
      notify('success', `Deleted "${deleteTarget.title}"`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete post.');
    } finally {
      setDeleting(false);
    }
  }

  function renderEventContent(arg: EventContentArg) {
    const post = arg.event.extendedProps.post as Post;
    const st = STATUS_META[post.status] || STATUS_META.Draft;
    return (
      <div
        className={`flex w-full items-center gap-1.5 overflow-hidden rounded-[8px] border px-2 py-1 text-left transition hover:border-[#3730A3]/60 ${st.bg} ${st.border}`}
      >
        <PlatformIcon platform={post.platform} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold text-[#0F172A]">{post.title}</div>
          <div className="flex items-center gap-1 text-[10px] text-[#64748B]">
            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
            <span className="truncate">
              {post.scheduledTime || '10:00'} • {post.status}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="lux-card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => stepCalendar('prev')}
            className="lux-btn-secondary p-2 text-[#64748B] hover:text-[#0F172A]"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => stepCalendar('today')}
            className="lux-btn-secondary px-3.5 py-1.5 text-xs"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepCalendar('next')}
            className="lux-btn-secondary p-2 text-[#64748B] hover:text-[#0F172A]"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h2 className="ml-2 font-display text-base font-bold text-[#0F172A] sm:text-[17px]">
            {activeView === 'timeline' ? 'Chronological Timeline' : currentTitle || 'Content Calendar'}
          </h2>
        </div>

        {/* 5 Calendar Views */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap rounded-[10px] bg-[#F1F5F9]/65 p-1">
            {(
              [
                ['dayGridMonth', 'Monthly'],
                ['timeGridWeek', 'Weekly'],
                ['timeGridDay', 'Daily'],
                ['listWeek', 'List'],
                ['timeline', 'Timeline'],
              ] as Array<[CalendarViewType, string]>
            ).map(([view, label]) => (
              <button
                key={view}
                type="button"
                onClick={() => switchView(view)}
                className={`rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition ${
                  activeView === view
                    ? 'bg-white font-semibold text-[#0F172A] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => onAddPostForDate(new Date().toISOString().slice(0, 10))}
              className="lux-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Post
            </button>
          )}
        </div>
      </div>

      {/* Rich Filters Row */}
      <div className="lux-card space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
            <Filter className="h-3.5 w-3.5" /> Filters:
          </div>
          <div className="relative">
            <Search className="absolute top-2 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search posts..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
          </div>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.account_name} ({a.platform})
              </option>
            ))}
          </select>
          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">All Categories</option>
            {CONTENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">All Statuses</option>
            {POST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E2E8F0] pt-2.5">
          {POST_STATUSES.map((st) => (
            <span
              key={st}
              className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2 py-0.5 text-[10px] font-medium ${STATUS_META[st].bg} ${STATUS_META[st].text} ${STATUS_META[st].border}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_META[st].dot}`} />
              {st}
            </span>
          ))}
        </div>
      </div>

      {/* Main Split: Calendar Surface + Calendar Sidebar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Calendar Surface */}
        <div className="lux-card relative overflow-hidden p-3 sm:p-5 xl:col-span-9">
          {loading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-[#3730A3]" />}

          {activeView === 'timeline' ? (
            <div className="space-y-3">
              {posts.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#64748B]">
                  No posts match the current filters.
                </p>
              ) : (
                posts.map((p) => {
                  const st = STATUS_META[p.status] || STATUS_META.Draft;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPost(p)}
                      className="flex cursor-pointer flex-col justify-between gap-3 rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition hover:border-[#3730A3] sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-24 shrink-0 text-xs font-semibold text-[#3730A3]">
                          {p.scheduledDate || 'Unscheduled'}
                          <div className="text-[11px] font-normal text-[#64748B]">
                            {p.scheduledTime || '--:--'}
                          </div>
                        </div>
                        <PlatformIcon platform={p.platform} />
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">{p.title}</div>
                          <div className="mt-0.5 text-xs text-[#64748B]">
                            {p.contentFormat} • {p.category}
                            {p.campaignName ? ` • ${p.campaignName}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex w-fit items-center gap-1.5 rounded-[8px] border px-2.5 py-0.5 text-[11px] font-medium ${st.bg} ${st.text} ${st.border}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {p.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <FullCalendar
              ref={calendarRef}
              plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
              initialView={activeView}
              headerToolbar={false}
              events={events}
              editable={canEdit}
              droppable={canEdit}
              dayMaxEvents={3}
              height="auto"
              datesSet={(arg) => setCurrentTitle(arg.view.title)}
              dateClick={handleDateClick}
              eventClick={handleEventClick}
              eventDrop={handleEventDrop}
              eventContent={renderEventContent}
            />
          )}
        </div>

        {/* Calendar Sidebar */}
        <aside className="space-y-4 xl:col-span-3">
          {/* Content Ideas */}
          <div className="lux-card p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <Lightbulb className="h-3.5 w-3.5 text-[#3730A3]" /> Content Ideas
              </span>
              <span className="text-[11px] text-[#64748B]">{sidebarIdeas.length}</span>
            </div>
            <div className="space-y-1.5">
              {sidebarIdeas.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">No unscheduled ideas.</p>
              ) : (
                sidebarIdeas.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="flex w-full items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-xs hover:border-[#3730A3]"
                  >
                    <PlatformIcon platform={p.platform} size="sm" />
                    <span className="truncate font-medium text-[#0F172A]">{p.title}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Unscheduled Drafts */}
          <div className="lux-card p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <FileEdit className="h-3.5 w-3.5 text-[#89867F]" /> Unscheduled Drafts
              </span>
              <span className="text-[11px] text-[#64748B]">{sidebarDrafts.length}</span>
            </div>
            <div className="space-y-1.5">
              {sidebarDrafts.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">All drafts have dates assigned.</p>
              ) : (
                sidebarDrafts.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="flex w-full items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-xs hover:border-[#3730A3]"
                  >
                    <PlatformIcon platform={p.platform} size="sm" />
                    <span className="truncate font-medium text-[#0F172A]">{p.title}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Pending Approvals */}
          <div className="lux-card p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#B45309]" /> Pending Approvals
              </span>
              <span className="text-[11px] text-[#64748B]">{sidebarPending.length}</span>
            </div>
            <div className="space-y-1.5">
              {sidebarPending.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">No posts awaiting approval.</p>
              ) : (
                sidebarPending.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="flex w-full items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-xs hover:border-[#3730A3]"
                  >
                    <PlatformIcon platform={p.platform} size="sm" />
                    <span className="truncate font-medium text-[#0F172A]">{p.title}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Upcoming Posts */}
          <div className="lux-card p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <Clock className="h-3.5 w-3.5 text-[#3730A3]" /> Upcoming Queue
              </span>
              <span className="text-[11px] text-[#64748B]">{sidebarUpcoming.length}</span>
            </div>
            <div className="space-y-1.5">
              {sidebarUpcoming.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPost(p)}
                  className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left text-xs hover:border-[#3730A3]"
                >
                  <span className="truncate font-medium text-[#0F172A]">{p.title}</span>
                  <span className="shrink-0 text-[10px] text-[#64748B]">{p.scheduledDate.slice(5)}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Content Categories */}
          <div className="lux-card p-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <Tag className="h-3.5 w-3.5 text-[#3730A3]" /> Content Categories
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CONTENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === cat ? 'All' : cat)}
                  className={`rounded-[7px] border px-2 py-0.5 text-[10px] font-medium transition ${
                    categoryFilter === cat
                      ? 'border-[#3730A3] bg-[#3730A3] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Post Inspector Drawer */}
      {selectedPost && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#0F172A]/35 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-3">
                <PlatformIcon platform={selectedPost.platform as Platform} />
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    {selectedPost.platform} • {selectedPost.contentFormat}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {selectedPost.accountHandle || 'Internal Planning Profile'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPost(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div>
                <h4 className="font-display text-lg font-bold text-[#0F172A]">
                  {selectedPost.title}
                </h4>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A]">
                    <CalendarIcon className="h-3.5 w-3.5 text-[#3730A3]" />
                    {selectedPost.scheduledDate || 'Unscheduled'} •{' '}
                    {selectedPost.scheduledTime || '10:00'} ({selectedPost.timezone})
                  </span>
                  <span className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A]">
                    {selectedPost.category}
                  </span>
                  {selectedPost.campaignName && (
                    <span className="rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9]/60 px-2.5 py-1 font-medium text-[#0F172A]">
                      {selectedPost.campaignName}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                  Workflow Status
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {POST_STATUSES.map((st) => {
                    const disabled =
                      !canEdit || ((st === 'Approved' || st === 'Rejected') && !canApprove);
                    const active = selectedPost.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleStatusChange(selectedPost, st)}
                        className={`rounded-[8px] border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                          active
                            ? 'border-[#3730A3] bg-[#3730A3] text-white'
                            : `${STATUS_META[st].bg} ${STATUS_META[st].text} ${STATUS_META[st].border}`
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Caption
                </div>
                <p className="mt-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm whitespace-pre-line text-[#0F172A]">
                  {selectedPost.caption || 'No caption written yet.'}
                </p>
              </div>

              {selectedPost.hashtags.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Hashtags
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedPost.hashtags.map((t) => (
                      <span
                        key={t}
                        className="rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9]/60 px-2.5 py-0.5 text-xs font-medium text-[#0F172A]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedPost.mediaUrls.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Attached Media
                  </div>
                  <div className="mt-2 overflow-hidden rounded-[10px] border border-[#E2E8F0]">
                    {selectedPost.mediaType === 'video' ? (
                      <video src={selectedPost.mediaUrls[0]} controls className="w-full" />
                    ) : (
                      <img
                        src={selectedPost.mediaUrls[0]}
                        alt={selectedPost.title}
                        className="max-h-56 w-full object-cover"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] p-4">
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleDuplicate(selectedPost)}
                    className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedPost)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onEditPost(selectedPost);
                    setSelectedPost(null);
                  }}
                  className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit Full Post
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Scheduled Post?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Post"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
