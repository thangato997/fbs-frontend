import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuthSession, getAuthSession, setAuthSession, type AuthUser } from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import {
  createSavedPassenger,
  deleteSavedPassenger,
  fetchSavedPassengers,
  type SavedPassenger,
} from '@/features/member';
import i18n from '@/i18n';
import { createMockMeta } from '@/mocks/http';
import { getHandlers } from '@/mocks/index';

const server = setupServer();

const memberUser: AuthUser = {
  id: 1001,
  email: 'an.nguyen@email.com',
  phone: '0909888684',
  fullName: 'Nguyễn Văn An',
  role: 'MEMBER',
  status: 'ACTIVE',
  loyaltyTier: 'Hạng Vàng',
  loyaltyPoints: 2450,
};

const realProfile = {
  id: memberUser.id,
  email: memberUser.email,
  phone: memberUser.phone,
  fullName: 'Nguyễn Văn Backend',
  role: 'MEMBER',
  status: 'ACTIVE',
  loyaltyTier: 'Hạng Bạch Kim',
  loyaltyPoints: 9876,
  activePriceAlertsCount: 4,
  availableVouchersCount: 5,
  createdAt: '2025-05-01T08:00:00Z',
};

const realSavedPassenger: SavedPassenger = {
  id: 701,
  title: 'MR',
  lastName: 'LE',
  firstName: 'VAN REAL',
  fullNameIata: 'LE VAN REAL',
  passengerType: 'ADT',
  gender: 'MALE',
  dob: '1990-01-20',
  nationality: 'VN',
  documentType: 'PASSPORT',
  documentNumber: 'B1234567',
  passportExpiry: '2032-06-30',
  isPassportValid6Months: true,
  loyaltyCardNumber: 'VN12345678',
};

interface CapturedRequest {
  method: string;
  pathname: string;
  search: string;
  authorization: string | null;
  acceptLanguage: string | null;
}

function capture(request: Request): CapturedRequest {
  const url = new URL(request.url);
  return {
    method: request.method,
    pathname: url.pathname,
    search: url.search,
    authorization: request.headers.get('Authorization'),
    acceptLanguage: request.headers.get('Accept-Language'),
  };
}

function seedSession(token = 'access-token-int07') {
  setAuthSession({
    accessToken: token,
    refreshToken: 'refresh-token-int07',
    user: memberUser,
  });
}

