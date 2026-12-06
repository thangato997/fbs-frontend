import { createOpenApiHttp } from 'openapi-msw';
import { API_BASE_URL } from '@/api/client';
import type { components, paths } from '@/api/generated/schema';

export const openapiHttp = createOpenApiHttp<paths>({
  baseUrl: API_BASE_URL,
});

export function createMockMeta(
  requestId = 'req_mock_9f8e7d6c5b',
): components['schemas']['ResponseMeta'] {
  return {
    timestamp: new Date().toISOString(),
    requestId,
  };
}

export const mockUserSummary: components['schemas']['UserSummary'] = {
  id: 1001,
  email: 'an.nguyen@email.com',
  phone: '0909888684',
  fullName: 'Nguyễn Văn An',
  role: 'MEMBER',
  status: 'ACTIVE',
  loyaltyTier: 'Hạng Vàng',
  loyaltyPoints: 2450,
};

export const mockSgnEndpoint: components['schemas']['AirportEndpointInfo'] = {
  airportCode: 'SGN',
  cityName: 'TP. Hồ Chí Minh',
  airportName: 'Tân Sơn Nhất',
  terminal: 'T1',
  localDateTime: '2026-12-10T07:00:00+07:00',
  utcDateTime: '2026-12-10T00:00:00Z',
  displayTime: '07:00',
  displayDate: 'T5, 10/12/2026',
  timezoneLabel: 'GMT+7',
  dayOffset: 0,
};

export const mockHanEndpoint: components['schemas']['AirportEndpointInfo'] = {
  airportCode: 'HAN',
  cityName: 'Hà Nội',
  airportName: 'Nội Bài',
  terminal: 'T1',
  localDateTime: '2026-12-10T09:10:00+07:00',
  utcDateTime: '2026-12-10T02:10:00Z',
  displayTime: '09:10',
  displayDate: 'T5, 10/12/2026',
  timezoneLabel: 'GMT+7',
  dayOffset: 0,
};

export const mockFlightSegmentSummary: components['schemas']['FlightSegmentSummary'] = {
  flightId: 10214,
  flightNumber: 'VN 214',
  airlineCode: 'VN',
  airlineName: 'Vietnam Airlines',
  airlineLogoUrl: null,
  aircraftModel: 'Airbus A321',
  departure: mockSgnEndpoint,
  arrival: mockHanEndpoint,
  durationMinutes: 130,
};

export const mockPriceBreakdown: components['schemas']['BookingPriceBreakdown'] = {
  totalBaseFare: 1450000,
  totalTaxAndSurcharge: 580000,
  totalServiceFee: 60000,
  totalSeatFee: 110000,
  totalBaggageFee: 280000,
  totalMealFee: 0,
  totalInsuranceFee: 85000,
  totalAncillary: 475000,
  promoCode: 'SANVE300',
  discountAmount: 300000,
  grandTotal: 2265000,
  currency: 'VND',
};

export const mockIssuedTicket: components['schemas']['IssuedTicketDetail'] = {
  bookingPassengerId: 7001,
  bookingSegmentId: 6001,
  ticketNumber: '7382194850123',
  formattedTicketNumber: '738-2194850123',
  passengerName: 'NGUYEN VAN AN',
  passengerType: 'ADT',
  seatNumber: '12B',
  seatTypeLabel: 'Cửa sổ',
  includedBaggageKg: 23,
  extraBaggageKg: 20,
};

export const mockPageMeta: components['schemas']['PageMeta'] = {
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
};
