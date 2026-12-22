import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession, setAuthSession, type AuthUser } from '@/api/authSession';
import { API_BASE_URL, createApiClient } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import { AppRoutes } from '@/App';
import i18n from '@/i18n';
import {
  evaluateMockVoucher,
  findMockVoucherByCode,
  resetAdminVoucherMockState,
} from '@/mocks/handlers/admin.handlers';
import { createMockMeta } from '@/mocks/http';
import { getHandlers } from '@/mocks/index';
import type { AdminVoucherItem, CreateVoucherRequest } from './types';

const server = setupServer();

function makeUser(role: AuthUser['role']): AuthUser {
  return {
    id: 2000,
    email: `${role.toLowerCase()}@sanve.vn`,
    phone: '0909000000',
    fullName: `User ${role}`,
    role,
    status: 'ACTIVE',
    loyaltyPoints: 0,
  };
}

function seedSession(role: AuthUser['role'] = 'OPS_ADMIN'): AuthUser {
  const user = makeUser(role);
  setAuthSession({
    accessToken: 'access-token-fe28',
    refreshToken: 'refresh-token-fe28',
    user,
  });
  return user;
}

function LocationProbe() {
  const location = useLocation();
  return (
    <div
      data-testid="location-probe"
      data-pathname={location.pathname}
      data-search={location.search}
    />
  );
}

