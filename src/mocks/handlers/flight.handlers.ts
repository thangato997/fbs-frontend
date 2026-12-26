import type { HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import {
  applyFlightFiltersAndSort,
  DEFAULT_FLIGHT_FILTERS,
  getStopBucket,
  type StopFilterBucket,
} from '@/features/flight/searchFilters';
import { createMockMeta, mockHanEndpoint, mockSgnEndpoint, openapiHttp } from '../http';

type FlightItineraryCard = components['schemas']['FlightItineraryCard'];
type FareFamilyOption = components['schemas']['FareFamilyOption'];
type AirportEndpointInfo = components['schemas']['AirportEndpointInfo'];

const AIRPORT_META: Record<string, { cityName: string; airportName: string; terminal: string }> = {
  SGN: { cityName: 'TP. Hồ Chí Minh', airportName: 'Tân Sơn Nhất', terminal: 'T1' },
  HAN: { cityName: 'Hà Nội', airportName: 'Nội Bài', terminal: 'T1' },
  DAD: { cityName: 'Đà Nẵng', airportName: 'Đà Nẵng', terminal: 'T1' },
};

const mockAirports: components['schemas']['AirportItem'][] = [
  {
    id: 1,
    codeIata: 'SGN',
    cityName: 'TP. Hồ Chí Minh',
    airportName: 'Sân bay Quốc tế Tân Sơn Nhất',
    countryCode: 'VN',
    timezone: 'Asia/Ho_Chi_Minh',
    timezoneLabel: 'GMT+7',
    displayLabel: 'TP.HCM (SGN)',
    isDomestic: true,
  },
  {
    id: 2,
    codeIata: 'HAN',
    cityName: 'Hà Nội',
    airportName: 'Sân bay Quốc tế Nội Bài',
    countryCode: 'VN',
    timezone: 'Asia/Ho_Chi_Minh',
    timezoneLabel: 'GMT+7',
    displayLabel: 'Hà Nội (HAN)',
    isDomestic: true,
  },
  {
    id: 3,
    codeIata: 'DAD',
    cityName: 'Đà Nẵng',
    airportName: 'Sân bay Quốc tế Đà Nẵng',
    countryCode: 'VN',
    timezone: 'Asia/Ho_Chi_Minh',
    timezoneLabel: 'GMT+7',
    displayLabel: 'Đà Nẵng (DAD)',
    isDomestic: true,
  },
];

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day + days));
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildEndpoint(
  airportCode: string,
  isoDate: string,
  time: string,
  dayOffset = 0,
): AirportEndpointInfo {
  const meta = AIRPORT_META[airportCode] ?? {
    cityName: airportCode,
    airportName: airportCode,
    terminal: 'T1',
  };
  const effectiveDate = dayOffset > 0 ? addDaysIso(isoDate, dayOffset) : isoDate;
  const [hourStr = '00', minStr = '00'] = time.split(':');
  const utcDate = new Date(
    Date.UTC(
      Number(effectiveDate.slice(0, 4)),
      Number(effectiveDate.slice(5, 7)) - 1,
      Number(effectiveDate.slice(8, 10)),
      Number(hourStr) - 7,
      Number(minStr),
    ),
  );
  const displayDate = `${effectiveDate.slice(8, 10)}/${effectiveDate.slice(5, 7)}/${effectiveDate.slice(0, 4)}`;

  return {
    airportCode,
    cityName: meta.cityName,
    airportName: meta.airportName,
    terminal: meta.terminal,
    localDateTime: `${effectiveDate}T${time}:00+07:00`,
    utcDateTime: utcDate.toISOString(),
    displayTime: time,
    displayDate,
    timezoneLabel: 'GMT+7',
    dayOffset,
  };
}

