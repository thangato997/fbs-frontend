import type { HttpHandler } from 'msw';
import {
  adminBookingsHandlers,
  adminHandlers,
  adminOpsHandlers,
  adminVouchersHandlers,
} from './handlers/admin.handlers';
import { authCoreHandlers, authHandlers, authRecoveryHandlers } from './handlers/auth.handlers';
import {
  bookingCoreHandlers,
  bookingExtrasHandlers,
  bookingHandlers,
} from './handlers/booking.handlers';
import { flightHandlers } from './handlers/flight.handlers';
import { memberHandlers } from './handlers/member.handlers';
import { mmbHandlers } from './handlers/mmb.handlers';
import { paymentHandlers } from './handlers/payment.handlers';

export type MockModuleGroup =
  'auth' | 'flight' | 'booking' | 'payment' | 'mmb' | 'member' | 'admin';

export type MockSubGroup =
  | 'auth_core'
  | 'auth_recovery'
  | 'booking_core'
  | 'booking_extras'
  | 'admin_bookings'
  | 'admin_ops'
  | 'admin_vouchers';

export type MockGroupName = MockModuleGroup | MockSubGroup;

interface MockGroupEntry {
  module: MockModuleGroup;
  subGroup?: MockSubGroup;
  handlers: HttpHandler[];
}

const MOCK_GROUP_ENTRIES: readonly MockGroupEntry[] = [
  { module: 'auth', subGroup: 'auth_core', handlers: authCoreHandlers },
  { module: 'auth', subGroup: 'auth_recovery', handlers: authRecoveryHandlers },
  { module: 'flight', handlers: flightHandlers },
  { module: 'booking', subGroup: 'booking_core', handlers: bookingCoreHandlers },
  { module: 'booking', subGroup: 'booking_extras', handlers: bookingExtrasHandlers },
  { module: 'payment', handlers: paymentHandlers },
  { module: 'mmb', handlers: mmbHandlers },
  { module: 'member', handlers: memberHandlers },
  { module: 'admin', subGroup: 'admin_bookings', handlers: adminBookingsHandlers },
  { module: 'admin', subGroup: 'admin_ops', handlers: adminOpsHandlers },
  { module: 'admin', subGroup: 'admin_vouchers', handlers: adminVouchersHandlers },
];

export function isMockEnabled(rawUseMock?: string | boolean): boolean {
  if (typeof rawUseMock === 'boolean') {
    return rawUseMock;
  }
  const value = (rawUseMock ?? import.meta.env.VITE_USE_MOCK ?? '').trim().toLowerCase();
  return value === 'true' || value === '1';
}

export function parseDisabledMockGroups(
  rawDisabledGroups?: string | readonly string[],
): Set<string> {
  if (Array.isArray(rawDisabledGroups)) {
    return new Set(rawDisabledGroups.map((item) => item.trim().toLowerCase()).filter(Boolean));
  }
  const source: string =
    typeof rawDisabledGroups === 'string'
      ? rawDisabledGroups
      : String(import.meta.env.VITE_MOCK_DISABLED_GROUPS ?? '');

  return new Set(
    source
      .split(',')
      .map((group: string) => group.trim().toLowerCase())
      .filter(Boolean),
  );
}

export interface GetHandlersOptions {
  useMock?: boolean | string;
  disabledGroups?: string | readonly string[];
}

export function getHandlers(options: GetHandlersOptions = {}): HttpHandler[] {
  const enabled = options.useMock === undefined ? isMockEnabled() : isMockEnabled(options.useMock);
  if (!enabled) {
    return [];
  }

  const disabled = parseDisabledMockGroups(options.disabledGroups);
  if (disabled.has('all') || disabled.has('*')) {
    return [];
  }

  return MOCK_GROUP_ENTRIES.filter(
    (entry) => !disabled.has(entry.module) && (!entry.subGroup || !disabled.has(entry.subGroup)),
  ).flatMap((entry) => entry.handlers);
}

export const allHandlers: HttpHandler[] = [
  ...authHandlers,
  ...flightHandlers,
  ...bookingHandlers,
  ...paymentHandlers,
  ...mmbHandlers,
  ...memberHandlers,
  ...adminHandlers,
];

export {
  adminBookingsHandlers,
  adminHandlers,
  adminOpsHandlers,
  adminVouchersHandlers,
  authCoreHandlers,
  authHandlers,
  authRecoveryHandlers,
  bookingCoreHandlers,
  bookingExtrasHandlers,
  bookingHandlers,
  flightHandlers,
  memberHandlers,
  mmbHandlers,
  paymentHandlers,
};
