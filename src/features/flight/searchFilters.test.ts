import { describe, expect, it } from 'vitest';
import type { FareFamilyProceedPayload } from '@/features/booking/fareHelpers';
import type { BookingSearchCriteria } from '@/stores/useBookingStore';
import type { AirportEndpointInfo, FlightItineraryCard } from './api';
import {
  applyFlightFiltersAndSort,
  buildAcceptedRepriceData,
  buildFlightSearchRequest,
  countActiveFilters,
  DEFAULT_FLIGHT_FILTERS,
  formatDurationMinutes,
  formatIsoDateDisplay,
  getEndpointLocalHour,
} from './searchFilters';

function makeEndpoint(overrides: Partial<AirportEndpointInfo> = {}): AirportEndpointInfo {
  return {
    airportCode: 'SGN',
    cityName: 'TP. Hồ Chí Minh',
    airportName: 'Tân Sơn Nhất',
    terminal: 'T1',
    localDateTime: '2026-12-10T07:00:00+07:00',
    utcDateTime: '2026-12-10T00:00:00Z',
    displayTime: '07:00',
    displayDate: '10/12/2026',
    timezoneLabel: 'GMT+7',
    dayOffset: 0,
    ...overrides,
  };
}

function makeFlight(id: string, overrides: Partial<FlightItineraryCard> = {}): FlightItineraryCard {
  return {
    itineraryId: id,
    segmentIndex: 0,
    isInternational: false,
    airlineCode: 'VN',
    airlineName: 'Vietnam Airlines',
    primaryFlightNumber: `VN ${id}`,
    aircraftModel: 'Airbus A321',
    departure: makeEndpoint(),
    arrival: makeEndpoint({
      airportCode: 'HAN',
      displayTime: '09:10',
      localDateTime: '2026-12-10T09:10:00+07:00',
      utcDateTime: '2026-12-10T02:10:00Z',
    }),
    totalDurationMinutes: 130,
    durationDisplay: '2g 10p',
    stopsCount: 0,
    stopSummaryText: 'Bay thẳng',
    lowestAllInPrice: 1690000,
    currency: 'VND',
    segments: [],
    fareFamilies: [],
    ...overrides,
  };
}

const sampleCriteria: BookingSearchCriteria = {
  tripType: 'ONE_WAY',
  segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-10' }],
  passengers: { adult: 1, child: 0, infant: 0 },
  cabinClass: 'ECONOMY',
};

