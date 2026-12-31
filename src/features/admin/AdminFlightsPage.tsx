import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, ChevronRight, Megaphone, Plane, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast, type ToastVariant } from '@/components/ui/toast';
import { searchAirports } from '@/features/flight';
import { formatAirportTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  AdminApiError,
  adminFlightsQueryKeys,
  createAdminFlightSchedule,
  fetchAdminAircrafts,
  fetchAdminAirlines,
  fetchAdminFlights,
  updateAdminFlightStatus,
  type AdminFlightListParams,
} from './api';
import { CreateFlightModal } from './components/CreateFlightModal';
import { UpdateFlightStatusModal } from './components/UpdateFlightStatusModal';
import { clearFlightDraft, FLIGHT_PAGE_SIZE, FLIGHT_STATUS_OPTIONS } from './flightSchemas';
import type {
  AdminFlightItem,
  AdminIropsSuggestion,
  CreateFlightScheduleRequest,
  FlightOperationalStatus,
  UpdateFlightStatusRequest,
} from './types';

type StatusFilter = 'all' | FlightOperationalStatus;

interface ToastState {
  variant: ToastVariant;
  title: string;
  description?: string;
}

const STATUS_BADGE_VARIANT: Record<
  FlightOperationalStatus,
  'success' | 'warning' | 'destructive' | 'secondary'
> = {
  ON_TIME: 'success',
  DELAYED: 'warning',
  CANCELLED: 'destructive',
  DEPARTED: 'secondary',
};