function renderAppAt(initialEntry: string) {
  return render(
    <QueryClientProvider client={createAppQueryClient()}>
      <MemoryRouter initialEntries={[initialEntry]}>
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
  server.use(...getHandlers({ useMock: true, disabledGroups: 'member' }));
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

describe('SCR-09/SCR-10 real /member/** API integration (INT-07)', () => {
  it('loads and updates SCR-09 profile and saved passengers from the real member endpoints with auth headers', async () => {
    const actor = userEvent.setup();
    const requests: CapturedRequest[] = [];
    let updateBody: unknown = null;

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json({
          success: true,
          data: realProfile,
          meta: createMockMeta(),
        });
      }),
      http.get(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json({
          success: true,
          data: [realSavedPassenger],
          meta: createMockMeta(),
        });
      }),
      http.put(`${API_BASE_URL}/member/profile`, async ({ request }) => {
        requests.push(capture(request));
        updateBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            ...realProfile,
            fullName: (updateBody as { fullName: string }).fullName,
            phone: (updateBody as { phone: string | null }).phone,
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
    expect(await screen.findByText('MR · LE VAN REAL')).toBeInTheDocument();
    const sidebar = screen.getByRole('complementary', {
      name: 'Điều hướng tài khoản thành viên',
    });
    expect(await screen.findByText('Nguyễn Văn Backend')).toBeInTheDocument();
    expect(screen.getByText('9.876 điểm')).toBeInTheDocument();

    await waitFor(() => {
      expect(requests.map((item) => `${item.method} ${item.pathname}`)).toEqual(
        expect.arrayContaining([
          'GET /api/v1/member/profile',
          'GET /api/v1/member/saved-passengers',
        ]),
      );
    });
    expect(requests.every((item) => item.authorization === 'Bearer access-token-int07')).toBe(true);
    expect(requests.every((item) => item.acceptLanguage === 'vi')).toBe(true);

    const fullNameInput = screen.getByLabelText('Họ và tên');
    await actor.clear(fullNameInput);
    await actor.type(fullNameInput, 'Nguyễn Văn Cập Nhật');
    await actor.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('Cập nhật hồ sơ thành công')).toBeInTheDocument();
    expect(updateBody).toEqual({ fullName: 'Nguyễn Văn Cập Nhật', phone: '0909888684' });
    expect(await within(sidebar).findByText('Nguyễn Văn Cập Nhật')).toBeInTheDocument();
    expect(requests.at(-1)).toMatchObject({
      method: 'PUT',
      pathname: '/api/v1/member/profile',
      authorization: 'Bearer access-token-int07',
      acceptLanguage: 'vi',
    });
  }, 15000);

  it('loads SCR-10 booking history tabs and downloads e-ticket from the real endpoints', async () => {
    const actor = userEvent.setup();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const requests: CapturedRequest[] = [];

    const bookingItem = {
      bookingId: 99001,
      pnrCode: 'RLT123',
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
    };

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json({
          success: true,
          data: realProfile,
          meta: createMockMeta(),
        });
      }),
      http.get(`${API_BASE_URL}/member/bookings`, ({ request }) => {
        requests.push(capture(request));
        const url = new URL(request.url);
        const tab = url.searchParams.get('tab') ?? 'UPCOMING';
        const items =
          tab === 'UPCOMING'
            ? [bookingItem]
            : [{ ...bookingItem, bookingId: 99002, pnrCode: 'RLT999' }];
        return HttpResponse.json({
          success: true,
          data: {
            tabCounts: { UPCOMING: 1, COMPLETED: 1, CANCELLED: 0 },
            items,
            pagination: { page: 0, size: 10, totalElements: items.length, totalPages: 1 },
          },
          meta: createMockMeta(),
        });
      }),
      http.get(`${API_BASE_URL}/public/bookings/:pnrCode/eticket.pdf`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.arrayBuffer(new Uint8Array([37, 80, 68, 70]).buffer, {
          headers: { 'Content-Type': 'application/pdf' },
        });
      }),
    );

    seedSession();
    renderAppAt('/member/bookings');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Lịch sử đặt vé của tôi' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('PNR: RLT123')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sắp bay (1)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const bookingsRequest = requests.find((item) => item.pathname === '/api/v1/member/bookings');
    expect(bookingsRequest).toMatchObject({
      method: 'GET',
      pathname: '/api/v1/member/bookings',
      authorization: 'Bearer access-token-int07',
      acceptLanguage: 'vi',
    });
    expect(bookingsRequest?.search).toContain('tab=UPCOMING');

    await actor.click(screen.getByRole('tab', { name: 'Đã hoàn tất (1)' }));
    expect(await screen.findByText('PNR: RLT999')).toBeInTheDocument();
    expect(
      requests.filter((item) => item.pathname === '/api/v1/member/bookings').at(-1)?.search,
    ).toContain('tab=COMPLETED');

    await actor.click(screen.getByRole('button', { name: 'Tải vé PDF (E-Ticket)' }));
    await waitFor(() => {
      expect(
        requests.some((item) => item.pathname === '/api/v1/public/bookings/RLT999/eticket.pdf'),
      ).toBe(true);
    });
    const eticketRequest = requests.find(
      (item) => item.pathname === '/api/v1/public/bookings/RLT999/eticket.pdf',
    );
    expect(eticketRequest).toMatchObject({
      authorization: 'Bearer access-token-int07',
      acceptLanguage: 'vi',
    });
  }, 15000);

  it('refreshes an expired access token once (single-flight) on 401 from member endpoints and retries with the new token', async () => {
    const profileTokens: Array<string | null> = [];
    const savedPassengerTokens: Array<string | null> = [];
    let refreshBody: unknown = null;
    let refreshCalls = 0;

    const expiredResponse = () =>
      HttpResponse.json(
        {
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Access token expired.' },
          meta: createMockMeta(),
        },
        { status: 401 },
      );

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        const auth = request.headers.get('Authorization');
        profileTokens.push(auth);
        if (auth === 'Bearer expired-token') {
          return expiredResponse();
        }
        return HttpResponse.json({
          success: true,
          data: { ...realProfile, fullName: 'Nguyễn Văn Sau Làm Mới' },
          meta: createMockMeta(),
        });
      }),
      http.get(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        const auth = request.headers.get('Authorization');
        savedPassengerTokens.push(auth);
        if (auth === 'Bearer expired-token') {
          return expiredResponse();
        }
        return HttpResponse.json({
          success: true,
          data: [realSavedPassenger],
          meta: createMockMeta(),
        });
      }),
      http.post(`${API_BASE_URL}/auth/refresh`, async ({ request }) => {
        refreshCalls += 1;
        refreshBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'new-access-token',
            refreshToken: 'new-refresh-token',
            user: memberUser,
          },
          meta: createMockMeta(),
        });
      }),
    );

    seedSession('expired-token');
    renderAppAt('/member/profile');

    expect(await screen.findByText('Nguyễn Văn Sau Làm Mới')).toBeInTheDocument();
    expect(await screen.findByText('MR · LE VAN REAL')).toBeInTheDocument();
    expect(refreshCalls).toBe(1);
    expect(refreshBody).toEqual({ refreshToken: 'refresh-token-int07' });
    expect(profileTokens).toEqual(['Bearer expired-token', 'Bearer new-access-token']);
    expect(savedPassengerTokens).toEqual(['Bearer expired-token', 'Bearer new-access-token']);
    expect(getAuthSession()).toMatchObject({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    });
  }, 15000);

  it('calls saved-passenger CRUD endpoints with Bearer auth when the member mock group is disabled', async () => {
    const requests: CapturedRequest[] = [];
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json({
          success: true,
          data: [realSavedPassenger],
          meta: createMockMeta(),
        });
      }),
      http.post(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json(
          {
            success: true,
            data: {
              ...realSavedPassenger,
              id: 702,
              title: 'MS',
              lastName: 'TRAN',
              firstName: 'THI MOI',
              fullNameIata: 'TRAN THI MOI',
            },
            meta: createMockMeta(),
          },
          { status: 201 },
        );
      }),
      http.delete(`${API_BASE_URL}/member/saved-passengers/:id`, ({ request }) => {
        requests.push(capture(request));
        return HttpResponse.json({
          success: true,
          data: { deletedId: 702 },
          meta: createMockMeta(),
        });
      }),
    );

    seedSession();
    expect(await fetchSavedPassengers()).toHaveLength(1);
    const created = await createSavedPassenger({
      title: 'MS',
      lastName: 'TRAN',
      firstName: 'THI MOI',
      gender: 'FEMALE',
      dob: '1997-03-15',
      nationality: 'VN',
      documentType: 'PASSPORT',
      documentNumber: 'D1234567',
      passportExpiry: '2031-01-01',
      loyaltyCardNumber: null,
    });
    expect(created.id).toBe(702);
    expect(await deleteSavedPassenger(702)).toBe(702);

    expect(requests.map((item) => `${item.method} ${item.pathname}`)).toEqual([
      'GET /api/v1/member/saved-passengers',
      'POST /api/v1/member/saved-passengers',
      'DELETE /api/v1/member/saved-passengers/702',
    ]);
    expect(requests.every((item) => item.authorization === 'Bearer access-token-int07')).toBe(true);
    expect(requests.every((item) => item.acceptLanguage === 'vi')).toBe(true);
  });
});
