import type { TFunction } from 'i18next';
import { z } from 'zod';
import type {
  AdminFlightItem,
  CabinClass,
  CreateFlightScheduleRequest,
  FlightOperationalStatus,
  UpdateFlightStatusRequest,
} from './types';

export const FLIGHT_PAGE_SIZE = 20;
export const MIN_FLIGHT_DURATION_MINUTES = 30;
export const IROPS_DELAY_THRESHOLD_MINUTES = 240;
export const FLIGHT_NUMBER_MAX_LENGTH = 20;
export const FLIGHT_DRAFT_STORAGE_KEY = 'fbs-admin-create-flight-draft';

export const FLIGHT_STATUS_OPTIONS: readonly FlightOperationalStatus[] = [
  'ON_TIME',
  'DELAYED',
  'CANCELLED',
  'DEPARTED',
] as const;

export const EDITABLE_FLIGHT_STATUS_OPTIONS: readonly Exclude<
  FlightOperationalStatus,
  'DEPARTED'
>[] = ['ON_TIME', 'DELAYED', 'CANCELLED'] as const;

export const CABIN_CLASSES: readonly CabinClass[] = [
  'ECONOMY',
  'PREMIUM_ECONOMY',
  'BUSINESS',
  'FIRST',
] as const;

export const WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 7] as const;

export interface FareClassAllocationFormRow {
  cabinClass: CabinClass;
  classCode: string;
  fareFamilyName: string;
  baseFare: string;
  taxAmount: string;
  surcharge: string;
  seatsCapacity: string;
}

export interface CreateFlightFormValues {
  flightNumber: string;
  airlineId: string;
  aircraftId: string;
  departureAirportId: string;
  arrivalAirportId: string;
  departureTerminal: string;
  arrivalTerminal: string;
  departureTime: string;
  arrivalTime: string;
  recurrenceDays: number[];
  recurrenceEndDate: string;
  fareClassAllocations: FareClassAllocationFormRow[];
}

export interface UpdateFlightStatusFormValues {
  status: Exclude<FlightOperationalStatus, 'DEPARTED'>;
  delayMinutes: string;
  newDepartureTime: string;
  newArrivalTime: string;
  reason: string;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

const LOCAL_DATE_TIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function getWallClockUtcMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');

  return Date.UTC(
    pick('year'),
    pick('month') - 1,
    pick('day'),
    pick('hour'),
    pick('minute'),
    pick('second'),
  );
}

/**
 * Converts a naive local datetime string (`YYYY-MM-DDTHH:mm`) interpreted in the
 * airport's IANA timezone into a UTC ISO-8601 timestamp (BR-14).
 */
export function localDateTimeInTimeZoneToUtcIso(
  localDateTime: string,
  timeZone: string,
): string | null {
  const trimmed = localDateTime.trim();
  const match = LOCAL_DATE_TIME_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');

  const wallUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const checkDate = new Date(wallUtcMs);
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    checkDate.getUTCHours() !== hour ||
    checkDate.getUTCMinutes() !== minute
  ) {
    return null;
  }

  try {
    // Two-pass offset adjustment handles DST transitions cleanly.
    const firstOffsetMs = getWallClockUtcMs(new Date(wallUtcMs), timeZone) - wallUtcMs;
    const firstEstimateMs = wallUtcMs - firstOffsetMs;
    const secondOffsetMs = getWallClockUtcMs(new Date(firstEstimateMs), timeZone) - firstEstimateMs;
    return new Date(wallUtcMs - secondOffsetMs).toISOString();
  } catch {
    return null;
  }
}

