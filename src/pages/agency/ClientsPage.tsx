import { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Archive,
  RotateCcw,
  ExternalLink,
  X,
  Upload,
  List,
  Grid,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  EmptyState,
  PageHeader,
  PaginationBar,
  SortHeader,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import type {
  AgencyNavId,
  ClientAccount,
  ClientCrmStage,
  ClientSocialAccount,
  SocialChannel,
} from '../../types/agency';

const CHANNELS: SocialChannel[] = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'Twitter/X',
  'Threads',
  'Pinterest',
  'TikTok',
];

type WorkspaceTab =
  | 'overview'
  | 'social-accounts'
  | 'projects'
  | 'calendar'
  | 'posts'
  | 'ai-content'
  | 'captions'
  | 'reel-scripts'
  | 'hashtags'
  | 'campaigns'
  | 'media'
  | 'analytics'
  | 'reports'
  | 'invoices'
  | 'approvals'
  | 'team';

const CRM_STAGES: ClientCrmStage[] = [
  'Onboarding',
  'Active Retainer',
  'Expansion',
  'Paused',
  'Archived',
];

const EMPTY_CLIENT_FORM = (): Omit<ClientAccount, 'id' | 'createdAt'> => ({
  status: 'Active',
  crmStage: 'Onboarding',
  monthlyRetainer: 45000,
  monthlyPostGoal: 20,
  socialAccounts: [],
  businessName: '',
  businessLogo: '',
  industry: 'Education & Skill Development',
  businessWebsite: '',
  contactPerson: '',
  email: '',
  phoneNumber: '',
  businessAddress: '',
  targetAudience: '',
  targetLocation: '',
  businessDescription: '',
  brandVoice: 'Trustworthy, helpful, clear',
  primaryMarketingGoal: 'Brand Awareness & Enquiries',
  competitors: '',
  mainServices: '',
  products: '',
  primaryKeywords: '',
  socialPlatforms: ['Instagram', 'Facebook'],
  brandColours: ['#3730A3', '#0F172A', '#F8FAFC'],
  preferredFonts: 'Manrope, Inter',
  contentTone: 'Professional',
  wordsToAvoid: '',
  brandInstructions: '',
  assignedMemberIds: [],
  subscriptionPlan: 'Starter',
});

