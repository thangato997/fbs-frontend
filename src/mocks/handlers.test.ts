import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { clearAuthSession, setAuthSession, setBookingAccessToken } from '@/api/authSession';
import { createApiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';
import { getHandlers, parseDisabledMockGroups } from './index';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  clearAuthSession();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe('openapi-msw handlers & VITE_USE_MOCK / VITE_MOCK_DISABLED_GROUPS (FE-03)', () => {
  it('returns empty handler list when VITE_USE_MOCK is false', () => {
    expect(getHandlers({ useMock: false })).toEqual([]);
    expect(parseDisabledMockGroups('auth_core, flight , admin_ops')).toEqual(
      new Set(['auth_core', 'flight', 'admin_ops']),
    );
  });

  it('serves type-safe OpenAPI-compliant mock responses across all P0 API modules when VITE_USE_MOCK=true', async () => {
    server.use(...getHandlers({ useMock: true }));
    const client = createApiClient();

    // 1. Auth P0
    const loginRes = await client.POST('/auth/login', {
      body: { identifier: 'an.nguyen@email.com', password: 'Password@123' },
    });
    expect(loginRes.error).toBeUndefined();
    expect(loginRes.data?.success).toBe(true);
    expect(loginRes.data?.data.tokenType).toBe('Bearer');

    const logoutRes = await client.POST('/auth/logout', {
      headers: { Authorization: `Bearer ${loginRes.data!.data.accessToken}` },
      body: {
        refreshToken: loginRes.data!.data.refreshToken ?? 'rt_mock',
        allDevices: false,
      },
    });
    expect(logoutRes.error).toBeUndefined();
    expect(logoutRes.response.status).toBe(200);
    expect(logoutRes.data?.success).toBe(true);
    expect(logoutRes.data?.data.message).toContain('Đăng xuất');

    setAuthSession({
      accessToken: loginRes.data!.data.accessToken,
      refreshToken: loginRes.data!.data.refreshToken ?? 'rt_mock',
      user: loginRes.data!.data.user,
    });

    // 2. Flight P0 (Airports, Search, Fare Rules, Reprice)
    const airportsRes = await client.GET('/public/airports', {
      params: { query: { q: 'SGN' } },
    });
    expect(airportsRes.data?.data[0]?.codeIata).toBe('SGN');

    const searchRes = await client.POST('/public/flights/search', {
      body: {
        tripType: 'ONE_WAY',
        segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-10' }],
        passengers: { adult: 1, child: 0, infant: 0 },
        cabinClass: 'ECONOMY',
      },
    });
    expect(searchRes.data?.data.segmentResults).toHaveLength(1);
    expect(searchRes.data?.data.segmentResults[0]?.flights[0]?.primaryFlightNumber).toBe('VN 214');

    const fareRulesRes = await client.GET('/public/flights/{flightId}/fare-rules', {
      params: { path: { flightId: 10214 }, query: { fareClassId: 3002 } },
    });
    expect(fareRulesRes.data?.data.classCode).toBe('ECO_STANDARD');

    const repriceRes = await client.POST('/public/flights/reprice', {
      body: {
        selectedSegments: [{ flightId: 10214, fareClassId: 3002, quotedTotalAmount: 2090000 }],
        passengers: { adult: 1, child: 0, infant: 0 },
      },
    });
    expect(repriceRes.data?.data.repriceToken).toBeTruthy();

    // 3. Booking P0
    const bookingRes = await client.POST('/public/bookings', {
      body: {
        repriceToken: repriceRes.data!.data.repriceToken,
        contact: {
          fullName: 'Nguyen Van An',
          email: 'an.nguyen@email.com',
          phone: '0909888684',
        },
        segments: [{ flightId: 10214, fareClassId: 3002 }],
        passengers: [
          {
            tempId: 'pax_1',
            type: 'ADT',
            title: 'MR',
            lastName: 'NGUYEN',
            firstName: 'VAN AN',
            dob: '1995-08-15',
            nationality: 'VN',
          },
        ],
      },
    });
    expect(bookingRes.response.status).toBe(201);
    expect(bookingRes.data?.data.pnrCode).toBe('VX8K9P');

    // 4. Payment & Ticketing P0
    const paymentRes = await client.POST('/public/payments/initiate', {
      body: {
        bookingId: bookingRes.data!.data.bookingId,
        paymentMethod: 'VNPAY_QR',
        returnUrl: 'https://fbs-web.vn/booking/result/VX8K9P',
      },
    });
    expect(paymentRes.data?.data.transactionRef).toBe('TXN-992841');

    const statusRes = await client.GET('/public/bookings/{pnrCode}/status', {
      params: { path: { pnrCode: 'VX8K9P' } },
    });
    expect(statusRes.data?.data.status).toBe('TICKETED');

    const pdfRes = await client.GET('/public/bookings/{pnrCode}/eticket.pdf', {
      params: { path: { pnrCode: 'VX8K9P' } },
      parseAs: 'arrayBuffer',
    });
    expect(pdfRes.response.status).toBe(200);
    expect(pdfRes.response.headers.get('content-type')).toContain('application/pdf');
    expect(pdfRes.data?.byteLength).toBeGreaterThan(0);

    // 5. Manage My Booking P0
    clearAuthSession();
    const lookupRes = await client.POST('/public/bookings/lookup', {
      body: { pnrCode: 'VX8K9P', lastName: 'NGUYEN' },
    });
    expect(lookupRes.data?.data.bookingToken).toBeTruthy();
    setBookingAccessToken(lookupRes.data!.data.bookingToken, 'VX8K9P');

    const refundQuoteRes = await client.POST('/public/bookings/{pnrCode}/refund/quote', {
      params: { path: { pnrCode: 'VX8K9P' } },
      body: { isInvoluntary: false },
    });
    expect(refundQuoteRes.data?.data.estimatedRefundAmount).toBe(1490000);

    const refundSubmitRes = await client.POST('/public/bookings/{pnrCode}/refund', {
      params: { path: { pnrCode: 'VX8K9P' } },
      body: {
        reasonCode: 'VOLUNTARY_PERSONAL_PLAN',
        reasonDetail: 'Thay đổi kế hoạch công tác cá nhân.',
      },
    });
    expect(refundSubmitRes.response.status).toBe(201);
    expect(refundSubmitRes.data?.data.bookingStatus).toBe('REFUND_REQUESTED');

    // 6. Member & Admin P0
    setAuthSession({
      accessToken: 'jwt_admin',
      refreshToken: 'rt_admin',
      user: loginRes.data!.data.user,
    });

    const memberProfileRes = await client.GET('/member/profile');
    expect(memberProfileRes.data?.data.email).toBe('an.nguyen@email.com');

    const adminDashboardRes = await client.GET('/admin/dashboard/summary');
    expect(adminDashboardRes.data?.data.ticketsIssuedToday).toBe(2148);

    const adminBookingsRes = await client.GET('/admin/bookings');
    expect(adminBookingsRes.data?.data.items[0]?.pnrCode).toBe('VX8K9P');
  });

  it('supports selective group disabling via VITE_MOCK_DISABLED_GROUPS (e.g. auth_core for INT-01)', async () => {
    const bypassedBackendHits: string[] = [];

    // Register enabled mock handlers first, then a catch-all representing the real backend
    const { http: rawHttp, HttpResponse: RawHttpResponse } = await import('msw');
    server.use(
      ...getHandlers({ useMock: true, disabledGroups: 'auth_core,flight' }),
      rawHttp.all('*', ({ request }) => {
        bypassedBackendHits.push(`${request.method} ${new URL(request.url).pathname}`);
        return RawHttpResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Handled by real backend' },
            meta: { timestamp: '2026-12-10T09:30:00Z', requestId: 'req_real_be' },
          },
          { status: 401 },
        );
      }),
    );

    const client = createApiClient();

    // auth_recovery (/auth/forgot-password) stays mocked even when auth_core is disabled
    const forgotRes = await client.POST('/auth/forgot-password', {
      body: { email: 'an.nguyen@email.com' },
    });
    expect(forgotRes.data?.success).toBe(true);

    // auth_core (/auth/login) and flight (/public/airports) bypass MSW mocks and reach the backend
    const loginRes = await client.POST('/auth/login', {
      body: { identifier: 'an.nguyen@email.com', password: 'Password@123' },
    });
    expect(loginRes.response.status).toBe(401);

    const airportsRes = await client.GET('/public/airports', {
      params: { query: { q: 'SGN' } },
    });
    expect(airportsRes.response.status).toBe(401);

    expect(bypassedBackendHits).toEqual(['POST /api/v1/auth/login', 'GET /api/v1/public/airports']);
  });

  it('disables only auth_core (INT-01): auth register/login/verify-otp/refresh bypass MSW while auth_recovery stays mocked', async () => {
    const bypassedBackendHits: string[] = [];

    const { http: rawHttp, HttpResponse: RawHttpResponse } = await import('msw');
    server.use(
      ...getHandlers({ useMock: true, disabledGroups: 'auth_core' }),
      rawHttp.all('*', ({ request }) => {
        bypassedBackendHits.push(`${request.method} ${new URL(request.url).pathname}`);
        return RawHttpResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Handled by real backend' },
            meta: { timestamp: '2026-12-10T09:30:00Z', requestId: 'req_real_be' },
          },
          { status: 401 },
        );
      }),
    );

    const client = createApiClient();

    // auth_recovery endpoints still mocked even when auth_core is disabled
    const forgotRes = await client.POST('/auth/forgot-password', {
      body: { email: 'an.nguyen@email.com' },
    });
    expect(forgotRes.data?.success).toBe(true);

    const resetRes = await client.POST('/auth/reset-password', {
      body: {
        token: 'reset_token_123',
        newPassword: 'NewPassword@123',
        confirmPassword: 'NewPassword@123',
      },
    });
    expect(resetRes.data?.success).toBe(true);

    // auth_core endpoints bypass MSW mocks and reach the backend
    const registerRes = await client.POST('/auth/register', {
      body: {
        fullName: 'Nguyen Van An',
        email: 'an.nguyen@email.com',
        phone: '0909888684',
        password: 'Password@123',
      },
    });
    expect(registerRes.response.status).toBe(401);

    const loginRes = await client.POST('/auth/login', {
      body: { identifier: 'an.nguyen@email.com', password: 'Password@123' },
    });
    expect(loginRes.response.status).toBe(401);

    const verifyRes = await client.POST('/auth/verify-otp', {
      body: { identifier: 'an.nguyen@email.com', otpCode: '123456' },
    });
    expect(verifyRes.response.status).toBe(401);

    const refreshRes = await client.POST('/auth/refresh', {
      body: { refreshToken: 'rt_8f7a6d5c4b3a2910' },
    });
    expect(refreshRes.response.status).toBe(401);

    const logoutRes = await client.POST('/auth/logout', {
      headers: { Authorization: 'Bearer access_token_real_backend' },
      body: { refreshToken: 'rt_8f7a6d5c4b3a2910', allDevices: false },
    });
    expect(logoutRes.response.status).toBe(401);

    expect(bypassedBackendHits).toEqual([
      'POST /api/v1/auth/register',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/verify-otp',
      'POST /api/v1/auth/refresh',
      'POST /api/v1/auth/logout',
    ]);
  });

  it('disables only member (INT-07): /member/** bypasses MSW while flight mocks stay enabled', async () => {
    const bypassedBackendHits: string[] = [];

    const { http: rawHttp, HttpResponse: RawHttpResponse } = await import('msw');
    server.use(
      ...getHandlers({ useMock: true, disabledGroups: 'member' }),
      rawHttp.all('*', ({ request }) => {
        bypassedBackendHits.push(`${request.method} ${new URL(request.url).pathname}`);
        return RawHttpResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Handled by real backend' },
            meta: { timestamp: '2026-12-10T09:30:00Z', requestId: 'req_real_be' },
          },
          { status: 401 },
        );
      }),
    );

    setAuthSession({
      accessToken: 'jwt_member',
      refreshToken: null,
      user: {
        id: 1001,
        email: 'an.nguyen@email.com',
        fullName: 'Nguyen Van An',
        role: 'MEMBER',
        status: 'ACTIVE',
        loyaltyPoints: 0,
      },
    });
    const client = createApiClient();

    // Flight mock remains active when only member is disabled
    const airportsRes = await client.GET('/public/airports', {
      params: { query: { q: 'SGN' } },
    });
    expect(airportsRes.data?.data[0]?.codeIata).toBe('SGN');

    // Member endpoints bypass MSW and reach the real backend catch-all
    const profileRes = await client.GET('/member/profile');
    expect(profileRes.response.status).toBe(401);

    const savedRes = await client.GET('/member/saved-passengers');
    expect(savedRes.response.status).toBe(401);

    const bookingsRes = await client.GET('/member/bookings', {
      params: { query: { tab: 'UPCOMING', page: 0, size: 10 } },
    });
    expect(bookingsRes.response.status).toBe(401);

    expect(bypassedBackendHits).toEqual([
      'GET /api/v1/member/profile',
      'GET /api/v1/member/saved-passengers',
      'GET /api/v1/member/bookings',
    ]);
  });

  it('trả mock 409 PRICE_CHANGED / OUT_OF_SEATS cho /public/flights/reprice', async () => {
    server.use(...getHandlers({ useMock: true }));
    const client = createApiClient();

    const priceChanged = await client.POST('/public/flights/reprice', {
      body: {
        selectedSegments: [
          { flightId: 10214, fareClassId: 9001, quotedTotalAmount: 1045000 },
          { flightId: 10215, fareClassId: 9001, quotedTotalAmount: 1045000 },
        ],
        passengers: { adult: 1, child: 0, infant: 0 },
      },
    });
    expect(priceChanged.response.status).toBe(409);
    const priceChangeBody = priceChanged.error as
      components['schemas']['RepriceConflictResponse'] | undefined;
    expect(priceChangeBody?.error.code).toBe('PRICE_CHANGED');
    expect(priceChangeBody?.error.repriceChange?.oldTotalAmount).toBe(2090000);
    expect(priceChangeBody?.error.repriceChange?.newTotalAmount).toBe(2290000);
    expect(priceChangeBody?.error.repriceChange?.priceDifference).toBe(200000);
    expect(priceChangeBody?.error.repriceChange?.newRepriceToken).toBe('rp_mock_409');

    const outOfSeats = await client.POST('/public/flights/reprice', {
      body: {
        selectedSegments: [{ flightId: 10214, fareClassId: 9002, quotedTotalAmount: 2090000 }],
        passengers: { adult: 1, child: 0, infant: 0 },
      },
    });
    expect(outOfSeats.response.status).toBe(409);
    const outOfSeatsBody = outOfSeats.error as
      components['schemas']['RepriceConflictResponse'] | undefined;
    expect(outOfSeatsBody?.error.code).toBe('OUT_OF_SEATS');
  });
});
