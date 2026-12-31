import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession, setAuthSession, type AuthUser } from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import i18n from '@/i18n';
import { resetAdminFlightMockState } from '@/mocks/handlers/admin.handlers';
import { createMockMeta } from '@/mocks/http';
import { getHandlers } from '@/mocks/index';
import { FLIGHT_DRAFT_STORAGE_KEY } from './flightSchemas';
import type { CreateFlightScheduleRequest, UpdateFlightStatusRequest } from './types';

const server = setupServer();

function seedSession(role: AuthUser['role'] = 'OPS_ADMIN'): void {
  setAuthSession({
    accessToken: 'access-token-fe24',
    refreshToken: 'refresh-token-fe24',
    user: {
      id: 2401,
      email: `${role.toLowerCase()}@sanve.vn`,
      phone: '0909000024',
      fullName: `User ${role}`,
      role,
      status: 'ACTIVE',
      loyaltyPoints: 0,
    },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe" data-pathname={location.pathname} />;
}

function renderAppAt(initialEntry = '/admin/flights') {
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAuthSession();
  resetAdminFlightMockState();
  server.use(...getHandlers({ useMock: true, disabledGroups: [] }));
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
  window.sessionStorage.clear();
});

afterAll(() => {
  server.close();
});

describe('AdminFlightsPage (FE-24 / ADM-07)', () => {
  it('renders flight schedule with seat progress bars inside AdminLayout for OPS_ADMIN and blocks CS_STAFF', async () => {
    seedSession('CS_STAFF');
    const { unmount } = renderAppAt('/admin/flights');
    expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403');
    unmount();

    seedSession('OPS_ADMIN');
    renderAppAt('/admin/flights');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Quản lý Lịch bay, Phân bổ Kho ghế & Trạng thái Chuyến bay',
      }),
    ).toBeInTheDocument();

    const table = await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    expect(within(table).getByText('VN 214')).toBeInTheDocument();
    expect(within(table).getByText('VJ 132')).toBeInTheDocument();
    expect(within(table).getByText('QH 204')).toBeInTheDocument();

    const ecoProgress = within(table).getByRole('progressbar', {
      name: 'Eco Standard: đã bán 120 trên 144 ghế',
    });
    expect(ecoProgress).toHaveAttribute('aria-valuenow', '120');
    expect(ecoProgress).toHaveAttribute('aria-valuemax', '144');
  });

  it('filters flights by status and allows clearing empty filter results', async () => {
    seedSession('OPS_ADMIN');
    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });

    await actor.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await actor.click(screen.getByRole('option', { name: 'Đã hủy' }));

    expect(await screen.findByText('Không tìm thấy chuyến bay phù hợp')).toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(await screen.findByText('VN 214')).toBeInTheDocument();
  });

  it('shows error state and retries loading flights', async () => {
    seedSession('OPS_ADMIN');
    let calls = 0;
    server.use(
      http.get(`${API_BASE_URL}/admin/flights`, () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'NOT_FOUND', message: 'Không thể tải danh sách lịch bay.' },
              meta: createMockMeta(),
            },
            { status: 500 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: {
            iropsSuggestion: null,
            items: [
              {
                id: 999,
                flightNumber: 'VN 999',
                airlineCode: 'VN',
                airlineName: 'Vietnam Airlines',
                origin: 'SGN',
                destination: 'HAN',
                departureTimeLocal: '10:00',
                arrivalTimeLocal: '12:10',
                aircraftModel: 'Airbus A321',
                seatCapacity: 184,
                status: 'ON_TIME',
                delayMinutes: 0,
                fareClasses: [],
              },
            ],
            pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
          },
          meta: createMockMeta(),
        });
      }),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    expect(await screen.findByText('Không thể tải danh sách lịch bay.')).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('VN 999')).toBeInTheDocument();
  });

  it('shows red alert and disables Save button when allocated seats exceed aircraft capacity (FE-24 AC)', async () => {
    seedSession('OPS_ADMIN');
    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await actor.click(screen.getByRole('button', { name: 'Tạo lịch bay định kỳ' }));

    const dialog = await screen.findByRole('dialog');
    const seatInputs = within(dialog).getAllByLabelText('Số ghế');
    const ecoSeatsInput = seatInputs[1]!;
    await actor.clear(ecoSeatsInput);
    await actor.type(ecoSeatsInput, '200');

    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Tổng số ghế phân bổ (216) vượt quá sức chứa tàu bay (184 ghế). Vui lòng giảm số ghế để lưu.',
    );
    expect(within(dialog).getByRole('button', { name: 'Lưu lịch bay' })).toBeDisabled();

    // Reducing back to capacity re-enables Save and clears alert.
    await actor.clear(ecoSeatsInput);
    await actor.type(ecoSeatsInput, '160');

    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Lưu lịch bay' })).toBeEnabled();
    });
    expect(within(dialog).queryByText(/vượt quá sức chứa tàu bay/)).not.toBeInTheDocument();
  });

  it('creates a new recurring flight schedule, switches airline aircraft list, saves draft, and clears draft on success', async () => {
    seedSession('OPS_ADMIN');
    let capturedBody: CreateFlightScheduleRequest | null = null;
    server.use(
      http.post(`${API_BASE_URL}/admin/flights`, async ({ request }) => {
        capturedBody = (await request.json()) as CreateFlightScheduleRequest;
        return HttpResponse.json(
          {
            success: true,
            data: [
              {
                id: 12000,
                flightNumber: capturedBody.flightNumber,
                airlineCode: 'VJ',
                airlineName: 'Vietjet Air',
                origin: 'SGN',
                destination: 'HAN',
                departureTimeLocal: '08:00',
                arrivalTimeLocal: '10:10',
                aircraftModel: 'Airbus A321neo',
                seatCapacity: 230,
                status: 'ON_TIME',
                delayMinutes: 0,
                fareClasses: [],
              },
            ],
            meta: createMockMeta(),
          },
          { status: 201 },
        );
      }),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await actor.click(screen.getByRole('button', { name: 'Tạo lịch bay định kỳ' }));

    const dialog = await screen.findByRole('dialog');
    await actor.type(within(dialog).getByLabelText('Số hiệu chuyến bay'), 'vj 199');

    // Draft should be persisted in sessionStorage when dirty.
    await waitFor(() => {
      expect(window.sessionStorage.getItem(FLIGHT_DRAFT_STORAGE_KEY)).toContain('vj 199');
    });

    // Switch airline to Vietjet Air -> aircraft should switch to Airbus A321neo (230 seats).
    await actor.click(within(dialog).getByRole('combobox', { name: 'Hãng hàng không' }));
    await actor.click(screen.getByRole('option', { name: /VJ — Vietjet Air/ }));
    expect(await within(dialog).findByText('Sức chứa tàu bay: 230 ghế')).toBeInTheDocument();

    // Add a fare class row and remove it.
    await actor.click(within(dialog).getByRole('button', { name: 'Thêm hạng vé' }));
    expect(within(dialog).getAllByLabelText('Số ghế')).toHaveLength(3);
    await actor.click(within(dialog).getByRole('button', { name: 'Xóa hạng vé 3' }));
    expect(within(dialog).getAllByLabelText('Số ghế')).toHaveLength(2);

    // Toggle Sunday off.
    await actor.click(within(dialog).getByRole('button', { name: 'CN' }));

    await actor.click(within(dialog).getByRole('button', { name: 'Lưu lịch bay' }));

    await waitFor(() => {
      expect(capturedBody).not.toBeNull();
    });
    expect(capturedBody).toMatchObject({
      flightNumber: 'VJ 199',
      airlineId: 2,
      aircraftId: 11,
      departureAirportId: 1,
      arrivalAirportId: 2,
      recurrenceDays: [1, 2, 3, 4, 5, 6],
    });
    expect(await screen.findByText('Đã tạo lịch bay VJ 199')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(FLIGHT_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('prevents stale state when updating statuses of different flights and triggers IROPS banner', async () => {
    seedSession('OPS_ADMIN');
    let lastStatusBody: UpdateFlightStatusRequest | null = null;
    server.use(
      http.patch(`${API_BASE_URL}/admin/flights/:id/status`, async ({ request, params }) => {
        lastStatusBody = (await request.json()) as UpdateFlightStatusRequest;
        const delayMinutes = lastStatusBody.delayMinutes ?? 0;
        return HttpResponse.json({
          success: true,
          data: {
            flightId: Number(params.id),
            flightNumber: params.id === '10214' ? 'VN 214' : 'VJ 132',
            status: lastStatusBody.status,
            delayMinutes,
            affectedTicketedPassengersCount: 142,
            suggestIropsNotification: lastStatusBody.status === 'CANCELLED' || delayMinutes >= 240,
          },
          meta: createMockMeta(),
        });
      }),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });

    // Open VN 214 and set DELAYED >= 240 mins
    await actor.click(
      screen.getByRole('button', { name: 'Cập nhật trạng thái chuyến bay VN 214' }),
    );
    const dialog1 = await screen.findByRole('dialog');
    await actor.click(within(dialog1).getByRole('combobox', { name: 'Trạng thái mới' }));
    await actor.click(screen.getByRole('option', { name: 'Trễ chuyến' }));

    const delayInput = within(dialog1).getByLabelText('Số phút trễ');
    await actor.clear(delayInput);
    await actor.type(delayInput, '270');
    await actor.type(within(dialog1).getByLabelText('Lý do / Ghi chú'), 'Weather delay VN 214');

    expect(within(dialog1).getByText(/sẽ kích hoạt gợi ý gửi thông báo IROPS/)).toBeInTheDocument();

    await actor.click(within(dialog1).getByRole('button', { name: 'Cập nhật' }));

    await waitFor(() => {
      expect(lastStatusBody).toMatchObject({
        status: 'DELAYED',
        delayMinutes: 270,
        reason: 'Weather delay VN 214',
      });
    });

    const banner = await screen.findByTestId('irops-suggestion-banner');
    expect(banner).toHaveTextContent('VN 214');
    expect(banner).toHaveTextContent('142');

    // Click ADM-05 button inside banner.
    await actor.click(
      within(banner).getByRole('button', { name: 'Chuyển ADM-05 Gửi thông báo hàng loạt' }),
    );
    expect(await screen.findByText('Đã đánh dấu chuyến VN 214 cho ADM-05')).toBeInTheDocument();

    // Dismiss IROPS banner.
    await actor.click(within(banner).getByRole('button', { name: 'Đóng gợi ý IROPS' }));
    expect(screen.queryByTestId('irops-suggestion-banner')).not.toBeInTheDocument();

    // Open VJ 132 (which is still ON_TIME) -> must NOT inherit VN 214's DELAYED state or reason!
    await actor.click(
      screen.getByRole('button', { name: 'Cập nhật trạng thái chuyến bay VJ 132' }),
    );
    const dialog2 = await screen.findByRole('dialog');
    expect(within(dialog2).getByRole('combobox', { name: 'Trạng thái mới' })).toHaveTextContent(
      'Đúng giờ',
    );
    expect(within(dialog2).getByLabelText('Lý do / Ghi chú')).toHaveValue('');
  });

  it('displays inline API error when updating status fails without closing modal', async () => {
    seedSession('OPS_ADMIN');
    server.use(
      http.patch(`${API_BASE_URL}/admin/flights/:id/status`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'VALIDATION_FAILED', message: 'Không thể cập nhật trạng thái lúc này.' },
            meta: createMockMeta(),
          },
          { status: 400 },
        ),
      ),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await actor.click(
      screen.getByRole('button', { name: 'Cập nhật trạng thái chuyến bay VN 214' }),
    );
    const dialog = await screen.findByRole('dialog');
    await actor.click(within(dialog).getByRole('button', { name: 'Cập nhật' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Không thể cập nhật trạng thái lúc này.',
    );
    expect(dialog).toBeInTheDocument();
  });

  it('supports pagination Next/Previous when totalPages > 1', async () => {
    seedSession('OPS_ADMIN');
    server.use(
      http.get(`${API_BASE_URL}/admin/flights`, ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? '0');
        return HttpResponse.json({
          success: true,
          data: {
            iropsSuggestion: null,
            items: [
              {
                id: page === 0 ? 1001 : 1002,
                flightNumber: page === 0 ? 'VN 101' : 'VN 202',
                airlineCode: 'VN',
                airlineName: 'Vietnam Airlines',
                origin: 'SGN',
                destination: 'HAN',
                departureTimeLocal: '23:30',
                arrivalTimeLocal: '01:40',
                departureTimeUtc: '2026-12-30T16:30:00Z',
                arrivalTimeUtc: '2026-12-30T18:40:00Z',
                aircraftModel: 'Airbus A321',
                seatCapacity: 184,
                status: 'ON_TIME',
                delayMinutes: 0,
                fareClasses: [],
              },
            ],
            pagination: { page, size: 20, totalElements: 25, totalPages: 2 },
          },
          meta: createMockMeta(),
        });
      }),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    expect(await screen.findByText('VN 101')).toBeInTheDocument();
    // Overnight flight should display +1 ngày badge (BR-14)
    expect(screen.getByText('+1 ngày')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();

    await actor.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('VN 202')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();

    await actor.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(await screen.findByText('VN 101')).toBeInTheDocument();
  });

  it('disables status update button for DEPARTED flights', async () => {
    seedSession('OPS_ADMIN');
    server.use(
      http.get(`${API_BASE_URL}/admin/flights`, () =>
        HttpResponse.json({
          success: true,
          data: {
            iropsSuggestion: null,
            items: [
              {
                id: 10500,
                flightNumber: 'VN 500',
                airlineCode: 'VN',
                airlineName: 'Vietnam Airlines',
                origin: 'SGN',
                destination: 'HAN',
                departureTimeLocal: '06:00',
                arrivalTimeLocal: '08:10',
                aircraftModel: 'Airbus A321',
                seatCapacity: 184,
                status: 'DEPARTED',
                delayMinutes: 0,
                fareClasses: [],
              },
            ],
            pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
          },
          meta: createMockMeta(),
        }),
      ),
    );

    renderAppAt('/admin/flights');
    expect(await screen.findByText('VN 500')).toBeInTheDocument();
    const lockedBtn = screen.getByRole('button', {
      name: 'Chuyến bay VN 500 đã cất cánh, không thể thay đổi trạng thái',
    });
    expect(lockedBtn).toBeDisabled();
  });

  it('shows warning and disables Save when selected airline has no aircraft', async () => {
    seedSession('OPS_ADMIN');
    server.use(
      http.get(`${API_BASE_URL}/admin/aircrafts`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              id: 10,
              airlineId: 1,
              airlineCode: 'VN',
              airlineName: 'Vietnam Airlines',
              modelName: 'Airbus A321',
              seatCapacity: 184,
              seatMapConfig: null,
            },
          ],
          meta: createMockMeta(),
        }),
      ),
    );

    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await actor.click(screen.getByRole('button', { name: 'Tạo lịch bay định kỳ' }));

    const dialog = await screen.findByRole('dialog');
    await actor.click(within(dialog).getByRole('combobox', { name: 'Hãng hàng không' }));
    await actor.click(screen.getByRole('option', { name: /VJ — Vietjet Air/ }));

    expect(
      await within(dialog).findByText('Hãng bay này chưa có tàu bay khả dụng.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Lưu lịch bay' })).toBeDisabled();
  });

  it('rejects duplicate class codes when creating a flight schedule', async () => {
    seedSession('OPS_ADMIN');
    const actor = userEvent.setup();
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await actor.click(screen.getByRole('button', { name: 'Tạo lịch bay định kỳ' }));

    const dialog = await screen.findByRole('dialog');
    await actor.type(within(dialog).getByLabelText('Số hiệu chuyến bay'), 'VN 333');

    // Add a 3rd row (auto-generated unique ECO_FLEX), then manually change it to duplicate ECO_STANDARD
    await actor.click(within(dialog).getByRole('button', { name: 'Thêm hạng vé' }));
    const codeInputs = within(dialog).getAllByLabelText('Mã hạng vé');
    expect(codeInputs[2]).toHaveValue('ECO_FLEX');
    await actor.clear(codeInputs[2]!);
    await actor.type(codeInputs[2]!, 'ECO_STANDARD');

    // Reduce seats so capacity constraint does not disable Save
    const seatInputs = within(dialog).getAllByLabelText('Số ghế');
    await actor.clear(seatInputs[1]!);
    await actor.type(seatInputs[1]!, '60');
    await actor.clear(seatInputs[2]!);
    await actor.type(seatInputs[2]!, '60');

    await actor.click(within(dialog).getByRole('button', { name: 'Lưu lịch bay' }));

    expect(
      await within(dialog).findByText('Mã hạng vé bị trùng lặp. Mỗi hạng vé cần một mã duy nhất.'),
    ).toBeInTheDocument();
  });

  it('supports switching UI language from VI to EN cleanly', async () => {
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/flights');

    await screen.findByRole('table', { name: 'Danh sách lịch bay và kho ghế' });
    await act(async () => {
      await i18n.changeLanguage('en');
    });

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Flight Schedule, Seat Capacity & Status',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create recurring schedule' })).toBeInTheDocument();
    expect(screen.getAllByText('On time').length).toBeGreaterThan(0);
    expect(screen.getAllByText('184 seats').length).toBeGreaterThan(0);
  });
});
