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

const MOCK_AIRPORT_TIMEZONES_BY_CODE: Record<string, string> = {
  SGN: 'Asia/Ho_Chi_Minh',
  HAN: 'Asia/Ho_Chi_Minh',
  DAD: 'Asia/Ho_Chi_Minh',
  NRT: 'Asia/Tokyo',
  ICN: 'Asia/Seoul',
  SIN: 'Asia/Singapore',
};

const MOCK_AIRPORT_CODES_BY_ID: Record<number, { code: string; timezone: string }> = {
  1: { code: 'SGN', timezone: 'Asia/Ho_Chi_Minh' },
  2: { code: 'HAN', timezone: 'Asia/Ho_Chi_Minh' },
  3: { code: 'DAD', timezone: 'Asia/Ho_Chi_Minh' },
};

const mockAdminAirlines: components['schemas']['AdminAirlineItem'][] = [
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
  {
    id: 3,
    codeIata: 'QH',
    name: 'Bamboo Airways',
    logoUrl: null,
    isActive: true,
  },
];

const mockAdminAircrafts: components['schemas']['AdminAircraftItem'][] = [
  {
    id: 10,
    airlineId: 1,
    airlineCode: 'VN',
    airlineName: 'Vietnam Airlines',
    modelName: 'Airbus A321',
    seatCapacity: 184,
    seatMapConfig: null,
  },
  {
    id: 11,
    airlineId: 2,
    airlineCode: 'VJ',
    airlineName: 'Vietjet Air',
    modelName: 'Airbus A321neo',
    seatCapacity: 230,
    seatMapConfig: null,
  },
  {
    id: 12,
    airlineId: 3,
    airlineCode: 'QH',
    airlineName: 'Bamboo Airways',
    modelName: 'Airbus A320',
    seatCapacity: 180,
    seatMapConfig: null,
  },
];

function createInitialAdminFlights(): components['schemas']['AdminFlightItem'][] {
  return [
    {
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
          fareClassId: 3001,
          classCode: 'ECO_STANDARD',
          fareFamilyName: 'Eco Standard',
          cabinClass: 'ECONOMY',
          bookedSeats: 120,
          allocatedSeats: 144,
          availableSeats: 24,
        },
        {
          fareClassId: 3002,
          classCode: 'ECO_FLEX',
          fareFamilyName: 'Eco Flex',
          cabinClass: 'ECONOMY',
          bookedSeats: 14,
          allocatedSeats: 24,
          availableSeats: 10,
        },
        {
          fareClassId: 3003,
          classCode: 'BUSINESS_FLEX',
          fareFamilyName: 'Business Flex',
          cabinClass: 'BUSINESS',
          bookedSeats: 8,
          allocatedSeats: 16,
          availableSeats: 8,
        },
      ],
    },
    {
      id: 10132,
      flightNumber: 'VJ 132',
      airlineCode: 'VJ',
      airlineName: 'Vietjet Air',
      origin: 'SGN',
      destination: 'HAN',
      departureTimeLocal: '08:45',
      arrivalTimeLocal: '10:50',
      departureTimeUtc: '2026-12-10T01:45:00Z',
      arrivalTimeUtc: '2026-12-10T03:50:00Z',
      schedulePattern: 'Hàng ngày',
      aircraftModel: 'Airbus A321neo',
      seatCapacity: 230,
      status: 'ON_TIME',
      delayMinutes: 0,
      fareClasses: [
        {
          fareClassId: 3101,
          classCode: 'ECO_LITE',
          fareFamilyName: 'Eco Lite',
          cabinClass: 'ECONOMY',
          bookedSeats: 168,
          allocatedSeats: 180,
          availableSeats: 12,
        },
        {
          fareClassId: 3102,
          classCode: 'DELUXE',
          fareFamilyName: 'Deluxe',
          cabinClass: 'ECONOMY',
          bookedSeats: 28,
          allocatedSeats: 50,
          availableSeats: 22,
        },
      ],
    },
    {
      id: 10204,
      flightNumber: 'QH 204',
      airlineCode: 'QH',
      airlineName: 'Bamboo Airways',
      origin: 'SGN',
      destination: 'DAD',
      departureTimeLocal: '13:20',
      arrivalTimeLocal: '14:45',
      departureTimeUtc: '2026-12-10T06:20:00Z',
      arrivalTimeUtc: '2026-12-10T07:45:00Z',
      schedulePattern: 'T2, T4, T6, CN',
      aircraftModel: 'Airbus A320',
      seatCapacity: 180,
      status: 'ON_TIME',
      delayMinutes: 0,
      fareClasses: [
        {
          fareClassId: 3201,
          classCode: 'ECO_STANDARD',
          fareFamilyName: 'Eco Standard',
          cabinClass: 'ECONOMY',
          bookedSeats: 94,
          allocatedSeats: 140,
          availableSeats: 46,
        },
        {
          fareClassId: 3202,
          classCode: 'BUSINESS_FLEX',
          fareFamilyName: 'Business Flex',
          cabinClass: 'BUSINESS',
          bookedSeats: 6,
          allocatedSeats: 16,
          availableSeats: 10,
        },
      ],
    },
  ];
}

