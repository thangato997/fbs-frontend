import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { createMockMeta, mockUserSummary } from '@/mocks/http';
import { getHandlers } from '@/mocks/index';
import { memberHandlers, resetMemberMockState } from '@/mocks/handlers/member.handlers';

const server = setupServer();

const memberUser: AuthUser = {
  id: mockUserSummary.id,
  email: mockUserSummary.email,
  phone: mockUserSummary.phone,
  fullName: mockUserSummary.fullName,
  role: mockUserSummary.role,
  status: mockUserSummary.status,
  loyaltyTier: mockUserSummary.loyaltyTier,
  loyaltyPoints: mockUserSummary.loyaltyPoints,
};

function LocationProbe() {
  const location = useLocation();
  return (
    <div
      data-testid="location-probe"
      data-pathname={location.pathname}
      data-search={location.search}
    />
  );
}

function seedSession(user: AuthUser = memberUser) {
  setAuthSession({
    accessToken: 'access-token-fe18',
    refreshToken: 'refresh-token-fe18',
    user,
  });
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

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  sessionStorage.clear();
  clearAuthSession();
  resetMemberMockState();
  server.use(...getHandlers({ useMock: true }));
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

describe('SCR-09 Member profile, saved passengers & logout (FE-18)', () => {
  it('renders profile summary, loyalty points and saved passengers, then updates profile via PUT /member/profile', async () => {
    const actor = userEvent.setup();
    let updateBody: unknown = null;
    server.use(
      http.put(`${API_BASE_URL}/member/profile`, async ({ request }) => {
        updateBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            ...memberUser,
            loyaltyTier: 'Hạng Vàng',
            fullName: 'Nguyễn Văn Bình',
            phone: '0912345678',
            activePriceAlertsCount: 2,
            availableVouchersCount: 3,
            createdAt: '2026-01-15T08:00:00Z',
          },
          meta: createMockMeta(),
        });
      }),
    );
    seedSession();
    renderAppAt('/member/profile');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Thông tin hồ sơ & điểm thưởng' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Trang thành viên' })).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', {
      name: 'Điều hướng tài khoản thành viên',
    });
    expect(within(sidebar).getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(within(sidebar).getByText('an.nguyen@email.com')).toBeInTheDocument();
    expect(within(sidebar).getByText('Hạng Vàng')).toBeInTheDocument();
    expect(within(sidebar).getByText('2.450 điểm')).toBeInTheDocument();
    expect(
      within(sidebar).getByRole('link', { name: 'Hành khách đã lưu (SCR-09)' }),
    ).toHaveAttribute('href', '/member/saved-passengers');
    expect(within(sidebar).getByRole('link', { name: 'Lịch sử đặt vé (SCR-10)' })).toHaveAttribute(
      'href',
      '/member/bookings',
    );

    expect(await screen.findByText('MR · NGUYEN VAN AN')).toBeInTheDocument();
    expect(screen.getByText('ADT · 15/08/1995')).toBeInTheDocument();
    expect(screen.getByText('C9812345 (VN)')).toBeInTheDocument();
    expect(screen.getByText('MRS · TRAN THI BINH')).toBeInTheDocument();

    const fullNameInput = screen.getByLabelText('Họ và tên');
    await actor.clear(fullNameInput);
    await actor.type(fullNameInput, 'Nguyễn Văn Bình');
    const phoneInput = screen.getByLabelText('Số điện thoại');
    await actor.clear(phoneInput);
    await actor.type(phoneInput, '0912 345 678');
    await actor.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('Cập nhật hồ sơ thành công')).toBeInTheDocument();
    expect(updateBody).toEqual({ fullName: 'Nguyễn Văn Bình', phone: '0912345678' });
    expect(within(sidebar).getByText('Nguyễn Văn Bình')).toBeInTheDocument();
  }, 15000);

  it('validates, creates and deletes a saved passenger through POST/DELETE /member/saved-passengers', async () => {
    const actor = userEvent.setup();
    seedSession();
    renderAppAt('/member/profile');

    await screen.findByText('MR · NGUYEN VAN AN');
    await actor.click(screen.getByRole('button', { name: '+ Thêm hành khách' }));

    const dialog = await screen.findByRole('dialog', { name: 'Thêm hành khách' });
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu hành khách' }));
    expect(
      await within(dialog).findByText('Vui lòng nhập họ hành khách.'),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Họ (Last Name) *'), {
      target: { value: 'Trần' },
    });
    expect(within(dialog).getByLabelText('Họ (Last Name) *')).toHaveValue('TRAN');
    fireEvent.change(within(dialog).getByLabelText('Tên đệm & Tên (First & Middle) *'), {
      target: { value: 'Thị Lan' },
    });
    expect(within(dialog).getByLabelText('Tên đệm & Tên (First & Middle) *')).toHaveValue(
      'THI LAN',
    );
    fireEvent.change(within(dialog).getByLabelText('Số CCCD / Hộ chiếu'), {
      target: { value: 'c1234567' },
    });
    expect(within(dialog).getByLabelText('Số CCCD / Hộ chiếu')).toHaveValue('C1234567');

    await actor.click(within(dialog).getByLabelText('Ngày sinh *'));
    await actor.click(await screen.findByRole('button', { name: '1' }));

    await actor.click(within(dialog).getByRole('button', { name: 'Lưu hành khách' }));

    expect(await screen.findByText('Đã lưu hành khách')).toBeInTheDocument();
    expect(await screen.findByText('MR · TRAN THI LAN')).toBeInTheDocument();
    expect(screen.getByText('C1234567 (VN)')).toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Xóa hành khách TRAN THI LAN' }));
    const deleteDialog = await screen.findByRole('dialog', { name: 'Xóa hành khách đã lưu?' });
    await actor.click(
      within(deleteDialog).getByRole('button', { name: 'Xóa hành khách' }),
    );

    expect(await screen.findByText('Đã xóa hành khách')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('MR · TRAN THI LAN')).not.toBeInTheDocument();
    });
  }, 15000);

  it('calls logout() for current-device logout and redirects away from protected route', async () => {
    const actor = userEvent.setup();
    let logoutBody: unknown = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        logoutBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: { message: 'Đăng xuất thành công.' },
          meta: createMockMeta(),
        });
      }),
    );
    seedSession();
    renderAppAt('/member/profile');

    await screen.findByRole('heading', { level: 2, name: 'Thông tin hồ sơ & điểm thưởng' });
    const sidebar = screen.getByRole('complementary', {
      name: 'Điều hướng tài khoản thành viên',
    });
    await actor.click(within(sidebar).getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(getAuthSession().accessToken).toBeNull());
    expect(logoutBody).toEqual({
      refreshToken: 'refresh-token-fe18',
      allDevices: false,
    });
    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
  }, 15000);

  it('calls logout({ allDevices: true }) from the "Đăng xuất tất cả thiết bị" button', async () => {
    const actor = userEvent.setup();
    let logoutBody: unknown = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        logoutBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: { message: 'Đăng xuất thành công.' },
          meta: createMockMeta(),
        });
      }),
    );
    seedSession();
    renderAppAt('/member/profile');

    await screen.findByRole('heading', { level: 2, name: 'Thông tin hồ sơ & điểm thưởng' });
    const sidebar = screen.getByRole('complementary', {
      name: 'Điều hướng tài khoản thành viên',
    });
    await actor.click(
      within(sidebar).getByRole('button', { name: 'Đăng xuất tất cả thiết bị' }),
    );

    await waitFor(() => expect(getAuthSession().accessToken).toBeNull());
    expect(logoutBody).toEqual({
      refreshToken: 'refresh-token-fe18',
      allDevices: true,
    });
    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
  }, 15000);
});

