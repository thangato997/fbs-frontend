import { create } from 'zustand';
import type { components } from './generated/schema';

export type AuthUser = components['schemas']['UserSummary'];

export interface AuthSessionSnapshot {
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
  setBookingToken: (token: string, pnrCode?: string) => void;
  clearBookingTokens: () => void;
}

export const useAuthSessionStore = create<AuthSessionState>((set) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  bookingTokensByPnr: {},
  activeBookingToken: null,
  setSession: ({ accessToken, refreshToken, user }) =>
    set((state) => ({
      accessToken,
      refreshToken: refreshToken === undefined ? state.refreshToken : refreshToken,
      user: user === undefined ? state.user : user,
    })),
  clearSession: () =>
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
    }),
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
  clearBookingTokens: () =>
    set({
      activeBookingToken: null,
      bookingTokensByPnr: {},
    }),
}));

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
    const matched = bookingTokensByPnr[pnrCode.toUpperCase()];
    if (matched) {
      return matched;
    }
  }
  return activeBookingToken;
}

export function clearBookingAccessTokens(): void {
  useAuthSessionStore.getState().clearBookingTokens();
}

export function createIntentIdempotencyKey(): string {
  return crypto.randomUUID();
}
