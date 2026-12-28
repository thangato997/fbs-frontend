import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { formatVnd } from '@/lib/format';
import {
  type BookingCreatedData,
  type BookingPassenger,
  type BookingRepriceData,
  useBookingStore,
} from '@/stores/useBookingStore';
import { OrderSummarySidebar } from './OrderSummarySidebar';

const departure = {
  airportCode: 'SGN',
  airportName: 'Tan Son Nhat',
  cityName: 'Ho Chi Minh',
  localDateTime: '2026-12-10T23:30:00+07:00',
  utcDateTime: '2026-12-10T16:30:00Z',
  displayTime: '23:30',
  displayDate: '10/12/2026',
  timezoneLabel: 'GMT+7',
  dayOffset: 0,
};
const arrival = {
  airportCode: 'NRT',
  airportName: 'Narita',
  cityName: 'Tokyo',
  localDateTime: '2026-12-11T07:15:00+09:00',
  utcDateTime: '2026-12-10T22:15:00Z',
  displayTime: '07:15',
  displayDate: '11/12/2026',
  timezoneLabel: 'GMT+9',
  dayOffset: 1,
};
const segment = {
  flightId: 1,
  fareClassId: 10,
  fareFamilyName: 'Eco Standard',
  flightNumber: 'VN 300',
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  aircraftModel: 'A321',
  departure,
  arrival,
  seatsAvailable: 10,
};
const returnSegment = {
  ...segment,
  flightId: 2,
  fareClassId: 12,
  fareFamilyName: 'Eco Flex',
  flightNumber: 'VN 301',
  departure: {
    ...departure,
    airportCode: 'NRT',
    localDateTime: '2026-12-15T09:00:00+09:00',
    timezoneLabel: 'GMT+9',
    dayOffset: 0,
  },
  arrival: {
    ...arrival,
    airportCode: 'SGN',
    localDateTime: '2026-12-15T13:30:00+07:00',
    timezoneLabel: 'GMT+7',
    dayOffset: 0,
  },
};
const quote: BookingRepriceData = {
  repriceToken: 'reprice-1',
  expiresAt: '2026-12-10T14:00:00Z',
  priceChanged: false,
  isInternational: true,
  segments: [segment],
  priceBreakdown: {
    totalBaseFare: 800000,
    totalTaxAndSurcharge: 150000,
    totalServiceFee: 50000,
    totalAllInAmount: 1000000,
    currency: 'VND',
    passengerBreakdown: [],
  },
};
const booking: BookingCreatedData = {
  bookingId: 100,
  pnrCode: 'BOOK01',
  status: 'PENDING_PAYMENT',
  ttlExpiresAt: quote.expiresAt,
  ttlRemainingSeconds: 900,
  contact: { fullName: 'Test User', email: 'test@example.com', phone: '0900000000' },
  segments: [{ ...segment, durationMinutes: 345 }],
  passengers: [],
  priceBreakdown: {
    totalBaseFare: 800000,
    totalTaxAndSurcharge: 150000,
    totalServiceFee: 50000,
    totalSeatFee: 50000,
    totalAncillary: 250000,
    discountAmount: 0,
    grandTotal: 1250000,
    currency: 'VND',
  },
};
const seats = [{ flightId: 1, passengerTempId: 'p1', seatNumber: '12A' }];
const baggage = [{ flightId: 1, passengerTempId: 'p1', ancillaryCode: 'BAG20' }];
const localTimeSegment = (
  departureLocal: string,
  arrivalLocal: string,
  departureUtc = '2026-12-10T00:00:00Z',
  arrivalUtc = '2026-12-10T00:00:00Z',
  arrivalDayOffset = 0,
) => ({
  ...segment,
  departure: {
    ...departure,
    localDateTime: departureLocal,
    utcDateTime: departureUtc,
    timezoneLabel: 'invalid-zone',
    dayOffset: 0,
  },
  arrival: {
    ...arrival,
    localDateTime: arrivalLocal,
    utcDateTime: arrivalUtc,
    timezoneLabel: 'invalid-zone',
    dayOffset: arrivalDayOffset,
  },
});

