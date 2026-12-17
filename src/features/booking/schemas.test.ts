import type { TFunction } from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  buildPassengerSlots,
  createPassengerInfoSchema,
  normalizeDocumentNumber,
  normalizeIataNameLive,
  toBookingPassengers,
  type PassengerFormValues,
  type PassengerInfoFormValues,
} from './schemas';

let t: TFunction<'booking'>;

beforeAll(async () => {
  await i18n.changeLanguage('vi');
  t = i18n.getFixedT('vi', 'booking') as TFunction<'booking'>;
});

const segmentDates = ['2026-08-10T08:00:00+07:00', '2026-08-15T14:00:00+07:00'];
const finalArrivalDate = '2026-08-15T22:00:00+07:00'; // min passport expiry: 2027-02-15

function makePassenger(overrides: Partial<PassengerFormValues> = {}): PassengerFormValues {
  return {
    tempId: 'pax_1',
    type: 'ADT',
    title: 'MR',
    lastName: 'NGUYEN',
    firstName: 'VAN AN',
    dob: '1995-08-15',
    nationality: 'VN',
    documentNumber: 'C1234567',
    passportExpiry: '2027-02-15',
    accompanyingAdtTempId: '',
    saveToProfile: false,
    ...overrides,
  };
}

function makeValues(overrides: Partial<PassengerInfoFormValues> = {}): PassengerInfoFormValues {
  return {
    contact: {
      fullName: 'Nguyễn Văn An',
      email: 'an.nguyen@email.com',
      phone: '0909 888 684',
    },
    passengers: [makePassenger()],
    ...overrides,
  };
}

function createSchema(options?: { isInternational?: boolean }) {
  return createPassengerInfoSchema(t, {
    isInternational: options?.isInternational ?? true,
    segmentDepartureDates: segmentDates,
    finalSegmentArrivalDate: finalArrivalDate,
  });
}

describe('FE-11 passenger form schema', () => {
  it('accepts a valid international passenger with passport expiry exactly 6 months after final arrival', () => {
    const result = createSchema().safeParse(makeValues());
    expect(result.success).toBe(true);
  });

  it('blocks submit with the BR-07 message when passport expiry is 1 day short of 6 months', () => {
    const result = createSchema().safeParse(
      makeValues({
        passengers: [makePassenger({ passportExpiry: '2027-02-14' })],
      }),
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(
        (item) => item.path.join('.') === 'passengers.0.passportExpiry',
      );
      expect(issue?.message).toBe(
        'Hộ chiếu phải còn hạn tối thiểu 6 tháng tính từ ngày kết thúc hành trình.',
      );
    }
  });

  it('requires passport number and expiry for international flights', () => {
    const missingDoc = createSchema().safeParse(
      makeValues({ passengers: [makePassenger({ documentNumber: '' })] }),
    );
    expect(missingDoc.success).toBe(false);

    const missingExpiry = createSchema().safeParse(
      makeValues({ passengers: [makePassenger({ passportExpiry: '' })] }),
    );
    expect(missingExpiry.success).toBe(false);
  });

  it('does not require CCCD for CHD/INF on domestic flights and skips passport expiry', () => {
    const result = createSchema({ isInternational: false }).safeParse(
      makeValues({
        passengers: [
          makePassenger({ tempId: 'pax_1', type: 'ADT', documentNumber: '' }),
          makePassenger({
            tempId: 'pax_2',
            type: 'CHD',
            title: 'MSTR',
            dob: '2016-09-01',
            documentNumber: '',
            passportExpiry: '',
          }),
          makePassenger({
            tempId: 'pax_3',
            type: 'INF',
            title: 'MISS',
            dob: '2025-09-01',
            documentNumber: '',
            passportExpiry: '',
            accompanyingAdtTempId: 'pax_1',
          }),
        ],
      }),
    );

    expect(result.success).toBe(true);
  });

  it('rejects duplicate document numbers across passengers', () => {
    const result = createSchema().safeParse(
      makeValues({
        passengers: [
          makePassenger({ tempId: 'pax_1', documentNumber: 'c1234567' }),
          makePassenger({
            tempId: 'pax_2',
            type: 'CHD',
            title: 'MISS',
            dob: '2016-09-01',
            documentNumber: 'C1234567',
          }),
        ],
      }),
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) =>
            issue.path.join('.') === 'passengers.1.documentNumber' &&
            issue.message.includes('cùng đơn'),
        ),
      ).toBe(true);
    }
  });

  it('validates BR-01 age across each segment departure date', () => {
    // CHD turns 12 on 2026-08-15 -> day 2 of itinerary is invalid for CHD.
    const result = createSchema({ isInternational: false }).safeParse(
      makeValues({
        passengers: [
          makePassenger({ tempId: 'pax_1', type: 'ADT', documentNumber: '', passportExpiry: '' }),
          makePassenger({
            tempId: 'pax_2',
            type: 'CHD',
            title: 'MSTR',
            dob: '2014-08-15',
            documentNumber: '',
            passportExpiry: '',
          }),
        ],
      }),
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((item) => item.path.join('.') === 'passengers.1.dob');
      expect(issue?.message).toContain('Người lớn (ADT ≥ 12 tuổi)');
      expect(issue?.message).toContain('chặng 2');
    }
  });

  it('requires each INF to select an adult and blocks 1 adult accompanying 2 infants (BR-02)', () => {
    const schema = createSchema({ isInternational: false });
    const basePassengers = [
      makePassenger({ tempId: 'pax_1', type: 'ADT', documentNumber: '', passportExpiry: '' }),
      makePassenger({
        tempId: 'pax_2',
        type: 'INF',
        title: 'MISS',
        dob: '2025-09-01',
        documentNumber: '',
        passportExpiry: '',
        accompanyingAdtTempId: '',
      }),
    ];

    const missingAdult = schema.safeParse(makeValues({ passengers: basePassengers }));
    expect(missingAdult.success).toBe(false);

    const duplicateAdult = schema.safeParse(
      makeValues({
        passengers: [
          makePassenger({
            tempId: 'pax_1',
            type: 'ADT',
            documentNumber: '',
            passportExpiry: '',
          }),
          makePassenger({
            tempId: 'pax_2',
            type: 'INF',
            title: 'MISS',
            dob: '2025-09-01',
            documentNumber: '',
            passportExpiry: '',
            accompanyingAdtTempId: 'pax_1',
          }),
          makePassenger({
            tempId: 'pax_3',
            type: 'INF',
            title: 'MSTR',
            dob: '2025-10-01',
            documentNumber: '',
            passportExpiry: '',
            accompanyingAdtTempId: 'pax_1',
          }),
        ],
      }),
    );
    expect(duplicateAdult.success).toBe(false);
    if (!duplicateAdult.success) {
      expect(duplicateAdult.error.issues.some((issue) => issue.message.includes('1 em bé'))).toBe(
        true,
      );
    }
  });

  it('validates contact fields (Vietnamese full name, RFC email, VN phone)', () => {
    const schema = createSchema({ isInternational: false });
    const invalidEmail = schema.safeParse(
      makeValues({
        contact: { fullName: 'Nguyễn Văn An', email: 'not-an-email', phone: '0909888684' },
      }),
    );
    expect(invalidEmail.success).toBe(false);

    const invalidPhone = schema.safeParse(
      makeValues({
        contact: { fullName: 'Nguyễn Văn An', email: 'an@email.com', phone: '0123456789' },
      }),
    );
    expect(invalidPhone.success).toBe(false);

    const invalidName = schema.safeParse(
      makeValues({
        contact: { fullName: 'Nguyễn 123', email: 'an@email.com', phone: '0909888684' },
      }),
    );
    expect(invalidName.success).toBe(false);
  });
});

