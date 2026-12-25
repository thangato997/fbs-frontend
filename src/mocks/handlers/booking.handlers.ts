import type { HttpHandler } from 'msw';
import { formatVnd } from '@/lib/format';
import { createMockMeta, mockFlightSegmentSummary, mockPriceBreakdown, openapiHttp } from '../http';
import { evaluateMockVoucher } from './admin.handlers';

export const bookingCoreHandlers: HttpHandler[] = [
  openapiHttp.post('/public/bookings', async ({ request, response }) => {
    const body = await request.json();
    const ttlExpiresAt = new Date(Date.now() + 900_000).toISOString();

    return response(201).json({
      success: true,
      data: {
        bookingId: 90012,
        pnrCode: 'VX8K9P',
        status: 'PENDING_PAYMENT',
        ttlExpiresAt,
        ttlRemainingSeconds: 900,
        contact: body.contact,
        segments: [mockFlightSegmentSummary],
        passengers: body.passengers.map((pax, index) => ({
          passengerId: 7001 + index,
          type: pax.type,
          title: pax.title,
          lastName: pax.lastName,
          firstName: pax.firstName,
          fullNameIata: `${pax.lastName} ${pax.firstName}`.trim(),
          seats: [],
        })),
        priceBreakdown: mockPriceBreakdown,
      },
      meta: createMockMeta(),
    });
  }),
];

export const bookingExtrasHandlers: HttpHandler[] = [
  openapiHttp.get('/public/flights/{flightId}/seat-map', ({ params, response }) => {
    const flightId = Number(params.flightId) || 10214;
    return response(200).json({
      success: true,
      data: {
        flightId,
        flightNumber: 'VN 214',
        aircraftModel: 'Airbus A321',
        cabinClass: 'ECONOMY',
        lockDurationSeconds: 30,
        currency: 'VND',
        seatTypePrices: {
          STANDARD: 110000,
          EXTRA_LEGROOM: 250000,
          EXIT_ROW: 250000,
          FRONT: 180000,
        },
        columns: ['A', 'B', 'C', 'AISLE', 'D', 'E', 'F'],
        rows: [
          {
            rowNumber: 12,
            rowLabel: 'Hàng 12',
            rowTag: 'Tiêu chuẩn',
            isExitRow: false,
            seats: [
              {
                seatNumber: '12A',
                column: 'A',
                cabinClass: 'ECONOMY',
                seatType: 'STANDARD',
                extraFee: 110000,
                status: 'AVAILABLE',
                exitRowRestricted: false,
                lockedByCurrentSession: false,
              },
              {
                seatNumber: '12B',
                column: 'B',
                cabinClass: 'ECONOMY',
                seatType: 'STANDARD',
                extraFee: 110000,
                status: 'AVAILABLE',
                exitRowRestricted: false,
                lockedByCurrentSession: false,
              },
            ],
          },
        ],
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post(
    '/public/flights/{flightId}/seats/hold',
    async ({ params, request, response }) => {
      const flightId = Number(params.flightId) || 10214;
      const body = await request.json();
      return response(200).json({
        success: true,
        data: {
          flightId,
          seatNumber: body.seatNumber,
          status: 'LOCKED',
          holdExpiresAt: new Date(Date.now() + 30_000).toISOString(),
          holdDurationSeconds: 30,
          extraFee: 110000,
        },
        meta: createMockMeta(),
      });
    },
  ),

  openapiHttp.get('/public/flights/{flightId}/ancillaries', ({ params, response }) => {
    const flightId = Number(params.flightId) || 10214;
    return response(200).json({
      success: true,
      data: {
        flightId,
        currency: 'VND',
        baggageOptions: [
          {
            code: 'BAG_20KG',
            name: 'Hành lý ký gửi thêm (+20kg)',
            description: 'Gói +20kg (Ngoài 23kg gói Standard)',
            weightKg: 20,
            price: 280000,
            eligiblePassengerTypes: ['ADT', 'CHD'],
          },
        ],
        mealOptions: [
          {
            code: 'MEAL_TERIYAKI',
            name: 'Cơm gà Teriyaki + Nước ép trái cây',
            description: 'Suất ăn nóng trên bay',
            dietaryTags: ['HOT_MEAL'],
            imageUrl: null,
            price: 120000,
            maxQuantityPerPassenger: 2,
            available: true,
          },
        ],
        insuranceOptions: [
          {
            code: 'INS_FLIGHT_CARE',
            name: 'Bảo hiểm hàng không',
            description: 'Bồi thường trễ/hủy chuyến & hành lý',
            pricePerPassenger: 85000,
            policyUrl: null,
            eligiblePassengerTypes: ['ADT', 'CHD'],
          },
        ],
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/public/vouchers/validate', async ({ request, response }) => {
    const body = await request.json();
    const evaluation = evaluateMockVoucher(body.promoCode ?? '', Number(body.orderAmount));

    if (!evaluation.ok) {
      return response(400).json({
        success: false,
        error: {
          code: 'VOUCHER_INVALID',
          message: evaluation.message,
        },
        meta: createMockMeta(),
      });
    }

    return response(200).json({
      success: true,
      data: {
        valid: true,
        promoCode: evaluation.voucher.code,
        discountType: evaluation.voucher.discountType,
        discountValue: evaluation.voucher.discountValue,
        discountAmount: evaluation.discountAmount,
        finalAmount: evaluation.finalAmount,
        message: `${evaluation.voucher.code} — Đã áp dụng giảm ${formatVnd(evaluation.discountAmount)}`,
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.patch('/public/bookings/{pnrCode}/voucher', async ({ request, response }) => {
    const body = await request.json();
    const promoCode = body.promoCode?.trim();
    const baseGrandTotal = 2565000;

    if (!promoCode) {
      return response(200).json({
        success: true,
        data: {
          ...mockPriceBreakdown,
          promoCode: null,
          discountAmount: 0,
          grandTotal: baseGrandTotal,
        },
        meta: createMockMeta(),
      });
    }

    const evaluation = evaluateMockVoucher(promoCode, baseGrandTotal);
    if (!evaluation.ok) {
      return response(400).json({
        success: false,
        error: {
          code: 'VOUCHER_INVALID',
          message: evaluation.message,
        },
        meta: createMockMeta(),
      });
    }

    return response(200).json({
      success: true,
      data: {
        ...mockPriceBreakdown,
        promoCode: evaluation.voucher.code,
        discountAmount: evaluation.discountAmount,
        grandTotal: evaluation.finalAmount,
      },
      meta: createMockMeta(),
    });
  }),
];

export const bookingHandlers: HttpHandler[] = [...bookingCoreHandlers, ...bookingExtrasHandlers];
