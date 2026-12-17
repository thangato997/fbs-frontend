import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession } from '@/api/authSession';
import i18n from '@/i18n';
import {
  BOOKING_STORAGE_KEY,
  type BookingRepriceData,
  type BookingSearchCriteria,
  useBookingStore,
} from '@/stores/useBookingStore';
import { PassengerInfoPage } from './PassengerInfoPage';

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
}) {
  const store = useBookingStore.getState();
  store.setSearchCriteria(makeSearchCriteria());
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

function renderPassengerPage() {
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

  return render(<RouterProvider router={router} />);
}

beforeEach(async () => {
  sessionStorage.clear();
  useBookingStore.getState().resetBooking();
  clearAuthSession();
  await i18n.changeLanguage('vi');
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
