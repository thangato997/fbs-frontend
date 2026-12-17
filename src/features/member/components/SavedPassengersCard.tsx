import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast, type ToastVariant } from '@/components/ui/toast';
import {
  createSavedPassenger,
  deleteSavedPassenger,
  fetchSavedPassengers,
  memberQueryKeys,
  type SavePassengerRequest,
  type SavedPassenger,
} from '../api';
import { formatDisplayDate } from '../schemas';
import { SavedPassengerFormModal } from './SavedPassengerFormModal';

interface ToastState {
  variant: ToastVariant;
  title: string;
  description?: string;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message && error.message !== 'Member API request failed') {
    return error.message;
  }
  return fallback;
}

export function SavedPassengersCard() {
  const { t } = useTranslation('member');
  const queryClient = useQueryClient();
  const user = useAuthSessionStore((state) => state.user);
  const userId = user?.id ?? null;

  const [formOpen, setFormOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedPassenger | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const passengersQuery = useQuery({
    queryKey: memberQueryKeys.savedPassengers(userId),
    queryFn: fetchSavedPassengers,
  });

  const createMutation = useMutation({
    mutationFn: (payload: SavePassengerRequest) => createSavedPassenger(payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: memberQueryKeys.savedPassengers(userId),
      });
      setCreateError(null);
      setFormOpen(false);
      setToast({
        variant: 'success',
        title: t('savedPassengers.createdSuccess'),
        description: t('savedPassengers.createdSuccessDescription', {
          name: created.fullNameIata,
        }),
      });
    },
    onError: (error) => {
      setCreateError(getErrorMessage(error, t('savedPassengers.createError')));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: number; name: string }) => deleteSavedPassenger(id),
    onSuccess: (_deletedId, variables) => {
      void queryClient.invalidateQueries({
        queryKey: memberQueryKeys.savedPassengers(userId),
      });
      setDeleteTarget(null);
      setToast({
        variant: 'success',
        title: t('savedPassengers.deletedSuccess'),
        description: t('savedPassengers.deletedSuccessDescription', {
          name: variables.name,
        }),
      });
    },
    onError: () => {
      setDeleteTarget(null);
      setToast({
        variant: 'error',
        title: t('savedPassengers.deleteError'),
      });
    },
  });

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleOpenFormChange = (open: boolean) => {
    setFormOpen(open);
    if (!open) {
      setCreateError(null);
      createMutation.reset();
    }
  };

  const passengers = passengersQuery.data ?? [];

  return (
    <>
      <Card className="gap-3.5 rounded-[10px] border-border p-5 shadow-card">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-h3 font-bold leading-6 text-text-primary">
              {t('savedPassengers.title')}
            </h2>
            <p className="text-small text-text-muted">{t('savedPassengers.subtitle')}</p>
          </div>
          <Button
            type="button"
            variant="accent"
            className="h-[38px] shrink-0 rounded-md px-4 text-button font-bold text-text-primary"
            onClick={() => handleOpenFormChange(true)}
          >
            {t('savedPassengers.addButton')}
          </Button>
        </div>

        {passengersQuery.isLoading ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : passengersQuery.isError ? (
          <div className="flex flex-col items-start gap-2 rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2">
            <p role="alert" className="text-body font-medium text-semantic-danger-foreground">
              {t('savedPassengers.loadError')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void passengersQuery.refetch()}
            >
              {t('savedPassengers.retry')}
            </Button>
          </div>
        ) : passengers.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-md border border-dashed border-border bg-surface-subtle px-4 py-8 text-center">
            <p className="text-body font-semibold text-text-primary">
              {t('savedPassengers.emptyTitle')}
            </p>
            <p className="text-small text-text-muted">{t('savedPassengers.emptyDescription')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="bg-surface-subtle text-micro font-bold uppercase leading-[14px] text-text-muted">
                  <th scope="col" className="rounded-l-md px-3 py-2.5 font-bold">
                    {t('savedPassengers.columns.name')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-bold">
                    {t('savedPassengers.columns.typeDob')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-bold">
                    {t('savedPassengers.columns.document')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-bold">
                    {t('savedPassengers.columns.expiry')}
                  </th>
                  <th scope="col" className="rounded-r-md px-3 py-2.5 font-bold">
                    {t('savedPassengers.columns.actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {passengers.map((passenger) => (
                  <tr
                    key={passenger.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="px-3 py-2.5">
                      <span className="text-body font-medium text-text-primary">
                        {passenger.title} · {passenger.fullNameIata}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-small text-text-secondary">
                      {passenger.passengerType} · {formatDisplayDate(passenger.dob)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-body font-bold text-text-primary">
                      {passenger.documentNumber
                        ? `${passenger.documentNumber} (${passenger.nationality})`
                        : t('savedPassengers.documentFallback')}
                    </td>
                    <td className="px-3 py-2.5 text-small">
                      {passenger.passportExpiry ? (
                        <span
                          className={
                            passenger.isPassportValid6Months === false
                              ? 'inline-flex items-center gap-1 text-semantic-warning-foreground'
                              : 'inline-flex items-center gap-1 text-semantic-success'
                          }
                          title={
                            passenger.isPassportValid6Months === false
                              ? t('savedPassengers.expiredWarningLabel')
                              : t('savedPassengers.validCheckLabel')
                          }
                        >
                          {formatDisplayDate(passenger.passportExpiry)}
                          {passenger.isPassportValid6Months !== false ? (
                            <Check className="size-3.5 shrink-0" aria-hidden="true" />
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-text-muted">{t('savedPassengers.noExpiry')}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        aria-label={t('savedPassengers.deleteAriaLabel', {
                          name: passenger.fullNameIata,
                        })}
                        onClick={() => setDeleteTarget(passenger)}
                        className="rounded-sm text-small font-medium text-brand-primary transition-colors hover:text-brand-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t('savedPassengers.deleteAction')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <SavedPassengerFormModal
        open={formOpen}
        onOpenChange={handleOpenFormChange}
        onSubmit={(payload) => {
          setCreateError(null);
          createMutation.mutate(payload);
        }}
        isSubmitting={createMutation.isPending}
        submitError={createError}
      />

      <Modal
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
        title={t('savedPassengers.deleteConfirmTitle')}
        description={
          deleteTarget
            ? t('savedPassengers.deleteConfirmDescription', { name: deleteTarget.fullNameIata })
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              {t('savedPassengers.deleteConfirmCancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deleteMutation.mutate({
                  id: deleteTarget.id,
                  name: deleteTarget.fullNameIata,
                });
              }}
            >
              {deleteMutation.isPending
                ? t('savedPassengers.deleting')
                : t('savedPassengers.deleteConfirmAction')}
            </Button>
          </>
        }
      >
        {deleteTarget ? (
          <div className="rounded-md bg-surface-subtle px-3 py-2 text-small text-text-secondary">
            <p className="font-semibold text-text-primary">
              {deleteTarget.title} · {deleteTarget.fullNameIata}
            </p>
            <p>
              {deleteTarget.passengerType} · {formatDisplayDate(deleteTarget.dob)}
            </p>
            {deleteTarget.documentNumber ? (
              <p className="font-mono font-semibold text-text-primary">
                {deleteTarget.documentNumber} ({deleteTarget.nationality})
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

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
    </>
  );
}
