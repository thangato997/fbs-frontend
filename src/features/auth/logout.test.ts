import { waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AUTH_SESSION_STORAGE_KEY,
  clearAuthSession,
  getAuthSession,
  setAuthSession,
  useAuthSessionStore,
  type AuthUser,
} from '@/api/authSession';
import { API_BASE_URL, apiClient } from '@/api/client';
import i18n from '@/i18n';

const server = setupServer();

const mockMeta = {
  timestamp: '2026-12-17T04:30:00Z',
  requestId: 'req_logout_test',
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

function seedLoggedInSession() {
  setAuthSession({
    accessToken: 'access-token-1',
    refreshToken: 'refresh-token-1',
    user: memberUser,
  });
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
  useAuthSessionStore.setState({ isLoggingOut: false });
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
});

afterAll(() => {
  server.close();
});

describe('logout action (INT-01-1)', () => {
  it('calls POST /auth/logout with Bearer accessToken and refreshToken/allDevices body', async () => {
    let capturedRequest: Request | null = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        capturedRequest = request.clone();
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();

    const result = await useAuthSessionStore.getState().logout();

    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest!.method).toBe('POST');
    expect(capturedRequest!.headers.get('Authorization')).toBe('Bearer access-token-1');
    expect(capturedRequest!.headers.get('Accept-Language')).toBe('vi');
    await expect(capturedRequest!.json()).resolves.toEqual({
      refreshToken: 'refresh-token-1',
      allDevices: false,
    });
    expect(result).toEqual({ ok: true, status: 200 });
  });

  it('forwards allDevices=true and uses the current Accept-Language', async () => {
    let capturedRequest: Request | null = null;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        capturedRequest = request.clone();
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();
    await i18n.changeLanguage('en');

    await useAuthSessionStore.getState().logout({ allDevices: true });

    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest!.headers.get('Accept-Language')).toBe('en');
    await expect(capturedRequest!.json()).resolves.toEqual({
      refreshToken: 'refresh-token-1',
      allDevices: true,
    });
  });

  it('clears tokens/user and persisted storage after a successful logout', async () => {
    server.use(http.post(`${API_BASE_URL}/auth/logout`, logoutSuccessResponse));
    seedLoggedInSession();

    await useAuthSessionStore.getState().logout();

    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
  });

  it('still clears the local session on 401 and does not trigger POST /auth/refresh', async () => {
    let refreshCalls = 0;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Token đã hết hạn.' },
            meta: mockMeta,
          },
          { status: 401 },
        ),
      ),
      http.post(`${API_BASE_URL}/auth/refresh`, () => {
        refreshCalls += 1;
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();

    const result = await useAuthSessionStore.getState().logout();

    expect(result).toEqual({ ok: false, status: 401 });
    expect(refreshCalls).toBe(0);
    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
  });

  it('still clears the local session and resolves when the network request rejects', async () => {
    server.use(http.post(`${API_BASE_URL}/auth/logout`, () => HttpResponse.error()));
    seedLoggedInSession();

    const result = await useAuthSessionStore.getState().logout();

    expect(result).toEqual({ ok: false, status: null });
    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
  });

  it('coalesces concurrent logout calls into a single request and exposes loading state', async () => {
    let requestCount = 0;
    let releaseGate: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async () => {
        requestCount += 1;
        await gate;
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();

    const first = useAuthSessionStore.getState().logout();
    const second = useAuthSessionStore.getState().logout();

    expect(useAuthSessionStore.getState().isLoggingOut).toBe(true);
    await waitFor(() => expect(requestCount).toBe(1));
    releaseGate!();

    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(firstResult).toEqual({ ok: true, status: 200 });
    expect(secondResult).toBe(firstResult);
    expect(requestCount).toBe(1);
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
  });

  it('does not call the API when there is no access token but still clears local state', async () => {
    let requestCount = 0;
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, () => {
        requestCount += 1;
        return logoutSuccessResponse();
      }),
    );
    setAuthSession({
      accessToken: '',
      refreshToken: 'orphan-refresh-token',
      user: memberUser,
    });
    // Force a dirty local session even though accessToken is missing.
    useAuthSessionStore.setState({
      accessToken: null,
      refreshToken: 'orphan-refresh-token',
      user: memberUser,
    });

    const result = await useAuthSessionStore.getState().logout();

    expect(result).toEqual({ ok: true, status: null });
    expect(requestCount).toBe(0);
    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
  });

  it('serializes logout with an in-flight token refresh and never resurrects the session', async () => {
    let refreshStarted = false;
    let releaseRefresh: (() => void) | null = null;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    let logoutRequest: {
      authorization: string | null;
      body: { refreshToken?: string; allDevices?: boolean };
    } | null = null;

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        if (request.headers.get('Authorization') !== 'Bearer fresh-access-token') {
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
          data: { ...memberUser, loyaltyTier: 'Hạng Vàng' },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/auth/refresh`, async () => {
        refreshStarted = true;
        await refreshGate;
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'fresh-access-token',
            refreshToken: 'rotated-refresh-token',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: memberUser,
          },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        logoutRequest = {
          authorization: request.headers.get('Authorization'),
          body: (await request.json()) as {
            refreshToken?: string;
            allDevices?: boolean;
          },
        };
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();

    const pendingProfile = apiClient.GET('/member/profile');
    await waitFor(() => expect(refreshStarted).toBe(true));

    const logoutPromise = useAuthSessionStore.getState().logout();
    releaseRefresh!();
    await logoutPromise;
    const profileResult = await pendingProfile;

    expect(profileResult.response.status).toBe(200);
    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
    expect(logoutRequest).not.toBeNull();
    expect(logoutRequest!.authorization).toBe('Bearer fresh-access-token');
    expect(logoutRequest!.body).toEqual({
      refreshToken: 'rotated-refresh-token',
      allDevices: false,
    });
  });

  it('does not let an in-flight refresh overwrite a session cleared during the request', async () => {
    let refreshStarted = false;
    let releaseRefresh: (() => void) | null = null;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });

    server.use(
      http.get(`${API_BASE_URL}/member/profile`, ({ request }) => {
        if (request.headers.get('Authorization') !== 'Bearer fresh-access-token') {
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
          data: { ...memberUser, loyaltyTier: 'Hạng Vàng' },
          meta: mockMeta,
        });
      }),
      http.post(`${API_BASE_URL}/auth/refresh`, async () => {
        refreshStarted = true;
        await refreshGate;
        return HttpResponse.json({
          success: true,
          data: {
            accessToken: 'fresh-access-token',
            refreshToken: 'rotated-refresh-token',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: memberUser,
          },
          meta: mockMeta,
        });
      }),
    );
    seedLoggedInSession();

    const pendingProfile = apiClient.GET('/member/profile');
    await waitFor(() => expect(refreshStarted).toBe(true));

    clearAuthSession();
    releaseRefresh!();
    await pendingProfile;

    expect(getAuthSession()).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('preserves a newer session created while the logout request is in flight', async () => {
    let logoutStarted = false;
    let releaseLogout: (() => void) | null = null;
    const logoutGate = new Promise<void>((resolve) => {
      releaseLogout = resolve;
    });
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async () => {
        logoutStarted = true;
        await logoutGate;
        return logoutSuccessResponse();
      }),
    );
    seedLoggedInSession();

    const logoutPromise = useAuthSessionStore.getState().logout();
    await waitFor(() => expect(logoutStarted).toBe(true));

    const newUser: AuthUser = {
      ...memberUser,
      id: 3003,
      email: 'new.login@email.com',
      fullName: 'Người Đăng Nhập Mới',
    };
    setAuthSession({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
      user: newUser,
    });
    releaseLogout!();
    await logoutPromise;

    expect(getAuthSession()).toEqual({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
      user: newUser,
    });
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).not.toBeNull();
    expect(useAuthSessionStore.getState().isLoggingOut).toBe(false);
  });
});
