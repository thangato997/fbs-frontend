import { describe, expect, it } from 'vitest';
import type { FareFamilyOption } from './api/fareApi';
import {
  buildLegSelectedSegments,
  buildLegSelections,
  calcTotalAllLegsAmount,
  type FlightItineraryCard,
  hasEnoughSeats,
  parsePriceChange,
  splitQuotedTotal,
} from './fareHelpers';

const endpoint = (airportCode: string) => ({
  airportCode,
  cityName: 'City',
  airportName: 'Airport',
  localDateTime: '2026-12-20T07:00:00+07:00',
  displayTime: '07:00',
  timezoneLabel: 'GMT+7',
  dayOffset: 0,
});

const makeFare = (overrides: Partial<FareFamilyOption> = {}): FareFamilyOption => ({
  fareClassId: 3001,
  classCode: 'ECO_LITE',
  fareFamilyName: 'Eco Lite',
  cabinClass: 'ECONOMY',
  isPopular: false,
  baseFare: 1000000,
  taxAmount: 300000,
  surcharge: 100000,
  serviceFee: 50000,
  totalAllInPerAdult: 1450000,
  totalAllInAllPassengers: 1450000,
  currency: 'VND',
  seatsAvailable: 5,
  carryOnKg: 7,
  checkedBaggageKg: 0,
  seatSelectionFree: false,
  refundable: false,
  refundFee: null,
  exchangeable: true,
  exchangeFee: 300000,
  highlights: [],
  ...overrides,
});

const makeItinerary = (
  itineraryId: string,
  segmentIndex: number,
  flightIds: number[],
): FlightItineraryCard => ({
  itineraryId,
  segmentIndex,
  isInternational: false,
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  primaryFlightNumber: `VN ${flightIds[0] ?? 100}`,
  aircraftModel: 'Airbus A321',
  departure: endpoint('SGN'),
  arrival: endpoint('HAN'),
  totalDurationMinutes: 130,
  durationDisplay: '2g 10p',
  stopsCount: Math.max(0, flightIds.length - 1),
  stopSummaryText: 'Bay thẳng',
  lowestAllInPrice: 1450000,
  currency: 'VND',
  segments: flightIds.map((flightId) => ({
    flightId,
    flightNumber: `VN ${flightId}`,
    airlineCode: 'VN',
    airlineName: 'Vietnam Airlines',
    aircraftModel: 'Airbus A321',
    departure: endpoint('SGN'),
    arrival: endpoint('HAN'),
    durationMinutes: 65,
  })),
  fareFamilies: [makeFare()],
});

describe('FE-08 fareHelpers', () => {
  it('hasEnoughSeats kiểm tra số ghế tối thiểu >= 1', () => {
    expect(hasEnoughSeats(makeFare({ seatsAvailable: 0 }), 0)).toBe(false);
    expect(hasEnoughSeats(makeFare({ seatsAvailable: 1 }), 0)).toBe(true);
    expect(hasEnoughSeats(makeFare({ seatsAvailable: 2 }), 3)).toBe(false);
    expect(hasEnoughSeats(makeFare({ seatsAvailable: 3 }), 3)).toBe(true);
  });

  it('splitQuotedTotal phân bổ phần dư cho các segment đầu để giữ đúng tổng', () => {
    expect(splitQuotedTotal(1000, 0, 0)).toBe(0);
    const parts = [0, 1, 2].map((index) => splitQuotedTotal(1000000, 3, index));
    expect(parts).toEqual([333334, 333333, 333333]);
    expect(parts.reduce((sum, v) => sum + v, 0)).toBe(1000000);
  });

  it('buildLegSelectedSegments trả rỗng khi không có segment và chia đều khi có nhiều segment', () => {
    const emptyLeg = {
      itinerary: makeItinerary('itin_empty', 0, []),
      selectedFare: makeFare({ fareClassId: 3002, totalAllInAllPassengers: 2000000 }),
    };
    expect(buildLegSelectedSegments(emptyLeg)).toEqual([]);

    const connectingLeg = {
      itinerary: makeItinerary('itin_conn', 0, [101, 102, 103]),
      selectedFare: makeFare({ fareClassId: 3002, totalAllInAllPassengers: 1000001 }),
    };
    expect(buildLegSelectedSegments(connectingLeg)).toEqual([
      { flightId: 101, fareClassId: 3002, quotedTotalAmount: 333334 },
      { flightId: 102, fareClassId: 3002, quotedTotalAmount: 333334 },
      { flightId: 103, fareClassId: 3002, quotedTotalAmount: 333333 },
    ]);
  });

  it('buildLegSelections thay thế cùng itineraryId và sắp xếp theo segmentIndex', () => {
    const outboundOld = {
      itinerary: makeItinerary('itin_out', 0, [101]),
      selectedFare: makeFare({ fareClassId: 3001, totalAllInAllPassengers: 1000000 }),
    };
    const returnLeg = {
      itinerary: makeItinerary('itin_ret', 1, [201]),
      selectedFare: makeFare({ fareClassId: 3002, totalAllInAllPassengers: 1500000 }),
    };
    const outboundUpdated = makeFare({ fareClassId: 3003, totalAllInAllPassengers: 1800000 });

    const legs = buildLegSelections(outboundOld.itinerary, outboundUpdated, [returnLeg, outboundOld]);
    expect(legs.map((l) => [l.itinerary.itineraryId, l.selectedFare.fareClassId])).toEqual([
      ['itin_out', 3003],
      ['itin_ret', 3002],
    ]);
    expect(calcTotalAllLegsAmount(legs)).toBe(3300000);
  });

  it('parsePriceChange validate chặt kiểu số, token và tự tính chênh lệch khi thiếu', () => {
    expect(parsePriceChange(null)).toBeNull();
    expect(
      parsePriceChange({
        oldTotalAmount: 1000000,
        newTotalAmount: 1200000,
        newRepriceToken: '   ',
      }),
    ).toBeNull();
    expect(
      parsePriceChange({
        oldTotalAmount: Number.NaN,
        newTotalAmount: 1200000,
        newRepriceToken: 'rp_1',
      }),
    ).toBeNull();

    expect(
      parsePriceChange({
        oldTotalAmount: 1000000,
        newTotalAmount: 1200000,
        newRepriceToken: 'rp_1',
      }),
    ).toEqual({
      oldTotalAmount: 1000000,
      newTotalAmount: 1200000,
      priceDifference: 200000,
      newRepriceToken: 'rp_1',
      expiresAt: undefined,
    });
  });
});
