import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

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
  | 'PAYMENT_WAITING'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'OTHER_STATUS';

export const BOOKING_ROUTES = {
  FLIGHTS: '/flights',
  LOOKUP: '/lookup',
  CHECKOUT: '/booking/checkout',
} as const;

export function getRemainingTtlSeconds(
  data: BookingStatusData,
  nowMs: number = Date.now(),
): number {
  if (typeof data.ttlRemainingSeconds === 'number') {
    return Math.max(0, Math.floor(data.ttlRemainingSeconds));
  }
  if (data.ttlExpiresAt) {
    const expiresMs = new Date(data.ttlExpiresAt).getTime();
    if (!Number.isNaN(expiresMs)) {
      return Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
    }
  }
  return 0;
}

export function resolveResultUiState(
  data: BookingStatusData,
  nowMs: number = Date.now(),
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
      const hasTtlInfo =
        typeof data.ttlRemainingSeconds === 'number' || Boolean(data.ttlExpiresAt);
      const remaining = hasTtlInfo ? getRemainingTtlSeconds(data, nowMs) : null;

      if (remaining !== null && remaining <= 0) {
        return 'EXPIRED';
      }
      if (data.canRetryPayment === true || Boolean(data.lastPaymentFailureReason)) {
        return 'PAYMENT_FAILED_RETRYABLE';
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
  try {
    sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage access errors
  }
}

export function loadGuestCheckoutSession(pnrCode: string): GuestCheckoutSession | null {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestCheckoutSession;
    if (parsed.pnrCode?.toUpperCase() !== pnrCode.toUpperCase()) {
      return null;
    }

    // Kiểm tra hạn 30 phút của bookingToken
    if (parsed.bookingToken && parsed.tokenExpiresAt) {
      const expiresMs = new Date(parsed.tokenExpiresAt).getTime();
      if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
        return {
          pnrCode: parsed.pnrCode,
          lastName: parsed.lastName,
          email: parsed.email,
        };
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function fetchBookingStatus(pnrCode: string): Promise<BookingStatusData> {
  const { data, error } = await apiClient.GET('/public/bookings/{pnrCode}/status', {
    params: {
      path: { pnrCode },
    },
  });

  if (error || !data?.data) {
    throw new Error(error?.error?.message ?? 'Failed to fetch booking status');
  }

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
