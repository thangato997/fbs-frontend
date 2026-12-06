import type { HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import { createMockMeta, mockPageMeta, mockUserSummary, openapiHttp } from '../http';

const mockMemberProfile: components['schemas']['MemberProfileData'] = {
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

const mockSavedPassenger: components['schemas']['SavedPassengerItem'] = {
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
};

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
    return response(200).json({
      success: true,
      data: {
        ...mockMemberProfile,
        fullName: body.fullName,
        phone: body.phone === undefined ? mockMemberProfile.phone : body.phone,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/member/saved-passengers', ({ response }) =>
    response(200).json({
      success: true,
      data: [mockSavedPassenger],
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/member/saved-passengers', async ({ request, response }) => {
    const body = await request.json();
    return response(201).json({
      success: true,
      data: {
        ...mockSavedPassenger,
        id: 502,
        title: body.title,
        lastName: body.lastName,
        firstName: body.firstName,
        fullNameIata: `${body.lastName} ${body.firstName}`.trim(),
        gender: body.gender,
        dob: body.dob,
        nationality: body.nationality,
        documentType: body.documentType ?? 'PASSPORT',
        documentNumber: body.documentNumber ?? null,
        passportExpiry: body.passportExpiry ?? null,
        loyaltyCardNumber: body.loyaltyCardNumber ?? null,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.delete('/member/saved-passengers/{id}', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        deletedId: Number(params.id) || 501,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/member/bookings', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        tabCounts: {
          UPCOMING: 1,
          COMPLETED: 2,
          CANCELLED: 0,
        },
        items: [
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
        ],
        pagination: mockPageMeta,
      },
      meta: createMockMeta(),
    }),
  ),
];
