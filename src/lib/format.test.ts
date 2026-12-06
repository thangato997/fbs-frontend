import { describe, expect, it } from 'vitest';
import { formatAirportTime, formatVnd, normalizeIataName } from './format';

describe('formatVnd', () => {
  it('formats integers with dot thousand separators and VND symbol', () => {
    expect(formatVnd(1850000)).toBe('1.850.000 ₫');
    expect(formatVnd(500)).toBe('500 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
  });

  it('rounds fractional amounts to nearest integer', () => {
    expect(formatVnd(1850000.6)).toBe('1.850.001 ₫');
    expect(formatVnd(1850000.4)).toBe('1.850.000 ₫');
    expect(formatVnd(-0.2)).toBe('0 ₫');
  });

  it('handles negative and non-finite numbers safely', () => {
    expect(formatVnd(-125000)).toBe('-125.000 ₫');
    expect(formatVnd(Number.NaN)).toBe('0 ₫');
    expect(formatVnd(Number.POSITIVE_INFINITY)).toBe('0 ₫');
  });
});

describe('formatAirportTime', () => {
  it('formats UTC timestamp in the target airport IANA timezone (BR-14)', () => {
    // 2026-08-15T01:30:00Z is 08:30 in Asia/Ho_Chi_Minh (GMT+7) and 10:30 in Asia/Tokyo (GMT+9)
    const sgn = formatAirportTime('2026-08-15T01:30:00Z', 'Asia/Ho_Chi_Minh');
    expect(sgn.formatted).toBe('08:30 · 15/08/2026 (GMT+7)');
    expect(sgn.time).toBe('08:30');
    expect(sgn.date).toBe('15/08/2026');
    expect(sgn.offset).toBe('GMT+7');
    expect(sgn.dayOffset).toBe(0);
    expect(sgn.dayBadge).toBeNull();

    const nrt = formatAirportTime('2026-08-15T01:30:00Z', 'Asia/Tokyo');
    expect(nrt.formatted).toBe('10:30 · 15/08/2026 (GMT+9)');
  });

  it('calculates +1 day / +1 ngày badge when arrival crosses midnight', () => {
    const depUtc = '2026-08-15T16:30:00Z'; // 23:30 15/08 in SGN (GMT+7)
    const arrUtc = '2026-08-15T22:45:00Z'; // 07:45 16/08 in NRT (GMT+9)

    const viResult = formatAirportTime(arrUtc, 'Asia/Tokyo', {
      departureIsoUtc: depUtc,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      locale: 'vi',
    });
    expect(viResult.formatted).toBe('07:45 · 16/08/2026 (GMT+9)');
    expect(viResult.dayOffset).toBe(1);
    expect(viResult.dayBadge).toBe('+1 ngày');

    const enResult = formatAirportTime(arrUtc, 'Asia/Tokyo', {
      departureIsoUtc: depUtc,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      locale: 'en',
    });
    expect(enResult.dayBadge).toBe('+1 day');
  });

  it('throws on invalid timestamp', () => {
    expect(() => formatAirportTime('not-a-date', 'Asia/Ho_Chi_Minh')).toThrow(RangeError);
  });
});

describe('normalizeIataName', () => {
  it('converts đ/Đ to d/D before NFD normalization and uppercases [A-Z ] (BR-06)', () => {
    expect(normalizeIataName('Đặng Thị Ánh')).toBe('DANG THI ANH');
    expect(normalizeIataName('Nguyễn Văn Đức')).toBe('NGUYEN VAN DUC');
    expect(normalizeIataName('đỗ thị phương')).toBe('DO THI PHUONG');
  });

  it('strips numbers, punctuation, converts separators to spaces, and collapses whitespace', () => {
    expect(normalizeIataName('  Trần   Minh Đức 123!@#  ')).toBe('TRAN MINH DUC');
    expect(normalizeIataName('Jean-Pierre')).toBe('JEAN PIERRE');
    expect(normalizeIataName("O'Connor")).toBe('OCONNOR');
    expect(normalizeIataName('')).toBe('');
  });
});
