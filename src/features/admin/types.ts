import type { components } from '@/api/generated/schema';

export type AdminDashboardSummaryData = components['schemas']['AdminDashboardSummaryData'];
export type AdminVoucherItem = components['schemas']['AdminVoucherItem'];
export type AdminVouchersData = components['schemas']['AdminVouchersData'];
export type CreateVoucherRequest = components['schemas']['CreateVoucherRequest'];
export type UpdateVoucherRequest = components['schemas']['UpdateVoucherRequest'];
export type VoucherDiscountType = AdminVoucherItem['discountType'];
