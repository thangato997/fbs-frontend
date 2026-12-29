import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AdminAircraftDto,
  AdminAirlineDto,
  CabinClass,
  CreateFlightSchedulePayload,
} from '@/api/adminFlightsApi';

interface AllocationRow {
  cabinClass: CabinClass;
  classCode: string;
  fareFamilyName: string;
  baseFare: number;
  taxAmount: number;
  surcharge: number;
  seatsCapacity: number;
}

interface CreateFlightModalProps {
  isOpen: boolean;
  onClose: () => void;
  airlines: AdminAirlineDto[];
  aircrafts: AdminAircraftDto[];
  isSubmitting: boolean;
  onSubmit: (payload: CreateFlightSchedulePayload) => Promise<void>;
}

const WEEKDAYS = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 7, label: 'CN' },
];

const DEFAULT_AIRPORTS = [
  { id: 1, code: 'SGN', name: 'Tân Sơn Nhất (SGN)' },
  { id: 2, code: 'HAN', name: 'Nội Bài (HAN)' },
  { id: 3, code: 'DAD', name: 'Đà Nẵng (DAD)' },
];

export function CreateFlightModal({
  isOpen,
  onClose,
  airlines,
  aircrafts,
  isSubmitting,
  onSubmit,
}: CreateFlightModalProps) {
  const { t } = useTranslation();

  const [flightNumber, setFlightNumber] = useState('VN 214');
  const [airlineId, setAirlineId] = useState<number>(airlines[0]?.id ?? 1);
  const filteredAircrafts = useMemo(
    () => aircrafts.filter((ac) => ac.airlineId === airlineId),
    [aircrafts, airlineId],
  );
  const [aircraftId, setAircraftId] = useState<number>(filteredAircrafts[0]?.id ?? aircrafts[0]?.id ?? 0);
  const selectedAircraft = useMemo(
    () => filteredAircrafts.find((ac) => ac.id === aircraftId) ?? filteredAircrafts[0],
    [filteredAircrafts, aircraftId],
  );

  const [departureAirportId, setDepartureAirportId] = useState(1);
  const [arrivalAirportId, setArrivalAirportId] = useState(2);
  const [departureTime, setDepartureTime] = useState('2026-12-30T08:00');
  const [arrivalTime, setArrivalTime] = useState('2026-12-30T10:10');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('2027-01-05');

  const [allocations, setAllocations] = useState<AllocationRow[]>([
    {
      cabinClass: 'BUSINESS',
      classCode: 'BUSINESS',
      fareFamilyName: 'Business Flex',
      baseFare: 3500000,
      taxAmount: 250000,
      surcharge: 300000,
      seatsCapacity: 16,
    },
    {
      cabinClass: 'ECONOMY',
      classCode: 'ECO_STANDARD',
      fareFamilyName: 'Eco Standard',
      baseFare: 1450000,
      taxAmount: 150000,
      surcharge: 200000,
      seatsCapacity: 168,
    },
  ]);

  const totalAllocatedSeats = allocations.reduce(
    (sum, row) => sum + (Number.isFinite(row.seatsCapacity) ? row.seatsCapacity : 0),
    0,
  );
  const aircraftCapacity = selectedAircraft?.seatCapacity ?? 0;
  const isOverCapacity = aircraftCapacity > 0 && totalAllocatedSeats > aircraftCapacity;

  if (!isOpen) return null;

  const toggleDay = (day: number) => {
    setRecurrenceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const updateAllocation = (index: number, field: keyof AllocationRow, value: string | number) => {
    setAllocations((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOverCapacity || !selectedAircraft) return;

    await onSubmit({
      flightNumber,
      airlineId,
      aircraftId: selectedAircraft.id,
      departureAirportId,
      arrivalAirportId,
      departureTime: new Date(departureTime).toISOString(),
      arrivalTime: new Date(arrivalTime).toISOString(),
      recurrenceDays: recurrenceDays.length > 0 ? recurrenceDays : undefined,
      recurrenceEndDate: recurrenceDays.length > 0 ? recurrenceEndDate : null,
      fareClassAllocations: allocations,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-flight-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <h2 id="create-flight-modal-title" className="mb-4 text-xl font-semibold text-slate-900">
          {t('adminFlights.createModal.title')}
        </h2>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.createModal.flightNumber')}
              </label>
              <input
                type="text"
                required
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.createModal.airline')}
              </label>
              <select
                value={airlineId}
                onChange={(e) => {
                  const nextAirlineId = Number(e.target.value);
                  setAirlineId(nextAirlineId);
                  const firstAc = aircrafts.find((ac) => ac.airlineId === nextAirlineId);
                  if (firstAc) setAircraftId(firstAc.id);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {airlines.map((al) => (
                  <option key={al.id} value={al.id}>
                    {al.codeIata} — {al.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.createModal.aircraft')}
              </label>
              <select
                value={selectedAircraft?.id ?? ''}
                onChange={(e) => setAircraftId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {filteredAircrafts.map((ac) => (
                  <option key={ac.id} value={ac.id}>
                    {ac.modelName} ({ac.seatCapacity} ghế)
                  </option>
                ))}
              </select>
              {selectedAircraft && (
                <p className="mt-1 text-xs text-slate-500">
                  {t('adminFlights.createModal.capacityHint', {
                    capacity: selectedAircraft.seatCapacity,
                  })}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t('adminFlights.createModal.departureAirport')}
                </label>
                <select
                  value={departureAirportId}
                  onChange={(e) => setDepartureAirportId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  {DEFAULT_AIRPORTS.map((ap) => (
                    <option key={ap.id} value={ap.id}>
                      {ap.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t('adminFlights.createModal.arrivalAirport')}
                </label>
                <select
                  value={arrivalAirportId}
                  onChange={(e) => setArrivalAirportId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  {DEFAULT_AIRPORTS.map((ap) => (
                    <option key={ap.id} value={ap.id}>
                      {ap.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.createModal.departureTime')}
              </label>
              <input
                type="datetime-local"
                required
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t('adminFlights.createModal.arrivalTime')}
              </label>
              <input
                type="datetime-local"
                required
                value={arrivalTime}
                onChange={(e) => setArrivalTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {t('adminFlights.createModal.recurrenceDays')}
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = recurrenceDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-md border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
            {recurrenceDays.length > 0 && (
              <div className="mt-2 max-w-xs">
                <label className="mb-1 block text-xs text-slate-600">
                  {t('adminFlights.createModal.recurrenceEndDate')}
                </label>
                <input
                  type="date"
                  required
                  value={recurrenceEndDate}
                  onChange={(e) => setRecurrenceEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                {t('adminFlights.createModal.allocationsTitle')}
              </h3>
              <span
                className={`text-sm font-semibold ${
                  isOverCapacity ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {t('adminFlights.createModal.allocatedTotal', {
                  allocated: totalAllocatedSeats,
                  capacity: aircraftCapacity,
                })}
              </span>
            </div>

            <div className="space-y-2">
              {allocations.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <select
                    value={row.cabinClass}
                    onChange={(e) => updateAllocation(idx, 'cabinClass', e.target.value)}
                    className="col-span-4 rounded border border-slate-300 px-2 py-1.5 text-sm"
                  >
                    <option value="ECONOMY">ECONOMY</option>
                    <option value="PREMIUM_ECONOMY">PREMIUM_ECONOMY</option>
                    <option value="BUSINESS">BUSINESS</option>
                    <option value="FIRST">FIRST</option>
                  </select>
                  <input
                    type="text"
                    value={row.classCode}
                    onChange={(e) => updateAllocation(idx, 'classCode', e.target.value)}
                    placeholder="Class code"
                    className="col-span-5 rounded border border-slate-300 px-2 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    aria-label={`seatsCapacity-${row.classCode}`}
                    value={row.seatsCapacity}
                    onChange={(e) =>
                      updateAllocation(idx, 'seatsCapacity', Number(e.target.value) || 0)
                    }
                    className={`col-span-3 rounded border px-2 py-1.5 text-sm ${
                      isOverCapacity ? 'border-red-500 text-red-700' : 'border-slate-300'
                    }`}
                  />
                </div>
              ))}
            </div>

            {isOverCapacity && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700"
              >
                {t('adminFlights.createModal.capacityExceededWarning', {
                  allocated: totalAllocatedSeats,
                  capacity: aircraftCapacity,
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('adminFlights.createModal.cancel')}
            </button>
            <button
              type="submit"
              disabled={isOverCapacity || isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {t('adminFlights.createModal.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
