import type { HttpHandler } from 'msw';
import type { components } from '@/api/generated/schema';
import {
  createMockMeta,
  mockFlightSegmentSummary,
  mockHanEndpoint,
  mockPageMeta,
  mockSgnEndpoint,
  openapiHttp,
} from '../http';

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

const mockFareFamily: components['schemas']['FareFamilyOption'] = {
  fareClassId: 3002,
  classCode: 'ECO_STANDARD',
  fareFamilyName: 'Eco Standard',
  cabinClass: 'ECONOMY',
  isPopular: true,
  baseFare: 1450000,
  taxAmount: 440000,
  surcharge: 140000,
  serviceFee: 60000,
  totalAllInPerAdult: 2090000,
  totalAllInPerChild: 1650000,
  totalAllInPerInfant: 150000,
  totalAllInAllPassengers: 2090000,
  currency: 'VND',
  seatsAvailable: 18,
  carryOnKg: 12,
  checkedBaggageKg: 23,
  seatSelectionFree: false,
  refundable: true,
  refundFee: 500000,
  exchangeable: true,
  exchangeFee: 360000,
  highlights: [
    { included: true, text: 'Hành lý xách tay 12kg' },
    { included: true, text: 'Hành lý ký gửi 23kg' },
  ],
};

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
    const segmentResults = body.segments.map((segment, index) => ({
      segmentIndex: index,
      origin: segment.origin,
      destination: segment.destination,
      departDate: segment.departDate,
      flights: [
        {
          itineraryId: `itin_vn214_${segment.departDate.replaceAll('-', '')}_${index}`,
          segmentIndex: index,
          isInternational: false,
          airlineCode: 'VN',
          airlineName: 'Vietnam Airlines',
          airlineLogoUrl: null,
          primaryFlightNumber: 'VN 214',
          aircraftModel: 'Airbus A321',
          departure: { ...mockSgnEndpoint, airportCode: segment.origin },
          arrival: { ...mockHanEndpoint, airportCode: segment.destination },
          totalDurationMinutes: 130,
          durationDisplay: '2g 10p',
          stopsCount: 0,
          stopSummaryText: 'Bay thẳng',
          lowestAllInPrice: 1690000,
          currency: 'VND',
          segments: [mockFlightSegmentSummary],
          fareFamilies: [mockFareFamily],
        },
      ],
    }));

    return response(200).json({
      success: true,
      data: {
        segmentResults,
        filterAggregations: {
          stops: {
            directMinPrice: 1690000,
            oneStopMinPrice: null,
            twoPlusStopsMinPrice: null,
          },
          airlines: [
            {
              airlineCode: 'VN',
              airlineName: 'Vietnam Airlines',
              minPrice: 1690000,
              flightCount: 1,
            },
          ],
          priceRange: {
            min: 1690000,
            max: 2090000,
          },
        },
        pagination: mockPageMeta,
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
      selectedSegments?: Array<{ fareClassId?: number; quotedTotalAmount?: number }>;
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

    return response(200).json({
      success: true,
      data: {
        repriceToken: 'rp_xyz123',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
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
            departure: mockSgnEndpoint,
            arrival: mockHanEndpoint,
            seatsAvailable: 18,
          },
        ],
        priceBreakdown: {
          totalBaseFare: 1450000,
          totalTaxAndSurcharge: 580000,
          totalServiceFee: 60000,
          totalAllInAmount: 2090000,
          currency: 'VND',
          passengerBreakdown: [
            {
              passengerType: 'ADT',
              count: 1,
              unitBaseFare: 1450000,
              unitTaxAndSurcharge: 640000,
              unitTotalAllIn: 2090000,
            },
          ],
        },
      },
      meta: createMockMeta(),
    });
  }),
];
