import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  clearFlightDraft,
  createDefaultFlightFormValues,
  createFlightScheduleFormSchema,
  createUniqueAllocationRow,
  createUpdateFlightStatusSchema,
  FLIGHT_DRAFT_STORAGE_KEY,
  loadFlightDraft,
  localDateTimeInTimeZoneToUtcIso,
  saveFlightDraft,
  sumAllocatedSeats,
  toCreateFlightPayload,
  toUpdateFlightStatusFormValues,
  toUpdateFlightStatusPayload,
  type CreateFlightFormValues,
  type UpdateFlightStatusFormValues,
} from './flightSchemas';
import type { AdminFlightItem } from './types';

const tAdmin = i18n.getFixedT('vi', 'admin');

function makeValidValues(overrides: Partial<CreateFlightFormValues> = {}): CreateFlightFormValues {
  return {
    flightNumber: 'vn 216',
    airlineId: '1',
    aircraftId: '10',
    departureAirportId: '1',
    arrivalAirportId: '2',
    departureTerminal: 'T1',
    arrivalTerminal: 'T1',
    departureTime: '2026-12-30T08:00',
    arrivalTime: '2026-12-30T10:10',
    recurrenceDays: [5, 1, 3],
    recurrenceEndDate: '2027-01-10',
    fareClassAllocations: [
      {
        cabinClass: 'BUSINESS',
        classCode: 'business_flex',
        fareFamilyName: 'Business Flex',
        baseFare: '3500000',
        taxAmount: '250000',
        surcharge: '300000',
        seatsCapacity: '16',
      },
      {
        cabinClass: 'ECONOMY',
        classCode: 'eco_standard',
        fareFamilyName: 'Eco Standard',
        baseFare: '1450000',
        taxAmount: '150000',
        surcharge: '200000',
        seatsCapacity: '168',
      },
    ],
    ...overrides,
  };
}

