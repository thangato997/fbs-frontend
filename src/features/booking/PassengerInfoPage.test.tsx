import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession, setAuthSession, useAuthSessionStore } from '@/api/authSession';
import { API_BASE_URL } from '@/api/client';
import { createAppQueryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { getNationalityOptions } from '@/lib/nationalities';
import { createMockMeta } from '@/mocks/http';
import {
  BOOKING_STORAGE_KEY,
  type BookingRepriceData,
  type BookingSearchCriteria,
  useBookingStore,
} from '@/stores/useBookingStore';
import { PassengerInfoPage } from './PassengerInfoPage';

const server = setupServer();

function makeItinerary(isInternational: boolean): BookingRepriceData {
  return {
    repriceToken: 'rp_fe11_token',
    expiresAt: '2026-12-10T10:15:00Z',
    priceChanged: false,
    isInternational,
    segments: [
      {
        flightId: 10214,
        fareClassId: 3002,
        fareFamilyName: 'Eco Standard',
        flightNumber: 'VN 214',
        airlineCode: 'VN',
        airlineName: 'Vietnam Airlines',
        aircraftModel: 'Airbus A321',
        departure: {
          airportCode: 'SGN',
          airportName: 'Tan Son Nhat',
          cityName: 'Ho Chi Minh',
          terminal: 'T1',
          localDateTime: '2026-08-10T08:00:00+07:00',
          utcDateTime: '2026-08-10T01:00:00Z',
          displayTime: '08:00',
          displayDate: '10/08/2026',
          timezoneLabel: 'GMT+7',
          dayOffset: 0,
        },
        arrival: {
          airportCode: 'NRT',
          airportName: 'Narita',
          cityName: 'Tokyo',
          terminal: 'T1',
          localDateTime: '2026-08-15T22:00:00+07:00',
          utcDateTime: '2026-08-15T15:00:00Z',
          displayTime: '22:00',
          displayDate: '15/08/2026',
          timezoneLabel: 'GMT+7',
          dayOffset: 0,
        },
        seatsAvailable: 18,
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
  };
}

function makeSearchCriteria(passengers = { adult: 1, child: 0, infant: 0 }): BookingSearchCriteria {
  return {
    tripType: 'ONE_WAY',
    segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-08-10' }],
    passengers,
    cabinClass: 'ECONOMY',
  };
}

function seedValidInternationalDraft(overrides?: {
  passportExpiry?: string;
  lastName?: string;
  firstName?: string;
  counts?: { adult: number; child: number; infant: number };
}) {
  const store = useBookingStore.getState();
  store.setSearchCriteria(makeSearchCriteria(overrides?.counts));
  store.setRepriceResult(makeItinerary(true));
  store.setContact({
    fullName: 'Nguyễn Văn An',
    email: 'an.nguyen@email.com',
    phone: '0909 888 684',
  });
  store.setPassengers([
    {
      tempId: 'pax_1',
      type: 'ADT',
      title: 'MR',
      lastName: overrides?.lastName ?? 'Đặng',
      firstName: overrides?.firstName ?? 'Văn An',
      dob: '1995-08-15',
      nationality: 'VN',
      documentNumber: 'c1234567',
      passportExpiry: overrides?.passportExpiry ?? '2027-02-15',
      accompanyingAdtTempId: null,
      saveToProfile: false,
    },
  ]);
}

function renderPassengerPage(queryClient: QueryClient = createAppQueryClient()) {
  const router = createMemoryRouter(
    [
      {
        path: '/booking/passengers',
        element: (
          <>
            <Link to="/flights">Leave page</Link>
            <PassengerInfoPage />
          </>
        ),
      },
      { path: '/booking/checkout', element: <div>Checkout Destination</div> },
      { path: '/booking/addons', element: <div>Addons Destination</div> },
      { path: '/flights', element: <div>Flights Destination</div> },
    ],
    { initialEntries: ['/booking/passengers'] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function seedMemberSession() {
  setAuthSession({
    accessToken: 'access-token-int07',
    refreshToken: 'refresh-token-int07',
    user: {
      id: 1001,
      email: 'an.nguyen@email.com',
      phone: '0909888684',
      fullName: 'Nguyễn Văn An',
      role: 'MEMBER',
      status: 'ACTIVE',
      loyaltyTier: 'Hạng Vàng',
      loyaltyPoints: 2450,
    },
  });
}

// Differs from seedValidInternationalDraft() on every autofilled field, so
// assertions prove the quick-select actually overwrote the form values.
const overwritingSavedPassenger = {
  id: 601,
  title: 'MRS',
  lastName: 'LE',
  firstName: 'THI MOI',
  fullNameIata: 'LE THI MOI',
  passengerType: 'ADT',
  gender: 'FEMALE',
  dob: '1990-01-20',
  nationality: 'US',
  documentType: 'PASSPORT',
  documentNumber: 'B1234567',
  passportExpiry: '2032-06-30',
  isPassportValid6Months: true,
  loyaltyCardNumber: null,
};

const savedPassengersFixture = [
  {
    id: 501,
    title: 'MR',
    lastName: 'NGUYEN',
    firstName: 'VAN AN',
    fullNameIata: 'NGUYEN VAN AN',
    passengerType: 'ADT',
    gender: 'MALE',
    dob: '1995-08-15',
    nationality: 'VN',
    documentType: 'PASSPORT',
    documentNumber: 'C9812345',
    passportExpiry: '2031-05-20',
    isPassportValid6Months: true,
    loyaltyCardNumber: 'VN90123456',
  },
  {
    id: 503,
    title: 'MSTR',
    lastName: 'NGUYEN',
    firstName: 'GIA BAO',
    fullNameIata: 'NGUYEN GIA BAO',
    passengerType: 'CHD',
    gender: 'MALE',
    dob: '2020-03-10',
    nationality: 'VN',
    documentType: 'BIRTH_CERT',
    documentNumber: null,
    passportExpiry: '2029-03-10',
    isPassportValid6Months: true,
    loyaltyCardNumber: null,
  },
  {
    // Adult at booking time, but still 11 years old on the 2026-08-10 departure.
    id: 505,
    title: 'MR',
    lastName: 'NGUYEN',
    firstName: 'TRE NHAT',
    fullNameIata: 'NGUYEN TRE NHAT',
    passengerType: 'ADT',
    gender: 'MALE',
    dob: '2014-09-01',
    nationality: 'VN',
    documentType: 'PASSPORT',
    documentNumber: 'E1234567',
    passportExpiry: '2031-05-20',
    isPassportValid6Months: true,
    loyaltyCardNumber: null,
  },
];

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  window.localStorage.clear();
  sessionStorage.clear();
  useBookingStore.getState().resetBooking();
  clearAuthSession();
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  server.resetHandlers();
  clearAuthSession();
});

afterAll(() => {
  server.close();
});

describe('SCR-04 PassengerInfoPage (FE-11)', () => {
  it('renders contact card and dynamic passenger cards for ADT/CHD/INF counts', () => {
    useBookingStore
      .getState()
      .setSearchCriteria(makeSearchCriteria({ adult: 1, child: 1, infant: 1 }));

    renderPassengerPage();

    expect(screen.getByText('1. Thông tin liên hệ')).toBeInTheDocument();
    expect(screen.getByText('Hành khách 1 — Người lớn (ADT ≥ 12 tuổi)')).toBeInTheDocument();
    expect(screen.getByText('Hành khách 2 — Trẻ em (CHD 2–11 tuổi)')).toBeInTheDocument();
    expect(screen.getByText('Hành khách 3 — Em bé (INF 14 ngày – < 2 tuổi)')).toBeInTheDocument();
    expect(screen.getByText('Tối đa 1 INF / 1 ADT (BR-02)')).toBeInTheDocument();
    expect(screen.getByText('Đi kèm người lớn *')).toBeInTheDocument();
  });

  it('auto-normalizes Vietnamese accented names to IATA uppercase on input/blur (AC #2, BR-06)', async () => {
    renderPassengerPage();

    const lastNameInput = screen.getByLabelText('Họ (Last Name) *');
    fireEvent.change(lastNameInput, { target: { value: 'Đặng' } });
    expect(lastNameInput).toHaveValue('DANG');
    fireEvent.blur(lastNameInput);
    expect(lastNameInput).toHaveValue('DANG');

    const firstNameInput = screen.getByLabelText('Tên đệm & Tên (First & Middle) *');
    fireEvent.change(firstNameInput, { target: { value: 'Văn An' } });
    expect(firstNameInput).toHaveValue('VAN AN');
    fireEvent.blur(firstNameInput);
    expect(firstNameInput).toHaveValue('VAN AN');
    await waitFor(() => {
      expect(useBookingStore.getState().passengers[0]).toMatchObject({
        lastName: 'DANG',
        firstName: 'VAN AN',
      });
    });
  });

  it('blocks submit and shows the BR-07 error when international passport expires under 6 months (AC #1)', async () => {
    const user = userEvent.setup();
    seedValidInternationalDraft({ passportExpiry: '2027-02-14' });
    renderPassengerPage();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục chọn dịch vụ bổ trợ' }));

    expect(
      await screen.findByText(
        'Hộ chiếu phải còn hạn tối thiểu 6 tháng tính từ ngày kết thúc hành trình.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Vui lòng kiểm tra và sửa các lỗi được đánh dấu trước khi tiếp tục.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Checkout Destination')).not.toBeInTheDocument();
  });

  it('submits valid data through the wizard pipeline and persists normalized values to the store', async () => {
    const user = userEvent.setup();
    seedValidInternationalDraft();
    renderPassengerPage();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục chọn dịch vụ bổ trợ' }));

    expect(await screen.findByText('Checkout Destination')).toBeInTheDocument();

    const state = useBookingStore.getState();
    expect(state.contact).toEqual({
      fullName: 'Nguyễn Văn An',
      email: 'an.nguyen@email.com',
      phone: '0909888684',
    });
    expect(state.passengers[0]).toMatchObject({
      tempId: 'pax_1',
      lastName: 'DANG',
      firstName: 'VAN AN',
      documentNumber: 'C1234567',
      passportExpiry: '2027-02-15',
    });
  });

  it('does not trigger the unsaved-changes blocker when a dirty valid form submits', async () => {
    const user = userEvent.setup();
    seedValidInternationalDraft();
    renderPassengerPage();

    fireEvent.change(screen.getByLabelText('Email nhận vé (RFC 5322) *'), {
      target: { value: 'new.email@email.com' },
    });
    await user.click(screen.getByRole('button', { name: 'Tiếp tục chọn dịch vụ bổ trợ' }));

    expect(await screen.findByText('Checkout Destination')).toBeInTheDocument();
    expect(screen.queryByText('Rời khỏi trang này?')).not.toBeInTheDocument();
    expect(useBookingStore.getState().contact?.email).toBe('new.email@email.com');
  });

  it('saves draft to sessionStorage (debounced) and warns beforeunload when dirty', async () => {
    renderPassengerPage();

    const contactName = screen.getByLabelText('Họ và tên người liên hệ *');
    fireEvent.change(contactName, { target: { value: 'Nguyễn Văn An' } });

    await waitFor(() => {
      expect(useBookingStore.getState().contact?.fullName).toBe('Nguyễn Văn An');
    });
    expect(sessionStorage.getItem(BOOKING_STORAGE_KEY)).toContain('Nguyễn Văn An');

    const beforeUnloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(beforeUnloadEvent);
    expect(beforeUnloadEvent.defaultPrevented).toBe(true);
  });

  it('restores a persisted draft from sessionStorage on remount', () => {
    seedValidInternationalDraft({ lastName: 'DANG', firstName: 'VAN AN' });
    renderPassengerPage();

    expect(screen.getByDisplayValue('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByDisplayValue('an.nguyen@email.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0909 888 684')).toBeInTheDocument();
    expect(screen.getByDisplayValue('DANG')).toBeInTheDocument();
    expect(screen.getByDisplayValue('VAN AN')).toBeInTheDocument();
  });

  it('shows a router confirmation modal before leaving with dirty changes', async () => {
    const user = userEvent.setup();
    renderPassengerPage();

    fireEvent.change(screen.getByLabelText('Họ và tên người liên hệ *'), {
      target: { value: 'Nguyễn Văn An' },
    });

    await user.click(screen.getByRole('link', { name: 'Leave page' }));
    expect(await screen.findByText('Rời khỏi trang này?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ở lại trang' }));
    await waitFor(() => {
      expect(screen.queryByText('Rời khỏi trang này?')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: 'Leave page' }));
    expect(await screen.findByText('Rời khỏi trang này?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rời khỏi trang' }));
    expect(await screen.findByText('Flights Destination')).toBeInTheDocument();
  });
});

describe('SCR-04 quick select from saved passengers (INT-07)', () => {
  it('hides the quick-select dropdown and does not call /member/saved-passengers for guests', async () => {
    let savedPassengerRequests = 0;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () => {
        savedPassengerRequests += 1;
        return HttpResponse.json({
          success: true,
          data: savedPassengersFixture,
          meta: createMockMeta(),
        });
      }),
    );
    renderPassengerPage();

    expect(screen.queryByLabelText('Chọn nhanh từ hành khách đã lưu')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(savedPassengerRequests).toBe(0);
    });
  });

  it('does not fetch or show quick-select when a session user exists without an access token', async () => {
    let savedPassengerRequests = 0;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () => {
        savedPassengerRequests += 1;
        return HttpResponse.json({
          success: true,
          data: savedPassengersFixture,
          meta: createMockMeta(),
        });
      }),
    );
    seedMemberSession();
    useAuthSessionStore.setState({ accessToken: null });
    renderPassengerPage();

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(savedPassengerRequests).toBe(0);
    });
  });

  it('overwrites all IATA fields, resets saveToProfile, and allows selecting the same passenger again (AC #1)', async () => {
    const actor = userEvent.setup();
    let authorizationHeader: string | null = null;
    let acceptLanguageHeader: string | null = null;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, ({ request }) => {
        authorizationHeader = request.headers.get('Authorization');
        acceptLanguageHeader = request.headers.get('Accept-Language');
        return HttpResponse.json({
          success: true,
          data: [overwritingSavedPassenger],
          meta: createMockMeta(),
        });
      }),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    const quickSelect = await screen.findByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    expect(authorizationHeader).toBe('Bearer access-token-int07');
    expect(acceptLanguageHeader).toBe('vi');
    expect(quickSelect).toHaveTextContent('Chọn hành khách đã lưu');

    const saveCheckbox = screen.getByRole('checkbox', {
      name: 'Lưu vào danh sách hành khách thường xuyên',
    });
    await actor.click(saveCheckbox);
    expect(saveCheckbox).toBeChecked();

    await actor.click(quickSelect);
    await actor.click(screen.getByRole('option', { name: 'MRS · LE THI MOI · 20/01/1990' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Họ (Last Name) *')).toHaveValue('LE');
    });
    expect(screen.getByLabelText('Tên đệm & Tên (First & Middle) *')).toHaveValue('THI MOI');
    expect(screen.getByLabelText('Số hộ chiếu *')).toHaveValue('B1234567');
    expect(screen.getByLabelText('Ngày sinh *')).toHaveTextContent('20/01/1990');
    expect(screen.getByLabelText('Hạn hộ chiếu *')).toHaveTextContent('30/06/2032');
    expect(screen.getByRole('combobox', { name: 'Danh xưng *' })).toHaveTextContent('MRS');
    const usLabel = getNationalityOptions('vi').find((option) => option.value === 'US')?.label;
    expect(screen.getByRole('combobox', { name: 'Quốc tịch *' })).toHaveTextContent(
      usLabel ?? 'US',
    );
    expect(saveCheckbox).not.toBeChecked();
    expect(
      screen.getByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).toHaveTextContent('Chọn hành khách đã lưu');

    const lastNameInput = screen.getByLabelText('Họ (Last Name) *');
    await actor.clear(lastNameInput);
    await actor.type(lastNameInput, 'CHANGED');
    expect(lastNameInput).toHaveValue('CHANGED');

    await actor.click(screen.getByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }));
    await actor.click(screen.getByRole('option', { name: 'MRS · LE THI MOI · 20/01/1990' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Họ (Last Name) *')).toHaveValue('LE');
    });

    await actor.click(screen.getByRole('button', { name: 'Tiếp tục chọn dịch vụ bổ trợ' }));

    expect(await screen.findByText('Checkout Destination')).toBeInTheDocument();
    expect(useBookingStore.getState().passengers[0]).toMatchObject({
      tempId: 'pax_1',
      type: 'ADT',
      title: 'MRS',
      lastName: 'LE',
      firstName: 'THI MOI',
      dob: '1990-01-20',
      nationality: 'US',
      documentNumber: 'B1234567',
      passportExpiry: '2032-06-30',
      saveToProfile: false,
    });
  });

  it('maps a saved female child title to MS when the passenger is an adult on the departure date', async () => {
    const actor = userEvent.setup();
    const femaleNowAdult = {
      id: 602,
      title: 'MISS',
      lastName: 'PHAM',
      firstName: 'THI TRE',
      fullNameIata: 'PHAM THI TRE',
      passengerType: 'CHD',
      gender: 'FEMALE',
      dob: '2014-07-01',
      nationality: 'VN',
      documentType: 'PASSPORT',
      documentNumber: 'F1234567',
      passportExpiry: '2032-06-30',
      isPassportValid6Months: true,
      loyaltyCardNumber: null,
    };
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [femaleNowAdult],
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    const quickSelect = await screen.findByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    await actor.click(quickSelect);
    await actor.click(screen.getByRole('option', { name: 'MISS · PHAM THI TRE · 01/07/2014' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Họ (Last Name) *')).toHaveValue('PHAM');
    });
    expect(screen.getByRole('combobox', { name: 'Danh xưng *' })).toHaveTextContent('MS');
  });

  it('does not autofill a CCCD number into the international passport field', async () => {
    const actor = userEvent.setup();
    const cccdPassenger = {
      ...overwritingSavedPassenger,
      id: 603,
      title: 'MR',
      gender: 'MALE',
      lastName: 'PHAM',
      firstName: 'VAN CCCD',
      fullNameIata: 'PHAM VAN CCCD',
      nationality: 'VN',
      documentType: 'CCCD',
      documentNumber: '079095012345',
    };
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [cccdPassenger],
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    await actor.click(
      await screen.findByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    );
    await actor.click(screen.getByRole('option', { name: 'MR · PHAM VAN CCCD · 20/01/1990' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Họ (Last Name) *')).toHaveValue('PHAM');
    });
    expect(screen.getByLabelText('Số hộ chiếu *')).toHaveValue('');
    expect(await screen.findByText('Vui lòng nhập số hộ chiếu.')).toBeInTheDocument();
  });

  it('adds a localized nationality option for ISO-2 codes outside the common list', async () => {
    const actor = userEvent.setup();
    const brazilPassenger = {
      ...overwritingSavedPassenger,
      id: 604,
      title: 'MR',
      gender: 'MALE',
      lastName: 'SILVA',
      firstName: 'JOAO',
      fullNameIata: 'SILVA JOAO',
      nationality: 'BR',
      documentNumber: 'BR1234567',
    };
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [brazilPassenger],
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    await actor.click(
      await screen.findByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    );
    await actor.click(screen.getByRole('option', { name: 'MR · SILVA JOAO · 20/01/1990' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Họ (Last Name) *')).toHaveValue('SILVA');
    });
    const brLabel = getNationalityOptions('vi', ['BR']).find(
      (option) => option.value === 'BR',
    )?.label;
    const nationalitySelect = screen.getByRole('combobox', { name: 'Quốc tịch *' });
    expect(nationalitySelect).toHaveTextContent(brLabel ?? 'BR');
    expect(nationalitySelect).not.toHaveTextContent('Chọn quốc tịch');

    await actor.click(screen.getByRole('button', { name: 'Tiếp tục chọn dịch vụ bổ trợ' }));
    expect(await screen.findByText('Checkout Destination')).toBeInTheDocument();
    expect(useBookingStore.getState().passengers[0]?.nationality).toBe('BR');
  });

  it('filters saved passengers by age group on the departure date for CHD slots', async () => {
    const actor = userEvent.setup();
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: savedPassengersFixture,
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft({ counts: { adult: 1, child: 1, infant: 0 } });

    renderPassengerPage();

    const quickSelects = await screen.findAllByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    expect(quickSelects).toHaveLength(2);

    await actor.click(quickSelects[1]!);
    expect(
      screen.getByRole('option', { name: 'MR · NGUYEN TRE NHAT · 01/09/2014' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'MSTR · NGUYEN GIA BAO · 10/03/2020' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'MR · NGUYEN VAN AN · 15/08/1995' }),
    ).not.toBeInTheDocument();

    await actor.click(screen.getByRole('option', { name: 'MR · NGUYEN TRE NHAT · 01/09/2014' }));

    await waitFor(() => {
      expect(document.getElementById('passenger-1-last-name')).toHaveValue('NGUYEN');
    });
    expect(document.getElementById('passenger-1-first-name')).toHaveValue('TRE NHAT');
    expect(document.getElementById('passenger-1-title')).toHaveTextContent('MSTR');
    expect(screen.queryByText(/Ngày sinh không khớp với nhóm tuổi Trẻ em/)).not.toBeInTheDocument();
  });

  it('shows matching saved infants in the INF slot and fills their IATA fields', async () => {
    const actor = userEvent.setup();
    const savedInfant = {
      id: 701,
      title: 'MISS',
      lastName: 'TRAN',
      firstName: 'BE NGOAN',
      fullNameIata: 'TRAN BE NGOAN',
      passengerType: 'INF',
      gender: 'FEMALE',
      dob: '2025-10-01',
      nationality: 'VN',
      documentType: 'BIRTH_CERT',
      documentNumber: null,
      passportExpiry: '2029-10-01',
      isPassportValid6Months: true,
      loyaltyCardNumber: null,
    };
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [savedInfant],
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft({ counts: { adult: 1, child: 0, infant: 1 } });

    renderPassengerPage();

    const quickSelects = await screen.findAllByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    expect(quickSelects).toHaveLength(1);

    await actor.click(quickSelects[0]!);
    await actor.click(screen.getByRole('option', { name: 'MISS · TRAN BE NGOAN · 01/10/2025' }));

    await waitFor(() => {
      expect(document.getElementById('passenger-1-last-name')).toHaveValue('TRAN');
    });
    expect(document.getElementById('passenger-1-first-name')).toHaveValue('BE NGOAN');
    expect(document.getElementById('passenger-1-title')).toHaveTextContent('MISS');
    expect(document.getElementById('passenger-1-dob')).toHaveTextContent('01/10/2025');
    expect(document.getElementById('passenger-0-last-name')).toHaveValue('Đặng');
  });

  it('does not render a loading placeholder during cold load, then shows options once loaded', async () => {
    let resolveRequest!: () => void;
    const responseGate = new Promise<void>((resolve) => {
      resolveRequest = resolve;
    });
    let requestStarted = false;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, async () => {
        requestStarted = true;
        await responseGate;
        return HttpResponse.json({
          success: true,
          data: [overwritingSavedPassenger],
          meta: createMockMeta(),
        });
      }),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    await waitFor(() => {
      expect(requestStarted).toBe(true);
    });
    expect(
      screen.queryByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).not.toBeInTheDocument();

    resolveRequest();
    expect(
      await screen.findByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).toBeInTheDocument();
  });

  it('renders no quick-select or error alert when the saved passenger list is empty', async () => {
    let savedPassengerRequests = 0;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () => {
        savedPassengerRequests += 1;
        return HttpResponse.json({
          success: true,
          data: [],
          meta: createMockMeta(),
        });
      }),
    );
    seedMemberSession();
    seedValidInternationalDraft();

    renderPassengerPage();

    await waitFor(() => {
      expect(savedPassengerRequests).toBe(1);
    });
    expect(
      screen.queryByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows one shared alert with retry when saved passengers fail to load, then recovers on retry', async () => {
    const actor = userEvent.setup();
    let failedRequests = 0;
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () => {
        failedRequests += 1;
        return HttpResponse.json(
          {
            success: false,
            error: { code: 'INTERNAL_ERROR', message: 'Backend unavailable' },
            meta: createMockMeta(),
          },
          { status: 500 },
        );
      }),
    );
    seedMemberSession();
    seedValidInternationalDraft({ counts: { adult: 1, child: 1, infant: 0 } });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    renderPassengerPage(queryClient);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Không thể tải danh sách hành khách đã lưu. Bạn vẫn có thể nhập thủ công.',
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(
      screen.queryByRole('combobox', { name: 'Chọn nhanh từ hành khách đã lưu' }),
    ).not.toBeInTheDocument();

    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [overwritingSavedPassenger],
          meta: createMockMeta(),
        }),
      ),
    );
    await actor.click(screen.getByRole('button', { name: 'Thử lại' }));

    const recoveredQuickSelects = await screen.findAllByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    expect(recoveredQuickSelects).toHaveLength(1);
    expect(failedRequests).toBe(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables a saved passenger option already used by another passenger card', async () => {
    const actor = userEvent.setup();
    server.use(
      http.get(`${API_BASE_URL}/member/saved-passengers`, () =>
        HttpResponse.json({
          success: true,
          data: [overwritingSavedPassenger],
          meta: createMockMeta(),
        }),
      ),
    );
    seedMemberSession();
    seedValidInternationalDraft({ counts: { adult: 2, child: 0, infant: 0 } });

    renderPassengerPage();

    const quickSelects = await screen.findAllByRole('combobox', {
      name: 'Chọn nhanh từ hành khách đã lưu',
    });
    expect(quickSelects).toHaveLength(2);

    await actor.click(quickSelects[0]!);
    await actor.click(screen.getByRole('option', { name: 'MRS · LE THI MOI · 20/01/1990' }));
    await waitFor(() => {
      expect(document.getElementById('passenger-0-last-name')).toHaveValue('LE');
    });

    await actor.click(quickSelects[1]!);
    expect(screen.getByRole('option', { name: 'MRS · LE THI MOI · 20/01/1990' })).toHaveAttribute(
      'data-disabled',
    );
  });
});
