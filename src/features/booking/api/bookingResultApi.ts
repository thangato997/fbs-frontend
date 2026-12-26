import {
  clearBookingAccessToken,
  getBookingAccessToken,
  setBookingAccessToken,
} from '@/api/authSession';
import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';
import {
  calcServerClockOffset,
  getRemainingTtlSeconds as getRemainingTtlFromExpiry,
} from '@/lib/passengerRules';

export type BookingStatus = components['schemas']['BookingStatus'];
export type BookingStatusData = components['schemas']['BookingStatusData'];
export type BookingLookupData = components['schemas']['BookingLookupData'];
export type BookingLookupRequest = components['schemas']['BookingLookupRequest'];

export type ResultUiState =
  | 'PAID_PENDING_TICKET'
  | 'TICKETED'
  | 'TICKETING_FAILED'
  | 'LATE_PAYMENT'
  | 'PAYMENT_FAILED_RETRYABLE'
  | 'PAYMENT_FAILED_NON_RETRYABLE'
  | 'PAYMENT_WAITING'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'OTHER_STATUS';

export const BOOKING_ROUTES = {
  HOME: '/',
  FLIGHTS: '/flights',
  LOOKUP: '/lookup',
  CHECKOUT: '/booking/checkout',
} as const;

export interface BookingStatusSnapshotMeta {
  serverClockOffsetMs: number;
  fetchedAtMs: number;
}

const bookingStatusMetaCache = new Map<string, BookingStatusSnapshotMeta>();

export function getBookingStatusMeta(pnrCode: string): BookingStatusSnapshotMeta | undefined {
  return bookingStatusMetaCache.get(pnrCode.trim().toUpperCase());
}

export function clearBookingStatusMeta(pnrCode?: string): void {
  if (pnrCode) {
    bookingStatusMetaCache.delete(pnrCode.trim().toUpperCase());
  } else {
    bookingStatusMetaCache.clear();
  }
}

export interface TtlCalcOptions {
  nowMs?: number;
  receivedAtMs?: number;
  serverClockOffsetMs?: number;
}

export function hasTtlInfo(data: BookingStatusData): boolean {
  if (typeof data.ttlRemainingSeconds === 'number') {
    return true;
  }
  if (data.ttlExpiresAt) {
    return !Number.isNaN(new Date(data.ttlExpiresAt).getTime());
  }
  return false;
}

export function getRemainingTtlSeconds(
  data: BookingStatusData,
  nowMsOrOptions: number | TtlCalcOptions = Date.now(),
): number {
  const opts = typeof nowMsOrOptions === 'number' ? { nowMs: nowMsOrOptions } : nowMsOrOptions;
  const nowMs = opts.nowMs ?? Date.now();
  const clockOffsetMs = opts.serverClockOffsetMs ?? 0;

  if (data.ttlExpiresAt) {
    const expiresMs = new Date(data.ttlExpiresAt).getTime();
    if (!Number.isNaN(expiresMs)) {
      return getRemainingTtlFromExpiry(expiresMs, clockOffsetMs, nowMs);
    }
  }

  if (typeof data.ttlRemainingSeconds === 'number') {
    const baseSeconds = Math.max(0, Math.floor(data.ttlRemainingSeconds));
    if (typeof opts.receivedAtMs === 'number') {
      const elapsedSeconds = Math.max(0, Math.floor((nowMs - opts.receivedAtMs) / 1000));
      return Math.max(0, baseSeconds - elapsedSeconds);
    }
    return baseSeconds;
  }

  return 0;
}

export function resolveResultUiState(
  data: BookingStatusData,
  nowMsOrOptions: number | TtlCalcOptions = Date.now(),
): ResultUiState {
  const status: BookingStatus = data.status;

  switch (status) {
    case 'PAID_PENDING_TICKET':
      return 'PAID_PENDING_TICKET';
    case 'TICKETED':
      return 'TICKETED';
    case 'TICKETING_FAILED':
      return 'TICKETING_FAILED';
    case 'LATE_PAYMENT':
      return 'LATE_PAYMENT';
    case 'PENDING_PAYMENT': {
      const hasTtl = hasTtlInfo(data);
      const remaining = hasTtl ? getRemainingTtlSeconds(data, nowMsOrOptions) : null;

      if (remaining !== null && remaining <= 0) {
        return 'EXPIRED';
      }
      if (data.canRetryPayment === true) {
        return 'PAYMENT_FAILED_RETRYABLE';
      }
      if (data.lastPaymentFailureReason) {
        return 'PAYMENT_FAILED_NON_RETRYABLE';
      }
      return 'PAYMENT_WAITING';
    }
    case 'EXPIRED':
      return 'EXPIRED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'DRAFT':
    case 'SCHEDULE_CHANGED':
    case 'CHANGE_REQUESTED':
    case 'EXCHANGED':
    case 'REFUND_REQUESTED':
    case 'REFUNDED':
      return 'OTHER_STATUS';
  }
}

