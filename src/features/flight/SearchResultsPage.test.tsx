import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_BASE_URL } from '@/api/client';
import i18n from '@/i18n';
import { flightHandlers } from '@/mocks/handlers/flight.handlers';
import { useBookingStore } from '@/stores/useBookingStore';
import { SearchResultsPage } from './SearchResultsPage';

const server = setupServer();

function PassengerProbe() {
  return <div data-testid="passengers-route">SCR-04 Passengers</div>;
}

function renderSearchResults(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/search" element={<SearchResultsPage />} />
          <Route path="/booking/passengers" element={<PassengerProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  sessionStorage.clear();
  useBookingStore.getState().resetBooking();
  await i18n.changeLanguage('vi');
  server.use(...flightHandlers);
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe('SCR-02 SearchResultsPage (FE-07)', () => {
  it('renders 5 skeleton cards while loading, then renders flights with All-in pricing, +1 ngày badge, and accordion details', async () => {
    let releaseSearch!: () => void;
    const holdSearch = new Promise<void>((resolve) => {
      releaseSearch = resolve;
    });

    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, async () => {
        await holdSearch;
        return HttpResponse.json({
          success: true,
          data: {
            segmentResults: [
              {
                segmentIndex: 0,
                origin: 'SGN',
                destination: 'HAN',
                departDate: '2026-12-10',
                flights: [
                  {
                    itineraryId: 'itin_qh204',
                    segmentIndex: 0,
                    isInternational: false,
                    airlineCode: 'QH',
                    airlineName: 'Bamboo Airways',
                    primaryFlightNumber: 'QH 204',
                    aircraftModel: 'Airbus A320',
                    departure: {
                      airportCode: 'SGN',
                      cityName: 'TP. Hồ Chí Minh',
                      airportName: 'Tân Sơn Nhất',
                      terminal: 'T1',
                      localDateTime: '2026-12-10T22:45:00+07:00',
                      utcDateTime: '2026-12-10T15:45:00Z',
                      displayTime: '22:45',
                      displayDate: '10/12/2026',
                      timezoneLabel: 'GMT+7',
                      dayOffset: 0,
                    },
                    arrival: {
                      airportCode: 'HAN',
                      cityName: 'Hà Nội',
                      airportName: 'Nội Bài',
                      terminal: 'T1',
                      localDateTime: '2026-12-11T02:30:00+07:00',
                      utcDateTime: '2026-12-10T19:30:00Z',
                      displayTime: '02:30',
                      displayDate: '11/12/2026',
                      timezoneLabel: 'GMT+7',
                      dayOffset: 1,
                    },
                    totalDurationMinutes: 225,
                    durationDisplay: '3g 45p',
                    stopsCount: 1,
                    stopSummaryText: '1 dừng DAD (MCT 95p)',
                    layovers: [
                      {
                        airportCode: 'DAD',
                        airportName: 'Đà Nẵng',
                        durationMinutes: 95,
                        meetsMct: true,
                      },
                    ],
                    lowestAllInPrice: 1940000,
                    currency: 'VND',
                    segments: [
                      {
                        flightId: 10204,
                        flightNumber: 'QH 204A',
                        airlineCode: 'QH',
                        airlineName: 'Bamboo Airways',
                        aircraftModel: 'Airbus A320',
                        departure: {
                          airportCode: 'SGN',
                          cityName: 'TP. Hồ Chí Minh',
                          airportName: 'Tân Sơn Nhất',
                          terminal: 'T1',
                          localDateTime: '2026-12-10T22:45:00+07:00',
                          displayTime: '22:45',
                          displayDate: '10/12/2026',
                          timezoneLabel: 'GMT+7',
                          dayOffset: 0,
                        },
                        arrival: {
                          airportCode: 'DAD',
                          cityName: 'Đà Nẵng',
                          airportName: 'Đà Nẵng',
                          terminal: 'T1',
                          localDateTime: '2026-12-11T00:00:00+07:00',
                          displayTime: '00:00',
                          displayDate: '11/12/2026',
                          timezoneLabel: 'GMT+7',
                          dayOffset: 1,
                        },
                        durationMinutes: 75,
                      },
                      {
                        flightId: 10205,
                        flightNumber: 'QH 204B',
                        airlineCode: 'QH',
                        airlineName: 'Bamboo Airways',
                        aircraftModel: 'Airbus A320',
                        departure: {
                          airportCode: 'DAD',
                          cityName: 'Đà Nẵng',
                          airportName: 'Đà Nẵng',
                          terminal: 'T1',
                          localDateTime: '2026-12-11T01:35:00+07:00',
                          displayTime: '01:35',
                          displayDate: '11/12/2026',
                          timezoneLabel: 'GMT+7',
                          dayOffset: 0,
                        },
                        arrival: {
                          airportCode: 'HAN',
                          cityName: 'Hà Nội',
                          airportName: 'Nội Bài',
                          terminal: 'T1',
                          localDateTime: '2026-12-11T02:30:00+07:00',
                          displayTime: '02:30',
                          displayDate: '11/12/2026',
                          timezoneLabel: 'GMT+7',
                          dayOffset: 0,
                        },
                        durationMinutes: 55,
                      },
                    ],
                    fareFamilies: [],
                  },
                ],
              },
            ],
            filterAggregations: {
              stops: { directMinPrice: null, oneStopMinPrice: 1940000, twoPlusStopsMinPrice: null },
              airlines: [
                {
                  airlineCode: 'QH',
                  airlineName: 'Bamboo Airways',
                  minPrice: 1940000,
                  flightCount: 1,
                },
              ],
              priceRange: { min: 1940000, max: 1940000 },
            },
            pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
          },
          meta: { timestamp: new Date().toISOString(), requestId: 'req_test' },
        });
      }),
    );

    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(screen.getAllByTestId('flight-card-skeleton')).toHaveLength(5);
    const loadingSidebar = screen.getByRole('complementary', { name: 'Bộ lọc nâng cao' });
    expect(
      within(loadingSidebar).getByRole('heading', { name: 'Bộ lọc nâng cao' }),
    ).toBeInTheDocument();
    expect(within(loadingSidebar).getByLabelText(/Bay thẳng/)).toBeInTheDocument();
    expect(
      within(loadingSidebar).queryByText('Không có dữ liệu khoảng giá'),
    ).not.toBeInTheDocument();

    releaseSearch();

    expect(await screen.findByText('QH 204 · Airbus A320')).toBeInTheDocument();
    expect(screen.getByText('+1 ngày')).toBeInTheDocument();
    expect(screen.getAllByText('1.940.000 ₫').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('TP. Hồ Chí Minh (SGN)')).toBeInTheDocument();
    expect(screen.getByText('Hà Nội (HAN)')).toBeInTheDocument();

    // Expand itinerary accordion
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết hành trình' }));
    expect(screen.getByText(/QH 204A/)).toBeInTheDocument();
    expect(screen.getByText(/QH 204B/)).toBeInTheDocument();
    expect(screen.getByText(/Quá cảnh tại Đà Nẵng \(DAD\)/)).toBeInTheDocument();
    expect(screen.getByText('Đạt thời gian nối chuyến tối thiểu (MCT)')).toBeInTheDocument();

    // Switch to English -> +1 day badge updates
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(await screen.findAllByText('+1 day')).not.toHaveLength(0);
  });

  it('filters flights using AND intersection (Airline + Departure Time Slot) and recovers via Clear filters', async () => {
    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.getByText('VN 260 · Boeing 787')).toBeInTheDocument();
    expect(screen.getByText('VJ 132 · Airbus A321neo')).toBeInTheDocument();
    expect(screen.getByText('QH 204 · Airbus A320')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Bộ lọc nâng cao' });

    // Select Airline = Vietnam Airlines (VN)
    await user.click(within(sidebar).getByLabelText(/Vietnam Airlines \(VN\)/));
    await waitFor(() => {
      expect(screen.queryByText('VJ 132 · Airbus A321neo')).not.toBeInTheDocument();
      expect(screen.queryByText('QH 204 · Airbus A320')).not.toBeInTheDocument();
    });
    expect(screen.getByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.getByText('VN 260 · Boeing 787')).toBeInTheDocument();

    // Intersect with Departure time slot = Morning (06:00 - 12:00)
    const depFieldset = within(sidebar)
      .getByText('Khung giờ cất cánh')
      .closest('fieldset') as HTMLElement;
    await user.click(within(depFieldset).getByLabelText(/Buổi sáng/));

    await waitFor(() => {
      expect(screen.queryByText('VN 260 · Boeing 787')).not.toBeInTheDocument();
    });
    expect(screen.getByText('VN 214 · Airbus A321')).toBeInTheDocument();

    // Intersect with Arrival time slot = Evening -> 0 matches -> Empty state
    const arrFieldset = within(sidebar)
      .getByText('Khung giờ hạ cánh')
      .closest('fieldset') as HTMLElement;
    await user.click(within(arrFieldset).getByLabelText(/Buổi tối/));

    expect(
      await screen.findByText('Không tìm thấy chuyến bay phù hợp với bộ lọc'),
    ).toBeInTheDocument();

    // Click Clear filters -> all 4 flights restored
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.getByText('VJ 132 · Airbus A321neo')).toBeInTheDocument();
    expect(screen.getByText('QH 204 · Airbus A320')).toBeInTheDocument();
    expect(screen.getByText('VN 260 · Boeing 787')).toBeInTheDocument();
  });

  it('filters using dual range price slider and sorts by all 4 sort options', async () => {
    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();

    const getOrder = () =>
      screen
        .getAllByRole('article')
        .map((card) => card.textContent ?? '')
        .map((text) => {
          const match = /(VN 214|VJ 132|QH 204|VN 260)/.exec(text);
          return match?.[1] ?? '';
        });

    // Default PRICE_ASC
    expect(getOrder()).toEqual(['VN 214', 'VJ 132', 'QH 204', 'VN 260']);

    // DURATION_ASC -> VJ 132 (125m) comes first
    await user.click(screen.getByRole('button', { name: 'Bay nhanh nhất' }));
    await waitFor(() => expect(getOrder()).toEqual(['VJ 132', 'VN 214', 'VN 260', 'QH 204']));

    // DEPARTURE_ASC -> QH 204 (05:15) comes first
    await user.click(screen.getByRole('button', { name: 'Cất cánh sớm nhất' }));
    await waitFor(() => expect(getOrder()).toEqual(['QH 204', 'VN 214', 'VJ 132', 'VN 260']));

    // DEPARTURE_DESC -> VN 260 (22:45) comes first
    await user.click(screen.getByRole('button', { name: 'Cất cánh muộn nhất' }));
    await waitFor(() => expect(getOrder()).toEqual(['VN 260', 'VJ 132', 'VN 214', 'QH 204']));

    // Dual range slider: set max price to 1.800.000 -> only VN 214 (1.69M) & VJ 132 (1.79M)
    const maxSlider = screen.getByLabelText('Giá tối đa');
    fireEvent.change(maxSlider, { target: { value: '1800000' } });

    await waitFor(() => {
      expect(screen.queryByText('QH 204 · Airbus A320')).not.toBeInTheDocument();
      expect(screen.queryByText('VN 260 · Boeing 787')).not.toBeInTheDocument();
    });
    expect(screen.getByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.getByText('VJ 132 · Airbus A321neo')).toBeInTheDocument();
  });

  it('completes ROUND_TRIP outbound -> return selection flow and navigates to SCR-04 with repriceToken', async () => {
    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ROUND_TRIP&origin=SGN&destination=HAN&departDate=2026-12-10&returnDate=2026-12-13&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    // Step 1: Outbound leg
    expect(await screen.findByText('Chọn chuyến bay chiều đi: SGN → HAN')).toBeInTheDocument();
    const vn214Card = (await screen.findByText('VN 214 · Airbus A321')).closest(
      'article',
    ) as HTMLElement;
    await user.click(within(vn214Card).getByRole('button', { name: 'Chọn chuyến bay' }));

    // Fare Family drawer opens in select mode
    expect(
      await screen.findByRole('button', { name: 'Chọn chặng đi & tiếp tục' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chọn chặng đi & tiếp tục' }));

    // Step 2: Return leg with Selected Outbound summary bar
    expect(await screen.findByText('Chọn chuyến bay chiều về: HAN → SGN')).toBeInTheDocument();
    const outboundBanner = screen.getByRole('region', { name: 'Chặng đi đã chọn' });
    expect(within(outboundBanner).getByText(/VN 214/)).toBeInTheDocument();
    expect(within(outboundBanner).getByText('Eco Standard')).toBeInTheDocument();
    expect(within(outboundBanner).getByText('2.090.000 ₫')).toBeInTheDocument();

    // Select return flight VN 215
    const vn215Card = (await screen.findByText('VN 215 · Airbus A321')).closest(
      'article',
    ) as HTMLElement;
    await user.click(within(vn215Card).getByRole('button', { name: 'Chọn chuyến bay' }));

    // Drawer now shows combined 2-leg total (2.090.000 + 2.090.000 = 4.180.000 ₫)
    expect(await screen.findByText('Tổng cộng 2 chặng · 1 khách')).toBeInTheDocument();
    expect(screen.getByText('4.180.000 ₫')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục nhập hành khách' }));

    expect(await screen.findByTestId('passengers-route')).toBeInTheDocument();
    expect(useBookingStore.getState().repriceToken).toBe('rp_xyz123');
    expect(useBookingStore.getState().itinerary?.segments).toHaveLength(2);
  });

  it('shows error state with retry and recovers cleanly', async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'INTERNAL_ERROR', message: 'Không thể kết nối hệ thống tìm kiếm.' },
              meta: { timestamp: new Date().toISOString(), requestId: 'req_err' },
            },
            { status: 500 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: {
            segmentResults: [
              {
                segmentIndex: 0,
                origin: 'SGN',
                destination: 'HAN',
                departDate: '2026-12-10',
                flights: [],
              },
            ],
            filterAggregations: {
              stops: { directMinPrice: null, oneStopMinPrice: null, twoPlusStopsMinPrice: null },
              airlines: [],
              priceRange: { min: 0, max: 0 },
            },
            pagination: { page: 0, size: 20, totalElements: 0, totalPages: 1 },
          },
          meta: { timestamp: new Date().toISOString(), requestId: 'req_ok' },
        });
      }),
    );

    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('Không thể tải kết quả tìm kiếm')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Chưa có chuyến bay cho hành trình này')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('toggles inline Edit Search panel with prefilled SearchWidget', async () => {
    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đổi tìm kiếm' }));

    expect(screen.getByRole('button', { name: 'Tìm chuyến bay' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Điểm khởi hành/)).toHaveValue('TP. Hồ Chí Minh (SGN)');
    expect(screen.getByLabelText(/Điểm đến/)).toHaveValue('Hà Nội (HAN)');
  });

  it('allows changing the selected outbound flight back to Step 1 in ROUND_TRIP flow', async () => {
    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ROUND_TRIP&origin=SGN&destination=HAN&departDate=2026-12-10&returnDate=2026-12-13&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    const vn214Card = (await screen.findByText('VN 214 · Airbus A321')).closest(
      'article',
    ) as HTMLElement;
    await user.click(within(vn214Card).getByRole('button', { name: 'Chọn chuyến bay' }));
    await user.click(await screen.findByRole('button', { name: 'Chọn chặng đi & tiếp tục' }));

    expect(await screen.findByText('Chọn chuyến bay chiều về: HAN → SGN')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đổi chặng đi' }));

    expect(await screen.findByText('Chọn chuyến bay chiều đi: SGN → HAN')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Chặng đi đã chọn' })).not.toBeInTheDocument();
  });

  it('opens mobile filter drawer and shows invalid-search state for malformed URL params', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bộ lọc/ }));
    expect(await screen.findByRole('dialog', { name: 'Bộ lọc chuyến bay' })).toBeInTheDocument();
    unmount();

    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=SGN&departDate=2026-12-10',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Thiếu hoặc sai thông tin tìm kiếm');
  });

  it('keeps the advanced filter sidebar mounted and city names visible while reloading filtered results', async () => {
    let releaseFilteredSearch!: () => void;
    const holdFilteredSearch = new Promise<void>((resolve) => {
      releaseFilteredSearch = resolve;
    });
    let callCount = 0;

    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, async ({ request }) => {
        callCount += 1;
        const body = (await request.json()) as {
          filters?: { airlineCodes?: string[] };
        };
        const isAirlineFiltered = (body.filters?.airlineCodes ?? []).includes('VN');

        if (callCount > 1 && isAirlineFiltered) {
          await holdFilteredSearch;
        }

        const flights = [
          {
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
              terminal: 'T1',
              localDateTime: '2026-12-10T08:00:00+07:00',
              utcDateTime: '2026-12-10T01:00:00Z',
              displayTime: '08:00',
              displayDate: '10/12/2026',
              timezoneLabel: 'GMT+7',
              dayOffset: 0,
            },
            arrival: {
              airportCode: 'HAN',
              cityName: 'Hà Nội',
              airportName: 'Nội Bài',
              terminal: 'T1',
              localDateTime: '2026-12-10T10:10:00+07:00',
              utcDateTime: '2026-12-10T03:10:00Z',
              displayTime: '10:10',
              displayDate: '10/12/2026',
              timezoneLabel: 'GMT+7',
              dayOffset: 0,
            },
            totalDurationMinutes: 130,
            durationDisplay: '2g 10p',
            stopsCount: 0,
            stopSummaryText: 'Bay thẳng',
            lowestAllInPrice: 1690000,
            currency: 'VND',
            segments: [],
            fareFamilies: [],
          },
          {
            itineraryId: 'itin_vj132',
            segmentIndex: 0,
            isInternational: false,
            airlineCode: 'VJ',
            airlineName: 'Vietjet Air',
            primaryFlightNumber: 'VJ 132',
            aircraftModel: 'Airbus A321neo',
            departure: {
              airportCode: 'SGN',
              cityName: 'TP. Hồ Chí Minh',
              airportName: 'Tân Sơn Nhất',
              terminal: 'T1',
              localDateTime: '2026-12-10T14:00:00+07:00',
              utcDateTime: '2026-12-10T07:00:00Z',
              displayTime: '14:00',
              displayDate: '10/12/2026',
              timezoneLabel: 'GMT+7',
              dayOffset: 0,
            },
            arrival: {
              airportCode: 'HAN',
              cityName: 'Hà Nội',
              airportName: 'Nội Bài',
              terminal: 'T1',
              localDateTime: '2026-12-10T16:05:00+07:00',
              utcDateTime: '2026-12-10T09:05:00Z',
              displayTime: '16:05',
              displayDate: '10/12/2026',
              timezoneLabel: 'GMT+7',
              dayOffset: 0,
            },
            totalDurationMinutes: 125,
            durationDisplay: '2g 05p',
            stopsCount: 0,
            stopSummaryText: 'Bay thẳng',
            lowestAllInPrice: 1790000,
            currency: 'VND',
            segments: [],
            fareFamilies: [],
          },
        ];

        return HttpResponse.json({
          success: true,
          data: {
            segmentResults: [
              {
                segmentIndex: 0,
                origin: 'SGN',
                destination: 'HAN',
                departDate: '2026-12-10',
                flights: isAirlineFiltered
                  ? flights.filter((f) => f.airlineCode === 'VN')
                  : flights,
              },
            ],
            filterAggregations: {
              stops: { directMinPrice: 1690000, oneStopMinPrice: null, twoPlusStopsMinPrice: null },
              airlines: [
                {
                  airlineCode: 'VN',
                  airlineName: 'Vietnam Airlines',
                  minPrice: 1690000,
                  flightCount: 1,
                },
                {
                  airlineCode: 'VJ',
                  airlineName: 'Vietjet Air',
                  minPrice: 1790000,
                  flightCount: 1,
                },
              ],
              priceRange: { min: 1690000, max: 1790000 },
            },
            pagination: { page: 0, size: 20, totalElements: 2, totalPages: 1 },
          },
          meta: { timestamp: new Date().toISOString(), requestId: 'req_filter' },
        });
      }),
    );

    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-10&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.getByText('TP. Hồ Chí Minh (SGN)')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Bộ lọc nâng cao' });
    const vnCheckbox = within(sidebar).getByLabelText(/Vietnam Airlines \(VN\)/);
    await user.click(vnCheckbox);

    // While the filtered API call is pending, ONLY the right results list shows skeletons.
    expect(await screen.findAllByTestId('flight-card-skeleton')).toHaveLength(5);
    expect(vnCheckbox).toBeChecked();
    expect(within(sidebar).getByLabelText(/Vietjet Air \(VJ\)/)).toBeInTheDocument();
    expect(screen.getByText('TP. Hồ Chí Minh (SGN)')).toBeInTheDocument();

    releaseFilteredSearch();

    expect(await screen.findByText('VN 214 · Airbus A321')).toBeInTheDocument();
    expect(screen.queryByText('VJ 132 · Airbus A321neo')).not.toBeInTheDocument();
  });

  it('does not refetch POST /public/flights/search on window focus or visibility change, even after an error', async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, () => {
        calls += 1;
        return HttpResponse.json(
          {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu đầu vào không hợp lệ.' },
            meta: { timestamp: new Date().toISOString(), requestId: 'req_400' },
          },
          { status: 400 },
        );
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 0 },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-31&adult=1&child=0&infant=0&cabinClass=ECONOMY',
          ]}
        >
          <Routes>
            <Route path="/search" element={<SearchResultsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Không thể tải kết quả tìm kiếm')).toBeInTheDocument();
    expect(calls).toBe(1);

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(calls).toBe(1);
  });

  it('does not refetch POST /public/flights/search on window focus after a 200 OK response with staleTime: 0', async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, () => {
        calls += 1;
        return HttpResponse.json({
          success: true,
          data: {
            segmentResults: [
              {
                segmentIndex: 0,
                origin: 'SGN',
                destination: 'HAN',
                departDate: '2026-12-31',
                flights: [],
              },
            ],
            filterAggregations: {
              stops: { directMinPrice: null, oneStopMinPrice: null, twoPlusStopsMinPrice: null },
              airlines: [],
              priceRange: { min: 0, max: 0 },
            },
            pagination: { page: 0, size: 20, totalElements: 0, totalPages: 1 },
          },
          meta: { timestamp: new Date().toISOString(), requestId: 'req_200' },
        });
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 0 },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[
            '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-31&adult=1&child=0&infant=0&cabinClass=ECONOMY',
          ]}
        >
          <Routes>
            <Route path="/search" element={<SearchResultsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Chưa có chuyến bay cho hành trình này')).toBeInTheDocument();
    expect(calls).toBe(1);

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(calls).toBe(1);
  });

  it('refreshes baseline city names when switching VI to EN and shows skeletons on manual Retry', async () => {
    let calls = 0;
    let releaseRetry!: () => void;
    const holdRetry = new Promise<void>((resolve) => {
      releaseRetry = resolve;
    });

    server.use(
      http.post(`${API_BASE_URL}/public/flights/search`, async ({ request }) => {
        calls += 1;
        const acceptLanguage = request.headers.get('Accept-Language') ?? 'vi';

        if (calls === 3) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'INTERNAL_ERROR', message: 'Temporary error' },
              meta: { timestamp: new Date().toISOString(), requestId: 'req_err' },
            },
            { status: 500 },
          );
        }

        if (calls === 4) {
          await holdRetry;
        }

        const isEn = acceptLanguage.startsWith('en');
        return HttpResponse.json({
          success: true,
          data: {
            segmentResults: [
              {
                segmentIndex: 0,
                origin: 'SGN',
                destination: 'HAN',
                departDate: '2026-12-31',
                flights: [
                  {
                    itineraryId: 'itin_vn214_lang',
                    segmentIndex: 0,
                    isInternational: false,
                    airlineCode: 'VN',
                    airlineName: 'Vietnam Airlines',
                    primaryFlightNumber: 'VN 214',
                    aircraftModel: 'Airbus A321',
                    departure: {
                      airportCode: 'SGN',
                      cityName: isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh',
                      airportName: isEn ? 'Tan Son Nhat' : 'Tân Sơn Nhất',
                      terminal: 'T1',
                      localDateTime: '2026-12-31T08:00:00+07:00',
                      utcDateTime: '2026-12-31T01:00:00Z',
                      displayTime: '08:00',
                      displayDate: '31/12/2026',
                      timezoneLabel: 'GMT+7',
                      dayOffset: 0,
                    },
                    arrival: {
                      airportCode: 'HAN',
                      cityName: isEn ? 'Hanoi' : 'Hà Nội',
                      airportName: isEn ? 'Noi Bai' : 'Nội Bài',
                      terminal: 'T1',
                      localDateTime: '2026-12-31T10:10:00+07:00',
                      utcDateTime: '2026-12-31T03:10:00Z',
                      displayTime: '10:10',
                      displayDate: '31/12/2026',
                      timezoneLabel: 'GMT+7',
                      dayOffset: 0,
                    },
                    totalDurationMinutes: 130,
                    durationDisplay: '2g 10p',
                    stopsCount: 0,
                    stopSummaryText: isEn ? 'Non-stop' : 'Bay thẳng',
                    lowestAllInPrice: 1690000,
                    currency: 'VND',
                    segments: [],
                    fareFamilies: [],
                  },
                ],
              },
            ],
            filterAggregations: {
              stops: { directMinPrice: 1690000, oneStopMinPrice: null, twoPlusStopsMinPrice: null },
              airlines: [
                {
                  airlineCode: 'VN',
                  airlineName: 'Vietnam Airlines',
                  minPrice: 1690000,
                  flightCount: 1,
                },
              ],
              priceRange: { min: 1690000, max: 1690000 },
            },
            pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
          },
          meta: { timestamp: new Date().toISOString(), requestId: `req_${calls}` },
        });
      }),
    );

    const user = userEvent.setup();
    renderSearchResults(
      '/search?tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-31&adult=1&child=0&infant=0&cabinClass=ECONOMY',
    );

    expect(await screen.findByText('TP. Hồ Chí Minh (SGN)')).toBeInTheDocument();

    // Capture VI baseline via sort change (call 2)
    await user.click(screen.getByRole('button', { name: 'Bay nhanh nhất' }));
    await waitFor(() => expect(calls).toBe(2));

    // Switch VI -> EN (call 3 fails with 500 -> shows error)
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(await screen.findByText('Unable to load search results')).toBeInTheDocument();

    // Click Retry -> should immediately show skeletons while call 4 is pending
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findAllByTestId('flight-card-skeleton')).toHaveLength(5);

    releaseRetry();

    expect(await screen.findByText('Ho Chi Minh City (SGN)')).toBeInTheDocument();
    expect(screen.getByText('Hanoi (HAN)')).toBeInTheDocument();
  });
});