describe('SCR-10 Member booking history 3 tabs & actions (FE-18)', () => {
  it('shows UPCOMING tab with PENDING_PAYMENT continue-payment action and loads COMPLETED/CANCELLED tabs', async () => {
    const actor = userEvent.setup();
    const requestedTabs: string[] = [];
    server.use(
      http.get(`${API_BASE_URL}/member/bookings`, ({ request }) => {
        const url = new URL(request.url);
        const tab = url.searchParams.get('tab') ?? 'UPCOMING';
        requestedTabs.push(tab);
        const itemsByTab: Record<string, unknown[]> = {
          UPCOMING: [
            {
              bookingId: 90012,
              pnrCode: 'VX8K9P',
              status: 'TICKETED',
              statusLabel: 'Đã xuất vé',
              routeSummary: 'SGN → HAN',
              flightNumber: 'VN 214',
              airlineCode: 'VN',
              departureLocal: '07:00',
              departureDateLabel: '10/12/2026',
              departureTimeUtc: '2026-12-10T00:00:00Z',
              timezoneLabel: 'GMT+7',
              passengerCount: 1,
              grandTotal: 2265000,
              currency: 'VND',
              ttlExpiresAt: null,
              availableActions: ['MANAGE_BOOKING', 'DOWNLOAD_ETICKET'],
            },
            {
              bookingId: 90013,
              pnrCode: 'SV3N8M',
              status: 'PENDING_PAYMENT',
              statusLabel: 'Chờ thanh toán',
              routeSummary: 'HAN → DAD',
              flightNumber: 'VJ 511',
              airlineCode: 'VJ',
              departureLocal: '14:20',
              departureDateLabel: '22/12/2026',
              departureTimeUtc: '2026-12-22T07:20:00Z',
              timezoneLabel: 'GMT+7',
              passengerCount: 1,
              grandTotal: 1380000,
              currency: 'VND',
              ttlExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
              availableActions: ['CONTINUE_PAYMENT', 'MANAGE_BOOKING'],
            },
          ],
          COMPLETED: [
            {
              bookingId: 90001,
              pnrCode: 'AX2B3C',
              status: 'TICKETED',
              statusLabel: 'Đã xuất vé',
              routeSummary: 'SGN → NRT',
              flightNumber: 'VN 312',
              airlineCode: 'VN',
              departureLocal: '09:30',
              departureDateLabel: '20/10/2026',
              departureTimeUtc: '2026-10-20T02:30:00Z',
              timezoneLabel: 'GMT+7',
              passengerCount: 2,
              grandTotal: 18750000,
              currency: 'VND',
              ttlExpiresAt: null,
              availableActions: ['MANAGE_BOOKING'],
            },
          ],
          CANCELLED: [
            {
              bookingId: 90005,
              pnrCode: 'EX1K2L',
              status: 'CANCELLED',
              statusLabel: 'Đã hủy',
              routeSummary: 'SGN → HPH',
              flightNumber: 'VJ 286',
              airlineCode: 'VJ',
              departureLocal: '16:10',
              departureDateLabel: '15/06/2026',
              departureTimeUtc: '2026-06-15T09:10:00Z',
              timezoneLabel: 'GMT+7',
              passengerCount: 1,
              grandTotal: 1540000,
              currency: 'VND',
              ttlExpiresAt: null,
              availableActions: [],
            },
          ],
        };
        return HttpResponse.json({
          success: true,
          data: {
            tabCounts: { UPCOMING: 2, COMPLETED: 1, CANCELLED: 1 },
            items: itemsByTab[tab] ?? [],
            pagination: { page: 0, size: 10, totalElements: 1, totalPages: 1 },
          },
          meta: createMockMeta(),
        });
      }),
    );
    seedSession();
    renderAppAt('/member/bookings');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Lịch sử đặt vé của tôi' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('PNR: VX8K9P')).toBeInTheDocument();
    expect(screen.getByText('PNR: SV3N8M')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sắp bay (2)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Đã hoàn tất (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Đã hủy / Hoàn (1)' })).toBeInTheDocument();

    const continuePayment = screen.getByRole('link', { name: 'Tiếp tục thanh toán' });
    expect(continuePayment).toHaveAttribute('href', '/booking/checkout?pnr=SV3N8M');
    const manageLinks = screen.getAllByRole('link', { name: 'Quản lý đặt chỗ (MMB)' });
    expect(manageLinks.map((link) => link.getAttribute('href'))).toEqual(
      expect.arrayContaining(['/lookup?pnr=VX8K9P', '/lookup?pnr=SV3N8M']),
    );
    expect(screen.getByText(/Giữ chỗ còn/)).toBeInTheDocument();

    await act(async () => {
      await actor.click(screen.getByRole('tab', { name: 'Đã hoàn tất (1)' }));
    });
    expect(await screen.findByText('PNR: AX2B3C')).toBeInTheDocument();
    expect(screen.queryByText('PNR: SV3N8M')).not.toBeInTheDocument();

    await act(async () => {
      await actor.click(screen.getByRole('tab', { name: 'Đã hủy / Hoàn (1)' }));
    });
    expect(await screen.findByText('PNR: EX1K2L')).toBeInTheDocument();
    expect(requestedTabs).toEqual(['UPCOMING', 'COMPLETED', 'CANCELLED']);
  });

  it('triggers GET /public/bookings/{pnrCode}/eticket.pdf from DOWNLOAD_ETICKET action', async () => {
    const actor = userEvent.setup();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let eticketRequestUrl: string | null = null;
    server.use(
      http.get(`${API_BASE_URL}/public/bookings/:pnrCode/eticket.pdf`, ({ request }) => {
        eticketRequestUrl = request.url;
        const bytes = new TextEncoder().encode('%PDF-1.4 mock');
        return HttpResponse.arrayBuffer(bytes.buffer, {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="eticket-VX8K9P.pdf"',
          },
        });
      }),
    );
    seedSession();
    renderAppAt('/member/bookings');

    await screen.findByText('PNR: VX8K9P');
    await actor.click(screen.getByRole('button', { name: 'Tải vé PDF (E-Ticket)' }));

    await waitFor(() => {
      expect(eticketRequestUrl).toContain('/public/bookings/VX8K9P/eticket.pdf');
    });
  });

  it('renders booking statuses in English when language is switched', async () => {
    await i18n.changeLanguage('en');
    seedSession();
    renderAppAt('/member/bookings');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'My booking history' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Upcoming (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Completed (4)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue payment' })).toHaveAttribute(
      'href',
      '/booking/checkout?pnr=SV3N8M',
    );
  });
});

describe('member MSW handlers', () => {
  it('supports profile update and saved passenger CRUD on the default mock state', async () => {
    server.use(...memberHandlers);
    const updated = await fetch(`${API_BASE_URL}/member/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Nguyễn Văn Cường', phone: null }),
    });
    const profilePayload = (await updated.json()) as {
      data: { fullName: string; phone: string | null };
    };
    expect(profilePayload.data.fullName).toBe('Nguyễn Văn Cường');
    expect(profilePayload.data.phone).toBeNull();

    const created = await fetch(`${API_BASE_URL}/member/saved-passengers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'MS',
        lastName: 'LE',
        firstName: 'THI HOA',
        gender: 'FEMALE',
        dob: '1998-04-02',
        nationality: 'VN',
      }),
    });
    expect(created.status).toBe(201);
    const createdPayload = (await created.json()) as {
      data: { id: number; passengerType: string };
    };
    expect(createdPayload.data.id).toBe(504);
    expect(createdPayload.data.passengerType).toBe('ADT');

    const removed = await fetch(`${API_BASE_URL}/member/saved-passengers/504`, {
      method: 'DELETE',
    });
    expect(removed.status).toBe(200);
  });
});
