import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type FareFamilyOption = components['schemas']['FareFamilyOption'];
export type FareRulesData = components['schemas']['FareRulesData'];
export type RepriceRequest = components['schemas']['RepriceRequest'];
export type RepriceData = components['schemas']['RepriceData'];
export type RepriceConflictResponse = components['schemas']['RepriceConflictResponse'];

interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: components['schemas']['ResponseMeta'];
}

export async function fetchFlightFareRules(
  flightId: number,
  fareClassId: number,
): Promise<FareRulesData> {
  const response = await apiClient.get<SuccessEnvelope<FareRulesData>>(
    `/public/flights/${flightId}/fare-rules`,
    { params: { fareClassId } },
  );
  return response.data.data;
}

export async function postRepriceItinerary(payload: RepriceRequest): Promise<RepriceData> {
  const response = await apiClient.post<SuccessEnvelope<RepriceData>>(
    '/public/flights/reprice',
    payload,
  );
  return response.data.data;
}
