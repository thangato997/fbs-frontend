import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  createAdminFlightSchedule,
  fetchAdminAircrafts,
  fetchAdminAirlines,
  fetchAdminFlights,
  updateAdminFlightStatus,
  type AdminFlightDto,
  type FlightStatus,
} from '@/api/adminFlightsApi';
import { CreateFlightModal } from '@/components/admin/CreateFlightModal';
import { UpdateFlightStatusModal } from '@/components/admin/UpdateFlightStatusModal';

const STATUS_BADGE_MAP: Record<FlightStatus, string> = {
  ON_TIME: 'bg-emerald-100 text-emerald-800',
  DELAYED: 'bg-amber-100 text-amber-800',
  CANCELLED: 'bg-red-100 text-red-800',
  DEPARTED: 'bg-slate-100 text-slate-700',
};

export function AdminFlightsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<FlightStatus | ''>('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedFlight, setSelectedFlight] = useState<AdminFlightDto | null>(null);

  const flightsQuery = useQuery({
    queryKey: ['admin-flights', statusFilter],
    queryFn: () => fetchAdminFlights({ status: statusFilter || undefined, page: 0, size: 20 }),
  });

  const airlinesQuery = useQuery({
    queryKey: ['admin-airlines'],
    queryFn: fetchAdminAirlines,
  });

  const aircraftsQuery = useQuery({
    queryKey: ['admin-aircrafts'],
    queryFn: () => fetchAdminAircrafts(),
  });

  const createMutation = useMutation({
    mutationFn: createAdminFlightSchedule,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-flights'] });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateAdminFlightStatus>[1] }) =>
      updateAdminFlightStatus(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-flights'] });
    },
  });

  const irops = flightsQuery.data?.iropsSuggestion;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('adminFlights.pageTitle')}</h1>
          <p className="text-sm text-slate-600">{t('adminFlights.pageDescription')}</p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          + {t('adminFlights.createFlight')}
        </button>
      </div>

      {irops && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {t('adminFlights.iropsBanner', {
            flightNumber: irops.flightNumber,
            status: t(`adminFlights.status.${irops.status}`),
            delay: irops.delayMinutes,
            count: irops.affectedPassengersCount,
          })}
        </div>
      )}

      <div className="flex items-center gap-3">
        <label className="text-sm font-medium text-slate-700">
          {t('adminFlights.filterStatus')}:
        </label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as FlightStatus | '')}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">{t('adminFlights.allStatuses')}</option>
          <option value="ON_TIME">{t('adminFlights.status.ON_TIME')}</option>
          <option value="DELAYED">{t('adminFlights.status.DELAYED')}</option>
          <option value="CANCELLED">{t('adminFlights.status.CANCELLED')}</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">{t('adminFlights.table.flight')}</th>
              <th className="px-4 py-3">{t('adminFlights.table.route')}</th>
              <th className="px-4 py-3">{t('adminFlights.table.schedule')}</th>
              <th className="px-4 py-3">{t('adminFlights.table.aircraft')}</th>
              <th className="px-4 py-3">{t('adminFlights.table.seatProgress')}</th>
              <th className="px-4 py-3">{t('adminFlights.table.status')}</th>
              <th className="px-4 py-3 text-right">{t('adminFlights.table.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(flightsQuery.data?.items ?? []).map((flight) => (
              <tr key={flight.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {flight.flightNumber}
                  <div className="text-xs font-normal text-slate-500">{flight.airlineName}</div>
                </td>
                <td className="px-4 py-3 font-medium">
                  {flight.origin} → {flight.destination}
                </td>
                <td className="px-4 py-3">
                  <div>
                    {flight.departureTimeLocal} – {flight.arrivalTimeLocal}
                  </div>
                  <div className="text-xs text-slate-500">{flight.schedulePattern}</div>
                </td>
                <td className="px-4 py-3">
                  <div>{flight.aircraftModel}</div>
                  <div className="text-xs text-slate-500">{flight.seatCapacity} ghế</div>
                </td>
                <td className="min-w-[220px] px-4 py-3">
                  <div className="space-y-1.5">
                    {flight.fareClasses.map((fc) => {
                      const pct =
                        fc.allocatedSeats > 0
                          ? Math.min(100, Math.round((fc.bookedSeats / fc.allocatedSeats) * 100))
                          : 0;
                      return (
                        <div key={fc.fareClassId}>
                          <div className="flex justify-between text-xs text-slate-600">
                            <span>{fc.classCode}</span>
                            <span>
                              {fc.bookedSeats}/{fc.allocatedSeats}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-blue-600 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      STATUS_BADGE_MAP[flight.status]
                    }`}
                  >
                    {t(`adminFlights.status.${flight.status}`)}
                    {flight.status === 'DELAYED' && flight.delayMinutes > 0
                      ? ` (+${flight.delayMinutes}p)`
                      : ''}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setSelectedFlight(flight)}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {t('adminFlights.updateStatus')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CreateFlightModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        airlines={airlinesQuery.data ?? []}
        aircrafts={aircraftsQuery.data ?? []}
        isSubmitting={createMutation.isPending}
        onSubmit={async (payload) => {
          await createMutation.mutateAsync(payload);
        }}
      />

      <UpdateFlightStatusModal
        flight={selectedFlight}
        onClose={() => setSelectedFlight(null)}
        isSubmitting={updateStatusMutation.isPending}
        onSubmit={async (id, payload) => {
          await updateStatusMutation.mutateAsync({ id, payload });
        }}
      />
    </div>
  );
}
