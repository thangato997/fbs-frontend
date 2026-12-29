import { AxiosError } from 'axios';
import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type SeatMapData = components['schemas']['SeatMapData'];
export type SeatHoldRequest = components['schemas']['SeatHoldRequest'];
export type SeatHoldData = components['schemas']['SeatHoldData'];
export type AncillariesData = components['schemas']['AncillariesData'];

interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: components['schemas']['ResponseMeta'];
}

const BOOKING_SESSION_KEY = 'sanve_booking_session_id';

/**
 * Lấy hoặc sinh mới sessionId duy nhất cho phiên đặt chỗ hiện tại.
 * Truyền lên GET /seat-map, POST /seats/hold và POST /public/bookings.
 */
export function getOrCreateBookingSessionId(): string {
  try {
    const existing = sessionStorage.getItem(BOOKING_SESSION_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `sess_${crypto.randomUUID()}`
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(BOOKING_SESSION_KEY, generated);
    return generated;
  } catch {
    return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export class SeatHoldConflictError extends Error {
  status: number;
  seatNumber: string;

  constructor(seatNumber: string, message: string) {
    super(message);
    this.name = 'SeatHoldConflictError';
    this.status = 409;
    this.seatNumber = seatNumber;
  }
}

export async function fetchSeatMap(
  flightId: number,
  sessionId: string,
): Promise<SeatMapData> {
  const response = await apiClient.get<SuccessEnvelope<SeatMapData>>(
    `/public/flights/${flightId}/seat-map`,
    {
      params: { sessionId },
      headers: { 'X-Session-Id': sessionId },
    },
  );
  return response.data.data;
}

export async function postHoldSeat(
  flightId: number,
  payload: SeatHoldRequest & { sessionId: string },
): Promise<SeatHoldData> {
  try {
    const response = await apiClient.post<SuccessEnvelope<SeatHoldData>>(
      `/public/flights/${flightId}/seats/hold`,
      payload,
      {
        headers: { 'X-Session-Id': payload.sessionId },
      },
    );
    return response.data.data;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 409) {
      const seatNumber = payload.seatNumber ?? '';
      const serverMsg =
        (err.response.data as { error?: { message?: string } })?.error?.message ??
        `Seat ${seatNumber} is already held or occupied.`;
      throw new SeatHoldConflictError(seatNumber, serverMsg);
    }
    throw err;
  }
}

export async function fetchFlightAncillaries(
  flightId: number,
): Promise<AncillariesData> {
  const response = await apiClient.get<SuccessEnvelope<AncillariesData>>(
    `/public/flights/${flightId}/ancillaries`,
  );
  return response.data.data;
}
