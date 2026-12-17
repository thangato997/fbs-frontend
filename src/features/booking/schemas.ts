import type { TFunction } from 'i18next';
import { z } from 'zod';
import type { components } from '@/api/generated/schema';
import { normalizeIataName } from '@/lib/format';
import {
  parseIsoDateParts,
  validatePassengerAgeForSegments,
  validatePassportExpiry,
  type PassengerType,
} from '@/lib/passengerRules';
import type { BookingContact, BookingPassenger } from '@/stores/useBookingStore';

export type PassengerTitleValue = components['schemas']['PassengerTitle'];

export const ADULT_TITLES: readonly PassengerTitleValue[] = ['MR', 'MS', 'MRS'];
export const CHILD_TITLES: readonly PassengerTitleValue[] = ['MSTR', 'MISS'];
export const DEFAULT_NATIONALITY = 'VN';

export function getPassengerTitleOptions(type: PassengerType): readonly PassengerTitleValue[] {
  return type === 'ADT' ? ADULT_TITLES : CHILD_TITLES;
}

export function getDefaultTitleForType(type: PassengerType): PassengerTitleValue {
  return type === 'ADT' ? 'MR' : 'MSTR';
}

export interface PassengerCounts {
  adult: number;
  child: number;
  infant: number;
}

export interface ContactFormValues {
  fullName: string;
  email: string;
  phone: string;
}

export interface PassengerFormValues {
  tempId: string;
  type: PassengerType;
  title: PassengerTitleValue;
  lastName: string;
  firstName: string;
  dob: string;
  nationality: string;
  documentNumber: string;
  passportExpiry: string;
  accompanyingAdtTempId: string;
  saveToProfile: boolean;
}

export interface PassengerInfoFormValues {
  contact: ContactFormValues;
  passengers: PassengerFormValues[];
}

export interface BuildInitialFormOptions {
  contact: BookingContact | null;
  storedPassengers: BookingPassenger[];
  counts: PassengerCounts;
  fallbackContact?: Partial<ContactFormValues>;
}

