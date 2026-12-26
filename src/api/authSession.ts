import { create } from 'zustand';
import { AUTH_REFRESH_LOCK_NAME, withCrossTabLock } from './crossTabLock';
import type { components } from './generated/schema';
import type { LogoutResult } from './authLogout';

export type { LogoutResult } from './authLogout';

export type AuthUser = components['schemas']['UserSummary'];

export const AUTH_SESSION_STORAGE_KEY = 'fbs-auth-session';
export const AUTH_SYNC_CHANNEL_NAME = 'fbs-auth-sync';

export interface AuthSessionSnapshot {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
}

export interface LogoutOptions {
  allDevices?: boolean;
}

interface PersistedSession {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
}

interface AuthSessionState extends AuthSessionSnapshot {
  bookingTokensByPnr: Record<string, string>;
  activeBookingToken: string | null;
  setSession: (session: {
    accessToken: string;
    refreshToken?: string | null;
    user?: AuthUser | null;
  }) => void;
  clearSession: () => void;
  isLoggingOut: boolean;
  logout: (options?: LogoutOptions) => Promise<LogoutResult>;
  setBookingToken: (token: string, pnrCode?: string) => void;
  clearBookingToken: (pnrCode?: string) => void;
  clearBookingTokens: () => void;
}

function isStringOrNull(v: unknown): v is string | null {
  return v === null || typeof v === 'string';
}

function readSessionFromStorage(): AuthSessionSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (raw === null || raw === '') return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const s = parsed as PersistedSession;
    if (!isStringOrNull(s.accessToken) || !isStringOrNull(s.refreshToken)) return null;
    if (s.user !== null && typeof s.user !== 'object') return null;
    return {
      accessToken: s.accessToken,
      refreshToken: s.refreshToken,
      user: s.user,
    };
  } catch {
    // Corrupted JSON or blocked storage -> treat as no session, never crash.
    return null;
  }
}

function writeSessionToStorage(session: AuthSessionSnapshot | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session === null) {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Storage blocked or quota exceeded -> keep session in RAM only, never crash.
  }
}

let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (syncChannel) return syncChannel;
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    try {
      syncChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL_NAME);
    } catch {
      syncChannel = null;
    }
  }
  return syncChannel;
}

function broadcastSession(session: AuthSessionSnapshot | null): void {
  const channel = getSyncChannel();
  if (!channel) return;
  try {
    channel.postMessage({
      type: 'AUTH_SESSION_SYNC',
      payload: session,
      timestamp: Date.now(),
    });
  } catch {
    // ignore
  }
}

const EMPTY_SESSION: AuthSessionSnapshot = {
  accessToken: null,
  refreshToken: null,
  user: null,
};

function normalizeSession(session: AuthSessionSnapshot | null): AuthSessionSnapshot {
  if (!session || !session.accessToken) {
    return EMPTY_SESSION;
  }
  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken ?? null,
    user: session.user ?? null,
  };
}

function sameSession(a: AuthSessionSnapshot | null, b: AuthSessionSnapshot | null): boolean {
  const na = normalizeSession(a);
  const nb = normalizeSession(b);
  return (
    na.accessToken === nb.accessToken &&
    na.refreshToken === nb.refreshToken &&
    na.user?.id === nb.user?.id &&
    na.user?.email === nb.user?.email &&
    na.user?.role === nb.user?.role &&
    na.user?.status === nb.user?.status &&
    na.user?.fullName === nb.user?.fullName
  );
}

// Update Zustand RAM state only — never write back to localStorage or re-broadcast
// to avoid cross-tab BroadcastChannel ping-pong loops.
function applySyncedSession(snapshot: AuthSessionSnapshot | null): void {
  const next = normalizeSession(snapshot);
  const { accessToken, refreshToken, user } = useAuthSessionStore.getState();
  if (sameSession({ accessToken, refreshToken, user }, next)) return;
  useAuthSessionStore.setState(next);
}

// Initialize Zustand from localStorage (safe, never crashes on bad/blocked storage).
const initialFromStorage = readSessionFromStorage();

