import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  createMemberProfileSchema,
  createSavedPassengerSchema,
  derivePassengerType,
  formatDisplayDate,
} from './schemas';

const tMember = i18n.getFixedT('vi', 'member');

describe('member schemas & helpers (FE-18)', () => {
  it('validates profile fullName length and optional Vietnamese phone format', () => {
    const schema = createMemberProfileSchema(tMember);
    expect(schema.safeParse({ fullName: 'A', phone: '' }).success).toBe(false);
    expect(schema.safeParse({ fullName: '   ', phone: '' }).success).toBe(false);
    expect(schema.safeParse({ fullName: 'Nguyễn Văn An', phone: '0909 888 684' }).success).toBe(
      true,
    );
    expect(schema.safeParse({ fullName: 'Nguyễn Văn An', phone: '12345' }).success).toBe(false);
  });

  it('validates saved passenger IATA names, future DOB and passport expiry >= 6 months (BR-06/BR-07)', () => {
    const schema = createSavedPassengerSchema(tMember);
    const base = {
      title: 'MR' as const,
      lastName: 'NGUYEN',
      firstName: 'VAN AN',
      gender: 'MALE' as const,
      dob: '1995-08-15',
      nationality: 'VN',
      documentType: 'PASSPORT' as const,
      documentNumber: 'C9812345',
      passportExpiry: '2035-05-20',
      loyaltyCardNumber: '',
    };

    expect(schema.safeParse(base).success).toBe(true);

    const normalized = schema.safeParse({
      ...base,
      lastName: 'nguyễn',
      firstName: 'Văn An',
    });
    expect(normalized.success).toBe(true);

    expect(schema.safeParse({ ...base, lastName: '' }).success).toBe(false);
    expect(schema.safeParse({ ...base, dob: '2999-01-01' }).success).toBe(false);
    expect(schema.safeParse({ ...base, nationality: 'VNM' }).success).toBe(false);
    expect(schema.safeParse({ ...base, documentNumber: 'abc' }).success).toBe(false);
    expect(schema.safeParse({ ...base, passportExpiry: '2026-12-30' }).success).toBe(false);
  });

  it('derives passenger type by DOB and formats ISO dates for display', () => {
    const reference = '2026-12-17';
    expect(derivePassengerType('1995-08-15', reference)).toBe('ADT');
    expect(derivePassengerType('2020-03-10', reference)).toBe('CHD');
    expect(derivePassengerType('2025-12-17', reference)).toBe('INF');
    expect(derivePassengerType('2027-01-01', reference)).toBeNull();
    expect(derivePassengerType('', reference)).toBeNull();

    expect(formatDisplayDate('1995-08-15')).toBe('15/08/1995');
    expect(formatDisplayDate('2026-01-15T08:00:00Z')).toBe('15/01/2026');
    expect(formatDisplayDate(null)).toBe('');
  });
});
