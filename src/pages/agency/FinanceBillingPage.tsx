import { useMemo, useState } from 'react';
import {
  Receipt,
  Plus,
  CheckCircle2,
  Printer,
  AlertCircle,
  Wallet,
  X,
  Search,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAgency } from '../../context/AgencyContext';
import {
  EmptyState,
  PageHeader,
  PaginationBar,
  SortHeader,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import type { FinanceExpense, FinanceInvoice, InvoiceStatus, PaymentRecord } from '../../types/agency';

export function FinanceBillingPage({
  defaultTab = 'overview',
  notify,
}: {
  defaultTab?: 'overview' | 'invoices' | 'expenses';
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    accessibleClients,
    activeClient,
    createInvoice,
    markInvoicePaid,
    addExpense,
  } = useAgency();

  const [tab, setTab] = useState<'overview' | 'invoices' | 'expenses'>(defaultTab);
  const [invSearch, setInvSearch] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [invSortBy, setInvSortBy] = useState<'dueDate' | 'totalAmount' | 'invoiceNumber'>('dueDate');
  const [invSortDir, setInvSortDir] = useState<'asc' | 'desc'>('desc');
  const [invPage, setInvPage] = useState(1);
  const PAGE_SIZE = 6;
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [previewInv, setPreviewInv] = useState<FinanceInvoice | null>(null);
  const [expModalOpen, setExpModalOpen] = useState(false);

  // Invoice form state
  const [invClientId, setInvClientId] = useState(activeClient.id);
  const [invLabel, setInvLabel] = useState('Monthly Social Media Retainer (Sample)');
  const [invDueDate, setInvDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [invItemDesc, setInvItemDesc] = useState('Monthly Content Production & Management');
  const [invItemAmount, setInvItemAmount] = useState('45000');
  const [invTaxPct, setInvTaxPct] = useState('18');

  // Expense form state
  const [expClientId, setExpClientId] = useState('');
  const [expCategory, setExpCategory] = useState<FinanceExpense['category']>('Production');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expBillable, setExpBillable] = useState(false);

  const summary = useMemo(() => {
    const retainersTotal = accessibleClients
      .filter((c) => c.status === 'Active')
      .reduce((acc, c) => acc + (c.monthlyRetainer || 0), 0);
    const collected = state.invoices
      .filter((i) => i.status === 'Paid')
      .reduce((acc, i) => acc + i.totalAmount, 0);
    const outstanding = state.invoices
      .filter((i) => i.status === 'Pending' || i.status === 'Overdue')
      .reduce((acc, i) => acc + i.totalAmount, 0);
    const expensesTotal = state.expenses.reduce((acc, e) => acc + e.amount, 0);
    return {
      retainersTotal,
      collected,
      outstanding,
      expensesTotal,
      netSample: collected - expensesTotal,
    };
  }, [accessibleClients, state.invoices, state.expenses]);

  const clientRevenueChart = useMemo(() => {
    return accessibleClients.map((c) => {
      const billed = state.invoices
        .filter((i) => i.clientId === c.id)
        .reduce((acc, i) => acc + i.totalAmount, 0);
      const paid = state.invoices
        .filter((i) => i.clientId === c.id && i.status === 'Paid')
        .reduce((acc, i) => acc + i.totalAmount, 0);
      return { name: c.businessName.split(' ').slice(0, 2).join(' '), billed, paid };
    });
  }, [accessibleClients, state.invoices]);

  const filteredInvoices = useMemo(() => {
    const q = invSearch.toLowerCase().trim();
    const list = state.invoices.filter((inv) => {
      if (invStatusFilter !== 'All' && inv.status !== invStatusFilter) return false;
      if (q) {
        const clientName =
          state.clients.find((c) => c.id === inv.clientId)?.businessName.toLowerCase() || '';
        const hay = `${inv.invoiceNumber} ${inv.retainerLabel} ${clientName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      let cmp: number;
      if (invSortBy === 'totalAmount') cmp = a.totalAmount - b.totalAmount;
      else if (invSortBy === 'invoiceNumber') cmp = a.invoiceNumber.localeCompare(b.invoiceNumber);
      else cmp = a.dueDate.localeCompare(b.dueDate);
      return invSortDir === 'asc' ? cmp : -cmp;
    });
  }, [state.invoices, state.clients, invSearch, invStatusFilter, invSortBy, invSortDir]);

  const pagedInvoices = filteredInvoices.slice((invPage - 1) * PAGE_SIZE, invPage * PAGE_SIZE);

  function toggleInvSort(col: 'dueDate' | 'totalAmount' | 'invoiceNumber') {
    if (invSortBy === col) setInvSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setInvSortBy(col);
      setInvSortDir('desc');
    }
  }

  function submitInvoice(e: React.FormEvent) {
    e.preventDefault();
    const base = Math.max(0, Number(invItemAmount) || 0);
    const tax = Math.max(0, Number(invTaxPct) || 0);
    const total = Math.round(base * (1 + tax / 100));
    const num = `ZNV-2026-00${state.invoices.length + 1}`;
    createInvoice({
      invoiceNumber: num,
      clientId: invClientId,
      retainerLabel: invLabel.trim() || 'Client Retainer (Sample)',
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: invDueDate,
      status: 'Pending',
      items: [{ id: `li_${Date.now()}`, description: invItemDesc.trim(), qty: 1, unitPrice: base }],
      taxPct: tax,
      totalAmount: total,
      notes: 'Sample prototype invoice (no live payment gateway attached).',
    });
    notify('success', `Sample invoice ${num} created (₹${total.toLocaleString()}).`);
    setInvModalOpen(false);
  }

  function submitExpense(e: React.FormEvent) {
    e.preventDefault();
    const amt = Math.max(0, Number(expAmount) || 0);
    if (!expDesc.trim() || amt <= 0) {
      notify('error', 'Enter expense description and positive amount.');
      return;
    }
    addExpense({
      clientId: expClientId || undefined,
      category: expCategory,
      description: expDesc.trim(),
      amount: amt,
      date: new Date().toISOString().slice(0, 10),
      billable: expBillable,
    });
    notify('success', `Logged sample expense (₹${amt.toLocaleString()}).`);
    setExpDesc('');
    setExpAmount('');
    setExpModalOpen(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Finance & Retainers (Sample Data)"
        title="Finance & Billing"
        subtitle="Track monthly retainers, client invoices, payment records, and agency expenses."
        actions={
          <>
            <button
              type="button"
              onClick={() => setExpModalOpen(true)}
              className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
            >
              <Wallet className="h-3.5 w-3.5 text-[#A98555]" /> Log Expense
            </button>
            <button
              type="button"
              onClick={() => setInvModalOpen(true)}
              className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> New Invoice
            </button>
          </>
        }
      />

      <div className="flex items-center gap-2 rounded-[8px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 py-2.5 text-xs text-[#77736C]">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#A98555]" />
        <span>
          <strong className="font-medium text-[#252525]">Sample Financial Data:</strong> Retainers, invoices, payments, and expenses operate locally for prototype planning with no live payment gateway connected.
        </span>
      </div>

      {/* Sub-navigation */}
      <div className="flex w-fit rounded-[8px] border border-[#E9E3D9] bg-white p-0.5 text-xs">
        {(
          [
            ['overview', 'Revenue & Retainers'],
            ['invoices', `Invoices & Payments (${state.invoices.length})`],
            ['expenses', `Expenses (${state.expenses.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-[6px] px-3 py-1.5 font-semibold ${
              tab === id ? 'bg-[#F5F0E7] text-[#252525]' : 'text-[#77736C]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
            {[
              { label: 'Active Monthly Retainers', value: `₹${summary.retainersTotal.toLocaleString()}` },
              { label: 'Collected Revenue (Sample)', value: `₹${summary.collected.toLocaleString()}` },
              { label: 'Outstanding / Overdue', value: `₹${summary.outstanding.toLocaleString()}` },
              { label: 'Logged Expenses', value: `₹${summary.expensesTotal.toLocaleString()}` },
              { label: 'Net Cash Position (Sample)', value: `₹${summary.netSample.toLocaleString()}` },
            ].map((k) => (
              <div key={k.label} className="lux-card p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
                  {k.label}
                </div>
                <div className="font-display mt-1.5 text-xl font-bold text-[#252525]">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="lux-card p-5">
            <h3 className="font-display mb-3 text-sm font-bold text-[#252525]">
              Client Billing vs. Collected (Sample)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={clientRevenueChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E3D9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#77736C' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#77736C' }} />
                  <Tooltip />
                  <Bar dataKey="billed" name="Total Billed" fill="#A98555" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid" name="Collected" fill="#3D6B4F" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {tab === 'invoices' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#77736C]" />
              <input
                value={invSearch}
                onChange={(e) => {
                  setInvSearch(e.target.value);
                  setInvPage(1);
                }}
                placeholder="Search invoice # or client..."
                className="lux-input py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            <select
              value={invStatusFilter}
              onChange={(e) => {
                setInvStatusFilter(e.target.value as 'All' | InvoiceStatus);
                setInvPage(1);
              }}
              className="lux-input w-auto text-xs"
            >
              <option value="All">All Statuses</option>
              {(['Paid', 'Pending', 'Overdue', 'Draft'] as const).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="lux-table-wrap">
            {filteredInvoices.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No matching invoices"
                  description="Adjust your invoice search or create a new sample invoice."
                />
              </div>
            ) : (
              <>
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>
                        <SortHeader
                          label="Invoice #"
                          active={invSortBy === 'invoiceNumber'}
                          direction={invSortDir}
                          onClick={() => toggleInvSort('invoiceNumber')}
                        />
                      </th>
                      <th>Client</th>
                      <th>Retainer / Scope</th>
                      <th>
                        <SortHeader
                          label="Due Date"
                          active={invSortBy === 'dueDate'}
                          direction={invSortDir}
                          onClick={() => toggleInvSort('dueDate')}
                        />
                      </th>
                      <th>
                        <SortHeader
                          label="Total"
                          active={invSortBy === 'totalAmount'}
                          direction={invSortDir}
                          onClick={() => toggleInvSort('totalAmount')}
                        />
                      </th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedInvoices.map((inv) => {
                      const client = state.clients.find((c) => c.id === inv.clientId);
                      return (
                        <tr key={inv.id}>
                          <td className="font-mono font-semibold text-[#252525]">{inv.invoiceNumber}</td>
                          <td className="text-xs font-medium text-[#252525]">{client?.businessName}</td>
                          <td className="text-xs text-[#77736C]">{inv.retainerLabel}</td>
                          <td className="text-xs text-[#77736C] tabular-nums">{inv.dueDate}</td>
                          <td className="text-xs font-semibold text-[#252525] tabular-nums">
                            ₹{inv.totalAmount.toLocaleString()}
                          </td>
                          <td>
                            <StatusBadge label={inv.status} />
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewInv(inv)}
                                className="lux-btn-secondary px-2 py-1 text-[11px]"
                              >
                                <Receipt className="mr-1 inline h-3 w-3" /> Preview
                              </button>
                              {inv.status !== 'Paid' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    markInvoicePaid(inv.id, 'Bank Transfer' as PaymentRecord['method']);
                                    notify('success', `Marked ${inv.invoiceNumber} as Paid (Sample).`);
                                  }}
                                  className="rounded-[6px] bg-[#3D6B4F] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                                >
                                  <CheckCircle2 className="mr-1 inline h-3 w-3" /> Mark Paid
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <PaginationBar
                  totalItems={filteredInvoices.length}
                  page={invPage}
                  pageSize={PAGE_SIZE}
                  onPageChange={setInvPage}
                />
              </>
            )}
          </div>

          <div className="lux-card p-5">
            <h3 className="font-display mb-3 text-sm font-bold text-[#252525]">
              Payment Records (Sample)
            </h3>
            <div className="space-y-2 text-xs">
              {state.payments.map((p) => {
                const client = state.clients.find((c) => c.id === p.clientId);
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between rounded-lg border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-2"
                  >
                    <div>
                      <strong className="text-[#252525]">{client?.businessName}</strong> • {p.method} • Ref:{' '}
                      <span className="font-mono">{p.reference}</span>
                    </div>
                    <div className="font-bold text-[#3D6B4F]">
                      +₹{p.amount.toLocaleString()} ({p.paidAt})
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="lux-card lux-table-wrap p-4">
          <table className="lux-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Client Allocation</th>
                <th>Billable</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {state.expenses.map((exp) => {
                const client = exp.clientId
                  ? state.clients.find((c) => c.id === exp.clientId)
                  : null;
                return (
                  <tr key={exp.id}>
                    <td className="text-xs text-[#77736C]">{exp.date}</td>
                    <td>
                      <span className="rounded bg-[#F5F0E7] px-2 py-0.5 text-[10.5px] font-semibold">
                        {exp.category}
                      </span>
                    </td>
                    <td className="text-xs font-semibold text-[#252525]">{exp.description}</td>
                    <td className="text-xs text-[#77736C]">
                      {client ? client.businessName : 'Agency Overhead'}
                    </td>
                    <td className="text-xs">{exp.billable ? 'Yes' : 'No'}</td>
                    <td className="text-xs font-bold text-[#A34B45]">
                      ₹{exp.amount.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Invoice Modal */}
      {invModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={submitInvoice} className="lux-card w-full max-w-md space-y-3 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E9E3D9] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#252525]">Create Sample Invoice</h3>
              <button type="button" onClick={() => setInvModalOpen(false)}>
                <X className="h-4 w-4 text-[#77736C]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Client</label>
                <select value={invClientId} onChange={(e) => setInvClientId(e.target.value)} className="lux-input">
                  {accessibleClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Invoice Label</label>
                <input value={invLabel} onChange={(e) => setInvLabel(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Line Item Description</label>
                <input value={invItemDesc} onChange={(e) => setInvItemDesc(e.target.value)} className="lux-input" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">Base (₹)</label>
                  <input type="number" value={invItemAmount} onChange={(e) => setInvItemAmount(e.target.value)} className="lux-input" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Tax %</label>
                  <input type="number" value={invTaxPct} onChange={(e) => setInvTaxPct(e.target.value)} className="lux-input" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Due Date</label>
                  <input type="date" value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} className="lux-input" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setInvModalOpen(false)} className="lux-btn-secondary text-xs">Cancel</button>
              <button type="submit" className="lux-btn-primary text-xs">Save Sample Invoice</button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Invoice Preview */}
      {previewInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-lg space-y-4 p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-[#E9E3D9] pb-3">
              <div>
                <div className="font-display text-xs font-bold tracking-[0.16em] text-[#A98555]">
                  ZENVIO • SAMPLE INVOICE
                </div>
                <h3 className="font-display text-lg font-bold text-[#252525]">
                  {previewInv.invoiceNumber}
                </h3>
                <div className="text-xs text-[#77736C]">
                  Billed to: {state.clients.find((c) => c.id === previewInv.clientId)?.businessName}
                </div>
              </div>
              <button type="button" onClick={() => setPreviewInv(null)}>
                <X className="h-4 w-4 text-[#77736C]" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {previewInv.items.map((item) => (
                <div key={item.id} className="flex justify-between border-b border-[#E9E3D9] py-1.5">
                  <span>{item.description} × {item.qty}</span>
                  <strong>₹{item.unitPrice.toLocaleString()}</strong>
                </div>
              ))}
              <div className="flex justify-between pt-1 text-[#77736C]">
                <span>GST / Tax ({previewInv.taxPct}%)</span>
                <span>Included</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#252525]">
                <span>Total Due</span>
                <span>₹{previewInv.totalAmount.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => window.print()} className="lux-btn-primary inline-flex items-center gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {expModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[2px]">
          <form onSubmit={submitExpense} className="lux-card w-full max-w-md space-y-3 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E9E3D9] pb-2.5">
              <h3 className="font-display text-sm font-bold text-[#252525]">Log Sample Expense</h3>
              <button type="button" onClick={() => setExpModalOpen(false)}>
                <X className="h-4 w-4 text-[#77736C]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Category</label>
                <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as FinanceExpense['category'])} className="lux-input">
                  {(['Production', 'Software', 'Ad Spend', 'Contractor', 'Operations'] as const).map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Client (Optional)</label>
                <select value={expClientId} onChange={(e) => setExpClientId(e.target.value)} className="lux-input">
                  <option value="">Agency Overhead</option>
                  {accessibleClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Description *</label>
                <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="lux-input" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Amount (₹) *</label>
                <input type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="lux-input" />
              </div>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={expBillable} onChange={(e) => setExpBillable(e.target.checked)} className="accent-[#A98555]" />
                Billable to client
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setExpModalOpen(false)} className="lux-btn-secondary text-xs">Cancel</button>
              <button type="submit" className="lux-btn-primary text-xs">Save Expense</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
