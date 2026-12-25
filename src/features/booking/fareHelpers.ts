import type { components } from '@/api/generated/schema';
import type { FareFamilyOption, RepriceData, RepriceRequest } from './api/fareApi';
import type { RepricePriceChangePayload } from './components/RepriceConflictModal';

export type FlightItineraryCard = components['schemas']['FlightItineraryCard'];

export interface FareFamilyLegSelection {
  itinerary: FlightItineraryCard;
  selectedFare: FareFamilyOption;
}

export interface AcceptedPriceChangePayload extends RepricePriceChangePayload {
  /** Timestamp của response 409 để tính clock offset theo BR-08. */
  serverTimestamp?: string;
}

export type FareFamilyProceedPayload = {
  itinerary: FlightItineraryCard;
  selectedFare: FareFamilyOption;
  /** Toàn bộ các leg đã được gửi trong lượt re-price (gồm cả leg hiện tại). */
  legSelections: FareFamilyLegSelection[];
} & (
  | {
      repriceData: RepriceData;
      /** Timestamp của response 200 để tính clock offset theo BR-08. */
      serverTimestamp?: string;
      acceptedPriceChange?: never;
    }
  | {
      acceptedPriceChange: AcceptedPriceChangePayload;
      repriceData?: never;
      serverTimestamp?: never;
    }
);

export function hasEnoughSeats(fare: FareFamilyOption, requiredSeats: number): boolean {
  return fare.seatsAvailable > 0 && fare.seatsAvailable >= Math.max(1, requiredSeats);
}

/**
 * `FareFamilyOption` chỉ công bố tổng giá cho cả itinerary, không có giá từng physical segment.
 * Chia tổng tiền đã quote theo số segment để tổng `quotedTotalAmount` gửi lên bằng đúng giá hiển thị.
 */
export function splitQuotedTotal(total: number, partCount: number, index: number): number {
  if (partCount <= 0) return 0;
  const rounded = Math.round(total);
  const base = Math.floor(rounded / partCount);
  const remainder = rounded - base * partCount;
  return base + (index < remainder ? 1 : 0);
}

export function buildLegSelectedSegments(
  leg: FareFamilyLegSelection,
): RepriceRequest['selectedSegments'] {
  const { itinerary, selectedFare } = leg;
  const partCount = itinerary.segments.length;
  if (partCount === 0) return [];

  return itinerary.segments.map((segment, index) => ({
    flightId: segment.flightId,
    fareClassId: selectedFare.fareClassId,
    quotedTotalAmount: splitQuotedTotal(selectedFare.totalAllInAllPassengers, partCount, index),
  }));
}

export function buildLegSelections(
  itinerary: FlightItineraryCard,
  selectedFare: FareFamilyOption,
  additionalLegs?: FareFamilyLegSelection[],
): FareFamilyLegSelection[] {
  const combined = [
    ...(additionalLegs ?? []).filter(
      (leg) => leg.itinerary.itineraryId !== itinerary.itineraryId,
    ),
    { itinerary, selectedFare },
  ];

  return combined.sort((a, b) => a.itinerary.segmentIndex - b.itinerary.segmentIndex);
}

export function calcTotalAllLegsAmount(legSelections: FareFamilyLegSelection[]): number {
  return legSelections.reduce((sum, leg) => sum + leg.selectedFare.totalAllInAllPassengers, 0);
}

export function parsePriceChange(
  rc: Partial<RepricePriceChangePayload> | null | undefined,
): RepricePriceChangePayload | null {
  if (!rc) return null;
  if (
    typeof rc.oldTotalAmount !== 'number' ||
    typeof rc.newTotalAmount !== 'number' ||
    typeof rc.newRepriceToken !== 'string' ||
    !rc.newRepriceToken.trim() ||
    !Number.isFinite(rc.oldTotalAmount) ||
    !Number.isFinite(rc.newTotalAmount)
  ) {
    return null;
  }

  return {
    oldTotalAmount: rc.oldTotalAmount,
    newTotalAmount: rc.newTotalAmount,
    priceDifference:
      typeof rc.priceDifference === 'number' && Number.isFinite(rc.priceDifference)
        ? rc.priceDifference
        : rc.newTotalAmount - rc.oldTotalAmount,
    newRepriceToken: rc.newRepriceToken,
    expiresAt: typeof rc.expiresAt === 'string' ? rc.expiresAt : undefined,
  };
}