function makeFare(
  fareClassId: number,
  classCode: string,
  fareFamilyName: string,
  cabinClass: FareFamilyOption['cabinClass'],
  baseFare: number,
  taxAmount: number,
  surcharge: number,
  serviceFee: number,
  passengerMultiplier: number,
  options: {
    isPopular?: boolean;
    seatsAvailable?: number;
    carryOnKg?: number;
    checkedBaggageKg?: number;
    seatSelectionFree?: boolean;
    refundable?: boolean;
    refundFee?: number | null;
    exchangeable?: boolean;
    exchangeFee?: number | null;
  } = {},
): FareFamilyOption {
  const unitAllIn = baseFare + taxAmount + surcharge + serviceFee;
  const carryOnKg = options.carryOnKg ?? 12;
  const checkedBaggageKg = options.checkedBaggageKg ?? 23;
  return {
    fareClassId,
    classCode,
    fareFamilyName,
    cabinClass,
    isPopular: options.isPopular ?? false,
    baseFare,
    taxAmount,
    surcharge,
    serviceFee,
    totalAllInPerAdult: unitAllIn,
    totalAllInPerChild: Math.round(unitAllIn * 0.8),
    totalAllInPerInfant: 150000,
    totalAllInAllPassengers: Math.round(unitAllIn * passengerMultiplier),
    currency: 'VND',
    seatsAvailable: options.seatsAvailable ?? 18,
    carryOnKg,
    checkedBaggageKg,
    seatSelectionFree: options.seatSelectionFree ?? false,
    refundable: options.refundable ?? true,
    refundFee: options.refundFee !== undefined ? options.refundFee : 500000,
    exchangeable: options.exchangeable ?? true,
    exchangeFee: options.exchangeFee !== undefined ? options.exchangeFee : 360000,
    highlights: [
      { included: true, text: `Hành lý xách tay ${carryOnKg}kg` },
      {
        included: checkedBaggageKg > 0,
        text: checkedBaggageKg > 0 ? `Hành lý ký gửi ${checkedBaggageKg}kg` : 'Không gồm ký gửi',
      },
    ],
  };
}