describe('searchFilters helpers (FE-07)', () => {
  it('extracts airport local hour strictly from displayTime / localDateTime (BR-14)', () => {
    // Even if utcDateTime is 22:30Z (different day/hour in UTC), local displayTime is 05:30 GMT+7
    expect(
      getEndpointLocalHour(
        makeEndpoint({
          displayTime: '05:30',
          localDateTime: '2026-12-10T05:30:00+07:00',
          utcDateTime: '2026-12-09T22:30:00Z',
        }),
      ),
    ).toBe(5);

    // Falls back to localDateTime when displayTime is malformed
    expect(
      getEndpointLocalHour(
        makeEndpoint({
          displayTime: '',
          localDateTime: '2026-12-10T23:45:00+09:00',
          utcDateTime: '2026-12-10T14:45:00Z',
        }),
      ),
    ).toBe(23);

    expect(
      getEndpointLocalHour(
        makeEndpoint({
          displayTime: 'invalid',
          localDateTime: 'invalid',
        }),
      ),
    ).toBeNull();
  });

  it('builds OpenAPI-compliant FlightSearchRequest without undocumented arrivalTimeSlots', () => {
    const reqDirect = buildFlightSearchRequest(
      sampleCriteria,
      {
        stops: [0],
        airlineCodes: ['VN', 'VJ'],
        departureTimeSlots: ['MORNING'],
        arrivalTimeSlots: ['AFTERNOON'],
        priceRange: [1200000, 2200000],
      },
      'DURATION_ASC',
    );

    expect(reqDirect.directOnly).toBe(true);
    expect(reqDirect.sortBy).toBe('DURATION_ASC');
    expect(reqDirect.filters).toEqual({
      airlineCodes: ['VN', 'VJ'],
      maxStops: 0,
      departureTimeSlots: ['MORNING'],
      priceRange: { min: 1200000, max: 2200000 },
    });
    expect(reqDirect.filters).not.toHaveProperty('arrivalTimeSlots');

    // Including 2+ stops omits maxStops so backend returns all stops
    const reqAllStops = buildFlightSearchRequest(
      sampleCriteria,
      {
        ...DEFAULT_FLIGHT_FILTERS,
        stops: [0, 2],
      },
      'PRICE_ASC',
    );
    expect(reqAllStops.directOnly).toBe(false);
    expect(reqAllStops.filters).toBeUndefined();

    // Selecting 0 and 1 stops maps to maxStops = 1
    const reqUpToOneStop = buildFlightSearchRequest(
      sampleCriteria,
      {
        ...DEFAULT_FLIGHT_FILTERS,
        stops: [0, 1],
      },
      'PRICE_ASC',
    );
    expect(reqUpToOneStop.directOnly).toBe(false);
    expect(reqUpToOneStop.filters?.maxStops).toBe(1);
  });

  it('applies strict AND intersection across stops, airlines, departure/arrival slots and price range', () => {
    const flights: FlightItineraryCard[] = [
      makeFlight('vn-morning', {
        airlineCode: 'VN',
        stopsCount: 0,
        lowestAllInPrice: 1690000,
        departure: makeEndpoint({
          displayTime: '07:00',
          localDateTime: '2026-12-10T07:00:00+07:00',
        }),
        arrival: makeEndpoint({
          displayTime: '09:10',
          localDateTime: '2026-12-10T09:10:00+07:00',
        }),
      }),
      makeFlight('vn-evening', {
        airlineCode: 'VN',
        stopsCount: 0,
        lowestAllInPrice: 2450000,
        departure: makeEndpoint({
          displayTime: '22:45',
          localDateTime: '2026-12-10T22:45:00+07:00',
        }),
        arrival: makeEndpoint({
          displayTime: '00:55',
          localDateTime: '2026-12-11T00:55:00+07:00',
          dayOffset: 1,
        }),
      }),
      makeFlight('vj-morning', {
        airlineCode: 'VJ',
        stopsCount: 0,
        lowestAllInPrice: 1790000,
        departure: makeEndpoint({
          displayTime: '08:00',
          localDateTime: '2026-12-10T08:00:00+07:00',
        }),
        arrival: makeEndpoint({
          displayTime: '10:05',
          localDateTime: '2026-12-10T10:05:00+07:00',
        }),
      }),
      makeFlight('qh-stop-morning', {
        airlineCode: 'QH',
        stopsCount: 1,
        lowestAllInPrice: 1940000,
        departure: makeEndpoint({
          displayTime: '05:15',
          localDateTime: '2026-12-10T05:15:00+07:00',
        }),
        arrival: makeEndpoint({
          displayTime: '09:00',
          localDateTime: '2026-12-10T09:00:00+07:00',
        }),
      }),
      makeFlight('qh-two-stops', {
        airlineCode: 'QH',
        stopsCount: 3,
        lowestAllInPrice: 1500000,
        departure: makeEndpoint({
          displayTime: '13:00',
          localDateTime: '2026-12-10T13:00:00+07:00',
        }),
        arrival: makeEndpoint({
          displayTime: '19:00',
          localDateTime: '2026-12-10T19:00:00+07:00',
        }),
      }),
    ];

    expect(
      applyFlightFiltersAndSort(
        flights,
        {
          ...DEFAULT_FLIGHT_FILTERS,
          airlineCodes: ['VN'],
          departureTimeSlots: ['MORNING'],
        },
        'PRICE_ASC',
      ).map((f) => f.itineraryId),
    ).toEqual(['vn-morning']);

    expect(
      applyFlightFiltersAndSort(
        flights,
        {
          ...DEFAULT_FLIGHT_FILTERS,
          stops: [0],
          arrivalTimeSlots: ['EARLY_MORNING'],
        },
        'PRICE_ASC',
      ).map((f) => f.itineraryId),
    ).toEqual(['vn-evening']);

    expect(
      applyFlightFiltersAndSort(
        flights,
        {
          ...DEFAULT_FLIGHT_FILTERS,
          stops: [2],
        },
        'PRICE_ASC',
      ).map((f) => f.itineraryId),
    ).toEqual(['qh-two-stops']);

    expect(
      applyFlightFiltersAndSort(
        flights,
        {
          ...DEFAULT_FLIGHT_FILTERS,
          priceRange: [1700000, 2000000],
        },
        'PRICE_ASC',
      ).map((f) => f.itineraryId),
    ).toEqual(['vj-morning', 'qh-stop-morning']);
  });

  it('sorts deterministically across PRICE_ASC, DURATION_ASC, DEPARTURE_ASC and DEPARTURE_DESC', () => {
    const flights: FlightItineraryCard[] = [
      makeFlight('a', {
        lowestAllInPrice: 1900000,
        totalDurationMinutes: 130,
        departure: makeEndpoint({ utcDateTime: '2026-12-10T03:00:00Z' }),
      }),
      makeFlight('b', {
        lowestAllInPrice: 1690000,
        totalDurationMinutes: 200,
        departure: makeEndpoint({ utcDateTime: '2026-12-10T01:00:00Z' }),
      }),
      makeFlight('c', {
        lowestAllInPrice: 2200000,
        totalDurationMinutes: 120,
        departure: makeEndpoint({ utcDateTime: '2026-12-10T07:00:00Z' }),
      }),
    ];

    expect(
      applyFlightFiltersAndSort(flights, DEFAULT_FLIGHT_FILTERS, 'PRICE_ASC').map(
        (f) => f.itineraryId,
      ),
    ).toEqual(['b', 'a', 'c']);
    expect(
      applyFlightFiltersAndSort(flights, DEFAULT_FLIGHT_FILTERS, 'DURATION_ASC').map(
        (f) => f.itineraryId,
      ),
    ).toEqual(['c', 'a', 'b']);
    expect(
      applyFlightFiltersAndSort(flights, DEFAULT_FLIGHT_FILTERS, 'DEPARTURE_ASC').map(
        (f) => f.itineraryId,
      ),
    ).toEqual(['b', 'a', 'c']);
    expect(
      applyFlightFiltersAndSort(flights, DEFAULT_FLIGHT_FILTERS, 'DEPARTURE_DESC').map(
        (f) => f.itineraryId,
      ),
    ).toEqual(['c', 'a', 'b']);
  });

  it('counts active filters, formats ISO dates and durations cleanly', () => {
    expect(
      countActiveFilters(
        {
          stops: [0],
          airlineCodes: ['VN', 'VJ'],
          departureTimeSlots: ['MORNING'],
          arrivalTimeSlots: [],
          priceRange: [1690000, 2450000],
        },
        { min: 1690000, max: 2450000 },
      ),
    ).toBe(4);

    expect(
      countActiveFilters(
        {
          ...DEFAULT_FLIGHT_FILTERS,
          priceRange: [1700000, 2450000],
        },
        { min: 1690000, max: 2450000 },
      ),
    ).toBe(1);

    expect(formatIsoDateDisplay('2026-12-10')).toBe('10/12/2026');
    expect(formatDurationMinutes(130, 'vi')).toBe('2g 10p');
    expect(formatDurationMinutes(130, 'en')).toBe('2h 10m');
  });

  it('builds BookingRepriceData from accepted 409 PRICE_CHANGED payload', () => {
    const itinerary = makeFlight('vn214', {
      segments: [
        {
          flightId: 10214,
          flightNumber: 'VN 214',
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          aircraftModel: 'Airbus A321',
          departure: makeEndpoint(),
          arrival: makeEndpoint({ airportCode: 'HAN', displayTime: '09:10' }),
          durationMinutes: 130,
        },
      ],
    });
    const fare = {
      fareClassId: 3002,
      classCode: 'ECO_STANDARD',
      fareFamilyName: 'Eco Standard',
      cabinClass: 'ECONOMY' as const,
      isPopular: true,
      baseFare: 1450000,
      taxAmount: 440000,
      surcharge: 140000,
      serviceFee: 60000,
      totalAllInPerAdult: 2090000,
      totalAllInAllPassengers: 2090000,
      currency: 'VND',
      seatsAvailable: 12,
      carryOnKg: 12,
      checkedBaggageKg: 23,
      seatSelectionFree: false,
      refundable: true,
      exchangeable: true,
      highlights: [],
    };
    const payload: FareFamilyProceedPayload = {
      itinerary,
      selectedFare: fare,
      legSelections: [{ itinerary, selectedFare: fare }],
      acceptedPriceChange: {
        oldTotalAmount: 2090000,
        newTotalAmount: 2290000,
        priceDifference: 200000,
        newRepriceToken: 'rp_new_409',
        expiresAt: '2026-12-10T07:15:00Z',
      },
    };

    const repriceData = buildAcceptedRepriceData(payload);
    expect(repriceData.repriceToken).toBe('rp_new_409');
    expect(repriceData.priceChanged).toBe(true);
    expect(repriceData.priceBreakdown.totalAllInAmount).toBe(2290000);
    expect(repriceData.priceBreakdown.totalBaseFare).toBe(1650000);
    expect(repriceData.segments[0]?.flightId).toBe(10214);
  });

  it('scales per-adult fare components cleanly for multi-passenger accepted 409 PRICE_CHANGED payloads', () => {
    const itinerary = makeFlight('vn214-multi', {
      segments: [
        {
          flightId: 10214,
          flightNumber: 'VN 214',
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          aircraftModel: 'Airbus A321',
          departure: makeEndpoint(),
          arrival: makeEndpoint({ airportCode: 'HAN', displayTime: '09:10' }),
          durationMinutes: 130,
        },
      ],
    });
    const fare = {
      fareClassId: 3002,
      classCode: 'ECO_STANDARD',
      fareFamilyName: 'Eco Standard',
      cabinClass: 'ECONOMY' as const,
      isPopular: true,
      baseFare: 1450000,
      taxAmount: 440000,
      surcharge: 140000,
      serviceFee: 60000,
      totalAllInPerAdult: 2090000,
      totalAllInAllPassengers: 4180000,
      currency: 'VND',
      seatsAvailable: 12,
      carryOnKg: 12,
      checkedBaggageKg: 23,
      seatSelectionFree: false,
      refundable: true,
      exchangeable: true,
      highlights: [],
    };
    const repriceData = buildAcceptedRepriceData({
      itinerary,
      selectedFare: fare,
      legSelections: [{ itinerary, selectedFare: fare }],
      acceptedPriceChange: {
        oldTotalAmount: 4180000,
        newTotalAmount: 4380000,
        priceDifference: 200000,
        newRepriceToken: 'rp_multi_409',
      },
    });

    const { totalBaseFare, totalTaxAndSurcharge, totalServiceFee, totalAllInAmount } =
      repriceData.priceBreakdown;
    expect(totalTaxAndSurcharge).toBe(1160000);
    expect(totalServiceFee).toBe(120000);
    expect(totalBaseFare).toBe(3100000);
    expect(totalBaseFare + totalTaxAndSurcharge + totalServiceFee).toBe(totalAllInAmount);
  });
});
