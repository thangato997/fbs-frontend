import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AdminFlightDto,
  FlightStatus,
  UpdateFlightStatusPayload,
} from '@/api/adminFlightsApi';

interface UpdateFlightStatusModalProps {
  flight: AdminFlightDto | null;
  onClose: () => void;
  isSubmitting: boolean;
  onSubmit: (flightId: number, payload: UpdateFlightStatusPayload) => Promise<void>;
}

export function UpdateFlightStatusModal({
  flight,
  onClose,
  isSubmitting,
  onSubmit,
}: UpdateFlightStatusModalProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<FlightStatus>(flight?.status ?? 'ON_TIME');
  const [delayMinutes, setDelayMinutes] = useState<number>(flight?.delayMinutes || 60);
  const [reason, setReason] = useState('');

  if (!flight) return null;

  const isIrops = status === 'CANCELLED' || (status === 'DELAYED' && delayMinutes >= 240);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(flight.id, {
      status,
      delayMinutes: status === 'DELAYED' ? delayMinutes : 0,
      reason: reason.trim() || null,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">
          {t('adminFlights.statusModal.title', { flightNumber: flight.flightNumber })}
        </h2>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t('adminFlights.statusModal.statusLabel')}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as FlightStatus)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ON_TIME">{t('adminFlights.status.ON_TIME')}</option>
              <option value="DELAYED">{t('adminFlights.status.DELAYED')}</option>
              <option value="CANCELLED">{t('adminFlights.status.CANCELLED')}</option>
            </select>
          </div>

          {status === 'DELAYED' && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.statusModal.delayMinutes')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t('adminFlights.statusModal.reason')}
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {isIrops && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              {t('adminFlights.statusModal.iropsWarning')}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('adminFlights.statusModal.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              {t('adminFlights.statusModal.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
