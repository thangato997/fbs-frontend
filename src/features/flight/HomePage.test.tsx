import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '@/api/client';
import i18n from '@/i18n';
import { flightHandlers } from '@/mocks/handlers/flight.handlers';
import { useBookingStore } from '@/stores/useBookingStore';
import { HomePage } from './HomePage';

const server = setupServer();

let searchFlightCalls = 0;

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
});
