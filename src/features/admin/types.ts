import type { components } from '@/api/generated/schema';

export type AdminDashboardSummaryData = components['schemas']['AdminDashboardSummaryData'];
export type AdminVoucherItem = components['schemas']['AdminVoucherItem'];
export type AdminVouchersData = components['schemas']['AdminVouchersData'];
export type CreateVoucherRequest = components['schemas']['CreateVoucherRequest'];
export type UpdateVoucherRequest = components['schemas']['UpdateVoucherRequest'];
export type VoucherDiscountType = AdminVoucherItem['discountType'];

export type AdminAirlineItem = components['schemas']['AdminAirlineItem'];
export type AdminAircraftItem = components['schemas']['AdminAircraftItem'];
export type AdminFareClassAllocation = components['schemas']['AdminFareClassAllocation'];
export type AdminFlightItem = components['schemas']['AdminFlightItem'];
export type AdminFlightsData = components['schemas']['AdminFlightsData'];
export type AdminIropsSuggestion = NonNullable<AdminFlightsData['iropsSuggestion']>;
export type CreateFlightScheduleRequest = components['schemas']['CreateFlightScheduleRequest'];
export type UpdateFlightStatusRequest = components['schemas']['UpdateFlightStatusRequest'];
export type UpdateFlightStatusData = components['schemas']['UpdateFlightStatusData'];
export type FlightOperationalStatus = components['schemas']['FlightOperationalStatus'];
export type CabinClass = components['schemas']['CabinClass'];
