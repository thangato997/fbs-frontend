import { apiClient } from '@/api/client';
import type {
  AdminAircraftItem,
  AdminAirlineItem,
  AdminDashboardSummaryData,
  AdminFlightItem,
  AdminFlightsData,
  AdminVoucherItem,
  AdminVouchersData,
  CreateFlightScheduleRequest,
  CreateVoucherRequest,
  FlightOperationalStatus,
  UpdateFlightStatusData,
  UpdateFlightStatusRequest,
  UpdateVoucherRequest,
} from './types';

export const adminDashboardQueryKeys = {
  all: ['admin', 'dashboard'] as const,
  summary: (userId: number | null) => [...adminDashboardQueryKeys.all, 'summary', userId] as const,
};

export async function fetchAdminDashboardSummary(): Promise<AdminDashboardSummaryData> {
  const { data, error, response } = await apiClient.GET('/admin/dashboard/summary');

  if (data?.success && data.data) {
    return data.data;
  }
  const message =
    error && typeof error === 'object' && 'error' in error
      ? (error as { error?: { message?: string } }).error?.message?.trim()
      : undefined;
  throw new Error(message || `Admin dashboard summary request failed (${response.status})`);
}

export interface AdminVoucherListParams {
  search?: string;
  isActive?: boolean;
  page?: number;
  size?: number;
}

export const adminVoucherQueryKeys = {
  all: ['admin', 'vouchers'] as const,
  list: (params: AdminVoucherListParams) => [...adminVoucherQueryKeys.all, params] as const,
};

export class AdminVoucherApiError extends Error {
  readonly status: number | null;
  readonly code: string | undefined;
  readonly serverMessage: string | undefined;

  constructor(message: string, status: number | null, code?: string, serverMessage?: string) {
    super(message);
    this.name = 'AdminVoucherApiError';
    this.status = status;
    this.code = code;
    this.serverMessage = serverMessage;
  }
}

export { AdminVoucherApiError as AdminApiError };

function toAdminApiError(
  error: unknown,
  status: number | null,
  fallbackMessage = 'Admin API request failed',
): AdminVoucherApiError {
  if (error && typeof error === 'object') {
    const candidate = error as { error?: { code?: string; message?: string } };
    const serverMessage = candidate.error?.message?.trim() || undefined;
    return new AdminVoucherApiError(
      serverMessage ?? fallbackMessage,
      status,
      candidate.error?.code,
      serverMessage,
    );
  }
  return new AdminVoucherApiError(fallbackMessage, status);
}

export function isDuplicateVoucherCodeError(error: unknown): boolean {
  return error instanceof AdminVoucherApiError && error.status === 409;
}

export async function fetchAdminVouchers(
  params: AdminVoucherListParams = {},
): Promise<AdminVouchersData> {
  const { data, error, response } = await apiClient.GET('/admin/vouchers', {
    params: {
      query: {
        search: params.search?.trim() || undefined,
        isActive: params.isActive,
        page: params.page ?? 0,
        size: params.size ?? 20,
      },
    },
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin voucher API request failed');
}

export async function createAdminVoucher(payload: CreateVoucherRequest): Promise<AdminVoucherItem> {
  const { data, error, response } = await apiClient.POST('/admin/vouchers', {
    body: payload,
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin voucher API request failed');
}

export async function updateAdminVoucher(
  id: number,
  payload: UpdateVoucherRequest,
): Promise<AdminVoucherItem> {
  const { data, error, response } = await apiClient.PATCH('/admin/vouchers/{id}', {
    params: { path: { id } },
    body: payload,
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin voucher API request failed');
}

export interface AdminFlightListParams {
  status?: FlightOperationalStatus;
  page?: number;
  size?: number;
}

export interface AdminAirlineListParams {
  isActive?: boolean;
  keyword?: string;
}

export const adminFlightsQueryKeys = {
  all: ['admin', 'flights'] as const,
  list: (params: AdminFlightListParams) => [...adminFlightsQueryKeys.all, 'list', params] as const,
  airlines: (params: AdminAirlineListParams = {}) =>
    [...adminFlightsQueryKeys.all, 'airlines', params] as const,
  aircrafts: (airlineId?: number) =>
    [...adminFlightsQueryKeys.all, 'aircrafts', airlineId ?? 'all'] as const,
  airports: () => [...adminFlightsQueryKeys.all, 'airports'] as const,
};

export async function fetchAdminAirlines(
  params: AdminAirlineListParams = {},
): Promise<AdminAirlineItem[]> {
  const { data, error, response } = await apiClient.GET('/admin/airlines', {
    params: {
      query: {
        isActive: params.isActive,
        keyword: params.keyword?.trim() || undefined,
      },
    },
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin airlines API request failed');
}

export async function fetchAdminAircrafts(airlineId?: number): Promise<AdminAircraftItem[]> {
  const { data, error, response } = await apiClient.GET('/admin/aircrafts', {
    params: {
      query: airlineId !== undefined ? { airlineId } : undefined,
    },
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin aircrafts API request failed');
}

export async function fetchAdminFlights(
  params: AdminFlightListParams = {},
): Promise<AdminFlightsData> {
  const { data, error, response } = await apiClient.GET('/admin/flights', {
    params: {
      query: {
        status: params.status,
        page: params.page ?? 0,
        size: params.size ?? 20,
      },
    },
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Admin flights API request failed');
}

export async function createAdminFlightSchedule(
  payload: CreateFlightScheduleRequest,
): Promise<AdminFlightItem[]> {
  const { data, error, response } = await apiClient.POST('/admin/flights', {
    body: payload,
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Create flight schedule failed');
}

export async function updateAdminFlightStatus(
  id: number,
  payload: UpdateFlightStatusRequest,
): Promise<UpdateFlightStatusData> {
  const { data, error, response } = await apiClient.PATCH('/admin/flights/{id}/status', {
    params: { path: { id } },
    body: payload,
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminApiError(error ?? data, response.status, 'Update flight status failed');
}
