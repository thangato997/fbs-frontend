import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type Airport = components['schemas']['AirportItem'];

export class FlightApiError extends Error {
  readonly status: number | null;
  readonly code: string | undefined;

  constructor(message: string, status: number | null, code?: string) {
    super(message);
    this.name = 'FlightApiError';
    this.status = status;
    this.code = code;
  }
}

function toFlightApiError(error: unknown, status: number | null): FlightApiError {
  if (error && typeof error === 'object') {
    const candidate = error as { error?: { code?: string; message?: string } };
    const message = candidate.error?.message?.trim() || 'Flight API request failed';
    return new FlightApiError(message, status, candidate.error?.code);
  }
  return new FlightApiError('Flight API request failed', status);
}

/**
 * Autocomplete airports by IATA code, city or airport name (`GET /public/airports`).
 */
export async function searchAirports(q: string, signal?: AbortSignal): Promise<Airport[]> {
  const { data, error, response } = await apiClient.GET('/public/airports', {
    params: { query: { q } },
    signal,
  });

  if (data?.success && data.data) {
    return data.data;
  }

  throw toFlightApiError(error, response.status);
}
