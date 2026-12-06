import { describe, expect, it } from 'vitest';
import {
  addCalendarMonths,
  calcServerClockOffset,
  calculateAgeOnDate,
  getPassengerTypeForAge,
  getRemainingTtlSeconds,
  validatePassengerAgeForSegments,
  validatePassengerCounts,
  validatePassportExpiry,
} from './passengerRules';

describe('BR-01: Passenger age calculation per segment', () => {
  it('computes exact age on birthday boundary', () => {
    expect(calculateAgeOnDate('2014-08-15', '2026-08-14')).toBe(11);
    expect(calculateAgeOnDate('2014-08-15', '2026-08-15')).toBe(12);
    expect(getPassengerTypeForAge(11)).toBe('CHD');
    expect(getPassengerTypeForAge(12)).toBe('ADT');
    expect(getPassengerTypeForAge(1)).toBe('INF');
    expect(getPassengerTypeForAge(2)).toBe('CHD');
  });

  it('fails when a child turns 12 between outbound and return segments', () => {
    const result = validatePassengerAgeForSegments('2014-08-15', 'CHD', [
      '2026-08-10T08:00:00+07:00',
      '2026-08-15T14:00:00+07:00',
    ]);

    expect(result).toEqual({
      valid: false,
      invalidSegmentIndex: 1,
      ageAtInvalidSegment: 12,
      expectedType: 'ADT',
      reason: 'AGE_MISMATCH',
    });
  });

  it('fails when an infant turns 2 between outbound and return segments', () => {
    const result = validatePassengerAgeForSegments('2024-09-01', 'INF', [
      '2026-08-25',
      '2026-09-02',
    ]);

    expect(result).toEqual({
      valid: false,
      invalidSegmentIndex: 1,
      ageAtInvalidSegment: 2,
      expectedType: 'CHD',
      reason: 'AGE_MISMATCH',
    });
  });

  it('passes when passenger stays within declared category across all segments', () => {
    const result = validatePassengerAgeForSegments('2015-08-15', 'CHD', [
      '2026-08-10',
      '2026-08-20',
    ]);
    expect(result.valid).toBe(true);
  });

  it('rejects invalid calendar dates, future dob, and UTC Z timestamps', () => {
    expect(validatePassengerAgeForSegments('2026-02-30', 'ADT', ['2026-08-10'])).toMatchObject({
      valid: false,
      reason: 'INVALID_DATE',
    });
    expect(validatePassengerAgeForSegments('2027-01-01', 'INF', ['2026-08-10'])).toMatchObject({
      valid: false,
      reason: 'INVALID_DATE',
    });
    expect(
      validatePassengerAgeForSegments('2014-08-15', 'CHD', ['2026-08-15T22:00:00Z']),
    ).toMatchObject({
      valid: false,
      reason: 'INVALID_DATE',
    });
  });
});

describe('BR-02 & BR-03: Passenger count rules', () => {
  it('enforces 1 INF <= 1 ADT and ADT + CHD <= 9', () => {
    expect(validatePassengerCounts({ adult: 1, child: 0, infant: 1 })).toEqual({
      valid: true,
      reason: null,
    });
    expect(validatePassengerCounts({ adult: 1, child: 0, infant: 2 })).toEqual({
      valid: false,
      reason: 'INFANT_EXCEEDS_ADULT',
    });
    expect(validatePassengerCounts({ adult: 0, child: 1, infant: 0 })).toEqual({
      valid: false,
      reason: 'NO_ADULT',
    });
    expect(validatePassengerCounts({ adult: 5, child: 5, infant: 0 })).toEqual({
      valid: false,
      reason: 'MAX_PASSENGERS_EXCEEDED',
    });
    expect(validatePassengerCounts({ adult: 5, child: 4, infant: 3 })).toEqual({
      valid: true,
      reason: null,
    });
  });
});

