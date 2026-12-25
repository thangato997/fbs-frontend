import type { TFunction } from 'i18next';
import { z } from 'zod';
import type {
  AdminVoucherItem,
  CreateVoucherRequest,
  UpdateVoucherRequest,
  VoucherDiscountType,
} from './types';

export const VOUCHER_DISCOUNT_TYPES: readonly VoucherDiscountType[] = ['FIXED', 'PERCENT'] as const;
export const VOUCHER_CODE_MAX_LENGTH = 40;
export const VOUCHER_PAGE_SIZE = 20;

export interface VoucherFormValues {
  code: string;
  discountType: VoucherDiscountType;
  discountValue: string;
  minOrderValue: string;
  maxDiscount: string;
  usageLimit: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export const EMPTY_VOUCHER_FORM: VoucherFormValues = {
  code: '',
  discountType: 'FIXED',
  discountValue: '',
  minOrderValue: '',
  maxDiscount: '',
  usageLimit: '',
  startDate: '',
  endDate: '',
  isActive: true,
};

function parseDateValue(value: string): Date | null {
  if (!value.trim()) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface VoucherFormSchemaOptions {
  minUsageLimit?: number;
}

export function createVoucherFormSchema(
  t: TFunction<'admin'>,
  options: VoucherFormSchemaOptions = {},
) {
  const minUsageLimit = Math.max(1, Math.floor(options.minUsageLimit ?? 1));
  return z
    .object({
      code: z.string(),
      discountType: z.enum(['FIXED', 'PERCENT']),
      discountValue: z.string(),
      minOrderValue: z.string(),
      maxDiscount: z.string(),
      usageLimit: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      isActive: z.boolean(),
    })
    .superRefine((values, ctx) => {
      const code = values.code.trim();
      if (!code) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['code'],
          message: t('vouchers.validation.codeRequired'),
        });
      } else if (code.length > VOUCHER_CODE_MAX_LENGTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['code'],
          message: t('vouchers.validation.codeMaxLength', { max: VOUCHER_CODE_MAX_LENGTH }),
        });
      } else if (/\s/.test(code)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['code'],
          message: t('vouchers.validation.codeNoSpaces'),
        });
      }

      const rawDiscount = values.discountValue.trim();
      if (!rawDiscount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['discountValue'],
          message: t('vouchers.validation.discountValueRequired'),
        });
      } else {
        const discountValue = Number(rawDiscount);
        if (!Number.isFinite(discountValue) || discountValue < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['discountValue'],
            message: t('vouchers.validation.discountValueMin'),
          });
        } else if (values.discountType === 'PERCENT' && discountValue > 100) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['discountValue'],
            message: t('vouchers.validation.percentMax'),
          });
        }
      }

      const rawMinOrder = values.minOrderValue.trim();
      if (rawMinOrder) {
        const minOrderValue = Number(rawMinOrder);
        if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['minOrderValue'],
            message: t('vouchers.validation.minOrderValueInvalid'),
          });
        }
      }

      const rawMaxDiscount = values.maxDiscount.trim();
      if (rawMaxDiscount) {
        const maxDiscount = Number(rawMaxDiscount);
        if (!Number.isFinite(maxDiscount) || maxDiscount < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['maxDiscount'],
            message: t('vouchers.validation.maxDiscountInvalid'),
          });
        }
      }

      const rawUsageLimit = values.usageLimit.trim();
      if (!rawUsageLimit) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['usageLimit'],
          message: t('vouchers.validation.usageLimitRequired'),
        });
      } else {
        const usageLimit = Number(rawUsageLimit);
        if (!Number.isInteger(usageLimit) || usageLimit < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['usageLimit'],
            message: t('vouchers.validation.usageLimitInvalid'),
          });
        } else if (usageLimit < minUsageLimit) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['usageLimit'],
            message: t('vouchers.validation.usageLimitBelowUsed', { used: minUsageLimit }),
          });
        }
      }

      const start = parseDateValue(values.startDate);
      if (!values.startDate.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startDate'],
          message: t('vouchers.validation.startDateRequired'),
        });
      } else if (!start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startDate'],
          message: t('vouchers.validation.startDateInvalid'),
        });
      }

      const end = parseDateValue(values.endDate);
      if (!values.endDate.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: t('vouchers.validation.endDateRequired'),
        });
      } else if (!end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: t('vouchers.validation.endDateInvalid'),
        });
      }

      if (start && end && end.getTime() <= start.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: t('vouchers.validation.endDateAfterStart'),
        });
      }
    });
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

/** Converts an ISO timestamp to the local value accepted by `<input type="datetime-local">`. */
export function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}T${padTwo(
    date.getHours(),
  )}:${padTwo(date.getMinutes())}`;
}

/** Formats an ISO timestamp as `HH:mm · DD/MM/YYYY` in the admin's local timezone. */
export function formatVoucherDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${padTwo(date.getHours())}:${padTwo(date.getMinutes())} · ${padTwo(
    date.getDate(),
  )}/${padTwo(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function toVoucherFormValues(voucher: AdminVoucherItem): VoucherFormValues {
  return {
    code: voucher.code,
    discountType: voucher.discountType,
    discountValue: String(voucher.discountValue),
    minOrderValue: String(voucher.minOrderValue),
    maxDiscount: voucher.maxDiscount == null ? '' : String(voucher.maxDiscount),
    usageLimit: String(voucher.usageLimit),
    startDate: toDateTimeLocalValue(voucher.startDate),
    endDate: toDateTimeLocalValue(voucher.endDate),
    isActive: voucher.isActive,
  };
}

export function toCreateVoucherPayload(values: VoucherFormValues): CreateVoucherRequest {
  const minOrderValue = values.minOrderValue.trim();
  const maxDiscount = values.maxDiscount.trim();

  return {
    code: values.code.trim(),
    discountType: values.discountType,
    discountValue: Number(values.discountValue.trim()),
    minOrderValue: minOrderValue === '' ? 0 : Number(minOrderValue),
    maxDiscount: maxDiscount === '' ? null : Number(maxDiscount),
    usageLimit: Number(values.usageLimit.trim()),
    startDate: new Date(values.startDate).toISOString(),
    endDate: new Date(values.endDate).toISOString(),
    isActive: values.isActive,
  };
}

export function toUpdateVoucherPayload(
  values: VoucherFormValues,
  originalVoucher?: AdminVoucherItem,
): UpdateVoucherRequest {
  const payload = toCreateVoucherPayload(values);
  const updatePayload: UpdateVoucherRequest = {
    discountType: payload.discountType,
    discountValue: payload.discountValue,
    minOrderValue: payload.minOrderValue,
    maxDiscount: payload.maxDiscount,
    usageLimit: payload.usageLimit,
    startDate: payload.startDate,
    endDate: payload.endDate,
    isActive: payload.isActive,
  };

  if (!originalVoucher) {
    return updatePayload;
  }

  // Preserve original second-precision ISO timestamps when the minute-level
  // datetime-local inputs were not changed by the admin.
  if (values.startDate === toDateTimeLocalValue(originalVoucher.startDate)) {
    updatePayload.startDate = originalVoucher.startDate;
  }
  if (values.endDate === toDateTimeLocalValue(originalVoucher.endDate)) {
    updatePayload.endDate = originalVoucher.endDate;
  }
  return updatePayload;
}
