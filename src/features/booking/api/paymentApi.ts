import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';

export type InitiatePaymentRequest = components['schemas']['InitiatePaymentRequest'];
export type InitiatePaymentData = components['schemas']['InitiatePaymentData'];

export class InitiatePaymentError extends Error {
  constructor(message: string) { super(message); this.name = 'InitiatePaymentError'; }
}

export async function initiatePayment(body: InitiatePaymentRequest, idempotencyKey: string): Promise<InitiatePaymentData> {
  const { data, error, response } = await apiClient.POST('/public/payments/initiate', {
    body,
    params: { header: { 'Idempotency-Key': idempotencyKey } },
  });
  if (error || !data?.data) throw new InitiatePaymentError(error?.error?.message ?? `Payment initiation failed (${response.status})`);
  return data.data;
}
