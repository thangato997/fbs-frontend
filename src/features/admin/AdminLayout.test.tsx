import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clearAuthSession,
  getAuthSession,
  setAuthSession,
  type AuthUser,
} from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import i18n from '@/i18n';
import { adminOpsHandlers, adminVouchersHandlers } from '@/mocks/handlers/admin.handlers';
import { createMockMeta } from '@/mocks/http';
import { AdminLayout } from './AdminLayout';

const server = setupServer();

function makeUser(role: AuthUser['role'], overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 2001,
    email: `${role.toLowerCase()}@sanve.vn`,
    phone: '0909000001',
    fullName: `Nhân sự ${role}`,
    role,
    status: 'ACTIVE',
    loyaltyPoints: 0,
    ...overrides,
  };
}

function seedSession(role: AuthUser['role'], overrides: Partial<AuthUser> = {}) {
  const user = makeUser(role, overrides);
  setAuthSession({
    accessToken: `access-${role}`,
    refreshToken: `refresh-${role}`,
    user,
  });
  return user;
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe" data-pathname={location.pathname} />;
}

function renderAppAt(initialEntry: string) {
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderLayout(props: { failedOrdersCount?: number } = {}) {
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin']}>
        <LocationProbe />
        <AdminLayout {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  clearAuthSession();
  document.body.style.overflow = '';
  server.use(...adminOpsHandlers, ...adminVouchersHandlers);
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
  document.body.style.overflow = '';
});

afterAll(() => {
  server.close();
});

describe('AdminLayout & Admin RBAC Routes (FE-20)', () => {
  it('renders /admin outside MainLayout with a single banner, single main landmark, navy sidebar, and skip link', async () => {
    seedSession('OPS_ADMIN');
    renderAppAt('/admin');

    expect(screen.getAllByRole('banner')).toHaveLength(1);
    const mains = document.querySelectorAll('main#main-content');
    expect(mains).toHaveLength(1);

    expect(screen.getByRole('link', { name: 'Chuyển đến nội dung chính' })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();

    const sidebar = screen.getByRole('complementary');
    expect(sidebar.firstElementChild).toHaveClass('bg-brand-navy', 'text-white');

    const header = screen.getByRole('banner');
    expect(header).toHaveClass('bg-surface', 'border-b', 'border-border-default');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' }),
    ).toBeInTheDocument();

    await waitFor(() =>
      expect(screen.getByTestId('sidebar-failed-orders-badge')).toHaveTextContent('3'),
    );
  });

  it('redirects unauthenticated guests to /login and MEMBER to /403', () => {
    const { unmount } = renderAppAt('/admin');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login');
    unmount();

    seedSession('MEMBER');
    renderAppAt('/admin');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
  });

  it('filters sidebar menu items accurately for CS_STAFF, OPS_ADMIN, and SUPER_ADMIN', async () => {
    seedSession('CS_STAFF');
    const { unmount: unmountCs } = renderAppAt('/admin');
    const csNav = screen.getByRole('navigation', { name: 'Menu điều hướng quản trị' });
    expect(within(csNav).getByRole('link', { name: /Tổng quan/ })).toBeInTheDocument();
    expect(within(csNav).getByRole('link', { name: /Đơn hàng/ })).toBeInTheDocument();
    expect(within(csNav).getByRole('link', { name: /Đơn lỗi xuất vé/ })).toBeInTheDocument();
    expect(within(csNav).getByRole('link', { name: /Duyệt hoàn tiền/ })).toBeInTheDocument();
    expect(within(csNav).getByRole('link', { name: /Khuyến mãi & Voucher/ })).toBeInTheDocument();
    expect(within(csNav).getByRole('link', { name: /Báo cáo doanh thu/ })).toBeInTheDocument();
    expect(
      within(csNav).queryByRole('link', { name: 'Chuyến bay & Lịch bay' }),
    ).not.toBeInTheDocument();
    expect(
      within(csNav).queryByRole('link', { name: 'Người dùng & Phân quyền' }),
    ).not.toBeInTheDocument();
    expect(
      within(csNav).queryByRole('link', { name: 'Nhật ký hệ thống' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
    unmountCs();

    seedSession('OPS_ADMIN');
    const { unmount: unmountOps } = renderAppAt('/admin');
    const opsNav = screen.getByRole('navigation', { name: 'Menu điều hướng quản trị' });
    expect(within(opsNav).getByRole('link', { name: /Chuyến bay & Lịch bay/ })).toBeInTheDocument();
    expect(within(opsNav).getByRole('link', { name: /Khuyến mãi & Voucher/ })).toBeInTheDocument();
    expect(within(opsNav).getByRole('link', { name: /Báo cáo doanh thu/ })).toBeInTheDocument();
    expect(
      within(opsNav).queryByRole('link', { name: 'Người dùng & Phân quyền' }),
    ).not.toBeInTheDocument();
    expect(
      within(opsNav).queryByRole('link', { name: 'Nhật ký hệ thống' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
    unmountOps();

    seedSession('SUPER_ADMIN');
    renderAppAt('/admin');
    const superNav = screen.getByRole('navigation', { name: 'Menu điều hướng quản trị' });
    expect(
      within(superNav).getByRole('link', { name: 'Chuyến bay & Lịch bay' }),
    ).toBeInTheDocument();
    expect(
      within(superNav).getByRole('link', { name: 'Người dùng & Phân quyền' }),
    ).toBeInTheDocument();
    expect(within(superNav).getByRole('link', { name: 'Nhật ký hệ thống' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
  });

  it('enforces route-level RBAC and allows CS_STAFF read-only access to /admin/reports', async () => {
    seedSession('CS_STAFF');
    const { unmount: unmountReports } = renderAppAt('/admin/reports');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Báo cáo doanh thu' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
    unmountReports();

    const { unmount: unmountFlights } = renderAppAt('/admin/flights');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
    unmountFlights();

    seedSession('OPS_ADMIN');
    const { unmount: unmountUsers } = renderAppAt('/admin/users');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
    unmountUsers();

    const { unmount: unmountAudit } = renderAppAt('/admin/audit-logs');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
    unmountAudit();

    seedSession('SUPER_ADMIN');
    renderAppAt('/admin/audit-logs');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Nhật ký hệ thống' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
  });

  it('redirects unknown /admin/* routes back to /admin instead of rendering 403', async () => {
    seedSession('SUPER_ADMIN');
    renderAppAt('/admin/does-not-exist');

    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/admin');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sidebar-failed-orders-badge')).toBeVisible());
  });

  it('loads all 3 Figma sidebar badges from GET /admin/dashboard/summary with accessible sr-only text', async () => {
    seedSession('OPS_ADMIN');
    renderLayout();

    const failedBadge = await screen.findByTestId('sidebar-failed-orders-badge');
    expect(failedBadge).toHaveTextContent('3 (3 đơn lỗi)');
    expect(failedBadge).toHaveClass('bg-semantic-danger', 'text-white');
    expect(failedBadge).not.toHaveAttribute('aria-label');

    const refundsBadge = screen.getByTestId('sidebar-refunds-badge');
    expect(refundsBadge).toHaveTextContent('5 (5 yêu cầu chờ duyệt)');
    expect(refundsBadge).toHaveClass('bg-semantic-danger', 'text-white');

    const reportsBadge = screen.getByTestId('sidebar-reports-badge');
    expect(reportsBadge).toHaveTextContent('1 (1 sai lệch đối soát)');
    expect(reportsBadge).toHaveClass('bg-semantic-danger', 'text-white');

    expect(screen.getByRole('link', { name: '3 đơn lỗi' })).toHaveAttribute(
      'href',
      '/admin/failed-orders',
    );
  });

  it('handles GET /admin/dashboard/summary HTTP 500 gracefully without crashing or showing badges', async () => {
    server.use(
      http.get(`${API_BASE_URL}/admin/dashboard/summary`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'INTERNAL_ERROR', message: 'Server error' },
            meta: createMockMeta(),
          },
          { status: 500 },
        ),
      ),
    );
    seedSession('OPS_ADMIN');
    renderLayout();

    expect(screen.getByRole('complementary')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('sidebar-failed-orders-badge')).not.toBeInTheDocument();
      expect(screen.queryByTestId('sidebar-refunds-badge')).not.toBeInTheDocument();
      expect(screen.queryByTestId('sidebar-reports-badge')).not.toBeInTheDocument();
    });
  });

  it('scopes dashboard summary query cache per user id', async () => {
    let callCount = 0;
    server.use(
      http.get(`${API_BASE_URL}/admin/dashboard/summary`, () => {
        callCount += 1;
        return HttpResponse.json({
          success: true,
          data: {
            gmvToday: 0,
            gmvChangePercent: 0,
            netRevenueToday: 0,
            netMarginPercent: 0,
            ticketsIssuedToday: 0,
            conversionRatePercent: 0,
            exceptionQueueCount: callCount === 1 ? 2 : 7,
            failureRatePercentThisHour: 0,
            slaAlertThresholdPercent: 1,
            pendingRefundExchangeCount: 0,
            reconciliationDiscrepancyCount: 0,
            currency: 'VND',
            topRoutes: [],
            refreshedAt: new Date().toISOString(),
          },
          meta: createMockMeta(),
        });
      }),
    );

    seedSession('OPS_ADMIN', { id: 2001 });
    renderLayout();
    expect(await screen.findByTestId('sidebar-failed-orders-badge')).toHaveTextContent('2');

    act(() => {
      setAuthSession({
        accessToken: 'access-2002',
        refreshToken: 'refresh-2002',
        user: makeUser('SUPER_ADMIN', { id: 2002 }),
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId('sidebar-failed-orders-badge')).toHaveTextContent('7'),
    );
    expect(callCount).toBe(2);
  });

  it('hides failed orders badge when count is 0 and caps display at 99+', () => {
    seedSession('OPS_ADMIN');
    const { unmount } = renderLayout({ failedOrdersCount: 0 });
    expect(screen.queryByTestId('sidebar-failed-orders-badge')).not.toBeInTheDocument();
    unmount();

    renderLayout({ failedOrdersCount: 150 });
    const badge = screen.getByTestId('sidebar-failed-orders-badge');
    expect(badge).toHaveTextContent('99+ (150 đơn lỗi)');
  });

  it('supports accessible mobile drawer with Escape/backdrop/close, focus trap, scroll lock, and desktop resize auto-close', async () => {
    const actor = userEvent.setup();
    const mediaListeners = new Set<(event: MediaQueryListEvent) => void>();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          mediaListeners.add(listener as (event: MediaQueryListEvent) => void);
        }
      },
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          mediaListeners.delete(listener as (event: MediaQueryListEvent) => void);
        }
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      seedSession('OPS_ADMIN');
      renderLayout({ failedOrdersCount: 3 });

      const menuButton = screen.getByRole('button', { name: 'Mở menu quản trị' });
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      expect(menuButton).toHaveAttribute('aria-controls', 'admin-mobile-sidebar');

      await actor.click(menuButton);

      expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      expect(document.body.style.overflow).toBe('hidden');
      expect(screen.getByRole('complementary')).toHaveAttribute('inert');
      const dialog = screen.getByRole('dialog', { name: 'Menu điều hướng quản trị' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog).toHaveAttribute('id', 'admin-mobile-sidebar');
      // Desktop and mobile badges use distinct testids to prevent duplicates
      expect(screen.getAllByTestId('sidebar-failed-orders-badge')).toHaveLength(1);
      expect(within(dialog).getByTestId('mobile-sidebar-failed-orders-badge')).toHaveTextContent(
        '3',
      );

      // Focus moves to close button inside dialog; Shift+Tab moves to brand link then wraps to logout
      const closeButton = within(dialog).getByRole('button', { name: 'Đóng menu quản trị' });
      expect(closeButton).toHaveFocus();
      await actor.tab({ shift: true });
      const brandLink = within(dialog).getByRole('link', { name: /SanVé Admin/ });
      expect(brandLink).toHaveFocus();
      await actor.tab({ shift: true });
      const mobileLogout = within(dialog).getByRole('button', { name: 'Đăng xuất' });
      expect(mobileLogout).toHaveFocus();
      await actor.tab();
      expect(brandLink).toHaveFocus();

      // Close with Escape restores focus
      await actor.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      expect(menuButton).toHaveFocus();

      // Close via backdrop click restores focus
      await actor.click(menuButton);
      await actor.click(screen.getByTestId('admin-mobile-backdrop'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(menuButton).toHaveFocus();

      // Close via X button restores focus
      await actor.click(menuButton);
      const reopenedCloseButton = within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Đóng menu quản trị',
      });
      await actor.click(reopenedCloseButton);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(menuButton).toHaveFocus();

      // Auto-close and unlock scroll when resizing up to desktop breakpoint
      await actor.click(menuButton);
      expect(document.body.style.overflow).toBe('hidden');
      act(() => {
        mediaListeners.forEach((listener) =>
          listener({ matches: true, media: '(min-width: 1024px)' } as MediaQueryListEvent),
        );
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('calls POST /auth/logout with loading state on sidebar logout and redirects to /login', async () => {
    const actor = userEvent.setup();
    let releaseGate: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    let capturedAuth: string | null = null;

    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        capturedAuth = request.headers.get('Authorization');
        await gate;
        return HttpResponse.json({
          success: true,
          data: { message: 'Đăng xuất thành công.' },
          meta: createMockMeta(),
        });
      }),
    );

    seedSession('OPS_ADMIN');
    renderLayout({ failedOrdersCount: 0 });

    const logoutButton = screen.getByRole('button', { name: 'Đăng xuất' });
    await actor.click(logoutButton);

    const loadingButton = await screen.findByRole('button', { name: 'Đang đăng xuất...' });
    expect(loadingButton).toBeDisabled();
    expect(loadingButton).toHaveAttribute('aria-busy', 'true');

    releaseGate!();

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
    expect(capturedAuth).toBe('Bearer access-OPS_ADMIN');
    expect(getAuthSession().accessToken).toBeNull();
  });

  it('reactively updates user display name and redirects on external session clear', async () => {
    seedSession('CS_STAFF', { fullName: '   ' });
    renderLayout({ failedOrdersCount: 0 });

    const sidebar = screen.getByRole('complementary');
    // Falls back to email when fullName is blank
    expect(within(sidebar).getByText('cs_staff@sanve.vn')).toBeInTheDocument();
    expect(within(sidebar).getByText('CSKH')).toBeInTheDocument();

    act(() => {
      setAuthSession({
        accessToken: 'access-updated',
        refreshToken: 'refresh-updated',
        user: makeUser('SUPER_ADMIN', { fullName: 'Nguyễn Super' }),
      });
    });

    expect(within(sidebar).getByText('Nguyễn Super')).toBeInTheDocument();
    expect(within(sidebar).getByText('Quản trị tối cao')).toBeInTheDocument();

    act(() => {
      clearAuthSession();
    });

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
  });

  it('toggles language with accessible label and renders Vietnamese subtitle', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderLayout({ failedOrdersCount: 0 });

    expect(screen.getByText('Cổng vận hành')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' });
    expect(toggle).toHaveTextContent('VI');

    await actor.click(toggle);

    await waitFor(() => {
      expect(screen.getByText('Operations Portal')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Switch to Vietnamese' })).toHaveTextContent('EN');
    });
  });
});
