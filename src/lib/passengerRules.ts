import type { components } from '@/api/generated/schema';

export type PassengerType = components['schemas']['PassengerType'];

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface PassengerAgeValidationResult {
  valid: boolean;
  invalidSegmentIndex: number | null;
  ageAtInvalidSegment: number | null;
  expectedType: PassengerType | null;
  reason: 'INVALID_DATE' | 'AGE_MISMATCH' | null;
}

export interface PassengerCountInput {
  adult: number;
  child: number;
  infant: number;
}

export interface PassengerCountValidationResult {
  valid: boolean;
  reason:
    | 'INVALID_COUNT'
    | 'NO_ADULT'
    | 'INFANT_EXCEEDS_ADULT'
    | 'MAX_PASSENGERS_EXCEEDED'
    | null;
}

export interface PassportValidationInput {
  isInternational: boolean;
  passportExpiry?: string | null;
  documentNumber?: string | null;
  finalSegmentArrivalDate: string;
}

export interface PassportValidationResult {
  valid: boolean;
  minRequiredExpiry: string | null;
  reason:
    | 'MISSING_DOCUMENT_NUMBER'
    | 'MISSING_PASSPORT_EXPIRY'
    | 'INVALID_DATE'
    | 'EXPIRY_UNDER_6_MONTHS'
    | null;
}

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Parses a `YYYY-MM-DD` or ISO-8601 timestamp prefix into validated calendar date parts.
 */
export function parseIsoDateParts(dateInput: string): CalendarDateParts | null {
  const match = ISO_DATE_PREFIX_RE.exec(dateInput.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }

  return { year, month, day };
}

function formatCalendarDate(parts: CalendarDateParts): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds `months` calendar months to a date, clamping the day to the target month's length
 * (e.g. `2026-08-31` + 6 months -> `2027-02-28`).
 */
export function addCalendarMonths(dateInput: string, months: number): string | null {
  const parts = parseIsoDateParts(dateInput);
  if (!parts) {
    return null;
  }

  const zeroBasedMonth = parts.month - 1 + months;
  const targetYear = parts.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (((zeroBasedMonth % 12) + 12) % 12) + 1;
  const clampedDay = Math.min(parts.day, daysInMonth(targetYear, targetMonth));

  return formatCalendarDate({
    year: targetYear,
    month: targetMonth,
    day: clampedDay,
  });
}

/**
 * Calculates exact completed age in years on `referenceDate`.
 */
export function calculateAgeOnDate(dob: string, referenceDate: string): number {
  const birth = parseIsoDateParts(dob);
  const ref = parseIsoDateParts(referenceDate);
  if (!birth || !ref) {
    throw new RangeError(`Invalid date(s) provided: dob=${dob}, referenceDate=${referenceDate}`);
  }

  let age = ref.year - birth.year;
  if (ref.month < birth.month || (ref.month === birth.month && ref.day < birth.day)) {
    age -= 1;
  }
  return age;
}

/**
 * Maps an age in years to `PassengerType` (`ADT >= 12`, `CHD 2-11`, `INF < 2`).
 */
export function getPassengerTypeForAge(age: number): PassengerType {
  if (age >= 12) {
    return 'ADT';
  }
  if (age >= 2) {
    return 'CHD';
  }
  return 'INF';
}

/**
 * Validates passenger age against EACH segment's departure date (`BR-01`).
 * Rejects passengers whose category changes mid-itinerary (e.g. turns 12 between segments).
 */
export function validatePassengerAgeForSegments(
  dob: string,
  declaredType: PassengerType,
  segmentDepartureDates: string[],
): PassengerAgeValidationResult {
  if (!parseIsoDateParts(dob) || segmentDepartureDates.length === 0) {
    return {
      valid: false,
      invalidSegmentIndex: null,
      ageAtInvalidSegment: null,
      expectedType: null,
      reason: 'INVALID_DATE',
    };
  }

  for (let i = 0; i < segmentDepartureDates.length; i += 1) {
    const depDate = segmentDepartureDates[i];
    if (!depDate || !parseIsoDateParts(depDate)) {
      return {
        valid: false,
        invalidSegmentIndex: i,
        ageAtInvalidSegment: null,
        expectedType: null,
        reason: 'INVALID_DATE',
      };
    }

    const age = calculateAgeOnDate(dob, depDate);
    if (age < 0) {
      return {
        valid: false,
        invalidSegmentIndex: i,
        ageAtInvalidSegment: age,
        expectedType: null,
        reason: 'INVALID_DATE',
      };
    }

    const expectedType = getPassengerTypeForAge(age);
    if (expectedType !== declaredType) {
      return {
        valid: false,
        invalidSegmentIndex: i,
        ageAtInvalidSegment: age,
        expectedType,
        reason: 'AGE_MISMATCH',
      };
    }
  }

  return {
    valid: true,
    invalidSegmentIndex: null,
    ageAtInvalidSegment: null,
    expectedType: null,
    reason: null,
  };
}