const draftAdult: BookingPassenger = {
  tempId: 'p1',
  type: 'ADT',
  title: 'MR',
  lastName: 'NGUYEN',
  firstName: 'VAN AN',
  dob: '1995-01-01',
  nationality: 'VN',
};
const draftChild: BookingPassenger = {
  ...draftAdult,
  tempId: 'p2',
  type: 'CHD',
  title: 'MSTR',
  dob: '2019-01-01',
};

function renderSidebar() {
  return render(<OrderSummarySidebar counts={{ adult: 1, child: 0, infant: 0 }} />);
}
function amountFor(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling;
}
function hasText(parts: string[]) {
  return (text: string) => parts.every((part) => text.includes(part));
}

describe('OrderSummarySidebar', () => {
  const store = useBookingStore.getState();
  beforeEach(async () => {
    store.resetBooking();
    await i18n.changeLanguage('en');
  });
  afterEach(async () => {
    store.resetBooking();
    await i18n.changeLanguage('vi');
  });

  it('renders an empty itinerary without a fabricated amount', () => {
    renderSidebar();
    expect(screen.getByText('No itinerary selected yet.')).toBeInTheDocument();
    expect(screen.queryByText('Total (All-in)')).not.toBeInTheDocument();
  });

  it('shows local timestamps, fare family, localized overnight badges, and All-in total in VI and EN', async () => {
    store.setRepriceResult(quote);
    renderSidebar();
    const summary = screen.getByRole('complementary', { name: 'Order summary' });
    expect(summary).toHaveClass('lg:sticky', 'lg:top-24');
    expect(summary).not.toHaveClass('sticky');
    expect(summary.querySelector('[aria-live="polite"]')).toHaveAttribute('aria-atomic', 'true');
    expect(
      within(summary).getByText(hasText(['23:30', '10/12/2026', '07:15', '11/12/2026', '+1 day'])),
    ).toBeInTheDocument();
    expect(within(summary).getByText('Fare: Eco Standard')).toBeInTheDocument();
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1000000));

    await act(async () => {
      await i18n.changeLanguage('vi');
    });
    expect(
      within(summary).getByText(hasText(['23:30', '10/12/2026', '07:15', '11/12/2026', '+1 ngày'])),
    ).toBeInTheDocument();
    expect(within(summary).getByText('Gói: Eco Standard')).toBeInTheDocument();
    expect(amountFor('Tổng thanh toán (All-in)')).toHaveTextContent(formatVnd(1000000));
  });

  it.each([
    [
      'half-hour positive offset',
      '2026-07-01T08:05:00+05:30',
      '2026-07-01T11:20:00+05:30',
      '08:05 · 01/07/2026 (GMT+5:30)',
      '11:20 · 01/07/2026 (GMT+5:30)',
    ],
    [
      'negative DST-season offset',
      '2026-07-01T22:40:00-04:00',
      '2026-07-02T00:10:00-04:00',
      '22:40 · 01/07/2026 (GMT-4)',
      '00:10 · 02/07/2026 (GMT-4)',
    ],
    [
      'UTC Z suffix',
      '2026-12-10T08:00:00Z',
      '2026-12-10T10:30:00Z',
      '08:00 · 10/12/2026 (GMT+0)',
      '10:30 · 10/12/2026 (GMT+0)',
    ],
    [
      'fractional seconds with offset',
      '2026-12-10T08:30:00.123+07:00',
      '2026-12-10T10:40:00.000+07:00',
      '08:30 · 10/12/2026 (GMT+7)',
      '10:40 · 10/12/2026 (GMT+7)',
    ],
  ])('preserves %s local date, time and offset', (_label, dep, arr, expectedDep, expectedArr) => {
    store.setRepriceResult({ ...quote, segments: [localTimeSegment(dep, arr)] });
    renderSidebar();
    expect(
      screen.getByText((text) => text.includes(expectedDep) && text.includes(expectedArr)),
    ).toBeInTheDocument();
  });

  it('uses local calendar day difference for the overnight badge even when UTC dates match and arrival.dayOffset is 0', () => {
    store.setRepriceResult({
      ...quote,
      segments: [
        localTimeSegment(
          '2026-07-01T22:40:00-04:00',
          '2026-07-02T00:10:00-04:00',
          '2026-07-02T02:40:00Z',
          '2026-07-02T04:10:00Z',
          0,
        ),
      ],
    });
    renderSidebar();
    expect(
      screen.getByText(
        (text) => text.includes('00:10 · 02/07/2026 (GMT-4)') && text.includes('+1 day'),
      ),
    ).toBeInTheDocument();
  });

  it('pluralizes multi-day overnight badges in EN and VI', async () => {
    store.setRepriceResult({
      ...quote,
      segments: [localTimeSegment('2026-07-01T22:00:00+07:00', '2026-07-03T06:00:00+09:00')],
    });
    renderSidebar();
    expect(screen.getByText((text) => text.includes('+2 days'))).toBeInTheDocument();
    await act(async () => {
      await i18n.changeLanguage('vi');
    });
    expect(screen.getByText((text) => text.includes('+2 ngày'))).toBeInTheDocument();
  });

  it('renders malformed or invalid-second timestamps as unavailable and falls back to arrival.dayOffset', () => {
    store.setRepriceResult({
      ...quote,
      segments: [localTimeSegment('2026-12-10T08:00:60Z', 'bad', undefined, undefined, 1)],
    });
    renderSidebar();
    expect(screen.getByText('Time unavailable → Time unavailable · +1 day')).toBeInTheDocument();
  });

  it('renders round-trip segments with each fare family and children slot', () => {
    store.setRepriceResult({ ...quote, segments: [segment, returnSegment] });
    render(
      <OrderSummarySidebar counts={{ adult: 1, child: 0, infant: 0 }}>
        <button type="button">Continue to payment</button>
      </OrderSummarySidebar>,
    );
    expect(screen.getByText(/SGN → NRT · Vietnam Airlines \(VN 300\)/)).toBeInTheDocument();
    expect(screen.getByText('Fare: Eco Standard')).toBeInTheDocument();
    expect(screen.getByText(/NRT → SGN · Vietnam Airlines \(VN 301\)/)).toBeInTheDocument();
    expect(screen.getByText('Fare: Eco Flex')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue to payment' })).toBeInTheDocument();
  });

  it('updates for baggage and seats, distinguishing missing quotes from zero', () => {
    store.setRepriceResult(quote);
    renderSidebar();
    act(() => store.setAncillaries(baggage, 200000));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1200000));
    act(() => store.setSeatSelections(seats, 50000));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1250000));
    act(() => store.setAncillaries([]));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1050000));
    act(() => store.setSeatSelections([]));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1000000));
    act(() => store.setSeatSelections(seats, 0));
    expect(amountFor('Seats')).toHaveTextContent(formatVnd(0));
    act(() => store.setSeatSelections([{ ...seats[0], seatNumber: '12B' }]));
    expect(amountFor('Seats')).toHaveTextContent('Price pending');
    expect(amountFor('Total (All-in)')).toHaveTextContent('Price pending');
  });

  it('preserves quotes on same-token reprice, invalidates on new token, and clears selections on fare change', () => {
    store.setRepriceResult(quote);
    store.setAncillaries(baggage, 200000);
    store.setSeatSelections(seats, 50000);
    renderSidebar();
    act(() => store.setRepriceResult({ ...quote }));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1250000));
    act(() => store.setRepriceResult({ ...quote, repriceToken: 'reprice-2' }));
    expect(amountFor('Total (All-in)')).toHaveTextContent('Price pending');
    act(() => store.setRepriceResult({ ...quote, segments: [{ ...segment, fareClassId: 11 }] }));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1000000));
    expect(useBookingStore.getState()).toMatchObject({ seatSelections: [], ancillaries: [] });
  });

  it('uses server booking totals, hides zero ancillaries, and styles promo code discount in green', () => {
    store.setRepriceResult(quote);
    store.setAncillaries(baggage, 900000);
    store.setSeatSelections(seats, 400000);
    store.setPromoCode('TYPED');
    renderSidebar();
    expect(screen.queryByText(/Promo code|Voucher discount/)).not.toBeInTheDocument();

    act(() => store.setBookingCreated(booking));
    expect(amountFor('Seats and add-ons')).toHaveTextContent(formatVnd(250000));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1250000));

    const applied = {
      ...booking.priceBreakdown,
      promoCode: 'APPLIED',
      discountAmount: 150000,
      grandTotal: 1100000,
    };
    act(() => store.updateBookingPriceBreakdown(booking, applied));
    const discountAmount = amountFor('Promo code (APPLIED)');
    expect(discountAmount).toHaveTextContent(`−${formatVnd(150000)}`);
    expect(discountAmount).toHaveClass('text-semantic-success-foreground');
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1100000));

    act(() =>
      store.updateBookingPriceBreakdown(booking, {
        ...booking.priceBreakdown,
        promoCode: '   ',
        discountAmount: 100000,
        totalAncillary: 0,
        grandTotal: 900000,
      }),
    );
    expect(screen.queryByText('Seats and add-ons')).not.toBeInTheDocument();
    expect(amountFor('Voucher discount')).toHaveTextContent(`−${formatVnd(100000)}`);
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(900000));

    act(() =>
      store.updateBookingPriceBreakdown(booking, { ...booking.priceBreakdown, promoCode: null }),
    );
    expect(screen.queryByText(/Promo code|Voucher discount/)).not.toBeInTheDocument();
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1250000));
  });

  it('keeps same-token booking and ignores old booking responses after new token', () => {
    store.setRepriceResult(quote);
    store.setBookingCreated(booking);
    store.setPromoCode('OLD');
    const old = {
      ...booking.priceBreakdown,
      promoCode: 'OLD',
      discountAmount: 150000,
      grandTotal: 1100000,
    };
    store.updateBookingPriceBreakdown(booking, old);
    renderSidebar();
    act(() => store.setRepriceResult({ ...quote }));
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1100000));
    act(() => store.setRepriceResult({ ...quote, repriceToken: 'reprice-2' }));
    expect(useBookingStore.getState()).toMatchObject({ bookingCreated: null, promoCode: null });
    act(() => store.updateBookingPriceBreakdown(booking, old));
    const current = { ...booking, bookingId: 101, pnrCode: 'BOOK02' };
    act(() => store.setBookingCreated(current));
    act(() => store.updateBookingPriceBreakdown(booking, old));
    expect(useBookingStore.getState().bookingCreated).toEqual(current);
  });

  it('renders safely when bookingCreated exists without itinerary', () => {
    store.setBookingCreated(booking);
    render(<OrderSummarySidebar />);
    expect(screen.getByText(/SGN → NRT · Vietnam Airlines \(VN 300\)/)).toBeInTheDocument();
    expect(screen.queryByText('International')).not.toBeInTheDocument();
    expect(screen.queryByText(/Fare:/)).not.toBeInTheDocument();
    expect(amountFor('Total (All-in)')).toHaveTextContent(formatVnd(1250000));
    expect(screen.queryByText(/adult ·/)).not.toBeInTheDocument();
  });

  it('falls back to store counts when counts prop is omitted', () => {
    store.setSearchCriteria({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'NRT', departDate: '2026-12-10' }],
      passengers: { adult: 2, child: 0, infant: 1 },
      cabinClass: 'ECONOMY',
    });
    const { rerender } = render(<OrderSummarySidebar />);
    expect(screen.getByText('2 adult · 0 child · 1 infant')).toBeInTheDocument();

    act(() => store.setPassengers([draftAdult, draftChild]));
    rerender(<OrderSummarySidebar />);
    expect(screen.getByText('1 adult · 1 child · 0 infant')).toBeInTheDocument();

    act(() =>
      store.setBookingCreated({
        ...booking,
        passengers: [
          {
            passengerId: 1,
            type: 'ADT',
            title: 'MR',
            lastName: 'NGUYEN',
            firstName: 'VAN AN',
            fullNameIata: 'NGUYEN VAN AN',
          },
          {
            passengerId: 2,
            type: 'ADT',
            title: 'MS',
            lastName: 'TRAN',
            firstName: 'THI BINH',
            fullNameIata: 'TRAN THI BINH',
          },
          {
            passengerId: 3,
            type: 'INF',
            title: 'MISS',
            lastName: 'NGUYEN',
            firstName: 'BE',
            fullNameIata: 'NGUYEN BE',
          },
        ],
      }),
    );
    rerender(<OrderSummarySidebar />);
    expect(screen.getByText('2 adult · 0 child · 1 infant')).toBeInTheDocument();
  });
});
