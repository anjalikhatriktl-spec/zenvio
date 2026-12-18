import { useState } from 'react';
import {
  Building2,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  Settings,
  CreditCard,
  Activity,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { PERMANENT_OWNER_EMAIL } from '../../data/agencySeed';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import type { AgencyNavId } from '../../types/agency';

export function SuperAdminControlCenter({
  onNavigate,
  notify,
}: {
  onNavigate: (nav: AgencyNavId) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    isSuperAdminOwner,
    setActiveClientId,
    enterClientPortal,
    updateWorkspaceSettings,
    saveClient,
  } = useAgency();

  const [tab, setTab] = useState<'overview' | 'clients' | 'subscriptions' | 'ai-config'>('overview');

  if (!isSuperAdminOwner) {
    return (
      <div className="lux-card max-w-xl space-y-3 p-6">
        <div className="flex items-center gap-2 text-[#B91C1C]">
          <AlertTriangle className="h-5 w-5" />
          <h2 className="font-display text-base font-bold">Super Admin Access Restricted</h2>
        </div>
        <p className="text-xs leading-relaxed text-[#64748B]">
          Only the permanent platform owner (<strong>Anjali Khatri — {PERMANENT_OWNER_EMAIL}</strong>)
          has Super Admin privileges across all clients, permissions, subscriptions, and AI settings.
        </p>
      </div>
    );
  }

  const totalClients = state.clients.length;
  const activeClients = state.clients.filter((c) => c.status === 'Active').length;
  const totalMembers = state.team.length;
  const activeProjects = state.campaigns.filter((c) => c.status !== 'Completed').length;
  const scheduledPosts = state.posts.filter((p) => p.status === 'Scheduled').length;
  const pendingApprovals = state.posts.filter(
    (p) => p.status === 'Pending Approval' || p.status === 'Changes Requested'
  ).length;
  const completedOrScheduled = state.posts.filter(
    (p) => p.status === 'Published' || p.status === 'Scheduled' || p.status === 'Approved'
  ).length;
  const monthlyProgressPct = state.posts.length
    ? Math.min(100, Math.round((completedOrScheduled / Math.max(1, state.posts.length)) * 100))
    : 0;

  return (
    <div className="space-y-5">
      {/* Owner Verification Header */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3.5">
          <ZenvioLogo size="md" collapsed />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-bold tracking-[0.18em] text-[#3730A3]">
                ZENVIO
              </span>
              <span className="text-[#E2E8F0]">•</span>
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Super Admin Control Center
              </h2>
              <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#3730A3]">
                Permanent Platform Owner
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Signed in as <strong>{currentUser.fullName}</strong> ({currentUser.email}) • Full
              agency control over clients, team permissions, subscriptions &amp; AI workflows
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['overview', 'Overview'],
              ['clients', 'All Workspaces'],
              ['subscriptions', 'Subscriptions'],
              ['ai-config', 'AI & App Config'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold ${
                tab === id
                  ? 'bg-[#3730A3] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: 'Total Clients', value: totalClients, icon: Building2 },
              { label: 'Active Clients', value: activeClients, icon: CheckCircle2 },
              { label: 'Team Members', value: totalMembers, icon: Users },
              { label: 'Active Projects', value: activeProjects, icon: Activity },
              { label: 'Scheduled Posts', value: scheduledPosts, icon: Clock },
              { label: 'Pending Approvals', value: pendingApprovals, icon: Sparkles },
              { label: 'Monthly Progress', value: `${monthlyProgressPct}%`, icon: CheckCircle2 },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="lux-card p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#64748B]">{k.label}</span>
                    <Icon className="h-3.5 w-3.5 text-[#3730A3]" />
                  </div>
                  <div className="tabular-nums font-display mt-1.5 text-xl font-bold text-[#0F172A]">
                    {k.value}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Client Performance Table */}
            <div className="lux-card p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Client Workspace Performance
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  className="text-xs font-semibold text-[#3730A3] hover:underline"
                >
                  Open Clients →
                </button>
              </div>
              <div className="lux-table-wrap">
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Plan</th>
                      <th>Posts</th>
                      <th>Pending</th>
                      <th className="text-right">Workspace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.clients.map((c) => {
                      const cPosts = state.posts.filter((p) => p.clientId === c.id);
                      const cPend = cPosts.filter((p) => p.status === 'Pending Approval').length;
                      return (
                        <tr key={c.id}>
                          <td>
                            <div className="font-semibold text-[#0F172A]">{c.businessName}</div>
                            <div className="text-[11px] text-[#64748B]">{c.industry}</div>
                          </td>
                          <td>
                            <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                              {c.subscriptionPlan}
                            </span>
                          </td>
                          <td className="tabular-nums text-xs">{cPosts.length}</td>
                          <td className="tabular-nums text-xs text-[#3730A3]">{cPend}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveClientId(c.id);
                                onNavigate('calendar');
                              }}
                              className="lux-btn-secondary mr-1.5 px-2.5 py-1 text-[11px]"
                            >
                              Switch
                            </button>
                            <button
                              type="button"
                              onClick={() => enterClientPortal(c.id)}
                              className="inline-flex items-center gap-1 rounded-[7px] border border-[#E2E8F0] px-2 py-1 text-[11px] font-medium text-[#3730A3]"
                            >
                              <ExternalLink className="h-3 w-3" /> Portal
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Agency Activity Timeline */}
            <div className="lux-card p-5 lg:col-span-5">
              <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">Recent Agency Activity</h3>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {state.activity.slice(0, 10).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">
                        {a.actorName}{' '}
                        <span className="font-normal text-[#3730A3]">({a.actorRole})</span>
                      </span>
                      <span className="text-[10px] text-[#64748B]">{a.createdAt}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">
                      {a.action} • <strong className="text-[#0F172A]">{a.target}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'clients' && (
        <div className="lux-table-wrap">
          <table className="lux-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Contact</th>
                <th>Assigned Team</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {state.clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="font-semibold text-[#0F172A]">{c.businessName}</div>
                    <div className="text-[11px] text-[#64748B]">{c.targetLocation}</div>
                  </td>
                  <td className="text-xs text-[#64748B]">
                    {c.contactPerson} • {c.email}
                  </td>
                  <td className="text-xs">{c.assignedMemberIds.length} member(s)</td>
                  <td>
                    <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold">
                      {c.status}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveClientId(c.id);
                        onNavigate('clients');
                      }}
                      className="lux-btn-secondary px-3 py-1 text-xs"
                    >
                      Inspect Workspace
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="lux-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Client Subscription Plans (Frontend Prototype Mode)
            </h3>
          </div>
          <div className="lux-table-wrap">
            <table className="lux-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Monthly Post Goal</th>
                  <th>Plan Tier</th>
                </tr>
              </thead>
              <tbody>
                {state.clients.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold text-[#0F172A]">{c.businessName}</td>
                    <td className="tabular-nums text-xs">{c.monthlyPostGoal} posts/mo</td>
                    <td>
                      <select
                        value={c.subscriptionPlan}
                        onChange={(e) => {
                          saveClient({
                            ...c,
                            subscriptionPlan: e.target.value as typeof c.subscriptionPlan,
                          });
                          notify('success', `Updated ${c.businessName} plan to ${e.target.value}.`);
                        }}
                        className="lux-input px-2.5 py-1 text-xs"
                      >
                        {['Free', 'Starter', 'Professional', 'Agency', 'Enterprise'].map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ai-config' && (
        <div className="lux-card max-w-2xl space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              AI Studio &amp; Application Configuration
            </h3>
          </div>
          <div className="rounded-[8px] border border-[#B45309]/40 bg-[#FDF7EC] p-3 text-xs text-[#0F172A]">
            <strong>Current Mode:</strong> Local Demo AI Generation with Client-Specific Memory (no
            external Gemini/OpenAI API connected in this frontend development phase).
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Default AI Language</label>
              <select
                value={state.workspaceSettings.aiConfig.defaultLanguage}
                onChange={(e) =>
                  updateWorkspaceSettings({
                    aiConfig: {
                      ...state.workspaceSettings.aiConfig,
                      defaultLanguage: e.target.value as 'English' | 'Hindi' | 'Hinglish',
                    },
                  })
                }
                className="lux-input w-full px-3 py-2 text-xs"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Hinglish">Hinglish</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Default Brand Tone</label>
              <input
                type="text"
                value={state.workspaceSettings.aiConfig.defaultTone}
                onChange={(e) =>
                  updateWorkspaceSettings({
                    aiConfig: {
                      ...state.workspaceSettings.aiConfig,
                      defaultTone: e.target.value,
                    },
                  })
                }
                className="lux-input w-full px-3 py-2 text-xs"
              />
            </div>
          </div>
          <label className="flex items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
            <span>Strictly isolate Client AI Memory per client workspace</span>
            <input
              type="checkbox"
              checked={state.workspaceSettings.aiConfig.enforceClientMemory}
              onChange={(e) =>
                updateWorkspaceSettings({
                  aiConfig: {
                    ...state.workspaceSettings.aiConfig,
                    enforceClientMemory: e.target.checked,
                  },
                })
              }
              className="accent-[#3730A3]"
            />
          </label>
        </div>
      )}
    </div>
  );
}