/**
 * Validates passenger counts (`BR-02`: `INF <= ADT`, `BR-03`: `ADT + CHD <= 9`).
 */
export function validatePassengerCounts(
  counts: PassengerCountInput,
): PassengerCountValidationResult {
  const { adult, child, infant } = counts;

  if (
    !Number.isInteger(adult) ||
    !Number.isInteger(child) ||
    !Number.isInteger(infant) ||
    adult < 0 ||
    child < 0 ||
    infant < 0
  ) {
    return { valid: false, reason: 'INVALID_COUNT' };
  }

  if (adult < 1) {
    return { valid: false, reason: 'NO_ADULT' };
  }

  if (infant > adult) {
    return { valid: false, reason: 'INFANT_EXCEEDS_ADULT' };
  }

  if (adult + child > 9) {
    return { valid: false, reason: 'MAX_PASSENGERS_EXCEEDED' };
  }

  return { valid: true, reason: null };
}

/**
 * Validates passport requirements (`BR-07`):
 * When `isInternational` is true, requires document number and passport expiry
 * at least 6 calendar months after the final segment's arrival date.
 */
export function validatePassportExpiry(
  input: PassportValidationInput,
): PassportValidationResult {
  if (!input.isInternational) {
    return {
      valid: true,
      minRequiredExpiry: null,
      reason: null,
    };
  }

  const minRequiredExpiry = addCalendarMonths(input.finalSegmentArrivalDate, 6);
  if (!minRequiredExpiry) {
    return {
      valid: false,
      minRequiredExpiry: null,
      reason: 'INVALID_DATE',
    };
  }

  if (input.documentNumber !== undefined && (!input.documentNumber || !input.documentNumber.trim())) {
    return {
      valid: false,
      minRequiredExpiry,
      reason: 'MISSING_DOCUMENT_NUMBER',
    };
  }

  if (!input.passportExpiry) {
    return {
      valid: false,
      minRequiredExpiry,
      reason: 'MISSING_PASSPORT_EXPIRY',
    };
  }

  const parsedExpiry = parseIsoDateParts(input.passportExpiry);
  if (!parsedExpiry) {
    return {
      valid: false,
      minRequiredExpiry,
      reason: 'INVALID_DATE',
    };
  }

  const normalizedExpiry = formatCalendarDate(parsedExpiry);
  if (normalizedExpiry < minRequiredExpiry) {
    return {
      valid: false,
      minRequiredExpiry,
      reason: 'EXPIRY_UNDER_6_MONTHS',
    };
  }

  return {
    valid: true,
    minRequiredExpiry,
    reason: null,
  };
}

/**
 * Computes clock offset (`serverMs - clientNowMs`) from a server timestamp (`BR-08`)
 * so TTL countdowns stay accurate even when the user's device clock is skewed.
 */
export function calcServerClockOffset(
  serverTimestamp: string | number | Date,
  clientNowMs: number = Date.now(),
): number {
  const serverMs =
    typeof serverTimestamp === 'number'
      ? serverTimestamp
      : new Date(serverTimestamp).getTime();

  if (Number.isNaN(serverMs) || !Number.isFinite(clientNowMs)) {
    return 0;
  }

  return serverMs - clientNowMs;
}

/**
 * Computes remaining TTL seconds using the server clock offset (`BR-08`).
 */
export function getRemainingTtlSeconds(
  expiresAt: string | number | Date,
  clockOffsetMs: number,
  clientNowMs: number = Date.now(),
): number {
  const expiresMs =
    typeof expiresAt === 'number' ? expiresAt : new Date(expiresAt).getTime();
  if (Number.isNaN(expiresMs)) {
    return 0;
  }

  const estimatedServerNowMs = clientNowMs + clockOffsetMs;
  return Math.max(0, Math.floor((expiresMs - estimatedServerNowMs) / 1000));
}
