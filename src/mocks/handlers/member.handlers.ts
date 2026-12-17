import type { HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import { addCalendarMonths, calculateAgeOnDate, getPassengerTypeForAge } from '@/lib/passengerRules';
import { createMockMeta, mockPageMeta, mockUserSummary, openapiHttp } from '../http';

type MemberProfileData = components['schemas']['MemberProfileData'];
type SavedPassengerItem = components['schemas']['SavedPassengerItem'];
type MemberBookingItem = components['schemas']['MemberBookingItem'];
type MemberBookingTab = 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

const INITIAL_MEMBER_PROFILE: MemberProfileData = {
  id: mockUserSummary.id,
  email: mockUserSummary.email,
  phone: mockUserSummary.phone,
  fullName: mockUserSummary.fullName,
  role: mockUserSummary.role,
  status: mockUserSummary.status,
  loyaltyTier: 'Hạng Vàng',
  loyaltyPoints: mockUserSummary.loyaltyPoints,
  activePriceAlertsCount: 2,
  availableVouchersCount: 3,
  createdAt: '2026-01-15T08:00:00Z',
};

const INITIAL_SAVED_PASSENGERS: SavedPassengerItem[] = [
  {
    id: 501,
    title: 'MR',
    lastName: 'NGUYEN',
    firstName: 'VAN AN',
    fullNameIata: 'NGUYEN VAN AN',
    passengerType: 'ADT',
    gender: 'MALE',
    dob: '1995-08-15',
    nationality: 'VN',
    documentType: 'PASSPORT',
    documentNumber: 'C9812345',
    passportExpiry: '2031-05-20',
    isPassportValid6Months: true,
    loyaltyCardNumber: 'VN90123456',
  },
  {
    id: 502,
    title: 'MRS',
    lastName: 'TRAN',
    firstName: 'THI BINH',
    fullNameIata: 'TRAN THI BINH',
    passengerType: 'ADT',
    gender: 'FEMALE',
    dob: '1996-11-22',
    nationality: 'VN',
    documentType: 'PASSPORT',
    documentNumber: 'C9854321',
    passportExpiry: '2030-08-14',
    isPassportValid6Months: true,
    loyaltyCardNumber: null,
  },
  {
    id: 503,
    title: 'MSTR',
    lastName: 'NGUYEN',
    firstName: 'GIA BAO',
    fullNameIata: 'NGUYEN GIA BAO',
    passengerType: 'CHD',
    gender: 'MALE',
    dob: '2020-03-10',
    nationality: 'VN',
    documentType: 'BIRTH_CERT',
    documentNumber: null,
    passportExpiry: '2029-03-10',
    isPassportValid6Months: true,
    loyaltyCardNumber: null,
  },
];

let mockMemberProfile: MemberProfileData = { ...INITIAL_MEMBER_PROFILE };
let mockSavedPassengers: SavedPassengerItem[] = INITIAL_SAVED_PASSENGERS.map((item) => ({ ...item }));
let nextPassengerId = 504;

export function resetMemberMockState(): void {
  mockMemberProfile = { ...INITIAL_MEMBER_PROFILE };
  mockSavedPassengers = INITIAL_SAVED_PASSENGERS.map((item) => ({ ...item }));
  nextPassengerId = 504;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function derivePassengerType(dob: string): SavedPassengerItem['passengerType'] {
  try {
    const age = calculateAgeOnDate(dob, getTodayIsoDate());
    return getPassengerTypeForAge(age);
  } catch {
    return 'ADT';
  }
}

function isPassportValid6Months(expiry: string | null | undefined): boolean | null {
  if (!expiry) return null;
  const minRequired = addCalendarMonths(getTodayIsoDate(), 6);
  return minRequired ? expiry >= minRequired : null;
}

function buildMockBookings(): {
  tabCounts: Record<MemberBookingTab, number>;
  items: Record<MemberBookingTab, MemberBookingItem[]>;
} {
  const upcoming: MemberBookingItem[] = [
    {
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      statusLabel: 'Đã xuất vé',
      routeSummary: 'SGN → HAN',
      flightNumber: 'VN 214',
      airlineCode: 'VN',
      departureLocal: '07:00',
      departureDateLabel: '10/12/2026',
      departureTimeUtc: '2026-12-10T00:00:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 2265000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: ['MANAGE_BOOKING', 'DOWNLOAD_ETICKET'],
    },
    {
      bookingId: 90013,
      pnrCode: 'SV3N8M',
      status: 'PENDING_PAYMENT',
      statusLabel: 'Chờ thanh toán',
      routeSummary: 'HAN → DAD',
      flightNumber: 'VJ 511',
      airlineCode: 'VJ',
      departureLocal: '14:20',
      departureDateLabel: '22/12/2026',
      departureTimeUtc: '2026-12-22T07:20:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 1380000,
      currency: 'VND',
      ttlExpiresAt: new Date(Date.now() + 14 * 60 * 1000).toISOString(),
      availableActions: ['CONTINUE_PAYMENT', 'MANAGE_BOOKING'],
    },
  ];

  const completed: MemberBookingItem[] = [
    {
      bookingId: 90001,
      pnrCode: 'AX2B3C',
      status: 'TICKETED',
      statusLabel: 'Đã xuất vé',
      routeSummary: 'SGN → NRT',
      flightNumber: 'VN 312',
      airlineCode: 'VN',
      departureLocal: '09:30',
      departureDateLabel: '20/10/2026',
      departureTimeUtc: '2026-10-20T02:30:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 2,
      grandTotal: 18750000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: ['MANAGE_BOOKING', 'DOWNLOAD_ETICKET'],
    },
    {
      bookingId: 90002,
      pnrCode: 'BX4D5E',
      status: 'TICKETED',
      statusLabel: 'Đã xuất vé',
      routeSummary: 'DAD → SGN',
      flightNumber: 'VJ 128',
      airlineCode: 'VJ',
      departureLocal: '18:45',
      departureDateLabel: '05/09/2026',
      departureTimeUtc: '2026-09-05T11:45:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 1650000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: ['MANAGE_BOOKING', 'DOWNLOAD_ETICKET'],
    },
    {
      bookingId: 90003,
      pnrCode: 'CX6F7G',
      status: 'EXCHANGED',
      statusLabel: 'Đã đổi vé',
      routeSummary: 'HAN → SGN',
      flightNumber: 'VN 245',
      airlineCode: 'VN',
      departureLocal: '11:15',
      departureDateLabel: '12/08/2026',
      departureTimeUtc: '2026-08-12T04:15:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 2420000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: ['MANAGE_BOOKING'],
    },
    {
      bookingId: 90004,
      pnrCode: 'DX8H9J',
      status: 'REFUNDED',
      statusLabel: 'Đã hoàn tiền',
      routeSummary: 'SGN → PQC',
      flightNumber: 'VJ 322',
      airlineCode: 'VJ',
      departureLocal: '08:00',
      departureDateLabel: '02/07/2026',
      departureTimeUtc: '2026-07-02T01:00:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 1890000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: [],
    },
  ];

  const cancelled: MemberBookingItem[] = [
    {
      bookingId: 90005,
      pnrCode: 'EX1K2L',
      status: 'CANCELLED',
      statusLabel: 'Đã hủy',
      routeSummary: 'SGN → HPH',
      flightNumber: 'VJ 286',
      airlineCode: 'VJ',
      departureLocal: '16:10',
      departureDateLabel: '15/06/2026',
      departureTimeUtc: '2026-06-15T09:10:00Z',
      timezoneLabel: 'GMT+7',
      passengerCount: 1,
      grandTotal: 1540000,
      currency: 'VND',
      ttlExpiresAt: null,
      availableActions: [],
    },
  ];

  return {
    tabCounts: {
      UPCOMING: upcoming.length,
      COMPLETED: completed.length,
      CANCELLED: cancelled.length,
    },
    items: {
      UPCOMING: upcoming,
      COMPLETED: completed,
      CANCELLED: cancelled,
    },
  };
}

export const memberHandlers: HttpHandler[] = [
  openapiHttp.get('/member/profile', ({ response }) =>
    response(200).json({
      success: true,
      data: mockMemberProfile,
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.put('/member/profile', async ({ request, response }) => {
    const body = await request.json();
    mockMemberProfile = {
      ...mockMemberProfile,
      fullName: body.fullName,
      phone: body.phone === undefined ? mockMemberProfile.phone : body.phone,
    };
    return response(200).json({
      success: true,
      data: mockMemberProfile,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/member/saved-passengers', ({ response }) =>
    response(200).json({
      success: true,
      data: mockSavedPassengers,
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/member/saved-passengers', async ({ request, response }) => {
    const body = await request.json();
    const fullNameIata = `${body.lastName} ${body.firstName}`.trim().replace(/\s+/g, ' ');
    const created: SavedPassengerItem = {
      id: nextPassengerId,
      title: body.title,
      lastName: body.lastName,
      firstName: body.firstName,
      fullNameIata,
      passengerType: derivePassengerType(body.dob),
      gender: body.gender,
      dob: body.dob,
      nationality: body.nationality,
      documentType: body.documentType ?? 'PASSPORT',
      documentNumber: body.documentNumber ?? null,
      passportExpiry: body.passportExpiry ?? null,
      isPassportValid6Months: isPassportValid6Months(body.passportExpiry),
      loyaltyCardNumber: body.loyaltyCardNumber ?? null,
    };
    nextPassengerId += 1;
    mockSavedPassengers = [...mockSavedPassengers, created];
    return response(201).json({
      success: true,
      data: created,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.delete('/member/saved-passengers/{id}', ({ params, response }) => {
    const id = Number(params.id);
    const exists = mockSavedPassengers.some((passenger) => passenger.id === id);
    if (!exists) {
      return response(404).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Không tìm thấy hành khách đã lưu.',
        },
        meta: createMockMeta(),
      });
    }
    mockSavedPassengers = mockSavedPassengers.filter((passenger) => passenger.id !== id);
    return response(200).json({
      success: true,
      data: { deletedId: id },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/member/bookings', ({ request, response }) => {
    const url = new URL(request.url);
    const tabParam = url.searchParams.get('tab');
    const tab: MemberBookingTab =
      tabParam === 'COMPLETED' || tabParam === 'CANCELLED' ? tabParam : 'UPCOMING';
    const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
    const size = Math.max(1, Number(url.searchParams.get('size')) || 10);
    const { tabCounts, items } = buildMockBookings();
    const tabItems = items[tab];
    const start = page * size;
    const pageItems = tabItems.slice(start, start + size);
    const totalPages = Math.max(1, Math.ceil(tabItems.length / size));

    return response(200).json({
      success: true,
      data: {
        tabCounts,
        items: pageItems,
        pagination: {
          ...mockPageMeta,
          page,
          size,
          totalElements: tabItems.length,
          totalPages,
        },
      },
      meta: createMockMeta(),
    });
  }),
];
