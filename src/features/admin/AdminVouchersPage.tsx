import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthSessionStore } from '@/api/authSession';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast, type ToastVariant } from '@/components/ui/toast';
import { hasRequiredRole, OPS_ADMIN_ROLES } from '@/features/auth';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  AdminVoucherApiError,
  adminVoucherQueryKeys,
  createAdminVoucher,
  fetchAdminVouchers,
  isDuplicateVoucherCodeError,
  updateAdminVoucher,
  type AdminVoucherListParams,
} from './api';
import { VoucherFormModal } from './components/VoucherFormModal';
import {
  formatVoucherDateTime,
  toCreateVoucherPayload,
  toUpdateVoucherPayload,
  VOUCHER_PAGE_SIZE,
  type VoucherFormValues,
} from './schemas';
import type { AdminVoucherItem, CreateVoucherRequest, UpdateVoucherRequest } from './types';

type StatusFilter = 'all' | 'active' | 'inactive';

type SaveVoucherVariables =
  | { mode: 'create'; payload: CreateVoucherRequest }
  | { mode: 'edit'; id: number; payload: UpdateVoucherRequest };

interface ToastState {
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ModalState {
  open: boolean;
  mode: 'create' | 'edit';
  voucher: AdminVoucherItem | null;
}

const CLOSED_MODAL: ModalState = { open: false, mode: 'create', voucher: null };

export function AdminVouchersPage() {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const user = useAuthSessionStore((state) => state.user);
  const canManage = hasRequiredRole(user, OPS_ADMIN_ROLES);

  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(0);
  const [modalState, setModalState] = useState<ModalState>(CLOSED_MODAL);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('vouchers.filters.statusAll') },
      { value: 'active', label: t('vouchers.filters.statusActive') },
      { value: 'inactive', label: t('vouchers.filters.statusInactive') },
    ],
    [t],
  );

  const queryParams = useMemo<AdminVoucherListParams>(
    () => ({
      search: searchTerm || undefined,
      isActive: statusFilter === 'all' ? undefined : statusFilter === 'active',
      page,
      size: VOUCHER_PAGE_SIZE,
    }),
    [searchTerm, statusFilter, page],
  );

  const vouchersQuery = useQuery({
    queryKey: adminVoucherQueryKeys.list(queryParams),
    queryFn: () => fetchAdminVouchers(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = vouchersQuery.data?.items ?? [];
  const pagination = vouchersQuery.data?.pagination;

  const saveMutation = useMutation({
    mutationFn: (variables: SaveVoucherVariables) =>
      variables.mode === 'create'
        ? createAdminVoucher(variables.payload)
        : updateAdminVoucher(variables.id, variables.payload),
    onSuccess: (saved, variables) => {
      void queryClient.invalidateQueries({ queryKey: adminVoucherQueryKeys.all });
      setSubmitError(null);
      setModalState(CLOSED_MODAL);
      setToast(
        variables.mode === 'create'
          ? {
              variant: 'success',
              title: t('vouchers.toast.created', { code: saved.code }),
              description: t('vouchers.toast.createdDescription', { code: saved.code }),
            }
          : {
              variant: 'success',
              title: t('vouchers.toast.updated', { code: saved.code }),
              description: t('vouchers.toast.updatedDescription', { code: saved.code }),
            },
      );
    },
    onError: (error) => {
      if (isDuplicateVoucherCodeError(error)) {
        setSubmitError(t('vouchers.form.duplicateCode'));
      } else if (
        error instanceof AdminVoucherApiError &&
        error.message &&
        error.message !== 'Admin voucher API request failed'
      ) {
        setSubmitError(error.message);
      } else {
        setSubmitError(t('vouchers.form.saveError'));
      }
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ voucher, nextActive }: { voucher: AdminVoucherItem; nextActive: boolean }) =>
      updateAdminVoucher(voucher.id, { isActive: nextActive }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: adminVoucherQueryKeys.all });
      if (statusFilter !== 'all') {
        setPage(0);
      }
      setToast({
        variant: 'success',
        title: updated.isActive
          ? t('vouchers.toggle.successActivated', { code: updated.code })
          : t('vouchers.toggle.successDeactivated', { code: updated.code }),
        description: updated.isActive
          ? t('vouchers.toggle.successActivatedDescription')
          : t('vouchers.toggle.successDeactivatedDescription'),
      });
    },
    onError: (_error, variables) => {
      setToast({
        variant: 'error',
        title: t('vouchers.toggle.error', { code: variables.voucher.code }),
      });
    },
  });

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
    setPage(0);
  };

  const handleStatusChange = (value: string) => {
    setStatusFilter(value === 'active' || value === 'inactive' ? value : 'all');
    setPage(0);
  };

  const openCreateModal = () => {
    setSubmitError(null);
    saveMutation.reset();
    setModalState({ open: true, mode: 'create', voucher: null });
  };

  const openEditModal = (voucher: AdminVoucherItem) => {
    setSubmitError(null);
    saveMutation.reset();
    setModalState({ open: true, mode: 'edit', voucher });
  };

  const handleModalOpenChange = (open: boolean) => {
    if (!open) {
      if (saveMutation.isPending) {
        return;
      }
      setSubmitError(null);
      saveMutation.reset();
      setModalState(CLOSED_MODAL);
      return;
    }
    setModalState((previous) => ({ ...previous, open: true }));
  };

  const handleSave = (values: VoucherFormValues) => {
    setSubmitError(null);
    if (modalState.mode === 'create' || !modalState.voucher) {
      saveMutation.mutate({ mode: 'create', payload: toCreateVoucherPayload(values) });
      return;
    }
    saveMutation.mutate({
      mode: 'edit',
      id: modalState.voucher.id,
      payload: toUpdateVoucherPayload(values),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold tracking-tight text-text-primary">
            {t('vouchers.title')}
          </h1>
          <p className="text-body text-text-secondary">{t('vouchers.description')}</p>
        </div>
        {canManage ? (
          <Button type="button" variant="accent" onClick={openCreateModal} className="shrink-0">
            <Plus className="size-4" aria-hidden="true" />
            {t('vouchers.createButton')}
          </Button>
        ) : null}
      </div>

      {!canManage ? (
        <div
          role="status"
          className="rounded-md border border-border-default bg-surface px-3 py-2.5 text-small text-text-secondary"
        >
          {t('vouchers.readOnlyNotice')}
        </div>
      ) : null}

      <Card className="gap-4 rounded-[10px] border-border-default p-4 shadow-card md:p-5">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-3 md:flex-row md:items-end"
        >
          <div className="flex-1">
            <Input
              id="voucher-search"
              type="search"
              label={t('vouchers.filters.searchLabel')}
              placeholder={t('vouchers.filters.searchPlaceholder')}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <Button type="submit" variant="outline" className="shrink-0">
            {t('vouchers.filters.searchButton')}
          </Button>
          <div className="w-full md:w-56">
            <Select
              id="voucher-status-filter"
              label={t('vouchers.filters.statusLabel')}
              value={statusFilter}
              onValueChange={handleStatusChange}
              options={statusOptions}
            />
          </div>
        </form>

        <div className="flex items-center justify-between gap-2">
          <p className="text-small text-text-muted">
            {t('vouchers.totalCount', {
              total: pagination?.totalElements ?? items.length,
            })}
          </p>
        </div>

        {vouchersQuery.isLoading ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : vouchersQuery.isError ? (
          <div className="flex flex-col items-start gap-2 rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2.5">
            <p role="alert" className="text-body font-medium text-semantic-danger-foreground">
              {t('vouchers.loadError')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void vouchersQuery.refetch()}
            >
              {t('vouchers.retry')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-md border border-dashed border-border-default bg-surface-subtle px-4 py-8 text-center">
            <p className="text-body font-semibold text-text-primary">{t('vouchers.emptyTitle')}</p>
            <p className="text-small text-text-muted">{t('vouchers.emptyDescription')}</p>
          </div>
        ) : (
          <>
            <div
              role="region"
              aria-label={t('vouchers.tableAriaLabel')}
              className="overflow-x-auto rounded-md border border-border-default"
              aria-busy={vouchersQuery.isFetching || undefined}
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
                    const togglePending =
                      toggleMutation.isPending &&
                      toggleMutation.variables?.voucher.id === voucher.id;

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
                                ? 'border-border-default bg-surface-subtle text-text-muted'
                                : undefined
                            }
                          >
                            {voucher.isActive
                              ? t('vouchers.status.active')
                              : t('vouchers.status.inactive')}
                          </Badge>
                        </td>
                        {canManage ? (
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEditModal(voucher)}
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
                                onClick={() =>
                                  toggleMutation.mutate({
                                    voucher,
                                    nextActive: !voucher.isActive,
                                  })
                                }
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

            {pagination ? (
              <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
                <p className="text-small text-text-muted">
                  {t('vouchers.pagination.summary', {
                    page: pagination.page + 1,
                    totalPages: Math.max(1, pagination.totalPages),
                    total: pagination.totalElements,
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 0 || vouchersQuery.isFetching}
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                    {t('vouchers.pagination.previous')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      pagination.totalPages === 0 ||
                      page >= pagination.totalPages - 1 ||
                      vouchersQuery.isFetching
                    }
                    onClick={() => setPage((current) => current + 1)}
                  >
                    {t('vouchers.pagination.next')}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Card>

      <VoucherFormModal
        open={modalState.open}
        mode={modalState.mode}
        voucher={modalState.voucher}
        onOpenChange={handleModalOpenChange}
        onSubmit={handleSave}
        isSubmitting={saveMutation.isPending}
        submitError={submitError}
      />

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-end px-4">
          <Toast
            variant={toast.variant}
            title={toast.title}
            description={toast.description}
            onClose={() => setToast(null)}
            className="pointer-events-auto"
          />
        </div>
      ) : null}
    </div>
  );
}