function buildMockItinerariesForSegment(
  origin: string,
  destination: string,
  departDate: string,
  segmentIndex: number,
  passengerCounts: { adult: number; child: number; infant: number },
): FlightItineraryCard[] {
  const compactDate = departDate.replaceAll('-', '');
  const paxMultiplier = passengerCounts.adult + passengerCounts.child * 0.8;
  const idOffset = segmentIndex * 10000;
  const isReturn = segmentIndex === 1;

  const vnDep = buildEndpoint(origin, departDate, '07:00');
  const vnArr = buildEndpoint(destination, departDate, '09:10');
  const vnNumber = isReturn ? 'VN 215' : 'VN 214';

  const vjDep = buildEndpoint(origin, departDate, '13:20');
  const vjArr = buildEndpoint(destination, departDate, '15:25');
  const vjNumber = isReturn ? 'VJ 133' : 'VJ 132';

  const qhDep = buildEndpoint(origin, departDate, '05:15');
  const qhMidArr = buildEndpoint('DAD', departDate, '06:30');
  const qhMidDep = buildEndpoint('DAD', departDate, '08:05');
  const qhArr = buildEndpoint(destination, departDate, '09:00');
  const qhNumber = isReturn ? 'QH 205' : 'QH 204';

  const vnNightDep = buildEndpoint(origin, departDate, '22:45');
  const vnNightArr = buildEndpoint(destination, departDate, '00:55', 1);
  const vnNightNumber = isReturn ? 'VN 261' : 'VN 260';

  return [
    {
      itineraryId: `itin_${vnNumber.toLowerCase().replace(/\s+/g, '')}_${compactDate}_${segmentIndex}`,
      segmentIndex,
      isInternational: false,
      airlineCode: 'VN',
      airlineName: 'Vietnam Airlines',
      airlineLogoUrl: null,
      primaryFlightNumber: vnNumber,
      aircraftModel: 'Airbus A321',
      departure: vnDep,
      arrival: vnArr,
      totalDurationMinutes: 130,
      durationDisplay: '2g 10p',
      stopsCount: 0,
      stopSummaryText: 'Bay thẳng',
      lowestAllInPrice: 1690000,
      currency: 'VND',
      segments: [
        {
          flightId: 10214 + idOffset,
          flightNumber: vnNumber,
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          airlineLogoUrl: null,
          aircraftModel: 'Airbus A321',
          departure: vnDep,
          arrival: vnArr,
          durationMinutes: 130,
        },
      ],
      fareFamilies: [
        makeFare(
          3001 + idOffset,
          'ECO_LITE',
          'Eco Lite',
          'ECONOMY',
          1100000,
          350000,
          180000,
          60000,
          paxMultiplier,
          {
            carryOnKg: 10,
            checkedBaggageKg: 0,
            refundable: false,
            refundFee: null,
            exchangeFee: 500000,
          },
        ),
        makeFare(
          3002 + idOffset,
          'ECO_STANDARD',
          'Eco Standard',
          'ECONOMY',
          1450000,
          440000,
          140000,
          60000,
          paxMultiplier,
          {
            isPopular: true,
            carryOnKg: 12,
            checkedBaggageKg: 23,
            refundFee: 500000,
            exchangeFee: 360000,
          },
        ),
        makeFare(
          3003 + idOffset,
          'ECO_FLEX',
          'Eco Flex',
          'ECONOMY',
          2050000,
          500000,
          180000,
          60000,
          paxMultiplier,
          {
            carryOnKg: 12,
            checkedBaggageKg: 23,
            seatSelectionFree: true,
            refundFee: 0,
            exchangeFee: 0,
          },
        ),
      ],
    },
    {
      itineraryId: `itin_${vjNumber.toLowerCase().replace(/\s+/g, '')}_${compactDate}_${segmentIndex}`,
      segmentIndex,
      isInternational: false,
      airlineCode: 'VJ',
      airlineName: 'Vietjet Air',
      airlineLogoUrl: null,
      primaryFlightNumber: vjNumber,
      aircraftModel: 'Airbus A321neo',
      departure: vjDep,
      arrival: vjArr,
      totalDurationMinutes: 125,
      durationDisplay: '2g 05p',
      stopsCount: 0,
      stopSummaryText: 'Bay thẳng',
      lowestAllInPrice: 1790000,
      currency: 'VND',
      segments: [
        {
          flightId: 10132 + idOffset,
          flightNumber: vjNumber,
          airlineCode: 'VJ',
          airlineName: 'Vietjet Air',
          airlineLogoUrl: null,
          aircraftModel: 'Airbus A321neo',
          departure: vjDep,
          arrival: vjArr,
          durationMinutes: 125,
        },
      ],
      fareFamilies: [
        makeFare(
          3101 + idOffset,
          'ECO_LITE',
          'Eco Lite',
          'ECONOMY',
          1200000,
          360000,
          170000,
          60000,
          paxMultiplier,
          {
            carryOnKg: 7,
            checkedBaggageKg: 0,
            refundable: false,
            refundFee: null,
            exchangeFee: 450000,
          },
        ),
        makeFare(
          3102 + idOffset,
          'ECO_STANDARD',
          'Eco Standard',
          'ECONOMY',
          1550000,
          440000,
          140000,
          60000,
          paxMultiplier,
          {
            isPopular: true,
            carryOnKg: 7,
            checkedBaggageKg: 20,
            refundFee: 500000,
            exchangeFee: 350000,
          },
        ),
      ],
    },
    {
      itineraryId: `itin_${qhNumber.toLowerCase().replace(/\s+/g, '')}_${compactDate}_${segmentIndex}`,
      segmentIndex,
      isInternational: false,
      airlineCode: 'QH',
      airlineName: 'Bamboo Airways',
      airlineLogoUrl: null,
      primaryFlightNumber: qhNumber,
      aircraftModel: 'Airbus A320',
      departure: qhDep,
      arrival: qhArr,
      totalDurationMinutes: 225,
      durationDisplay: '3g 45p',
      stopsCount: 1,
      stopSummaryText: '1 dừng DAD (MCT 95p)',
      layovers: [
        {
          airportCode: 'DAD',
          airportName: 'Đà Nẵng',
          durationMinutes: 95,
          meetsMct: true,
        },
      ],
      lowestAllInPrice: 1940000,
      currency: 'VND',
      segments: [
        {
          flightId: 10204 + idOffset,
          flightNumber: `${qhNumber}A`,
          airlineCode: 'QH',
          airlineName: 'Bamboo Airways',
          airlineLogoUrl: null,
          aircraftModel: 'Airbus A320',
          departure: qhDep,
          arrival: qhMidArr,
          durationMinutes: 75,
        },
        {
          flightId: 10205 + idOffset,
          flightNumber: `${qhNumber}B`,
          airlineCode: 'QH',
          airlineName: 'Bamboo Airways',
          airlineLogoUrl: null,
          aircraftModel: 'Airbus A320',
          departure: qhMidDep,
          arrival: qhArr,
          durationMinutes: 55,
        },
      ],
      fareFamilies: [
        makeFare(
          3201 + idOffset,
          'ECO_LITE',
          'Eco Lite',
          'ECONOMY',
          1320000,
          400000,
          160000,
          60000,
          paxMultiplier,
          {
            carryOnKg: 7,
            checkedBaggageKg: 0,
            refundable: false,
            refundFee: null,
            exchangeFee: 450000,
          },
        ),
        makeFare(
          3202 + idOffset,
          'ECO_FLEX',
          'Eco Flex',
          'ECONOMY',
          1950000,
          500000,
          180000,
          60000,
          paxMultiplier,
          {
            isPopular: true,
            carryOnKg: 10,
            checkedBaggageKg: 20,
            seatSelectionFree: true,
            refundFee: 300000,
            exchangeFee: 0,
          },
        ),
      ],
    },
    {
      itineraryId: `itin_${vnNightNumber.toLowerCase().replace(/\s+/g, '')}_${compactDate}_${segmentIndex}`,
      segmentIndex,
      isInternational: false,
      airlineCode: 'VN',
      airlineName: 'Vietnam Airlines',
      airlineLogoUrl: null,
      primaryFlightNumber: vnNightNumber,
      aircraftModel: 'Boeing 787',
      departure: vnNightDep,
      arrival: vnNightArr,
      totalDurationMinutes: 130,
      durationDisplay: '2g 10p',
      stopsCount: 0,
      stopSummaryText: 'Bay thẳng',
      lowestAllInPrice: 2450000,
      currency: 'VND',
      segments: [
        {
          flightId: 10260 + idOffset,
          flightNumber: vnNightNumber,
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          airlineLogoUrl: null,
          aircraftModel: 'Boeing 787',
          departure: vnNightDep,
          arrival: vnNightArr,
          durationMinutes: 130,
        },
      ],
      fareFamilies: [
        makeFare(
          3301 + idOffset,
          'ECO_STANDARD',
          'Eco Standard',
          'ECONOMY',
          1790000,
          440000,
          160000,
          60000,
          paxMultiplier,
          {
            isPopular: true,
            carryOnKg: 12,
            checkedBaggageKg: 23,
            refundFee: 500000,
            exchangeFee: 360000,
          },
        ),
        makeFare(
          3302 + idOffset,
          'BUSINESS',
          'Business',
          'BUSINESS',
          3890000,
          660000,
          240000,
          60000,
          paxMultiplier,
          {
            carryOnKg: 18,
            checkedBaggageKg: 32,
            seatSelectionFree: true,
            refundFee: 0,
            exchangeFee: 0,
          },
        ),
      ],
    },
  ];
}

