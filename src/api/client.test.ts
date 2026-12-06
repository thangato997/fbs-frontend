import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  clearAuthSession,
  clearBookingAccessTokens,
  createIntentIdempotencyKey,
  getAuthSession,
  getBookingAccessToken,
  setAuthSession,
  setBookingAccessToken,
} from './authSession';
import { API_BASE_URL, createApiClient } from './client';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const mockMeta = {
  timestamp: '2026-12-10T09:30:00Z',
  requestId: 'req_test_001',
};

const mockUser = {
  id: 1001,
  email: 'an.nguyen@email.com',
  phone: '0909888684',
  fullName: 'Nguyễn Văn An',
  role: 'MEMBER' as const,
  status: 'ACTIVE' as const,
  loyaltyTier: 'Hạng Vàng',
  loyaltyPoints: 2450,
};

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  clearAuthSession();
  clearBookingAccessTokens();
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe('openapi-fetch client middlewares (FE-03)', () => {
  it('attaches Authorization Bearer, UUIDv4 Idempotency-Key, and Accept-Language on POST /public/bookings when logged in', async () => {
    setAuthSession({
      accessToken: 'jwt_access_member_123',
      refreshToken: 'rt_member_123',
      user: mockUser,
    });
    await i18n.changeLanguage('en');

    let capturedHeaders: Headers | null = null;

    server.use(
      http.post(`${API_BASE_URL}/public/bookings`, ({ request }) => {
        capturedHeaders = new Headers(request.headers);
        return HttpResponse.json(
          {
            success: true,
            data: {
              bookingId: 90012,
              pnrCode: 'VX8K9P',
              status: 'PENDING_PAYMENT',
              ttlExpiresAt: '2026-12-10T09:45:00Z',
              ttlRemainingSeconds: 900,
              contact: {
                fullName: 'Nguyen Van An',
                email: 'an.nguyen@email.com',
                phone: '0909888684',
              },
              segments: [],
              passengers: [],
              priceBreakdown: {
                totalBaseFare: 1450000,
                totalTaxAndSurcharge: 580000,
                totalServiceFee: 60000,
                totalAncillary: 0,
                discountAmount: 0,
                grandTotal: 2090000,
                currency: 'VND',
              },
            },
            meta: mockMeta,
          },
          { status: 201 },
        );
      }),
    );

    const client = createApiClient();
    const { data, error } = await client.POST('/public/bookings', {
      body: {
        repriceToken: 'rp_xyz123',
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
            saveToProfile: true,
          },
        ],
      },
    });

    expect(error).toBeUndefined();
    expect(data?.data.pnrCode).toBe('VX8K9P');
    expect(capturedHeaders).not.toBeNull();
    expect(capturedHeaders!.get('Authorization')).toBe('Bearer jwt_access_member_123');
    expect(capturedHeaders!.get('Accept-Language')).toBe('en');
    expect(capturedHeaders!.get('Idempotency-Key')).toMatch(UUID_V4_REGEX);
  });

  it('preserves explicit per-intent Idempotency-Key and attaches UUIDv4 across all 5 idempotent APIs', async () => {
    setAuthSession({
      accessToken: 'jwt_admin_token',
      refreshToken: 'rt_admin_token',
      user: { ...mockUser, role: 'CS_STAFF' },
    });

    const explicitIntentKey = createIntentIdempotencyKey();
    expect(explicitIntentKey).toMatch(UUID_V4_REGEX);

    const seenKeys: Record<string, string | null> = {};

    server.use(
      http.post(`${API_BASE_URL}/public/bookings`, ({ request }) => {
        seenKeys.bookings = request.headers.get('Idempotency-Key');
        return HttpResponse.json(
          {
            success: true,
            data: {
              bookingId: 90012,
              pnrCode: 'VX8K9P',
              status: 'PENDING_PAYMENT',
              ttlExpiresAt: '2026-12-10T09:45:00Z',
              ttlRemainingSeconds: 900,
              contact: { fullName: 'A', email: 'a@b.com', phone: '0909888684' },
              segments: [],
              passengers: [],
              priceBreakdown: {
                totalBaseFare: 100,
                totalTaxAndSurcharge: 0,
                totalServiceFee: 0,
                totalAncillary: 0,
                discountAmount: 0,
                grandTotal: 100,
                currency: 'VND',
              },
            },
            meta: mockMeta,
          },
          { status: 201 },
        );
      }),
      http.post(`${API_BASE_URL}/public/payments/initiate`, ({ request }) => {
        seenKeys.payments = request.headers.get('Idempotency-Key');
        return HttpResponse.json({
          success: true,
          data: {
            paymentId: 88001,
            transactionRef: 'TXN-992841',
            bookingId: 90012,
            pnrCode: 'VX8K9P',
            paymentMethod: 'VNPAY_QR',
            amount: 2265000,
            currency: 'VND',
            status: 'PENDING',
            ttlExpiresAt: '2026-12-10T09:45:00Z',
          },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/public/bookings/:pnrCode/exchange`, ({ request }) => {
        seenKeys.exchange = request.headers.get('Idempotency-Key');
        return HttpResponse.json(
          {
            success: true,
            data: {
              requestId: 40021,
              pnrCode: 'VX8K9P',
              requestType: 'EXCHANGE',
              status: 'COMPLETED',
              totalExchangeFee: 560000,
              currency: 'VND',
              routedToCsQueue: false,
            },
            meta: mockMeta,
          },
          { status: 201 },
        );
      }),
      http.post(`${API_BASE_URL}/admin/bookings/:id/force-refund`, ({ request }) => {
        seenKeys.forceRefund = request.headers.get('Idempotency-Key');
        return HttpResponse.json({
          success: true,
          data: {
            bookingId: 90016,
            pnrCode: 'VX4P7Q',
            status: 'REFUNDED',
            refundAmount: 1450000,
            currency: 'VND',
            gatewayRefundRef: 'RF-MOMO-88219',
            auditLogId: 55013,
          },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/admin/refund-exchange-requests/:id/decision`, ({ request }) => {
        seenKeys.decision = request.headers.get('Idempotency-Key');
        return HttpResponse.json({
          success: true,
          data: {
            requestId: 40022,
            bookingId: 90012,
            pnrCode: 'VX8K9P',
            decision: 'APPROVE',
            requestStatus: 'COMPLETED',
            bookingStatus: 'REFUNDED',
            approvedRefundAmount: 2265000,
            approvedBy: 201,
            auditLogId: 55020,
          },
          meta: mockMeta,
        });
      }),
      http.get(`${API_BASE_URL}/public/airports`, ({ request }) => {
        seenKeys.airports = request.headers.get('Idempotency-Key');
        return HttpResponse.json({
          success: true,
          data: [],
          meta: mockMeta,
        });
      }),
    );

    const client = createApiClient();

    await client.POST('/public/bookings', {
      params: { header: { 'Idempotency-Key': explicitIntentKey } },
      body: {
        repriceToken: 'rp_xyz123',
        contact: { fullName: 'A', email: 'a@b.com', phone: '0909888684' },
        segments: [{ flightId: 10214, fareClassId: 3002 }],
        passengers: [
          {
            tempId: 'pax_1',
            type: 'ADT',
            title: 'MR',
            lastName: 'NGUYEN',
            firstName: 'AN',
            dob: '1995-08-15',
            nationality: 'VN',
          },
        ],
      },
    });
    await client.POST('/public/payments/initiate', {
      body: {
        bookingId: 90012,
        paymentMethod: 'VNPAY_QR',
        returnUrl: 'https://fbs-web.vn/booking/result/VX8K9P',
      },
    });
    await client.POST('/public/bookings/{pnrCode}/exchange', {
      params: { path: { pnrCode: 'VX8K9P' } },
      body: { quoteToken: 'exq_88421a' },
    });
    await client.POST('/admin/bookings/{id}/force-refund', {
      params: { path: { id: 90016 } },
      body: {
        refundReason: 'LATE_PAYMENT',
        note: 'IPN về sau khi đơn EXPIRED (BR-13).',
      },
    });
    await client.POST('/admin/refund-exchange-requests/{id}/decision', {
      params: { path: { id: 40022 } },
      body: {
        decision: 'APPROVE',
        confirmedRefundAmount: 2265000,
        note: 'Xác nhận chuyến VN 214 delay > 4h30 theo IROPS.',
      },
    });
    await client.GET('/public/airports', {
      params: { query: { q: 'SGN' } },
    });

    expect(seenKeys.bookings).toBe(explicitIntentKey);
    expect(seenKeys.payments).toMatch(UUID_V4_REGEX);
    expect(seenKeys.exchange).toMatch(UUID_V4_REGEX);
    expect(seenKeys.forceRefund).toMatch(UUID_V4_REGEX);
    expect(seenKeys.decision).toMatch(UUID_V4_REGEX);
    expect(seenKeys.airports).toBeNull();
  });

  it('attaches X-Booking-Token for Guest Manage My Booking routes', async () => {
    setBookingAccessToken('btk_guest_vx8k9p', 'VX8K9P');

    let receivedToken: string | null = null;
    let receivedLang: string | null = null;

    server.use(
      http.post(`${API_BASE_URL}/public/bookings/:pnrCode/resend-eticket`, ({ request }) => {
        receivedToken = request.headers.get('X-Booking-Token');
        receivedLang = request.headers.get('Accept-Language');
        return HttpResponse.json({
          success: true,
          data: {
            pnrCode: 'VX8K9P',
            sentChannels: ['EMAIL'],
            remainingAttemptsThisHour: 2,
            limitPerHour: 3,
          },
          meta: mockMeta,
        });
      }),
    );

    const client = createApiClient();
    const { data, error } = await client.POST('/public/bookings/{pnrCode}/resend-eticket', {
      params: { path: { pnrCode: 'VX8K9P' } },
      body: { channels: ['EMAIL'] },
    });

    expect(error).toBeUndefined();
    expect(data?.data.pnrCode).toBe('VX8K9P');
    expect(receivedToken).toBe('btk_guest_vx8k9p');
    expect(receivedLang).toBe('vi');
  });

  it('uses Single-Flight Refresh Lock so 5 concurrent 401 requests call POST /auth/refresh once and all retry cleanly', async () => {
    setAuthSession({
      accessToken: 'expired_access_token',
      refreshToken: 'valid_refresh_token_1',
      user: mockUser,
    });

    let refreshCallCount = 0;
    const forceRefundIdempotencyKeys: string[] = [];

    server.use(
      http.post(`${API_BASE_URL}/auth/refresh`, async ({ request }) => {
        refreshCallCount += 1;
        const body = (await request.json()) as { refreshToken: string };
        expect(body.refreshToken).toBe('valid_refresh_token_1');
        await new Promise((resolve) => setTimeout(resolve, 25));
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'fresh_access_token_2',
            refreshToken: 'rotated_refresh_token_2',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: mockUser,
          },
          meta: mockMeta,
        });
      }),
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        if (request.headers.get('Authorization') !== 'Bearer fresh_access_token_2') {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
              meta: mockMeta,
            },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: {
            ...mockUser,
            loyaltyTier: 'Hạng Vàng',
            activePriceAlertsCount: 2,
            availableVouchersCount: 3,
            createdAt: '2026-01-01T00:00:00Z',
          },
          meta: mockMeta,
        });
      }),
      http.get(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        if (request.headers.get('Authorization') !== 'Bearer fresh_access_token_2') {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
              meta: mockMeta,
            },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: [],
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/admin/bookings/:id/force-refund`, async ({ request }) => {
        const key = request.headers.get('Idempotency-Key');
        if (key) {
          forceRefundIdempotencyKeys.push(key);
        }
        const payload = (await request.json()) as { note: string };
        expect(payload.note).toBe('Hoàn tiền tự động do LATE_PAYMENT.');

        if (request.headers.get('Authorization') !== 'Bearer fresh_access_token_2') {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
              meta: mockMeta,
            },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: {
            bookingId: 90016,
            pnrCode: 'VX4P7Q',
            status: 'REFUNDED',
            refundAmount: 1450000,
            currency: 'VND',
            gatewayRefundRef: 'RF-MOMO-88219',
            auditLogId: 55013,
          },
          meta: mockMeta,
        });
      }),
    );

    const client = createApiClient();

    const [res1, res2, res3, res4, res5] = await Promise.all([
      client.GET('/member/profile'),
      client.GET('/member/saved-passengers'),
      client.GET('/member/profile'),
      client.GET('/member/saved-passengers'),
      client.POST('/admin/bookings/{id}/force-refund', {
        params: { path: { id: 90016 } },
        body: {
          refundReason: 'LATE_PAYMENT',
          note: 'Hoàn tiền tự động do LATE_PAYMENT.',
        },
      }),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(res1.data?.data.email).toBe('an.nguyen@email.com');
    expect(res2.data?.data).toEqual([]);
    expect(res3.data?.data.id).toBe(1001);
    expect(res4.data?.data).toEqual([]);
    expect(res5.data?.data.status).toBe('REFUNDED');
    expect(forceRefundIdempotencyKeys).toHaveLength(2);
    expect(forceRefundIdempotencyKeys[0]).toBe(forceRefundIdempotencyKeys[1]);
    expect(getAuthSession().accessToken).toBe('fresh_access_token_2');
    expect(getAuthSession().refreshToken).toBe('rotated_refresh_token_2');
  });

  it('never triggers JWT refresh when 401/TOKEN_EXPIRED comes from /auth/* or X-Booking-Token endpoints', async () => {
    setAuthSession({
      accessToken: 'valid_or_expired_jwt',
      refreshToken: 'valid_refresh_token',
      user: mockUser,
    });

    let refreshCallCount = 0;

    server.use(
      http.post(`${API_BASE_URL}/auth/refresh`, () => {
        refreshCallCount += 1;
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'should_not_be_called',
            refreshToken: 'should_not_be_called',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: mockUser,
          },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Sai mật khẩu' },
            meta: mockMeta,
          },
          { status: 401 },
        ),
      ),
      http.post(`${API_BASE_URL}/public/bookings/:pnrCode/resend-eticket`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'TOKEN_EXPIRED', message: 'X-Booking-Token đã hết hạn' },
            meta: mockMeta,
          },
          { status: 401 },
        ),
      ),
    );

    const client = createApiClient();

    const loginRes = await client.POST('/auth/login', {
      body: { identifier: 'an.nguyen@email.com', password: 'wrong' },
    });
    expect(loginRes.response.status).toBe(401);
    expect(loginRes.error?.error.code).toBe('UNAUTHORIZED');

    // Logged-in user explicitly passing expired X-Booking-Token
    const mmbWithHeaderRes = await client.POST('/public/bookings/{pnrCode}/resend-eticket', {
      params: { path: { pnrCode: 'VX8K9P' } },
      headers: { 'X-Booking-Token': 'btk_expired_token' },
      body: { channels: ['EMAIL'] },
    });
    expect(mmbWithHeaderRes.response.status).toBe(401);
    expect(mmbWithHeaderRes.error?.error.code).toBe('TOKEN_EXPIRED');

    // Guest user with stored expired X-Booking-Token
    clearAuthSession();
    setBookingAccessToken('btk_guest_expired', 'VX8K9P');
    const guestMmbRes = await client.POST('/public/bookings/{pnrCode}/resend-eticket', {
      params: { path: { pnrCode: 'VX8K9P' } },
      body: { channels: ['EMAIL'] },
    });
    expect(guestMmbRes.response.status).toBe(401);

    expect(refreshCallCount).toBe(0);
  });

  it('clears auth session without looping when POST /auth/refresh fails with 401', async () => {
    setAuthSession({
      accessToken: 'expired_access',
      refreshToken: 'expired_refresh',
      user: mockUser,
    });

    let refreshCallCount = 0;

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
            meta: mockMeta,
          },
          { status: 401 },
        ),
      ),
      http.post(`${API_BASE_URL}/auth/refresh`, () => {
        refreshCallCount += 1;
        return HttpResponse.json(
          {
            success: false,
            error: { code: 'TOKEN_EXPIRED', message: 'Refresh token expired' },
            meta: mockMeta,
          },
          { status: 401 },
        );
      }),
    );

    const client = createApiClient();
    const res = await client.GET('/member/profile');

    expect(refreshCallCount).toBe(1);
    expect(res.response.status).toBe(401);
    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
  });

  it('does not leak activeBookingToken to a different PNR and still attaches PNR-scoped X-Booking-Token when logged in', async () => {
    setBookingAccessToken('btk_for_pnr_a', 'PNR_A');
    expect(getBookingAccessToken('PNR_A')).toBe('btk_for_pnr_a');
    expect(getBookingAccessToken('PNR_B')).toBeNull();

    // Logged-in member looking up another person's booking (PNR_A)
    setAuthSession({
      accessToken: 'jwt_member_123',
      refreshToken: 'rt_member_123',
      user: mockUser,
    });

    const capturedTokens: Record<string, string | null> = {};

    server.use(
      http.post(
        `${API_BASE_URL}/public/bookings/:pnrCode/resend-eticket`,
        ({ params, request }) => {
          capturedTokens[String(params.pnrCode)] = request.headers.get('X-Booking-Token');
          return HttpResponse.json({
            success: true,
            data: {
              pnrCode: String(params.pnrCode),
              sentChannels: ['EMAIL'],
              remainingAttemptsThisHour: 2,
              limitPerHour: 3,
            },
            meta: mockMeta,
          });
        },
      ),
    );

    const client = createApiClient();
    await client.POST('/public/bookings/{pnrCode}/resend-eticket', {
      params: { path: { pnrCode: 'PNR_A' } },
      body: { channels: ['EMAIL'] },
    });
    await client.POST('/public/bookings/{pnrCode}/resend-eticket', {
      params: { path: { pnrCode: 'PNR_B' } },
      body: { channels: ['EMAIL'] },
    });

    expect(capturedTokens.PNR_A).toBe('btk_for_pnr_a');
    expect(capturedTokens.PNR_B).toBeNull();
  });

  it('does not attach Authorization Bearer header to public /auth/* endpoints', async () => {
    setAuthSession({
      accessToken: 'stale_jwt_token',
      refreshToken: 'rt_member_123',
      user: mockUser,
    });

    let loginAuthHeader: string | null = 'unset';
    let forgotAuthHeader: string | null = 'unset';

    server.use(
      http.post(`${API_BASE_URL}/auth/login`, ({ request }) => {
        loginAuthHeader = request.headers.get('Authorization');
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'new_jwt',
            refreshToken: 'new_rt',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: mockUser,
          },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/auth/forgot-password`, ({ request }) => {
        forgotAuthHeader = request.headers.get('Authorization');
        return HttpResponse.json({
          success: true,
          data: {
            maskedEmail: 'an.***@email.com',
            expiresInSeconds: 900,
            message: 'OK',
          },
          meta: mockMeta,
        });
      }),
    );

    const client = createApiClient();
    await client.POST('/auth/login', {
      body: { identifier: 'an.nguyen@email.com', password: 'Password@123' },
    });
    await client.POST('/auth/forgot-password', {
      body: { email: 'an.nguyen@email.com' },
    });

    expect(loginAuthHeader).toBeNull();
    expect(forgotAuthHeader).toBeNull();
  });
});
