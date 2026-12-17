import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';
import { calcServerClockOffset } from '@/lib/passengerRules';

export type MemberProfile = components['schemas']['MemberProfileData'];
export type UpdateMemberProfileRequest = components['schemas']['UpdateMemberProfileRequest'];
export type SavedPassenger = components['schemas']['SavedPassengerItem'];
export type SavePassengerRequest = components['schemas']['SavePassengerRequest'];
export type MemberBookingItem = components['schemas']['MemberBookingItem'];
export type MemberBookingsData = components['schemas']['MemberBookingsData'];

export const MEMBER_BOOKING_TABS = ['UPCOMING', 'COMPLETED', 'CANCELLED'] as const;
export type MemberBookingTab = (typeof MEMBER_BOOKING_TABS)[number];

export class MemberApiError extends Error {
  readonly status: number | null;
  readonly code: string | undefined;

  constructor(message: string, status: number | null, code?: string) {
    super(message);
    this.name = 'MemberApiError';
    this.status = status;
    this.code = code;
  }
}

function toMemberApiError(error: unknown, status: number | null): MemberApiError {
  if (error && typeof error === 'object') {
    const candidate = error as { error?: { code?: string; message?: string } };
    const message = candidate.error?.message?.trim() || 'Member API request failed';
    const code = candidate.error?.code;
    return new MemberApiError(message, status, code);
  }
  return new MemberApiError('Member API request failed', status);
}

export async function fetchMemberProfile(): Promise<MemberProfile> {
  const { data, error, response } = await apiClient.GET('/member/profile');
  if (data?.success && data.data) {
    return data.data;
  }
  throw toMemberApiError(error, response.status);
}

export async function updateMemberProfile(
  payload: UpdateMemberProfileRequest,
): Promise<MemberProfile> {
  const { data, error, response } = await apiClient.PUT('/member/profile', {
    body: payload,
  });
  if (data?.success && data.data) {
    return data.data;
  }
  throw toMemberApiError(error, response.status);
}

export async function fetchSavedPassengers(): Promise<SavedPassenger[]> {
  const { data, error, response } = await apiClient.GET('/member/saved-passengers');
  if (data?.success && data.data) {
    return data.data;
  }
  throw toMemberApiError(error, response.status);
}

export async function createSavedPassenger(
  payload: SavePassengerRequest,
): Promise<SavedPassenger> {
  const { data, error, response } = await apiClient.POST('/member/saved-passengers', {
    body: payload,
  });
  if (data?.success && data.data) {
    return data.data;
  }
  throw toMemberApiError(error, response.status);
}

export async function deleteSavedPassenger(id: number): Promise<number> {
  const { data, error, response } = await apiClient.DELETE('/member/saved-passengers/{id}', {
    params: { path: { id } },
  });
  if (data?.success && data.data) {
    return data.data.deletedId;
  }
  throw toMemberApiError(error, response.status);
}

export interface MemberBookingsResult {
  data: MemberBookingsData;
  clockOffsetMs: number;
}

export async function fetchMemberBookings(
  tab: MemberBookingTab,
  page = 0,
  size = 10,
): Promise<MemberBookingsResult> {
  const { data, error, response } = await apiClient.GET('/member/bookings', {
    params: { query: { tab, page, size } },
  });
  if (data?.success && data.data) {
    // Compute the server clock offset once, at response arrival (BR-08), so
    // cached TanStack Query results keep an accurate, non-resetting countdown.
    const serverTimestamp = data.meta?.timestamp;
    return {
      data: data.data,
      clockOffsetMs: serverTimestamp ? calcServerClockOffset(serverTimestamp) : 0,
    };
  }
  throw toMemberApiError(error, response.status);
}

export async function downloadMemberEticket(pnrCode: string): Promise<Blob> {
  const { data, response } = await apiClient.GET('/public/bookings/{pnrCode}/eticket.pdf', {
    params: { path: { pnrCode } },
    parseAs: 'arrayBuffer',
  });
  if (!response.ok || !data) {
    throw new MemberApiError('Unable to download e-ticket', response.status);
  }
  return new Blob([data], { type: 'application/pdf' });
}

export const memberQueryKeys = {
  profile: (userId: number | string | null) => ['member', userId ?? 'me', 'profile'] as const,
  savedPassengers: (userId: number | string | null) =>
    ['member', userId ?? 'me', 'saved-passengers'] as const,
  bookings: (
    userId: number | string | null,
    tab: MemberBookingTab,
    page: number,
    size: number,
  ) => ['member', userId ?? 'me', 'bookings', tab, page, size] as const,
};