describe('admin flight schemas & timezone helpers (FE-24)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('converts local airport datetime to UTC ISO accurately across timezones including DST', () => {
    expect(localDateTimeInTimeZoneToUtcIso('2026-12-30T08:00', 'Asia/Ho_Chi_Minh')).toBe(
      '2026-12-30T01:00:00.000Z',
    );
    expect(localDateTimeInTimeZoneToUtcIso('2026-12-30T10:00', 'Asia/Tokyo')).toBe(
      '2026-12-30T01:00:00.000Z',
    );
    // America/New_York winter (EST, UTC-5) vs summer (EDT, UTC-4)
    expect(localDateTimeInTimeZoneToUtcIso('2026-01-15T10:00', 'America/New_York')).toBe(
      '2026-01-15T15:00:00.000Z',
    );
    expect(localDateTimeInTimeZoneToUtcIso('2026-07-15T10:00', 'America/New_York')).toBe(
      '2026-07-15T14:00:00.000Z',
    );
    expect(localDateTimeInTimeZoneToUtcIso('2026-02-30T10:00', 'Asia/Ho_Chi_Minh')).toBeNull();
  });

  it('accepts a valid recurring flight and converts payload with sorted days and UTC times', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 184,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    const values = makeValidValues();
    const parsed = schema.safeParse(values);
    expect(parsed.success).toBe(true);

    const payload = toCreateFlightPayload(values, {
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    expect(payload.flightNumber).toBe('VN 216');
    expect(payload.departureTime).toBe('2026-12-30T01:00:00.000Z');
    expect(payload.arrivalTime).toBe('2026-12-30T03:10:00.000Z');
    expect(payload.recurrenceDays).toEqual([1, 3, 5]);
    expect(payload.fareClassAllocations[0]?.classCode).toBe('BUSINESS_FLEX');
    expect(sumAllocatedSeats(values.fareClassAllocations)).toBe(184);
  });

  it('rejects same departure and arrival airports', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 184,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    const result = schema.safeParse(makeValidValues({ arrivalAirportId: '1' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toContain(
        'Sân bay đi và sân bay đến phải khác nhau.',
      );
    }
  });

  it('rejects arrival <= departure + 30 minutes across airport timezones', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 184,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Tokyo',
    });
    // 08:00 GMT+7 = 01:00 UTC; 10:30 GMT+9 = 01:30 UTC (exactly 30 min -> invalid)
    const result = schema.safeParse(
      makeValidValues({
        departureTime: '2026-12-30T08:00',
        arrivalTime: '2026-12-30T10:30',
      }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toContain(
        'Giờ hạ cánh (quy đổi UTC) phải sau giờ khởi hành hơn 30 phút.',
      );
    }
  });

  it('rejects total allocated seats exceeding aircraft capacity', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 180,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    const result = schema.safeParse(makeValidValues());
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toContain(
        'Tổng số ghế phân bổ (184) vượt quá sức chứa tàu bay (180 ghế). Vui lòng giảm số ghế để lưu.',
      );
    }
  });

  it('allows single flight without recurrence end date and rejects recurrenceEndDate before departure', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 184,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    expect(
      schema.safeParse(makeValidValues({ recurrenceDays: [], recurrenceEndDate: '' })).success,
    ).toBe(true);

    const invalidEnd = schema.safeParse(
      makeValidValues({ recurrenceDays: [1], recurrenceEndDate: '2026-12-29' }),
    );
    expect(invalidEnd.success).toBe(false);
  });

  it('validates update flight status form and resets delayMinutes when ON_TIME or CANCELLED', () => {
    const schema = createUpdateFlightStatusSchema(tAdmin);
    const invalidDelay: UpdateFlightStatusFormValues = {
      status: 'DELAYED',
      delayMinutes: '0',
      newDepartureTime: '',
      newArrivalTime: '',
      reason: '',
    };
    expect(schema.safeParse(invalidDelay).success).toBe(false);

    const validCancelled: UpdateFlightStatusFormValues = {
      status: 'CANCELLED',
      delayMinutes: '270',
      newDepartureTime: '2026-12-30T12:00',
      newArrivalTime: '2026-12-30T14:00',
      reason: '  Weather issue  ',
    };
    expect(schema.safeParse(validCancelled).success).toBe(true);
    const payload = toUpdateFlightStatusPayload(validCancelled);
    expect(payload.delayMinutes).toBe(0);
    expect(payload.newDepartureTime).toBeNull();
    expect(payload.reason).toBe('Weather issue');

    const mockFlight: AdminFlightItem = {
      id: 1,
      flightNumber: 'VN 214',
      airlineCode: 'VN',
      airlineName: 'Vietnam Airlines',
      origin: 'SGN',
      destination: 'HAN',
      departureTimeLocal: '07:00',
      arrivalTimeLocal: '09:10',
      aircraftModel: 'Airbus A321',
      seatCapacity: 184,
      status: 'DELAYED',
      delayMinutes: 270,
      fareClasses: [],
    };
    expect(toUpdateFlightStatusFormValues(mockFlight)).toMatchObject({
      status: 'DELAYED',
      delayMinutes: '270',
    });
  });

  it('rejects duplicate class codes (case-insensitive) and generates unique codes for added rows', () => {
    const schema = createFlightScheduleFormSchema(tAdmin, {
      aircraftCapacity: 300,
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Ho_Chi_Minh',
    });
    const values = makeValidValues();
    values.fareClassAllocations.push({
      ...values.fareClassAllocations[1]!,
      classCode: '  ECO_STANDARD ',
    });
    const result = schema.safeParse(values);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toContain(
        'Mã hạng vé bị trùng lặp. Mỗi hạng vé cần một mã duy nhất.',
      );
    }

    const nextRow = createUniqueAllocationRow(['BUSINESS_FLEX', 'ECO_STANDARD'], 'ECONOMY');
    expect(nextRow.classCode).toBe('ECO_FLEX');
    const anotherRow = createUniqueAllocationRow(
      ['BUSINESS_FLEX', 'ECO_STANDARD', 'ECO_FLEX', 'ECO_LITE', 'ECO_PLUS'],
      'ECONOMY',
    );
    expect(anotherRow.classCode).toBe('ECONOMY_6');
  });

  it('converts update status timestamps using airport IANA timezones (BR-14)', () => {
    const delayedValues: UpdateFlightStatusFormValues = {
      status: 'DELAYED',
      delayMinutes: '90',
      newDepartureTime: '2026-12-30T10:00',
      newArrivalTime: '2026-12-30T15:30',
      reason: 'ATC slot delay',
    };
    const schema = createUpdateFlightStatusSchema(tAdmin, {
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Tokyo',
    });
    expect(schema.safeParse(delayedValues).success).toBe(true);
    const payload = toUpdateFlightStatusPayload(delayedValues, {
      departureTimeZone: 'Asia/Ho_Chi_Minh',
      arrivalTimeZone: 'Asia/Tokyo',
    });
    expect(payload.newDepartureTime).toBe('2026-12-30T03:00:00.000Z');
    expect(payload.newArrivalTime).toBe('2026-12-30T06:30:00.000Z');
  });

  it('persists, loads, sanitizes malformed entries, and clears flight form drafts in sessionStorage', () => {
    const draft = createDefaultFlightFormValues({ airlineId: '1', aircraftId: '10' });
    draft.flightNumber = 'QH 999';
    saveFlightDraft(draft);
    expect(loadFlightDraft()?.flightNumber).toBe('QH 999');

    // Malformed draft should be sanitized without throwing
    window.sessionStorage.setItem(
      FLIGHT_DRAFT_STORAGE_KEY,
      JSON.stringify({
        flightNumber: 12345,
        recurrenceDays: [1, 'bad', 9, 5],
        fareClassAllocations: [null, { cabinClass: 'INVALID', classCode: 'TEST_CODE' }],
      }),
    );
    const sanitized = loadFlightDraft();
    expect(sanitized?.flightNumber).toBeUndefined();
    expect(sanitized?.recurrenceDays).toEqual([1, 5]);
    expect(sanitized?.fareClassAllocations).toEqual([
      {
        cabinClass: 'ECONOMY',
        classCode: 'TEST_CODE',
        fareFamilyName: '',
        baseFare: '0',
        taxAmount: '0',
        surcharge: '0',
        seatsCapacity: '1',
      },
    ]);

    clearFlightDraft();
    expect(loadFlightDraft()).toBeNull();
  });
});
