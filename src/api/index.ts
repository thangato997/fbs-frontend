export {
  API_BASE_URL,
  DEFAULT_API_BASE_URL,
  apiClient,
  createApiClient,
  resolveApiBaseUrl,
  type ApiClientPaths,
  type ApiSessionAdapter,
  type CreateApiClientOptions,
} from './client';
export { withCrossTabLock } from './crossTabLock';
export {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_SYNC_CHANNEL_NAME,
  clearAuthSession,
  clearBookingAccessTokens,
  createIntentIdempotencyKey,
  getAuthSession,
  getBookingAccessToken,
  registerAuthSessionSync,
  setAuthSession,
  setBookingAccessToken,
  syncAuthSessionFromStorage,
  useAuthSessionStore,
  type AuthSessionSnapshot,
  type AuthUser,
  type LogoutOptions,
  type LogoutResult,
} from './authSession';
export { createAppQueryClient } from './queryClient';
export type { components, operations, paths } from './generated/schema';
