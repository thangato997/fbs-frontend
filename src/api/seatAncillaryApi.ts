import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type SeatMapData = components['schemas']['SeatMapData'];
export type SeatHoldData = components['schemas']['SeatHoldData'];

export interface SeatHoldRequest {
  seatNumber: string;
  sessionId: string;
}

export interface AncillaryOptionItem {
  code: string;
  name: string;
  price: number;
}

export interface AncillariesData {
  baggage?: AncillaryOptionItem[];
  meals?: AncillaryOptionItem[];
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
  const { data, error } = await apiClient.GET('/public/flights/{flightId}/seat-map', {
    params: {
      path: { flightId },
      query: { sessionId },
    },
    headers: { 'X-Session-Id': sessionId },
  });

  if (error || !data?.data) {
    throw new Error('Failed to fetch seat map');
  }

  return data.data;
}

export async function postHoldSeat(
  flightId: number,
  payload: SeatHoldRequest,
): Promise<SeatHoldData> {
  const { data, error, response } = await apiClient.POST(
    '/public/flights/{flightId}/seats/hold',
    {
      params: {
        path: { flightId },
      },
      body: payload,
      headers: { 'X-Session-Id': payload.sessionId },
    },
  );

  if (response.status === 409) {
    const serverMsg =
      error && typeof error === 'object' && 'error' in error
        ? (error as { error?: { message?: string } }).error?.message
        : undefined;
    throw new SeatHoldConflictError(
      payload.seatNumber,
      serverMsg ?? `Seat ${payload.seatNumber} is already held or occupied.`,
    );
  }

  if (error || !data?.data) {
    throw new Error('Failed to hold seat');
  }

  return data.data;
}

export async function fetchFlightAncillaries(
  flightId: number,
): Promise<AncillariesData> {
  const { data, error } = await apiClient.GET('/public/flights/{flightId}/ancillaries', {
    params: {
      path: { flightId },
    },
  });

  if (error || !data?.data) {
    throw new Error('Failed to fetch flight ancillaries');
  }

  return data.data as unknown as AncillariesData;
}