describe('FE-11 normalization, draft slots and payload mapping', () => {
  it('normalizes accented Vietnamese names live and in payload mapping (BR-06)', () => {
    expect(normalizeIataNameLive('Đặng')).toBe('DANG');
    expect(normalizeIataNameLive('Văn An')).toBe('VAN AN');
    expect(normalizeIataNameLive('đỗ thị')).toBe('DO THI');

    const mapped = toBookingPassengers(
      [
        makePassenger({
          lastName: 'Đặng',
          firstName: 'Văn An',
          documentNumber: 'c1234 567',
          passportExpiry: '2027-02-15',
        }),
      ],
      true,
    );
    expect(mapped[0]).toMatchObject({
      lastName: 'DANG',
      firstName: 'VAN AN',
      documentNumber: 'C1234567',
      passportExpiry: '2027-02-15',
    });
  });

  it('normalizes document numbers to uppercase alphanumeric max 20 chars', () => {
    expect(normalizeDocumentNumber('c1-23 4567abc')).toBe('C1234567ABC');
    expect(normalizeDocumentNumber('a'.repeat(30))).toHaveLength(20);
  });

  it('builds passenger cards dynamically from ADT/CHD/INF counts and restores drafts', () => {
    const stored = [
      {
        tempId: 'pax_1',
        type: 'ADT' as const,
        title: 'MS' as const,
        lastName: 'DANG',
        firstName: 'VAN AN',
        dob: '1995-08-15',
        nationality: 'VN',
        documentNumber: null,
        passportExpiry: null,
        accompanyingAdtTempId: null,
        saveToProfile: true,
      },
    ];

    const slots = buildPassengerSlots({ adult: 1, child: 1, infant: 1 }, stored);
    expect(slots.map((slot) => slot.type)).toEqual(['ADT', 'CHD', 'INF']);
    expect(slots[0]).toMatchObject({
      tempId: 'pax_1',
      title: 'MS',
      lastName: 'DANG',
      saveToProfile: true,
    });
    expect(slots[1]).toMatchObject({ tempId: 'pax_2', title: 'MSTR', nationality: 'VN' });
    expect(slots[2]).toMatchObject({ tempId: 'pax_3', title: 'MSTR', nationality: 'VN' });
  });
});