function renderAppAt(initialEntry: string) {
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

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function relativeLocalDateTime(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 86_400_000);
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}T${padTwo(
    date.getHours(),
  )}:${padTwo(date.getMinutes())}`;
}

async function createVoucherViaApi(
  overrides: Partial<CreateVoucherRequest> = {},
): Promise<CreateVoucherRequest & { id: number }> {
  const client = createApiClient();
  const res = await client.POST('/admin/vouchers', {
    body: {
      code: 'TEST100',
      discountType: 'FIXED',
      discountValue: 100000,
      minOrderValue: 0,
      maxDiscount: null,
      usageLimit: 10,
      startDate: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      isActive: true,
      ...overrides,
    },
  });
  expect(res.response.status).toBe(201);
  return res.data!.data;
}

async function fillCreateVoucherForm(
  actor: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  overrides: {
    code?: string;
    discountValue?: string;
    usageLimit?: string;
    startDate?: string;
    endDate?: string;
  } = {},
) {
  await actor.type(within(dialog).getByLabelText('Mã voucher'), overrides.code ?? 'TEST100');
  await actor.type(
    within(dialog).getByLabelText('Giá trị giảm (₫)'),
    overrides.discountValue ?? '100000',
  );
  await actor.type(
    within(dialog).getByLabelText('Giới hạn lượt sử dụng'),
    overrides.usageLimit ?? '10',
  );
  fireEvent.change(within(dialog).getByLabelText('Ngày bắt đầu'), {
    target: { value: overrides.startDate ?? relativeLocalDateTime(-1) },
  });
  fireEvent.change(within(dialog).getByLabelText('Ngày kết thúc'), {
    target: { value: overrides.endDate ?? relativeLocalDateTime(30) },
  });
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAuthSession();
  resetAdminVoucherMockState();
  server.use(...getHandlers({ useMock: true }));
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
});

afterAll(() => {
  server.close();
});

describe('ADM-09 Admin vouchers page (FE-28)', () => {
  it('renders voucher table and lets OPS_ADMIN create TEST100 that guests can apply immediately (AC1)', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Quản lý mã giảm giá (ADM-09)',
      }),
    ).toBeInTheDocument();

    const existingRow = (await screen.findByText('SANVE300')).closest('tr');
    expect(existingRow).not.toBeNull();
    expect(within(existingRow!).getByText('Số tiền cố định')).toBeInTheDocument();
    expect(within(existingRow!).getByText('300.000 ₫')).toBeInTheDocument();
    expect(within(existingRow!).getByText('500.000 ₫')).toBeInTheDocument();
    expect(within(existingRow!).getByText('1.500.000 ₫')).toBeInTheDocument();
    expect(within(existingRow!).getByText('25 / 100')).toBeInTheDocument();
    expect(within(existingRow!).getByText('Đang hoạt động')).toBeInTheDocument();
    expect(within(existingRow!).getByRole('progressbar', { name: /SANVE300/ })).toHaveAttribute(
      'aria-valuenow',
      '25',
    );

    await actor.click(screen.getByRole('button', { name: 'Tạo voucher' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tạo voucher mới')).toBeInTheDocument();

    await actor.type(within(dialog).getByLabelText('Mã voucher'), 'TEST100');
    await actor.type(within(dialog).getByLabelText('Giá trị giảm (₫)'), '100000');
    await actor.type(within(dialog).getByLabelText('Giới hạn lượt sử dụng'), '10');
    fireEvent.change(within(dialog).getByLabelText('Ngày bắt đầu'), {
      target: { value: relativeLocalDateTime(-1) },
    });
    fireEvent.change(within(dialog).getByLabelText('Ngày kết thúc'), {
      target: { value: relativeLocalDateTime(30) },
    });

    await actor.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Đã tạo voucher TEST100')).toBeInTheDocument();

    const createdRow = (await screen.findByText('TEST100')).closest('tr');
    expect(createdRow).not.toBeNull();
    expect(within(createdRow!).getByText('100.000 ₫')).toBeInTheDocument();
    expect(within(createdRow!).getByText('0 / 10')).toBeInTheDocument();
    expect(within(createdRow!).getByText('Đang hoạt động')).toBeInTheDocument();

    const client = createApiClient();
    const validation = await client.POST('/public/vouchers/validate', {
      body: { promoCode: 'TEST100', orderAmount: 5000000 },
    });
    expect(validation.error).toBeUndefined();
    expect(validation.response.status).toBe(200);
    expect(validation.data?.data).toMatchObject({
      valid: true,
      promoCode: 'TEST100',
      discountType: 'FIXED',
      discountValue: 100000,
      discountAmount: 100000,
      finalAmount: 4900000,
    });
  });

  it('turns off is_active immediately so POST /public/vouchers/validate rejects the code (AC2)', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    await createVoucherViaApi({ code: 'TEST100' });
    renderAppAt('/admin/promotions');

    const row = (await screen.findByText('TEST100')).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row!).getByText('Đang hoạt động')).toBeInTheDocument();

    const client = createApiClient();
    const activeValidation = await client.POST('/public/vouchers/validate', {
      body: { promoCode: 'TEST100', orderAmount: 1000000 },
    });
    expect(activeValidation.response.status).toBe(200);

    await actor.click(within(row!).getByRole('switch', { name: 'Tạm khóa voucher TEST100' }));

    await waitFor(() => {
      const updatedRow = screen.getByText('TEST100').closest('tr');
      expect(updatedRow).not.toBeNull();
      expect(within(updatedRow!).getByText('Tạm khóa')).toBeInTheDocument();
    });
    expect(screen.getByText('Đã tạm khóa voucher TEST100')).toBeInTheDocument();

    const updatedRow = screen.getByText('TEST100').closest('tr')!;
    expect(
      within(updatedRow).getByRole('switch', { name: 'Kích hoạt voucher TEST100' }),
    ).toHaveAttribute('aria-checked', 'false');

    const rejected = await client.POST('/public/vouchers/validate', {
      body: { promoCode: 'TEST100', orderAmount: 1000000 },
    });
    expect(rejected.response.status).toBe(400);
    expect(rejected.error?.error.code).toBe('VOUCHER_INVALID');

    await actor.click(
      within(updatedRow).getByRole('switch', { name: 'Kích hoạt voucher TEST100' }),
    );
    await waitFor(() => {
      const reactivatedRow = screen.getByText('TEST100').closest('tr');
      expect(reactivatedRow).not.toBeNull();
      expect(within(reactivatedRow!).getByText('Đang hoạt động')).toBeInTheDocument();
    });

    const accepted = await client.POST('/public/vouchers/validate', {
      body: { promoCode: 'TEST100', orderAmount: 1000000 },
    });
    expect(accepted.response.status).toBe(200);
    expect(accepted.data?.data.discountAmount).toBe(100000);
  });

  it('keeps the create modal open and shows the duplicate-code error when POST returns 409', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');
    await screen.findByText('SANVE300');

    await actor.click(screen.getByRole('button', { name: 'Tạo voucher' }));
    const dialog = await screen.findByRole('dialog');
    await actor.type(within(dialog).getByLabelText('Mã voucher'), 'SANVE300');
    await actor.type(within(dialog).getByLabelText('Giá trị giảm (₫)'), '50000');
    await actor.type(within(dialog).getByLabelText('Giới hạn lượt sử dụng'), '5');
    fireEvent.change(within(dialog).getByLabelText('Ngày bắt đầu'), {
      target: { value: relativeLocalDateTime(-1) },
    });
    fireEvent.change(within(dialog).getByLabelText('Ngày kết thúc'), {
      target: { value: relativeLocalDateTime(30) },
    });

    await actor.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));

    expect(
      await within(dialog).findByText('Mã voucher đã tồn tại. Vui lòng chọn mã khác.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.querySelectorAll('table tbody tr')).toHaveLength(1);
  });

  it('rejects invalid voucher payloads with 400 VALIDATION_FAILED from the mock API', async () => {
    seedSession('OPS_ADMIN');
    const client = createApiClient();
    const validDates = {
      startDate: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };

    const invalidPercent = await client.POST('/admin/vouchers', {
      body: {
        code: 'BADPERCENT',
        discountType: 'PERCENT',
        discountValue: 150,
        usageLimit: 10,
        ...validDates,
      },
    });
    expect(invalidPercent.response.status).toBe(400);
    expect(invalidPercent.error?.error.code).toBe('VALIDATION_FAILED');

    const invalidDates = await client.POST('/admin/vouchers', {
      body: {
        code: 'BADDATE',
        discountType: 'FIXED',
        discountValue: 100000,
        usageLimit: 10,
        startDate: validDates.endDate,
        endDate: validDates.startDate,
      },
    });
    expect(invalidDates.response.status).toBe(400);
    expect(invalidDates.error?.error.code).toBe('VALIDATION_FAILED');

    const malformed = await fetch(`${API_BASE_URL}/admin/vouchers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        discountType: 'FIXED',
        discountValue: 100000,
        usageLimit: 10,
        ...validDates,
      }),
    });
    expect(malformed.status).toBe(400);
    const malformedBody = (await malformed.json()) as {
      error: { code: string };
    };
    expect(malformedBody.error.code).toBe('VALIDATION_FAILED');
  });

  it('validates PERCENT <= 100 and endDate > startDate on the client before submitting', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');
    await screen.findByText('SANVE300');

    await actor.click(screen.getByRole('button', { name: 'Tạo voucher' }));
    const dialog = await screen.findByRole('dialog');

    await actor.type(within(dialog).getByLabelText('Mã voucher'), 'BADPERCENT');
    await actor.click(within(dialog).getByRole('combobox', { name: 'Loại giảm' }));
    await actor.click(await screen.findByRole('option', { name: 'Phần trăm' }));
    await actor.type(within(dialog).getByLabelText('Giá trị giảm (%)'), '150');
    await actor.type(within(dialog).getByLabelText('Giới hạn lượt sử dụng'), '10');
    fireEvent.change(within(dialog).getByLabelText('Ngày bắt đầu'), {
      target: { value: relativeLocalDateTime(5) },
    });
    fireEvent.change(within(dialog).getByLabelText('Ngày kết thúc'), {
      target: { value: relativeLocalDateTime(2) },
    });

    await actor.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));

    expect(
      await within(dialog).findByText('Voucher giảm theo phần trăm không được vượt quá 100%.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Ngày kết thúc phải sau ngày bắt đầu.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('lets OPS_ADMIN edit an existing voucher and reflects updated values', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');

    const row = (await screen.findByText('SANVE300')).closest('tr');
    expect(row).not.toBeNull();
    await actor.click(within(row!).getByRole('button', { name: 'Chỉnh sửa voucher SANVE300' }));

    const dialog = await screen.findByRole('dialog');
    const codeInput = within(dialog).getByLabelText('Mã voucher');
    expect(codeInput).toHaveValue('SANVE300');
    expect(codeInput).toHaveAttribute('readonly');

    const discountInput = within(dialog).getByLabelText('Giá trị giảm (₫)');
    await actor.clear(discountInput);
    await actor.type(discountInput, '250000');
    const usageInput = within(dialog).getByLabelText('Giới hạn lượt sử dụng');
    await actor.clear(usageInput);
    await actor.type(usageInput, '200');

    await actor.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Đã cập nhật voucher SANVE300')).toBeInTheDocument();

    const updatedRow = screen.getByText('SANVE300').closest('tr')!;
    expect(await within(updatedRow).findByText('250.000 ₫')).toBeInTheDocument();
    expect(within(updatedRow).getByText('25 / 200')).toBeInTheDocument();
  });

  it('shows read-only voucher table for CS_STAFF without create/edit/toggle controls', async () => {
    seedSession('CS_STAFF');
    renderAppAt('/admin/promotions');

    expect(await screen.findByText('SANVE300')).toBeInTheDocument();
    expect(screen.getByText(/bạn chỉ có quyền xem danh sách voucher/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo voucher' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chỉnh sửa voucher/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('redirects MEMBER away from /admin/promotions to /403', async () => {
    seedSession('MEMBER');
    renderAppAt('/admin/promotions');

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/403'),
    );
  });

  it('filters vouchers by search term and status through GET /admin/vouchers', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    await createVoucherViaApi({ code: 'TEST100' });
    await createVoucherViaApi({
      code: 'SUMMER50',
      discountType: 'PERCENT',
      discountValue: 50,
      maxDiscount: 200000,
      usageLimit: 20,
      isActive: false,
    });
    renderAppAt('/admin/promotions');

    expect(await screen.findByText('SANVE300')).toBeInTheDocument();
    expect(screen.getByText('TEST100')).toBeInTheDocument();
    expect(screen.getByText('SUMMER50')).toBeInTheDocument();

    await actor.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await actor.click(await screen.findByRole('option', { name: 'Tạm khóa' }));

    await waitFor(() => {
      expect(screen.queryByText('SANVE300')).not.toBeInTheDocument();
      expect(screen.queryByText('TEST100')).not.toBeInTheDocument();
    });
    const summerRow = screen.getByText('SUMMER50').closest('tr');
    expect(summerRow).not.toBeNull();
    expect(within(summerRow!).getByText('50%')).toBeInTheDocument();
    expect(within(summerRow!).getByText('200.000 ₫')).toBeInTheDocument();

    await actor.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await actor.click(await screen.findByRole('option', { name: 'Tất cả trạng thái' }));
    expect(await screen.findByText('SANVE300')).toBeInTheDocument();

    await actor.type(screen.getByLabelText('Tìm theo mã voucher'), 'summer');
    await actor.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() => {
      expect(screen.queryByText('SANVE300')).not.toBeInTheDocument();
      expect(screen.queryByText('TEST100')).not.toBeInTheDocument();
    });
    expect(screen.getByText('SUMMER50')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Tìm theo mã voucher');
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(await screen.findByText('SANVE300')).toBeInTheDocument();

    await actor.type(searchInput, 'khongtontai');
    await actor.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    expect(await screen.findByText('Không tìm thấy voucher phù hợp')).toBeInTheDocument();
    expect(screen.queryByText('Chưa có mã giảm giá')).not.toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(await screen.findByText('SANVE300')).toBeInTheDocument();
    expect(screen.getByText('TEST100')).toBeInTheDocument();
    expect(screen.getByText('SUMMER50')).toBeInTheDocument();
  });

  it('navigates between pages and requests the next page from the API', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    const requestedPages: number[] = [];

    server.use(
      http.get(`${API_BASE_URL}/admin/vouchers`, ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? '0');
        requestedPages.push(page);
        return HttpResponse.json({
          success: true,
          data: {
            items: [
              {
                id: 900 + page,
                code: page === 0 ? 'PAGEONE' : 'PAGETWO',
                discountType: 'FIXED',
                discountValue: 100000,
                minOrderValue: 0,
                maxDiscount: null,
                usageLimit: 10,
                usedCount: 0,
                startDate: '2026-12-01T00:00:00Z',
                endDate: '2027-12-31T23:59:59Z',
                isActive: true,
              },
            ],
            pagination: { page, size: 20, totalElements: 21, totalPages: 2 },
          },
          meta: createMockMeta(),
        });
      }),
    );

    renderAppAt('/admin/promotions');
    expect(await screen.findByText('PAGEONE')).toBeInTheDocument();
    expect(screen.getByText('Trang 1 / 2 • 21 voucher')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();

    await actor.click(screen.getByRole('button', { name: 'Trang sau' }));

    expect(await screen.findByText('PAGETWO')).toBeInTheDocument();
    expect(requestedPages).toContain(1);
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeEnabled();
  });

  it('shows a load error with retry when GET /admin/vouchers fails, then recovers', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    let attempts = 0;

    server.use(
      http.get(`${API_BASE_URL}/admin/vouchers`, () => {
        attempts += 1;
        if (attempts === 1) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: 'VALIDATION_FAILED', message: 'boom' },
              meta: createMockMeta(),
            },
            { status: 500 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: {
            items: [
              {
                id: 1,
                code: 'SANVE300',
                discountType: 'FIXED',
                discountValue: 300000,
                minOrderValue: 1500000,
                maxDiscount: 500000,
                usageLimit: 100,
                usedCount: 25,
                startDate: '2026-12-01T00:00:00Z',
                endDate: '2027-12-31T23:59:59Z',
                isActive: true,
              },
            ],
            pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
          },
          meta: createMockMeta(),
        });
      }),
    );

    renderAppAt('/admin/promotions');
    expect(await screen.findByText('Không thể tải danh sách voucher.')).toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('SANVE300')).toBeInTheDocument();
    expect(attempts).toBeGreaterThanOrEqual(2);
  });

  it('keeps voucher state and shows an error toast when toggling fails', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    server.use(
      http.patch(`${API_BASE_URL}/admin/vouchers/:id`, () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'FORBIDDEN', message: 'nope' },
            meta: createMockMeta(),
          },
          { status: 403 },
        ),
      ),
    );

    renderAppAt('/admin/promotions');
    const row = (await screen.findByText('SANVE300')).closest('tr')!;
    await actor.click(within(row).getByRole('switch', { name: 'Tạm khóa voucher SANVE300' }));

    expect(
      await screen.findByText('Không thể cập nhật trạng thái voucher SANVE300.'),
    ).toBeInTheDocument();
    expect(within(row).getByRole('switch', { name: 'Tạm khóa voucher SANVE300' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('seeds SANVE300 relative to the current time so the checkout mock never expires with wall clock', () => {
    const voucher = findMockVoucherByCode('SANVE300');
    expect(voucher).toBeDefined();
    const now = Date.now();
    expect(new Date(voucher!.startDate).getTime()).toBeLessThan(now);
    expect(new Date(voucher!.endDate).getTime()).toBeGreaterThan(now);
    const evaluation = evaluateMockVoucher('SANVE300', 2_000_000);
    expect(evaluation.ok).toBe(true);
  });

  it('shows the backend serverMessage when POST returns a malformed 200 error payload', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    server.use(
      http.post(`${API_BASE_URL}/admin/vouchers`, () =>
        HttpResponse.json({
          success: false,
          error: { code: 'VALIDATION_FAILED', message: 'Backend từ chối dữ liệu' },
          meta: createMockMeta(),
        }),
      ),
    );

    renderAppAt('/admin/promotions');
    await screen.findByText('SANVE300');
    await actor.click(screen.getByRole('button', { name: 'Tạo voucher' }));
    const dialog = await screen.findByRole('dialog');
    await fillCreateVoucherForm(actor, dialog);
    await actor.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));

    expect(await within(dialog).findByText('Backend từ chối dữ liệu')).toBeInTheDocument();
  });

  it('blocks editing usageLimit below usedCount and shows the used-count helper', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');

    const row = (await screen.findByText('SANVE300')).closest('tr')!;
    await actor.click(within(row).getByRole('button', { name: 'Chỉnh sửa voucher SANVE300' }));
    const dialog = await screen.findByRole('dialog');
    const usageInput = within(dialog).getByLabelText('Giới hạn lượt sử dụng');
    expect(usageInput).toHaveAttribute('min', '25');
    expect(within(dialog).getByText('Đã sử dụng 25 lượt.')).toBeInTheDocument();

    await actor.clear(usageInput);
    await actor.type(usageInput, '10');
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(
      await within(dialog).findByText(
        'Giới hạn lượt sử dụng phải lớn hơn hoặc bằng số lượt đã dùng (25).',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('clears the percent validation error after switching discount type to FIXED', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    renderAppAt('/admin/promotions');
    await screen.findByText('SANVE300');

    await actor.click(screen.getByRole('button', { name: 'Tạo voucher' }));
    const dialog = await screen.findByRole('dialog');
    await actor.type(within(dialog).getByLabelText('Mã voucher'), 'SWITCH1');
    await actor.click(within(dialog).getByRole('combobox', { name: 'Loại giảm' }));
    await actor.click(await screen.findByRole('option', { name: 'Phần trăm' }));
    await actor.type(within(dialog).getByLabelText('Giá trị giảm (%)'), '150');
    await actor.type(within(dialog).getByLabelText('Giới hạn lượt sử dụng'), '10');
    fireEvent.change(within(dialog).getByLabelText('Ngày bắt đầu'), {
      target: { value: relativeLocalDateTime(-1) },
    });
    fireEvent.change(within(dialog).getByLabelText('Ngày kết thúc'), {
      target: { value: relativeLocalDateTime(30) },
    });

    await actor.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));
    expect(
      await within(dialog).findByText('Voucher giảm theo phần trăm không được vượt quá 100%.'),
    ).toBeInTheDocument();

    await actor.click(within(dialog).getByRole('combobox', { name: 'Loại giảm' }));
    await actor.click(await screen.findByRole('option', { name: 'Số tiền cố định' }));

    await waitFor(() => {
      expect(
        within(dialog).queryByText('Voucher giảm theo phần trăm không được vượt quá 100%.'),
      ).not.toBeInTheDocument();
    });
  });

  it('allows SUPER_ADMIN to manage vouchers', async () => {
    const actor = userEvent.setup();
    seedSession('SUPER_ADMIN');
    renderAppAt('/admin/promotions');

    expect(await screen.findByRole('button', { name: 'Tạo voucher' })).toBeInTheDocument();
    const row = (await screen.findByText('SANVE300')).closest('tr')!;
    expect(
      within(row).getByRole('button', { name: 'Chỉnh sửa voucher SANVE300' }),
    ).toBeInTheDocument();
    await actor.click(within(row).getByRole('switch', { name: 'Tạm khóa voucher SANVE300' }));

    expect(await screen.findByText('Đã tạm khóa voucher SANVE300')).toBeInTheDocument();
  });

  it('redirects unauthenticated guests from /admin/promotions to /login', async () => {
    renderAppAt('/admin/promotions');

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveAttribute('data-pathname', '/login'),
    );
  });

  it('shows read-only empty copy for CS_STAFF when no vouchers exist', async () => {
    seedSession('CS_STAFF');
    server.use(
      http.get(`${API_BASE_URL}/admin/vouchers`, () =>
        HttpResponse.json({
          success: true,
          data: {
            items: [],
            pagination: { page: 0, size: 20, totalElements: 0, totalPages: 0 },
          },
          meta: createMockMeta(),
        }),
      ),
    );

    renderAppAt('/admin/promotions');
    expect(await screen.findByText('Chưa có mã giảm giá')).toBeInTheDocument();
    expect(screen.getByText('Hiện chưa có mã giảm giá nào trong hệ thống.')).toBeInTheDocument();
    expect(
      screen.queryByText('Tạo voucher đầu tiên để khách hàng có thể áp dụng khi thanh toán.'),
    ).not.toBeInTheDocument();
  });

  it('auto-clamps to the last valid page after deactivating the only item on the last filtered page', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    let deactivatedLast = false;

    const makeVoucher = (id: number, code: string): AdminVoucherItem => ({
      id,
      code,
      discountType: 'FIXED',
      discountValue: 100000,
      minOrderValue: 0,
      maxDiscount: null,
      usageLimit: 10,
      usedCount: 0,
      startDate: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      isActive: id !== 21 || !deactivatedLast,
    });

    server.use(
      http.get(`${API_BASE_URL}/admin/vouchers`, ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? '0');
        const isActive = url.searchParams.get('isActive');
        const activeCount = deactivatedLast ? 20 : 21;
        const all = Array.from({ length: activeCount }, (_, index) =>
          makeVoucher(index + 1, `ACT-${index + 1}`),
        );
        const filtered = isActive === 'false' ? [] : all;
        const size = 20;
        const totalElements = filtered.length;
        const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
        return HttpResponse.json({
          success: true,
          data: {
            items: filtered.slice(page * size, page * size + size),
            pagination: { page, size, totalElements, totalPages },
          },
          meta: createMockMeta(),
        });
      }),
      http.patch(`${API_BASE_URL}/admin/vouchers/:id`, async ({ params, request }) => {
        const id = Number(params.id);
        const body = (await request.json()) as { isActive?: boolean };
        if (id === 21 && body.isActive === false) {
          deactivatedLast = true;
        }
        return HttpResponse.json({
          success: true,
          data: makeVoucher(id, `ACT-${id}`),
          meta: createMockMeta(),
        });
      }),
    );

    renderAppAt('/admin/promotions');
    expect(await screen.findByText('ACT-1')).toBeInTheDocument();
    await actor.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await actor.click(await screen.findByRole('option', { name: 'Đang hoạt động' }));
    await waitFor(() => expect(screen.getByText('Trang 1 / 2 • 21 voucher')).toBeInTheDocument());

    await actor.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('ACT-21')).toBeInTheDocument();
    const lastRow = screen.getByText('ACT-21').closest('tr')!;
    await actor.click(within(lastRow).getByRole('switch', { name: 'Tạm khóa voucher ACT-21' }));

    await waitFor(() => {
      expect(screen.queryByText('ACT-21')).not.toBeInTheDocument();
      expect(screen.getByText('ACT-1')).toBeInTheDocument();
      expect(screen.getByText('Trang 1 / 1 • 20 voucher')).toBeInTheDocument();
    });
    expect(screen.queryByText('Chưa có mã giảm giá')).not.toBeInTheDocument();
  });

  it('keeps each row switch disabled independently while concurrent toggles are in flight', async () => {
    const actor = userEvent.setup();
    seedSession('OPS_ADMIN');
    const baseVoucher = {
      discountType: 'FIXED' as const,
      discountValue: 100000,
      minOrderValue: 0,
      maxDiscount: null,
      usageLimit: 10,
      usedCount: 0,
      startDate: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      isActive: true,
    };
    const vouchers: AdminVoucherItem[] = [
      { ...baseVoucher, id: 101, code: 'VOUCHER-A' },
      { ...baseVoucher, id: 102, code: 'VOUCHER-B' },
    ];
    const releases = new Map<number, () => void>();

    server.use(
      http.get(`${API_BASE_URL}/admin/vouchers`, () =>
        HttpResponse.json({
          success: true,
          data: {
            items: vouchers,
            pagination: { page: 0, size: 20, totalElements: 2, totalPages: 1 },
          },
          meta: createMockMeta(),
        }),
      ),
      http.patch(`${API_BASE_URL}/admin/vouchers/:id`, async ({ params, request }) => {
        const id = Number(params.id);
        const body = (await request.json()) as { isActive?: boolean };
        await new Promise<void>((resolve) => {
          releases.set(id, resolve);
        });
        const index = vouchers.findIndex((voucher) => voucher.id === id);
        vouchers[index] = { ...vouchers[index]!, isActive: body.isActive ?? true };
        return HttpResponse.json({
          success: true,
          data: vouchers[index],
          meta: createMockMeta(),
        });
      }),
    );

    renderAppAt('/admin/promotions');
    const rowA = (await screen.findByText('VOUCHER-A')).closest('tr')!;
    const rowB = screen.getByText('VOUCHER-B').closest('tr')!;
    const switchA = within(rowA).getByRole('switch', { name: 'Tạm khóa voucher VOUCHER-A' });
    const switchB = within(rowB).getByRole('switch', { name: 'Tạm khóa voucher VOUCHER-B' });

    await actor.click(switchA);
    await waitFor(() => expect(switchA).toBeDisabled());
    await actor.click(switchB);
    await waitFor(() => expect(switchB).toBeDisabled());
    expect(switchA).toBeDisabled();
    await waitFor(() => expect(releases.size).toBe(2));

    await act(async () => {
      releases.get(101)?.();
      releases.get(102)?.();
    });

    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Kích hoạt voucher VOUCHER-A' })).toBeEnabled();
      expect(screen.getByRole('switch', { name: 'Kích hoạt voucher VOUCHER-B' })).toBeEnabled();
    });
  });
});
