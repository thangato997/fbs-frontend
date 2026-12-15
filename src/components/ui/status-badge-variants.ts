import { type components } from '@/api/generated/schema';

export type BookingStatus = components['schemas']['BookingStatus'];
export type StatusBadgeType = BookingStatus | 'PROMO';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'DRAFT',
  'PENDING_PAYMENT',
  'PAID_PENDING_TICKET',
  'TICKETED',
  'TICKETING_FAILED',
  'LATE_PAYMENT',
  'EXPIRED',
  'CANCELLED',
  'SCHEDULE_CHANGED',
  'CHANGE_REQUESTED',
  'EXCHANGED',
  'REFUND_REQUESTED',
  'REFUNDED',
] as const;