export function getDateInTimeZone(isoUtc: string, timeZone: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function getDefaultFlightDates(now: Date = new Date()): {
  departureTime: string;
  arrivalTime: string;
  recurrenceEndDate: string;
} {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const depDate = `${tomorrow.getFullYear()}-${padTwo(tomorrow.getMonth() + 1)}-${padTwo(tomorrow.getDate())}`;

  const end = new Date(tomorrow);
  end.setDate(end.getDate() + 7);
  const recurrenceEndDate = `${end.getFullYear()}-${padTwo(end.getMonth() + 1)}-${padTwo(end.getDate())}`;

  return {
    departureTime: `${depDate}T08:00`,
    arrivalTime: `${depDate}T10:10`,
    recurrenceEndDate,
  };
}

export function createEmptyAllocationRow(
  cabinClass: CabinClass = 'ECONOMY',
): FareClassAllocationFormRow {
  if (cabinClass === 'BUSINESS') {
    return {
      cabinClass: 'BUSINESS',
      classCode: 'BUSINESS_FLEX',
      fareFamilyName: 'Business Flex',
      baseFare: '3500000',
      taxAmount: '250000',
      surcharge: '300000',
      seatsCapacity: '16',
    };
  }
  return {
    cabinClass,
    classCode: cabinClass === 'ECONOMY' ? 'ECO_STANDARD' : `${cabinClass}_STD`,
    fareFamilyName: cabinClass === 'ECONOMY' ? 'Eco Standard' : cabinClass,
    baseFare: '1450000',
    taxAmount: '150000',
    surcharge: '200000',
    seatsCapacity: '100',
  };
}

export function createUniqueAllocationRow(
  existingClassCodes: readonly string[],
  cabinClass: CabinClass = 'ECONOMY',
): FareClassAllocationFormRow {
  const normalized = new Set(existingClassCodes.map((code) => code.trim().toUpperCase()));
  const candidates =
    cabinClass === 'ECONOMY'
      ? [
          { code: 'ECO_STANDARD', name: 'Eco Standard' },
          { code: 'ECO_FLEX', name: 'Eco Flex' },
          { code: 'ECO_LITE', name: 'Eco Lite' },
          { code: 'ECO_PLUS', name: 'Eco Plus' },
        ]
      : cabinClass === 'BUSINESS'
        ? [
            { code: 'BUSINESS_FLEX', name: 'Business Flex' },
            { code: 'BUSINESS_CLASSIC', name: 'Business Classic' },
          ]
        : [{ code: `${cabinClass}_STD`, name: cabinClass }];

  const matched = candidates.find((item) => !normalized.has(item.code));
  if (matched) {
    return {
      ...createEmptyAllocationRow(cabinClass),
      classCode: matched.code,
      fareFamilyName: matched.name,
    };
  }

  let suffix = existingClassCodes.length + 1;
  let code = `${cabinClass}_${suffix}`;
  while (normalized.has(code)) {
    suffix += 1;
    code = `${cabinClass}_${suffix}`;
  }
  return {
    ...createEmptyAllocationRow(cabinClass),
    classCode: code,
    fareFamilyName: `${cabinClass} ${suffix}`,
  };
}

export function createDefaultFlightFormValues(
  defaults: {
    airlineId?: string;
    aircraftId?: string;
    departureAirportId?: string;
    arrivalAirportId?: string;
  } = {},
  now: Date = new Date(),
): CreateFlightFormValues {
  const dates = getDefaultFlightDates(now);
  return {
    flightNumber: '',
    airlineId: defaults.airlineId ?? '',
    aircraftId: defaults.aircraftId ?? '',
    departureAirportId: defaults.departureAirportId ?? '',
    arrivalAirportId: defaults.arrivalAirportId ?? '',
    departureTerminal: 'T1',
    arrivalTerminal: 'T1',
    departureTime: dates.departureTime,
    arrivalTime: dates.arrivalTime,
    recurrenceDays: [1, 2, 3, 4, 5, 6, 7],
    recurrenceEndDate: dates.recurrenceEndDate,
    fareClassAllocations: [
      createEmptyAllocationRow('BUSINESS'),
      {
        ...createEmptyAllocationRow('ECONOMY'),
        seatsCapacity: '168',
      },
    ],
  };
}

export function sumAllocatedSeats(
  rows: readonly Pick<FareClassAllocationFormRow, 'seatsCapacity'>[],
): number {
  return rows.reduce((sum, row) => {
    const num = Number(row.seatsCapacity);
    return sum + (Number.isFinite(num) && num > 0 ? Math.floor(num) : 0);
  }, 0);
}

export interface CreateFlightSchemaOptions {
  aircraftCapacity: number;
  departureTimeZone: string;
  arrivalTimeZone: string;
}

export function createFlightScheduleFormSchema(
  t: TFunction<'admin'>,
  options: CreateFlightSchemaOptions,
) {
  return z
    .object({
      flightNumber: z.string(),
      airlineId: z.string(),
      aircraftId: z.string(),
      departureAirportId: z.string(),
      arrivalAirportId: z.string(),
      departureTerminal: z.string(),
      arrivalTerminal: z.string(),
      departureTime: z.string(),
      arrivalTime: z.string(),
      recurrenceDays: z.array(z.number().int().min(1).max(7)),
      recurrenceEndDate: z.string(),
      fareClassAllocations: z.array(
        z.object({
          cabinClass: z.enum(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']),
          classCode: z.string(),
          fareFamilyName: z.string(),
          baseFare: z.string(),
          taxAmount: z.string(),
          surcharge: z.string(),
          seatsCapacity: z.string(),
        }),
      ),
    })
    .superRefine((values, ctx) => {
      const flightNumber = values.flightNumber.trim();
      if (!flightNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['flightNumber'],
          message: t('flights.validation.flightNumberRequired'),
        });
      } else if (flightNumber.length > FLIGHT_NUMBER_MAX_LENGTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['flightNumber'],
          message: t('flights.validation.flightNumberMaxLength', {
            max: FLIGHT_NUMBER_MAX_LENGTH,
          }),
        });
      }

      if (!values.airlineId || Number(values.airlineId) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['airlineId'],
          message: t('flights.validation.airlineRequired'),
        });
      }

      if (!values.aircraftId || Number(values.aircraftId) <= 0 || options.aircraftCapacity <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['aircraftId'],
          message: t('flights.validation.aircraftRequired'),
        });
      }

      if (!values.departureAirportId || Number(values.departureAirportId) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departureAirportId'],
          message: t('flights.validation.departureAirportRequired'),
        });
      }

      if (!values.arrivalAirportId || Number(values.arrivalAirportId) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['arrivalAirportId'],
          message: t('flights.validation.arrivalAirportRequired'),
        });
      } else if (values.departureAirportId === values.arrivalAirportId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['arrivalAirportId'],
          message: t('flights.validation.sameAirport'),
        });
      }

      const depUtc = localDateTimeInTimeZoneToUtcIso(
        values.departureTime,
        options.departureTimeZone,
      );
      if (!values.departureTime.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departureTime'],
          message: t('flights.validation.departureTimeRequired'),
        });
      } else if (!depUtc) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departureTime'],
          message: t('flights.validation.departureTimeInvalid'),
        });
      }

      const arrUtc = localDateTimeInTimeZoneToUtcIso(values.arrivalTime, options.arrivalTimeZone);
      if (!values.arrivalTime.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['arrivalTime'],
          message: t('flights.validation.arrivalTimeRequired'),
        });
      } else if (!arrUtc) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['arrivalTime'],
          message: t('flights.validation.arrivalTimeInvalid'),
        });
      } else if (depUtc) {
        const diffMinutes = (new Date(arrUtc).getTime() - new Date(depUtc).getTime()) / 60_000;
        if (diffMinutes <= MIN_FLIGHT_DURATION_MINUTES) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['arrivalTime'],
            message: t('flights.validation.arrivalTooSoon', {
              min: MIN_FLIGHT_DURATION_MINUTES,
            }),
          });
        }
      }

      if (values.recurrenceDays.length > 0) {
        if (!values.recurrenceEndDate.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['recurrenceEndDate'],
            message: t('flights.validation.recurrenceEndDateRequired'),
          });
        } else if (depUtc) {
          const depDate = getDateInTimeZone(depUtc, options.departureTimeZone);
          if (depDate && values.recurrenceEndDate < depDate) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['recurrenceEndDate'],
              message: t('flights.validation.recurrenceEndDateBeforeDeparture'),
            });
          }
        }
      }

      if (values.fareClassAllocations.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fareClassAllocations'],
          message: t('flights.validation.allocationsRequired'),
        });
        return;
      }

      let totalSeats = 0;
      const seenClassCodes = new Map<string, number>();
      values.fareClassAllocations.forEach((row, index) => {
        const normalizedCode = row.classCode.trim().toUpperCase();
        if (!normalizedCode) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'classCode'],
            message: t('flights.validation.classCodeRequired'),
          });
        } else if (seenClassCodes.has(normalizedCode)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'classCode'],
            message: t('flights.validation.duplicateClassCode'),
          });
        } else {
          seenClassCodes.set(normalizedCode, index);
        }
        if (!row.fareFamilyName.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'fareFamilyName'],
            message: t('flights.validation.fareFamilyNameRequired'),
          });
        }

        const baseFare = Number(row.baseFare);
        if (!row.baseFare.trim() || !Number.isFinite(baseFare) || baseFare < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'baseFare'],
            message: t('flights.validation.amountInvalid'),
          });
        }

        const taxAmount = Number(row.taxAmount);
        if (!row.taxAmount.trim() || !Number.isFinite(taxAmount) || taxAmount < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'taxAmount'],
            message: t('flights.validation.amountInvalid'),
          });
        }

        const surcharge = Number(row.surcharge);
        if (!row.surcharge.trim() || !Number.isFinite(surcharge) || surcharge < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'surcharge'],
            message: t('flights.validation.amountInvalid'),
          });
        }

        const seats = Number(row.seatsCapacity);
        if (!row.seatsCapacity.trim() || !Number.isInteger(seats) || seats < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fareClassAllocations', index, 'seatsCapacity'],
            message: t('flights.validation.seatsMin'),
          });
        } else {
          totalSeats += seats;
        }
      });

      if (options.aircraftCapacity > 0 && totalSeats > options.aircraftCapacity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fareClassAllocations'],
          message: t('flights.createModal.capacityExceededWarning', {
            allocated: totalSeats,
            capacity: options.aircraftCapacity,
          }),
        });
      }
    });
}