export interface PassengerFormSchemaContext {
  isInternational: boolean;
  segmentDepartureDates: readonly string[];
  finalSegmentArrivalDate: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VN_PHONE_RE = /^0[35789]\d{8}$/;
const FULL_NAME_RE = /^[\p{L}\s]+$/u;
const DOCUMENT_NUMBER_RE = /^[A-Z0-9]{8,20}$/;

/**
 * Live BR-06 normalization suitable for `onChange` (keeps spaces so users can
 * still type multi-word middle names); `onBlur` calls `normalizeIataName`.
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

export function normalizeContactValues(contact: ContactFormValues): BookingContact {
  return {
    fullName: contact.fullName.trim().replace(/\s+/g, ' '),
    email: contact.email.trim(),
    phone: normalizePhoneDigits(contact.phone),
  };
}

export function toBookingPassengers(
  passengers: PassengerFormValues[],
  isInternational: boolean,
): BookingPassenger[] {
  return passengers.map((passenger) => {
    const documentNumber = normalizeDocumentNumber(passenger.documentNumber);
    return {
      tempId: passenger.tempId,
      type: passenger.type,
      title: passenger.title,
      lastName: normalizeIataName(passenger.lastName),
      firstName: normalizeIataName(passenger.firstName),
      dob: passenger.dob,
      nationality: passenger.nationality.trim().toUpperCase(),
      documentNumber: documentNumber || null,
      passportExpiry: isInternational ? passenger.passportExpiry || null : null,
      accompanyingAdtTempId:
        passenger.type === 'INF' && passenger.accompanyingAdtTempId
          ? passenger.accompanyingAdtTempId
          : null,
      saveToProfile: Boolean(passenger.saveToProfile),
    };
  });
}

function createFallbackPassenger(type: PassengerType, tempId: string): PassengerFormValues {
  return {
    tempId,
    type,
    title: getDefaultTitleForType(type),
    lastName: '',
    firstName: '',
    dob: '',
    nationality: DEFAULT_NATIONALITY,
    documentNumber: '',
    passportExpiry: '',
    accompanyingAdtTempId: '',
    saveToProfile: false,
  };
}

export function buildPassengerSlots(
  counts: PassengerCounts,
  storedPassengers: BookingPassenger[] = [],
): PassengerFormValues[] {
  const typeSequence: PassengerType[] = [
    ...Array.from({ length: Math.max(0, counts.adult) }, () => 'ADT' as const),
    ...Array.from({ length: Math.max(0, counts.child) }, () => 'CHD' as const),
    ...Array.from({ length: Math.max(0, counts.infant) }, () => 'INF' as const),
  ];

  const usedTempIds = new Set<string>();
  return typeSequence.map((type, index) => {
    const slotTempId = `pax_${index + 1}`;
    const directMatch = storedPassengers[index];
    let stored: BookingPassenger | undefined;
    if (directMatch && directMatch.type === type && !usedTempIds.has(directMatch.tempId)) {
      stored = directMatch;
    } else {
      stored = storedPassengers.find(
        (candidate) => candidate.type === type && !usedTempIds.has(candidate.tempId),
      );
    }

    const tempId = stored?.tempId ?? slotTempId;
    usedTempIds.add(tempId);

    if (!stored) {
      return createFallbackPassenger(type, tempId);
    }

    const allowedTitles = getPassengerTitleOptions(type);
    return {
      tempId,
      type,
      title: allowedTitles.includes(stored.title) ? stored.title : getDefaultTitleForType(type),
      lastName: stored.lastName ?? '',
      firstName: stored.firstName ?? '',
      dob: stored.dob ?? '',
      nationality: stored.nationality || DEFAULT_NATIONALITY,
      documentNumber: stored.documentNumber ?? '',
      passportExpiry: stored.passportExpiry ?? '',
      accompanyingAdtTempId: stored.accompanyingAdtTempId ?? '',
      saveToProfile: Boolean(stored.saveToProfile),
    };
  });
}

export function buildInitialPassengerInfoValues({
  contact,
  storedPassengers,
  counts,
  fallbackContact,
}: BuildInitialFormOptions): PassengerInfoFormValues {
  return {
    contact: {
      fullName: contact?.fullName ?? fallbackContact?.fullName ?? '',
      email: contact?.email ?? fallbackContact?.email ?? '',
      phone: contact?.phone ?? fallbackContact?.phone ?? '',
    },
    passengers: buildPassengerSlots(counts, storedPassengers),
  };
}

function isIataNameValid(value: string): boolean {
  const normalized = normalizeIataName(value);
  return normalized.length >= 1 && normalized.length <= 50;
}

export function createPassengerInfoSchema(
  t: TFunction<'booking'>,
  context: PassengerFormSchemaContext,
) {
  const titleRequired = t('passengerForm.validation.titleRequired');
  const titleInvalid = t('passengerForm.validation.titleInvalid');
  const lastNameRequired = t('passengerForm.validation.lastNameRequired');
  const firstNameRequired = t('passengerForm.validation.firstNameRequired');
  const nameInvalid = t('passengerForm.validation.nameInvalid');
  const nameMax = t('passengerForm.validation.nameMax');
  const dobRequired = t('passengerForm.validation.dobRequired');
  const dobInvalid = t('passengerForm.validation.dobInvalid');
  const nationalityRequired = t('passengerForm.validation.nationalityRequired');
  const nationalityInvalid = t('passengerForm.validation.nationalityInvalid');
  const documentNumberRequired = t('passengerForm.validation.documentNumberRequired');
  const documentNumberInvalid = t('passengerForm.validation.documentNumberInvalid');
  const documentNumberDuplicate = t('passengerForm.validation.documentNumberDuplicate');
  const passportExpiryRequired = t('passengerForm.validation.passportExpiryRequired');
  const passportExpiryInvalid = t('passengerForm.validation.passportExpiryInvalid');
  const passportExpiryUnder6Months = t('passengerForm.validation.passportExpiryUnder6Months');
  const accompanyingAdultRequired = t('passengerForm.validation.accompanyingAdultRequired');
  const accompanyingAdultInvalid = t('passengerForm.validation.accompanyingAdultInvalid');
  const accompanyingAdultDuplicate = t('passengerForm.validation.accompanyingAdultDuplicate');

  const typeLabel = (type: PassengerType): string => {
    switch (type) {
      case 'ADT':
        return t('passengerForm.passengerTypes.ADT.label');
      case 'CHD':
        return t('passengerForm.passengerTypes.CHD.label');
      case 'INF':
        return t('passengerForm.passengerTypes.INF.label');
    }
  };

  return z
    .object({
      contact: z.object({
        fullName: z.string(),
        email: z.string(),
        phone: z.string(),
      }),
      passengers: z.array(
        z.object({
          tempId: z.string(),
          type: z.enum(['ADT', 'CHD', 'INF']),
          title: z.enum(['MR', 'MS', 'MRS', 'MSTR', 'MISS']),
          lastName: z.string(),
          firstName: z.string(),
          dob: z.string(),
          nationality: z.string(),
          documentNumber: z.string(),
          passportExpiry: z.string(),
          accompanyingAdtTempId: z.string(),
          saveToProfile: z.boolean(),
        }),
      ),
    })
    .superRefine((values, ctx) => {
      const { contact, passengers } = values;

      const fullName = contact.fullName.trim().replace(/\s+/g, ' ');
      if (!fullName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'fullName'],
          message: t('passengerForm.validation.fullNameRequired'),
        });
      } else if (fullName.length < 2 || fullName.length > 100 || !FULL_NAME_RE.test(fullName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'fullName'],
          message: t('passengerForm.validation.fullNameInvalid'),
        });
      }

      const email = contact.email.trim();
      if (!email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'email'],
          message: t('passengerForm.validation.emailRequired'),
        });
      } else if (email.length > 100 || !EMAIL_RE.test(email)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'email'],
          message: t('passengerForm.validation.emailInvalid'),
        });
      }

      const phone = normalizePhoneDigits(contact.phone);
      if (!phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'phone'],
          message: t('passengerForm.validation.phoneRequired'),
        });
      } else if (!VN_PHONE_RE.test(phone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contact', 'phone'],
          message: t('passengerForm.validation.phoneInvalid'),
        });
      }

      if (passengers.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passengers'],
          message: t('passengerForm.validation.passengersRequired'),
        });
      }

      const adultTempIds = new Set(
        passengers
          .filter((passenger) => passenger.type === 'ADT')
          .map((passenger) => passenger.tempId),
      );
      const seenDocuments = new Set<string>();
      const assignedInfantAdults = new Set<string>();

      passengers.forEach((passenger, index) => {
        const path = (field: keyof PassengerFormValues): (string | number)[] => [
          'passengers',
          index,
          field,
        ];

        if (!passenger.title) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('title'),
            message: titleRequired,
          });
        } else if (
          !getPassengerTitleOptions(passenger.type).includes(passenger.title as PassengerTitleValue)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('title'),
            message: titleInvalid,
          });
        }

        if (!passenger.lastName.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('lastName'),
            message: lastNameRequired,
          });
        } else if (!isIataNameValid(passenger.lastName)) {
          const normalized = normalizeIataName(passenger.lastName);
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('lastName'),
            message: normalized.length > 50 ? nameMax : nameInvalid,
          });
        }

        if (!passenger.firstName.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('firstName'),
            message: firstNameRequired,
          });
        } else if (!isIataNameValid(passenger.firstName)) {
          const normalized = normalizeIataName(passenger.firstName);
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('firstName'),
            message: normalized.length > 50 ? nameMax : nameInvalid,
          });
        }

        if (!passenger.dob) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('dob'),
            message: dobRequired,
          });
        } else if (!parseIsoDateParts(passenger.dob)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('dob'),
            message: dobInvalid,
          });
        } else {
          const ageResult = validatePassengerAgeForSegments(passenger.dob, passenger.type, [
            ...context.segmentDepartureDates,
          ]);
          if (!ageResult.valid) {
            if (ageResult.reason === 'AGE_MISMATCH') {
              const expectedType = ageResult.expectedType ?? passenger.type;
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: path('dob'),
                message: t('passengerForm.validation.ageMismatch', {
                  type: typeLabel(expectedType),
                  segment: (ageResult.invalidSegmentIndex ?? 0) + 1,
                }),
              });
            } else {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: path('dob'),
                message: dobInvalid,
              });
            }
          }
        }

        const nationality = passenger.nationality.trim().toUpperCase();
        if (!nationality) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('nationality'),
            message: nationalityRequired,
          });
        } else if (!/^[A-Z]{2}$/.test(nationality)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('nationality'),
            message: nationalityInvalid,
          });
        }

        const documentNumber = normalizeDocumentNumber(passenger.documentNumber);
        if (!documentNumber) {
          if (context.isInternational) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('documentNumber'),
              message: documentNumberRequired,
            });
          }
        } else if (!DOCUMENT_NUMBER_RE.test(documentNumber)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('documentNumber'),
            message: documentNumberInvalid,
          });
        } else if (seenDocuments.has(documentNumber)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: path('documentNumber'),
            message: documentNumberDuplicate,
          });
        } else {
          seenDocuments.add(documentNumber);
        }

        if (context.isInternational) {
          if (!passenger.passportExpiry) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('passportExpiry'),
              message: passportExpiryRequired,
            });
          } else if (!parseIsoDateParts(passenger.passportExpiry)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('passportExpiry'),
              message: passportExpiryInvalid,
            });
          } else {
            const passportResult = validatePassportExpiry({
              isInternational: true,
              documentNumber: documentNumber || 'PENDING',
              passportExpiry: passenger.passportExpiry,
              finalSegmentArrivalDate: context.finalSegmentArrivalDate,
            });
            if (!passportResult.valid) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: path('passportExpiry'),
                message:
                  passportResult.reason === 'EXPIRY_UNDER_6_MONTHS'
                    ? passportExpiryUnder6Months
                    : passportResult.reason === 'MISSING_PASSPORT_EXPIRY'
                      ? passportExpiryRequired
                      : passportExpiryInvalid,
              });
            }
          }
        }

        if (passenger.type === 'INF') {
          if (!passenger.accompanyingAdtTempId) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('accompanyingAdtTempId'),
              message: accompanyingAdultRequired,
            });
          } else if (!adultTempIds.has(passenger.accompanyingAdtTempId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('accompanyingAdtTempId'),
              message: accompanyingAdultInvalid,
            });
          } else if (assignedInfantAdults.has(passenger.accompanyingAdtTempId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: path('accompanyingAdtTempId'),
              message: accompanyingAdultDuplicate,
            });
          } else {
            assignedInfantAdults.add(passenger.accompanyingAdtTempId);
          }
        }
      });
    });
}
