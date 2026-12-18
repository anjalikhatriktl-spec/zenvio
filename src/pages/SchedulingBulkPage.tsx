import { useCallback, useEffect, useState } from 'react';
import {
  Clock3,
  Upload,
  Download,
  RefreshCw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Repeat,
  FileSpreadsheet,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PLATFORMS, CONTENT_CATEGORIES } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Platform, Post, SocialAccount } from '../types';

interface PublishingLog {
  id: string;
  post_id: string;
  post_title: string;
  platform: Platform;
  account_handle: string;
  status: string;
  message: string;
  attempted_at: string;
}

interface CsvPreviewRow {
  title: string;
  caption: string;
  platform: string;
  scheduledDate: string;
  scheduledTime: string;
  category: string;
  hashtags: string[];
  error?: string;
}

const QUEUE_CATEGORIES = [
  'Instagram Queue',
  'Facebook Queue',
  'LinkedIn Queue',
  'YouTube Queue',
  'TikTok Queue',
];

export function SchedulingBulkPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tab, setTab] = useState<'queues' | 'bulk'>('queues');
  const [posts, setPosts] = useState<Post[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [logs, setLogs] = useState<PublishingLog[]>([]);
  const [smartTime, setSmartTime] = useState<{
    sufficientData: boolean;
    message: string;
    recommendations: Array<{ platform: string; bestDays: string[]; bestTime: string }>;
  } | null>(null);
  const [activeQueue, setActiveQueue] = useState('Instagram Queue');

  // Bulk CSV state
  const [csvRows, setCsvRows] = useState<CsvPreviewRow[]>([]);
  const [bulkAccountId, setBulkAccountId] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    failedCount: number;
    duplicateCount: number;
    errors: string[];
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [pRes, aRes, lRes, sRes] = await Promise.all([
        apiRequest<{ posts: Post[] }>('/api/posts'),
        apiRequest<{ accounts: SocialAccount[] }>('/api/accounts'),
        apiRequest<{ logs: PublishingLog[] }>('/api/publishing-logs'),
        apiRequest<{
          sufficientData: boolean;
          message: string;
          recommendations: Array<{ platform: string; bestDays: string[]; bestTime: string }>;
        }>('/api/scheduling/smart-times'),
      ]);
      setPosts(pRes.posts);
      setAccounts(aRes.accounts);
      setLogs(lRes.logs);
      setSmartTime(sRes);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function retryLog(id: string) {
    try {
      await apiRequest(`/api/publishing-logs/${id}/retry`, { method: 'POST' });
      notify('info', 'Retry logged. Connect live OAuth tokens to dispatch externally.');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Retry failed.');
    }
  }

  async function toggleRecurrence(post: Post, rule: string) {
    try {
      await apiRequest(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ recurrenceRule: rule }),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, recurrenceRule: rule } : p)));
      notify('success', rule ? `Set recurring schedule: ${rule}` : 'Cleared recurrence.');
    } catch {
      notify('error', 'Failed to update recurrence.');
    }
  }

  function downloadCsvTemplate() {
    const template = [
      'Title,Caption,Platform,Date,Time,Category,Hashtags',
      '"Weekly Editorial Tip","Keep your brand voice calm and consistent across channels.",Instagram,2026-12-18,10:30,Educational,"#ZENVIO #ContentStrategy"',
      '"Product Case Study","How agencies cut planning time by 60%.",LinkedIn,2026-12-20,09:00,Testimonials,"#B2BMarketing #SaaS"',
    ].join('\n');
    const blob = new Blob([template], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zenvio-bulk-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function parseCsvText(raw: string) {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      notify('error', 'CSV must include a header row and at least one data row.');
      return;
    }

    const splitCsvLine = (line: string): string[] => {
      const cols: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === ',' && !inQuotes) {
          cols.push(cur.trim());
          cur = '';
        } else cur += ch;
      }
      cols.push(cur.trim());
      return cols;
    };

    const existingTitles = new Set(posts.map((p) => p.title.toLowerCase()));
    const validPlats = new Set<string>(PLATFORMS);

    const parsedRows: CsvPreviewRow[] = lines.slice(1).map((line) => {
      const [title = '', caption = '', platform = 'Instagram', scheduledDate = '', scheduledTime = '10:00', category = 'Educational', rawTags = ''] =
        splitCsvLine(line);
      const hashtags = rawTags
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`));

      let error = '';
      if (!title || !caption) error = 'Missing title or caption';
      else if (!validPlats.has(platform)) error = `Unsupported platform: ${platform}`;
      else if (existingTitles.has(title.toLowerCase())) error = 'Duplicate post title';

      return {
        title,
        caption,
        platform,
        scheduledDate,
        scheduledTime: scheduledTime || '10:00',
        category: category || 'Educational',
        hashtags,
        error,
      };
    });

    setCsvRows(parsedRows);
    setImportResult(null);
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => parseCsvText(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  }

  async function submitBulkImport() {
    if (csvRows.length === 0) return;
    setImporting(true);
    try {
      const res = await apiRequest<{
        importedCount: number;
        failedCount: number;
        duplicateCount: number;
        errors: string[];
      }>('/api/posts/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          rows: csvRows.map((r) => ({
            ...r,
            socialAccountId: bulkAccountId || null,
          })),
        }),
      });
      setImportResult(res);
      notify('success', `Imported ${res.importedCount} post(s) into schedule.`);
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  }

  const queuePosts = posts.filter(
    (p) => (p.queueCategory || `${p.platform} Queue`) === activeQueue
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="inline-flex rounded-[10px] bg-[#F1F5F9]/65 p-1">
          <button
            type="button"
            onClick={() => setTab('queues')}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs font-semibold transition ${
              tab === 'queues' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            <Clock3 className="h-3.5 w-3.5 text-[#3730A3]" /> Smart Queues &amp; Logs
          </button>
          <button
            type="button"
            onClick={() => setTab('bulk')}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-xs font-semibold transition ${
              tab === 'bulk' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#3730A3]" /> Bulk CSV Scheduler
          </button>
        </div>

        <button
          type="button"
          onClick={downloadCsvTemplate}
          className="lux-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <Download className="h-3.5 w-3.5 text-[#3730A3]" /> Download CSV Template
        </button>
      </div>

      {tab === 'queues' ? (
        <div className="space-y-6">
          {/* Smart Posting Time Card */}
          <div className="lux-card p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5F9]/70 text-[#3730A3]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Smart Posting Time Recommendations
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {smartTime?.message || 'Checking connected historical performance telemetry...'}
                </p>
              </div>
            </div>
          </div>

          {/* Posting Queues */}
          <div className="lux-card p-5">
            <div className="mb-4 flex flex-wrap gap-2">
              {QUEUE_CATEGORIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setActiveQueue(q)}
                  className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
                    activeQueue === q
                      ? 'bg-[#3730A3] text-white'
                      : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {queuePosts.length === 0 ? (
                <p className="rounded-[10px] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                  No posts currently in {activeQueue}.
                </p>
              ) : (
                queuePosts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-3">
                      <PlatformIcon platform={p.platform} />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">{p.title}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {p.scheduledDate || 'Unscheduled'} • {p.scheduledTime || '10:00'} ({p.timezone}) • {p.status}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Repeat className="h-3.5 w-3.5 text-[#64748B]" />
                      <select
                        value={p.recurrenceRule || ''}
                        onChange={(e) => toggleRecurrence(p, e.target.value)}
                        className="lux-input px-2.5 py-1 text-xs"
                      >
                        <option value="">One-time</option>
                        <option value="Weekly">Repeat Weekly</option>
                        <option value="Bi-Weekly">Repeat Bi-Weekly</option>
                        <option value="Monthly">Repeat Monthly</option>
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Publishing History & Retry */}
          <div className="lux-card p-5">
            <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">
              Publishing History &amp; Retry Logs ({logs.length})
            </h3>
            {logs.length === 0 ? (
              <p className="rounded-[10px] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                No publishing attempts recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-col justify-between gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="font-semibold text-[#0F172A]">
                        {l.post_title || l.post_id} ({l.platform})
                      </div>
                      <div className="text-[#64748B]">{l.message}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-[7px] border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-semibold">
                        {l.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => retryLog(l.id)}
                        className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Bulk CSV Scheduler */
        <div className="space-y-5">
          <div className="lux-card space-y-4 p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Upload CSV for Bulk Scheduling
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Columns: Title, Caption, Platform, Date (YYYY-MM-DD), Time (HH:MM), Category, Hashtags
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={bulkAccountId}
                  onChange={(e) => setBulkAccountId(e.target.value)}
                  className="lux-input px-3 py-2 text-xs"
                >
                  <option value="">Auto / Planning Profile</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name} ({a.platform})
                    </option>
                  ))}
                </select>
                <label className="lux-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-xs">
                  <Upload className="h-3.5 w-3.5" /> Choose CSV File
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
                </label>
              </div>
            </div>

            {csvRows.length > 0 && (
              <div className="space-y-4">
                <div className="overflow-x-auto rounded-[10px] border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] uppercase text-[#64748B]">
                      <tr className="border-b border-[#E2E8F0]">
                        <th className="p-2.5">Title</th>
                        <th className="p-2.5">Caption</th>
                        <th className="p-2.5">Platform</th>
                        <th className="p-2.5">Date</th>
                        <th className="p-2.5">Time</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {csvRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <input
                              value={row.title}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, title: e.target.value, error: '' } : r))
                                )
                              }
                              className="lux-input w-36 px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={row.caption}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, caption: e.target.value, error: '' } : r))
                                )
                              }
                              className="lux-input w-48 px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={row.platform}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, platform: e.target.value, error: '' } : r))
                                )
                              }
                              className="lux-input px-2 py-1 text-xs"
                            >
                              {PLATFORMS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="date"
                              value={row.scheduledDate}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, scheduledDate: e.target.value } : r))
                                )
                              }
                              className="lux-input px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="time"
                              value={row.scheduledTime}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, scheduledTime: e.target.value } : r))
                                )
                              }
                              className="lux-input px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={row.category}
                              onChange={(e) =>
                                setCsvRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r))
                                )
                              }
                              className="lux-input px-2 py-1 text-xs"
                            >
                              {CONTENT_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            {row.error ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C]">
                                <AlertCircle className="h-3 w-3" /> {row.error}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                                <CheckCircle2 className="h-3 w-3" /> Valid
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCsvRows([]);
                      setImportResult(null);
                    }}
                    className="lux-btn-secondary px-4 py-2 text-xs"
                  >
                    Clear Preview
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={submitBulkImport}
                    className="lux-btn-primary px-5 py-2 text-xs"
                  >
                    {importing ? 'Importing...' : `Schedule All Valid Posts (${csvRows.length})`}
                  </button>
                </div>
              </div>
            )}

            {importResult && (
              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <div className="grid grid-cols-3 gap-3 font-semibold">
                  <div className="text-[#15803D]">Successfully Imported: {importResult.importedCount}</div>
                  <div className="text-[#B91C1C]">Failed Imports: {importResult.failedCount}</div>
                  <div className="text-[#B45309]">Duplicate Records: {importResult.duplicateCount}</div>
                </div>
                {importResult.errors.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[#64748B]">
                    {importResult.errors.map((e, i) => (
                      <li key={i}>• {e}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
