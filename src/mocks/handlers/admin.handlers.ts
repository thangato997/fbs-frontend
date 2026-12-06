import { HttpResponse, type HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import {
  createMockMeta,
  mockFlightSegmentSummary,
  mockIssuedTicket,
  mockPageMeta,
  mockPriceBreakdown,
  openapiHttp,
} from '../http';

const mockAuditEntry: components['schemas']['AuditTimelineEntry'] = {
  id: 55010,
  timestamp: '2026-12-10T09:32:00Z',
  timeDisplay: '16:32',
  actorRole: 'IPN',
  actorName: 'System IPN',
  action: 'PAYMENT_WEBHOOK_OK',
  summary: 'VNPay Webhook HMAC OK · 2.265.000 ₫',
  ipAddress: '103.1.2.3',
};

const mockAdminVoucher: components['schemas']['AdminVoucherItem'] = {
  id: 1,
  code: 'SANVE300',
  discountType: 'FIXED',
  discountValue: 300000,
  minOrderValue: 1500000,
  maxDiscount: 500000,
  usageLimit: 100,
  usedCount: 25,
  startDate: '2026-12-01T00:00:00Z',
  endDate: '2026-12-31T23:59:59Z',
  isActive: true,
};

const mockAdminFlight: components['schemas']['AdminFlightItem'] = {
  id: 10214,
  flightNumber: 'VN 214',
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  origin: 'SGN',
  destination: 'HAN',
  departureTimeLocal: '07:00',
  arrivalTimeLocal: '09:10',
  departureTimeUtc: '2026-12-10T00:00:00Z',
  arrivalTimeUtc: '2026-12-10T02:10:00Z',
  schedulePattern: 'T2–CN',
  aircraftModel: 'Airbus A321',
  seatCapacity: 184,
  status: 'ON_TIME',
  delayMinutes: 0,
  fareClasses: [
    {
      fareClassId: 3002,
      classCode: 'ECO_STANDARD',
      fareFamilyName: 'Eco Standard',
      cabinClass: 'ECONOMY',
      bookedSeats: 120,
      allocatedSeats: 144,
      availableSeats: 24,
    },
  ],
};

export const adminBookingsHandlers: HttpHandler[] = [
  openapiHttp.get('/admin/bookings', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        items: [
          {
            bookingId: 90012,
            pnrCode: 'VX8K9P',
            contactFullName: 'NGUYEN VAN AN',
            contactEmail: 'an.nguyen@email.com',
            contactPhone: '0909888684',
            routeSummary: 'SGN → HAN',
            flightNumber: 'VN 214',
            departureTime: '2026-12-10T00:00:00Z',
            grandTotal: 2265000,
            currency: 'VND',
            status: 'TICKETED',
            ticketNumbers: ['7382194850123'],
            createdAt: '2026-12-10T09:30:00Z',
          },
        ],
        pagination: mockPageMeta,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/bookings/exceptions', ({ response }) =>
    response(200).json({
      success: true,
      data: [
        {
          bookingId: 90015,
          pnrCode: 'VX9M2K',
          leadPassengerName: 'LE MINH TUAN',
          routeSummary: 'SGN → HAN',
          amount: 1890000,
          currency: 'VND',
          reason: 'GDS Timeout · 12 phút trước',
          createdMinutesAgo: 12,
          slaDeadlineMinutes: 30,
          slaBreached: false,
          status: 'TICKETING_FAILED',
          availableActions: ['RETRY_ISSUE', 'MANUAL_TICKET', 'FORCE_REFUND'],
        },
      ],
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/bookings/{id}', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        bookingId: Number(params.id) || 90012,
        pnrCode: 'VX8K9P',
        userId: 1001,
        status: 'TICKETED',
        ttlExpiresAt: null,
        contact: {
          fullName: 'NGUYEN VAN AN',
          email: 'an.nguyen@email.com',
          phone: '0909888684',
        },
        segments: [
          {
            ...mockFlightSegmentSummary,
            segmentId: 6001,
            fareClassId: 3002,
            fareFamilyName: 'Eco Standard',
            segmentOrder: 1,
          },
        ],
        passengers: [
          {
            passengerId: 7001,
            type: 'ADT',
            title: 'MR',
            lastName: 'NGUYEN',
            firstName: 'VAN AN',
            fullNameIata: 'NGUYEN VAN AN',
            dob: '1995-08-15',
            gender: 'MALE',
            nationality: 'VN',
            maskedDocumentNumber: '079095******',
            passportExpiry: null,
            seatNumber: '12B',
            totalCheckedBaggageKg: 20,
          },
        ],
        tickets: [mockIssuedTicket],
        priceBreakdown: mockPriceBreakdown,
        payments: [
          {
            paymentId: 80012,
            paymentGateway: 'VNPAY_QR',
            transactionRef: 'TXN-992841',
            gatewayTransId: '14582910',
            amount: 2265000,
            status: 'SUCCESS',
            paidAt: '2026-12-10T09:32:00Z',
            createdAt: '2026-12-10T09:30:30Z',
            rawCallback: null,
          },
        ],
        auditTimeline: [mockAuditEntry],
        createdAt: '2026-12-10T09:30:00Z',
        updatedAt: '2026-12-10T09:32:05Z',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/admin/bookings/{id}/manual-ticket', async ({ params, request, response }) => {
    const body = await request.json();
    return response(200).json({
      success: true,
      data: {
        bookingId: Number(params.id) || 90015,
        pnrCode: body.externalPnrCode,
        status: 'TICKETED',
        tickets: [mockIssuedTicket],
        eTicketSent: true,
        auditLogId: 55012,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/admin/bookings/{id}/force-refund', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        bookingId: Number(params.id) || 90016,
        pnrCode: 'VX4P7Q',
        status: 'REFUNDED',
        refundAmount: 1450000,
        currency: 'VND',
        gatewayRefundRef: 'RF-MOMO-88219',
        auditLogId: 55013,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/refund-exchange-requests', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        tabCounts: {
          pending: 5,
          irops: 2,
          approved: 14,
        },
        items: [
          {
            id: 40022,
            bookingId: 90012,
            pnrCode: 'VX8K9P',
            passengerName: 'NGUYEN VAN AN',
            requestType: 'REFUND',
            isInvoluntary: true,
            totalPaidAmount: 2265000,
            airlinePenaltyFee: 0,
            systemServiceFee: 0,
            proposedRefundAmount: 2265000,
            exchangeFeeAmount: null,
            newFlightSummary: null,
            status: 'PENDING',
            reason: 'Chuyến bay chậm hơn 4 giờ theo chính sách IROPS.',
            attachmentUrls: [],
            auditTimeline: [mockAuditEntry],
            createdAt: '2026-12-10T10:00:00Z',
          },
        ],
        pagination: mockPageMeta,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post(
    '/admin/refund-exchange-requests/{id}/decision',
    async ({ params, request, response }) => {
      const body = await request.json();
      const isApproved = body.decision === 'APPROVE';
      return response(200).json({
        success: true,
        data: {
          requestId: Number(params.id) || 40022,
          bookingId: 90012,
          pnrCode: 'VX8K9P',
          decision: body.decision,
          requestStatus: isApproved ? 'COMPLETED' : 'REJECTED',
          bookingStatus: isApproved ? 'REFUNDED' : 'TICKETED',
          approvedRefundAmount: isApproved ? (body.confirmedRefundAmount ?? 2265000) : 0,
          gatewayRefundRef: isApproved ? 'RF-VNPAY-77412' : null,
          approvedBy: 201,
          auditLogId: 55020,
        },
        meta: createMockMeta(),
      });
    },
  ),
];

export const adminOpsHandlers: HttpHandler[] = [
  openapiHttp.get('/admin/dashboard/summary', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        gmvToday: 4820000000,
        gmvChangePercent: 18.4,
        netRevenueToday: 312500000,
        netMarginPercent: 6.48,
        ticketsIssuedToday: 2148,
        conversionRatePercent: 4.8,
        exceptionQueueCount: 3,
        failureRatePercentThisHour: 0.42,
        slaAlertThresholdPercent: 1.0,
        pendingRefundExchangeCount: 5,
        reconciliationDiscrepancyCount: 1,
        currency: 'VND',
        topRoutes: [
          {
            origin: 'SGN',
            destination: 'HAN',
            bookingsCount: 640,
            revenue: 1380000000,
          },
        ],
        refreshedAt: new Date().toISOString(),
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/airlines', ({ response }) =>
    response(200).json({
      success: true,
      data: [
        {
          id: 1,
          codeIata: 'VN',
          name: 'Vietnam Airlines',
          logoUrl: null,
          isActive: true,
        },
        {
          id: 2,
          codeIata: 'VJ',
          name: 'Vietjet Air',
          logoUrl: null,
          isActive: true,
        },
      ],
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/aircrafts', ({ response }) =>
    response(200).json({
      success: true,
      data: [
        {
          id: 10,
          airlineId: 1,
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          modelName: 'Airbus A321',
          seatCapacity: 184,
          seatMapConfig: null,
        },
      ],
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/flights', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        iropsSuggestion: null,
        items: [mockAdminFlight],
        pagination: mockPageMeta,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/admin/flights', async ({ request, response }) => {
    const body = await request.json();
    return response(201).json({
      success: true,
      data: [
        {
          ...mockAdminFlight,
          id: 10999,
          flightNumber: body.flightNumber,
        },
      ],
      meta: createMockMeta(),
    });
  }),

  openapiHttp.patch('/admin/flights/{id}/status', async ({ params, request, response }) => {
    const body = await request.json();
    const delayMinutes = body.delayMinutes ?? 0;
    return response(200).json({
      success: true,
      data: {
        flightId: Number(params.id) || 10214,
        flightNumber: 'VN 214',
        status: body.status,
        delayMinutes,
        affectedTicketedPassengersCount: 142,
        suggestIropsNotification: body.status === 'CANCELLED' || delayMinutes >= 240,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/admin/flights/{flightId}/irops-notify', ({ params, response }) =>
    response(202).json({
      success: true,
      data: {
        jobId: 'irops_job_9912',
        flightId: Number(params.flightId) || 10214,
        flightNumber: 'VN 214',
        totalRecipients: 142,
        status: 'QUEUED',
        queuedAt: new Date().toISOString(),
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/admin/reports/reconciliation/export', ({ query, response }) => {
    const format = query.get('format') ?? 'xlsx';
    const contentType =
      format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const bodyBytes = new TextEncoder().encode(
      'pnrCode,transactionRef,amount\nVX8K9P,TXN-992841,2265000\n',
    );
    const bodyBuffer = bodyBytes.buffer.slice(
      bodyBytes.byteOffset,
      bodyBytes.byteOffset + bodyBytes.byteLength,
    );
    return response.untyped(
      HttpResponse.arrayBuffer(bodyBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
        },
      }),
    );
  }),
];

export const adminVouchersHandlers: HttpHandler[] = [
  openapiHttp.get('/admin/vouchers', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        items: [mockAdminVoucher],
        pagination: mockPageMeta,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/admin/vouchers', async ({ request, response }) => {
    const body = await request.json();
    return response(201).json({
      success: true,
      data: {
        ...mockAdminVoucher,
        id: 2,
        code: body.code,
        discountType: body.discountType,
        discountValue: body.discountValue,
        minOrderValue: body.minOrderValue ?? 0,
        maxDiscount: body.maxDiscount ?? null,
        usageLimit: body.usageLimit,
        usedCount: 0,
        startDate: body.startDate,
        endDate: body.endDate,
        isActive: body.isActive ?? true,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.patch('/admin/vouchers/{id}', async ({ params, request, response }) => {
    const body = await request.json();
    return response(200).json({
      success: true,
      data: {
        ...mockAdminVoucher,
        id: Number(params.id) || 1,
        discountType: body.discountType ?? mockAdminVoucher.discountType,
        discountValue: body.discountValue ?? mockAdminVoucher.discountValue,
        minOrderValue: body.minOrderValue ?? mockAdminVoucher.minOrderValue,
        maxDiscount:
          body.maxDiscount === undefined ? mockAdminVoucher.maxDiscount : body.maxDiscount,
        usageLimit: body.usageLimit ?? mockAdminVoucher.usageLimit,
        startDate: body.startDate ?? mockAdminVoucher.startDate,
        endDate: body.endDate ?? mockAdminVoucher.endDate,
        isActive: body.isActive ?? mockAdminVoucher.isActive,
      },
      meta: createMockMeta(),
    });
  }),
];

export const adminHandlers: HttpHandler[] = [
  ...adminBookingsHandlers,
  ...adminOpsHandlers,
  ...adminVouchersHandlers,
];