export function ClientsPage({
  onNavigate,
  notify,
}: {
  onNavigate: (nav: AgencyNavId) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    accessibleClients,
    activeClient,
    setActiveClientId,
    enterClientPortal,
    currentUser,
    isSuperAdminOwner,
    saveClient,
    toggleArchiveClient,
    assignMembersToClient,
    addSocialAccountToClient,
    removeSocialAccountFromClient,
    refreshSocialAccount,
    initiateSocialOAuth,
    oauthReadiness,
    getAnalyticsForClient,
  } = useAgency();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Archived'>('Active');
  const [crmFilter, setCrmFilter] = useState<'All' | ClientCrmStage>('All');
  const [layoutMode, setLayoutMode] = useState<'table' | 'cards'>('table');
  const [sortBy, setSortBy] = useState<'name' | 'retainer' | 'stage'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 6;
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_CLIENT_FORM);
  const [wsTab, setWsTab] = useState<WorkspaceTab>('overview');

  // Client Social Account adder state
  const [saPlatform, setSaPlatform] = useState<SocialChannel>('Instagram');
  const [saName, setSaName] = useState('');
  const [saHandle, setSaHandle] = useState('');
  const [saStatus, setSaStatus] = useState<ClientSocialAccount['status']>('Planning Profile');
  const [saFollowers, setSaFollowers] = useState('0');

  const filteredClients = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = accessibleClients.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (crmFilter !== 'All' && (c.crmStage || 'Active Retainer') !== crmFilter) return false;
      if (q) {
        const hay = `${c.businessName} ${c.industry} ${c.contactPerson} ${c.targetLocation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      let cmp: number;
      if (sortBy === 'retainer') {
        cmp = (a.monthlyRetainer || 0) - (b.monthlyRetainer || 0);
      } else if (sortBy === 'stage') {
        cmp = (a.crmStage || '').localeCompare(b.crmStage || '');
      } else {
        cmp = a.businessName.localeCompare(b.businessName);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [accessibleClients, search, statusFilter, crmFilter, sortBy, sortDir]);

  const pagedClients = filteredClients.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function toggleSort(col: 'name' | 'retainer' | 'stage') {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  }

  function openNewClientModal() {
    setEditingId(undefined);
    setForm({
      ...EMPTY_CLIENT_FORM(),
      assignedMemberIds: [currentUser.id],
    });
    setFormOpen(true);
  }

  function openEditModal(client: ClientAccount) {
    setEditingId(client.id);
    const copy: Partial<ClientAccount> = { ...client };
    delete copy.id;
    delete copy.createdAt;
    setForm(copy as Omit<ClientAccount, 'id' | 'createdAt'>);
    setFormOpen(true);
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, businessLogo: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveClient(e: React.FormEvent) {
    e.preventDefault();
    if (!form.businessName.trim()) {
      notify('error', 'Business Name is required.');
      return;
    }
    try {
      const saved = await saveClient({ ...form, id: editingId });
      notify('success', editingId ? `Updated ${saved.businessName}.` : `Added new client: ${saved.businessName}`);
      setFormOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save client.');
    }
  }

  // Client-isolated workspace data for the currently selected client
  const cPosts = state.posts.filter((p) => p.clientId === activeClient.id);
  const cProjects = state.projects.filter((p) => p.clientId === activeClient.id);
  const cTasks = state.tasks.filter((t) => t.clientId === activeClient.id);
  const cInvoices = state.invoices.filter((i) => i.clientId === activeClient.id);
  const cCampaigns = state.campaigns.filter((c) => c.clientId === activeClient.id);
  const cMedia = state.media.filter((m) => m.clientId === activeClient.id);
  const cSavedAI = state.savedAI.filter((s) => s.clientId === activeClient.id);
  const cAnalytics = getAnalyticsForClient(activeClient.id);
  const cSocialAccounts = activeClient.socialAccounts || [];

  async function handleAddSocialAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!saName.trim() || !saHandle.trim()) {
      notify('error', 'Account name and handle are required.');
      return;
    }
    try {
      const res = await addSocialAccountToClient(activeClient.id, {
        platform: saPlatform,
        accountName: saName.trim(),
        handle: saHandle.trim(),
        followersCount: Math.max(0, Number(saFollowers) || 0),
      });
      if (!res.ok) {
        notify('error', res.error || 'Could not add social profile.');
        return;
      }
      notify('success', `Added ${saPlatform} profile (${saHandle.trim()}) to ${activeClient.businessName}.`);
      setSaName('');
      setSaHandle('');
      setSaFollowers('0');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not add social profile.');
    }
  }

  async function handleRemoveSocialAccount(accId: string) {
    try {
      await removeSocialAccountFromClient(activeClient.id, accId);
      notify('info', 'Removed client social profile.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not remove social profile.');
    }
  }

  async function handleOAuthCheck(platform: SocialChannel) {
    try {
      const res = await initiateSocialOAuth(platform, activeClient.id);
      if (res.configured && res.authorizationUrl) {
        window.open(res.authorizationUrl, '_blank', 'noopener,noreferrer');
      } else {
        notify('info', res.message || `${platform} OAuth is pending configuration.`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to check OAuth readiness.');
    }
  }

  async function handleRefreshAccount(accId: string) {
    const res = await refreshSocialAccount(activeClient.id, accId);
    notify(res.ok ? 'success' : 'info', res.message);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta="CRM & Client Workspaces"
        title={`Clients (${filteredClients.length})`}
        subtitle="Manage retainers, CRM stages, social accounts, and isolated client workspaces."
        actions={
          <>
            <div className="flex rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('table')}
                title="Table view"
                className={`rounded-[5px] p-1.5 ${
                  layoutMode === 'table' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                title="Cards view"
                className={`rounded-[5px] p-1.5 ${
                  layoutMode === 'cards' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
              </button>
            </div>
            {currentUser.permissions.addClients && (
              <button
                type="button"
                onClick={openNewClientModal}
                className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add Client
              </button>
            )}
          </>
        }
      />

      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search client, industry, or location..."
            className="lux-input py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as typeof statusFilter);
            setPage(1);
          }}
          className="lux-input w-auto text-xs"
        >
          <option value="Active">Active</option>
          <option value="Archived">Archived</option>
          <option value="All">All Statuses</option>
        </select>
        <select
          value={crmFilter}
          onChange={(e) => {
            setCrmFilter(e.target.value as typeof crmFilter);
            setPage(1);
          }}
          className="lux-input w-auto text-xs"
        >
          <option value="All">All CRM Stages</option>
          {CRM_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Clients Directory (Table or Cards) */}
      {filteredClients.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-4 w-4" />}
          title="No matching clients"
          description="Try clearing your search or status filter, or create a new client workspace."
        />
      ) : layoutMode === 'table' ? (
        <div className="lux-table-wrap">
          <table className="lux-table">
            <thead>
              <tr>
                <th>
                  <SortHeader
                    label="Client"
                    active={sortBy === 'name'}
                    direction={sortDir}
                    onClick={() => toggleSort('name')}
                  />
                </th>
                <th>Contact &amp; Location</th>
                <th>
                  <SortHeader
                    label="CRM Stage"
                    active={sortBy === 'stage'}
                    direction={sortDir}
                    onClick={() => toggleSort('stage')}
                  />
                </th>
                <th>
                  <SortHeader
                    label="Retainer (Sample)"
                    active={sortBy === 'retainer'}
                    direction={sortDir}
                    onClick={() => toggleSort('retainer')}
                  />
                </th>
                <th>Posts / Team</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedClients.map((client) => {
                const isSelected = activeClient.id === client.id;
                const postCount = state.posts.filter((p) => p.clientId === client.id).length;
                return (
                  <tr
                    key={client.id}
                    onClick={() => setActiveClientId(client.id)}
                    className={`cursor-pointer ${isSelected ? 'bg-[#F8FAFC]' : ''}`}
                  >
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#0F172A] text-[11px] font-semibold text-[#3730A3]">
                          {client.businessName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 font-medium text-[#0F172A]">
                            <span>{client.businessName}</span>
                            {isSelected && <StatusBadge label="Selected" tone="bronze" />}
                          </div>
                          <div className="text-[11px] text-[#64748B]">{client.industry}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-xs text-[#64748B]">
                      <div className="text-[#0F172A]">{client.contactPerson}</div>
                      <div className="text-[11px]">{client.targetLocation}</div>
                    </td>
                    <td>
                      <StatusBadge label={client.crmStage || client.status} />
                    </td>
                    <td className="text-xs font-medium text-[#0F172A] tabular-nums">
                      ₹{(client.monthlyRetainer || 0).toLocaleString()}/mo
                    </td>
                    <td className="text-xs text-[#64748B] tabular-nums">
                      {postCount} posts • {client.assignedMemberIds.length} staff
                    </td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        {currentUser.permissions.editClients && (
                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            title="Edit client"
                            className="rounded-[5px] p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(isSuperAdminOwner || currentUser.permissions.deleteClients) && (
                          <button
                            type="button"
                            onClick={() => toggleArchiveClient(client.id)}
                            title={client.status === 'Active' ? 'Archive client' : 'Restore client'}
                            className="rounded-[5px] p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
                          >
                            {client.status === 'Active' ? (
                              <Archive className="h-3.5 w-3.5" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => enterClientPortal(client.id)}
                          className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                        >
                          <ExternalLink className="h-3 w-3 text-[#3730A3]" /> Portal
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar
            totalItems={filteredClients.length}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {pagedClients.map((client) => {
          const isSelected = activeClient.id === client.id;
          const postCount = state.posts.filter((p) => p.clientId === client.id).length;
          return (
            <div
              key={client.id}
              onClick={() => setActiveClientId(client.id)}
              className={`lux-card cursor-pointer space-y-3 p-4 transition ${
                isSelected ? 'border-[#3730A3] bg-[#F8FAFC]' : 'hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  {client.businessLogo ? (
                    <img
                      src={client.businessLogo}
                      alt={client.businessName}
                      className="h-10 w-10 rounded-[8px] border border-[#E2E8F0] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#0F172A] text-xs font-bold text-[#3730A3]">
                      {client.businessName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{client.businessName}</h3>
                    <p className="text-[11px] text-[#64748B]">
                      {client.industry} • {client.targetLocation}
                    </p>
                  </div>
                </div>
                <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                  {client.crmStage || client.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {client.socialPlatforms.map((p) => (
                  <span
                    key={p}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] text-[#64748B]"
                  >
                    {p}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-xs">
                <span className="text-[#64748B]">
                  {postCount} posts • {client.assignedMemberIds.length} team
                  {client.monthlyRetainer ? ` • ₹${client.monthlyRetainer.toLocaleString()}/mo` : ''}
                </span>
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {currentUser.permissions.editClients && (
                    <button
                      type="button"
                      onClick={() => openEditModal(client)}
                      title="Edit client"
                      className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {(isSuperAdminOwner || currentUser.permissions.deleteClients) && (
                    <button
                      type="button"
                      onClick={() => toggleArchiveClient(client.id)}
                      title={client.status === 'Active' ? 'Archive client' : 'Restore client'}
                      className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                    >
                      {client.status === 'Active' ? (
                        <Archive className="h-3.5 w-3.5" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => enterClientPortal(client.id)}
                    className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#3730A3]"
                  >
                    <ExternalLink className="h-3 w-3" /> Client Portal
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* Selected Isolated Client Workspace Container (11 Sub-Sections) */}
      <div className="lux-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
              Isolated Client Workspace
            </div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              {activeClient.businessName}
            </h3>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['overview', 'Overview'],
                ['social-accounts', 'Social Accounts'],
                ['projects', 'Projects & Tasks'],
                ['calendar', 'Content Calendar'],
                ['posts', 'Posts'],
                ['ai-content', 'AI Content'],
                ['captions', 'Captions'],
                ['reel-scripts', 'Reel Scripts'],
                ['hashtags', 'Hashtags'],
                ['campaigns', 'Campaigns'],
                ['media', 'Media Library'],
                ['analytics', 'Analytics'],
                ['reports', 'Reports'],
                ['invoices', 'Invoices'],
                ['approvals', 'Approvals'],
                ['team', 'Team Assignments'],
              ] as Array<[WorkspaceTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setWsTab(id)}
                className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold ${
                  wsTab === id
                    ? 'bg-[#EEF2FF] text-[#0F172A]'
                    : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {wsTab === 'overview' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <div className="font-bold text-[#0F172A]">Business Information</div>
              <div><strong>Contact:</strong> {activeClient.contactPerson}</div>
              <div><strong>Email:</strong> {activeClient.email}</div>
              <div><strong>Phone:</strong> {activeClient.phoneNumber}</div>
              <div><strong>Address:</strong> {activeClient.businessAddress}</div>
              <div><strong>CRM Stage:</strong> {activeClient.crmStage || 'Active Retainer'}</div>
              <div><strong>Monthly Retainer (Sample):</strong> ₹{(activeClient.monthlyRetainer || 0).toLocaleString()}</div>
            </div>
            <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <div className="font-bold text-[#0F172A]">Marketing &amp; AI Memory</div>
              <div><strong>Audience:</strong> {activeClient.targetAudience}</div>
              <div><strong>Products:</strong> {activeClient.products}</div>
              <div><strong>Goal:</strong> {activeClient.primaryMarketingGoal}</div>
              <div><strong>Competitors:</strong> {activeClient.competitors}</div>
            </div>
            <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <div className="font-bold text-[#0F172A]">Brand Guidelines</div>
              <div><strong>Tone:</strong> {activeClient.contentTone} ({activeClient.brandVoice})</div>
              <div><strong>Fonts:</strong> {activeClient.preferredFonts}</div>
              <div><strong>Avoid:</strong> {activeClient.wordsToAvoid || 'None'}</div>
              <div><strong>Instructions:</strong> {activeClient.brandInstructions}</div>
            </div>
          </div>
        )}

        {wsTab === 'social-accounts' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {cSocialAccounts.length === 0 ? (
                <div className="col-span-3 rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                  No social media accounts added for {activeClient.businessName} yet.
                </div>
              ) : (
                cSocialAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-start justify-between rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0F172A]">
                        {acc.platform} • {acc.accountName}
                      </div>
                      <div className="text-[#3730A3]">{acc.handle}</div>
                      <div className="mt-1 text-[11px] text-[#64748B]">
                        {acc.followersCount.toLocaleString()} followers •{' '}
                        <span
                          className={
                            acc.tokenExpired
                              ? 'font-semibold text-[#B91C1C]'
                              : acc.connectionMode === 'oauth_connected'
                                ? 'font-semibold text-[#15803D]'
                                : ''
                          }
                        >
                          {acc.tokenExpired ? 'Token Expired (Reconnect)' : acc.status}
                        </span>
                      </div>
                      {acc.tokenExpiresAt && (
                        <div className="mt-0.5 text-[10px] text-[#64748B]">
                          Expires: {acc.tokenExpiresAt.slice(0, 10)}
                        </div>
                      )}
                    </div>
                    {currentUser.permissions.editClients && (
                      <div className="flex flex-col items-end gap-1">
                        <button
                          type="button"
                          onClick={() => void handleRefreshAccount(acc.id)}
                          className="text-[11px] font-medium text-[#3730A3] hover:underline"
                        >
                          Verify / Refresh
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveSocialAccount(acc.id)}
                          className="text-[11px] text-[#B91C1C] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {currentUser.permissions.editClients && (
              <form
                onSubmit={handleAddSocialAccount}
                className="grid grid-cols-1 gap-2.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-5"
              >
                <select
                  value={saPlatform}
                  onChange={(e) => setSaPlatform(e.target.value as SocialChannel)}
                  className="lux-input bg-white text-xs"
                >
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  value={saName}
                  onChange={(e) => setSaName(e.target.value)}
                  placeholder="Profile Name"
                  className="lux-input bg-white text-xs"
                />
                <input
                  value={saHandle}
                  onChange={(e) => setSaHandle(e.target.value)}
                  placeholder="@handle"
                  className="lux-input bg-white text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={saFollowers}
                  onChange={(e) => setSaFollowers(e.target.value)}
                  placeholder="Followers"
                  className="lux-input bg-white text-xs"
                />
                <div className="flex gap-1.5">
                  <select
                    value={saStatus}
                    onChange={(e) => setSaStatus(e.target.value as ClientSocialAccount['status'])}
                    className="lux-input bg-white text-xs"
                  >
                    <option value="Planning Profile">Planning Profile</option>
                    <option value="Connected (Simulated)">Connected (Sim)</option>
                  </select>
                  <button type="submit" className="lux-btn-primary shrink-0 px-3 text-xs">
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOAuthCheck(saPlatform)}
                    className="lux-btn-secondary shrink-0 px-2.5 text-xs"
                    title="Check official OAuth configuration status"
                  >
                    Connect OAuth
                  </button>
                </div>
              </form>
            )}

            {oauthReadiness.length > 0 && (
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                <div className="mb-2 font-semibold text-[#0F172A]">
                  Official Social API OAuth Readiness &amp; Permissions
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {oauthReadiness.map((item) => (
                    <div
                      key={item.platform}
                      className="rounded-[7px] border border-[#E2E8F0] bg-white p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-bold text-[#0F172A]">
                        <span>{item.platform}</span>
                        <span
                          className={
                            item.configured ? 'text-[#15803D]' : 'text-[#946825]'
                          }
                        >
                          {item.configured ? 'Credentials Ready' : 'Pending Env Config'}
                        </span>
                      </div>
                      <div className="mt-1 text-[#64748B]">
                        Env: {item.requiredEnvVars.join(', ')}
                      </div>
                      {item.publishingCapabilities && item.publishingCapabilities.length > 0 && (
                        <div className="mt-1 text-[#64748B]">
                          Supports: {item.publishingCapabilities.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {wsTab === 'projects' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">
                {cProjects.length} project(s) and {cTasks.length} deliverable task(s) for{' '}
                <strong>{activeClient.businessName}</strong>.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="lux-btn-primary px-3 py-1.5 text-xs"
              >
                Open Full Projects &amp; Kanban →
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {cProjects.map((p) => {
                const done = p.milestones.filter((m) => m.completed).length;
                return (
                  <div key={p.id} className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="flex items-center justify-between">
                      <strong className="text-[#0F172A]">{p.name}</strong>
                      <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold">
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#64748B]">{p.description}</p>
                    <div className="mt-2 text-[11px] text-[#3730A3]">
                      Milestones {done}/{p.milestones.length} • Due {p.dueDate}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {wsTab === 'invoices' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">
                Client Invoices (Sample Prototype Data) for <strong>{activeClient.businessName}</strong>
              </span>
              <span className="rounded bg-[#EEF2FF] px-2.5 py-1 font-semibold text-[#0F172A]">
                Retainer: ₹{(activeClient.monthlyRetainer || 0).toLocaleString()}/mo
              </span>
            </div>
            {cInvoices.length === 0 ? (
              <p className="text-[#64748B]">No sample invoices issued for this client yet.</p>
            ) : (
              <div className="lux-table-wrap">
                <table className="lux-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Description</th>
                      <th>Due Date</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="font-mono font-semibold text-[#0F172A]">{inv.invoiceNumber}</td>
                        <td>{inv.retainerLabel}</td>
                        <td className="text-[#64748B]">{inv.dueDate}</td>
                        <td className="font-semibold">₹{inv.totalAmount.toLocaleString()}</td>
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

        {(wsTab === 'calendar' || wsTab === 'posts' || wsTab === 'approvals') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">
                Showing {cPosts.length} client-isolated post(s) for{' '}
                <strong>{activeClient.businessName}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    wsTab === 'calendar' ? 'calendar' : wsTab === 'approvals' ? 'approvals' : 'posts'
                  )
                }
                className="lux-btn-primary px-3 py-1.5 text-xs"
              >
                Open Full {wsTab === 'calendar' ? 'Calendar' : wsTab === 'approvals' ? 'Approvals' : 'Posts'} View
              </button>
            </div>
            <div className="lux-table-wrap">
              <table className="lux-table">
                <thead>
                  <tr>
                    <th>Post Title</th>
                    <th>Platform</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {cPosts.map((p) => (
                    <tr key={p.id}>
                      <td className="font-semibold text-[#0F172A]">{p.title}</td>
                      <td className="text-xs">{p.platform}</td>
                      <td className="text-xs text-[#64748B]">{p.contentType}</td>
                      <td>
                        <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold">
                          {p.status}
                        </span>
                      </td>
                      <td className="text-xs text-[#64748B]">{p.scheduledDate || 'Unscheduled'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(wsTab === 'ai-content' || wsTab === 'captions' || wsTab === 'reel-scripts' || wsTab === 'hashtags') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div>
                <strong>Saved Client AI Assets ({cSavedAI.length})</strong> • Keywords:{' '}
                <span className="text-[#3730A3]">{activeClient.primaryKeywords}</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ai-studio')}
                className="lux-btn-primary px-3 py-1.5 text-xs"
              >
                Open AI Content Studio for {activeClient.businessName}
              </button>
            </div>
            {cSavedAI.length === 0 ? (
              <p className="text-xs text-[#64748B]">No saved AI scripts or captions for this client yet.</p>
            ) : (
              cSavedAI.map((s) => (
                <div key={s.id} className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                  <div className="font-semibold text-[#0F172A]">
                    {s.title} ({s.workflow} • {s.language})
                  </div>
                  <p className="mt-1 whitespace-pre-line text-[#64748B]">{s.content}</p>
                </div>
              ))
            )}
          </div>
        )}

        {wsTab === 'campaigns' && (
          <div className="space-y-2">
            {cCampaigns.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <div>
                  <div className="font-semibold text-[#0F172A]">{c.name}</div>
                  <div className="text-[#64748B]">{c.objective}</div>
                </div>
                <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold">{c.status}</span>
              </div>
            ))}
          </div>
        )}

        {wsTab === 'media' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {cMedia.map((m) => (
              <div key={m.id} className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <div className="font-semibold text-[#0F172A]">{m.name}</div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
                  {m.folder} • {m.sizeLabel}
                </div>
              </div>
            ))}
          </div>
        )}

        {(wsTab === 'analytics' || wsTab === 'reports') && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Published (Sample)</div>
                <div className="text-lg font-bold text-[#0F172A]">{cAnalytics.postsPublished}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Total Reach (Sample)</div>
                <div className="text-lg font-bold text-[#0F172A]">{cAnalytics.totalReach.toLocaleString()}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Engagement (Sample)</div>
                <div className="text-lg font-bold text-[#0F172A]">{cAnalytics.engagement.toLocaleString()}</div>
              </div>
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[#64748B]">Monthly Completion</div>
                <div className="text-lg font-bold text-[#3730A3]">{cAnalytics.monthlyCompletionPct}%</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="lux-btn-secondary px-3 py-1.5 text-xs"
            >
              Open Full Client Analytics &amp; PDF Report →
            </button>
          </div>
        )}

        {wsTab === 'team' && (
          <div className="space-y-2.5">
            <p className="text-xs text-[#64748B]">
              Assign agency team members to <strong>{activeClient.businessName}</strong> (Permanent Super Admin always retains oversight):
            </p>
            <div className="flex flex-wrap gap-2">
              {state.team.map((m) => {
                const assigned = activeClient.assignedMemberIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={m.isPermanentOwner || !isSuperAdminOwner}
                    onClick={() => {
                      const next = assigned
                        ? activeClient.assignedMemberIds.filter((id) => id !== m.id)
                        : [...activeClient.assignedMemberIds, m.id];
                      assignMembersToClient(activeClient.id, next);
                    }}
                    className={`rounded-[7px] border px-3 py-1.5 text-xs ${
                      assigned
                        ? 'border-[#3730A3] bg-[#EEF2FF] font-semibold text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    {m.fullName} ({m.role})
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Client Full Form Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveClient}
            className="lux-card max-h-[92vh] w-full max-w-4xl space-y-5 overflow-y-auto p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                {editingId ? 'Edit Client Business & Guidelines' : 'Add New Client Workspace'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Section 1: Business Information */}
            <div className="space-y-3 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#3730A3]">
                1. Business Information
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Business Name *</label>
                  <input
                    required
                    value={form.businessName}
                    onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Industry</label>
                  <input
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Business Website</label>
                  <input
                    value={form.businessWebsite}
                    onChange={(e) => setForm({ ...form, businessWebsite: e.target.value })}
                    placeholder="https://..."
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Contact Person</label>
                  <input
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Phone Number</label>
                  <input
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">Business Address</label>
                  <input
                    value={form.businessAddress}
                    onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">CRM Pipeline Stage</label>
                  <select
                    value={form.crmStage || 'Onboarding'}
                    onChange={(e) =>
                      setForm({ ...form, crmStage: e.target.value as ClientCrmStage })
                    }
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  >
                    {CRM_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Monthly Retainer (₹ Sample)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.monthlyRetainer ?? 45000}
                    onChange={(e) =>
                      setForm({ ...form, monthlyRetainer: Number(e.target.value) || 0 })
                    }
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Business Logo</label>
                  <label className="lux-btn-secondary flex cursor-pointer items-center justify-center gap-1.5 bg-white px-3 py-1.5 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    {form.businessLogo ? 'Logo Selected' : 'Upload Logo'}
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            {/* Section 2: Marketing Information */}
            <div className="space-y-3 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#3730A3]">
                2. Marketing Information (Powers Client AI Memory)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Target Audience</label>
                  <input
                    value={form.targetAudience}
                    onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Target Location</label>
                  <input
                    value={form.targetLocation}
                    onChange={(e) => setForm({ ...form, targetLocation: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">Business Description</label>
                  <textarea
                    rows={2}
                    value={form.businessDescription}
                    onChange={(e) => setForm({ ...form, businessDescription: e.target.value })}
                    className="lux-input w-full bg-white p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Brand Voice</label>
                  <input
                    value={form.brandVoice}
                    onChange={(e) => setForm({ ...form, brandVoice: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Primary Marketing Goal</label>
                  <input
                    value={form.primaryMarketingGoal}
                    onChange={(e) => setForm({ ...form, primaryMarketingGoal: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Main Services</label>
                  <input
                    value={form.mainServices}
                    onChange={(e) => setForm({ ...form, mainServices: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Products</label>
                  <input
                    value={form.products}
                    onChange={(e) => setForm({ ...form, products: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Competitors</label>
                  <input
                    value={form.competitors}
                    onChange={(e) => setForm({ ...form, competitors: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Primary Keywords</label>
                  <input
                    value={form.primaryKeywords}
                    onChange={(e) => setForm({ ...form, primaryKeywords: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Social Media Platforms</label>
                <div className="flex flex-wrap gap-1.5">
                  {CHANNELS.map((ch) => {
                    const active = form.socialPlatforms.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            socialPlatforms: active
                              ? prev.socialPlatforms.filter((x) => x !== ch)
                              : [...prev.socialPlatforms, ch],
                          }))
                        }
                        className={`rounded-[6px] border px-2.5 py-1 text-xs ${
                          active
                            ? 'border-[#3730A3] bg-[#EEF2FF] font-semibold text-[#0F172A]'
                            : 'border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 3: Brand Guidelines */}
            <div className="space-y-3 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#3730A3]">
                3. Brand Guidelines
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Brand Colours (comma hex)</label>
                  <input
                    value={form.brandColours.join(', ')}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        brandColours: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Preferred Fonts</label>
                  <input
                    value={form.preferredFonts}
                    onChange={(e) => setForm({ ...form, preferredFonts: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Content Tone</label>
                  <input
                    value={form.contentTone}
                    onChange={(e) => setForm({ ...form, contentTone: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Words to Avoid</label>
                  <input
                    value={form.wordsToAvoid}
                    onChange={(e) => setForm({ ...form, wordsToAvoid: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Brand Instructions</label>
                  <input
                    value={form.brandInstructions}
                    onChange={(e) => setForm({ ...form, brandInstructions: e.target.value })}
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="lux-btn-primary px-5 py-2 text-xs">
                {editingId ? 'Save Client Changes' : 'Create Client Workspace'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
