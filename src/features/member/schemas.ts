import type { TFunction } from 'i18next';
import { z } from 'zod';
import type { components } from '@/api/generated/schema';
import {
  normalizeDocumentNumber,
  normalizeIataName,
  normalizePhoneDigits,
} from '@/lib/format';
import {
  addCalendarMonths,
  calculateAgeOnDate,
  getPassengerTypeForAge,
  parseIsoDateParts,
  type PassengerType,
} from '@/lib/passengerRules';

export type PassengerTitleValue = components['schemas']['PassengerTitle'];
export type PassengerGenderValue = components['schemas']['SavePassengerRequest']['gender'];
export type DocumentTypeValue = NonNullable<
  components['schemas']['SavePassengerRequest']['documentType']
>;

export const PASSENGER_TITLE_OPTIONS: readonly PassengerTitleValue[] = [
  'MR',
  'MS',
  'MRS',
  'MSTR',
  'MISS',
] as const;

export const PASSENGER_GENDERS: readonly PassengerGenderValue[] = [
  'MALE',
  'FEMALE',
  'OTHER',
] as const;

export const DOCUMENT_TYPES: readonly DocumentTypeValue[] = [
  'PASSPORT',
  'CCCD',
  'BIRTH_CERT',
] as const;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatPoints(points: number, locale: 'vi' | 'en'): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'vi-VN').format(points);
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message && error.message !== 'Member API request failed') {
    return error.message;
  }
  return fallback;
}

export function derivePassengerType(dob: string, referenceDate = getTodayIsoDate()): PassengerType | null {
  if (!parseIsoDateParts(dob) || !parseIsoDateParts(referenceDate)) {
    return null;
  }
  try {
    const age = calculateAgeOnDate(dob, referenceDate);
    if (age < 0 || age > 120) {
      return null;
    }
    return getPassengerTypeForAge(age);
  } catch {
    return null;
  }
}

export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export interface MemberProfileFormValues {
  fullName: string;
  phone: string;
}

const VN_PHONE_RE = /^0[35789]\d{8}$/;

export function createMemberProfileSchema(t: TFunction<'member'>) {
  return z
    .object({
      fullName: z.string(),
      phone: z.string(),
    })
    .superRefine((values, ctx) => {
      const fullName = values.fullName.trim().replace(/\s+/g, ' ');
      if (!fullName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fullName'],
          message: t('profile.validation.fullNameRequired'),
        });
      } else if (fullName.length < 2 || fullName.length > 120) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fullName'],
          message: t('profile.validation.fullNameInvalid'),
        });
      }

      const phone = normalizePhoneDigits(values.phone);
      if (phone && !VN_PHONE_RE.test(phone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: t('profile.validation.phoneInvalid'),
        });
      }
    });
}

export interface SavedPassengerFormValues {
  title: PassengerTitleValue;
  lastName: string;
  firstName: string;
  gender: PassengerGenderValue;
  dob: string;
  nationality: string;
  documentType: DocumentTypeValue;
  documentNumber: string;
  passportExpiry: string;
  loyaltyCardNumber: string;
}

export const EMPTY_SAVED_PASSENGER_FORM: SavedPassengerFormValues = {
  title: 'MR',
  lastName: '',
  firstName: '',
  gender: 'MALE',
  dob: '',
  nationality: 'VN',
  documentType: 'PASSPORT',
  documentNumber: '',
  passportExpiry: '',
  loyaltyCardNumber: '',
};

const DOCUMENT_NUMBER_RE = /^[A-Z0-9]{8,20}$/;

export function createSavedPassengerSchema(t: TFunction<'member'>) {
  return z
    .object({
      title: z.enum(['MR', 'MS', 'MRS', 'MSTR', 'MISS']),
      lastName: z.string(),
      firstName: z.string(),
      gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
      dob: z.string(),
      nationality: z.string(),
      documentType: z.enum(['CCCD', 'PASSPORT', 'BIRTH_CERT']),
      documentNumber: z.string(),
      passportExpiry: z.string(),
      loyaltyCardNumber: z.string(),
    })
    .superRefine((values, ctx) => {
      const lastName = normalizeIataName(values.lastName);
      if (!values.lastName.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lastName'],
          message: t('passengerForm.validation.lastNameRequired'),
        });
      } else if (!lastName || !/^[A-Z ]+$/.test(lastName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lastName'],
          message: t('passengerForm.validation.nameInvalid'),
        });
      } else if (lastName.length > 50) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lastName'],
          message: t('passengerForm.validation.nameMax'),
        });
      }

      const firstName = normalizeIataName(values.firstName);
      if (!values.firstName.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['firstName'],
          message: t('passengerForm.validation.firstNameRequired'),
        });
      } else if (!firstName || !/^[A-Z ]+$/.test(firstName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['firstName'],
          message: t('passengerForm.validation.nameInvalid'),
        });
      } else if (firstName.length > 50) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['firstName'],
          message: t('passengerForm.validation.nameMax'),
        });
      }

      if (!values.dob) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dob'],
          message: t('passengerForm.validation.dobRequired'),
        });
      } else if (!parseIsoDateParts(values.dob)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dob'],
          message: t('passengerForm.validation.dobInvalid'),
        });
      } else {
        const today = getTodayIsoDate();
        if (values.dob > today) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['dob'],
            message: t('passengerForm.validation.dobFuture'),
          });
        } else if (!derivePassengerType(values.dob, today)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['dob'],
            message: t('passengerForm.validation.dobInvalid'),
          });
        }
      }

      const nationality = values.nationality.trim().toUpperCase();
      if (!nationality) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nationality'],
          message: t('passengerForm.validation.nationalityRequired'),
        });
      } else if (!/^[A-Z]{2}$/.test(nationality)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nationality'],
          message: t('passengerForm.validation.nationalityInvalid'),
        });
      }

      const documentNumber = normalizeDocumentNumber(values.documentNumber);
      if (documentNumber && !DOCUMENT_NUMBER_RE.test(documentNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documentNumber'],
          message: t('passengerForm.validation.documentNumberInvalid'),
        });
      }

      if (values.passportExpiry) {
        const parsedExpiry = parseIsoDateParts(values.passportExpiry);
        if (!parsedExpiry) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['passportExpiry'],
            message: t('passengerForm.validation.passportExpiryInvalid'),
          });
        } else {
          const minRequired = addCalendarMonths(getTodayIsoDate(), 6);
          const normalizedExpiry = `${String(parsedExpiry.year).padStart(4, '0')}-${String(
            parsedExpiry.month,
          ).padStart(2, '0')}-${String(parsedExpiry.day).padStart(2, '0')}`;
          if (minRequired && normalizedExpiry < minRequired) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['passportExpiry'],
              message: t('passengerForm.validation.passportExpiryUnder6Months'),
            });
          }
        }
      }
    });
}
