import { useMemo, useState } from 'react';
import {
  MessageSquare,
  Plus,
  Send,
  Lock,
  Globe,
  Search,
  X,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';

export function CommunicationHubPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    accessibleClients,
    activeClient,
    createThread,
    sendThreadMessage,
  } = useAgency();

  const [scope, setScope] = useState<'all-clients' | 'active-client'>('all-clients');
  const [channelFilter, setChannelFilter] = useState<'All' | 'Client Thread' | 'Internal Team'>('All');
  const [search, setSearch] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyVisibility, setReplyVisibility] = useState<'Client Visible' | 'Internal Only'>(
    'Client Visible'
  );

  // New Thread Modal
  const [newOpen, setNewOpen] = useState(false);
  const [newClientId, setNewClientId] = useState(activeClient.id);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<'Client Thread' | 'Internal Team'>('Client Thread');
  const [newInitialMsg, setNewInitialMsg] = useState('');

  const allowedClientIds = useMemo(
    () => new Set(accessibleClients.map((c) => c.id)),
    [accessibleClients]
  );

  const threads = useMemo(() => {
    const q = search.toLowerCase().trim();
    return state.threads.filter((t) => {
      if (!allowedClientIds.has(t.clientId)) return false;
      if (scope === 'active-client' && t.clientId !== activeClient.id) return false;
      if (channelFilter !== 'All' && t.channelType !== channelFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.threads, allowedClientIds, scope, activeClient.id, channelFilter, search]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || threads[0] || null,
    [threads, selectedThreadId]
  );

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || !replyBody.trim()) return;
    const effectiveVisibility =
      activeThread.channelType === 'Internal Team' ? 'Internal Only' : replyVisibility;
    sendThreadMessage(activeThread.id, replyBody, effectiveVisibility);
    setReplyBody('');
    notify('success', `Message posted (${effectiveVisibility}).`);
  }

  function handleCreateThread(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) {
      notify('error', 'Thread subject is required.');
      return;
    }
    createThread({
      clientId: newClientId,
      title: newTitle,
      channelType: newType,
      initialMessage: newInitialMsg,
    });
    notify('success', `Started ${newType}: "${newTitle.trim()}".`);
    setNewTitle('');
    setNewInitialMsg('');
    setNewOpen(false);
  }

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="h-4 w-4 text-[#3730A3]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              ZENVIO Communication Hub
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Organize client-shared threads separately from private internal agency team discussions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'all-clients' | 'active-client')}
            className="lux-input w-auto text-xs"
          >
            <option value="all-clients">All Accessible Clients</option>
            <option value="active-client">Only {activeClient.businessName}</option>
          </select>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}
            className="lux-input w-auto text-xs"
          >
            <option value="All">All Channels</option>
            <option value="Client Thread">Client Threads</option>
            <option value="Internal Team">Internal Team Only</option>
          </select>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Conversation
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Thread List */}
        <div className="lux-card flex flex-col gap-3 p-4 lg:col-span-4">
          <div className="relative">
            <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
          </div>

          <div className="space-y-2">
            {threads.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                No conversations match your filter.
              </div>
            ) : (
              threads.map((t) => {
                const client = state.clients.find((c) => c.id === t.clientId);
                const selected = activeThread?.id === t.id;
                const last = t.messages[t.messages.length - 1];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThreadId(t.id)}
                    className={`w-full rounded-[9px] border p-3 text-left text-xs transition ${
                      selected
                        ? 'border-[#3730A3] bg-[#EEF2FF]/70'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#3730A3]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#3730A3]">
                        {client?.businessName}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                        {t.channelType === 'Internal Team' ? (
                          <Lock className="h-2.5 w-2.5 text-[#B91C1C]" />
                        ) : (
                          <Globe className="h-2.5 w-2.5 text-[#15803D]" />
                        )}
                        {t.channelType === 'Internal Team' ? 'Internal' : 'Client'}
                      </span>
                    </div>
                    <div className="mt-1 font-bold text-[#0F172A]">{t.title}</div>
                    {last && (
                      <p className="mt-1 truncate text-[11px] text-[#64748B]">
                        {last.senderName}: {last.body}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Thread Messages */}
        <div className="lux-card flex min-h-[420px] flex-col justify-between p-5 lg:col-span-8">
          {!activeThread ? (
            <div className="m-auto text-center text-xs text-[#64748B]">
              Select a thread or start a new conversation.
            </div>
          ) : (
            <>
              <div className="border-b border-[#E2E8F0] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                      {state.clients.find((c) => c.id === activeThread.clientId)?.businessName} •{' '}
                      {activeThread.channelType}
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#0F172A]">
                      {activeThread.title}
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    Updated {activeThread.updatedAt}
                  </span>
                </div>
              </div>

              <div className="my-4 flex-1 space-y-3 overflow-y-auto">
                {activeThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 text-xs ${
                      m.visibility === 'Internal Only'
                        ? 'border-[#B45309]/40 bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F172A]">
                        {m.senderName}{' '}
                        <span className="font-normal text-[#64748B]">({m.senderRole})</span>
                      </span>
                      <div className="flex items-center gap-2 text-[10.5px]">
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            m.visibility === 'Internal Only'
                              ? 'bg-[#B45309]/15 text-[#312E81]'
                              : 'bg-[#15803D]/15 text-[#15803D]'
                          }`}
                        >
                          {m.visibility}
                        </span>
                        <span className="text-[#64748B]">{m.createdAt}</span>
                      </div>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-[#0F172A]">{m.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSend} className="space-y-2 border-t border-[#E2E8F0] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {activeThread.channelType === 'Client Thread' ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[#64748B]">Message Visibility:</span>
                      {(['Client Visible', 'Internal Only'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setReplyVisibility(v)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                            replyVisibility === v
                              ? 'bg-[#0F172A] text-white'
                              : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#312E81]">
                      Internal Team Thread — Messages are hidden from Client Portal.
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write a message..."
                    className="lux-input flex-1 text-xs"
                  />
                  <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 text-xs">
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={handleCreateThread} className="lux-card w-full max-w-md space-y-3 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">Start Conversation</h3>
              <button type="button" onClick={() => setNewOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Client</label>
                <select value={newClientId} onChange={(e) => setNewClientId(e.target.value)} className="lux-input">
                  {accessibleClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Thread Type</label>
                <select value={newType} onChange={(e) => setNewType(e.target.value as typeof newType)} className="lux-input">
                  <option value="Client Thread">Client Thread (Shared with Client Portal)</option>
                  <option value="Internal Team">Internal Team Only</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Subject *</label>
                <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Initial Message</label>
                <textarea rows={3} value={newInitialMsg} onChange={(e) => setNewInitialMsg(e.target.value)} className="lux-input" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewOpen(false)} className="lux-btn-secondary text-xs">Cancel</button>
              <button type="submit" className="lux-btn-primary text-xs">Create Thread</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
