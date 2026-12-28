import { useCallback, useEffect, useState } from 'react';
import { Zap, Plus, Trash2, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AuthState } from '../types';

interface AutomationRule {
  id: string;
  name: string;
  trigger_event: string;
  condition_expr: string;
  action_type: string;
  is_enabled: number;
  run_count: number;
}

const TRIGGERS = [
  'Post moved to In Review',
  'Queue slot becomes empty',
  'Scheduled post time reached',
  'Publishing attempt fails',
  'New Inbox comment received',
];

const ACTIONS = [
  'Notify Workspace Managers',
  'Auto-fill from Evergreen Queue',
  'Send high-priority alert',
  'Assign review task automatically',
  'Send scheduled reminder notification',
];

export function AutomationsPage({
  auth,
  notify,
}: {
  auth: AuthState;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState(TRIGGERS[0]);
  const [conditionExpr, setConditionExpr] = useState('Always');
  const [actionType, setActionType] = useState(ACTIONS[0]);
  const canManage = Boolean(auth.permissions.manageAutomations);

  const loadRules = useCallback(async () => {
    try {
      const res = await apiRequest<{ automations: AutomationRule[] }>('/api/automations');
      setRules(res.automations);
    } catch {
      notify('error', 'Failed to load automations.');
    }
  }, [notify]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await apiRequest('/api/automations', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          triggerEvent,
          conditionExpr: conditionExpr.trim() || 'Always',
          actionType,
        }),
      });
      setName('');
      notify('success', 'Automation workflow created.');
      loadRules();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create automation.');
    }
  }

  async function toggleRule(rule: AutomationRule) {
    try {
      await apiRequest(`/api/automations/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: !rule.is_enabled }),
      });
      setRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, is_enabled: r.is_enabled ? 0 : 1 } : r))
      );
      notify('info', `${rule.name} ${rule.is_enabled ? 'disabled' : 'enabled'}.`);
    } catch {
      notify('error', 'Could not toggle automation.');
    }
  }

  async function deleteRule(id: string) {
    await apiRequest(`/api/automations/${id}`, { method: 'DELETE' });
    loadRules();
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <form onSubmit={handleCreate} className="lux-card space-y-4 p-6">
          <div className="flex items-center gap-2 border-b border-[#E9E3D9] pb-3">
            <Zap className="h-4 w-4 text-[#A98555]" />
            <h3 className="font-display text-sm font-bold text-[#252525]">
              Automation Builder (Trigger → Condition → Action)
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rule Name (e.g., Evergreen Reels)"
              className="lux-input px-3 py-2 text-sm"
            />
            <select
              value={triggerEvent}
              onChange={(e) => setTriggerEvent(e.target.value)}
              className="lux-input px-3 py-2 text-xs"
            >
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>
                  Trigger: {t}
                </option>
              ))}
            </select>
            <input
              value={conditionExpr}
              onChange={(e) => setConditionExpr(e.target.value)}
              placeholder="Condition (e.g., Priority = High)"
              className="lux-input px-3 py-2 text-xs"
            />
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="lux-input px-3 py-2 text-xs"
            >
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  Action: {a}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Create Automation
          </button>
        </form>
      )}

      <div className="space-y-3">
        {rules.map((r) => (
          <div
            key={r.id}
            className="lux-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#252525]">{r.name}</span>
                <span className="rounded bg-[#EFECE5]/70 px-2 py-0.5 text-[10px] font-semibold text-[#77736C]">
                  {r.run_count} runs
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#77736C]">
                <span className="rounded border border-[#E9E3D9] bg-[#F6F4EF] px-2 py-0.5 font-medium text-[#252525]">
                  {r.trigger_event}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#A98555]" />
                <span className="rounded border border-[#E9E3D9] bg-[#F6F4EF] px-2 py-0.5">
                  If: {r.condition_expr}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#A98555]" />
                <span className="rounded border border-[#E9E3D9] bg-[#EFECE5]/50 px-2 py-0.5 font-medium text-[#252525]">
                  {r.action_type}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!canManage}
                onClick={() => toggleRule(r)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  r.is_enabled
                    ? 'bg-[#3D6B4F] text-white'
                    : 'border border-[#E9E3D9] bg-[#F6F4EF] text-[#77736C]'
                }`}
              >
                {r.is_enabled ? 'Enabled' : 'Disabled'}
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => deleteRule(r.id)}
                  className="rounded-lg p-1.5 text-[#77736C] hover:text-[#A34B45]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
