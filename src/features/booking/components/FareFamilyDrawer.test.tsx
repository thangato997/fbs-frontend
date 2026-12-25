import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '@/api/generated/schema';
import '@/i18n';
import * as fareApi from '../api/fareApi';
import { FareFamilyDrawer, type FareFamilyDrawerProps } from './FareFamilyDrawer';
import type { RepricePriceChangePayload } from './RepriceConflictModal';

type Itinerary = components['schemas']['FlightItineraryCard'];
type FareOption = components['schemas']['FareFamilyOption'];
type RepriceData = components['schemas']['RepriceData'];

const endpoint = (airportCode: string) => ({
  airportCode,
  cityName: 'City',
  airportName: 'Airport',
  localDateTime: '2026-12-20T07:00:00+07:00',
  displayTime: '07:00',
  timezoneLabel: 'GMT+7',
  dayOffset: 0,
});

const makeSegment = (flightId: number): Itinerary['segments'][number] => ({
  flightId,
  flightNumber: `VN ${flightId}`,
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  aircraftModel: 'Airbus A321',
  departure: endpoint('SGN'),
  arrival: endpoint('HAN'),
  durationMinutes: 130,
});

const makeFare = (
  fareClassId: number,
  fareFamilyName: string,
  overrides: Partial<FareOption> = {},
): FareOption => ({
  fareClassId,
  classCode: `ECO_${fareClassId}`,
  fareFamilyName,
  cabinClass: 'ECONOMY',
  isPopular: false,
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
  ...overrides,
});

const makeItinerary = (overrides: Partial<Itinerary> = {}): Itinerary => ({
  itineraryId: 'itin_vn214',
  segmentIndex: 0,
  isInternational: false,
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  primaryFlightNumber: 'VN 214',
  aircraftModel: 'Airbus A321',
  departure: endpoint('SGN'),
  arrival: endpoint('HAN'),
  totalDurationMinutes: 130,
  durationDisplay: '2g 10p',
  stopsCount: 0,
  stopSummaryText: 'Bay thẳng',
  lowestAllInPrice: 1690000,
  currency: 'VND',
  segments: [makeSegment(10214)],
  fareFamilies: [
    makeFare(3001, 'Eco Lite', {
      baseFare: 1100000,
      taxAmount: 350000,
      surcharge: 180000,
      totalAllInPerAdult: 1690000,
      totalAllInAllPassengers: 1690000,
      seatsAvailable: 12,
      carryOnKg: 7,
      checkedBaggageKg: 0,
      refundable: false,
      refundFee: null,
      exchangeFee: 450000,
    }),
    makeFare(3002, 'Eco Standard', { isPopular: true }),
  ],
  ...overrides,
});

const makeRepriceData = (overrides: Partial<RepriceData> = {}): RepriceData => ({
  repriceToken: 'rp_ok',
  expiresAt: '2026-12-20T07:15:00Z',
  priceChanged: false,
  isInternational: false,
  segments: [
    {
      flightId: 10214,
      fareClassId: 3002,
      fareFamilyName: 'Eco Standard',
      flightNumber: 'VN 214',
      airlineCode: 'VN',
      airlineName: 'Vietnam Airlines',
      aircraftModel: 'Airbus A321',
      departure: endpoint('SGN'),
      arrival: endpoint('HAN'),
      seatsAvailable: 8,
    },
  ],
  priceBreakdown: {
    totalBaseFare: 1450000,
    totalTaxAndSurcharge: 580000,
    totalServiceFee: 60000,
    totalAllInAmount: 2090000,
    currency: 'VND',
    passengerBreakdown: [],
  },
  ...overrides,
});

