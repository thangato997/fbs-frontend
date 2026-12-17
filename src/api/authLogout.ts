import { apiClient } from './client';

export interface LogoutResult {
  ok: boolean;
  status: number | null;
}

export async function requestLogout(
  accessToken: string,
  refreshToken: string | null,
  allDevices: boolean,
): Promise<LogoutResult> {
  try {
    const { response } = await apiClient.POST('/auth/logout', {
      headers: { Authorization: `Bearer ${accessToken}` },
      body: {
        refreshToken: refreshToken ?? undefined,
        allDevices,
      },
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: null };
  }
}