export function toCreateFlightPayload(
  values: CreateFlightFormValues,
  timeZones: { departureTimeZone: string; arrivalTimeZone: string },
): CreateFlightScheduleRequest {
  const departureTimeUtc = localDateTimeInTimeZoneToUtcIso(
    values.departureTime,
    timeZones.departureTimeZone,
  );
  const arrivalTimeUtc = localDateTimeInTimeZoneToUtcIso(
    values.arrivalTime,
    timeZones.arrivalTimeZone,
  );

  if (!departureTimeUtc || !arrivalTimeUtc) {
    throw new Error('Invalid departure or arrival timestamp');
  }

  return {
    flightNumber: values.flightNumber.trim().toUpperCase(),
    airlineId: Number(values.airlineId),
    aircraftId: Number(values.aircraftId),
    departureAirportId: Number(values.departureAirportId),
    arrivalAirportId: Number(values.arrivalAirportId),
    departureTerminal: values.departureTerminal.trim() || null,
    arrivalTerminal: values.arrivalTerminal.trim() || null,
    departureTime: departureTimeUtc,
    arrivalTime: arrivalTimeUtc,
    recurrenceDays:
      values.recurrenceDays.length > 0
        ? [...values.recurrenceDays].sort((a, b) => a - b)
        : undefined,
    recurrenceEndDate:
      values.recurrenceDays.length > 0 && values.recurrenceEndDate.trim()
        ? values.recurrenceEndDate.trim()
        : null,
    fareClassAllocations: values.fareClassAllocations.map((row) => ({
      cabinClass: row.cabinClass,
      classCode: row.classCode.trim().toUpperCase(),
      fareFamilyName: row.fareFamilyName.trim(),
      baseFare: Number(row.baseFare),
      taxAmount: Number(row.taxAmount),
      surcharge: Number(row.surcharge),
      seatsCapacity: Number(row.seatsCapacity),
    })),
  };
}

