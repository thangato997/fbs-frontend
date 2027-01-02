import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '@/api/client';
import i18n from '@/i18n';
import { flightHandlers } from '@/mocks/handlers/flight.handlers';
import { useBookingStore, type BookingCreatedData } from '@/stores/useBookingStore';
import { HomePage } from './HomePage';

const server = setupServer();

let searchFlightCalls = 0;

const SGN_AIRPORT = {
  id: 1,
  codeIata: 'SGN',
  cityName: 'TP. Hồ Chí Minh',
  airportName: 'Sân bay Quốc tế Tân Sơn Nhất',
  countryCode: 'VN',
  timezone: 'Asia/Ho_Chi_Minh',
  timezoneLabel: 'GMT+7',
  displayLabel: 'TP.HCM (SGN)',
  isDomestic: true,
};

function airportSuccessResponse(data = [SGN_AIRPORT]) {
  return HttpResponse.json({
    success: true,
    data,
    meta: { timestamp: new Date().toISOString(), requestId: 'req_test' },
  });
}

function airportErrorResponse() {
  return HttpResponse.json(
    {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Airport service unavailable' },
      meta: { timestamp: new Date().toISOString(), requestId: 'req_test' },
    },
    { status: 500 },
  );
}

function SearchProbe() {
  const location = useLocation();
  return <div data-testid="search-location">{`${location.pathname}${location.search}`}</div>;
}

function renderHome() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<SearchProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function chooseAirport(
  user: ReturnType<typeof userEvent.setup>,
  fieldLabel: RegExp,
  query: string,
  optionLabel: RegExp,
) {
  const input = screen.getByLabelText(fieldLabel);
  await user.type(input, query);
  const option = await screen.findByRole('option', { name: optionLabel });
  await user.click(option);
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  searchFlightCalls = 0;
  window.localStorage.clear();
  sessionStorage.clear();
  useBookingStore.getState().resetBooking();
  await i18n.changeLanguage('vi');
  server.use(
    ...flightHandlers,
    http.post(`${API_BASE_URL}/public/flights/search`, () => {
      searchFlightCalls += 1;
      return HttpResponse.json({ success: true, data: {} });
    }),
  );
});

afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