export const useAuthSessionStore = create<AuthSessionState>((set, get) => {
  let logoutInFlight: Promise<LogoutResult> | null = null;

  const logout = (options: LogoutOptions = {}): Promise<LogoutResult> => {
    if (logoutInFlight) {
      // Coalesce double-clicks; the first in-flight request's options win.
      return logoutInFlight;
    }

    const initialSession: AuthSessionSnapshot = get();
    set({ isLoggingOut: true });

    const clearSessionIfUnchanged = (expected: AuthSessionSnapshot) => {
      // Another tab or a late login may have replaced the session while the
      // request was in flight. Never clear a session that is no longer ours.
      syncAuthSessionFromStorage();
      const current = get();
      if (
        current.accessToken === expected.accessToken &&
        current.refreshToken === expected.refreshToken &&
        current.user?.id === expected.user?.id
      ) {
        current.clearSession();
      }
    };

    const task = (async (): Promise<LogoutResult> => {
      let result: LogoutResult = { ok: true, status: null };
      let lockEntered = false;
      try {
        if (initialSession.accessToken) {
          result = await withCrossTabLock(AUTH_REFRESH_LOCK_NAME, async () => {
            lockEntered = true;
            let sessionAtLogout: AuthSessionSnapshot | null = null;
            try {
              // Wait for any in-flight refresh, then read the freshest tokens so
              // logout revokes the active session instead of a rotated token.
              syncAuthSessionFromStorage();
              sessionAtLogout = get();
              if (!sessionAtLogout.accessToken) {
                return { ok: true, status: null };
              }
              try {
                // Imported lazily so authSession stays free of a static cycle
                // with client.ts (client.ts imports this session module).
                const { requestLogout } = await import('./authLogout');
                return await requestLogout(
                  sessionAtLogout.accessToken,
                  sessionAtLogout.refreshToken,
                  options.allDevices ?? false,
                );
              } catch {
                return { ok: false, status: null };
              }
            } finally {
              // Clear before releasing the lock so a queued refresh cannot see
              // the old refresh token and resurrect the session.
              if (sessionAtLogout?.accessToken) {
                clearSessionIfUnchanged(sessionAtLogout);
              } else {
                get().clearSession();
              }
              set({ isLoggingOut: false });
            }
          });
        }
      } catch {
        result = { ok: false, status: null };
      } finally {
        if (!lockEntered) {
          // Local logout must succeed even if the server call returns 401 or fails.
          if (initialSession.accessToken) {
            clearSessionIfUnchanged(initialSession);
          } else {
            get().clearSession();
          }
          set({ isLoggingOut: false });
        }
      }
      return result;
    })();

    logoutInFlight = task.finally(() => {
      logoutInFlight = null;
    });
    return logoutInFlight;
  };

  return {
    accessToken: initialFromStorage?.accessToken ?? null,
    refreshToken: initialFromStorage?.refreshToken ?? null,
    user: initialFromStorage?.user ?? null,
    bookingTokensByPnr: {},
    activeBookingToken: null,
    isLoggingOut: false,
    logout,
    setSession: (session) => {
      set((state) => ({
        accessToken: session.accessToken,
        refreshToken:
          session.refreshToken === undefined ? state.refreshToken : session.refreshToken,
        user: session.user === undefined ? state.user : session.user,
      }));
      const { accessToken, refreshToken, user: currentUser } = get();
      writeSessionToStorage({ accessToken, refreshToken, user: currentUser });
      broadcastSession({ accessToken, refreshToken, user: currentUser });
    },
    clearSession: () => {
      set({ accessToken: null, refreshToken: null, user: null });
      writeSessionToStorage(null);
      broadcastSession(null);
    },
    setBookingToken: (token, pnrCode) =>
      set((state) => ({
        activeBookingToken: token,
        bookingTokensByPnr: pnrCode
          ? {
              ...state.bookingTokensByPnr,
              [pnrCode.toUpperCase()]: token,
            }
          : state.bookingTokensByPnr,
      })),
    clearBookingToken: (pnrCode) =>
      set((state) => {
        if (!pnrCode) {
          return {
            activeBookingToken: null,
            bookingTokensByPnr: {},
          };
        }
        const normalized = pnrCode.toUpperCase();
        const removed = state.bookingTokensByPnr[normalized];
        const nextMap = { ...state.bookingTokensByPnr };
        delete nextMap[normalized];
        return {
          bookingTokensByPnr: nextMap,
          activeBookingToken:
            removed && state.activeBookingToken === removed ? null : state.activeBookingToken,
        };
      }),
    clearBookingTokens: () =>
      set({
        activeBookingToken: null,
        bookingTokensByPnr: {},
      }),
  };
});

export function getAuthSession(): AuthSessionSnapshot {
  const { accessToken, refreshToken, user } = useAuthSessionStore.getState();
  return { accessToken, refreshToken, user };
}

export function setAuthSession(session: {
  accessToken: string;
  refreshToken?: string | null;
  user?: AuthUser | null;
}): void {
  useAuthSessionStore.getState().setSession(session);
}

export function clearAuthSession(): void {
  useAuthSessionStore.getState().clearSession();
}

export function setBookingAccessToken(token: string, pnrCode?: string): void {
  useAuthSessionStore.getState().setBookingToken(token, pnrCode);
}

export function getBookingAccessToken(pnrCode?: string): string | null {
  const { bookingTokensByPnr, activeBookingToken } = useAuthSessionStore.getState();
  if (pnrCode) {
    return bookingTokensByPnr[pnrCode.toUpperCase()] ?? null;
  }
  return activeBookingToken;
}

export function clearBookingAccessToken(pnrCode?: string): void {
  useAuthSessionStore.getState().clearBookingToken(pnrCode);
}

export function clearBookingAccessTokens(): void {
  useAuthSessionStore.getState().clearBookingTokens();
}

export function createIntentIdempotencyKey(): string {
  return crypto.randomUUID();
}

/**
 * Synchronize Zustand store from `localStorage` immediately.
 * Returns the snapshot read from storage (may be empty).
 */
export function syncAuthSessionFromStorage(): AuthSessionSnapshot {
  const snapshot = normalizeSession(readSessionFromStorage());
  applySyncedSession(snapshot);
  return snapshot;
}

/**
 * Register cross-tab sync listeners: `storage` event (other tabs writing
 * localStorage) and `BroadcastChannel` message. Returns an unsubscribe fn.
 */
export function registerAuthSessionSync(): () => void {
  const removals: (() => void)[] = [];

  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_SESSION_STORAGE_KEY) return;
    if (!event.newValue) {
      applySyncedSession(null);
      return;
    }
    const snapshot = readSessionFromStorage();
    applySyncedSession(snapshot);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    removals.push(() => window.removeEventListener('storage', onStorage));
  }

  const channel = getSyncChannel();
  if (channel) {
    const onMessage = (event: MessageEvent) => {
      const data = event.data || {};
      if (data.type !== 'AUTH_SESSION_SYNC') return;
      applySyncedSession(data.payload ?? null);
    };
    channel.addEventListener('message', onMessage);
    removals.push(() => channel.removeEventListener('message', onMessage));
  }

  return () => {
    removals.forEach((remove) => remove());
  };
}

// Cross-tab sync is registered explicitly in the app entry point (App.tsx)
// rather than at module load, so tests and non-browser environments stay
// side-effect free. Call `registerAuthSessionSync()` once after mount.
