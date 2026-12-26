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

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IATA_CODE_RE = /^[A-Z]{3}$/;
const NON_NEGATIVE_INTEGER_RE = /^\d+$/;

function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) {
    return 0;
  }
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthLengths = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return monthLengths[month - 1] ?? 0;
}

/**
 * Validates a real calendar date in strict `YYYY-MM-DD` format (e.g. rejects `2026-02-31`).
 */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= daysInMonth(year, month);
}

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

function parseNonNegativeInt(raw: string | null, fallback: number): number | null {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!NON_NEGATIVE_INTEGER_RE.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * Parses `/search?...` query params back into the booking-style criteria (used by SCR-02).
 * Rejects malformed/out-of-range hand-edited URLs instead of silently using invalid values.
 */
export function parseSearchQueryParams(params: URLSearchParams): BookingSearchCriteria | null {
  const tripTypeRaw = params.get(SEARCH_QUERY_KEYS.tripType)?.trim();
  if (tripTypeRaw && tripTypeRaw !== 'ONE_WAY' && tripTypeRaw !== 'ROUND_TRIP') {
    return null;
  }
  const tripType: SearchTripType = tripTypeRaw === 'ONE_WAY' ? 'ONE_WAY' : 'ROUND_TRIP';
  const origin = (params.get(SEARCH_QUERY_KEYS.origin) ?? '').trim().toUpperCase();
  const destination = (params.get(SEARCH_QUERY_KEYS.destination) ?? '').trim().toUpperCase();
  const departDate = (params.get(SEARCH_QUERY_KEYS.departDate) ?? '').trim();

  if (
    !IATA_CODE_RE.test(origin) ||
    !IATA_CODE_RE.test(destination) ||
    origin === destination ||
    !isValidIsoDate(departDate)
  ) {
    return null;
  }

  let returnDate = '';
  if (tripType === 'ROUND_TRIP') {
    returnDate = (params.get(SEARCH_QUERY_KEYS.returnDate) ?? '').trim();
    if (!isValidIsoDate(returnDate) || returnDate < departDate) {
      return null;
    }
  }

  const cabinRaw = params.get(SEARCH_QUERY_KEYS.cabinClass);
  const cabinClass: CabinClass = CABIN_CLASSES.includes(cabinRaw as CabinClass)
    ? (cabinRaw as CabinClass)
    : 'ECONOMY';

  const adult = parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.adult), 1);
  const child = parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.child), 0);
  const infant = parseNonNegativeInt(params.get(SEARCH_QUERY_KEYS.infant), 0);

  if (adult === null || child === null || infant === null) {
    return null;
  }

  if (adult < 1 || adult > 9 || child < 0 || child > 9 - adult || infant < 0 || infant > adult) {
    return null;
  }

  const outbound = { origin, destination, departDate };
  const segments =
    tripType === 'ROUND_TRIP'
      ? [
          outbound,
          {
            origin: destination,
            destination: origin,
            departDate: returnDate,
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