describe('SCR-01 HomePage & SearchWidget (FE-06)', () => {
  it('renders trip type tabs, airport autocomplete, swap, date pickers and cabin class', async () => {
    const user = userEvent.setup();
    renderHome();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Sẵn sàng cho chuyến bay tiếp theo' }),
    ).toBeInTheDocument();
    const oneWayTab = screen.getByRole('tab', { name: 'Một chiều' });
    const roundTripTab = screen.getByRole('tab', { name: 'Khứ hồi' });
    expect(roundTripTab).toHaveAttribute('aria-selected', 'true');
    expect(oneWayTab).toHaveAttribute('aria-selected', 'false');

    await chooseAirport(user, /Điểm khởi hành/, 'SGN', /TP\.HCM \(SGN\)/);
    expect(screen.getByLabelText(/Điểm khởi hành/)).toHaveValue('TP.HCM (SGN)');

    await chooseAirport(user, /Điểm đến/, 'HAN', /Hà Nội \(HAN\)/);
    expect(screen.getByLabelText(/Điểm đến/)).toHaveValue('Hà Nội (HAN)');

    await user.click(screen.getByRole('button', { name: 'Hoán đổi điểm khởi hành và điểm đến' }));
    expect(screen.getByLabelText(/Điểm khởi hành/)).toHaveValue('Hà Nội (HAN)');
    expect(screen.getByLabelText(/Điểm đến/)).toHaveValue('TP.HCM (SGN)');

    expect(screen.getByRole('button', { name: /Ngày đi/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ngày về/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Hạng khoang' })).toHaveTextContent('Phổ thông');
    expect(
      screen.getByRole('button', { name: /1 người lớn, 0 trẻ em, 0 em bé/ }),
    ).toBeInTheDocument();
  });

  it('shows an inline error without calling the search API when origin equals destination', async () => {
    const user = userEvent.setup();
    renderHome();

    await chooseAirport(user, /Điểm khởi hành/, 'SGN', /TP\.HCM \(SGN\)/);
    await chooseAirport(user, /Điểm đến/, 'SGN', /TP\.HCM \(SGN\)/);

    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    expect(
      await screen.findByText('Điểm đến không được trùng điểm khởi hành.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('search-location')).not.toBeInTheDocument();
    expect(searchFlightCalls).toBe(0);
  });

  it('disables the infant + button when INF would exceed ADT and shows the BR-02 note', async () => {
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /1 người lớn, 0 trẻ em, 0 em bé/ }));

    expect(
      screen.getByText('Mỗi em bé phải đi kèm 1 người lớn (tối đa 1 em bé/1 người lớn).'),
    ).toBeInTheDocument();

    const increaseInfant = screen.getByRole('button', { name: 'Tăng Em bé' });
    const increaseAdult = screen.getByRole('button', { name: 'Tăng Người lớn' });
    const increaseChild = screen.getByRole('button', { name: 'Tăng Trẻ em' });
    expect(increaseInfant).toBeEnabled();
    expect(increaseAdult).toBeEnabled();

    await user.click(increaseInfant);

    expect(increaseInfant).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Giảm Người lớn' })).toBeDisabled();

    for (let index = 0; index < 8; index += 1) {
      await user.click(increaseAdult);
    }

    expect(increaseAdult).toBeDisabled();
    expect(increaseChild).toBeDisabled();
    expect(screen.getByText('Tối đa 9 hành khách (không tính em bé): 9/9')).toBeInTheDocument();
  });

  it('blocks past dates and return dates earlier than the departure date in the date pickers', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    expect(screen.getByText('Tháng 12/2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '26' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '27' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '28' }));
    expect(screen.getByRole('button', { name: /Ngày đi/ })).toHaveTextContent('28/12/2026');

    await user.click(screen.getByRole('button', { name: /Ngày về/ }));
    expect(screen.getByRole('button', { name: '27' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '28' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '30' }));
    expect(screen.getByRole('button', { name: /Ngày về/ })).toHaveTextContent('30/12/2026');
  });

  it('hides the return date when ONE_WAY is selected', async () => {
    const user = userEvent.setup();
    renderHome();

    expect(screen.getByRole('button', { name: /Ngày về/ })).toBeInTheDocument();
    const roundTripTab = screen.getByRole('tab', { name: 'Khứ hồi' });
    roundTripTab.focus();
    await user.keyboard('{ArrowLeft}');

    const oneWayTab = screen.getByRole('tab', { name: 'Một chiều' });
    expect(oneWayTab).toHaveAttribute('aria-selected', 'true');
    expect(oneWayTab).toHaveFocus();
    expect(screen.queryByRole('button', { name: /Ngày về/ })).not.toBeInTheDocument();
  });

  it('submits to /search with query params and saves searchCriteria for ROUND_TRIP', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
    const user = userEvent.setup();
    renderHome();

    await chooseAirport(user, /Điểm khởi hành/, 'SGN', /TP\.HCM \(SGN\)/);
    await chooseAirport(user, /Điểm đến/, 'HAN', /Hà Nội \(HAN\)/);

    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    await user.click(screen.getByRole('button', { name: '28' }));
    await user.click(screen.getByRole('button', { name: /Ngày về/ }));
    await user.click(screen.getByRole('button', { name: '30' }));

    await user.click(screen.getByRole('button', { name: /1 người lớn, 0 trẻ em, 0 em bé/ }));
    await user.click(screen.getByRole('button', { name: 'Tăng Trẻ em' }));
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('combobox', { name: 'Hạng khoang' }));
    await user.click(await screen.findByRole('option', { name: 'Thương gia' }));

    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    const probe = await screen.findByTestId('search-location');
    const url = new URL(probe.textContent ?? '', 'http://localhost');
    expect(url.pathname).toBe('/search');
    expect(url.searchParams.get('tripType')).toBe('ROUND_TRIP');
    expect(url.searchParams.get('origin')).toBe('SGN');
    expect(url.searchParams.get('destination')).toBe('HAN');
    expect(url.searchParams.get('departDate')).toBe('2026-12-28');
    expect(url.searchParams.get('returnDate')).toBe('2026-12-30');
    expect(url.searchParams.get('adult')).toBe('1');
    expect(url.searchParams.get('child')).toBe('1');
    expect(url.searchParams.get('infant')).toBe('0');
    expect(url.searchParams.get('cabinClass')).toBe('BUSINESS');

    await waitFor(() => {
      expect(useBookingStore.getState().searchCriteria).toEqual({
        tripType: 'ROUND_TRIP',
        segments: [
          { origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' },
          { origin: 'HAN', destination: 'SGN', departDate: '2026-12-30' },
        ],
        passengers: { adult: 1, child: 1, infant: 0 },
        cabinClass: 'BUSINESS',
      });
    });
    expect(searchFlightCalls).toBe(0);
  });

  it('submits ONE_WAY without returnDate', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('tab', { name: 'Một chiều' }));
    await chooseAirport(user, /Điểm khởi hành/, 'SGN', /TP\.HCM \(SGN\)/);
    await chooseAirport(user, /Điểm đến/, 'DAD', /Đà Nẵng \(DAD\)/);
    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    await user.click(screen.getByRole('button', { name: '29' }));
    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    const probe = await screen.findByTestId('search-location');
    const url = new URL(probe.textContent ?? '', 'http://localhost');
    expect(url.pathname).toBe('/search');
    expect(url.searchParams.get('tripType')).toBe('ONE_WAY');
    expect(url.searchParams.get('origin')).toBe('SGN');
    expect(url.searchParams.get('destination')).toBe('DAD');
    expect(url.searchParams.get('departDate')).toBe('2026-12-29');
    expect(url.searchParams.has('returnDate')).toBe(false);
    expect(useBookingStore.getState().searchCriteria).toEqual({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'DAD', departDate: '2026-12-29' }],
      passengers: { adult: 1, child: 0, infant: 0 },
      cabinClass: 'ECONOMY',
    });
    expect(searchFlightCalls).toBe(0);
  });

  it('shows loading, empty, and error + mouse retry states for airport autocomplete', async () => {
    const user = userEvent.setup();
    let resolveRequest!: () => void;
    const pendingRequest = new Promise<void>((resolve) => {
      resolveRequest = resolve;
    });

    server.use(
      http.get(`${API_BASE_URL}/public/airports`, async () => {
        await pendingRequest;
        return airportSuccessResponse();
      }),
    );

    const { unmount } = renderHome();
    const input = screen.getByLabelText(/Điểm khởi hành/);
    await user.type(input, 'SGN');

    expect(await screen.findByText('Đang tìm sân bay...')).toBeInTheDocument();
    resolveRequest();
    expect(await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ })).toBeInTheDocument();
    unmount();

    server.use(http.get(`${API_BASE_URL}/public/airports`, () => airportSuccessResponse([])));
    const emptyUser = userEvent.setup();
    const { unmount: unmountEmpty } = renderHome();
    await emptyUser.type(screen.getByLabelText(/Điểm khởi hành/), 'SGN');
    expect(await screen.findByText('Không tìm thấy sân bay phù hợp.')).toBeInTheDocument();
    unmountEmpty();

    let calls = 0;
    server.use(
      http.get(`${API_BASE_URL}/public/airports`, () => {
        calls += 1;
        return calls === 1 ? airportErrorResponse() : airportSuccessResponse();
      }),
    );
    const retryUser = userEvent.setup();
    renderHome();
    await retryUser.type(screen.getByLabelText(/Điểm khởi hành/), 'SGN');

    expect(
      await screen.findByText('Không thể tải danh sách sân bay. Vui lòng thử lại.'),
    ).toBeInTheDocument();
    await retryUser.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ })).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('keeps the dropdown open when tabbing from the input to Retry and recovers by keyboard', async () => {
    let calls = 0;
    server.use(
      http.get(`${API_BASE_URL}/public/airports`, () => {
        calls += 1;
        return calls === 1 ? airportErrorResponse() : airportSuccessResponse();
      }),
    );

    const user = userEvent.setup();
    renderHome();
    const input = screen.getByLabelText(/Điểm khởi hành/);
    await user.type(input, 'SGN');

    expect(
      await screen.findByText('Không thể tải danh sách sân bay. Vui lòng thử lại.'),
    ).toBeInTheDocument();

    await user.tab();
    const retryButton = screen.getByRole('button', { name: 'Thử lại' });
    expect(retryButton).toHaveFocus();
    expect(
      screen.getByText('Không thể tải danh sách sân bay. Vui lòng thử lại.'),
    ).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(input).toHaveFocus();
    expect(await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ })).toBeInTheDocument();
    expect(calls).toBe(2);

    await user.keyboard('{ArrowDown}{Enter}');
    expect(input).toHaveValue('TP.HCM (SGN)');
  });

  it('closes the error dropdown when tabbing past the Retry button', async () => {
    server.use(http.get(`${API_BASE_URL}/public/airports`, () => airportErrorResponse()));

    const user = userEvent.setup();
    renderHome();
    const input = screen.getByLabelText(/Điểm khởi hành/);
    await user.type(input, 'SGN');

    expect(
      await screen.findByText('Không thể tải danh sách sân bay. Vui lòng thử lại.'),
    ).toBeInTheDocument();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toHaveFocus();

    await user.tab();
    expect(
      screen.getByRole('button', { name: 'Hoán đổi điểm khởi hành và điểm đến' }),
    ).toHaveFocus();
    expect(
      screen.queryByText('Không thể tải danh sách sân bay. Vui lòng thử lại.'),
    ).not.toBeInTheDocument();
  });

  it('supports ArrowDown/ArrowUp/Enter/Escape navigation and clears value when edited text is free-form', async () => {
    const user = userEvent.setup();
    renderHome();
    const input = screen.getByLabelText(/Điểm khởi hành/);

    await user.type(input, 'SGN');
    await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('option', { name: /TP\.HCM \(SGN\)/ })).not.toBeInTheDocument();

    await user.keyboard('{ArrowDown}');
    const reopenedOption = await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ });
    expect(reopenedOption).toHaveAttribute('aria-selected', 'false');

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: /TP\.HCM \(SGN\)/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(input).toHaveAttribute('aria-activedescendant', 'search-origin-listbox-option-0');

    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('option', { name: /TP\.HCM \(SGN\)/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.keyboard('{Enter}');
    expect(input).toHaveValue('TP.HCM (SGN)');
    expect(screen.queryByRole('option', { name: /TP\.HCM \(SGN\)/ })).not.toBeInTheDocument();

    await user.type(input, 'X');
    expect(input).toHaveValue('TP.HCM (SGN)X');
    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    expect(await screen.findByText('Vui lòng chọn điểm khởi hành.')).toBeInTheDocument();
    expect(screen.queryByTestId('search-location')).not.toBeInTheDocument();
  });

  it('refetches airports after switching VI to EN and uses English singular/plural summaries', async () => {
    const requests: Array<{ q: string | null; language: string | null }> = [];
    server.use(
      http.get(`${API_BASE_URL}/public/airports`, ({ request }) => {
        const url = new URL(request.url);
        requests.push({
          q: url.searchParams.get('q'),
          language: request.headers.get('Accept-Language'),
        });
        return airportSuccessResponse();
      }),
    );

    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByLabelText(/Điểm khởi hành/), 'SGN');
    await screen.findByRole('option', { name: /TP\.HCM \(SGN\)/ });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.language).toBe('vi');
    expect(requests[0]?.q).toBe('SGN');

    await act(async () => {
      await i18n.changeLanguage('en');
    });

    await waitFor(() => {
      expect(requests).toHaveLength(2);
    });
    expect(requests[1]?.language).toBe('en');
    expect(requests[1]?.q).toBe('SGN');

    const summaryButton = await screen.findByRole('button', {
      name: /1 adult, 0 children, 0 infants/,
    });
    await user.click(summaryButton);
    await user.click(screen.getByRole('button', { name: 'Increase Adults' }));
    await user.click(screen.getByRole('button', { name: 'Increase Children' }));
    await user.click(screen.getByRole('button', { name: 'Increase Infants' }));

    expect(screen.getByRole('button', { name: /2 adults, 1 child, 1 infant/ })).toBeInTheDocument();
  });

  it('opens return date picker on the future month of departDate instead of the current disabled month', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    expect(screen.getByText('Tháng 12/2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    expect(screen.getByText('Tháng 2/2027')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '15' }));
    expect(screen.getByRole('button', { name: /Ngày đi/ })).toHaveTextContent('15/02/2027');

    await user.click(screen.getByRole('button', { name: /Ngày về/ }));
    expect(screen.getByText('Tháng 2/2027')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '14' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '15' })).toBeEnabled();
  });

  it('clears the previously selected return date when departDate becomes later than returnDate', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    await user.click(screen.getByRole('button', { name: '28' }));
    await user.click(screen.getByRole('button', { name: /Ngày về/ }));
    await user.click(screen.getByRole('button', { name: '30' }));
    expect(screen.getByRole('button', { name: /Ngày về/ })).toHaveTextContent('30/12/2026');

    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await user.click(screen.getByRole('button', { name: '5' }));

    expect(screen.getByRole('button', { name: /Ngày đi/ })).toHaveTextContent('05/01/2027');
    expect(screen.getByRole('button', { name: /Ngày về/ })).toHaveTextContent('Chọn ngày về');
  });

  it('clamps infant count down when reducing adults below the number of infants (BR-02)', async () => {
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /1 người lớn, 0 trẻ em, 0 em bé/ }));
    await user.click(screen.getByRole('button', { name: 'Tăng Người lớn' }));
    await user.click(screen.getByRole('button', { name: 'Tăng Em bé' }));
    await user.click(screen.getByRole('button', { name: 'Tăng Em bé' }));
    expect(
      screen.getByRole('button', { name: /2 người lớn, 0 trẻ em, 2 em bé/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Giảm Người lớn' }));

    expect(
      screen.getByRole('button', { name: /1 người lớn, 0 trẻ em, 1 em bé/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tăng Em bé' })).toBeDisabled();
  });

  it('shows inline errors for an empty submit without calling the search API', async () => {
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    expect(await screen.findByText('Vui lòng chọn điểm khởi hành.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng chọn điểm đến.')).toBeInTheDocument();
    expect(screen.getAllByText('Vui lòng chọn ngày đi.').some((node) => !node.classList.contains('sr-only'))).toBe(true);
    expect(screen.getByText('Vui lòng chọn ngày về.')).toBeInTheDocument();
    expect(screen.queryByTestId('search-location')).not.toBeInTheDocument();
    expect(searchFlightCalls).toBe(0);
  });

  it('resets stale booking session data before saving new search criteria', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));

    useBookingStore.setState({
      repriceToken: 'rp_old_token',
      bookingCreated: {
        bookingId: 90012,
        pnrCode: 'OLD999',
        status: 'PENDING_PAYMENT',
      } as BookingCreatedData,
      passengers: [
        {
          tempId: 'pax_old',
          type: 'ADT',
          title: 'MR',
          lastName: 'NGUYEN',
          firstName: 'VAN AN',
          dob: '1990-01-01',
          nationality: 'VN',
        },
      ],
      promoCode: 'OLDCODE',
    });

    const user = userEvent.setup();
    renderHome();
    await chooseAirport(user, /Điểm khởi hành/, 'SGN', /TP\.HCM \(SGN\)/);
    await chooseAirport(user, /Điểm đến/, 'HAN', /Hà Nội \(HAN\)/);
    await user.click(screen.getByRole('button', { name: /Ngày đi/ }));
    await user.click(screen.getByRole('button', { name: '29' }));
    await user.click(screen.getByRole('button', { name: /Ngày về/ }));
    await user.click(screen.getByRole('button', { name: '30' }));
    await user.click(screen.getByRole('button', { name: 'Tìm chuyến bay' }));

    await screen.findByTestId('search-location');

    const state = useBookingStore.getState();
    expect(state.searchCriteria).toEqual({
      tripType: 'ROUND_TRIP',
      segments: [
        { origin: 'SGN', destination: 'HAN', departDate: '2026-12-29' },
        { origin: 'HAN', destination: 'SGN', departDate: '2026-12-30' },
      ],
      passengers: { adult: 1, child: 0, infant: 0 },
      cabinClass: 'ECONOMY',
    });
    expect(state.repriceToken).toBeNull();
    expect(state.bookingCreated).toBeNull();
    expect(state.passengers).toEqual([]);
    expect(state.promoCode).toBeNull();
    expect(state.itinerary).toBeNull();
  });

  it('prefills origin and destination and focuses departure date when selecting a popular route', async () => {
    const user = userEvent.setup();
    renderHome();

    expect(
      screen.getByRole('heading', { level: 2, name: 'Chặng bay phổ biến' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/1\.690\.000/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /SGN.*DAD/i }));

    expect(screen.getByLabelText(/Điểm khởi hành/)).toHaveValue('TP.HCM (SGN)');
    expect(screen.getByLabelText(/Điểm đến/)).toHaveValue('Đà Nẵng (DAD)');
    expect(screen.getByRole('button', { name: /Ngày đi/ })).toHaveFocus();

    await act(async () => {
      await i18n.changeLanguage('en');
    });

    await user.click(screen.getByRole('button', { name: /HAN.*SGN/i }));
    expect(screen.getByLabelText(/From/)).toHaveValue('Hanoi (HAN)');
    expect(screen.getByLabelText(/To/)).toHaveValue('Ho Chi Minh City (SGN)');
    expect(screen.getByRole('button', { name: /Departure date/ })).toHaveFocus();
  });
});