export function toUpdateFlightStatusFormValues(
  flight: AdminFlightItem,
): UpdateFlightStatusFormValues {
  const editableStatus: Exclude<FlightOperationalStatus, 'DEPARTED'> =
    flight.status === 'DELAYED' || flight.status === 'CANCELLED' ? flight.status : 'ON_TIME';

  return {
    status: editableStatus,
    delayMinutes:
      editableStatus === 'DELAYED' && (flight.delayMinutes ?? 0) > 0
        ? String(flight.delayMinutes)
        : '60',
    newDepartureTime: '',
    newArrivalTime: '',
    reason: '',
  };
}

export function createUpdateFlightStatusSchema(
  t: TFunction<'admin'>,
  options: { departureTimeZone?: string; arrivalTimeZone?: string } = {},
) {
  const depTz = options.departureTimeZone ?? 'Asia/Ho_Chi_Minh';
  const arrTz = options.arrivalTimeZone ?? 'Asia/Ho_Chi_Minh';

  return z
    .object({
      status: z.enum(['ON_TIME', 'DELAYED', 'CANCELLED']),
      delayMinutes: z.string(),
      newDepartureTime: z.string(),
      newArrivalTime: z.string(),
      reason: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.status === 'DELAYED') {
        const delay = Number(values.delayMinutes);
        if (!values.delayMinutes.trim() || !Number.isInteger(delay) || delay < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['delayMinutes'],
            message: t('flights.validation.delayMinutesMin'),
          });
        }
      }

      const depRaw = values.newDepartureTime.trim();
      const arrRaw = values.newArrivalTime.trim();
      const depUtc = depRaw ? localDateTimeInTimeZoneToUtcIso(depRaw, depTz) : null;
      const arrUtc = arrRaw ? localDateTimeInTimeZoneToUtcIso(arrRaw, arrTz) : null;

      if (depRaw && !depUtc) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['newDepartureTime'],
          message: t('flights.validation.departureTimeInvalid'),
        });
      }
      if (arrRaw && !arrUtc) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['newArrivalTime'],
          message: t('flights.validation.arrivalTimeInvalid'),
        });
      }
      if (depUtc && arrUtc) {
        const diffMinutes = (new Date(arrUtc).getTime() - new Date(depUtc).getTime()) / 60_000;
        if (diffMinutes <= MIN_FLIGHT_DURATION_MINUTES) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['newArrivalTime'],
            message: t('flights.validation.arrivalTooSoon', {
              min: MIN_FLIGHT_DURATION_MINUTES,
            }),
          });
        }
      }
    });
}