function makeConflictError(
  code: 'PRICE_CHANGED' | 'OUT_OF_SEATS',
  options: {
    repriceChange?: Partial<RepricePriceChangePayload> | null;
    message?: string;
    timestamp?: string;
  } = {},
): fareApi.RepriceApiError {
  const message =
    options.message ??
    (code === 'PRICE_CHANGED' ? 'Giá vé đã thay đổi.' : 'Hạng vé bạn chọn vừa hết chỗ trống.');
  const repriceChange =
    code === 'PRICE_CHANGED' && options.repriceChange !== null
      ? {
          oldTotalAmount: 2090000,
          newTotalAmount: 2290000,
          priceDifference: 200000,
          newRepriceToken: 'rp_new_999',
          expiresAt: '2026-12-16T11:00:00Z',
          ...(options.repriceChange ?? {}),
        }
      : undefined;

  return new fareApi.RepriceApiError(message, 409, {
    success: false,
    error: {
      code,
      message,
      ...(repriceChange ? { repriceChange } : {}),
    },
    meta: { timestamp: options.timestamp ?? '2026-12-16T10:00:00Z', requestId: 'req_1' },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function renderWithQuery(ui: ReactElement, client = makeQueryClient()) {
  return { ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>), client };
}

function renderDrawer(overrides: Partial<FareFamilyDrawerProps> = {}, client = makeQueryClient()) {
  const props: FareFamilyDrawerProps = {
    open: true,
    onOpenChange: vi.fn(),
    itinerary: makeItinerary(),
    passengers: { adult: 1, child: 0, infant: 0 },
    onProceedToBooking: vi.fn(),
    ...overrides,
  };
  return { ...renderWithQuery(<FareFamilyDrawer {...props} />, client), props };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FE-08 FareFamilyDrawer & Re-pricing', () => {
  it('gửi re-price cho mọi segment của mọi leg đã chọn', async () => {
    const outbound = makeItinerary({
      itineraryId: 'itin_out',
      segments: [makeSegment(10214), makeSegment(10215)],
      fareFamilies: [
        makeFare(3001, 'Eco Lite', {
          totalAllInPerAdult: 1690000,
          totalAllInAllPassengers: 1690000,
        }),
      ],
    });
    const returnLeg = makeItinerary({
      itineraryId: 'itin_ret',
      segments: [makeSegment(20214), makeSegment(20215)],
      fareFamilies: [
        makeFare(3101, 'Eco Lite'),
        makeFare(3102, 'Eco Standard', { isPopular: true }),
      ],
    });
    const spy = vi
      .spyOn(fareApi, 'postRepriceItinerary')
      .mockResolvedValueOnce(makeRepriceData({ repriceToken: 'rp_all_legs' }));
    const onProceed = vi.fn();

    renderDrawer({
      itinerary: returnLeg,
      additionalLegs: [{ itinerary: outbound, selectedFare: outbound.fareFamilies[0]! }],
      onProceedToBooking: onProceed,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));

    expect(spy.mock.calls[0]![0].selectedSegments).toEqual([
      { flightId: 10214, fareClassId: 3001, quotedTotalAmount: 845000 },
      { flightId: 10215, fareClassId: 3001, quotedTotalAmount: 845000 },
      { flightId: 20214, fareClassId: 3102, quotedTotalAmount: 1045000 },
      { flightId: 20215, fareClassId: 3102, quotedTotalAmount: 1045000 },
    ]);

    await waitFor(() => expect(onProceed).toHaveBeenCalledTimes(1));
    const payload = onProceed.mock.calls[0]![0];
    expect(payload.repriceData.repriceToken).toBe('rp_all_legs');
    expect(payload.acceptedPriceChange).toBeUndefined();
    expect(payload.legSelections).toHaveLength(2);
  });

  it('khóa thao tác khi re-price pending và dùng snapshot ban đầu', async () => {
    const pending = deferred<RepriceData>();
    const spy = vi
      .spyOn(fareApi, 'postRepriceItinerary')
      .mockImplementationOnce(() => pending.promise);
    const onOpenChange = vi.fn();
    const onProceed = vi.fn();
    renderDrawer({ onOpenChange, onProceedToBooking: onProceed });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Đang kiểm tra giá vé...' })).toBeDisabled(),
    );

    const selectButton = screen.getByRole('button', { name: 'Chọn gói này' });
    expect(selectButton).toBeDisabled();
    fireEvent.click(selectButton);

    for (const closeButton of screen.getAllByRole('button', { name: 'Đóng ngăn kéo' })) {
      fireEvent.click(closeButton);
    }
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve(makeRepriceData());
      await pending.promise;
    });

    await waitFor(() => expect(onProceed).toHaveBeenCalledTimes(1));
    expect(onProceed.mock.calls[0]![0].selectedFare.fareClassId).toBe(3002);
  });

  it('bỏ qua kết quả nếu drawer đã đóng từ parent khi request đang chạy', async () => {
    const pending = deferred<RepriceData>();
    vi.spyOn(fareApi, 'postRepriceItinerary').mockImplementationOnce(() => pending.promise);
    const client = makeQueryClient();
    const onProceed = vi.fn();
    const baseProps: FareFamilyDrawerProps = {
      open: true,
      onOpenChange: vi.fn(),
      itinerary: makeItinerary(),
      passengers: { adult: 1, child: 0, infant: 0 },
      onProceedToBooking: onProceed,
    };

    const view = renderWithQuery(<FareFamilyDrawer {...baseProps} />, client);
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));

    view.rerender(
      <QueryClientProvider client={client}>
        <FareFamilyDrawer {...baseProps} open={false} />
      </QueryClientProvider>,
    );

    await act(async () => {
      pending.resolve(makeRepriceData());
      await pending.promise;
    });
    expect(onProceed).not.toHaveBeenCalled();
  });

  it('hiển thị lỗi và cho phép thử lại khi re-price lỗi non-409', async () => {
    const spy = vi
      .spyOn(fareApi, 'postRepriceItinerary')
      .mockRejectedValueOnce(new fareApi.RepriceApiError('Backend exploded', 500))
      .mockResolvedValueOnce(makeRepriceData({ repriceToken: 'rp_retry_ok' }));
    const onProceed = vi.fn();
    renderDrawer({ onProceedToBooking: onProceed });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Backend exploded');
    expect(onProceed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onProceed).toHaveBeenCalledTimes(1));
    expect(spy.mock.calls[1]![0].selectedSegments[0]!.fareClassId).toBe(3002);
  });

  it('409 PRICE_CHANGED thiếu repriceChange hiển thị lỗi chung, không báo hết chỗ', async () => {
    vi.spyOn(fareApi, 'postRepriceItinerary').mockRejectedValueOnce(
      makeConflictError('PRICE_CHANGED', {
        repriceChange: null,
        message: 'Thiếu dữ liệu giá mới.',
      }),
    );
    const onProceed = vi.fn();
    renderDrawer({ onProceedToBooking: onProceed });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Thiếu dữ liệu giá mới.');
    expect(screen.queryByText('Hạng vé đã hết chỗ')).not.toBeInTheDocument();
    expect(onProceed).not.toHaveBeenCalled();
  });

  it('hiển thị OUT_OF_SEATS đúng, không lặp message và gọi callback chọn chuyến khác', async () => {
    vi.spyOn(fareApi, 'postRepriceItinerary').mockRejectedValueOnce(
      makeConflictError('OUT_OF_SEATS', { message: 'Hạng vé bạn chọn vừa hết chỗ trống.' }),
    );
    const onOpenChange = vi.fn();
    const onChooseAnotherFlight = vi.fn();
    const onProceed = vi.fn();
    renderDrawer({ onOpenChange, onChooseAnotherFlight, onProceedToBooking: onProceed });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));
    await screen.findByText('Hạng vé đã hết chỗ');

    expect(screen.getAllByText('Hạng vé bạn chọn vừa hết chỗ trống.')).toHaveLength(1);
    expect(onProceed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại danh sách chuyến bay' }));
    expect(onChooseAnotherFlight).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('PRICE_CHANGED accept chuyển tiếp accepted quote của server, không tự tạo RepriceData', async () => {
    vi.spyOn(fareApi, 'postRepriceItinerary').mockRejectedValueOnce(
      makeConflictError('PRICE_CHANGED'),
    );
    const onProceed = vi.fn();
    renderDrawer({ onProceedToBooking: onProceed });

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));
    await screen.findByText('Giá vé vừa được cập nhật từ hãng hàng không');
    expect(onProceed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý giá mới' }));
    expect(onProceed).toHaveBeenCalledTimes(1);

    const payload = onProceed.mock.calls[0]![0];
    expect(payload.repriceData).toBeUndefined();
    expect(payload.acceptedPriceChange).toEqual({
      oldTotalAmount: 2090000,
      newTotalAmount: 2290000,
      priceDifference: 200000,
      newRepriceToken: 'rp_new_999',
      expiresAt: '2026-12-16T11:00:00Z',
      serverTimestamp: '2026-12-16T10:00:00Z',
    });
    expect(payload.selectedFare.fareClassId).toBe(3002);
    expect(payload.legSelections).toHaveLength(1);
  });

  it('vô hiệu hóa gói không đủ ghế cho tổng ADT + CHD', () => {
    const itinerary = makeItinerary({
      fareFamilies: [
        makeFare(3001, 'Eco Lite', { seatsAvailable: 1 }),
        makeFare(3002, 'Eco Standard', { isPopular: true, seatsAvailable: 8 }),
      ],
    });
    renderDrawer({
      itinerary,
      passengers: { adult: 2, child: 1, infant: 0 },
    });

    expect(screen.getByText('Chỉ còn 1 ghế, không đủ cho 3 khách')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chọn gói này' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' })).toBeEnabled();
  });

  it('vô hiệu hóa CTA khi không gói nào đủ ghế', () => {
    const itinerary = makeItinerary({
      fareFamilies: [
        makeFare(3001, 'Eco Lite', { seatsAvailable: 1 }),
        makeFare(3002, 'Eco Standard', { isPopular: true, seatsAvailable: 2 }),
      ],
    });
    renderDrawer({
      itinerary,
      passengers: { adult: 2, child: 1, infant: 0 },
    });

    expect(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' })).toBeDisabled();
  });
});
