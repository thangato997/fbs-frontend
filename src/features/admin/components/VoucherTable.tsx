import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { formatVoucherDateTime } from '../schemas';
import type { AdminVoucherItem } from '../types';

export interface VoucherTableProps {
  items: AdminVoucherItem[];
  canManage: boolean;
  pendingToggleIds: ReadonlySet<number>;
  isFetching: boolean;
  onEdit: (voucher: AdminVoucherItem) => void;
  onToggle: (voucher: AdminVoucherItem) => void;
}

export function VoucherTable({
  items,
  canManage,
  pendingToggleIds,
  isFetching,
  onEdit,
  onToggle,
}: VoucherTableProps) {
  const { t } = useTranslation('admin');

  return (
    <div
      role="region"
      aria-label={t('vouchers.tableAriaLabel')}
      className="overflow-x-auto rounded-md border border-border-default"
      aria-busy={isFetching || undefined}
    >
      <table className="w-full min-w-[1080px] border-collapse text-left">
        <thead>
          <tr className="bg-surface-subtle text-micro font-bold uppercase leading-[14px] text-text-muted">
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.code')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.discountType')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.discountValue')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.maxDiscount')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.minOrderValue')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.usage')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.validity')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('vouchers.columns.status')}
            </th>
            {canManage ? (
              <th scope="col" className="px-3 py-2.5">
                {t('vouchers.columns.actions')}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {items.map((voucher) => {
            const usageExhausted = voucher.usedCount >= voucher.usageLimit;
            const usagePercent =
              voucher.usageLimit > 0
                ? Math.min(100, Math.round((voucher.usedCount / voucher.usageLimit) * 100))
                : 0;
            const togglePending = pendingToggleIds.has(voucher.id);

            return (
              <tr key={voucher.id} className="border-t border-border-default align-top">
                <td className="px-3 py-3">
                  <span className="font-mono text-body font-bold text-text-primary">
                    {voucher.code}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <Badge variant="secondary">
                    {t(`vouchers.discountTypes.${voucher.discountType}`)}
                  </Badge>
                </td>
                <td className="px-3 py-3 text-body font-semibold text-text-primary">
                  {voucher.discountType === 'PERCENT'
                    ? `${voucher.discountValue}%`
                    : formatVnd(voucher.discountValue)}
                </td>
                <td className="px-3 py-3 text-body text-text-secondary">
                  {voucher.maxDiscount == null
                    ? t('vouchers.notApplicable')
                    : formatVnd(voucher.maxDiscount)}
                </td>
                <td className="px-3 py-3 text-body text-text-secondary">
                  {formatVnd(voucher.minOrderValue)}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-small">
                      <span className="font-semibold text-text-primary">
                        {t('vouchers.usageProgress', {
                          used: voucher.usedCount,
                          limit: voucher.usageLimit,
                        })}
                      </span>
                      <span className="text-text-muted">
                        {t('vouchers.usagePercent', { percent: usagePercent })}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={usagePercent}
                      aria-label={t('vouchers.usageAriaLabel', {
                        code: voucher.code,
                        used: voucher.usedCount,
                        limit: voucher.usageLimit,
                      })}
                      className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-subtle"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full',
                          usageExhausted ? 'bg-semantic-danger' : 'bg-brand-primary',
                        )}
                        style={{ width: `${usagePercent}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-small text-text-secondary">
                  {formatVoucherDateTime(voucher.startDate)} –{' '}
                  {formatVoucherDateTime(voucher.endDate)}
                </td>
                <td className="px-3 py-3">
                  <Badge
                    variant={voucher.isActive ? 'success' : 'outline'}
                    className={
                      !voucher.isActive
                        ? 'border-border-default bg-surface-subtle text-text-secondary'
                        : undefined
                    }
                  >
                    {voucher.isActive ? t('vouchers.status.active') : t('vouchers.status.inactive')}
                  </Badge>
                </td>
                {canManage ? (
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onEdit(voucher)}
                        aria-label={t('vouchers.actions.editAriaLabel', {
                          code: voucher.code,
                        })}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        {t('vouchers.actions.edit')}
                      </Button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={voucher.isActive}
                        aria-label={
                          voucher.isActive
                            ? t('vouchers.toggle.deactivateAriaLabel', {
                                code: voucher.code,
                              })
                            : t('vouchers.toggle.activateAriaLabel', {
                                code: voucher.code,
                              })
                        }
                        title={
                          voucher.isActive
                            ? t('vouchers.toggle.deactivateAriaLabel', {
                                code: voucher.code,
                              })
                            : t('vouchers.toggle.activateAriaLabel', {
                                code: voucher.code,
                              })
                        }
                        disabled={togglePending}
                        onClick={() => onToggle(voucher)}
                        className={cn(
                          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60',
                          voucher.isActive
                            ? 'border-brand-primary bg-brand-primary'
                            : 'border-border-default bg-surface-subtle',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'inline-block size-4 rounded-full bg-surface shadow-sm transition-transform',
                            voucher.isActive ? 'translate-x-[22px]' : 'translate-x-[3px]',
                          )}
                        />
                      </button>
                    </div>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
