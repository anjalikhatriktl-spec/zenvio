import { useCallback, useEffect, useState } from 'react';
import {
  LifeBuoy,
  Plus,
  Send,
  Paperclip,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

interface TicketRow {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assigned_admin_name: string;
  resolution_summary: string;
  created_at: string;
  updated_at: string;
}

interface TicketMessage {
  id: string;
  sender_type: 'customer' | 'admin';
  sender_name: string;
  body: string;
  attachment_url: string;
  attachment_name: string;
  created_at: string;
}

interface SupportAccessRequest {
  id: string;
  requested_by_name: string;
  reason: string;
  duration_minutes: number;
  status: string;
  started_at: string;
  expires_at: number;
  created_at: string;
}

export function CustomerSupportPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<TicketRow | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [accessRequests, setAccessRequests] = useState<SupportAccessRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const [newOpen, setNewOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Technical Issues');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium');
  const [messageBody, setMessageBody] = useState('');
  const [attachment, setAttachment] = useState<{ url: string; name: string } | null>(null);

  const [replyBody, setReplyBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, aRes] = await Promise.all([
        apiRequest<{ tickets: TicketRow[]; categories: string[] }>('/api/support/tickets'),
        apiRequest<{ sessions: SupportAccessRequest[] }>('/api/support/access-requests'),
      ]);
      setTickets(tRes.tickets);
      setCategories(tRes.categories);
      setAccessRequests(aRes.sessions);
      if (tRes.tickets.length > 0 && !selectedTicket) {
        const first = tRes.tickets[0];
        setSelectedTicket(first);
        const detail = await apiRequest<{ ticket: TicketRow; messages: TicketMessage[] }>(
          `/api/support/tickets/${first.id}`
        );
        setMessages(detail.messages);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load Support Center.');
    } finally {
      setLoading(false);
    }
  }, [notify, selectedTicket]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function selectTicket(t: TicketRow) {
    setSelectedTicket(t);
    try {
      const detail = await apiRequest<{ ticket: TicketRow; messages: TicketMessage[] }>(
        `/api/support/tickets/${t.id}`
      );
      setSelectedTicket(detail.ticket);
      setMessages(detail.messages);
    } catch {
      notify('error', 'Could not load ticket conversation.');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ url: string; name: string }>('/api/support/upload', {
        method: 'POST',
        body: fd,
      });
      setAttachment(res);
      notify('success', `Attached "${res.name}"`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Attachment upload failed.');
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ticket: TicketRow }>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          category,
          priority,
          message: messageBody,
          attachmentUrl: attachment?.url || '',
          attachmentName: attachment?.name || '',
        }),
      });
      setSubject('');
      setMessageBody('');
      setAttachment(null);
      setNewOpen(false);
      notify('success', 'Support ticket submitted. Our team will respond shortly.');
      await loadAll();
      await selectTicket(res.ticket);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/support/tickets/${selectedTicket.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: replyBody.trim() }),
      });
      setReplyBody('');
      await selectTicket(selectedTicket);
      notify('success', 'Reply sent to Support Team.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAccessDecision(id: string, approve: boolean) {
    try {
      await apiRequest(`/api/support/access-requests/${id}/${approve ? 'approve' : 'revoke'}`, {
        method: 'POST',
      });
      notify('success', approve ? 'Time-limited support access authorized.' : 'Support access revoked.');
      const res = await apiRequest<{ sessions: SupportAccessRequest[] }>('/api/support/access-requests');
      setAccessRequests(res.sessions);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update access request.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="lux-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#F1F5F9]/70 text-[#3730A3]">
            <LifeBuoy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Customer Support &amp; Assistance Center
            </h2>
            <p className="text-xs text-[#64748B]">
              Submit tickets, track issue resolution, and manage temporary diagnostic support access.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNewOpen((o) => !o)}
          className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" /> New Support Ticket
        </button>
      </div>

      {/* Authorized Support Access Requests */}
      {accessRequests.length > 0 && (
        <div className="lux-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Support Diagnostic Access Requests
            </h3>
          </div>
          <div className="space-y-2">
            {accessRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0F172A]">
                    {req.requested_by_name} • {req.duration_minutes} minutes
                  </div>
                  <div className="mt-0.5 text-[#64748B]">Reason: {req.reason}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                    {req.status.replace('_', ' ')}
                  </span>
                  {req.status === 'pending_customer' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAccessDecision(req.id, true)}
                        className="lux-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Authorize
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAccessDecision(req.id, false)}
                        className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                      >
                        <XCircle className="h-3 w-3" /> Decline
                      </button>
                    </>
                  )}
                  {req.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleAccessDecision(req.id, false)}
                      className="rounded-[8px] border border-[#B91C1C]/50 px-3 py-1.5 text-[11px] font-semibold text-[#B91C1C]"
                    >
                      Revoke Access
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {newOpen && (
        <form onSubmit={handleCreateTicket} className="lux-card space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">Create Support Ticket</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
                className="lux-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="lux-input w-full px-3 py-2 text-sm"
              >
                {(categories.length
                  ? categories
                  : ['Login Problems', 'Account Problems', 'Technical Issues', 'Other']
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Description</label>
              <textarea
                rows={4}
                required
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Describe steps to reproduce, expected outcome, and any error details..."
                className="lux-input w-full p-3 text-sm"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F172A]">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                  className="lux-input w-full px-3 py-2 text-sm"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                  Attachment (Optional)
                </label>
                <label className="lux-btn-secondary flex cursor-pointer items-center justify-center gap-1.5 px-3 py-2 text-xs">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>{attachment ? attachment.name : 'Attach Screenshot/Log'}</span>
                  <input type="file" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="lux-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="lux-btn-primary px-4 py-2 text-xs">
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Tickets Master-Detail Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lux-card p-4 lg:col-span-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Your Tickets ({tickets.length})
          </h3>
          {loading && tickets.length === 0 ? (
            <div className="h-32 animate-pulse rounded bg-[#F8FAFC]" />
          ) : tickets.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B]">
              No support tickets yet. Click &ldquo;New Support Ticket&rdquo; if you need help.
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => {
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectTicket(t)}
                    className={`w-full rounded-[8px] border p-3 text-left transition ${
                      active
                        ? 'border-[#3730A3] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">{t.subject}</span>
                      <span className="shrink-0 rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                        {t.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>{t.category}</span>
                      <span>Priority: {t.priority}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lux-card flex flex-col p-5 lg:col-span-7">
          {!selectedTicket ? (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-[#64748B]">
              Select a support ticket to view conversation history.
            </div>
          ) : (
            <div className="flex flex-1 flex-col space-y-4">
              <div className="border-b border-[#E2E8F0] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    {selectedTicket.subject}
                  </h3>
                  <span className="rounded-full bg-[#3730A3]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#312E81]">
                    {selectedTicket.status}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                  <span>Category: {selectedTicket.category}</span>
                  <span>•</span>
                  <span>Priority: {selectedTicket.priority}</span>
                  {selectedTicket.assigned_admin_name && (
                    <>
                      <span>•</span>
                      <span>Agent: {selectedTicket.assigned_admin_name}</span>
                    </>
                  )}
                </div>
              </div>

              {selectedTicket.resolution_summary && (
                <div className="rounded-[8px] border border-[#15803D]/35 bg-[#15803D]/10 p-3 text-xs text-[#3F5C47]">
                  <strong>Resolution Summary:</strong> {selectedTicket.resolution_summary}
                </div>
              )}

              <div className="max-h-80 flex-1 space-y-3 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[9px] border p-3 text-xs ${
                      m.sender_type === 'admin'
                        ? 'border-[#3730A3]/35 bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#0F172A]">
                        {m.sender_name}{' '}
                        {m.sender_type === 'admin' && (
                          <span className="ml-1 rounded bg-[#3730A3] px-1.5 py-0.5 text-[9px] text-white">
                            Support Team
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-[#64748B]">
                        <Clock className="h-3 w-3" /> {m.created_at}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line leading-relaxed text-[#0F172A]">
                      {m.body}
                    </p>
                    {m.attachment_url && (
                      <a
                        href={m.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#3730A3] hover:underline"
                      >
                        <Paperclip className="h-3 w-3" /> {m.attachment_name || 'Attachment'}
                      </a>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleReply} className="flex gap-2 border-t border-[#E2E8F0] pt-3">
                <input
                  type="text"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Write a reply to ZENVIO Support..."
                  className="lux-input flex-1 px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={submitting || !replyBody.trim()}
                  className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                >
                  <Send className="h-3.5 w-3.5" /> Reply
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
