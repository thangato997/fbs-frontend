import { apiClient } from '@/api/client';
import type {
  AdminDashboardSummaryData,
  AdminVoucherItem,
  AdminVouchersData,
  CreateVoucherRequest,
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

function toAdminVoucherApiError(error: unknown, status: number | null): AdminVoucherApiError {
  if (error && typeof error === 'object') {
    const candidate = error as { error?: { code?: string; message?: string } };
    const serverMessage = candidate.error?.message?.trim() || undefined;
    return new AdminVoucherApiError(
      serverMessage ?? 'Admin voucher API request failed',
      status,
      candidate.error?.code,
      serverMessage,
    );
  }
  return new AdminVoucherApiError('Admin voucher API request failed', status);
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
  throw toAdminVoucherApiError(error ?? data, response.status);
}

export async function createAdminVoucher(payload: CreateVoucherRequest): Promise<AdminVoucherItem> {
  const { data, error, response } = await apiClient.POST('/admin/vouchers', {
    body: payload,
  });

  if (data?.success && data.data) {
    return data.data;
  }
  throw toAdminVoucherApiError(error ?? data, response.status);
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
  throw toAdminVoucherApiError(error ?? data, response.status);
}
