import { useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin, { type DateClickArg } from '@fullcalendar/interaction';
import type { EventClickArg, EventDropArg } from '@fullcalendar/core';
import { Calendar as CalendarIcon, Copy, Plus, Trash2, Edit3, X } from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import type {
  AgencyContentType,
  AgencyPost,
  AgencyPostStatus,
  SocialChannel,
} from '../../types/agency';

const CHANNELS: SocialChannel[] = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'Twitter/X',
  'Threads',
  'Pinterest',
  'TikTok',
];

const CATEGORIES = ['Promotional', 'Educational', 'Behind the Scenes', 'Festival', 'Testimonial'];
const STATUSES: AgencyPostStatus[] = [
  'Draft',
  'Internal Review',
  'Pending Approval',
  'Changes Requested',
  'Approved',
  'Ready to Publish',
  'Scheduled',
  'Published',
  'Rejected',
];
const CONTENT_TYPES: AgencyContentType[] = [
  'Reels',
  'Stories',
  'Carousels',
  'Single Images',
  'Videos',
  'Promotional Posts',
  'Educational Posts',
];

export function ClientCalendarPage({
  onQuickCreateForDate,
  onEditPost,
  notify,
}: {
  onQuickCreateForDate: (dateStr: string) => void;
  onEditPost: (post: AgencyPost) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    activeClient,
    activeClientPosts,
    currentUser,
    reschedulePost,
    duplicatePost,
    deletePost,
    reviewPost,
  } = useAgency();

  const calRef = useRef<FullCalendar | null>(null);
  const [view, setView] = useState<'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek'>('dayGridMonth');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [memberFilter, setMemberFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedPost, setSelectedPost] = useState<AgencyPost | null>(null);

  const filteredPosts = useMemo(() => {
    return activeClientPosts.filter((p) => {
      if (platformFilter !== 'All' && p.platform !== platformFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (memberFilter !== 'All' && p.assignedMemberId !== memberFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (typeFilter !== 'All' && p.contentType !== typeFilter) return false;
      if (dateFilter && p.scheduledDate !== dateFilter) return false;
      return true;
    });
  }, [activeClientPosts, platformFilter, categoryFilter, memberFilter, statusFilter, typeFilter, dateFilter]);

  const events = useMemo(
    () =>
      filteredPosts
        .filter((p) => p.scheduledDate)
        .map((p) => ({
          id: p.id,
          title: `${p.platform} • ${p.title}`,
          start: `${p.scheduledDate}T${p.scheduledTime || '10:00'}:00`,
          backgroundColor:
            p.status === 'Published'
              ? '#F0FDF4'
              : p.status === 'Scheduled'
                ? '#EEF2FF'
                : p.status === 'Pending Approval'
                  ? '#FFFBEB'
                  : '#F1F5F9',
          borderColor: '#CBD5E1',
          textColor: '#0F172A',
          extendedProps: { post: p },
        })),
    [filteredPosts]
  );

  function switchCalView(next: 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek') {
    setView(next);
    calRef.current?.getApi().changeView(next);
  }

  function handleDateClick(arg: DateClickArg) {
    if (!currentUser.permissions.createPosts) return;
    onQuickCreateForDate(arg.dateStr.slice(0, 10));
  }

  function handleEventClick(arg: EventClickArg) {
    const post = arg.event.extendedProps.post as AgencyPost;
    setSelectedPost(post);
  }

  function handleEventDrop(arg: EventDropArg) {
    if (!currentUser.permissions.schedulePosts && !currentUser.permissions.editPosts) {
      arg.revert();
      notify('error', 'Your role does not allow rescheduling posts.');
      return;
    }
    const post = arg.event.extendedProps.post as AgencyPost;
    const newDate = arg.event.start?.toISOString().slice(0, 10) || post.scheduledDate;
    reschedulePost(post.id, newDate);
    notify('success', `Rescheduled "${post.title}" to ${newDate}.`);
  }

  return (
    <div className="space-y-4">
      <div className="lux-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-[#3730A3]" />
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {activeClient.businessName} — Content Calendar
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Client-isolated schedule • Drag &amp; drop posts to reschedule
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              {(
                [
                  ['dayGridMonth', 'Monthly'],
                  ['timeGridWeek', 'Weekly'],
                  ['timeGridDay', 'Daily'],
                  ['listWeek', 'List'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => switchCalView(v)}
                  className={`rounded-[6px] px-2.5 py-1 font-semibold ${
                    view === v ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {currentUser.permissions.createPosts && (
              <button
                type="button"
                onClick={() => onQuickCreateForDate(new Date().toISOString().slice(0, 10))}
                className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add Post
              </button>
            )}
          </div>
        </div>

        {/* Multi-Dimensional Filters */}
        <div className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3 sm:grid-cols-5">
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Platforms</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Content Types</option>
            {CONTENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Team Members</option>
            {state.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lux-input px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              const val = e.target.value;
              setDateFilter(val);
              if (val) calRef.current?.getApi().gotoDate(val);
            }}
            aria-label="Filter by scheduled date"
            className="lux-input px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="lux-card p-4">
        <FullCalendar
          ref={calRef}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
          height="auto"
          editable={Boolean(currentUser.permissions.schedulePosts || currentUser.permissions.editPosts)}
          events={events}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
        />
      </div>

      {selectedPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-5 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#3730A3]">
                  {selectedPost.platform} • {selectedPost.contentType}
                </div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {selectedPost.title}
                </h3>
                <div className="text-xs text-[#64748B]">
                  {selectedPost.scheduledDate} at {selectedPost.scheduledTime} •{' '}
                  <strong>{selectedPost.status}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs whitespace-pre-line">
              {selectedPost.caption}
            </p>
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <div className="flex gap-2">
                {currentUser.permissions.approvePosts && (
                  <button
                    type="button"
                    onClick={() => {
                      reviewPost(selectedPost.id, 'Approved', 'Approved from calendar.');
                      setSelectedPost(null);
                      notify('success', 'Post approved.');
                    }}
                    className="lux-btn-secondary px-3 py-1.5 text-xs text-[#15803D]"
                  >
                    Approve
                  </button>
                )}
                {currentUser.permissions.createPosts && (
                  <button
                    type="button"
                    onClick={async () => {
                      await duplicatePost(selectedPost.id);
                      setSelectedPost(null);
                      notify('success', `Duplicated "${selectedPost.title}" as a draft.`);
                    }}
                    className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                )}
                {currentUser.permissions.editPosts && (
                  <button
                    type="button"
                    onClick={() => {
                      onEditPost(selectedPost);
                      setSelectedPost(null);
                    }}
                    className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Post
                  </button>
                )}
              </div>
              {currentUser.permissions.editPosts && (
                <button
                  type="button"
                  onClick={() => {
                    deletePost(selectedPost.id);
                    setSelectedPost(null);
                    notify('info', 'Post deleted.');
                  }}
                  className="inline-flex items-center gap-1 rounded-[7px] border border-[#B91C1C]/40 px-3 py-1.5 text-xs text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
