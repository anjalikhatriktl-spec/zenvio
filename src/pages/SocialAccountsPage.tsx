import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  Users,
  Link2,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { OAuthReadiness, Platform, SocialAccount } from '../types';

export function SocialAccountsPage({
  canManage,
  notify,
}: {
  canManage: boolean;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [oauthReadiness, setOauthReadiness] = useState<OAuthReadiness[]>([]);
  const [loading, setLoading] = useState(true);

  const [platform, setPlatform] = useState<Platform>('Instagram');
  const [accountName, setAccountName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [followersCount, setFollowersCount] = useState(0);

  const [oauthModal, setOauthModal] = useState<{
    platform: string;
    message: string;
    requiredEnvVars: string[];
    requiredScopes: string[];
    docsNote: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SocialAccount | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        accounts: SocialAccount[];
        oauthReadiness: OAuthReadiness[];
      }>('/api/accounts');
      setAccounts(res.accounts);
      setOauthReadiness(res.oauthReadiness);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  async function handleAddPlanningProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!accountName.trim() || !handle.trim()) return;
    try {
      await apiRequest('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          platform,
          accountName: accountName.trim(),
          handle: handle.trim(),
          bio: bio.trim(),
          followersCount: Number(followersCount) || 0,
        }),
      });
      setAccountName('');
      setHandle('');
      setBio('');
      setFollowersCount(0);
      notify('success', `Added ${platform} planning profile.`);
      loadAccounts();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not add account.');
    }
  }

  async function handleOAuthConnect(targetPlatform: Platform) {
    try {
      const res = await apiRequest<{ configured: boolean; authorizationUrl?: string }>(
        `/api/oauth/${targetPlatform}/connect`,
        { method: 'POST' }
      );
      if (res.configured && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 501 && err.data) {
        const d = err.data as {
          platform: string;
          error: string;
          requiredEnvVars: string[];
          requiredScopes: string[];
          docsNote: string;
        };
        setOauthModal({
          platform: d.platform,
          message: d.error,
          requiredEnvVars: d.requiredEnvVars || [],
          requiredScopes: d.requiredScopes || [],
          docsNote: d.docsNote || '',
        });
      } else {
        notify('error', err instanceof Error ? err.message : 'OAuth check failed.');
      }
    }
  }

  async function confirmDisconnect() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/accounts/${deleteTarget.id}`, { method: 'DELETE' });
      setAccounts((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      notify('success', `Removed ${deleteTarget.account_name}`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not remove account.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Honest Architecture Banner */}
      <div className="lux-card flex items-start gap-3 p-4 text-xs text-[#0F172A]">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#3730A3]" />
        <div>
          <p className="font-semibold">Official OAuth & Planning Profile Architecture</p>
          <p className="mt-0.5 leading-relaxed text-[#64748B]">
            ZENVIO never fabricates OAuth connections or fakes external publishing. Add{' '}
            <strong className="text-[#0F172A]">Planning Profiles</strong> below to organize
            calendars, previews, and team approvals immediately, or configure official OAuth app
            credentials in <code className="rounded bg-[#F1F5F9] px-1 py-0.5">.env</code> for live
            API sync.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Add Account Profile Form */}
        {canManage && (
          <form onSubmit={handleAddPlanningProfile} className="lux-card space-y-4 p-5 lg:col-span-4">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Add Social Planning Profile
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as Platform)}
                className="lux-input w-full px-3 py-2 text-sm"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                Account / Page Name
              </label>
              <input
                type="text"
                required
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="e.g., Acme Studio"
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                Handle / Profile URL
              </label>
              <input
                type="text"
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@acmestudio"
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                Bio / Channel Notes
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Brand voice or audience notes"
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                Current Followers (Reference)
              </label>
              <input
                type="number"
                min={0}
                value={followersCount}
                onChange={(e) => setFollowersCount(Number(e.target.value))}
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="lux-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              Add Planning Profile
            </button>
          </form>
        )}

        {/* Workspace Accounts List */}
        <div className={canManage ? 'space-y-4 lg:col-span-8' : 'space-y-4 lg:col-span-12'}>
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Workspace Social Profiles ({accounts.length})
          </h3>
          {loading ? (
            <div className="lux-card h-40 animate-pulse" />
          ) : accounts.length === 0 ? (
            <div className="lux-card p-8 text-center text-sm text-[#64748B]">
              No social accounts added yet. Add a planning profile on the left or configure OAuth.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {accounts.map((acc) => (
                <div key={acc.id} className="lux-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <PlatformIcon platform={acc.platform} size="lg" />
                        <div>
                          <h4 className="text-sm font-semibold text-[#0F172A]">
                            {acc.account_name}
                          </h4>
                          <p className="text-xs text-[#64748B]">{acc.handle}</p>
                        </div>
                      </div>
                      <span
                        className={`rounded-[7px] border px-2 py-0.5 text-[10px] font-semibold ${
                          acc.connection_mode === 'oauth_connected'
                            ? 'border-[#15803D]/30 bg-[#15803D]/12 text-[#15803D]'
                            : 'border-[#B45309]/30 bg-[#B45309]/12 text-[#312E81]'
                        }`}
                      >
                        {acc.connection_mode === 'oauth_connected'
                          ? 'OAuth Connected'
                          : 'Planning Only'}
                      </span>
                    </div>
                    {acc.bio && <p className="mt-3 text-xs text-[#64748B]">{acc.bio}</p>}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                      <Users className="h-3.5 w-3.5" />
                      {acc.followers_count.toLocaleString()} followers
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(acc)}
                        className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/12"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Disconnect
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Official OAuth Integrations Readiness */}
      <div className="lux-card p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Official Platform OAuth Integrations
            </h3>
            <p className="text-xs text-[#64748B]">
              Server-verified OAuth 2.0 readiness and required API scopes per network
            </p>
          </div>
          <Link2 className="h-4 w-4 text-[#64748B]" />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {oauthReadiness.map((item) => (
            <div
              key={item.platform}
              className="flex flex-col justify-between rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <PlatformIcon platform={item.platform} size="sm" />
                    <span className="text-sm font-semibold text-[#0F172A]">
                      {item.platform} API
                    </span>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      item.configured
                        ? 'bg-[#15803D]/15 text-[#15803D]'
                        : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    {item.configured ? 'Configured' : 'Env Required'}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#64748B]">{item.docsNote}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {item.scopes.map((s) => (
                    <span
                      key={s}
                      className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {canManage && (
                <button
                  type="button"
                  onClick={() => handleOAuthConnect(item.platform)}
                  className="lux-btn-secondary mt-4 inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#3730A3]" />
                  Connect {item.platform} via OAuth
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* OAuth Setup Info Modal */}
      {oauthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#B45309]/15 text-[#3730A3]">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {oauthModal.platform} OAuth Credentials Required
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{oauthModal.message}</p>
              </div>
            </div>
            <div className="mt-4 space-y-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
              <div>
                <span className="font-semibold text-[#0F172A]">Required Environment Variables:</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {oauthModal.requiredEnvVars.map((v) => (
                    <code
                      key={v}
                      className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[#3730A3]"
                    >
                      {v}
                    </code>
                  ))}
                </div>
              </div>
              <div>
                <span className="font-semibold text-[#0F172A]">Official OAuth Scopes:</span>
                <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                  {oauthModal.requiredScopes.join(', ')}
                </p>
              </div>
              <p className="text-[#64748B]">{oauthModal.docsNote}</p>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setOauthModal(null)}
                className="lux-btn-primary px-4 py-2 text-xs"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Social Account?"
        description={`Disconnect "${deleteTarget?.account_name}" (${deleteTarget?.handle}) from this workspace?`}
        confirmLabel="Disconnect"
        onConfirm={confirmDisconnect}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
