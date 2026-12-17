import createClient, { type ClientOptions, type Middleware } from 'openapi-fetch';
import i18n, { type SupportedLanguage } from '@/i18n';
import {
  clearAuthSession,
  createIntentIdempotencyKey,
  getAuthSession,
  getBookingAccessToken,
  setAuthSession,
  syncAuthSessionFromStorage,
  type AuthUser,
} from './authSession';
import { AUTH_REFRESH_LOCK_NAME, withCrossTabLock } from './crossTabLock';
import type { components, paths } from './generated/schema';

export const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';

export function resolveApiBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl ?? import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).trim();
  return (candidate || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

export const API_BASE_URL = resolveApiBaseUrl();

type WithOptionalAutoHeadersOnOperation<Op> = Op extends {
  parameters: {
    header: { 'Idempotency-Key': infer KeyType } & infer RestHeaders;
  } & infer RestParams;
}
  ? Omit<Op, 'parameters'> & {
      parameters: Omit<RestParams, 'header'> & {
        header?: Omit<RestHeaders, 'Idempotency-Key'> & {
          'Idempotency-Key'?: KeyType;
        };
      };
    }
  : Op;

export type ApiClientPaths = {
  [P in keyof paths]: {
    [M in keyof paths[P]]: WithOptionalAutoHeadersOnOperation<paths[P][M]>;
  };
};

// 5 OpenAPI mutations requiring Idempotency-Key (BR-10); /public/bookings/{pnrCode}/refund omits it in docs/openapi.yaml
const IDEMPOTENT_POST_SCHEMA_PATHS = new Set<string>([
  '/public/bookings',
  '/public/payments/initiate',
  '/public/bookings/{pnrCode}/exchange',
  '/admin/bookings/{id}/force-refund',
  '/admin/refund-exchange-requests/{id}/decision',
]);

const BOOKING_TOKEN_SCHEMA_PATHS = new Set<string>([
  '/public/bookings/{pnrCode}/eticket.pdf',
  '/public/bookings/{pnrCode}/vat-invoice',
  '/public/bookings/{pnrCode}/resend-eticket',
  '/public/bookings/{pnrCode}/ancillaries',
  '/public/bookings/{pnrCode}/irops/confirm',
  '/public/bookings/{pnrCode}/exchange/quote',
  '/public/bookings/{pnrCode}/exchange',
  '/public/bookings/{pnrCode}/refund/quote',
  '/public/bookings/{pnrCode}/refund',
]);

function resolveAcceptLanguage(): SupportedLanguage {
  return i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';
}

function isAuthSchemaPath(schemaPath: string, requestUrl: string): boolean {
  if (schemaPath.startsWith('/auth/')) {
    return true;
  }
  try {
    const { pathname } = new URL(requestUrl);
    return /\/auth(\/|$)/.test(pathname);
  } catch {
    return false;
  }
}

export interface ApiSessionAdapter {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  setSession: (session: {
    accessToken: string;
    refreshToken?: string | null;
    user?: AuthUser | null;
  }) => void;
  clearSession: () => void;
  getBookingToken: (pnrCode?: string) => string | null;
  syncFromStorage?: () => void;
}

const defaultSessionAdapter: ApiSessionAdapter = {
  getAccessToken: () => getAuthSession().accessToken,
  getRefreshToken: () => getAuthSession().refreshToken,
  setSession: setAuthSession,
  clearSession: clearAuthSession,
  getBookingToken: getBookingAccessToken,
  syncFromStorage: syncAuthSessionFromStorage,
};

export interface CreateApiClientOptions extends ClientOptions {
  session?: ApiSessionAdapter;
  crossTabLock?: <T>(name: string, fn: () => Promise<T>) => Promise<T>;
}

type RefreshSuccessEnvelope = components['schemas']['BaseSuccessResponse'] & {
  data: components['schemas']['AuthTokenData'];
};

export function createApiClient(options: CreateApiClientOptions = {}) {
  const {
    session = defaultSessionAdapter,
    baseUrl = API_BASE_URL,
    crossTabLock = withCrossTabLock,
    ...restOptions
  } = options;
  const normalizedBaseUrl = resolveApiBaseUrl(baseUrl);
  const fetchImpl = restOptions.fetch ?? ((input: Request) => globalThis.fetch(input));

  const client = createClient<ApiClientPaths>({
    ...restOptions,
    baseUrl: normalizedBaseUrl,
    fetch: fetchImpl,
  });

  const retryClonesById = new Map<string, Request>();
  const MAX_TRACKED_RETRY_CLONES = 100;
  let refreshLockPromise: Promise<string | null> | null = null;

  const refreshAccessTokenSingleFlight = (
    failedBearerHeader: string | null,
  ): Promise<string | null> => {
    const latestAccessToken = session.getAccessToken();
    if (
      !refreshLockPromise &&
      latestAccessToken &&
      failedBearerHeader &&
      `Bearer ${latestAccessToken}` !== failedBearerHeader
    ) {
      return Promise.resolve(latestAccessToken);
    }

    if (refreshLockPromise) {
      return refreshLockPromise;
    }

    const refreshToken = session.getRefreshToken();
    if (!refreshToken) {
      return Promise.resolve(null);
    }

    refreshLockPromise = (async () => {
      try {
        // Cross-tab lock: only one tab performs the actual refresh; other tabs
        // wait on this lock and reuse the refreshed token from localStorage.
        const newToken = await crossTabLock(AUTH_REFRESH_LOCK_NAME, async () => {
          // Re-sync from storage: another tab may have already refreshed.
          session.syncFromStorage?.();
          const latestAccessToken = session.getAccessToken();

          // If another tab already refreshed with a different token, reuse it
          // instead of making an extra POST /auth/refresh call.
          if (
            latestAccessToken &&
            failedBearerHeader &&
            `Bearer ${latestAccessToken}` !== failedBearerHeader
          ) {
            return latestAccessToken;
          }

          const currentRefreshToken = session.getRefreshToken();
          if (!currentRefreshToken) {
            return null;
          }

          const refreshRequest = new Request(`${normalizedBaseUrl}/auth/refresh`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept-Language': resolveAcceptLanguage(),
            },
            body: JSON.stringify({ refreshToken: currentRefreshToken }),
          });

          const refreshResponse = await fetchImpl(refreshRequest);

          // A session may have been cleared or replaced while /auth/refresh was
          // in flight (e.g. logout, switch account). Re-read storage before
          // mutating the store so a stale refresh response cannot resurrect or
          // overwrite the newer session.
          const isSameRefreshSession = (): boolean => {
            session.syncFromStorage?.();
            return session.getRefreshToken() === currentRefreshToken;
          };

          if (!refreshResponse.ok) {
            if (
              (refreshResponse.status === 400 || refreshResponse.status === 401) &&
              isSameRefreshSession()
            ) {
              session.clearSession();
            }
            return null;
          }

          const payload = (await refreshResponse.json()) as Partial<RefreshSuccessEnvelope>;
          const tokenData = payload.data;
          if (!tokenData?.accessToken) {
            if (isSameRefreshSession()) {
              session.clearSession();
            }
            return null;
          }

          if (!isSameRefreshSession()) {
            return null;
          }

          session.setSession({
            accessToken: tokenData.accessToken,
            refreshToken: tokenData.refreshToken ?? currentRefreshToken,
            user: tokenData.user,
          });

          return tokenData.accessToken;
        });

        return newToken;
      } catch {
        return null;
      } finally {
        refreshLockPromise = null;
      }
    })();

    return refreshLockPromise;
  };

  const requestAndRefreshMiddleware: Middleware = {
    onRequest({ request, schemaPath, params, id }) {
      if (!request.headers.has('Accept-Language')) {
        request.headers.set('Accept-Language', resolveAcceptLanguage());
      }

      const accessToken = session.getAccessToken();
      if (
        accessToken &&
        !request.headers.has('Authorization') &&
        !isAuthSchemaPath(schemaPath, request.url)
      ) {
        request.headers.set('Authorization', `Bearer ${accessToken}`);
      }

      if (!request.headers.has('X-Booking-Token') && BOOKING_TOKEN_SCHEMA_PATHS.has(schemaPath)) {
        const rawPnr = params.path?.pnrCode;
        const pnrCode = typeof rawPnr === 'string' ? rawPnr : undefined;
        const pnrScopedToken = pnrCode ? session.getBookingToken(pnrCode) : null;
        const fallbackGuestToken = !accessToken && !pnrCode ? session.getBookingToken() : null;
        const resolvedBookingToken = pnrScopedToken ?? fallbackGuestToken;
        if (resolvedBookingToken) {
          request.headers.set('X-Booking-Token', resolvedBookingToken);
        }
      }

      if (
        request.method.toUpperCase() === 'POST' &&
        IDEMPOTENT_POST_SCHEMA_PATHS.has(schemaPath) &&
        !request.headers.has('Idempotency-Key')
      ) {
        request.headers.set('Idempotency-Key', createIntentIdempotencyKey());
      }

      if (
        request.headers.has('Authorization') &&
        !request.headers.has('X-Booking-Token') &&
        !isAuthSchemaPath(schemaPath, request.url)
      ) {
        if (retryClonesById.size >= MAX_TRACKED_RETRY_CLONES) {
          const oldestKey = retryClonesById.keys().next().value;
          if (oldestKey !== undefined) {
            retryClonesById.delete(oldestKey);
          }
        }
        retryClonesById.set(id, request.clone());
      }

      return request;
    },

    async onResponse({ request, response, schemaPath, id }) {
      const clonedRequest = retryClonesById.get(id);
      retryClonesById.delete(id);

      if (response.status !== 401) {
        return response;
      }

      if (
        isAuthSchemaPath(schemaPath, request.url) ||
        request.headers.has('X-Booking-Token') ||
        !request.headers.has('Authorization') ||
        !clonedRequest
      ) {
        return response;
      }

      const newAccessToken = await refreshAccessTokenSingleFlight(
        request.headers.get('Authorization'),
      );
      if (!newAccessToken) {
        return response;
      }

      clonedRequest.headers.set('Authorization', `Bearer ${newAccessToken}`);
      return fetchImpl(clonedRequest);
    },

    onError({ id }) {
      retryClonesById.delete(id);
    },
  };

  client.use(requestAndRefreshMiddleware);

  return client;
}

export const apiClient = createApiClient();
