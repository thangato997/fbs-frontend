import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession, getAuthSession, setAuthSession, type AuthUser } from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import i18n from '@/i18n';
import { adminOpsHandlers } from '@/mocks/handlers/admin.handlers';
import { memberHandlers, resetMemberMockState } from '@/mocks/handlers/member.handlers';
import { LoginForm } from './components/LoginForm';
import { hasRequiredRole, ADMIN_ROLES, MEMBER_ROLES } from './rbac';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  clearAuthSession();
  resetMemberMockState();
  server.use(...memberHandlers, ...adminOpsHandlers);
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  clearAuthSession();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function makeUser(role: AuthUser['role']): AuthUser {
  return {
    id: 1001,
    email: `${role.toLowerCase()}@sanve.vn`,
    phone: '0909888684',
    fullName: `User ${role}`,
    role,
    status: 'ACTIVE',
    loyaltyPoints: 500,
  };
}

function LocationProbe() {
  const location = useLocation();
  const state = location.state as { from?: { pathname?: string; search?: string } } | null;
  return (
    <div
      data-testid="location-probe"
      data-pathname={location.pathname}
      data-from={state?.from ? `${state.from.pathname ?? ''}${state.from.search ?? ''}` : ''}
    />
  );
}

function renderAppAt(initialEntry: string) {
  const queryClient = createAppQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ProtectedRoute, RBAC & ForbiddenPage (INT-01)', () => {
  it('checks hasRequiredRole helper accurately', () => {
    expect(hasRequiredRole(null, MEMBER_ROLES)).toBe(false);
    expect(hasRequiredRole(makeUser('MEMBER'), [])).toBe(false);
    expect(hasRequiredRole(makeUser('MEMBER'), MEMBER_ROLES)).toBe(true);
    expect(hasRequiredRole(makeUser('MEMBER'), ADMIN_ROLES)).toBe(false);
    expect(hasRequiredRole(makeUser('CS_STAFF'), ADMIN_ROLES)).toBe(true);
    expect(hasRequiredRole(makeUser('OPS_ADMIN'), ADMIN_ROLES)).toBe(true);
    expect(hasRequiredRole(makeUser('SUPER_ADMIN'), ADMIN_ROLES)).toBe(true);
  });

  it.each(['/admin', '/admin/bookings?status=FAILED', '/member', '/member/profile', '/account'])(
    'redirects unauthenticated user from %s to /login with state.from',
    (targetPath) => {
      renderAppAt(targetPath);

      const probe = screen.getByTestId('location-probe');
      expect(probe).toHaveAttribute('data-pathname', '/login');
      expect(probe).toHaveAttribute('data-from', targetPath);
      expect(screen.getByRole('button', { name: 'Đăng nhập ngay' })).toBeInTheDocument();
    },
  );

  it('allows MEMBER to access /member and /account, but redirects /admin to /403 (AC #2)', () => {
    setAuthSession({
      accessToken: 'jwt_member',
      refreshToken: 'rt_member',
      user: makeUser('MEMBER'),
    });

    const { unmount } = renderAppAt('/member');
    expect(screen.getByRole('heading', { level: 1, name: 'Trang thành viên' })).toBeInTheDocument();
    unmount();

    const { unmount: unmountAccount } = renderAppAt('/account');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tài khoản của tôi' }),
    ).toBeInTheDocument();
    unmountAccount();

    renderAppAt('/admin/bookings');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Bạn không có quyền truy cập' }),
    ).toBeInTheDocument();
  });

  it.each(['CS_STAFF', 'OPS_ADMIN', 'SUPER_ADMIN'] as const)(
    'allows %s to access /admin and /member routes',
    (role) => {
      setAuthSession({
        accessToken: `jwt_${role}`,
        refreshToken: `rt_${role}`,
        user: makeUser(role),
      });

      const { unmount } = renderAppAt('/admin');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' }),
      ).toBeInTheDocument();
      unmount();

      renderAppAt('/member');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Trang thành viên' }),
      ).toBeInTheDocument();
    },
  );

  it('renders ForbiddenPage in English and clears auth session when switching account', async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage('en');

    setAuthSession({
      accessToken: 'jwt_member',
      refreshToken: 'rt_member',
      user: makeUser('MEMBER'),
    });

    renderAppAt('/admin');

    expect(
      screen.getByRole('heading', { level: 1, name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');

    await user.click(screen.getByRole('button', { name: 'Sign out & switch account' }));

    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login');
  });

  it('displays accountNotVerified message in LoginForm on HTTP 403', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'ACCOUNT_NOT_VERIFIED',
              message: 'Tài khoản chưa kích hoạt OTP.',
            },
            meta: { timestamp: '2026-12-16T10:00:00Z', requestId: 'req_403' },
          },
          { status: 403 },
        ),
      ),
    );

    render(
      <MemoryRouter>
        <LoginForm onSuccess={() => undefined} onForgotPassword={() => undefined} />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Email hoặc Số điện thoại*'), 'pending@sanve.vn');
    await user.type(screen.getByLabelText('Mật khẩu*'), 'Password@123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập ngay' }));

    expect(await screen.findByText('Tài khoản chưa kích hoạt OTP.')).toBeInTheDocument();
  });
});