describe('BR-07: International passport 6-month validity rule', () => {
  it('skips passport check for domestic itineraries', () => {
    expect(
      validatePassportExpiry({
        isInternational: false,
        passportExpiry: null,
        finalSegmentArrivalDate: '2026-08-15',
      }),
    ).toEqual({
      valid: true,
      minRequiredExpiry: null,
      reason: null,
    });
  });

  it('fails when passport expiry is 1 day short of 6 months after final segment arrival', () => {
    const result = validatePassportExpiry({
      isInternational: true,
      documentNumber: 'C1234567',
      passportExpiry: '2027-02-14',
      finalSegmentArrivalDate: '2026-08-15T22:00:00+07:00',
    });

    expect(result).toEqual({
      valid: false,
      minRequiredExpiry: '2027-02-15',
      reason: 'EXPIRY_UNDER_6_MONTHS',
    });
  });

  it('requires documentNumber and passportExpiry when isInternational is true', () => {
    expect(
      validatePassportExpiry({
        isInternational: true,
        passportExpiry: '2027-02-15',
        finalSegmentArrivalDate: '2026-08-15',
      }),
    ).toEqual({
      valid: false,
      minRequiredExpiry: '2027-02-15',
      reason: 'MISSING_DOCUMENT_NUMBER',
    });

    expect(
      validatePassportExpiry({
        isInternational: true,
        documentNumber: '   ',
        passportExpiry: '2027-02-15',
        finalSegmentArrivalDate: '2026-08-15',
      }),
    ).toEqual({
      valid: false,
      minRequiredExpiry: '2027-02-15',
      reason: 'MISSING_DOCUMENT_NUMBER',
    });

    expect(
      validatePassportExpiry({
        isInternational: true,
        documentNumber: 'C1234567',
        passportExpiry: null,
        finalSegmentArrivalDate: '2026-08-15',
      }),
    ).toEqual({
      valid: false,
      minRequiredExpiry: '2027-02-15',
      reason: 'MISSING_PASSPORT_EXPIRY',
    });
  });

  it('passes when passport expiry is exactly 6 months after final segment arrival', () => {
    const result = validatePassportExpiry({
      isInternational: true,
      documentNumber: 'C1234567',
      passportExpiry: '2027-02-15',
      finalSegmentArrivalDate: '2026-08-15',
    });

    expect(result).toEqual({
      valid: true,
      minRequiredExpiry: '2027-02-15',
      reason: null,
    });
  });

  it('clamps month-end dates when adding 6 calendar months', () => {
    expect(addCalendarMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(
      validatePassportExpiry({
        isInternational: true,
        documentNumber: 'C1234567',
        passportExpiry: '2027-02-27',
        finalSegmentArrivalDate: '2026-08-31',
      }).valid,
    ).toBe(false);
    expect(
      validatePassportExpiry({
        isInternational: true,
        documentNumber: 'C1234567',
        passportExpiry: '2027-02-28',
        finalSegmentArrivalDate: '2026-08-31',
      }).valid,
    ).toBe(true);
  });
});

describe('BR-08: calcServerClockOffset and TTL countdown', () => {
  it('computes clock offset and remaining TTL accurately despite client clock skew', () => {
    const serverNow = '2026-08-15T10:00:00.000Z';
    const clientSkewedNow = new Date('2026-08-15T09:55:00.000Z').getTime(); // 5 mins behind
    const offsetMs = calcServerClockOffset(serverNow, clientSkewedNow);

    expect(offsetMs).toBe(300_000);

    const expiresAt = '2026-08-15T10:15:00.000Z'; // 15 mins after serverNow
    const remaining = getRemainingTtlSeconds(expiresAt, offsetMs, clientSkewedNow);
    expect(remaining).toBe(900);

    // 16 minutes later on client clock -> expired -> 0
    const laterClient = clientSkewedNow + 960_000;
    expect(getRemainingTtlSeconds(expiresAt, offsetMs, laterClient)).toBe(0);
  });

  it('handles negative clock offset when client clock is ahead of server', () => {
    const serverNow = '2026-08-15T10:00:00.000Z';
    const clientAheadNow = new Date('2026-08-15T10:05:00.000Z').getTime(); // 5 mins ahead
    const offsetMs = calcServerClockOffset(serverNow, clientAheadNow);

    expect(offsetMs).toBe(-300_000);
    const expiresAt = '2026-08-15T10:15:00.000Z';
    expect(getRemainingTtlSeconds(expiresAt, offsetMs, clientAheadNow)).toBe(900);
  });
});