function computeFilterAggregations(
  flights: readonly FlightItineraryCard[],
): components['schemas']['FlightSearchFilterAggregations'] {
  const minByStop: Record<StopFilterBucket, number | null> = { 0: null, 1: null, 2: null };
  const airlineMap = new Map<
    string,
    { airlineCode: string; airlineName: string; minPrice: number; flightCount: number }
  >();
  let minPrice = Number.POSITIVE_INFINITY;
  let maxPrice = Number.NEGATIVE_INFINITY;

  for (const flight of flights) {
    const bucket = getStopBucket(flight.stopsCount);
    const prevStopMin = minByStop[bucket];
    if (prevStopMin === null || flight.lowestAllInPrice < prevStopMin) {
      minByStop[bucket] = flight.lowestAllInPrice;
    }

    const existingAirline = airlineMap.get(flight.airlineCode);
    if (existingAirline) {
      existingAirline.flightCount += 1;
      existingAirline.minPrice = Math.min(existingAirline.minPrice, flight.lowestAllInPrice);
    } else {
      airlineMap.set(flight.airlineCode, {
        airlineCode: flight.airlineCode,
        airlineName: flight.airlineName,
        minPrice: flight.lowestAllInPrice,
        flightCount: 1,
      });
    }

    minPrice = Math.min(minPrice, flight.lowestAllInPrice);
    maxPrice = Math.max(maxPrice, flight.lowestAllInPrice);
  }

  return {
    stops: {
      directMinPrice: minByStop[0],
      oneStopMinPrice: minByStop[1],
      twoPlusStopsMinPrice: minByStop[2],
    },
    airlines: [...airlineMap.values()].sort((a, b) => a.minPrice - b.minPrice),
    priceRange: {
      min: Number.isFinite(minPrice) ? minPrice : 0,
      max: Number.isFinite(maxPrice) ? maxPrice : 0,
    },
  };
}

