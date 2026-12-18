import { useCallback, useEffect, useState } from 'react';
import { FileBarChart, Plus, Printer, Download, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface ReportItem {
  id: string;
  title: string;
  report_type: string;
  start_date: string;
  end_date: string;
  brand_label: string;
  summary_notes: string;
  created_at: string;
}

export function ReportsPage({
  workspaceName,
  notify,
}: {
  workspaceName: string;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [whiteLabel, setWhiteLabel] = useState(workspaceName);
  const [reportFooter, setReportFooter] = useState('Prepared exclusively for client review.');

  const [title, setTitle] = useState(`${workspaceName} Monthly Performance Report`);
  const [reportType, setReportType] = useState<'Monthly' | 'Weekly' | 'Campaign' | 'Account Performance' | 'Follower Growth' | 'Engagement'>('Monthly');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summaryNotes, setSummaryNotes] = useState(
    'Recommended focus next month: double down on carousel saves and short-form Reels hooks.'
  );
  const [activePreview, setActivePreview] = useState<ReportItem | null>(null);

  const loadReports = useCallback(async () => {
    try {
      const res = await apiRequest<{
        reports: ReportItem[];
        brandSettings: { white_label_name: string; report_footer: string } | null;
      }>('/api/reports');
      setReports(res.reports);
      if (res.brandSettings?.white_label_name) setWhiteLabel(res.brandSettings.white_label_name);
      if (res.brandSettings?.report_footer) setReportFooter(res.brandSettings.report_footer);
      if (res.reports.length > 0 && !activePreview) setActivePreview(res.reports[0]);
    } catch {
      notify('error', 'Failed to load reports.');
    }
  }, [notify, activePreview]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  async function createReport(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ report: ReportItem }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          reportType,
          startDate,
          endDate,
          brandLabel: whiteLabel,
          summaryNotes,
        }),
      });
      setActivePreview(res.report);
      notify('success', 'Client presentation report generated.');
      loadReports();
    } catch {
      notify('error', 'Could not create report.');
    }
  }

  async function deleteReport(id: string) {
    await apiRequest(`/api/reports/${id}`, { method: 'DELETE' });
    loadReports();
  }

  function exportCsv() {
    window.open(`/api/analytics/export.csv?range=custom&start=${startDate}&end=${endDate}`, '_blank');
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Builder */}
        <form onSubmit={createReport} className="lux-card space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <FileBarChart className="h-4 w-4 text-[#3730A3]" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Client Report Builder (White-Label)
            </h3>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Report Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="lux-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Report Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as typeof reportType)}
                className="lux-input w-full px-3 py-2 text-xs"
              >
                {['Monthly', 'Weekly', 'Campaign', 'Account Performance', 'Follower Growth', 'Engagement'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">White-Label Brand</label>
              <input value={whiteLabel} onChange={(e) => setWhiteLabel(e.target.value)} className="lux-input w-full px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="lux-input w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">End Date</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="lux-input w-full px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Executive Summary &amp; Recommendations
            </label>
            <textarea
              rows={3}
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
              <Plus className="h-3.5 w-3.5" /> Save Report Snapshot
            </button>
            <button type="button" onClick={exportCsv} className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs">
              <Download className="h-3.5 w-3.5 text-[#3730A3]" /> Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs">
              <Printer className="h-3.5 w-3.5 text-[#3730A3]" /> Export PDF
            </button>
          </div>
        </form>

        {/* Client Presentation Preview */}
        <div className="lux-card space-y-4 p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#3730A3]">
                {activePreview?.brand_label || whiteLabel} • Client Presentation
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-[#0F172A]">
                {activePreview?.title || title}
              </h2>
              <p className="text-xs text-[#64748B]">
                {activePreview?.report_type || reportType} Report •{' '}
                {activePreview?.start_date || startDate} to {activePreview?.end_date || endDate}
              </p>
            </div>
          </div>

          <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs leading-relaxed text-[#0F172A]">
            <div className="mb-1 font-semibold text-[#64748B]">Strategic Takeaways</div>
            {activePreview?.summary_notes || summaryNotes}
          </div>

          <div className="border-t border-[#E2E8F0] pt-3 text-[11px] text-[#64748B]">
            {reportFooter}
          </div>

          {/* Saved Reports History */}
          <div className="space-y-2 pt-2">
            <h4 className="text-xs font-semibold text-[#0F172A]">Saved Report Snapshots ({reports.length})</h4>
            {reports.map((r) => (
              <div
                key={r.id}
                onClick={() => setActivePreview(r)}
                className="flex cursor-pointer items-center justify-between rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs hover:border-[#3730A3]"
              >
                <div>
                  <span className="font-semibold text-[#0F172A]">{r.title}</span>
                  <span className="ml-2 text-[#64748B]">({r.report_type})</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteReport(r.id);
                  }}
                  className="text-[#64748B] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
