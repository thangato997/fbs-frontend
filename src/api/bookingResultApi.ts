import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type BookingStatusData = components['schemas']['BookingStatusData'];
export type BookingLookupData = components['schemas']['BookingLookupData'];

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

interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: components['schemas']['ResponseMeta'];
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
  const response = await apiClient.get<SuccessEnvelope<BookingStatusData>>(
    `/public/bookings/${encodeURIComponent(pnrCode)}/status`,
  );
  return response.data.data;
}

export async function downloadEticketPdfBlob(
  pnrCode: string,
  bookingToken?: string,
): Promise<Blob> {
  const response = await apiClient.get<Blob>(
    `/public/bookings/${encodeURIComponent(pnrCode)}/eticket.pdf`,
    {
      responseType: 'blob',
      headers: bookingToken ? { 'X-Booking-Token': bookingToken } : undefined,
    },
  );
  return response.data;
}
