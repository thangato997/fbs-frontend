import { apiClient } from '@/api/client';

export type FlightStatus = 'ON_TIME' | 'DELAYED' | 'CANCELLED' | 'DEPARTED';
export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';

export interface AdminAirlineDto {
  id: number;
  codeIata: string;
  name: string;
  logoUrl: string | null;
  isActive: boolean;
}

export interface AdminAircraftDto {
  id: number;
  airlineId: number;
  airlineCode: string;
  airlineName: string;
  modelName: string;
  seatCapacity: number;
  seatMapConfig: Record<string, unknown> | null;
}

export interface AdminFareClassAllocationDto {
  fareClassId: number;
  classCode: string;
  fareFamilyName: string;
  cabinClass: CabinClass;
  bookedSeats: number;
  allocatedSeats: number;
  availableSeats: number;
}

export interface AdminFlightDto {
  id: number;
  flightNumber: string;
  airlineCode: string;
  airlineName: string;
  origin: string;
  destination: string;
  departureTimeLocal: string;
  arrivalTimeLocal: string;
  departureTimeUtc: string;
  arrivalTimeUtc: string;
  schedulePattern: string;
  aircraftModel: string;
  seatCapacity: number;
  status: FlightStatus;
  delayMinutes: number;
  fareClasses: AdminFareClassAllocationDto[];
}

export interface AdminFlightsPageDto {
  iropsSuggestion: {
    flightId: number;
    flightNumber: string;
    status: FlightStatus;
    delayMinutes: number;
    affectedPassengersCount: number;
  } | null;
  items: AdminFlightDto[];
  pagination: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  };
}

export interface CreateFlightSchedulePayload {
  flightNumber: string;
  airlineId: number;
  aircraftId: number;
  departureAirportId: number;
  arrivalAirportId: number;
  departureTime: string;
  arrivalTime: string;
  recurrenceDays?: number[];
  recurrenceEndDate?: string | null;
  fareClassAllocations: Array<{
    cabinClass: CabinClass;
    classCode: string;
    fareFamilyName: string;
    baseFare: number;
    taxAmount: number;
    surcharge: number;
    seatsCapacity: number;
  }>;
}

export interface UpdateFlightStatusPayload {
  status: FlightStatus;
  delayMinutes?: number;
  reason?: string | null;
}

interface SuccessEnvelope<T> {
  success: true;
  data: T;
}

export async function fetchAdminAirlines(): Promise<AdminAirlineDto[]> {
  const { data, error } = await (apiClient as unknown as {
    GET: (path: string, opts?: unknown) => Promise<{ data?: SuccessEnvelope<AdminAirlineDto[]>; error?: unknown }>;
  }).GET('/admin/airlines', { params: { query: { isActive: 'true' } } });

  if (error || !data?.data) {
    throw new Error('Failed to load airlines');
  }
  return data.data;
}

export async function fetchAdminAircrafts(airlineId?: number): Promise<AdminAircraftDto[]> {
  const { data, error } = await (apiClient as unknown as {
    GET: (path: string, opts?: unknown) => Promise<{ data?: SuccessEnvelope<AdminAircraftDto[]>; error?: unknown }>;
  }).GET('/admin/aircrafts', { params: { query: airlineId ? { airlineId } : {} } });

  if (error || !data?.data) {
    throw new Error('Failed to load aircrafts');
  }
  return data.data;
}

export async function fetchAdminFlights(params: {
  status?: FlightStatus;
  page?: number;
  size?: number;
}): Promise<AdminFlightsPageDto> {
  const { data, error } = await (apiClient as unknown as {
    GET: (path: string, opts?: unknown) => Promise<{ data?: SuccessEnvelope<AdminFlightsPageDto>; error?: unknown }>;
  }).GET('/admin/flights', { params: { query: params } });

  if (error || !data?.data) {
    throw new Error('Failed to load flights');
  }
  return data.data;
}

export async function createAdminFlightSchedule(
  payload: CreateFlightSchedulePayload,
): Promise<AdminFlightDto[]> {
  const { data, error } = await (apiClient as unknown as {
    POST: (path: string, opts?: unknown) => Promise<{ data?: SuccessEnvelope<AdminFlightDto[]>; error?: { error?: { message?: string } } }>;
  }).POST('/admin/flights', { body: payload });

  if (error || !data?.data) {
    throw new Error(error?.error?.message ?? 'Failed to create flight schedule');
  }
  return data.data;
}

export async function updateAdminFlightStatus(
  flightId: number,
  payload: UpdateFlightStatusPayload,
): Promise<void> {
  const { error } = await (apiClient as unknown as {
    PATCH: (path: string, opts?: unknown) => Promise<{ error?: { error?: { message?: string } } }>;
  }).PATCH('/admin/flights/{id}/status', {
    params: { path: { id: flightId } },
    body: payload,
  });

  if (error) {
    throw new Error(error?.error?.message ?? 'Failed to update flight status');
  }
}
