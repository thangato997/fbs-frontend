import type { HttpHandler } from 'msw';
import {
  createMockMeta,
  mockFlightSegmentSummary,
  mockIssuedTicket,
  mockPriceBreakdown,
  openapiHttp,
} from '../http';

export const mmbHandlers: HttpHandler[] = [
  openapiHttp.post('/public/bookings/lookup', async ({ request, response }) => {
    const body = await request.json();
    const pnrCode = body.pnrCode.toUpperCase();
    return response(200).json({
      success: true,
      data: {
        bookingToken: `btk_mock_${pnrCode.toLowerCase()}`,
        tokenExpiresInSeconds: 1800,
        bookingId: 90012,
        pnrCode,
        status: 'TICKETED',
        contact: {
          fullName: 'NGUYEN VAN AN',
          email: body.email ?? 'an.nguyen@email.com',
          phone: '0909888684',
        },
        segments: [
          {
            ...mockFlightSegmentSummary,
            segmentId: 6001,
            fareFamilyName: 'Eco Standard',
          },
        ],
        passengers: [
          {
            passengerId: 7001,
            type: 'ADT',
            title: 'MR',
            fullNameIata: 'NGUYEN VAN AN',
            dob: '1995-08-15',
            seatNumber: '12B',
            totalCheckedBaggageKg: 43,
            hasInsurance: true,
          },
        ],
        tickets: [mockIssuedTicket],
        priceBreakdown: mockPriceBreakdown,
        paymentSummary: {
          paymentMethod: 'VNPAY_QR',
          paymentMethodLabel: 'VNPay QR',
          paidAmount: 2265000,
          paidAt: '2026-12-10T09:32:00Z',
        },
        eligibleActions: {
          canDownloadEticket: true,
          canResendEticket: true,
          resendRemainingThisHour: 3,
          canRegisterVat: true,
          vatDeadlineAt: '2026-12-13T09:32:00Z',
          canBuyAncillary: true,
          ancillaryDisabledReason: null,
          canExchange: true,
          exchangeDisabledReason: null,
          canRefund: true,
          refundDisabledReason: null,
        },
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post(
    '/public/bookings/{pnrCode}/resend-eticket',
    async ({ params, request, response }) => {
      const body = await request.json().catch(() => undefined);
      return response(200).json({
        success: true,
        data: {
          pnrCode: params.pnrCode,
          sentChannels: body?.channels ?? ['EMAIL', 'SMS'],
          sentToEmail: 'an.nguyen@email.com',
          sentToPhoneMasked: '0909***888',
          remainingAttemptsThisHour: 2,
          limitPerHour: 3,
        },
        meta: createMockMeta(),
      });
    },
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/ancillaries', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        pnrCode: params.pnrCode,
        additionalAmount: 280000,
        currency: 'VND',
        transactionRef: 'TXN-ADD-10291',
        paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=TXN-ADD-10291',
        qrCodeData: null,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/irops/confirm', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        pnrCode: params.pnrCode,
        previousStatus: 'SCHEDULE_CHANGED',
        status: 'TICKETED',
        gdsReconfirmed: true,
        confirmedDepartureLocal: '11:30 · 10/12/2026 (GMT+7)',
        message: 'Đã xác nhận lịch bay mới trên hệ thống GDS.',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/exchange/quote', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        quoteToken: 'exq_88421a',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        pnrCode: params.pnrCode,
        isInvoluntaryIrops: false,
        oldFlightSummary: 'VN 214 · SGN → HAN · 07:00 10/12/2026 · Eco Standard',
        newFlightSummary: 'VN 218 · SGN → HAN · 10:00 12/12/2026 · Eco Standard',
        oldFareAmount: 2090000,
        newFareAmount: 2290000,
        fixedChangeFee: 360000,
        fareDifference: 200000,
        totalExchangeFee: 560000,
        currency: 'VND',
        note: 'Nếu giá mới thấp hơn giá cũ, phần chênh lệch âm không được hoàn lại.',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/exchange', ({ params, response }) =>
    response(201).json({
      success: true,
      data: {
        requestId: 40021,
        pnrCode: params.pnrCode,
        requestType: 'EXCHANGE',
        status: 'COMPLETED',
        bookingStatus: 'EXCHANGED',
        totalExchangeFee: 560000,
        currency: 'VND',
        paymentUrl: null,
        newTicketNumbers: ['7382194859999'],
        routedToCsQueue: false,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/refund/quote', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        pnrCode: params.pnrCode,
        isInvoluntaryIrops: false,
        originalPaidAmount: 2090000,
        airlinePenaltyFee: 500000,
        systemServiceFee: 100000,
        estimatedRefundAmount: 1490000,
        refundMethodLabel: 'VNPay QR',
        estimatedProcessingDays: '7–15 ngày làm việc',
        currency: 'VND',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.post('/public/bookings/{pnrCode}/refund', ({ params, response }) =>
    response(201).json({
      success: true,
      data: {
        refundRequestId: 40022,
        pnrCode: params.pnrCode,
        bookingStatus: 'REFUND_REQUESTED',
        requestStatus: 'PENDING',
        estimatedRefundAmount: 1490000,
        currency: 'VND',
        submittedAt: new Date().toISOString(),
      },
      meta: createMockMeta(),
    }),
  ),
];
