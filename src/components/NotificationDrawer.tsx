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
        className="relative rounded-[6px] border border-[#E9E3D9] bg-white p-1.5 text-[#77736C] transition-colors hover:bg-[#FAF8F4] hover:text-[#252525]"
      >
        <Bell className="h-3.5 w-3.5 stroke-[1.6]" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#A98555] px-1 text-[9.5px] font-semibold text-white">
            {unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#252525]/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[#E9E3D9] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E9E3D9] px-5 py-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#252525]">
                  Notifications ({unreadNotificationsCount} unread)
                </h2>
                <p className="text-[11px] text-[#77736C]">
                  Approvals, task updates, messages, and agency alerts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-[#77736C] hover:bg-[#F6F4EF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-[#E9E3D9] bg-[#F6F4EF] px-5 py-2.5 text-xs">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    filter === 'all' ? 'bg-[#252525] text-white' : 'text-[#77736C]'
                  }`}
                >
                  All ({state.notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('unread')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    filter === 'unread' ? 'bg-[#252525] text-white' : 'text-[#77736C]'
                  }`}
                >
                  Unread ({unreadNotificationsCount})
                </button>
              </div>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 font-semibold text-[#A98555] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E9E3D9] bg-[#F6F4EF] p-8 text-center text-xs text-[#77736C]">
                  You&apos;re all caught up.
                </div>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3.5 text-xs transition ${
                      n.read
                        ? 'border-[#E9E3D9] bg-white'
                        : 'border-[#A98555]/40 bg-[#F6F4EF]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-[#EFECE5] px-2 py-0.5 text-[10px] font-semibold text-[#252525]">
                        {n.category}
                      </span>
                      <span className="text-[10.5px] text-[#77736C]">{n.createdAt}</span>
                    </div>
                    <div className="mt-1.5 font-semibold text-[#252525]">{n.title}</div>
                    <p className="mt-0.5 text-[#77736C]">{n.body}</p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (n.clientId) setActiveClientId(n.clientId);
                          onNavigate(n.targetNav);
                          setOpen(false);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#A98555] hover:underline"
                      >
                        Open <ArrowRight className="h-3 w-3" />
                      </button>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="text-[11px] text-[#77736C] hover:text-[#252525]"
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
