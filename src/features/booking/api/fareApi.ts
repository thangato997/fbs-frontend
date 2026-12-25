import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type FareFamilyOption = components['schemas']['FareFamilyOption'];
export type FareRulesData = components['schemas']['FareRulesData'];
export type RepriceRequest = components['schemas']['RepriceRequest'];
export type RepriceData = components['schemas']['RepriceData'];
export type RepriceConflictResponse = components['schemas']['RepriceConflictResponse'];

export interface RepriceResult {
  data: RepriceData;
  serverTimestamp?: string;
}

export class RepriceApiError extends Error {
  status: number;
  conflictBody?: RepriceConflictResponse;

  constructor(message: string, status: number, conflictBody?: RepriceConflictResponse) {
    super(message);
    this.name = 'RepriceApiError';
    this.status = status;
    this.conflictBody = conflictBody;
  }
}

export async function fetchFlightFareRules(
  flightId: number,
  fareClassId: number,
): Promise<FareRulesData> {
  const { data, error } = await apiClient.GET('/public/flights/{flightId}/fare-rules', {
    params: {
      path: { flightId },
      query: { fareClassId },
    },
  });

  if (error || !data?.data) {
    throw new Error(error?.error?.message ?? 'Failed to fetch fare rules');
  }

  return data.data;
}

export async function postRepriceItinerary(payload: RepriceRequest): Promise<RepriceResult> {
  const { data, error, response } = await apiClient.POST('/public/flights/reprice', {
    body: payload,
  });

  if (response.status === 409 && error) {
    const conflict = error as unknown as RepriceConflictResponse;
    throw new RepriceApiError(conflict.error?.message ?? 'Reprice conflict', 409, conflict);
  }

  if (error || !data?.data) {
    throw new RepriceApiError(
      (error as { error?: { message?: string } } | undefined)?.error?.message ??
        'Failed to reprice itinerary',
      response.status,
    );
  }

  return {
    data: data.data,
    serverTimestamp: data.meta?.timestamp,
  };
}
