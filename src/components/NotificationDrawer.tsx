import { Bell, CheckCheck, X, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useAgency } from '../context/AgencyContext';
import type { AgencyNavId } from '../types/agency';

export function NotificationBellDrawer({
  onNavigate,
}: {
  onNavigate: (nav: AgencyNavId) => void;
}) {
  const {
    state,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    setActiveClientId,
  } = useAgency();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const items = state.notifications.filter((n) => (filter === 'unread' ? !n.read : true));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Notifications"
        className="relative rounded-[7px] border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
      >
        <Bell className="h-4 w-4 stroke-[1.6]" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#3730A3] px-1 text-[9.5px] font-bold text-white">
            {unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Notifications ({unreadNotificationsCount} unread)
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Approvals, task updates, messages, and agency alerts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2.5 text-xs">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    filter === 'all' ? 'bg-[#0F172A] text-white' : 'text-[#64748B]'
                  }`}
                >
                  All ({state.notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('unread')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    filter === 'unread' ? 'bg-[#0F172A] text-white' : 'text-[#64748B]'
                  }`}
                >
                  Unread ({unreadNotificationsCount})
                </button>
              </div>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 font-semibold text-[#3730A3] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center text-xs text-[#64748B]">
                  You&apos;re all caught up.
                </div>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3.5 text-xs transition ${
                      n.read
                        ? 'border-[#E2E8F0] bg-white'
                        : 'border-[#3730A3]/40 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                        {n.category}
                      </span>
                      <span className="text-[10.5px] text-[#64748B]">{n.createdAt}</span>
                    </div>
                    <div className="mt-1.5 font-semibold text-[#0F172A]">{n.title}</div>
                    <p className="mt-0.5 text-[#64748B]">{n.body}</p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (n.clientId) setActiveClientId(n.clientId);
                          onNavigate(n.targetNav);
                          setOpen(false);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#3730A3] hover:underline"
                      >
                        Open <ArrowRight className="h-3 w-3" />
                      </button>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="text-[11px] text-[#64748B] hover:text-[#0F172A]"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
