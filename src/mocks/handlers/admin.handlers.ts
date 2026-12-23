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

const DAY_MS = 86_400_000;

function createInitialAdminVouchers(): components['schemas']['AdminVoucherItem'][] {
  const now = Date.now();
  return [
    {
      id: 1,
      code: 'SANVE300',
      discountType: 'FIXED',
      discountValue: 300000,
      minOrderValue: 1500000,
      maxDiscount: 500000,
      usageLimit: 100,
      usedCount: 25,
      startDate: new Date(now - 30 * DAY_MS).toISOString(),
      endDate: new Date(now + 90 * DAY_MS).toISOString(),
      isActive: true,
    },
  ];
}

let mockAdminVouchers: components['schemas']['AdminVoucherItem'][] = createInitialAdminVouchers();
let nextAdminVoucherId = 2;

export function resetAdminVoucherMockState(): void {
  mockAdminVouchers = createInitialAdminVouchers();
  nextAdminVoucherId = 2;
}

export function findMockVoucherByCode(
  code: string,
): components['schemas']['AdminVoucherItem'] | undefined {
  const normalized = code.trim().toLowerCase();
  return mockAdminVouchers.find((voucher) => voucher.code.toLowerCase() === normalized);
}

export type MockVoucherEvaluation =
  | {
      ok: true;
      voucher: components['schemas']['AdminVoucherItem'];
      discountAmount: number;
      finalAmount: number;
    }
  | { ok: false; message: string };

export function evaluateMockVoucher(
  promoCode: string,
  orderAmount: number,
  now: Date = new Date(),
): MockVoucherEvaluation {
  const voucher = findMockVoucherByCode(promoCode);
  if (!voucher) {
    return { ok: false, message: 'Mã giảm giá không tồn tại.' };
  }
  if (!voucher.isActive) {
    return { ok: false, message: 'Mã giảm giá đã bị tạm khóa.' };
  }

  const nowMs = now.getTime();
  const startMs = new Date(voucher.startDate).getTime();
  const endMs = new Date(voucher.endDate).getTime();
  if (Number.isFinite(startMs) && nowMs < startMs) {
    return { ok: false, message: 'Mã giảm giá chưa đến thời gian áp dụng.' };
  }
  if (Number.isFinite(endMs) && nowMs > endMs) {
    return { ok: false, message: 'Mã giảm giá đã hết hạn.' };
  }
  if (voucher.usedCount >= voucher.usageLimit) {
    return { ok: false, message: 'Mã giảm giá đã hết lượt sử dụng.' };
  }

  const safeOrderAmount = Number.isFinite(orderAmount) ? Math.max(0, orderAmount) : 0;
  if (safeOrderAmount < voucher.minOrderValue) {
    return { ok: false, message: 'Giá trị đơn hàng chưa đạt mức tối thiểu để áp dụng mã.' };
  }

  let discountAmount =
    voucher.discountType === 'FIXED'
      ? voucher.discountValue
      : Math.round((safeOrderAmount * voucher.discountValue) / 100);
  if (voucher.discountType === 'PERCENT' && voucher.maxDiscount != null) {
    discountAmount = Math.min(discountAmount, voucher.maxDiscount);
  }
  discountAmount = Math.max(0, Math.min(Math.round(discountAmount), safeOrderAmount));

  return {
    ok: true,
    voucher,
    discountAmount,
    finalAmount: safeOrderAmount - discountAmount,
  };
}

