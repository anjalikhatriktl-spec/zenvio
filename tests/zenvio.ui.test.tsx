// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { PortalLoginScreen } from '../src/pages/portals/PortalLoginPages';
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

    const emailInput = screen.getByLabelText('Email Address') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(emailInput.type).toBe('email');
    expect(passwordInput.type).toBe('password');

    const toggleBtn = screen.getByLabelText('Show password');
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');

    const hideBtn = screen.getByLabelText('Hide password');
    fireEvent.click(hideBtn);
    expect(passwordInput.type).toBe('password');
  });

  it('does NOT auto-login unauthenticated browsers into a dashboard', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: false }),
    });
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/agency/login');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Agency Workspace Sign In')).toBeTruthy();
    });
    expect(screen.queryByText('Agency Command Center')).toBeNull();
  });
});
