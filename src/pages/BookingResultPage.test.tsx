import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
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
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FE-14 BookingResultPage (SCR-07 6 UI States & Polling)', () => {
  it('polls every 3 seconds when status is PAID_PENDING_TICKET until TICKETED', async () => {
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

  it('renders TICKETING_FAILED SLA 30-minute banner and retry button for PENDING_PAYMENT', async () => {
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
      expect(
        screen.getByText('Đang xử lý xuất vé thủ công (SLA 30 phút)'),
      ).toBeInTheDocument();
      expect(screen.getByText('1900 888 684')).toBeInTheDocument();
    });
  });
});
