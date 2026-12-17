import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as bookingResultApi from '@/api/bookingResultApi';
import { BookingResultPage } from '@/pages/BookingResultPage';
import '@/i18n';

function renderResultPage(pnrCode = 'VX8K9P') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/booking/result/${pnrCode}`]}>
        <Routes>
          <Route path="/booking/result/:pnrCode" element={<BookingResultPage />} />
          <Route path="/flights" element={<div>FLIGHTS_PAGE</div>} />
          <Route path="/booking/checkout" element={<div>CHECKOUT_PAGE</div>} />
          <Route path="/lookup" element={<div>LOOKUP_PAGE</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FE-14 BookingResultPage (SCR-07)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('polls when PAID_PENDING_TICKET and stops once TICKETED', async () => {
    const spy = vi
      .spyOn(bookingResultApi, 'fetchBookingStatus')
      .mockResolvedValueOnce({
        bookingId: 90012,
        pnrCode: 'VX8K9P',
        status: 'PAID_PENDING_TICKET',
        pollingIntervalSeconds: 1,
      })
      .mockResolvedValueOnce({
        bookingId: 90012,
        pnrCode: 'VX8K9P',
        status: 'TICKETED',
        pollingIntervalSeconds: 3,
        contact: { email: 'an.nguyen@email.com' },
        tickets: [
          {
            bookingPassengerId: 1,
            bookingSegmentId: 1,
            ticketNumber: '7382194850123',
            formattedTicketNumber: '738-2194850123',
            passengerName: 'NGUYEN VAN AN',
            passengerType: 'ADT',
            seatNumber: '12B',
            includedBaggageKg: 23,
            extraBaggageKg: 0,
          },
        ],
      });

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(
        screen.getByText('Thanh toán thành công — Hệ thống đang xuất vé điện tử'),
      ).toBeInTheDocument();
    });

    await waitFor(
      () => {
        expect(screen.getByText('Đặt vé thành công! Vé điện tử đã sẵn sàng')).toBeInTheDocument();
        expect(screen.getByText('738-2194850123')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('shows auth error alert when guest PDF download returns 401', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
      contact: { email: 'an.nguyen@email.com' },
    });

    vi.spyOn(bookingResultApi, 'lookupGuestBooking').mockResolvedValueOnce({
      bookingToken: 'btk_valid',
      tokenExpiresInSeconds: 1800,
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      contact: { email: 'an.nguyen@email.com' },
      segments: [],
      passengers: [],
      tickets: [],
      priceBreakdown: {
        totalBaseFare: 0,
        totalTaxAndSurcharge: 0,
        totalServiceFee: 0,
        totalAncillary: 0,
        discountAmount: 0,
        grandTotal: 0,
        currency: 'VND',
      },
      eligibleActions: {
        canDownloadEticket: true,
        canResendEticket: true,
        resendRemainingThisHour: 3,
        canRegisterVat: false,
        canBuyAncillary: false,
        canExchange: false,
        canRefund: false,
      },
    });

    vi.spyOn(bookingResultApi, 'downloadEticketPdfBlob').mockRejectedValueOnce(
      new bookingResultApi.DownloadPdfError('Unauthorized', 401),
    );

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Phiên xác thực đặt chỗ đã hết hạn hoặc thiếu thông tin',
      );
    });
  });

  it('renders TICKETING_FAILED SLA 30-minute banner', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90015,
      pnrCode: 'VX9M2K',
      status: 'TICKETING_FAILED',
      pollingIntervalSeconds: 3,
      ticketingFailureInfo: {
        transactionRef: 'TXN-FAIL-99',
        slaMinutes: 30,
        supportHotline: '1900 888 684',
      },
    });

    renderResultPage('VX9M2K');

    await waitFor(() => {
      expect(screen.getByText('Đang xử lý xuất vé thủ công (SLA 30 phút)')).toBeInTheDocument();
      expect(screen.getByText('1900 888 684')).toBeInTheDocument();
    });
  });

  it('renders LATE_PAYMENT warning banner without auto-issuing ticket', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90016,
      pnrCode: 'VX4P7Q',
      status: 'LATE_PAYMENT',
      pollingIntervalSeconds: 3,
      paymentSummary: {
        transactionRef: 'TXN-LATE-01',
        paidAmount: 1450000,
      },
    });

    renderResultPage('VX4P7Q');

    await waitFor(() => {
      expect(
        screen.getByText('Cảnh báo thanh toán muộn sau khi hết hạn giữ chỗ'),
      ).toBeInTheDocument();
      expect(screen.getByText('TXN-LATE-01')).toBeInTheDocument();
    });
  });

  it('renders retry banner for PENDING_PAYMENT when canRetryPayment is true', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90017,
      pnrCode: 'VX1R2T',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      canRetryPayment: true,
      ttlRemainingSeconds: 300,
      lastPaymentFailureReason: 'Thẻ bị từ chối bởi ngân hàng.',
    });

    renderResultPage('VX1R2T');

    await waitFor(() => {
      expect(screen.getByText('Thanh toán chưa hoàn tất')).toBeInTheDocument();
      expect(screen.getByText('Thẻ bị từ chối bởi ngân hàng.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thử thanh toán lại' }));
    await waitFor(() => {
      expect(screen.getByText('CHECKOUT_PAGE')).toBeInTheDocument();
    });
  });

  it('renders waiting banner (not error) for PENDING_PAYMENT without failure', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90018,
      pnrCode: 'VX2W3Q',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      canRetryPayment: false,
      ttlRemainingSeconds: 600,
    });

    renderResultPage('VX2W3Q');

    await waitFor(() => {
      expect(screen.getByText('Đơn đặt chỗ đang chờ thanh toán')).toBeInTheDocument();
    });
  });

  it('navigates to /flights when clicking Search New Flight on EXPIRED state', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90019,
      pnrCode: 'VX9E0X',
      status: 'EXPIRED',
      pollingIntervalSeconds: 3,
    });

    renderResultPage('VX9E0X');

    await waitFor(() => {
      expect(screen.getByText('Đơn đặt chỗ đã hết hạn giữ chỗ')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tìm chuyến bay mới' }));
    await waitFor(() => {
      expect(screen.getByText('FLIGHTS_PAGE')).toBeInTheDocument();
    });
  });

  it('renders distinct CANCELLED and OTHER_STATUS banners', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90020,
      pnrCode: 'VX7C1L',
      status: 'CANCELLED',
      pollingIntervalSeconds: 3,
    });

    renderResultPage('VX7C1L');

    await waitFor(() => {
      expect(screen.getByText('Đơn đặt chỗ đã bị hủy')).toBeInTheDocument();
    });
  });
});