let mockAdminFlights: components['schemas']['AdminFlightItem'][] = createInitialAdminFlights();
let mockIropsSuggestion: components['schemas']['AdminFlightsData']['iropsSuggestion'] = null;
let nextAdminFlightId = 11000;
let nextAdminFareClassId = 4000;

export function resetAdminFlightMockState(): void {
  mockAdminFlights = createInitialAdminFlights();
  mockIropsSuggestion = null;
  nextAdminFlightId = 11000;
  nextAdminFareClassId = 4000;
}

function formatIsoTimeLocal(isoUtc: string, timeZone: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return '00:00';
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

function formatRecurrencePattern(days?: number[]): string {
  if (!days || days.length === 0) {
    return '1 chuyến';
  }
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) {
    return 'T2–CN';
  }
  const labels = sorted.map((day) => (day === 7 ? 'CN' : `T${day + 1}`));
  return labels.join(', ');
}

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

  openapiHttp.get('/admin/airlines', ({ request, response }) => {
    const url = new URL(request.url);
    const isActiveParam = url.searchParams.get('isActive');
    const keyword = (url.searchParams.get('keyword') ?? '').trim().toLowerCase();

    let filtered = [...mockAdminAirlines];
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      const isActive = isActiveParam === 'true';
      filtered = filtered.filter((airline) => airline.isActive === isActive);
    }
    if (keyword) {
      filtered = filtered.filter(
        (airline) =>
          airline.codeIata.toLowerCase().includes(keyword) ||
          airline.name.toLowerCase().includes(keyword),
      );
    }

    return response(200).json({
      success: true,
      data: filtered,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/admin/aircrafts', ({ request, response }) => {
    const url = new URL(request.url);
    const airlineIdParam = url.searchParams.get('airlineId');
    const airlineId = airlineIdParam ? Number(airlineIdParam) : NaN;
    const filtered = Number.isFinite(airlineId)
      ? mockAdminAircrafts.filter((ac) => ac.airlineId === airlineId)
      : mockAdminAircrafts;

    return response(200).json({
      success: true,
      data: filtered,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/admin/flights', ({ request, response }) => {
    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status');
    const rawPage = Number(url.searchParams.get('page') ?? '0');
    const rawSize = Number(url.searchParams.get('size') ?? '20');
    const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.floor(rawSize) : 20;
    const page = Number.isFinite(rawPage) && rawPage >= 0 ? Math.floor(rawPage) : 0;

    const filtered = statusParam
      ? mockAdminFlights.filter((flight) => flight.status === statusParam)
      : mockAdminFlights;

    const totalElements = filtered.length;
    const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
    const start = page * size;

    return response(200).json({
      success: true,
      data: {
        iropsSuggestion: mockIropsSuggestion,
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

  openapiHttp.post('/admin/flights', async ({ request, response }) => {
    const body = await request.json();
    const airline = mockAdminAirlines.find((item) => item.id === body.airlineId);
    const aircraft = mockAdminAircrafts.find((item) => item.id === body.aircraftId);

    if (!airline || !aircraft) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Hãng hàng không hoặc tàu bay không hợp lệ.',
        },
        meta: createMockMeta(),
      });
    }

    if (body.departureAirportId === body.arrivalAirportId) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Sân bay đi và sân bay đến phải khác nhau.',
        },
        meta: createMockMeta(),
      });
    }

    const depMs = new Date(body.departureTime).getTime();
    const arrMs = new Date(body.arrivalTime).getTime();
    if (!Number.isFinite(depMs) || !Number.isFinite(arrMs) || (arrMs - depMs) / 60_000 <= 30) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Giờ hạ cánh phải sau giờ khởi hành tối thiểu 30 phút.',
        },
        meta: createMockMeta(),
      });
    }

    const seenCodes = new Set<string>();
    for (const row of body.fareClassAllocations) {
      const normalizedCode = row.classCode.trim().toUpperCase();
      if (seenCodes.has(normalizedCode)) {
        return response(400).json({
          success: false,
          error: {
            code: 'VALIDATION_FAILED',
            message: `Mã hạng vé ${normalizedCode} bị trùng lặp.`,
          },
          meta: createMockMeta(),
        });
      }
      seenCodes.add(normalizedCode);
    }

    const totalAllocated = body.fareClassAllocations.reduce(
      (sum, row) => sum + row.seatsCapacity,
      0,
    );
    if (totalAllocated > aircraft.seatCapacity) {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: `Tổng ghế phân bổ (${totalAllocated}) vượt quá sức chứa tàu bay (${aircraft.seatCapacity}).`,
        },
        meta: createMockMeta(),
      });
    }

    const depAirport = MOCK_AIRPORT_CODES_BY_ID[body.departureAirportId] ?? {
      code: 'SGN',
      timezone: 'Asia/Ho_Chi_Minh',
    };
    const arrAirport = MOCK_AIRPORT_CODES_BY_ID[body.arrivalAirportId] ?? {
      code: 'HAN',
      timezone: 'Asia/Ho_Chi_Minh',
    };

    const created: components['schemas']['AdminFlightItem'] = {
      id: nextAdminFlightId,
      flightNumber: body.flightNumber,
      airlineCode: airline.codeIata,
      airlineName: airline.name,
      origin: depAirport.code,
      destination: arrAirport.code,
      departureTimeLocal: formatIsoTimeLocal(body.departureTime, depAirport.timezone),
      arrivalTimeLocal: formatIsoTimeLocal(body.arrivalTime, arrAirport.timezone),
      departureTimeUtc: body.departureTime,
      arrivalTimeUtc: body.arrivalTime,
      schedulePattern: formatRecurrencePattern(body.recurrenceDays),
      aircraftModel: aircraft.modelName,
      seatCapacity: aircraft.seatCapacity,
      status: 'ON_TIME',
      delayMinutes: 0,
      fareClasses: body.fareClassAllocations.map((row) => {
        const fareClassId = nextAdminFareClassId;
        nextAdminFareClassId += 1;
        return {
          fareClassId,
          classCode: row.classCode,
          fareFamilyName: row.fareFamilyName,
          cabinClass: row.cabinClass,
          bookedSeats: 0,
          allocatedSeats: row.seatsCapacity,
          availableSeats: row.seatsCapacity,
        };
      }),
    };
    nextAdminFlightId += 1;
    mockAdminFlights = [created, ...mockAdminFlights];

    return response(201).json({
      success: true,
      data: [created],
      meta: createMockMeta(),
    });
  }),

  openapiHttp.patch('/admin/flights/{id}/status', async ({ params, request, response }) => {
    const id = Number(params.id);
    const index = mockAdminFlights.findIndex((flight) => flight.id === id);
    if (index === -1) {
      return response(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Không tìm thấy chuyến bay.',
        },
        meta: createMockMeta(),
      });
    }

    const body = await request.json();
    const current = mockAdminFlights[index]!;
    if (current.status === 'DEPARTED') {
      return response(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Không thể cập nhật trạng thái của chuyến bay đã cất cánh.',
        },
        meta: createMockMeta(),
      });
    }

    const originTimezone = MOCK_AIRPORT_TIMEZONES_BY_CODE[current.origin] ?? 'Asia/Ho_Chi_Minh';
    const destTimezone = MOCK_AIRPORT_TIMEZONES_BY_CODE[current.destination] ?? 'Asia/Ho_Chi_Minh';
    const delayMinutes = body.status === 'DELAYED' ? (body.delayMinutes ?? 0) : 0;
    const updated: components['schemas']['AdminFlightItem'] = {
      ...current,
      status: body.status,
      delayMinutes,
      departureTimeUtc: body.newDepartureTime ?? current.departureTimeUtc,
      arrivalTimeUtc: body.newArrivalTime ?? current.arrivalTimeUtc,
      departureTimeLocal: body.newDepartureTime
        ? formatIsoTimeLocal(body.newDepartureTime, originTimezone)
        : current.departureTimeLocal,
      arrivalTimeLocal: body.newArrivalTime
        ? formatIsoTimeLocal(body.newArrivalTime, destTimezone)
        : current.arrivalTimeLocal,
    };

    mockAdminFlights = [
      ...mockAdminFlights.slice(0, index),
      updated,
      ...mockAdminFlights.slice(index + 1),
    ];

    const affectedTicketedPassengersCount = updated.fareClasses.reduce(
      (sum, fc) => sum + fc.bookedSeats,
      0,
    );
    const suggestIropsNotification = body.status === 'CANCELLED' || delayMinutes >= 240;

    if (suggestIropsNotification) {
      mockIropsSuggestion = {
        flightId: updated.id,
        flightNumber: updated.flightNumber,
        status: updated.status,
        delayMinutes,
        affectedPassengersCount: affectedTicketedPassengersCount,
      };
    } else if (mockIropsSuggestion?.flightId === updated.id) {
      mockIropsSuggestion = null;
    }

    return response(200).json({
      success: true,
      data: {
        flightId: updated.id,
        flightNumber: updated.flightNumber,
        status: updated.status,
        delayMinutes,
        affectedTicketedPassengersCount,
        suggestIropsNotification,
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
