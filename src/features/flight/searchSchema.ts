import type { TFunction } from 'i18next';
import { z } from 'zod';
import type { SearchFormValues } from './searchParams';

export const MAX_NON_INFANT_PASSENGERS = 9;

export function getLocalTodayIsoDate(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Creates the SCR-01 validation schema following FR-06, BR-02 and BR-03.
 */
export function createSearchFormSchema(t: TFunction<'flight'>, todayIso: string) {
  return z
    .object({
      tripType: z.enum(['ONE_WAY', 'ROUND_TRIP']),
      origin: z.custom<SearchFormValues['origin']>(
        (value) =>
          value === null ||
          (typeof value === 'object' &&
            value !== null &&
            typeof (value as { codeIata?: unknown }).codeIata === 'string'),
      ),
      originText: z.string(),
      destination: z.custom<SearchFormValues['destination']>(
        (value) =>
          value === null ||
          (typeof value === 'object' &&
            value !== null &&
            typeof (value as { codeIata?: unknown }).codeIata === 'string'),
      ),
      destinationText: z.string(),
      departDate: z.string(),
      returnDate: z.string(),
      adult: z.number().int(),
      child: z.number().int(),
      infant: z.number().int(),
      cabinClass: z.enum(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']),
    })
    .superRefine((values, ctx) => {
      if (!values.origin) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['origin'],
          message: t('search.validation.originRequired'),
        });
      }

      if (!values.destination) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destination'],
          message: t('search.validation.destinationRequired'),
        });
      } else if (values.origin && values.origin.codeIata === values.destination.codeIata) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destination'],
          message: t('search.validation.sameAirport'),
        });
      }

      if (!values.departDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departDate'],
          message: t('search.validation.departDateRequired'),
        });
      } else if (values.departDate < todayIso) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departDate'],
          message: t('search.validation.departDateInvalid'),
        });
      }

      if (values.tripType === 'ROUND_TRIP') {
        if (!values.returnDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['returnDate'],
            message: t('search.validation.returnDateRequired'),
          });
        } else if (values.departDate && values.returnDate < values.departDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['returnDate'],
            message: t('search.validation.returnBeforeDepart'),
          });
        }
      }

      if (values.adult < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adult'],
          message: t('search.validation.adultRequired'),
        });
      }

      if (values.infant > values.adult) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['infant'],
          message: t('search.validation.infantExceedsAdult'),
        });
      }

      if (values.adult + values.child > MAX_NON_INFANT_PASSENGERS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['child'],
          message: t('search.validation.maxPassengersExceeded'),
        });
      }
    });
}
