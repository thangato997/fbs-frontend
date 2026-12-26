import type { FareFamilyProceedPayload } from '@/features/booking/fareHelpers';
import type { BookingRepriceData, BookingSearchCriteria } from '@/stores/useBookingStore';
import type {
  AirportEndpointInfo,
  FlightItineraryCard,
  FlightSearchRequest,
  FlightSortBy,
  FlightTimeSlot,
} from './api';

export type StopFilterBucket = 0 | 1 | 2;

export const STOP_FILTER_OPTIONS: readonly StopFilterBucket[] = [0, 1, 2];

export const TIME_SLOT_OPTIONS: readonly { value: FlightTimeSlot; rangeLabel: string }[] = [
  { value: 'EARLY_MORNING', rangeLabel: '00:00 - 06:00' },
  { value: 'MORNING', rangeLabel: '06:00 - 12:00' },
  { value: 'AFTERNOON', rangeLabel: '12:00 - 18:00' },
  { value: 'EVENING', rangeLabel: '18:00 - 24:00' },
];

export const SORT_OPTIONS: readonly FlightSortBy[] = [
  'PRICE_ASC',
  'DURATION_ASC',
  'DEPARTURE_ASC',
  'DEPARTURE_DESC',
];

export interface FlightFilterState {
  stops: StopFilterBucket[];
  airlineCodes: string[];
  departureTimeSlots: FlightTimeSlot[];
  arrivalTimeSlots: FlightTimeSlot[];
  priceRange: [number, number] | null;
}

export const DEFAULT_FLIGHT_FILTERS: FlightFilterState = {
  stops: [],
  airlineCodes: [],
  departureTimeSlots: [],
  arrivalTimeSlots: [],
  priceRange: null,
};

const DISPLAY_TIME_HOUR_RE = /^(\d{2}):(\d{2})$/;
const LOCAL_DATETIME_HOUR_RE = /T(\d{2}):(\d{2})/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Extracts the airport local hour (0–23) strictly adhering to BR-14.
 * Reads directly from `displayTime` or `localDateTime` instead of converting
 * through the user's browser timezone.
 */
export function getEndpointLocalHour(endpoint: AirportEndpointInfo): number | null {
  const displayMatch = DISPLAY_TIME_HOUR_RE.exec(endpoint.displayTime.trim());
  if (displayMatch) {
    const hour = Number(displayMatch[1]);
    return hour >= 0 && hour <= 23 ? hour : null;
  }

  const localMatch = LOCAL_DATETIME_HOUR_RE.exec(endpoint.localDateTime.trim());
  if (localMatch) {
    const hour = Number(localMatch[1]);
    return hour >= 0 && hour <= 23 ? hour : null;
  }

  return null;
}

export function getTimeSlotForHour(hour: number): FlightTimeSlot {
  if (hour < 6) return 'EARLY_MORNING';
  if (hour < 12) return 'MORNING';
  if (hour < 18) return 'AFTERNOON';
  return 'EVENING';
}

export function getStopBucket(stopsCount: number): StopFilterBucket {
  if (stopsCount <= 0) return 0;
  if (stopsCount === 1) return 1;
  return 2;
}

