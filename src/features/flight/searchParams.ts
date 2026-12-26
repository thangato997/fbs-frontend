import type { components } from '@/api/generated/schema';
import type { BookingSearchCriteria } from '@/stores/useBookingStore';

export type TripType = components['schemas']['FlightSearchRequest']['tripType'];
export type CabinClass = components['schemas']['CabinClass'];

export const SEARCH_PATH = '/search';

export const SEARCH_TRIP_TYPES = ['ONE_WAY', 'ROUND_TRIP'] as const;
export type SearchTripType = (typeof SEARCH_TRIP_TYPES)[number];

export const CABIN_CLASSES: readonly CabinClass[] = [
  'ECONOMY',
  'PREMIUM_ECONOMY',
  'BUSINESS',
  'FIRST',
];

export const SEARCH_QUERY_KEYS = {
  tripType: 'tripType',
  origin: 'origin',
  destination: 'destination',
  departDate: 'departDate',
  returnDate: 'returnDate',
  adult: 'adult',
  child: 'child',
  infant: 'infant',
  cabinClass: 'cabinClass',
} as const;

export interface SearchFormAirport {
  codeIata: string;
  displayLabel: string;
}

export interface SearchFormValues {
  tripType: SearchTripType;
  origin: SearchFormAirport | null;
  originText: string;
  destination: SearchFormAirport | null;
  destinationText: string;
  departDate: string;
  returnDate: string;
  adult: number;
  child: number;
  infant: number;
  cabinClass: CabinClass;
}

export interface SearchQueryParams {
  tripType: SearchTripType;
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  adult: number;
  child: number;
  infant: number;
  cabinClass: CabinClass;
}

/**
 * Builds the canonical search criteria persisted in the booking store and used by SCR-02.
 * Round trips are represented as two segments: outbound and return.
 */
export function buildSearchCriteria(values: SearchFormValues): BookingSearchCriteria | null {
  if (!values.origin || !values.destination) {
    return null;
  }

  const outbound = {
    origin: values.origin.codeIata,
    destination: values.destination.codeIata,
    departDate: values.departDate,
  };

  const segments =
    values.tripType === 'ROUND_TRIP'
      ? [
          outbound,
          {
            origin: values.destination.codeIata,
            destination: values.origin.codeIata,
            departDate: values.returnDate,
          },
        ]
      : [outbound];

  return {
    tripType: values.tripType,
    segments,
    passengers: {
      adult: values.adult,
      child: values.child,
      infant: values.infant,
    },
    cabinClass: values.cabinClass,
  };
}

export function buildSearchQueryParams(criteria: BookingSearchCriteria): URLSearchParams {
  const params = new URLSearchParams();
  const outbound = criteria.segments[0];
  if (!outbound) {
    return params;
  }

  params.set(SEARCH_QUERY_KEYS.tripType, criteria.tripType);
  params.set(SEARCH_QUERY_KEYS.origin, outbound.origin);
  params.set(SEARCH_QUERY_KEYS.destination, outbound.destination);
  params.set(SEARCH_QUERY_KEYS.departDate, outbound.departDate);

  if (criteria.tripType === 'ROUND_TRIP') {
    const inbound = criteria.segments[1];
    if (inbound?.departDate) {
      params.set(SEARCH_QUERY_KEYS.returnDate, inbound.departDate);
    }
  }

  params.set(SEARCH_QUERY_KEYS.adult, String(criteria.passengers.adult ?? 1));
  params.set(SEARCH_QUERY_KEYS.child, String(criteria.passengers.child ?? 0));
  params.set(SEARCH_QUERY_KEYS.infant, String(criteria.passengers.infant ?? 0));
  params.set(SEARCH_QUERY_KEYS.cabinClass, criteria.cabinClass);
  return params;
}

function parseNonNegativeInt(raw: string | null, fallback: number): number {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * Parses `/search?...` query params back into the booking-style criteria (used by SCR-02).
 */
export function parseSearchQueryParams(params: URLSearchParams): BookingSearchCriteria | null {
  const tripTypeRaw = params.get(SEARCH_QUERY_KEYS.tripType);
  const tripType: SearchTripType = tripTypeRaw === 'ONE_WAY' ? 'ONE_WAY' : 'ROUND_TRIP';
  const origin = params.get(SEARCH_QUERY_KEYS.origin)?.trim().toUpperCase() ?? '';
  const destination = params.get(SEARCH_QUERY_KEYS.destination)?.trim().toUpperCase() ?? '';
  const departDate = params.get(SEARCH_QUERY_KEYS.departDate)?.trim() ?? '';
  const cabinRaw = params.get(SEARCH_QUERY_KEYS.cabinClass);
  const cabinClass: CabinClass = CABIN_CLASSES.includes(cabinRaw as CabinClass)
    ? (cabinRaw as CabinClass)
    : 'ECONOMY';

  if (!origin || !destination || !departDate) {
    return null;
  }

  const adult = Math.max(1, parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.adult), 1));
  const child = parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.child), 0);
  const infant = parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.infant), 0);

  const outbound = { origin, destination, departDate };
  const segments =
    tripType === 'ROUND_TRIP'
      ? [
          outbound,
          {
            origin: destination,
            destination: origin,
            departDate: params.get(SEARCH_QUERY_KEYS.returnDate)?.trim() ?? '',
          },
        ]
      : [outbound];

  return {
    tripType,
    segments,
    passengers: { adult, child, infant },
    cabinClass,
  };
}
