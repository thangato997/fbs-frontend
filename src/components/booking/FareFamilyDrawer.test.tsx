import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import * as fareApi from '@/api/fareApi';
import { FareFamilyDrawer } from '@/components/booking/FareFamilyDrawer';
import '@/i18n';

const mockItinerary = {
  itineraryId: 'itin_vn214',
  segmentIndex: 0,
  isInternational: false,
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  primaryFlightNumber: 'VN 214',
  aircraftModel: 'Airbus A321',
  departure: {
    airportCode: 'SGN',
    cityName: 'TP. Hồ Chí Minh',
    airportName: 'Tân Sơn Nhất',
    localDateTime: '2026-12-20T07:00:00+07:00',
    displayTime: '07:00',
    timezoneLabel: 'GMT+7',
    dayOffset: 0,
  },
  arrival: {
    airportCode: 'HAN',
    cityName: 'Hà Nội',
    airportName: 'Nội Bài',
    localDateTime: '2026-12-20T09:10:00+07:00',
    displayTime: '09:10',
    timezoneLabel: 'GMT+7',
    dayOffset: 0,
  },
  totalDurationMinutes: 130,
  durationDisplay: '2g 10p',
  stopsCount: 0,
  stopSummaryText: 'Bay thẳng',
  lowestAllInPrice: 1690000,
  currency: 'VND',
  segments: [
    {
      flightId: 10214,
      flightNumber: 'VN 214',
      airlineCode: 'VN',
      airlineName: 'Vietnam Airlines',
      aircraftModel: 'Airbus A321',
      departure: {
        airportCode: 'SGN',
        cityName: 'TP. Hồ Chí Minh',
        airportName: 'Tân Sơn Nhất',
        localDateTime: '2026-12-20T07:00:00+07:00',
        displayTime: '07:00',
        timezoneLabel: 'GMT+7',
        dayOffset: 0,
      },
      arrival: {
        airportCode: 'HAN',
        cityName: 'Hà Nội',
        airportName: 'Nội Bài',
        localDateTime: '2026-12-20T09:10:00+07:00',
        displayTime: '09:10',
        timezoneLabel: 'GMT+7',
        dayOffset: 0,
      },
      durationMinutes: 130,
    },
  ],
  fareFamilies: [
    {
      fareClassId: 3001,
      classCode: 'ECO_LITE',
      fareFamilyName: 'Eco Lite',
      cabinClass: 'ECONOMY' as const,
      isPopular: false,
      baseFare: 1100000,
      taxAmount: 350000,
      surcharge: 180000,
      serviceFee: 60000,
      totalAllInPerAdult: 1690000,
      totalAllInAllPassengers: 1690000,
      currency: 'VND',
      seatsAvailable: 12,
      carryOnKg: 7,
      checkedBaggageKg: 0,
      seatSelectionFree: false,
      refundable: false,
      exchangeable: true,
      exchangeFee: 450000,
      highlights: [],
    },
    {
      fareClassId: 3002,
      classCode: 'ECO_STANDARD',
      fareFamilyName: 'Eco Standard',
      cabinClass: 'ECONOMY' as const,
      isPopular: true,
      baseFare: 1450000,
      taxAmount: 440000,
      surcharge: 140000,
      serviceFee: 60000,
      totalAllInPerAdult: 2090000,
      totalAllInAllPassengers: 2090000,
      currency: 'VND',
      seatsAvailable: 8,
      carryOnKg: 12,
      checkedBaggageKg: 23,
      seatSelectionFree: false,
      refundable: true,
      refundFee: 500000,
      exchangeable: true,
      exchangeFee: 360000,
      highlights: [],
    },
  ],
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('FE-08 FareFamilyDrawer & Re-pricing Modal', () => {
  it('opens PRICE_CHANGED modal on 409 conflict and proceeds only after accepting new price', async () => {
    const conflictError = new AxiosError(
      'Conflict',
      '409',
      undefined,
      undefined,
      {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: 'PRICE_CHANGED',
            message: 'Giá vé đã thay đổi từ 2.090.000 ₫ thành 2.290.000 ₫.',
            repriceChange: {
              oldTotalAmount: 2090000,
              newTotalAmount: 2290000,
              priceDifference: 200000,
              newRepriceToken: 'rp_new_999',
            },
          },
          meta: { timestamp: '2026-12-16T10:00:00Z', requestId: 'req_1' },
        },
      },
    );

    vi.spyOn(fareApi, 'postRepriceItinerary').mockRejectedValueOnce(conflictError);

    const onProceed = vi.fn();
    renderWithQuery(
      <FareFamilyDrawer
        open
        onOpenChange={vi.fn()}
        itinerary={mockItinerary}
        passengers={{ adult: 1, child: 0, infant: 0 }}
        onProceedToBooking={onProceed}
      />,
    );

    expect(screen.getByText('Eco Lite')).toBeInTheDocument();
    expect(screen.getByText('Eco Standard')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));

    await waitFor(() => {
      expect(screen.getByText('Giá vé vừa được cập nhật từ hãng hàng không')).toBeInTheDocument();
    });

    expect(onProceed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý giá mới' }));
    expect(onProceed).toHaveBeenCalledTimes(1);
    expect(onProceed.mock.calls[0]?.[0]?.repriceData.repriceToken).toBe('rp_new_999');
  });
});
