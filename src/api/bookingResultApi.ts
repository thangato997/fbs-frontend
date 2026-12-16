import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type BookingStatusData = components['schemas']['BookingStatusData'];
export type BookingLookupData = components['schemas']['BookingLookupData'];
export type BookingLookupRequest = components['schemas']['BookingLookupRequest'];

export type ResultUiState =
  | 'PAID_PENDING_TICKET'
  | 'TICKETED'
  | 'TICKETING_FAILED'
  | 'LATE_PAYMENT'
  | 'PAYMENT_FAILED_RETRYABLE'
  | 'EXPIRED';

export function resolveResultUiState(data: BookingStatusData): ResultUiState {
  switch (data.status) {
    case 'PAID_PENDING_TICKET':
      return 'PAID_PENDING_TICKET';
    case 'TICKETED':
      return 'TICKETED';
    case 'TICKETING_FAILED':
      return 'TICKETING_FAILED';
    case 'LATE_PAYMENT':
      return 'LATE_PAYMENT';
    case 'PENDING_PAYMENT':
      return 'PAYMENT_FAILED_RETRYABLE';
    case 'EXPIRED':
    case 'CANCELLED':
    default:
      return 'EXPIRED';
  }
}

export interface GuestCheckoutSession {
  pnrCode: string;
  lastName?: string;
  email?: string;
  bookingToken?: string;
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
    if (parsed.pnrCode?.toUpperCase() === pnrCode.toUpperCase()) {
      return parsed;
    }
    return null;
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
  const { data, error } = await apiClient.GET('/public/bookings/{pnrCode}/eticket.pdf', {
    params: {
      path: { pnrCode },
    },
    headers: bookingToken ? { 'X-Booking-Token': bookingToken } : undefined,
    parseAs: 'blob',
  });

  if (error || !(data instanceof Blob)) {
    throw new Error('Failed to download e-ticket PDF');
  }

  return data;
}
