import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast, type ToastVariant } from '@/components/ui/toast';
import { hasRequiredRole, OPS_ADMIN_ROLES } from '@/features/auth';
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
import { VoucherTable } from './components/VoucherTable';
import {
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
  const [pendingToggleIds, setPendingToggleIds] = useState<ReadonlySet<number>>(() => new Set());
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
    queryFn: async () => {
      const result = await fetchAdminVouchers(queryParams);
      const requestedPage = queryParams.page ?? 0;
      if (
        result.pagination.totalElements > 0 &&
        result.pagination.totalPages > 0 &&
        requestedPage >= result.pagination.totalPages
      ) {
        return fetchAdminVouchers({
          ...queryParams,
          page: Math.max(0, result.pagination.totalPages - 1),
        });
      }
      return result;
    },
    placeholderData: keepPreviousData,
  });

  const items = vouchersQuery.data?.items ?? [];
  const pagination = vouchersQuery.data?.pagination;
  const hasActiveFilters = Boolean(searchTerm) || statusFilter !== 'all';
  const maxPage = pagination && pagination.totalPages > 0 ? pagination.totalPages - 1 : 0;
  const displayedPage = pagination ? Math.min(pagination.page, maxPage) : page;

  const saveMutation = useMutation({
    mutationFn: (variables: SaveVoucherVariables) =>
      variables.mode === 'create'
        ? createAdminVoucher(variables.payload)
        : updateAdminVoucher(variables.id, variables.payload),
    onSuccess: (saved, variables) => {
      void queryClient.invalidateQueries({ queryKey: adminVoucherQueryKeys.all });
      if (variables.mode === 'create') {
        setPage(0);
      }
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
      } else if (error instanceof AdminVoucherApiError && error.serverMessage) {
        setSubmitError(error.serverMessage);
      } else {
        setSubmitError(t('vouchers.form.saveError'));
      }
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ voucher, nextActive }: { voucher: AdminVoucherItem; nextActive: boolean }) =>
      updateAdminVoucher(voucher.id, { isActive: nextActive }),
    onMutate: ({ voucher }) => {
      setPendingToggleIds((previous) => new Set(previous).add(voucher.id));
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: adminVoucherQueryKeys.all });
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
    onSettled: (_data, _error, variables) => {
      setPendingToggleIds((previous) => {
        const next = new Set(previous);
        next.delete(variables.voucher.id);
        return next;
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

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (value === '' && searchTerm !== '') {
      setSearchTerm('');
      setPage(0);
    }
  };

  const handleStatusChange = (value: string) => {
    setStatusFilter(value === 'active' || value === 'inactive' ? value : 'all');
    setPage(0);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setSearchTerm('');
    setStatusFilter('all');
    setPage(0);
  };

  const openCreateModal = () => {
    if (!canManage) {
      return;
    }
    setSubmitError(null);
    saveMutation.reset();
    setModalState({ open: true, mode: 'create', voucher: null });
  };

  const openEditModal = (voucher: AdminVoucherItem) => {
    if (!canManage) {
      return;
    }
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
    if (!canManage) {
      return;
    }
    setSubmitError(null);
    if (modalState.mode === 'create' || !modalState.voucher) {
      saveMutation.mutate({ mode: 'create', payload: toCreateVoucherPayload(values) });
      return;
    }
    saveMutation.mutate({
      mode: 'edit',
      id: modalState.voucher.id,
      payload: toUpdateVoucherPayload(values, modalState.voucher),
    });
  };

  const handleToggle = (voucher: AdminVoucherItem) => {
    if (!canManage || pendingToggleIds.has(voucher.id)) {
      return;
    }
    toggleMutation.mutate({ voucher, nextActive: !voucher.isActive });
  };

  const handlePreviousPage = () => {
    setPage(Math.max(0, displayedPage - 1));
  };

  const handleNextPage = () => {
    setPage(Math.min(displayedPage + 1, maxPage));
  };

  const handleGoToLastAvailablePage = () => {
    setPage(maxPage);
    if (page === maxPage) {
      void vouchersQuery.refetch();
    }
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
              onChange={(event) => handleSearchChange(event.target.value)}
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
              count: pagination?.totalElements ?? items.length,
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
        ) : items.length > 0 ? (
          <VoucherTable
            items={items}
            canManage={canManage}
            pendingToggleIds={pendingToggleIds}
            isFetching={vouchersQuery.isFetching}
            onEdit={openEditModal}
            onToggle={handleToggle}
          />
        ) : pagination && pagination.totalElements > 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border-default bg-surface-subtle px-4 py-8 text-center">
            <p className="text-body font-semibold text-text-primary">
              {t('vouchers.pageOutOfRange')}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={handleGoToLastAvailablePage}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              {t('vouchers.pagination.previous')}
            </Button>
          </div>
        ) : hasActiveFilters ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border-default bg-surface-subtle px-4 py-8 text-center">
            <p className="text-body font-semibold text-text-primary">
              {t('vouchers.noResultsTitle')}
            </p>
            <p className="text-small text-text-muted">{t('vouchers.noResultsDescription')}</p>
            <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
              {t('vouchers.clearFilters')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 rounded-md border border-dashed border-border-default bg-surface-subtle px-4 py-8 text-center">
            <p className="text-body font-semibold text-text-primary">{t('vouchers.emptyTitle')}</p>
            <p className="text-small text-text-muted">
              {canManage ? t('vouchers.emptyDescription') : t('vouchers.emptyDescriptionReadOnly')}
            </p>
          </div>
        )}

        {!vouchersQuery.isLoading &&
        !vouchersQuery.isError &&
        pagination &&
        pagination.totalElements > 0 ? (
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-small text-text-muted">
              {t('vouchers.pagination.summary', {
                page: displayedPage + 1,
                totalPages: Math.max(1, pagination.totalPages),
                count: pagination.totalElements,
              })}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={displayedPage <= 0 || vouchersQuery.isFetching}
                onClick={handlePreviousPage}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                {t('vouchers.pagination.previous')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={displayedPage >= maxPage || vouchersQuery.isFetching}
                onClick={handleNextPage}
              >
                {t('vouchers.pagination.next')}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {canManage ? (
        <VoucherFormModal
          open={modalState.open}
          mode={modalState.mode}
          voucher={modalState.voucher}
          onOpenChange={handleModalOpenChange}
          onSubmit={handleSave}
          isSubmitting={saveMutation.isPending}
          submitError={submitError}
        />
      ) : null}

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
