import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  XCircle,
  MessageSquare,
  CalendarDays,
  Download,
  ExternalLink,
  ArrowLeft,
  Send,
  Search,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  EmptyState,
  PageHeader,
  PaginationBar,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import type { AgencyPost } from '../../types/agency';

export function ClientApprovalsView({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    activeClient,
    activeClientPosts,
    currentUser,
    reviewPost,
    addPostComment,
    enterClientPortal,
  } = useAgency();

  const [filter, setFilter] = useState<'Pending' | 'All'>('Pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 5;
  const [notes, setNotes] = useState<Record<string, string>>({});

  const posts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return activeClientPosts.filter((p) => {
      const statusMatch =
        filter === 'Pending'
          ? p.status === 'Pending Approval' || p.status === 'Changes Requested' || p.status === 'Draft'
          : true;
      if (!statusMatch) return false;
      if (q && !`${p.title} ${p.caption} ${p.platform}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeClientPosts, filter, search]);

  const pagedPosts = posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function decide(post: AgencyPost, decision: 'Approved' | 'Changes Requested' | 'Rejected') {
    reviewPost(post.id, decision, notes[post.id] || '');
    setNotes((p) => ({ ...p, [post.id]: '' }));
    notify('success', `${post.title} → ${decision}`);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`Review Workflow • ${activeClient.businessName}`}
        title="Client Approvals"
        subtitle="Review content drafts, track revision timestamps, or preview inside the isolated Client Portal."
        actions={
          <>
            <div className="flex rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              {(['Pending', 'All'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setFilter(f);
                    setPage(1);
                  }}
                  className={`rounded-[5px] px-3 py-1 font-medium ${
                    filter === f ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  {f === 'Pending' ? 'Pending Review' : 'All Posts'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => enterClientPortal(activeClient.id)}
              className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#3730A3]" /> Client Portal View
            </button>
          </>
        }
      />

      <div className="relative max-w-xs">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search approval items..."
          className="lux-input py-1.5 pr-3 pl-8 text-xs"
        />
      </div>

      {posts.length === 0 ? (
        <EmptyState
          title="No posts awaiting review"
          description={`All content for ${activeClient.businessName} in this view has been processed.`}
        />
      ) : (
        <div className="space-y-4">
          {pagedPosts.map((post) => (
            <div key={post.id} className="lux-card space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#0F172A]">{post.title}</span>
                    <StatusBadge label={post.status} />
                    <span className="text-[11px] text-[#64748B]">
                      {post.platform} • {post.contentType} • {post.scheduledDate || 'Unscheduled'} • Updated {post.updatedAt}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
                    {post.caption}
                  </p>
                </div>

                {currentUser.permissions.approvePosts && (
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => decide(post, 'Approved')}
                      className="inline-flex items-center gap-1 rounded-[7px] bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(post, 'Changes Requested')}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-[#B45309]/45 bg-[#B45309]/15 px-3 py-1.5 text-xs font-semibold text-[#312E81]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Request Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(post, 'Rejected')}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-[#B91C1C]/45 bg-[#B91C1C]/15 px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>

              {/* Comments & Revision History */}
              {post.comments.length > 0 && (
                <div className="space-y-1.5 border-t border-[#E2E8F0] pt-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Revision &amp; Comment History
                  </div>
                  {post.comments.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 rounded bg-[#F8FAFC] px-3 py-1.5 text-xs">
                      <div>
                        <strong className="text-[#0F172A]">{c.authorName}</strong>{' '}
                        <span className="text-[11px] text-[#3730A3]">({c.decision})</span>:{' '}
                        <span className="text-[#64748B]">{c.comment}</span>
                      </div>
                      <span className="shrink-0 text-[10px] text-[#64748B]">{c.createdAt}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={notes[post.id] || ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [post.id]: e.target.value }))}
                  placeholder="Add comment or revision feedback..."
                  className="lux-input flex-1 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!notes[post.id]?.trim()) return;
                    addPostComment(post.id, notes[post.id]);
                    setNotes((p) => ({ ...p, [post.id]: '' }));
                    notify('info', 'Comment added.');
                  }}
                  className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Comment
                </button>
              </div>
            </div>
          ))}
          <div className="lux-card overflow-hidden">
            <PaginationBar
              totalItems={posts.length}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ==================================================
// MODULE 4: SEPARATE CLIENT-FACING PORTAL
// ==================================================
export function SeparateClientPortal({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    activeClient,
    activeClientPosts,
    activeClientMedia,
    activeClientThreads,
    activeClientInvoices,
    exitClientPortal,
    reviewPost,
    addPostComment,
    sendThreadMessage,
    getAnalyticsForClient,
    currentUser,
  } = useAgency();

  const [tab, setTab] = useState<
    'approvals' | 'calendar' | 'files' | 'conversations' | 'invoices' | 'reports'
  >('approvals');
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [generalFeedback, setGeneralFeedback] = useState('');
  const [threadReply, setThreadReply] = useState<Record<string, string>>({});
  const clientVisibleThreads = activeClientThreads.filter((t) => t.channelType === 'Client Thread');

  const analytics = getAnalyticsForClient(activeClient.id);

  function downloadClientCsvReport() {
    const csv = [
      `Client,${activeClient.businessName}`,
      `Posts Published (Sample),${analytics.postsPublished}`,
      `Total Reach (Sample),${analytics.totalReach}`,
      `Engagement (Sample),${analytics.engagement}`,
      `Follower Growth (Sample),${analytics.followerGrowth}`,
      `Monthly Completion,${analytics.monthlyCompletionPct}%`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.businessName.toLowerCase().replace(/\s+/g, '-')}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Downloaded client performance report CSV.');
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[7px] bg-[#0F172A] text-xs font-semibold text-[#3730A3]">
              {activeClient.businessName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                ZENVIO Client Portal • Private Workspace
              </div>
              <h1 className="font-display text-base font-semibold text-[#0F172A]">
                {activeClient.businessName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex flex-wrap rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              {(
                [
                  ['approvals', 'Approvals'],
                  ['calendar', 'Calendar'],
                  ['files', 'Files'],
                  ['conversations', 'Conversations'],
                  ['invoices', 'Invoices'],
                  ['reports', 'Reports'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-[6px] px-2.5 py-1.5 font-semibold ${
                    tab === id ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {currentUser.role !== 'Client Viewer' && (
              <button
                type="button"
                onClick={exitClientPortal}
                className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Return to Agency View
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-8">
        {tab === 'approvals' && (
          <div className="space-y-4">
            {activeClientPosts.map((post) => (
              <div key={post.id} className="lux-card space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">{post.title}</span>
                      <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold">
                        {post.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      {post.platform} • {post.contentType} • Target Date:{' '}
                      {post.scheduledDate || 'Unscheduled'}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        reviewPost(post.id, 'Approved', feedback[post.id] || '');
                        notify('success', `Approved "${post.title}"`);
                      }}
                      className="inline-flex items-center gap-1 rounded-[7px] bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        reviewPost(post.id, 'Changes Requested', feedback[post.id] || '');
                        notify('info', `Requested changes on "${post.title}"`);
                      }}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-[#B45309]/45 bg-[#B45309]/15 px-3 py-1.5 text-xs font-semibold text-[#312E81]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Request Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        reviewPost(post.id, 'Rejected', feedback[post.id] || '');
                        notify('info', `Rejected "${post.title}"`);
                      }}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-[#B91C1C]/45 bg-[#B91C1C]/15 px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-line rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#0F172A]">
                  {post.caption}
                </p>

                {post.comments.length > 0 && (
                  <div className="space-y-1 border-t border-[#E2E8F0] pt-2">
                    {post.comments.map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                        <div>
                          <strong className="text-[#0F172A]">{c.authorName}</strong>{' '}
                          <span className="text-[#3730A3]">({c.decision})</span>: {c.comment}
                        </div>
                        <span className="shrink-0 text-[10px]">{c.createdAt}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    value={feedback[post.id] || ''}
                    onChange={(e) => setFeedback((p) => ({ ...p, [post.id]: e.target.value }))}
                    placeholder="Write feedback or caption edit notes..."
                    className="lux-input flex-1 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!feedback[post.id]?.trim()) return;
                      addPostComment(post.id, feedback[post.id]);
                      setFeedback((p) => ({ ...p, [post.id]: '' }));
                      notify('success', 'Feedback submitted.');
                    }}
                    className="lux-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Submit Feedback
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'calendar' && (
          <div className="lux-card space-y-4 p-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#3730A3]" />
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Scheduled &amp; Published Content Calendar
              </h2>
            </div>
            <div className="lux-table-wrap">
              <table className="lux-table">
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Title</th>
                    <th>Platform</th>
                    <th>Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClientPosts.map((p) => (
                    <tr key={p.id}>
                      <td className="text-xs">
                        {p.scheduledDate || 'TBD'} • {p.scheduledTime}
                      </td>
                      <td className="font-semibold text-[#0F172A]">{p.title}</td>
                      <td className="text-xs">{p.platform}</td>
                      <td className="text-xs text-[#64748B]">{p.contentType}</td>
                      <td>
                        <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'files' && (
          <div className="lux-card space-y-4 p-5">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              {activeClient.businessName} — Shared Files &amp; Media ({activeClientMedia.length})
            </h2>
            {activeClientMedia.length === 0 ? (
              <p className="text-xs text-[#64748B]">No files shared for {activeClient.businessName} yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {activeClientMedia.map((m) => (
                  <div key={m.id} className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                    {m.kind === 'image' && m.url ? (
                      <img src={m.url} alt={m.name} className="mb-2 h-28 w-full rounded object-cover" />
                    ) : null}
                    <div className="font-semibold text-[#0F172A]">{m.name}</div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">
                      {m.folder} • {m.sizeLabel} • Uploaded {m.createdAt}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'conversations' && (
          <div className="lux-card space-y-4 p-5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Agency–Client Conversations ({activeClient.businessName})
              </h2>
              <p className="text-xs text-[#64748B]">
                Only client-shared threads are visible here; internal agency notes stay strictly private.
              </p>
            </div>
            {clientVisibleThreads.length === 0 ? (
              <p className="text-xs text-[#64748B]">No client conversation threads yet.</p>
            ) : (
              <div className="space-y-4">
                {clientVisibleThreads.map((th) => (
                  <div key={th.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <strong className="text-[#0F172A]">{th.title}</strong>
                      <span className="text-[10.5px] text-[#64748B]">Updated {th.updatedAt}</span>
                    </div>
                    <div className="space-y-2">
                      {th.messages
                        .filter((m) => m.visibility === 'Client Visible')
                        .map((m) => (
                          <div key={m.id} className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs">
                            <div className="flex justify-between text-[10.5px] text-[#64748B]">
                              <strong className="text-[#0F172A]">{m.senderName} ({m.senderRole})</strong>
                              <span>{m.createdAt}</span>
                            </div>
                            <p className="mt-1 text-[#0F172A]">{m.body}</p>
                          </div>
                        ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={threadReply[th.id] || ''}
                        onChange={(e) => setThreadReply((p) => ({ ...p, [th.id]: e.target.value }))}
                        placeholder="Reply to your Account Manager..."
                        className="lux-input flex-1 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!threadReply[th.id]?.trim()) return;
                          sendThreadMessage(th.id, threadReply[th.id], 'Client Visible');
                          setThreadReply((p) => ({ ...p, [th.id]: '' }));
                          notify('success', 'Reply sent to your agency team.');
                        }}
                        className="lux-btn-primary px-3 text-xs"
                      >
                        Send
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'invoices' && (
          <div className="lux-card space-y-4 p-5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Billing &amp; Retainer Invoices (Sample Data)
              </h2>
              <p className="text-xs text-[#64748B]">
                Private billing records scoped exclusively to {activeClient.businessName}.
              </p>
            </div>
            {activeClientInvoices.length === 0 ? (
              <p className="text-xs text-[#64748B]">No sample invoices issued yet.</p>
            ) : (
              <div className="lux-table-wrap">
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Retainer / Item</th>
                      <th>Due Date</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeClientInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="font-mono font-semibold text-[#0F172A]">{inv.invoiceNumber}</td>
                        <td className="text-xs">{inv.retainerLabel}</td>
                        <td className="text-xs text-[#64748B]">{inv.dueDate}</td>
                        <td className="text-xs font-bold">₹{inv.totalAmount.toLocaleString()}</td>
                        <td>
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold">
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'reports' && (
          <div className="lux-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  {activeClient.businessName} — Monthly Performance Report (Sample Data)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Preview &amp; download monthly progress until external OAuth insights are connected.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={downloadClientCsvReport}
                  className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Download CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="lux-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Posts Published</div>
                <div className="text-lg font-bold">{analytics.postsPublished}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Total Reach</div>
                <div className="text-lg font-bold">{analytics.totalReach.toLocaleString()}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Engagement</div>
                <div className="text-lg font-bold">{analytics.engagement.toLocaleString()}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Follower Growth</div>
                <div className="text-lg font-bold">+{analytics.followerGrowth}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Monthly Goal</div>
                <div className="text-lg font-bold text-[#3730A3]">
                  {analytics.monthlyCompletionPct}%
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#E2E8F0] pt-3">
              <input
                value={generalFeedback}
                onChange={(e) => setGeneralFeedback(e.target.value)}
                placeholder="Send general campaign feedback to your Account Manager..."
                className="lux-input flex-1 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!generalFeedback.trim()) return;
                  setGeneralFeedback('');
                  notify('success', 'Your feedback has been logged for the agency team.');
                }}
                className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Send className="h-3.5 w-3.5" /> Submit Feedback
              </button>
            </div>
          </div>
        )}
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-4 text-[11px] text-[#64748B] sm:px-8">
        <span className="font-display font-bold tracking-[0.16em] text-[#0F172A]">ZENVIO</span>
        <span>One Platform. Total Control. • Private Client Review Portal</span>
      </footer>
    </div>
  );
}
