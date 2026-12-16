import { beforeEach, describe, expect, it } from 'vitest';
import {
  BOOKING_STORAGE_KEY,
  type BookingCreatedData,
  type BookingRepriceData,
  useBookingStore,
} from './useBookingStore';

const mockRepriceData: BookingRepriceData = {
  repriceToken: 'rp_test_123456',
  expiresAt: '2026-12-10T10:15:00Z',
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
      departure: {
        airportCode: 'SGN',
        airportName: 'Tan Son Nhat',
        cityName: 'Ho Chi Minh',
        terminal: 'T1',
        localDateTime: '2026-12-10T08:30:00+07:00',
        utcDateTime: '2026-12-10T01:30:00Z',
        displayTime: '08:30',
        displayDate: '10/12/2026',
        timezoneLabel: 'GMT+7',
        dayOffset: 0,
      },
      arrival: {
        airportCode: 'HAN',
        airportName: 'Noi Bai',
        cityName: 'Ha Noi',
        terminal: 'T1',
        localDateTime: '2026-12-10T10:40:00+07:00',
        utcDateTime: '2026-12-10T03:40:00Z',
        displayTime: '10:40',
        displayDate: '10/12/2026',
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

describe('useBookingStore', () => {
  beforeEach(() => {
    sessionStorage.clear();
    useBookingStore.getState().resetBooking();
  });

  it('stores and restores itinerary and repriceToken from sessionStorage across reload', async () => {
    const store = useBookingStore.getState();

    store.setSearchCriteria({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-10' }],
      passengers: { adult: 1, child: 0, infant: 0 },
      cabinClass: 'ECONOMY',
    });
    store.setRepriceResult(mockRepriceData);
    store.setPassengers([
      {
        tempId: 'pax_1',
        type: 'ADT',
        title: 'MR',
        lastName: 'NGUYEN',
        firstName: 'VAN AN',
        dob: '1995-08-15',
        nationality: 'VN',
      },
    ]);
    store.setAncillaries([
      { flightId: 10214, passengerTempId: 'pax_1', ancillaryCode: 'BAG_20KG' },
    ]);

    const persistedRaw = sessionStorage.getItem(BOOKING_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    expect(persistedRaw).toContain('rp_test_123456');

    // Simulate F5 reload: in-memory state is wiped while sessionStorage retains the snapshot
    useBookingStore.getState().resetBooking();
    expect(useBookingStore.getState().repriceToken).toBeNull();
    sessionStorage.setItem(BOOKING_STORAGE_KEY, persistedRaw as string);

    await useBookingStore.persist.rehydrate();

    const restored = useBookingStore.getState();
    expect(restored.repriceToken).toBe('rp_test_123456');
    expect(restored.itinerary?.segments[0]?.flightNumber).toBe('VN 214');
    expect(restored.searchCriteria?.segments[0]?.origin).toBe('SGN');
    expect(restored.passengers).toHaveLength(1);
    expect(restored.ancillaries[0]?.ancillaryCode).toBe('BAG_20KG');
  });

  it('stores bookingCreated and resets cleanly', () => {
    const mockBookingCreated = {
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'PENDING_PAYMENT',
      ttlExpiresAt: '2026-12-10T10:15:00Z',
      ttlRemainingSeconds: 900,
    } as BookingCreatedData;

    useBookingStore.getState().setBookingCreated(mockBookingCreated);
    expect(useBookingStore.getState().bookingCreated?.pnrCode).toBe('VX8K9P');

    useBookingStore.getState().resetBooking();
    expect(useBookingStore.getState().bookingCreated).toBeNull();
    expect(useBookingStore.getState().repriceToken).toBeNull();
  });

  it('upserts passengers by tempId without duplicating', () => {
    const store = useBookingStore.getState();
    store.upsertPassenger({
      tempId: 'pax_1',
      type: 'ADT',
      title: 'MR',
      lastName: 'NGUYEN',
      firstName: 'VAN AN',
      dob: '1995-08-15',
      nationality: 'VN',
    });
    store.upsertPassenger({
      tempId: 'pax_1',
      type: 'ADT',
      title: 'MR',
      lastName: 'NGUYEN',
      firstName: 'VAN BINH',
      dob: '1995-08-15',
      nationality: 'VN',
    });

    const passengers = useBookingStore.getState().passengers;
    expect(passengers).toHaveLength(1);
    expect(passengers[0]?.firstName).toBe('VAN BINH');
  });

  it('clears stale seatSelections, ancillaries and bookingCreated when itinerary flightIds change', () => {
    const store = useBookingStore.getState();
    store.setRepriceResult(mockRepriceData);
    store.setSeatSelections([{ flightId: 10214, passengerTempId: 'pax_1', seatNumber: '12A' }]);
    store.setAncillaries([
      { flightId: 10214, passengerTempId: 'pax_1', ancillaryCode: 'BAG_20KG' },
    ]);
    store.setBookingCreated({
      bookingId: 90012,
      pnrCode: 'VX8K9P',
      status: 'PENDING_PAYMENT',
      ttlExpiresAt: '2026-12-10T10:15:00Z',
      ttlRemainingSeconds: 900,
    } as BookingCreatedData);

    // Re-pricing the same flight keeps selections
    store.setRepriceResult({ ...mockRepriceData, repriceToken: 'rp_same_flight' });
    expect(useBookingStore.getState().seatSelections).toHaveLength(1);
    expect(useBookingStore.getState().ancillaries).toHaveLength(1);

    // Selecting a different flight clears stale selections and bookingCreated
    const newItinerary: BookingRepriceData = {
      ...mockRepriceData,
      repriceToken: 'rp_new_flight',
      segments: [{ ...mockRepriceData.segments[0]!, flightId: 20500, flightNumber: 'VN 250' }],
    };
    store.setRepriceResult(newItinerary);
    expect(useBookingStore.getState().repriceToken).toBe('rp_new_flight');
    expect(useBookingStore.getState().seatSelections).toEqual([]);
    expect(useBookingStore.getState().ancillaries).toEqual([]);
    expect(useBookingStore.getState().bookingCreated).toBeNull();
  });
});
