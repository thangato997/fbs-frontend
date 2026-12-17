import type { HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import { createMockMeta, mockUserSummary, openapiHttp } from '../http';

const mockAuthTokens: components['schemas']['AuthTokenData'] = {
  accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mock_access_token',
  refreshToken: 'rt_8f7a6d5c4b3a2910',
  tokenType: 'Bearer',
  expiresIn: 3600,
  isNewUser: false,
  user: mockUserSummary,
};

export const authCoreHandlers: HttpHandler[] = [
  openapiHttp.post('/auth/register', async ({ request, response }) => {
    const body = await request.json();
    return response(201).json({
      success: true,
      data: {
        identifier: body.phone,
        maskedDestination: '0909***684',
        channel: 'SMS',
        otpExpiresInSeconds: 180,
        otpExpiresAt: new Date(Date.now() + 180_000).toISOString(),
        resendAvailableInSeconds: 60,
        maxAttemptsPerHour: 5,
        attemptsRemainingInHour: 4,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/auth/login', async ({ request, response }) => {
    const body = await request.json();
    return response(200).json({
      success: true,
      data: {
        ...mockAuthTokens,
        user: {
          ...mockUserSummary,
          email: body.identifier.includes('@') ? body.identifier : mockUserSummary.email,
        },
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/auth/refresh', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        ...mockAuthTokens,
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mock_refreshed_token',
        refreshToken: 'rt_rotated_9a8b7c6d5e',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/auth/logout', ({ response }) =>
    response(200).json({
      success: true,
      data: { message: 'Đăng xuất thành công.' },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/auth/verify-otp', ({ response }) =>
    response(200).json({
      success: true,
      data: mockAuthTokens,
      meta: createMockMeta(),
    }),
  ),
];

export const authRecoveryHandlers: HttpHandler[] = [
  openapiHttp.post('/auth/oauth2/google', ({ response }) =>
    response(200).json({
      success: true,
      data: mockAuthTokens,
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/auth/forgot-password', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        maskedEmail: 'an.***@email.com',
        expiresInSeconds: 900,
        message: 'Đã gửi liên kết đặt lại mật khẩu (hiệu lực 15 phút).',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/auth/reset-password', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        message: 'Thao tác thành công.',
      },
      meta: createMockMeta(),
    }),
  ),
];

export const authHandlers: HttpHandler[] = [...authCoreHandlers, ...authRecoveryHandlers];