function validateMockVoucherInput(input: {
  code: string;
  discountType: components['schemas']['AdminVoucherItem']['discountType'];
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  usageLimit: number;
  startDate: string;
  endDate: string;
}): string | null {
  const code = input.code.trim();
  if (!code) {
    return 'Mã voucher không được để trống.';
  }
  if (code.length > 40) {
    return 'Mã voucher tối đa 40 ký tự.';
  }
  if (!Number.isFinite(input.discountValue) || input.discountValue < 1) {
    return 'Giá trị giảm phải lớn hơn hoặc bằng 1.';
  }
  if (input.discountType === 'PERCENT' && input.discountValue > 100) {
    return 'Voucher giảm theo phần trăm không được vượt quá 100%.';
  }
  if (!Number.isFinite(input.minOrderValue) || input.minOrderValue < 0) {
    return 'Giá trị đơn tối thiểu phải lớn hơn hoặc bằng 0.';
  }
  if (
    input.maxDiscount !== null &&
    (!Number.isFinite(input.maxDiscount) || input.maxDiscount < 0)
  ) {
    return 'Giảm tối đa phải lớn hơn hoặc bằng 0.';
  }
  if (!Number.isInteger(input.usageLimit) || input.usageLimit < 1) {
    return 'Giới hạn lượt sử dụng phải là số nguyên lớn hơn hoặc bằng 1.';
  }
  const start = new Date(input.startDate).getTime();
  const end = new Date(input.endDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 'Thời gian hiệu lực không hợp lệ.';
  }
  if (end <= start) {
    return 'Ngày kết thúc phải sau ngày bắt đầu.';
  }
  return null;
}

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
  openapiHttp.get('/admin/vouchers', ({ request, response }) => {
    const url = new URL(request.url);
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const isActiveParam = url.searchParams.get('isActive');
    const rawPage = Number(url.searchParams.get('page') ?? '0');
    const rawSize = Number(url.searchParams.get('size') ?? '20');
    const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.floor(rawSize) : 20;
    const page = Number.isFinite(rawPage) && rawPage >= 0 ? Math.floor(rawPage) : 0;

    let filtered = [...mockAdminVouchers];
    if (search) {
      filtered = filtered.filter((voucher) => voucher.code.toLowerCase().includes(search));
    }
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      const isActive = isActiveParam === 'true';
      filtered = filtered.filter((voucher) => voucher.isActive === isActive);
    }

    const totalElements = filtered.length;
    const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
    const start = page * size;

    return response(200).json({
      success: true,
      data: {
        items: filtered.slice(start, start + size),
        pagination: {
          page,
          size,
          totalElements,
          totalPages,
        },
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/admin/vouchers', async ({ request, response }) => {
    const body = await request.json();
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const minOrderValue = body.minOrderValue ?? 0;
    const maxDiscount = body.maxDiscount ?? null;
    const validationError = validateMockVoucherInput({
      code,
      discountType: body.discountType,
      discountValue: body.discountValue,
      minOrderValue,
      maxDiscount,
      usageLimit: body.usageLimit,
      startDate: body.startDate,
      endDate: body.endDate,
    });
    if (validationError) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: validationError,
        },
        meta: createMockMeta(),
      });
    }

    if (findMockVoucherByCode(code)) {
      return response(409).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Mã voucher đã tồn tại.',
        },
        meta: createMockMeta(),
      });
    }

    const created: components['schemas']['AdminVoucherItem'] = {
      id: nextAdminVoucherId,
      code,
      discountType: body.discountType,
      discountValue: body.discountValue,
      minOrderValue,
      maxDiscount,
      usageLimit: body.usageLimit,
      usedCount: 0,
      startDate: body.startDate,
      endDate: body.endDate,
      isActive: body.isActive ?? true,
    };
    nextAdminVoucherId += 1;
    mockAdminVouchers = [created, ...mockAdminVouchers];

    return response(201).json({
      success: true,
      data: created,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.patch('/admin/vouchers/{id}', async ({ params, request, response }) => {
    const body = await request.json();
    const id = Number(params.id);
    const index = mockAdminVouchers.findIndex((voucher) => voucher.id === id);

    if (index === -1) {
      return response(404).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Không tìm thấy voucher.',
        },
        meta: createMockMeta(),
      });
    }

    const current = mockAdminVouchers[index]!;
    const updated: components['schemas']['AdminVoucherItem'] = {
      ...current,
      discountType: body.discountType ?? current.discountType,
      discountValue: body.discountValue ?? current.discountValue,
      minOrderValue: body.minOrderValue ?? current.minOrderValue,
      maxDiscount: body.maxDiscount === undefined ? current.maxDiscount : body.maxDiscount,
      usageLimit: body.usageLimit ?? current.usageLimit,
      startDate: body.startDate ?? current.startDate,
      endDate: body.endDate ?? current.endDate,
      isActive: body.isActive ?? current.isActive,
    };
    const validationError = validateMockVoucherInput({
      code: updated.code,
      discountType: updated.discountType,
      discountValue: updated.discountValue,
      minOrderValue: updated.minOrderValue,
      maxDiscount: updated.maxDiscount ?? null,
      usageLimit: updated.usageLimit,
      startDate: updated.startDate,
      endDate: updated.endDate,
    });
    if (validationError) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: validationError,
        },
        meta: createMockMeta(),
      });
    }

    mockAdminVouchers = [
      ...mockAdminVouchers.slice(0, index),
      updated,
      ...mockAdminVouchers.slice(index + 1),
    ];

    return response(200).json({
      success: true,
      data: updated,
      meta: createMockMeta(),
    });
  }),
];

export const adminHandlers: HttpHandler[] = [
  ...adminBookingsHandlers,
  ...adminOpsHandlers,
  ...adminVouchersHandlers,
];
