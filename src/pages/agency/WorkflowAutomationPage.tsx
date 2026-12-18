import { useState } from 'react';
import { Zap, Plus, Play, AlertCircle, Clock } from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';

const TRIGGERS = [
  'Post moved to Pending Approval',
  'Client decision = Approved',
  'Client decision = Changes Requested',
  'Task moved to Under Review',
  'Invoice marked Overdue (Sample)',
];

const CONDITIONS = [
  'Always',
  'Client portal enabled',
  'Scheduled date & time present',
  'Priority = High or Urgent',
];

const ACTIONS = [
  'Create unread approval notification + log activity entry',
  'Notify Social Media Manager to verify publishing slot',
  'Alert Content Creator & pin comment in Communication Hub',
  'Remind Account Manager in Notification Center',
];

export function WorkflowAutomationPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    accessibleClients,
    createAutomationRule,
    toggleAutomationRule,
    simulateAutomationRule,
  } = useAgency();

  const [name, setName] = useState('');
  const [clientId, setClientId] = useState('all');
  const [trigger, setTrigger] = useState(TRIGGERS[0]);
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [action, setAction] = useState(ACTIONS[0]);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      notify('error', 'Automation rule name is required.');
      return;
    }
    createAutomationRule({
      name: name.trim(),
      clientId,
      trigger,
      condition,
      action,
      isEnabled: true,
    });
    notify('success', `Automation rule "${name.trim()}" created.`);
    setName('');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B45309]/40 bg-[#F8FAFC] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#0F172A]">
          <AlertCircle className="h-4 w-4 text-[#B45309]" />
          <span>
            <strong>Workflow Automation Simulator (Frontend Mode):</strong> Rules execute dry-run simulations locally and prepare automation blueprints for future background workers.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Rule Builder */}
        <form onSubmit={handleCreate} className="lux-card space-y-3.5 p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#3730A3]" />
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Create Automation Rule
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-[#64748B]">Rule Name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Escalate Urgent Task Revisions"
                className="lux-input"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[#64748B]">Client Scope</label>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="lux-input">
                <option value="all">All Accessible Clients</option>
                {accessibleClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.businessName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[#64748B]">When (Trigger)</label>
              <select value={trigger} onChange={(e) => setTrigger(e.target.value)} className="lux-input">
                {TRIGGERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[#64748B]">If (Condition)</label>
              <select value={condition} onChange={(e) => setCondition(e.target.value)} className="lux-input">
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[#64748B]">Then (Action)</label>
              <select value={action} onChange={(e) => setAction(e.target.value)} className="lux-input">
                {ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="submit" className="lux-btn-primary inline-flex w-full items-center justify-center gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Workflow Rule
          </button>
        </form>

        {/* Active Rules + Execution Logs */}
        <div className="space-y-5 lg:col-span-7">
          <div className="lux-card space-y-3 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Configured Workflow Rules ({state.automations.length})
            </h3>
            <div className="space-y-2.5">
              {state.automations.map((rule) => {
                const scopeName =
                  rule.clientId === 'all'
                    ? 'All Clients'
                    : state.clients.find((c) => c.id === rule.clientId)?.businessName || 'Client';
                return (
                  <div
                    key={rule.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0F172A]">{rule.name}</span>
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold">
                            {scopeName}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#64748B]">
                          <strong>When:</strong> {rule.trigger} • <strong>Then:</strong> {rule.action}
                        </div>
                        <div className="mt-1 text-[10.5px] text-[#64748B]">
                          Simulated runs: {rule.runCount}{' '}
                          {rule.lastRunAt ? `• Last run ${rule.lastRunAt}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            simulateAutomationRule(rule.id);
                            notify('info', `Simulated dry-run for "${rule.name}".`);
                          }}
                          className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                        >
                          <Play className="h-3 w-3 text-[#3730A3]" /> Dry Test
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAutomationRule(rule.id)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            rule.isEnabled
                              ? 'bg-[#15803D]/15 text-[#15803D]'
                              : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                          }`}
                        >
                          {rule.isEnabled ? 'Enabled' : 'Paused'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lux-card space-y-2.5 p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              <Clock className="mr-1.5 inline h-4 w-4 text-[#3730A3]" />
              Simulated Execution Logs
            </h3>
            <div className="space-y-2 text-xs">
              {state.automationLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A]">{log.ruleName}</div>
                    <div className="text-[11px] text-[#64748B]">{log.summary}</div>
                  </div>
                  <span className="shrink-0 text-[10.5px] text-[#64748B]">{log.executedAt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