function buildFilterStateFromRequest(body: components['schemas']['FlightSearchRequest']) {
  const maxStops = body.filters?.maxStops;
  let stops: StopFilterBucket[] = [];
  if (body.directOnly) {
    stops = [0];
  } else if (typeof maxStops === 'number') {
    if (maxStops <= 0) stops = [0];
    else if (maxStops === 1) stops = [0, 1];
  }

  const reqPrice = body.filters?.priceRange;
  const priceRange: [number, number] | null =
    typeof reqPrice?.min === 'number' && typeof reqPrice?.max === 'number'
      ? [reqPrice.min, reqPrice.max]
      : null;

  return {
    ...DEFAULT_FLIGHT_FILTERS,
    stops,
    airlineCodes: body.filters?.airlineCodes ?? [],
    departureTimeSlots: body.filters?.departureTimeSlots ?? [],
    priceRange,
  };
}

export const flightHandlers: HttpHandler[] = [
  openapiHttp.get('/public/airports', ({ query, response }) => {
    const keyword = (query.get('q') ?? '').trim().toLowerCase();
    const matched = keyword
      ? mockAirports.filter(
          (airport) =>
            airport.codeIata.toLowerCase().includes(keyword) ||
            airport.cityName.toLowerCase().includes(keyword) ||
            airport.airportName.toLowerCase().includes(keyword),
        )
      : mockAirports;

    return response(200).json({
      success: true,
      data: matched,
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/public/flights/search', async ({ request, response }) => {
    const body = await request.json();
    const requestFilters = buildFilterStateFromRequest(body);
    const sortBy = body.sortBy ?? 'PRICE_ASC';

    const unfilteredSegments = body.segments.map((segment, index) => ({
      segmentIndex: index,
      origin: segment.origin,
      destination: segment.destination,
      departDate: segment.departDate,
      flights: buildMockItinerariesForSegment(
        segment.origin,
        segment.destination,
        segment.departDate,
        index,
        body.passengers,
      ),
    }));

    const filterAggregations = computeFilterAggregations(unfilteredSegments[0]?.flights ?? []);

    const segmentResults = unfilteredSegments.map((segment) => ({
      ...segment,
      flights: applyFlightFiltersAndSort(segment.flights, requestFilters, sortBy),
    }));

    const pageSize = body.size ?? 20;
    const totalElements = segmentResults[0]?.flights.length ?? 0;

    return response(200).json({
      success: true,
      data: {
        segmentResults,
        filterAggregations,
        pagination: {
          page: body.page ?? 0,
          size: pageSize,
          totalElements,
          totalPages: Math.max(1, Math.ceil(totalElements / Math.max(1, pageSize))),
        },
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/public/flights/fare-calendar', ({ query, response }) => {
    const origin = query.get('origin') ?? 'SGN';
    const destination = query.get('destination') ?? 'HAN';
    const month = query.get('month') ?? '2026-12';

    return response(200).json({
      success: true,
      data: {
        origin,
        destination,
        month,
        currency: 'VND',
        cachedAt: new Date().toISOString(),
        days: [
          {
            date: `${month}-10`,
            dayLabel: 'T5, 10/12',
            lowestAllInPrice: 1290000,
            isCheapestInRange: true,
            hasFlights: true,
          },
        ],
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.get('/public/flights/{flightId}/fare-rules', ({ params, query, response }) => {
    const flightId = Number(params.flightId) || 10214;
    const fareClassId = Number(query.get('fareClassId')) || 3002;

    return response(200).json({
      success: true,
      data: {
        flightId,
        fareClassId,
        classCode: 'ECO_STANDARD',
        fareFamilyName: 'Eco Standard',
        cabinClass: 'ECONOMY',
        baggage: {
          carryOnKg: 12,
          checkedBaggageKg: 23,
          carryOnNote: '1 kiện xách tay tối đa 12kg',
          checkedBaggageNote: '1 kiện ký gửi tối đa 23kg',
        },
        refundPolicy: {
          allowed: true,
          feeBefore24h: 500000,
          feeWithin24h: 500000,
          serviceFeeNonRefundable: true,
          summaryText: 'Hoàn vé chịu phí 500.000đ + phí dịch vụ không hoàn lại.',
        },
        exchangePolicy: {
          allowed: true,
          feeBeforeFlight: 360000,
          minimumHoursBeforeDeparture: 3,
          fareDifferenceRule:
            'Thu chênh lệch giá vé nếu vé mới cao hơn; không hoàn phần chênh lệch âm.',
          summaryText: 'Đổi vé chịu phí 360.000đ + chênh lệch giá vé (nếu có).',
        },
        localizedSections: [
          {
            title: 'Điều kiện hoàn / hủy vé',
            rules: ['Hoàn vé trước giờ khởi hành chịu phí 500.000 ₫/khách/chặng.'],
          },
        ],
      },
      meta: createMockMeta(),
    });
  }),

  openapiHttp.post('/public/flights/reprice', async ({ request, response }) => {
    const scenarioHeader = request.headers.get('x-mock-scenario');
    const body = (await request.json().catch(() => ({}))) as {
      selectedSegments?: Array<{
        flightId?: number;
        fareClassId?: number;
        quotedTotalAmount?: number;
      }>;
    };
    const selectedSegments = body.selectedSegments ?? [];
    const fareClassIds = new Set(selectedSegments.map((segment) => segment.fareClassId));
    const quotedTotalAmount =
      selectedSegments.reduce(
        (total, segment) =>
          total + (typeof segment.quotedTotalAmount === 'number' ? segment.quotedTotalAmount : 0),
        0,
      ) || 2090000;

    // Scenario 409: PRICE_CHANGED (header x-mock-scenario: PRICE_CHANGED hoặc fareClassId = 9001)
    if (scenarioHeader === 'PRICE_CHANGED' || fareClassIds.has(9001)) {
      const newTotalAmount = quotedTotalAmount + 200000;
      return response(409).json({
        success: false,
        error: {
          code: 'PRICE_CHANGED',
          message: 'Giá vé vừa được cập nhật từ hãng hàng không.',
          repriceChange: {
            oldTotalAmount: quotedTotalAmount,
            newTotalAmount,
            priceDifference: newTotalAmount - quotedTotalAmount,
            newRepriceToken: 'rp_mock_409',
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          },
        },
        meta: createMockMeta(),
      });
    }

    // Scenario 409: OUT_OF_SEATS (header x-mock-scenario: OUT_OF_SEATS hoặc fareClassId = 9002)
    if (scenarioHeader === 'OUT_OF_SEATS' || fareClassIds.has(9002)) {
      return response(409).json({
        success: false,
        error: {
          code: 'OUT_OF_SEATS',
          message: 'Hạng vé bạn chọn vừa hết chỗ trống.',
        },
        meta: createMockMeta(),
      });
    }

    const repricedSegments =
      selectedSegments.length > 0
        ? selectedSegments.map((segment, index) => ({
            flightId: segment.flightId ?? 10214 + index,
            fareClassId: segment.fareClassId ?? 3002,
            fareFamilyName: 'Eco Standard',
            flightNumber: index === 0 ? 'VN 214' : `VN ${214 + index}`,
            airlineCode: 'VN',
            airlineName: 'Vietnam Airlines',
            aircraftModel: 'Airbus A321',
            departure: index % 2 === 0 ? mockSgnEndpoint : mockHanEndpoint,
            arrival: index % 2 === 0 ? mockHanEndpoint : mockSgnEndpoint,
            seatsAvailable: 18,
          }))
        : [
            {
              flightId: 10214,
              fareClassId: 3002,
              fareFamilyName: 'Eco Standard',
              flightNumber: 'VN 214',
              airlineCode: 'VN',
              airlineName: 'Vietnam Airlines',
              aircraftModel: 'Airbus A321',
              departure: mockSgnEndpoint,
              arrival: mockHanEndpoint,
              seatsAvailable: 18,
            },
          ];

    const totalServiceFee = 60000 * Math.max(1, repricedSegments.length);
    const totalBaseFare = Math.round(quotedTotalAmount * 0.69);
    const totalTaxAndSurcharge = Math.max(0, quotedTotalAmount - totalBaseFare - totalServiceFee);

    return response(200).json({
      success: true,
      data: {
        repriceToken: 'rp_xyz123',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        priceChanged: false,
        isInternational: false,
        segments: repricedSegments,
        priceBreakdown: {
          totalBaseFare,
          totalTaxAndSurcharge,
          totalServiceFee,
          totalAllInAmount: quotedTotalAmount,
          currency: 'VND',
          passengerBreakdown: [
            {
              passengerType: 'ADT',
              count: 1,
              unitBaseFare: totalBaseFare,
              unitTaxAndSurcharge: totalTaxAndSurcharge + totalServiceFee,
              unitTotalAllIn: quotedTotalAmount,
            },
          ],
        },
      },
      meta: createMockMeta(),
    });
  }),
];