export function getDepartureSortTimestamp(endpoint: AirportEndpointInfo): number {
  const candidate = endpoint.utcDateTime ?? endpoint.localDateTime;
  const parsed = Date.parse(candidate);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Builds the `POST /public/flights/search` request payload adhering strictly to
 * `docs/openapi.yaml` (omits undocumented client-only fields like `arrivalTimeSlots`).
 */
export function buildFlightSearchRequest(
  criteria: BookingSearchCriteria,
  filters: FlightFilterState,
  sortBy: FlightSortBy,
): FlightSearchRequest {
  const hasStopsFilter = filters.stops.length > 0;
  const directOnly = hasStopsFilter && filters.stops.length === 1 && filters.stops[0] === 0;
  const maxSelectedStop = hasStopsFilter ? Math.max(...filters.stops) : null;
  // OpenAPI supports `directOnly` and `maxStops` (not exact stop buckets), so selecting
  // e.g. `1 stop` sends `maxStops: 1` while `applyFlightFiltersAndSort` enforces exact AND filtering.
  const maxStops = maxSelectedStop !== null && maxSelectedStop < 2 ? maxSelectedStop : undefined;

  const requestFilters: NonNullable<FlightSearchRequest['filters']> = {};
  if (filters.airlineCodes.length > 0) {
    requestFilters.airlineCodes = filters.airlineCodes;
  }
  if (maxStops !== undefined) {
    requestFilters.maxStops = maxStops;
  }
  if (filters.departureTimeSlots.length > 0) {
    requestFilters.departureTimeSlots = filters.departureTimeSlots;
  }
  if (filters.priceRange !== null) {
    requestFilters.priceRange = {
      min: filters.priceRange[0],
      max: filters.priceRange[1],
    };
  }

  return {
    tripType: criteria.tripType,
    segments: criteria.segments,
    passengers: criteria.passengers,
    cabinClass: criteria.cabinClass,
    directOnly,
    filters: Object.keys(requestFilters).length > 0 ? requestFilters : undefined,
    sortBy,
    page: 0,
    size: 20,
  };
}

/**
 * Applies AND intersection across all active filter groups and sorts deterministically.
 */
export function applyFlightFiltersAndSort(
  flights: readonly FlightItineraryCard[],
  filters: FlightFilterState,
  sortBy: FlightSortBy,
): FlightItineraryCard[] {
  const filtered = flights.filter((flight) => {
    if (filters.stops.length > 0 && !filters.stops.includes(getStopBucket(flight.stopsCount))) {
      return false;
    }

    if (filters.airlineCodes.length > 0 && !filters.airlineCodes.includes(flight.airlineCode)) {
      return false;
    }

    if (filters.departureTimeSlots.length > 0) {
      const depHour = getEndpointLocalHour(flight.departure);
      if (depHour === null || !filters.departureTimeSlots.includes(getTimeSlotForHour(depHour))) {
        return false;
      }
    }

    if (filters.arrivalTimeSlots.length > 0) {
      const arrHour = getEndpointLocalHour(flight.arrival);
      if (arrHour === null || !filters.arrivalTimeSlots.includes(getTimeSlotForHour(arrHour))) {
        return false;
      }
    }

    if (filters.priceRange !== null) {
      const [minPrice, maxPrice] = filters.priceRange;
      if (flight.lowestAllInPrice < minPrice || flight.lowestAllInPrice > maxPrice) {
        return false;
      }
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'DURATION_ASC': {
        const diff = a.totalDurationMinutes - b.totalDurationMinutes;
        return diff !== 0 ? diff : a.lowestAllInPrice - b.lowestAllInPrice;
      }
      case 'DEPARTURE_ASC': {
        const diff =
          getDepartureSortTimestamp(a.departure) - getDepartureSortTimestamp(b.departure);
        return diff !== 0 ? diff : a.lowestAllInPrice - b.lowestAllInPrice;
      }
      case 'DEPARTURE_DESC': {
        const diff =
          getDepartureSortTimestamp(b.departure) - getDepartureSortTimestamp(a.departure);
        return diff !== 0 ? diff : a.lowestAllInPrice - b.lowestAllInPrice;
      }
      case 'PRICE_ASC':
      default: {
        const priceDiff = a.lowestAllInPrice - b.lowestAllInPrice;
        if (priceDiff !== 0) return priceDiff;
        const durationDiff = a.totalDurationMinutes - b.totalDurationMinutes;
        if (durationDiff !== 0) return durationDiff;
        return getDepartureSortTimestamp(a.departure) - getDepartureSortTimestamp(b.departure);
      }
    }
  });
}

export function isPriceRangeFiltered(
  priceRange: [number, number] | null,
  priceBounds?: { min?: number; max?: number } | null,
): boolean {
  if (!priceRange) return false;
  if (priceBounds && typeof priceBounds.min === 'number' && typeof priceBounds.max === 'number') {
    return priceRange[0] > priceBounds.min || priceRange[1] < priceBounds.max;
  }
  return true;
}

export function countActiveFilters(
  filters: FlightFilterState,
  priceBounds?: { min?: number; max?: number } | null,
): number {
  return (
    filters.stops.length +
    filters.airlineCodes.length +
    filters.departureTimeSlots.length +
    filters.arrivalTimeSlots.length +
    (isPriceRangeFiltered(filters.priceRange, priceBounds) ? 1 : 0)
  );
}

/**
 * Formats an ISO date (`YYYY-MM-DD`) as `DD/MM/YYYY` without timezone drift.
 */
export function formatIsoDateDisplay(isoDate: string): string {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDurationMinutes(minutes: number, locale: 'vi' | 'en'): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (locale === 'en') {
    return `${hours}h ${mins}m`;
  }
  return `${hours}g ${mins}p`;
}

/**
 * Converts an accepted 409 `PRICE_CHANGED` payload from `FareFamilyDrawer`
 * into a `BookingRepriceData` snapshot so `SCR-04` can render the updated total.
 */
export function buildAcceptedRepriceData(payload: FareFamilyProceedPayload): BookingRepriceData {
  if (payload.repriceData) {
    return payload.repriceData;
  }

  const { legSelections, acceptedPriceChange } = payload;
  const segments: BookingRepriceData['segments'] = legSelections.flatMap((leg) =>
    leg.itinerary.segments.map((segment) => ({
      flightId: segment.flightId,
      fareClassId: leg.selectedFare.fareClassId,
      fareFamilyName: leg.selectedFare.fareFamilyName,
      flightNumber: segment.flightNumber,
      airlineCode: segment.airlineCode,
      airlineName: segment.airlineName,
      aircraftModel: segment.aircraftModel,
      departure: segment.departure,
      arrival: segment.arrival,
      seatsAvailable: leg.selectedFare.seatsAvailable,
    })),
  );

  // `baseFare`, `taxAmount`, `surcharge`, and `serviceFee` on `FareFamilyOption` are per-adult,
  // while `acceptedPriceChange.newTotalAmount` is for all passengers — scale per leg before reconciling.
  const scaledLegs = legSelections.map((leg) => {
    const { selectedFare } = leg;
    const ratio =
      selectedFare.totalAllInPerAdult > 0
        ? selectedFare.totalAllInAllPassengers / selectedFare.totalAllInPerAdult
        : 1;
    return {
      taxAndSurcharge: Math.round((selectedFare.taxAmount + selectedFare.surcharge) * ratio),
      serviceFee: Math.round(selectedFare.serviceFee * ratio),
    };
  });
  const totalTaxAndSurcharge = scaledLegs.reduce((sum, item) => sum + item.taxAndSurcharge, 0);
  const totalServiceFee = scaledLegs.reduce((sum, item) => sum + item.serviceFee, 0);
  const newTotalAmount = acceptedPriceChange.newTotalAmount;
  const nonBaseTotal = totalTaxAndSurcharge + totalServiceFee;
  const adjustedTaxAndSurcharge =
    nonBaseTotal > newTotalAmount
      ? Math.max(0, newTotalAmount - totalServiceFee)
      : totalTaxAndSurcharge;
  const adjustedServiceFee =
    totalServiceFee > newTotalAmount ? Math.max(0, newTotalAmount) : totalServiceFee;
  const adjustedBaseFare = Math.max(
    0,
    newTotalAmount - adjustedTaxAndSurcharge - adjustedServiceFee,
  );

  return {
    repriceToken: acceptedPriceChange.newRepriceToken,
    expiresAt: acceptedPriceChange.expiresAt ?? new Date(Date.now() + 600_000).toISOString(),
    priceChanged: true,
    isInternational: legSelections.some((leg) => leg.itinerary.isInternational),
    segments,
    priceBreakdown: {
      totalBaseFare: adjustedBaseFare,
      totalTaxAndSurcharge: adjustedTaxAndSurcharge,
      totalServiceFee: adjustedServiceFee,
      totalAllInAmount: newTotalAmount,
      currency: legSelections[0]?.selectedFare.currency ?? 'VND',
      passengerBreakdown: [],
    },
  };
}
