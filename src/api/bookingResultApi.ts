import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type BookingStatusData = components['schemas']['BookingStatusData'];
export type BookingLookupData = components['schemas']['BookingLookupData'];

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
    // Bỏ qua nếu trình duyệt chặn storage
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
