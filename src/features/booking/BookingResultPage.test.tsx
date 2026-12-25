import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearAuthSession,
  clearBookingAccessTokens,
  getBookingAccessToken,
  setAuthSession,
  setBookingAccessToken,
} from '@/api/authSession';
import * as bookingResultApi from '@/features/booking/api/bookingResultApi';
import { BookingResultPage } from '@/features/booking/BookingResultPage';
import { useBookingStore } from '@/stores/useBookingStore';
import '@/i18n';

function renderResultPage(pnrCode = 'VX8K9P', routePath?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const initialEntry = routePath ?? `/booking/result/${pnrCode}`;
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/" element={<div>HOME_PAGE</div>} />
          <Route path="/booking/result" element={<BookingResultPage />} />
          <Route path="/booking/result/:pnrCode" element={<BookingResultPage />} />
          <Route path="/flights" element={<div>FLIGHTS_PAGE</div>} />
          <Route path="/booking/checkout" element={<div>CHECKOUT_PAGE</div>} />
          <Route path="/lookup" element={<div>LOOKUP_PAGE</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const mockLookupResponse: bookingResultApi.BookingLookupData = {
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
};

describe('FE-14 BookingResultPage (SCR-07)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    sessionStorage.clear();
    clearAuthSession();
    clearBookingAccessTokens();
    bookingResultApi.clearBookingStatusMeta();
    useBookingStore.getState().resetBooking();
  });

  it('polls when PAID_PENDING_TICKET and stops once TICKETED', async () => {
    vi.useFakeTimers();

    const spy = vi
      .spyOn(bookingResultApi, 'fetchBookingStatus')
      .mockResolvedValueOnce({
        bookingId: 90012,
        pnrCode: 'VX8K9P',
        status: 'PAID_PENDING_TICKET',
        pollingIntervalSeconds: 3,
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

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      screen.getByText('Thanh toán thành công — Hệ thống đang xuất vé điện tử'),
    ).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText('Đặt vé thành công! Vé điện tử đã sẵn sàng')).toBeInTheDocument();
    expect(screen.getByText('738-2194850123')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);

    // Advance past several more polling intervals to prove polling stopped
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('renders itinerary summary (BR-14), payment summary, and Back to Home link on TICKETED', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
      contact: { email: 'an.nguyen@email.com' },
      paymentSummary: {
        paymentMethod: 'VNPAY_QR',
        paymentMethodLabel: 'VNPay QR',
        paidAmount: 2265000,
        transactionRef: 'TXN-992841',
      },
      segments: [
        {
          flightId: 10214,
          flightNumber: 'VN 214',
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          aircraftModel: 'Airbus A321',
          durationMinutes: 130,
          fareFamilyName: 'Eco Standard',
          departure: {
            airportCode: 'SGN',
            cityName: 'TP. Hồ Chí Minh',
            airportName: 'Tân Sơn Nhất',
            terminal: 'T1',
            localDateTime: '2026-12-10T23:00:00+07:00',
            displayTime: '23:00',
            displayDate: 'T5, 10/12/2026',
            timezoneLabel: 'GMT+7',
            dayOffset: 0,
          },
          arrival: {
            airportCode: 'HAN',
            cityName: 'Hà Nội',
            airportName: 'Nội Bài',
            terminal: 'T1',
            localDateTime: '2026-12-11T01:10:00+07:00',
            displayTime: '01:10',
            displayDate: 'T6, 11/12/2026',
            timezoneLabel: 'GMT+7',
            dayOffset: 1,
          },
        },
      ],
      tickets: [
        {
          bookingPassengerId: 1,
          bookingSegmentId: 1,
          ticketNumber: '7382194850123',
          formattedTicketNumber: '738-2194850123',
          passengerName: 'NGUYEN VAN AN',
          passengerType: 'ADT',
        },
      ],
    });

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByText('Tóm tắt hành trình')).toBeInTheDocument();
      expect(screen.getByText(/23:00 \(GMT\+7\)/)).toBeInTheDocument();
      expect(screen.getByText(/01:10 \(GMT\+7\)/)).toBeInTheDocument();
      expect(screen.getByText('+1 ngày')).toBeInTheDocument();
      expect(screen.getByText('VNPay QR')).toBeInTheDocument();
      expect(screen.getByText('2.265.000 ₫')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
    });
  });

  it('ticks TTL countdown every second, syncs StatusBadge to EXPIRED, and confirms once with server', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));

    const spy = vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValue({
      bookingId: 90025,
      pnrCode: 'VXTTL1',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      canRetryPayment: false,
      ttlExpiresAt: '2026-12-25T10:00:05Z',
      ttlRemainingSeconds: 5,
    });

    renderResultPage('VXTTL1');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText(/00:05/)).toBeInTheDocument();
    expect(document.querySelector('[data-slot="status-badge"]')).toHaveAttribute(
      'data-status',
      'PENDING_PAYMENT',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText(/00:03/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText('Đơn đặt chỗ đã hết hạn giữ chỗ')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="status-badge"]')).toHaveAttribute(
      'data-status',
      'EXPIRED',
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('adjusts ttlExpiresAt calculation using server clock offset (BR-08)', () => {
    const clientNow = new Date('2026-12-25T10:00:00Z').getTime();
    const serverClockOffsetMs = 120_000;
    const data: bookingResultApi.BookingStatusData = {
      bookingId: 90026,
      pnrCode: 'VXCLK1',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      ttlExpiresAt: '2026-12-25T10:05:00Z',
    };

    expect(
      bookingResultApi.getRemainingTtlSeconds(data, {
        nowMs: clientNow,
        serverClockOffsetMs,
      }),
    ).toBe(180);

    expect(bookingResultApi.getRemainingTtlSeconds(data, clientNow)).toBe(300);

    const relData: bookingResultApi.BookingStatusData = {
      bookingId: 90027,
      pnrCode: 'VXCLK2',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      ttlRemainingSeconds: 300,
    };
    expect(
      bookingResultApi.getRemainingTtlSeconds(relData, {
        receivedAtMs: clientNow,
        nowMs: clientNow + 120_000,
      }),
    ).toBe(180);
    expect(
      bookingResultApi.resolveResultUiState(relData, {
        receivedAtMs: clientNow,
        nowMs: clientNow + 400_000,
      }),
    ).toBe('EXPIRED');
  });

  it('falls back to polling when both TTL fields are missing on PENDING_PAYMENT', async () => {
    vi.useFakeTimers();

    const spy = vi
      .spyOn(bookingResultApi, 'fetchBookingStatus')
      .mockResolvedValueOnce({
        bookingId: 90028,
        pnrCode: 'VXNOTL',
        status: 'PENDING_PAYMENT',
        pollingIntervalSeconds: 3,
      })
      .mockResolvedValueOnce({
        bookingId: 90028,
        pnrCode: 'VXNOTL',
        status: 'EXPIRED',
        pollingIntervalSeconds: 3,
      });

    renderResultPage('VXNOTL');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('Đơn đặt chỗ đang chờ thanh toán')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Đơn đặt chỗ đã hết hạn giữ chỗ')).toBeInTheDocument();
  });

  it('downloads guest PDF successfully using saved checkout session and stores token', async () => {
    bookingResultApi.saveGuestCheckoutSession({
      pnrCode: 'VX8K9P',
      lastName: 'NGUYEN',
      email: 'an.nguyen@email.com',
    });

    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
    });

    const lookupSpy = vi
      .spyOn(bookingResultApi, 'lookupGuestBooking')
      .mockResolvedValueOnce(mockLookupResponse);

    const downloadSpy = vi
      .spyOn(bookingResultApi, 'downloadEticketPdfBlob')
      .mockResolvedValueOnce(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' }));

    await waitFor(() => {
      expect(lookupSpy).toHaveBeenCalledWith({
        pnrCode: 'VX8K9P',
        lastName: 'NGUYEN',
        email: 'an.nguyen@email.com',
      });
      expect(downloadSpy).toHaveBeenCalledWith('VX8K9P', 'btk_valid');
      expect(getBookingAccessToken('VX8K9P')).toBe('btk_valid');
    });

    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-pdf');
  });

  it('clears expired token from authSession and retries lookup once if cached token returns 401', async () => {
    // Expired token saved in store/session should be cleared on load
    setBookingAccessToken('btk_stale', 'VX8K9P');
    bookingResultApi.saveGuestCheckoutSession({
      pnrCode: 'VX8K9P',
      lastName: 'NGUYEN',
      email: 'an.nguyen@email.com',
      bookingToken: 'btk_cached_revoked',
      tokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    expect(getBookingAccessToken('VX8K9P')).toBe('btk_cached_revoked');

    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
    });

    const downloadSpy = vi
      .spyOn(bookingResultApi, 'downloadEticketPdfBlob')
      .mockRejectedValueOnce(new bookingResultApi.DownloadPdfError('Unauthorized', 401))
      .mockResolvedValueOnce(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

    const lookupSpy = vi
      .spyOn(bookingResultApi, 'lookupGuestBooking')
      .mockResolvedValueOnce({ ...mockLookupResponse, bookingToken: 'btk_refreshed' });

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' }));

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenNthCalledWith(1, 'VX8K9P', 'btk_cached_revoked');
      expect(lookupSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenNthCalledWith(2, 'VX8K9P', 'btk_refreshed');
      expect(getBookingAccessToken('VX8K9P')).toBe('btk_refreshed');
    });
  });

  it('retries PDF download with Bearer auth when authenticated member has stale guest token', async () => {
    setAuthSession({ accessToken: 'jwt_valid_member' });
    bookingResultApi.saveGuestCheckoutSession({
      pnrCode: 'VX8K9P',
      bookingToken: 'btk_stale_guest',
      tokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });

    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
    });

    const downloadSpy = vi
      .spyOn(bookingResultApi, 'downloadEticketPdfBlob')
      .mockRejectedValueOnce(new bookingResultApi.DownloadPdfError('Unauthorized', 401))
      .mockResolvedValueOnce(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' }));

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenNthCalledWith(1, 'VX8K9P', 'btk_stale_guest');
      expect(downloadSpy).toHaveBeenNthCalledWith(2, 'VX8K9P', undefined);
      expect(getBookingAccessToken('VX8K9P')).toBeNull();
    });
  });

  it('reads guest lookup credentials from useBookingStore when checkout session is absent', async () => {
    useBookingStore.setState({
      bookingCreated: {
        bookingId: 90012,
        pnrCode: 'VX8K9P',
        status: 'TICKETED',
        ttlExpiresAt: '2026-12-25T10:15:00Z',
        ttlRemainingSeconds: 900,
        contact: {
          fullName: 'TRAN MINH',
          email: 'store.guest@email.com',
          phone: '0901234567',
        },
        segments: [],
        passengers: [],
        priceBreakdown: {
          totalBaseFare: 1200000,
          totalTaxAndSurcharge: 250000,
          totalServiceFee: 50000,
          totalAncillary: 0,
          discountAmount: 0,
          grandTotal: 1500000,
          currency: 'VND',
        },
      },
      contact: {
        fullName: 'TRAN MINH',
        email: 'store.guest@email.com',
        phone: '0901234567',
      },
      passengers: [
        {
          tempId: 'pax-1',
          type: 'ADT',
          title: 'MR',
          lastName: 'TRAN',
          firstName: 'MINH',
          dob: '1992-05-10',
          nationality: 'VN',
        },
      ],
    });

    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
    });

    const lookupSpy = vi
      .spyOn(bookingResultApi, 'lookupGuestBooking')
      .mockResolvedValueOnce(mockLookupResponse);
    vi.spyOn(bookingResultApi, 'downloadEticketPdfBlob').mockResolvedValueOnce(
      new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderResultPage('VX8K9P');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tải vé điện tử (PDF)' }));

    await waitFor(() => {
      expect(lookupSpy).toHaveBeenCalledWith({
        pnrCode: 'VX8K9P',
        lastName: 'TRAN',
        email: 'store.guest@email.com',
      });
    });
  });

  it('shows auth error alert without calling PDF endpoint when guest has no credentials', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
    });

    const downloadSpy = vi.spyOn(bookingResultApi, 'downloadEticketPdfBlob');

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
    expect(downloadSpy).not.toHaveBeenCalled();
  });

  it('shows auth error alert and clears cached token when guest PDF download returns 401', async () => {
    bookingResultApi.saveGuestCheckoutSession({
      pnrCode: 'VX8K9P',
      email: 'an.nguyen@email.com',
    });

    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'TICKETED',
      pollingIntervalSeconds: 3,
      contact: { email: 'an.nguyen@email.com' },
    });

    vi.spyOn(bookingResultApi, 'lookupGuestBooking').mockResolvedValueOnce(mockLookupResponse);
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
    expect(getBookingAccessToken('VX8K9P')).toBeNull();
  });

  it('renders dedicated 404 Not Found state for BOOKING_NOT_FOUND', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockRejectedValueOnce(
      new bookingResultApi.BookingStatusError('Booking not found', 404, 'BOOKING_NOT_FOUND'),
    );

    renderResultPage('NOPE99');

    await waitFor(() => {
      expect(screen.getByText('Không tìm thấy đơn đặt chỗ')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Tra cứu đặt chỗ' })).toHaveAttribute(
        'href',
        '/lookup?pnr=NOPE99',
      );
    });
  });

  it('renders missing PNR state when visiting /booking/result without PNR', () => {
    renderResultPage('', '/booking/result');
    expect(screen.getByText('Không tìm thấy mã đặt chỗ trong đường dẫn.')).toBeInTheDocument();
  });

  it('renders TICKETING_FAILED SLA 30-minute banner with reason', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90015,
      pnrCode: 'VX9M2K',
      status: 'TICKETING_FAILED',
      pollingIntervalSeconds: 3,
      ticketingFailureInfo: {
        transactionRef: 'TXN-FAIL-99',
        slaMinutes: 30,
        supportHotline: '1900 888 684',
        reason: 'GDS timeout during issue',
      },
    });

    renderResultPage('VX9M2K');

    await waitFor(() => {
      expect(screen.getByText('Đang xử lý xuất vé thủ công (SLA 30 phút)')).toBeInTheDocument();
      expect(screen.getByText('1900 888 684')).toBeInTheDocument();
      expect(screen.getByText(/GDS timeout during issue/)).toBeInTheDocument();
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

  it('renders retry banner for PENDING_PAYMENT when canRetryPayment=true with reason', async () => {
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

  it('renders retry banner with default message when canRetryPayment=true without reason', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90030,
      pnrCode: 'VX1R2U',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      canRetryPayment: true,
      ttlRemainingSeconds: 300,
      lastPaymentFailureReason: null,
    });

    renderResultPage('VX1R2U');

    await waitFor(() => {
      expect(screen.getByText('Thanh toán chưa hoàn tất')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thử thanh toán lại' })).toBeEnabled();
    });
  });

  it('hides retry button when canRetryPayment=false even with lastPaymentFailureReason', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90031,
      pnrCode: 'VX1R2N',
      status: 'PENDING_PAYMENT',
      pollingIntervalSeconds: 3,
      canRetryPayment: false,
      ttlRemainingSeconds: 300,
      lastPaymentFailureReason: 'Card declined',
    });

    renderResultPage('VX1R2N');

    await waitFor(() => {
      expect(screen.getByText('Thanh toán chưa hoàn tất')).toBeInTheDocument();
      expect(screen.getByText('Card declined')).toBeInTheDocument();
      expect(
        screen.getByText(/Hiện không thể thử thanh toán lại cho đơn đặt chỗ này/),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Thử thanh toán lại' })).not.toBeInTheDocument();
  });

  it('renders waiting banner (not error) when canRetryPayment=false without failure', async () => {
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

  it('renders CANCELLED banner', async () => {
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

  it('renders OTHER_STATUS banner for post-booking statuses like REFUNDED', async () => {
    vi.spyOn(bookingResultApi, 'fetchBookingStatus').mockResolvedValueOnce({
      bookingId: 90021,
      pnrCode: 'VX7R1F',
      status: 'REFUNDED',
      pollingIntervalSeconds: 3,
    });

    renderResultPage('VX7R1F');

    await waitFor(() => {
      expect(screen.getByText('Trạng thái đơn đặt chỗ đã cập nhật')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Quản lý đặt chỗ' })).toBeInTheDocument();
    });
  });
});