export function AdminFlightsPage() {
  const { t, i18n } = useTranslation('admin');
  const queryClient = useQueryClient();
  const locale = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedFlight, setSelectedFlight] = useState<AdminFlightItem | null>(null);
  const [createSubmitError, setCreateSubmitError] = useState<string | null>(null);
  const [statusSubmitError, setStatusSubmitError] = useState<string | null>(null);
  const [localIropsSuggestion, setLocalIropsSuggestion] = useState<AdminIropsSuggestion | null>(
    null,
  );
  const [dismissedIropsKey, setDismissedIropsKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const statusFilterOptions = useMemo(
    () => [
      { value: 'all', label: t('flights.filters.statusAll') },
      ...FLIGHT_STATUS_OPTIONS.map((status) => ({
        value: status,
        label: t(`flights.status.${status}`),
      })),
    ],
    [t],
  );

  const queryParams = useMemo<AdminFlightListParams>(
    () => ({
      status: statusFilter === 'all' ? undefined : statusFilter,
      page,
      size: FLIGHT_PAGE_SIZE,
    }),
    [statusFilter, page],
  );

  const flightsQuery = useQuery({
    queryKey: adminFlightsQueryKeys.list(queryParams),
    queryFn: () => fetchAdminFlights(queryParams),
    placeholderData: keepPreviousData,
  });

  const airlinesQuery = useQuery({
    queryKey: adminFlightsQueryKeys.airlines({ isActive: true }),
    queryFn: () => fetchAdminAirlines({ isActive: true }),
    staleTime: 5 * 60_000,
  });

  const aircraftsQuery = useQuery({
    queryKey: adminFlightsQueryKeys.aircrafts(),
    queryFn: () => fetchAdminAircrafts(),
    staleTime: 5 * 60_000,
  });

  // Note for INT-09: MSW supports `q=''` to list all airports; verify backend allows empty `q` or switch to autocomplete.
  const airportsQuery = useQuery({
    queryKey: adminFlightsQueryKeys.airports(),
    queryFn: ({ signal }) => searchAirports('', signal),
    staleTime: 5 * 60_000,
  });

  const airportTimeZonesByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const airport of airportsQuery.data ?? []) {
      map.set(airport.codeIata.toUpperCase(), airport.timezone);
    }
    return map;
  }, [airportsQuery.data]);

  const createMutation = useMutation({
    mutationFn: createAdminFlightSchedule,
    onSuccess: (createdFlights, variables) => {
      clearFlightDraft();
      setCreateSubmitError(null);
      setIsCreateOpen(false);
      setPage(0);
      void queryClient.invalidateQueries({ queryKey: adminFlightsQueryKeys.all });
      setToast({
        variant: 'success',
        title: t('flights.toast.created', { flightNumber: variables.flightNumber }),
        description: t('flights.toast.createdDescription', { count: createdFlights.length }),
      });
    },
    onError: (error) => {
      if (error instanceof AdminApiError && error.serverMessage) {
        setCreateSubmitError(error.serverMessage);
      } else {
        setCreateSubmitError(t('flights.createModal.saveError'));
      }
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateFlightStatusRequest }) =>
      updateAdminFlightStatus(id, payload),
    onSuccess: (result) => {
      setStatusSubmitError(null);
      setSelectedFlight(null);
      if (result.suggestIropsNotification) {
        setDismissedIropsKey(null);
        setLocalIropsSuggestion({
          flightId: result.flightId,
          flightNumber: result.flightNumber,
          status: result.status,
          delayMinutes: result.delayMinutes,
          affectedPassengersCount: result.affectedTicketedPassengersCount,
        });
      } else {
        setLocalIropsSuggestion((prev) => (prev?.flightId === result.flightId ? null : prev));
      }
      void queryClient.invalidateQueries({ queryKey: adminFlightsQueryKeys.all });
      setToast({
        variant: result.suggestIropsNotification ? 'warning' : 'success',
        title: t('flights.toast.statusUpdated', { flightNumber: result.flightNumber }),
        description: result.suggestIropsNotification
          ? t('flights.toast.statusUpdatedIrops', {
              count: result.affectedTicketedPassengersCount,
            })
          : t('flights.toast.statusUpdatedDescription', {
              status: t(`flights.status.${result.status}`),
            }),
      });
    },
    onError: (error) => {
      if (error instanceof AdminApiError && error.serverMessage) {
        setStatusSubmitError(error.serverMessage);
      } else {
        setStatusSubmitError(t('flights.statusModal.saveError'));
      }
    },
  });

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const items = flightsQuery.data?.items ?? [];
  const pagination = flightsQuery.data?.pagination;
  const maxPage = pagination && pagination.totalPages > 0 ? pagination.totalPages - 1 : 0;
  const displayedPage = pagination ? Math.min(pagination.page, maxPage) : page;
  const hasActiveFilter = statusFilter !== 'all';
  const rawIrops = flightsQuery.data?.iropsSuggestion ?? localIropsSuggestion;
  const iropsKey = rawIrops
    ? `${rawIrops.flightId ?? ''}:${rawIrops.status ?? ''}:${rawIrops.delayMinutes ?? 0}`
    : null;
  const irops = rawIrops && iropsKey !== dismissedIropsKey ? rawIrops : null;
  const catalogFailed = airlinesQuery.isError || aircraftsQuery.isError || airportsQuery.isError;
  const isCatalogLoading =
    airlinesQuery.isLoading || aircraftsQuery.isLoading || airportsQuery.isLoading;

  const openCreateModal = () => {
    setCreateSubmitError(null);
    createMutation.reset();
    setIsCreateOpen(true);
  };

  const openStatusModal = (flight: AdminFlightItem) => {
    setStatusSubmitError(null);
    updateStatusMutation.reset();
    setSelectedFlight(flight);
  };

  const handleCreateSubmit = (payload: CreateFlightScheduleRequest) => {
    setCreateSubmitError(null);
    createMutation.mutate(payload);
  };

  const handleStatusSubmit = (id: number, payload: UpdateFlightStatusRequest) => {
    setStatusSubmitError(null);
    updateStatusMutation.mutate({ id, payload });
  };

  const handleIropsNotifyClick = (suggestion: AdminIropsSuggestion) => {
    setToast({
      variant: 'info',
      title: t('flights.iropsBanner.toastTitle', {
        flightNumber: suggestion.flightNumber ?? '',
      }),
      description: t('flights.iropsBanner.toastDescription', {
        count: suggestion.affectedPassengersCount ?? 0,
      }),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header matching ADM-07 Figma 14:156 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold tracking-tight text-text-primary">
            {t('flights.title')}
          </h1>
          <p className="text-body text-text-secondary">{t('flights.description')}</p>
        </div>
        <Button type="button" variant="accent" onClick={openCreateModal} className="shrink-0">
          <Plus className="size-4" aria-hidden="true" />
          {t('flights.createButton')}
        </Button>
      </div>

      {/* IROPS notification suggestion banner */}
      {irops ? (
        <div
          role="status"
          data-testid="irops-suggestion-banner"
          className="flex flex-col gap-3 rounded-lg border border-semantic-warning/50 bg-semantic-warning/15 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0 text-semantic-warning-foreground"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <p className="text-body font-bold text-text-primary">
                {irops.status === 'DELAYED' && (irops.delayMinutes ?? 0) > 0
                  ? t('flights.iropsBanner.titleDelayed', {
                      flightNumber: irops.flightNumber ?? '',
                      delay: irops.delayMinutes ?? 0,
                    })
                  : t('flights.iropsBanner.title', {
                      flightNumber: irops.flightNumber ?? '',
                      status: irops.status ? t(`flights.status.${irops.status}`) : '',
                    })}
              </p>
              <p className="text-small text-text-secondary">
                {t('flights.iropsBanner.description', {
                  count: irops.affectedPassengersCount ?? 0,
                })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => handleIropsNotifyClick(irops)}
              className="shrink-0"
            >
              <Megaphone className="size-4" aria-hidden="true" />
              {t('flights.iropsBanner.action')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t('flights.iropsBanner.dismiss')}
              onClick={() => {
                setDismissedIropsKey(iropsKey);
                if (!flightsQuery.data?.iropsSuggestion) {
                  setLocalIropsSuggestion(null);
                }
              }}
              className="shrink-0 text-text-secondary hover:bg-semantic-warning/20 hover:text-text-primary"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {catalogFailed ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-semantic-danger/40 bg-semantic-danger/10 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-small font-medium text-semantic-danger-foreground">
            {t('flights.catalogLoadError')}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void airlinesQuery.refetch();
              void aircraftsQuery.refetch();
              void airportsQuery.refetch();
            }}
          >
            {t('flights.retry')}
          </Button>
        </div>
      ) : null}

      {/* Filter toolbar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:w-64">
            <Select
              id="flights-status-filter"
              label={t('flights.filters.statusLabel')}
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(0);
              }}
              options={statusFilterOptions}
            />
          </div>
          {pagination ? (
            <p className="text-small font-medium text-text-secondary">
              {t('flights.totalCount', { count: pagination.totalElements })}
            </p>
          ) : null}
        </div>
      </Card>

      {/* Content states */}
      {flightsQuery.isLoading ? (
        <Card className="p-6">
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </Card>
      ) : flightsQuery.isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p role="alert" className="text-body font-semibold text-semantic-danger-foreground">
            {t('flights.loadError')}
          </p>
          <Button type="button" variant="outline" onClick={() => void flightsQuery.refetch()}>
            {t('flights.retry')}
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Plane className="size-8 text-text-muted" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-h3 font-bold text-text-primary">
              {hasActiveFilter ? t('flights.noResultsTitle') : t('flights.emptyTitle')}
            </h2>
            <p className="text-body text-text-secondary">
              {hasActiveFilter ? t('flights.noResultsDescription') : t('flights.emptyDescription')}
            </p>
          </div>
          {hasActiveFilter ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStatusFilter('all');
                setPage(0);
              }}
            >
              {t('flights.clearFilters')}
            </Button>
          ) : (
            <Button type="button" variant="accent" onClick={openCreateModal}>
              <Plus className="size-4" aria-hidden="true" />
              {t('flights.createButton')}
            </Button>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table
              aria-label={t('flights.tableAriaLabel')}
              className="min-w-full divide-y divide-border text-body"
            >
              <thead className="bg-surface-subtle text-left text-caption font-semibold uppercase tracking-wide text-text-secondary">
                <tr>
                  <th className="px-4 py-3">{t('flights.table.flight')}</th>
                  <th className="px-4 py-3">{t('flights.table.routeSchedule')}</th>
                  <th className="px-4 py-3">{t('flights.table.aircraft')}</th>
                  <th className="px-4 py-3">{t('flights.table.seatProgress')}</th>
                  <th className="px-4 py-3">{t('flights.table.status')}</th>
                  <th className="px-4 py-3 text-right">{t('flights.table.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {items.map((flight) => {
                  const originTz =
                    airportTimeZonesByCode.get(flight.origin.toUpperCase()) ?? 'Asia/Ho_Chi_Minh';
                  const destTz =
                    airportTimeZonesByCode.get(flight.destination.toUpperCase()) ??
                    'Asia/Ho_Chi_Minh';
                  let dayBadge: string | null = null;
                  if (flight.departureTimeUtc && flight.arrivalTimeUtc) {
                    try {
                      dayBadge = formatAirportTime(flight.arrivalTimeUtc, destTz, {
                        departureIsoUtc: flight.departureTimeUtc,
                        departureTimeZone: originTz,
                        locale,
                      }).dayBadge;
                    } catch {
                      dayBadge = null;
                    }
                  }
                  const isDeparted = flight.status === 'DEPARTED';

                  return (
                    <tr key={flight.id} className="transition-colors hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 align-top">
                        <div className="font-bold text-brand-primary">{flight.flightNumber}</div>
                        <div className="text-small text-text-secondary">{flight.airlineName}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-text-primary">
                          <span>
                            {flight.origin} → {flight.destination} · {flight.departureTimeLocal}–
                            {flight.arrivalTimeLocal}
                          </span>
                          {dayBadge ? <Badge variant="outline">{dayBadge}</Badge> : null}
                        </div>
                        {flight.schedulePattern ? (
                          <div className="text-small text-text-muted">{flight.schedulePattern}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-text-primary">{flight.aircraftModel}</div>
                        <div className="text-small text-text-muted">
                          {t('flights.seatCount', { count: flight.seatCapacity })}
                        </div>
                      </td>
                      <td className="min-w-[240px] px-4 py-3 align-top">
                        <div className="flex flex-col gap-2">
                          {flight.fareClasses.map((fc) => {
                            const pct =
                              fc.allocatedSeats > 0
                                ? Math.min(
                                    100,
                                    Math.round((fc.bookedSeats / fc.allocatedSeats) * 100),
                                  )
                                : 0;
                            const barColor =
                              pct >= 100
                                ? 'bg-semantic-danger'
                                : pct >= 85
                                  ? 'bg-semantic-warning'
                                  : 'bg-brand-primary';
                            return (
                              <div key={fc.fareClassId} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between gap-2 text-small">
                                  <span className="font-medium text-text-primary">
                                    {fc.fareFamilyName}
                                  </span>
                                  <span className="tabular-nums text-text-secondary">
                                    {fc.bookedSeats}/{fc.allocatedSeats}
                                  </span>
                                </div>
                                <div
                                  role="progressbar"
                                  aria-valuenow={fc.bookedSeats}
                                  aria-valuemin={0}
                                  aria-valuemax={fc.allocatedSeats}
                                  aria-label={t('flights.seatProgressAriaLabel', {
                                    className: fc.fareFamilyName,
                                    booked: fc.bookedSeats,
                                    allocated: fc.allocatedSeats,
                                  })}
                                  className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
                                >
                                  <div
                                    className={cn('h-full rounded-full transition-all', barColor)}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <Badge variant={STATUS_BADGE_VARIANT[flight.status]}>
                          {t(`flights.status.${flight.status}`)}
                          {flight.status === 'DELAYED' && (flight.delayMinutes ?? 0) > 0
                            ? ` (${t('flights.delayBadge', { minutes: flight.delayMinutes ?? 0 })})`
                            : ''}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isDeparted}
                          title={
                            isDeparted
                              ? t('flights.actions.departedLocked', {
                                  flightNumber: flight.flightNumber,
                                })
                              : undefined
                          }
                          aria-label={
                            isDeparted
                              ? t('flights.actions.departedLocked', {
                                  flightNumber: flight.flightNumber,
                                })
                              : t('flights.actions.updateStatusAriaLabel', {
                                  flightNumber: flight.flightNumber,
                                })
                          }
                          onClick={() => openStatusModal(flight)}
                        >
                          {t('flights.actions.updateStatus')}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 ? (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
              <p className="text-small text-text-secondary">
                {t('flights.pagination.summary', {
                  page: displayedPage + 1,
                  totalPages: pagination.totalPages,
                  count: pagination.totalElements,
                })}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={displayedPage <= 0}
                  onClick={() => setPage(Math.max(0, displayedPage - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  {t('flights.pagination.previous')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={displayedPage >= maxPage}
                  onClick={() => setPage(Math.min(maxPage, displayedPage + 1))}
                >
                  {t('flights.pagination.next')}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}

      {isCreateOpen ? (
        <CreateFlightModal
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !createMutation.isPending) {
              setCreateSubmitError(null);
              createMutation.reset();
              setIsCreateOpen(false);
            }
          }}
          airlines={airlinesQuery.data ?? []}
          aircrafts={aircraftsQuery.data ?? []}
          airports={airportsQuery.data ?? []}
          isCatalogLoading={isCatalogLoading}
          isSubmitting={createMutation.isPending}
          submitError={createSubmitError}
          onSubmit={handleCreateSubmit}
        />
      ) : null}

      {selectedFlight ? (
        <UpdateFlightStatusModal
          key={selectedFlight.id}
          flight={selectedFlight}
          departureTimeZone={
            airportTimeZonesByCode.get(selectedFlight.origin.toUpperCase()) ?? 'Asia/Ho_Chi_Minh'
          }
          arrivalTimeZone={
            airportTimeZonesByCode.get(selectedFlight.destination.toUpperCase()) ??
            'Asia/Ho_Chi_Minh'
          }
          onClose={() => {
            setStatusSubmitError(null);
            updateStatusMutation.reset();
            setSelectedFlight(null);
          }}
          isSubmitting={updateStatusMutation.isPending}
          submitError={statusSubmitError}
          onSubmit={handleStatusSubmit}
        />
      ) : null}

      {toast ? (
        <div className="fixed right-4 bottom-4 z-50">
          <Toast
            variant={toast.variant}
            title={toast.title}
            description={toast.description}
            onClose={() => setToast(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
