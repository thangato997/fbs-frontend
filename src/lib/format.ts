/**
 * Formatting utilities for SanVe / fbs-frontend.
 * Implements VND currency formatting, airport local time formatting (BR-14),
 * and IATA passenger name normalization (BR-06).
 */

export interface FormatAirportTimeOptions {
  /** Optional departure ISO-8601 timestamp to compute calendar day offset. */
  departureIsoUtc?: string | Date;
  /** Optional departure airport IANA timezone (defaults to target timeZone). */
  departureTimeZone?: string;
  /** Explicit day offset override (e.g. from API `dayOffset`). */
  dayOffset?: number;
  /** Locale for the day-offset badge (`vi` -> `+1 ngày`, `en` -> `+1 day`). */
  locale?: 'vi' | 'en';
}

export interface FormattedAirportTime {
  /** Full formatted display string: `HH:mm · DD/MM/YYYY (GMT+7)` */
  formatted: string;
  /** Local time part: `HH:mm` */
  time: string;
  /** Local date part: `DD/MM/YYYY` */
  date: string;
  /** GMT offset label: e.g. `GMT+7`, `GMT+9`, `GMT+0` */
  offset: string;
  /** Calendar day difference relative to departure (>= 0). */
  dayOffset: number;
  /** Localized badge text when `dayOffset > 0` (e.g. `+1 ngày` or `+1 day`), else `null`. */
  dayBadge: string | null;
}

/**
 * Formats an amount in VND using dot thousand separators and integer rounding.
 * Example: `1850000` -> `'1.850.000 ₫'`
 */
export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '0 ₫';
  }

  const rounded = Math.round(amount) || 0;
  const sign = rounded < 0 ? '-' : '';
  const grouped = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${sign}${grouped} ₫`;
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();
const offsetFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function getOffsetFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = offsetFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    });
    offsetFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function getDatePartsInTimeZone(date: Date, timeZone: string) {
  const parts = getPartsFormatter(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

function getGmtOffsetLabel(date: Date, timeZone: string): string {
  const tzPart = getOffsetFormatter(timeZone)
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value;
  if (!tzPart || tzPart === 'GMT') {
    return 'GMT+0';
  }
  return tzPart;
}

function toUtcDayNumber(year: string, month: string, day: string): number {
  return Math.floor(Date.UTC(Number(year), Number(month) - 1, Number(day)) / 86_400_000);
}

/**
 * Formats an ISO-8601 UTC timestamp in the airport's IANA timezone (BR-14).
 * Returns `HH:mm · DD/MM/YYYY (GMT+X)` along with `+N ngày` / `+N day` badge metadata.
 */
export function formatAirportTime(
  isoUtc: string | Date,
  timeZone: string,
  options: FormatAirportTimeOptions = {},
): FormattedAirportTime {
  const dateObj = isoUtc instanceof Date ? isoUtc : new Date(isoUtc);
  if (Number.isNaN(dateObj.getTime())) {
    throw new RangeError(`Invalid timestamp provided to formatAirportTime: ${String(isoUtc)}`);
  }

  const parts = getDatePartsInTimeZone(dateObj, timeZone);
  const time = `${parts.hour}:${parts.minute}`;
  const date = `${parts.day}/${parts.month}/${parts.year}`;
  const offset = getGmtOffsetLabel(dateObj, timeZone);
  const formatted = `${time} · ${date} (${offset})`;

  let dayOffset = options.dayOffset ?? 0;
  if (options.dayOffset === undefined && options.departureIsoUtc !== undefined) {
    const depDateObj =
      options.departureIsoUtc instanceof Date
        ? options.departureIsoUtc
        : new Date(options.departureIsoUtc);
    if (!Number.isNaN(depDateObj.getTime())) {
      const depParts = getDatePartsInTimeZone(depDateObj, options.departureTimeZone ?? timeZone);
      const diff =
        toUtcDayNumber(parts.year, parts.month, parts.day) -
        toUtcDayNumber(depParts.year, depParts.month, depParts.day);
      dayOffset = Math.max(0, diff);
    }
  }

  const locale = options.locale ?? 'vi';
  let dayBadge: string | null = null;
  if (dayOffset > 0) {
    dayBadge =
      locale === 'en' ? `+${dayOffset} ${dayOffset === 1 ? 'day' : 'days'}` : `+${dayOffset} ngày`;
  }

  return {
    formatted,
    time,
    date,
    offset,
    dayOffset,
    dayBadge,
  };
}

/**
 * Normalizes a passenger name to IATA format (BR-06):
 * Replaces `đ/Đ -> d/D` before NFD normalization, strips diacritics,
 * uppercases, and keeps only `[A-Z ]` with collapsed single spaces.
 */
export function normalizeIataName(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[-/_.]+/g, ' ')
    .replace(/[^A-Z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Live BR-06 normalization suitable for `onChange` (keeps trailing spaces so
 * users can still type multi-word names); use `normalizeIataName` on blur/submit.
 */
export function normalizeIataNameLive(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, '');
}

export function normalizeDocumentNumber(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

export function normalizePhoneDigits(input: string): string {
  return input.replace(/[\s.-]/g, '');
}