export class BookingStatusError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'BookingStatusError';
    this.status = status;
    this.code = code;
  }
}

export class DownloadPdfError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DownloadPdfError';
    this.status = status;
  }
}

export interface GuestCheckoutSession {
  pnrCode: string;
  lastName?: string;
  email?: string;
  bookingToken?: string;
  tokenExpiresAt?: string;
}

const CHECKOUT_SESSION_KEY = 'sanve_guest_checkout_session';

export function saveGuestCheckoutSession(session: GuestCheckoutSession): void {
  let sanitizedSession: GuestCheckoutSession = session;

  if (session.bookingToken) {
    const expiresMs = session.tokenExpiresAt ? new Date(session.tokenExpiresAt).getTime() : NaN;
    const isExpired = session.tokenExpiresAt
      ? Number.isNaN(expiresMs) || expiresMs <= Date.now()
      : false;
    if (isExpired) {
      clearBookingAccessToken(session.pnrCode);
      sanitizedSession = {
        pnrCode: session.pnrCode,
        lastName: session.lastName,
        email: session.email,
      };
    } else {
      setBookingAccessToken(session.bookingToken, session.pnrCode);
    }
  }

  try {
    sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(sanitizedSession));
  } catch {
    // Ignore storage access errors
  }
}

export function clearGuestBookingToken(pnrCode: string): void {
  const normalized = pnrCode.trim().toUpperCase();
  clearBookingAccessToken(normalized);

  try {
    const raw = sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as GuestCheckoutSession;
    if (parsed.pnrCode?.toUpperCase() === normalized) {
      const cleaned: GuestCheckoutSession = {
        pnrCode: parsed.pnrCode,
        lastName: parsed.lastName,
        email: parsed.email,
      };
      sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // Ignore storage access errors
  }
}

export function loadGuestCheckoutSession(pnrCode: string): GuestCheckoutSession | null {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) {
      const token = getBookingAccessToken(pnrCode);
      return token ? { pnrCode: pnrCode.toUpperCase(), bookingToken: token } : null;
    }
    const parsed = JSON.parse(raw) as GuestCheckoutSession;
    if (parsed.pnrCode?.toUpperCase() !== pnrCode.toUpperCase()) {
      const token = getBookingAccessToken(pnrCode);
      return token ? { pnrCode: pnrCode.toUpperCase(), bookingToken: token } : null;
    }

    // Kiểm tra hạn 30 phút của bookingToken
    if (parsed.bookingToken && parsed.tokenExpiresAt) {
      const expiresMs = new Date(parsed.tokenExpiresAt).getTime();
      if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
        clearBookingAccessToken(parsed.pnrCode);
        const cleaned: GuestCheckoutSession = {
          pnrCode: parsed.pnrCode,
          lastName: parsed.lastName,
          email: parsed.email,
        };
        sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(cleaned));
        return cleaned;
      }
    }

    const token = parsed.bookingToken ?? getBookingAccessToken(pnrCode) ?? undefined;
    return {
      ...parsed,
      bookingToken: token,
    };
  } catch {
    return null;
  }
}

export async function fetchBookingStatus(pnrCode: string): Promise<BookingStatusData> {
  const { data, error, response } = await apiClient.GET('/public/bookings/{pnrCode}/status', {
    params: {
      path: { pnrCode },
    },
  });

  if (error || !data?.data) {
    throw new BookingStatusError(
      error?.error?.message ?? 'Failed to fetch booking status',
      response.status,
      error?.error?.code,
    );
  }

  const fetchedAtMs = Date.now();
  const serverTimestamp = data.meta?.timestamp;
  bookingStatusMetaCache.set(pnrCode.trim().toUpperCase(), {
    serverClockOffsetMs: serverTimestamp ? calcServerClockOffset(serverTimestamp, fetchedAtMs) : 0,
    fetchedAtMs,
  });

  return data.data;
}

export async function lookupGuestBooking(
  payload: BookingLookupRequest,
): Promise<BookingLookupData> {
  const { data, error } = await apiClient.POST('/public/bookings/lookup', {
    body: payload,
  });

  if (error || !data?.data) {
    throw new Error(error?.error?.message ?? 'Failed to lookup booking');
  }

  return data.data;
}

export async function downloadEticketPdfBlob(
  pnrCode: string,
  bookingToken?: string,
): Promise<Blob> {
  const { data, error, response } = await apiClient.GET('/public/bookings/{pnrCode}/eticket.pdf', {
    params: {
      path: { pnrCode },
    },
    headers: bookingToken ? { 'X-Booking-Token': bookingToken } : undefined,
    parseAs: 'blob',
  });

  if (error || !(data instanceof Blob)) {
    let message = 'Failed to download e-ticket PDF';
    if (error && typeof error === 'object' && 'error' in error) {
      const errObj = (error as { error?: { message?: string } }).error;
      if (errObj?.message) {
        message = errObj.message;
      }
    }
    throw new DownloadPdfError(message, response.status);
  }

  return data;
}