export function toUpdateFlightStatusPayload(
  values: UpdateFlightStatusFormValues,
  timeZones: { departureTimeZone?: string; arrivalTimeZone?: string } = {},
): UpdateFlightStatusRequest {
  const depTz = timeZones.departureTimeZone ?? 'Asia/Ho_Chi_Minh';
  const arrTz = timeZones.arrivalTimeZone ?? 'Asia/Ho_Chi_Minh';

  const newDepartureTime =
    values.status === 'DELAYED' && values.newDepartureTime.trim()
      ? localDateTimeInTimeZoneToUtcIso(values.newDepartureTime, depTz)
      : null;
  const newArrivalTime =
    values.status === 'DELAYED' && values.newArrivalTime.trim()
      ? localDateTimeInTimeZoneToUtcIso(values.newArrivalTime, arrTz)
      : null;

  return {
    status: values.status,
    delayMinutes: values.status === 'DELAYED' ? Number(values.delayMinutes) : 0,
    newDepartureTime,
    newArrivalTime,
    reason: values.reason.trim() || null,
  };
}

function sanitizeAllocationRow(raw: unknown): FareClassAllocationFormRow | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as Partial<Record<keyof FareClassAllocationFormRow, unknown>>;
  const cabinClass =
    typeof candidate.cabinClass === 'string' &&
    CABIN_CLASSES.includes(candidate.cabinClass as CabinClass)
      ? (candidate.cabinClass as CabinClass)
      : 'ECONOMY';

  return {
    cabinClass,
    classCode: typeof candidate.classCode === 'string' ? candidate.classCode : '',
    fareFamilyName: typeof candidate.fareFamilyName === 'string' ? candidate.fareFamilyName : '',
    baseFare: typeof candidate.baseFare === 'string' ? candidate.baseFare : '0',
    taxAmount: typeof candidate.taxAmount === 'string' ? candidate.taxAmount : '0',
    surcharge: typeof candidate.surcharge === 'string' ? candidate.surcharge : '0',
    seatsCapacity: typeof candidate.seatsCapacity === 'string' ? candidate.seatsCapacity : '1',
  };
}

export function loadFlightDraft(): Partial<CreateFlightFormValues> | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(FLIGHT_DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const candidate = parsed as Record<string, unknown>;
    const sanitized: Partial<CreateFlightFormValues> = {};

    const stringKeys = [
      'flightNumber',
      'airlineId',
      'aircraftId',
      'departureAirportId',
      'arrivalAirportId',
      'departureTerminal',
      'arrivalTerminal',
      'departureTime',
      'arrivalTime',
      'recurrenceEndDate',
    ] as const;

    stringKeys.forEach((key) => {
      if (typeof candidate[key] === 'string') {
        sanitized[key] = candidate[key];
      }
    });

    if (Array.isArray(candidate.recurrenceDays)) {
      sanitized.recurrenceDays = candidate.recurrenceDays.filter(
        (day): day is number =>
          typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7,
      );
    }

    if (Array.isArray(candidate.fareClassAllocations)) {
      const validRows = candidate.fareClassAllocations
        .map(sanitizeAllocationRow)
        .filter((row): row is FareClassAllocationFormRow => row !== null);
      if (validRows.length > 0) {
        sanitized.fareClassAllocations = validRows;
      }
    }

    return sanitized;
  } catch {
    return null;
  }
}

export function saveFlightDraft(values: CreateFlightFormValues): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(FLIGHT_DRAFT_STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function clearFlightDraft(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(FLIGHT_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
