import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  createVoucherFormSchema,
  EMPTY_VOUCHER_FORM,
  formatVoucherDateTime,
  toCreateVoucherPayload,
  toDateTimeLocalValue,
  toUpdateVoucherPayload,
  toVoucherFormValues,
  type VoucherFormValues,
} from './schemas';
import type { AdminVoucherItem } from './types';

const tAdmin = i18n.getFixedT('vi', 'admin');

const baseFormValues: VoucherFormValues = {
  code: 'TEST100',
  discountType: 'FIXED',
  discountValue: '100000',
  minOrderValue: '0',
  maxDiscount: '',
  usageLimit: '10',
  startDate: '2026-12-01T08:30',
  endDate: '2026-12-31T23:59',
  isActive: true,
};

function getIssueMessages(values: VoucherFormValues): string[] {
  const result = createVoucherFormSchema(tAdmin).safeParse(values);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.message);
}

describe('admin voucher schemas & helpers (FE-28)', () => {
  it('accepts a valid voucher and converts form values into a typed create payload', () => {
    const schema = createVoucherFormSchema(tAdmin);
    const parsed = schema.safeParse(baseFormValues);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const payload = toCreateVoucherPayload(parsed.data);
    expect(payload).toMatchObject({
      code: 'TEST100',
      discountType: 'FIXED',
      discountValue: 100000,
      minOrderValue: 0,
      maxDiscount: null,
      usageLimit: 10,
      isActive: true,
    });
    expect(payload.startDate).toBe(new Date('2026-12-01T08:30').toISOString());
    expect(payload.endDate).toBe(new Date('2026-12-31T23:59').toISOString());
  });

  it('allows optional minOrderValue/maxDiscount to be omitted or filled', () => {
    const schema = createVoucherFormSchema(tAdmin);
    const parsed = schema.safeParse({
      ...baseFormValues,
      discountType: 'PERCENT',
      discountValue: '100',
      minOrderValue: '1500000',
      maxDiscount: '500000',
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const payload = toCreateVoucherPayload(parsed.data);
    expect(payload).toMatchObject({
      discountType: 'PERCENT',
      discountValue: 100,
      minOrderValue: 1500000,
      maxDiscount: 500000,
    });

    const withEmptyOptional = toCreateVoucherPayload({
      ...EMPTY_VOUCHER_FORM,
      ...baseFormValues,
      minOrderValue: '  ',
      maxDiscount: '  ',
    });
    expect(withEmptyOptional.minOrderValue).toBe(0);
    expect(withEmptyOptional.maxDiscount).toBeNull();
  });

  it('rejects invalid code, discount value, usage limit and optional amounts', () => {
    expect(getIssueMessages({ ...baseFormValues, code: '   ' })).toContain(
      'Vui lòng nhập mã voucher.',
    );
    expect(getIssueMessages({ ...baseFormValues, code: 'A'.repeat(41) })).toContain(
      'Mã voucher tối đa 40 ký tự.',
    );
    expect(getIssueMessages({ ...baseFormValues, discountValue: '' })).toContain(
      'Vui lòng nhập giá trị giảm.',
    );
    expect(getIssueMessages({ ...baseFormValues, discountValue: '0' })).toContain(
      'Giá trị giảm phải lớn hơn hoặc bằng 1.',
    );
    expect(getIssueMessages({ ...baseFormValues, usageLimit: '' })).toContain(
      'Vui lòng nhập giới hạn lượt sử dụng.',
    );
    expect(getIssueMessages({ ...baseFormValues, usageLimit: '0' })).toContain(
      'Giới hạn lượt sử dụng phải là số nguyên lớn hơn hoặc bằng 1.',
    );
    expect(getIssueMessages({ ...baseFormValues, usageLimit: '1.5' })).toContain(
      'Giới hạn lượt sử dụng phải là số nguyên lớn hơn hoặc bằng 1.',
    );
    expect(getIssueMessages({ ...baseFormValues, minOrderValue: '-1' })).toContain(
      'Giá trị đơn tối thiểu phải lớn hơn hoặc bằng 0.',
    );
    expect(getIssueMessages({ ...baseFormValues, maxDiscount: '-1000' })).toContain(
      'Giảm tối đa phải lớn hơn hoặc bằng 0.',
    );
  });

  it('enforces PERCENT <= 100 and endDate strictly after startDate', () => {
    expect(
      getIssueMessages({
        ...baseFormValues,
        discountType: 'PERCENT',
        discountValue: '100',
      }),
    ).not.toContain('Voucher giảm theo phần trăm không được vượt quá 100%.');

    expect(
      getIssueMessages({
        ...baseFormValues,
        discountType: 'PERCENT',
        discountValue: '101',
      }),
    ).toContain('Voucher giảm theo phần trăm không được vượt quá 100%.');

    expect(
      getIssueMessages({
        ...baseFormValues,
        startDate: '2026-12-31T23:59',
        endDate: '2026-12-31T23:59',
      }),
    ).toContain('Ngày kết thúc phải sau ngày bắt đầu.');

    expect(
      getIssueMessages({
        ...baseFormValues,
        startDate: '2026-12-31T23:59',
        endDate: '2026-12-01T00:00',
      }),
    ).toContain('Ngày kết thúc phải sau ngày bắt đầu.');

    expect(getIssueMessages({ ...baseFormValues, startDate: '' })).toContain(
      'Vui lòng chọn ngày bắt đầu.',
    );
    expect(getIssueMessages({ ...baseFormValues, endDate: '' })).toContain(
      'Vui lòng chọn ngày kết thúc.',
    );
  });

  it('omits code from update payloads and converts API timestamps to/from local form values', () => {
    const updatePayload = toUpdateVoucherPayload(baseFormValues);
    expect(updatePayload).not.toHaveProperty('code');
    expect(updatePayload).toMatchObject({
      discountType: 'FIXED',
      discountValue: 100000,
      usageLimit: 10,
      isActive: true,
    });

    const startDate = new Date(2026, 11, 1, 8, 30);
    const endDate = new Date(2026, 11, 31, 23, 59);
    const voucher: AdminVoucherItem = {
      id: 42,
      code: 'TEST100',
      discountType: 'FIXED',
      discountValue: 100000,
      minOrderValue: 500000,
      maxDiscount: null,
      usageLimit: 10,
      usedCount: 3,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      isActive: false,
    };

    expect(toDateTimeLocalValue(voucher.startDate)).toBe('2026-12-01T08:30');
    expect(formatVoucherDateTime(voucher.startDate)).toBe('08:30 01/12/2026');
    expect(toDateTimeLocalValue('invalid-date')).toBe('');
    expect(formatVoucherDateTime('invalid-date')).toBe('invalid-date');
    expect(toVoucherFormValues(voucher)).toEqual({
      code: 'TEST100',
      discountType: 'FIXED',
      discountValue: '100000',
      minOrderValue: '500000',
      maxDiscount: '',
      usageLimit: '10',
      startDate: '2026-12-01T08:30',
      endDate: '2026-12-31T23:59',
      isActive: false,
    });
  });
});
