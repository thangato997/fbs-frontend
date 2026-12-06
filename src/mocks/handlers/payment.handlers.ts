import { HttpResponse, type HttpHandler } from 'msw';
import { createMockMeta, mockFlightSegmentSummary, mockIssuedTicket, openapiHttp } from '../http';

export const paymentHandlers: HttpHandler[] = [
  openapiHttp.post('/public/payments/initiate', async ({ request, response }) => {
    const body = await request.json();
    return response(200).json({
      success: true,
      data: {
        paymentId: 88001,
        transactionRef: 'TXN-992841',
        bookingId: body.bookingId,
        pnrCode: 'VX8K9P',
        paymentMethod: body.paymentMethod,
        amount: 2265000,
        currency: 'VND',
        status: 'PENDING',
        paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=TXN-992841',
        qrCodeData: '00020101021238570010A000000727012700069704360113TXN992841',
        qrImageUrl: null,
        ttlExpiresAt: new Date(Date.now() + 900_000).toISOString(),
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/webhooks/payments/{gateway}', ({ response }) =>
    response(200).json({
      success: true,
      data: {
        received: true,
        transactionRef: 'TXN-992841',
        bookingStatus: 'PAID_PENDING_TICKET',
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/public/bookings/{pnrCode}/status', ({ params, response }) =>
    response(200).json({
      success: true,
      data: {
        bookingId: 90012,
        pnrCode: params.pnrCode,
        status: 'TICKETED',
        pollingIntervalSeconds: 3,
        ttlExpiresAt: null,
        ttlRemainingSeconds: null,
        canRetryPayment: false,
        lastPaymentFailureReason: null,
        ticketingFailureInfo: null,
        contact: {
          email: 'an.nguyen@email.com',
          maskedPhone: '0909***888',
        },
        paymentSummary: {
          paymentMethod: 'VNPAY_QR',
          paymentMethodLabel: 'VNPay QR',
          paidAmount: 2265000,
          transactionRef: 'TXN-992841',
          paidAt: '2026-12-10T09:32:00Z',
        },
        segments: [
          {
            ...mockFlightSegmentSummary,
            fareFamilyName: 'Eco Standard',
            stopsCount: 0,
            segmentStatus: 'Confirmed',
          },
        ],
        tickets: [mockIssuedTicket],
        eTicketPdfUrl: `/api/v1/public/bookings/${params.pnrCode}/eticket.pdf`,
        qrVerificationPayload: `FBS:${params.pnrCode}:7382194850123`,
        resendLimitPerHour: 3,
        resendCountThisHour: 0,
      },
      meta: createMockMeta(),
    }),
  ),

  openapiHttp.get('/public/bookings/{pnrCode}/eticket.pdf', ({ params, response }) => {
    const pdfContent = new TextEncoder().encode(
      `%PDF-1.4\n% FBS Mock E-Ticket ${params.pnrCode}\n`,
    );
    const pdfBuffer = pdfContent.buffer.slice(
      pdfContent.byteOffset,
      pdfContent.byteOffset + pdfContent.byteLength,
    );
    return response.untyped(
      HttpResponse.arrayBuffer(pdfBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="eticket-${params.pnrCode}.pdf"`,
        },
      }),
    );
  }),

  openapiHttp.post(
    '/public/bookings/{pnrCode}/vat-invoice',
    async ({ params, request, response }) => {
      const body = await request.json();
      const now = new Date();
      return response(200).json({
        success: true,
        data: {
          pnrCode: params.pnrCode,
          taxCode: body.taxCode,
          companyName: body.companyName,
          address: body.address,
          email: body.email,
          status: 'TAX_VERIFIED',
          requestedAt: now.toISOString(),
          deadlineAt: new Date(now.getTime() + 72 * 3_600_000).toISOString(),
        },
        meta: createMockMeta(),
      });
    },
  ),
];
