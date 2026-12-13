export const BOOKING_STATUSES = [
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

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type StatusBadgeType = BookingStatus | 'PROMO';