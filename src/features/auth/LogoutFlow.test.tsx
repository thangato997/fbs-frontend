import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AUTH_SESSION_STORAGE_KEY,
  clearAuthSession,
  getAuthSession,
  registerAuthSessionSync,
  setAuthSession,
  type AuthUser,
} from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import i18n from '@/i18n';
import { adminOpsHandlers } from '@/mocks/handlers/admin.handlers';
import { memberHandlers, resetMemberMockState } from '@/mocks/handlers/member.handlers';

const server = setupServer();

const mockMeta = {
  timestamp: '2026-12-17T04:30:00Z',
  requestId: 'req_logout_flow',
};

const memberUser: AuthUser = {
  id: 1001,
  email: 'an.nguyen@email.com',
  phone: '0909888684',
  fullName: 'Nguyễn Văn An',
  role: 'MEMBER',
  status: 'ACTIVE',
  loyaltyPoints: 2450,
};

const adminUser: AuthUser = {
  id: 2001,
  email: 'ops@sanve.vn',
  phone: '0909888684',
  fullName: 'Trần Quản Trị',
  role: 'OPS_ADMIN',
  status: 'ACTIVE',
  loyaltyPoints: 0,
};

function seedSession(user: AuthUser) {
  setAuthSession({
    accessToken: 'access-token-flow',
    refreshToken: 'refresh-token-flow',
    user,
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe" data-pathname={location.pathname} />;
}

function renderAppAt(initialEntry: string) {
  return render(
    <QueryClientProvider client={createAppQueryClient()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function logoutSuccessResponse() {
  return HttpResponse.json({
    success: true,
    data: { message: 'Đăng xuất thành công.' },
    meta: mockMeta,
  });
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  clearAuthSession();
  document.body.style.overflow = '';
  resetMemberMockState();
  server.use(...memberHandlers, ...adminOpsHandlers);
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
});

afterAll(() => {
  server.close();
});

describe('Account dropdown, logout toast & protected-route redirect (INT-01-1)', () => {
  it('shows profile and booking-history links, hides admin portal for MEMBER, and logs out from the desktop menu', async () => {
    const actor = userEvent.setup();
    let capturedRequest: Request | null = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        capturedRequest = request.clone();
        return logoutSuccessResponse();
      }),
    );
    seedSession(memberUser);
    renderAppAt('/');

    const header = screen.getByRole('banner');
    const accountTrigger = within(header).getByRole('button', { name: 'Nguyễn Văn An' });
    await actor.click(accountTrigger);

    expect(screen.getByRole('link', { name: 'Hồ sơ cá nhân' })).toHaveAttribute(
      'href',
      '/member/profile',
    );
    expect(screen.getByRole('link', { name: 'Lịch sử đặt vé' })).toHaveAttribute(
      'href',
      '/member/bookings',
    );
    expect(screen.queryByRole('link', { name: 'Cổng Quản trị' })).not.toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(getAuthSession().accessToken).toBeNull());
    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest!.headers.get('Authorization')).toBe('Bearer access-token-flow');
    await expect(capturedRequest!.json()).resolves.toEqual({
      refreshToken: 'refresh-token-flow',
      allDevices: false,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();

    expect(await screen.findByText('Đăng xuất thành công')).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/');
  });

  it.each([
    { path: '/member/profile', user: memberUser },
    { path: '/admin', user: adminUser },
  ])('redirects from protected $path to /login after logout', async ({ path, user }) => {
    const actor = userEvent.setup();
    server.use(http.post(`${API_BASE_URL}/auth/logout`, logoutSuccessResponse));
    seedSession(user);
    renderAppAt(path);

    const header = screen.getByRole('banner');
    await actor.click(within(header).getByRole('button', { name: user.fullName }));
    const accountMenu = screen.getByLabelText('Menu tài khoản');
    await actor.click(within(accountMenu).getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
    const loginHeader = screen.getByRole('banner');
    expect(within(loginHeader).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(getAuthSession().accessToken).toBeNull();
  });

  it('shows account info and links + logout inside the mobile drawer', async () => {
    const actor = userEvent.setup();
    let requestCount = 0;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, () => {
        requestCount += 1;
        return logoutSuccessResponse();
      }),
    );
    seedSession(memberUser);
    renderAppAt('/');

    await actor.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Menu điều hướng' });

    expect(within(mobileNav).getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(within(mobileNav).getByText('an.nguyen@email.com')).toBeInTheDocument();
    expect(within(mobileNav).getByRole('link', { name: 'Hồ sơ cá nhân' })).toHaveAttribute(
      'href',
      '/member/profile',
    );
    expect(within(mobileNav).getByRole('link', { name: 'Lịch sử đặt vé' })).toHaveAttribute(
      'href',
      '/member/bookings',
    );
    expect(
      within(mobileNav).queryByRole('link', { name: 'Cổng Quản trị' }),
    ).not.toBeInTheDocument();

    await actor.click(within(mobileNav).getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(getAuthSession().accessToken).toBeNull());
    expect(requestCount).toBe(1);
    expect(screen.queryByRole('navigation', { name: 'Menu điều hướng' })).not.toBeInTheDocument();
    expect(await screen.findByText('Đăng xuất thành công')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('shows the admin portal for admin roles and renders the account menu in English', async () => {
    const actor = userEvent.setup();
    server.use(http.post(`${API_BASE_URL}/auth/logout`, logoutSuccessResponse));
    await i18n.changeLanguage('en');
    seedSession(adminUser);
    renderAppAt('/');

    const header = screen.getByRole('banner');
    await actor.click(within(header).getByRole('button', { name: adminUser.fullName }));

    expect(screen.getByRole('link', { name: 'My profile' })).toHaveAttribute(
      'href',
      '/member/profile',
    );
    expect(screen.getByRole('link', { name: 'Booking history' })).toHaveAttribute(
      'href',
      '/member/bookings',
    );
    expect(screen.getByRole('link', { name: 'Admin portal' })).toHaveAttribute('href', '/admin');

    await actor.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Logged out successfully')).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('disables the logout action and shows a loading label while the request is pending', async () => {
    const actor = userEvent.setup();
    let releaseGate: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    let requestStarted = false;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async () => {
        requestStarted = true;
        await gate;
        return logoutSuccessResponse();
      }),
    );
    seedSession(memberUser);
    renderAppAt('/');

    const header = screen.getByRole('banner');
    await actor.click(within(header).getByRole('button', { name: memberUser.fullName }));
    await actor.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(requestStarted).toBe(true));
    const loadingItem = await screen.findByRole('button', { name: 'Đang đăng xuất...' });
    expect(loadingItem).toBeDisabled();
    expect(loadingItem).toHaveAttribute('aria-busy', 'true');

    releaseGate!();

    await waitFor(() =>
      expect(within(header).getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument(),
    );
    expect(await screen.findByText('Đăng xuất thành công')).toBeInTheDocument();
  });

  it('updates the header and leaves a protected page when another tab logs out', async () => {
    const unregisterSync = registerAuthSessionSync();
    try {
      seedSession(memberUser);
      renderAppAt('/member/profile');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Trang thành viên' }),
      ).toBeInTheDocument();

      // Another tab clears the persisted session; browsers dispatch `storage` only
      // to the other tabs, so emulate that event here.
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_SESSION_STORAGE_KEY,
          newValue: null,
        }),
      );

      await waitFor(() =>
        expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
      );
      const header = screen.getByRole('banner');
      expect(within(header).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
        'href',
        '/login',
      );
      expect(getAuthSession()).toEqual({
        accessToken: null,
        refreshToken: null,
        user: null,
      });
    } finally {
      unregisterSync();
    }
  });

  it('remounts the toast (restarting its auto-dismiss timer) when logging out again within five seconds', async () => {
    const actor = userEvent.setup();
    server.use(http.post(`${API_BASE_URL}/auth/logout`, logoutSuccessResponse));
    seedSession(memberUser);
    renderAppAt('/');

    const header = screen.getByRole('banner');
    await actor.click(within(header).getByRole('button', { name: memberUser.fullName }));
    await actor.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    const firstToast = await screen.findByRole('status');
    expect(firstToast).toHaveTextContent('Đăng xuất thành công');

    act(() => {
      seedSession(memberUser);
    });
    await actor.click(within(header).getByRole('button', { name: memberUser.fullName }));
    await actor.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(screen.getByRole('status')).not.toBe(firstToast));
    expect(screen.getByRole('status')).toHaveTextContent('Đăng xuất thành công');
  });
});
