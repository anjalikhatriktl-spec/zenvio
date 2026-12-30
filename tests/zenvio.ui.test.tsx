// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { PortalLoginScreen } from '../src/pages/portals/PortalLoginPages';
import { AgencyDashboardPage } from '../src/pages/agency/TasksAndOperationsPages';
import { AgencyProvider } from '../src/context/AgencyContext';
import App from '../src/App';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ZENVIO UI & Authentication Gate Verification', () => {
  it('renders PortalLoginScreen with aligned email/password controls and working visibility toggle', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: false }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AgencyProvider>
        <PortalLoginScreen
          portalKind="agency"
          onSwitchPortalPath={vi.fn()}
          onAuthenticated={vi.fn()}
          notify={vi.fn()}
        />
      </AgencyProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('ZENVIO').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('Agency Workspace Sign In')).toBeTruthy();
    expect(screen.queryByText(/Demo password/i)).toBeNull();
    expect(screen.queryByText(/Demo Accounts/i)).toBeNull();
    expect(screen.queryByText(/Continue with Google/i)).toBeNull();
    expect(screen.queryByText(/Forgot password/i)).toBeNull();

    const emailInput = screen.getByLabelText('Email Address') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(emailInput.type).toBe('email');
    expect(emailInput.value).toBe('');
    expect(passwordInput.type).toBe('password');
    expect(passwordInput.value).toBe('');

    const toggleBtn = screen.getByLabelText('Show password');
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');

    const hideBtn = screen.getByLabelText('Hide password');
    fireEvent.click(hideBtn);
    expect(passwordInput.type).toBe('password');
  });

  it('redirects unauthenticated direct URL visits to /agency/login and never auto-logins', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        authenticated: false,
        adminOnlyMode: true,
        passwordRecoveryConfigured: false,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/agency/dashboard');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Agency Workspace Sign In')).toBeTruthy();
      expect(window.location.pathname).toBe('/agency/login');
    });
    expect(screen.queryByText('Agency Command Center')).toBeNull();
  });

  it('renders simplified Agency Dashboard with 4 core KPIs, 4-column Project Overview, and zero clutter', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              authenticated: true,
              portalType: 'agency',
              user: {
                id: 'tm_owner_anjali',
                fullName: 'Anjali Khatri',
                email: 'anjalikhatri@gmail.com',
                avatarUrl: '',
                role: 'Super Admin',
                jobTitle: 'Agency Founder & Owner',
                isPermanentOwner: true,
                invitationStatus: 'Accepted',
                accountStatus: 'Active',
                assignedClientIds: ['cli_luxe'],
                assignedProjectIds: [],
                permissions: {
                  viewClients: true,
                  addClients: true,
                  editClients: true,
                  deleteClients: true,
                  createPosts: true,
                  editPosts: true,
                  approvePosts: true,
                  schedulePosts: true,
                  manageCampaigns: true,
                  viewAnalytics: true,
                  manageMedia: true,
                  generateAIContent: true,
                  manageTeamMembers: true,
                  manageProjects: true,
                  manageFinance: true,
                  manageAutomations: true,
                  useCommunicationHub: true,
                },
                joinedAt: '2026-01-10',
                lastLoginAt: '2026-12-24 10:00',
                mustChangePassword: false,
              },
            }),
        } as Response;
      }
      if (url.includes('/workspace/bootstrap')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              clients: [
                {
                  id: 'cli_luxe',
                  businessName: 'Luxe Atelier Essentials',
                  industry: 'Luxury Skincare',
                  status: 'Active',
                  monthlyRetainer: 75000,
                },
              ],
              projects: [
                {
                  id: 'prj_1',
                  clientId: 'cli_luxe',
                  name: 'Q1 Brand Launch',
                  dueDate: '2026-04-30',
                  status: 'In Progress',
                  milestones: [],
                },
              ],
              posts: [
                {
                  id: 'post_1',
                  clientId: 'cli_luxe',
                  title: 'Botanical Launch Reel',
                  platform: 'Instagram',
                  status: 'Scheduled',
                  scheduledDate: '2026-12-30',
                },
              ],
              tasks: [
                {
                  id: 'tsk_1',
                  clientId: 'cli_luxe',
                  title: 'Finalize Hero Reel',
                  status: 'To Do',
                  dueDate: '2026-04-20',
                },
              ],
              activity: [
                {
                  id: 'act_1',
                  actorName: 'Anjali Khatri',
                  action: 'scheduled',
                  target: 'Botanical Launch Reel',
                  createdAt: '2m ago',
                },
              ],
            }),
        } as Response;
      }
      return { ok: true, text: async () => '{}' } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AgencyProvider>
        <AgencyDashboardPage onNavigate={vi.fn()} onQuickCreatePost={vi.fn()} />
      </AgencyProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Anjali')).toBeTruthy();
    });
    expect(screen.getByText("Here's what's happening in your agency.")).toBeTruthy();
    expect(screen.getByText('Active Clients')).toBeTruthy();
    expect(screen.getByText('Scheduled Posts')).toBeTruthy();
    expect(screen.getByText('Pending Approvals')).toBeTruthy();
    expect(screen.getByText('Pending Tasks')).toBeTruthy();
    expect(screen.getByText('Project Overview')).toBeTruthy();
    expect(screen.getByText('Project Name')).toBeTruthy();
    expect(screen.getByText('Upcoming Content')).toBeTruthy();
    expect(screen.getByText('Recent Activity')).toBeTruthy();

    expect(screen.queryByText('Monthly Retainers')).toBeNull();
    expect(screen.queryByText('Task Status Distribution')).toBeNull();
    expect(screen.queryByText('Team Workload')).toBeNull();
  });
});
