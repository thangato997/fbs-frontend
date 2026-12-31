import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Controller, useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import type { Airport } from '@/features/flight';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  CABIN_CLASSES,
  createDefaultFlightFormValues,
  createFlightScheduleFormSchema,
  createUniqueAllocationRow,
  FLIGHT_NUMBER_MAX_LENGTH,
  loadFlightDraft,
  saveFlightDraft,
  sumAllocatedSeats,
  toCreateFlightPayload,
  WEEKDAY_VALUES,
  type CreateFlightFormValues,
} from '../flightSchemas';
import type { AdminAircraftItem, AdminAirlineItem, CreateFlightScheduleRequest } from '../types';

export interface CreateFlightModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  airlines: AdminAirlineItem[];
  aircrafts: AdminAircraftItem[];
  airports: Airport[];
  isCatalogLoading: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (payload: CreateFlightScheduleRequest) => void;
}

const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function CreateFlightModal({
  open,
  onOpenChange,
  airlines,
  aircrafts,
  airports,
  isCatalogLoading,
  isSubmitting,
  submitError,
  onSubmit,
}: CreateFlightModalProps) {
  const { t } = useTranslation('admin');

  const initialDefaults = useMemo<CreateFlightFormValues>(() => {
    const firstAirlineId = airlines[0]?.id ? String(airlines[0].id) : '';
    const firstAircraft = aircrafts.find((ac) => String(ac.airlineId) === firstAirlineId);
    const depAirportId = airports[0]?.id ? String(airports[0].id) : '';
    const arrAirportId = airports[1]?.id ? String(airports[1].id) : '';

    const base = createDefaultFlightFormValues({
      airlineId: firstAirlineId,
      aircraftId: firstAircraft ? String(firstAircraft.id) : '',
      departureAirportId: depAirportId,
      arrivalAirportId: arrAirportId,
    });

    const draft = loadFlightDraft();
    if (!draft) {
      return base;
    }

    return {
      ...base,
      ...draft,
      airlineId: draft.airlineId || base.airlineId,
      aircraftId: draft.aircraftId || base.aircraftId,
      departureAirportId: draft.departureAirportId || base.departureAirportId,
      arrivalAirportId: draft.arrivalAirportId || base.arrivalAirportId,
      fareClassAllocations:
        Array.isArray(draft.fareClassAllocations) && draft.fareClassAllocations.length > 0
          ? draft.fareClassAllocations
          : base.fareClassAllocations,
      recurrenceDays: Array.isArray(draft.recurrenceDays)
        ? draft.recurrenceDays
        : base.recurrenceDays,
    };
  }, [airlines, aircrafts, airports]);

  const resolver = useMemo<Resolver<CreateFlightFormValues>>(
    () => (values, context, options) => {
      const aircraft = aircrafts.find(
        (ac) => String(ac.id) === values.aircraftId && String(ac.airlineId) === values.airlineId,
      );
      const depAirport = airports.find((ap) => String(ap.id) === values.departureAirportId);
      const arrAirport = airports.find((ap) => String(ap.id) === values.arrivalAirportId);
      const schema = createFlightScheduleFormSchema(t, {
        aircraftCapacity: aircraft?.seatCapacity ?? 0,
        departureTimeZone: depAirport?.timezone ?? DEFAULT_TIME_ZONE,
        arrivalTimeZone: arrAirport?.timezone ?? DEFAULT_TIME_ZONE,
      });
      return zodResolver(schema)(values, context, options);
    },
    [aircrafts, airports, t],
  );

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<CreateFlightFormValues>({
    resolver,
    defaultValues: initialDefaults,
    mode: 'onTouched',
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'fareClassAllocations',
  });

  const selectedAirlineId = useWatch({ control, name: 'airlineId' });
  const selectedAircraftId = useWatch({ control, name: 'aircraftId' });
  const selectedDepAirportId = useWatch({ control, name: 'departureAirportId' });
  const selectedArrAirportId = useWatch({ control, name: 'arrivalAirportId' });
  const recurrenceDays = useWatch({ control, name: 'recurrenceDays' });
  const watchedAllocations = useWatch({ control, name: 'fareClassAllocations' });
  const allValues = useWatch({ control });

  const filteredAircrafts = useMemo(
    () => aircrafts.filter((ac) => String(ac.airlineId) === selectedAirlineId),
    [aircrafts, selectedAirlineId],
  );

  const selectedAircraft = useMemo(
    () => filteredAircrafts.find((ac) => String(ac.id) === selectedAircraftId) ?? null,
    [filteredAircrafts, selectedAircraftId],
  );

  const departureAirport = useMemo(
    () => airports.find((ap) => String(ap.id) === selectedDepAirportId) ?? null,
    [airports, selectedDepAirportId],
  );

  const arrivalAirport = useMemo(
    () => airports.find((ap) => String(ap.id) === selectedArrAirportId) ?? null,
    [airports, selectedArrAirportId],
  );

  const departureTimeZone = departureAirport?.timezone ?? DEFAULT_TIME_ZONE;
  const arrivalTimeZone = arrivalAirport?.timezone ?? DEFAULT_TIME_ZONE;
  const aircraftCapacity = selectedAircraft?.seatCapacity ?? 0;

  useEffect(() => {
    if (!selectedAirlineId && airlines[0]) {
      setValue('airlineId', String(airlines[0].id));
    }
  }, [airlines, selectedAirlineId, setValue]);

  useEffect(() => {
    if (!selectedAirlineId) {
      return;
    }
    const stillValid = filteredAircrafts.some((ac) => String(ac.id) === selectedAircraftId);
    if (!stillValid) {
      setValue('aircraftId', filteredAircrafts[0] ? String(filteredAircrafts[0].id) : '');
    }
  }, [filteredAircrafts, selectedAircraftId, selectedAirlineId, setValue]);

  useEffect(() => {
    if (!selectedDepAirportId && airports[0]) {
      setValue('departureAirportId', String(airports[0].id));
    }
    if (!selectedArrAirportId && airports[1]) {
      setValue('arrivalAirportId', String(airports[1].id));
    }
  }, [airports, selectedArrAirportId, selectedDepAirportId, setValue]);

  useEffect(() => {
    if (!open || !isDirty) {
      return;
    }
    saveFlightDraft(allValues as CreateFlightFormValues);
  }, [allValues, isDirty, open]);

  useEffect(() => {
    if (!open || !isDirty) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, open]);

  const airlineOptions = useMemo(
    () =>
      airlines.map((airline) => ({
        value: String(airline.id),
        label: `${airline.codeIata} — ${airline.name}`,
      })),
    [airlines],
  );

  const aircraftOptions = useMemo(
    () =>
      filteredAircrafts.map((ac) => ({
        value: String(ac.id),
        label: `${ac.modelName} (${t('flights.seatCount', { count: ac.seatCapacity })})`,
      })),
    [filteredAircrafts, t],
  );

  const airportOptions = useMemo(
    () =>
      airports.map((ap) => ({
        value: String(ap.id),
        label: `${ap.displayLabel} — ${ap.timezoneLabel ?? ap.timezone}`,
      })),
    [airports],
  );

  const cabinOptions = useMemo(
    () =>
      CABIN_CLASSES.map((cabin) => ({
        value: cabin,
        label: t(`flights.cabinClasses.${cabin}`),
      })),
    [t],
  );

  const totalAllocatedSeats = sumAllocatedSeats(watchedAllocations ?? []);
  const isOverCapacity = aircraftCapacity > 0 && totalAllocatedSeats > aircraftCapacity;
  const hasNoValidAircraft = !isCatalogLoading && aircraftCapacity <= 0;
  const isSaveDisabled = isSubmitting || isCatalogLoading || isOverCapacity || hasNoValidAircraft;

  const toggleDay = (day: number) => {
    const current = recurrenceDays ?? [];
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day].sort((a, b) => a - b);
    setValue('recurrenceDays', next, { shouldDirty: true, shouldValidate: true });
  };

  const handleValidSubmit = (values: CreateFlightFormValues) => {
    if (isOverCapacity || hasNoValidAircraft) {
      return;
    }
    const payload = toCreateFlightPayload(values, {
      departureTimeZone,
      arrivalTimeZone,
    });
    onSubmit(payload);
  };

  const allocationsArrayError =
    typeof errors.fareClassAllocations?.message === 'string'
      ? errors.fareClassAllocations.message
      : undefined;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('flights.createModal.title')}
      description={t('flights.createModal.description')}
      className="max-w-3xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            {t('flights.createModal.cancel')}
          </Button>
          <Button
            type="submit"
            form="create-flight-form"
            loading={isSubmitting}
            disabled={isSaveDisabled}
          >
            {isSubmitting ? t('flights.createModal.saving') : t('flights.createModal.save')}
          </Button>
        </>
      }
    >
      <form
        id="create-flight-form"
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleValidSubmit)(event);
        }}
        className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1"
      >
        {submitError ? (
          <div
            role="alert"
            className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
          >
            {submitError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            id="flight-number"
            label={t('flights.createModal.flightNumber')}
            placeholder={t('flights.createModal.flightNumberPlaceholder')}
            maxLength={FLIGHT_NUMBER_MAX_LENGTH}
            error={errors.flightNumber?.message}
            autoComplete="off"
            {...register('flightNumber')}
          />

          <Controller
            control={control}
            name="airlineId"
            render={({ field }) => (
              <Select
                id="flight-airline"
                label={t('flights.createModal.airline')}
                value={field.value}
                onValueChange={(nextAirlineId) => {
                  field.onChange(nextAirlineId);
                  const nextAircraft = aircrafts.find(
                    (ac) => String(ac.airlineId) === nextAirlineId,
                  );
                  setValue('aircraftId', nextAircraft ? String(nextAircraft.id) : '', {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }}
                options={airlineOptions}
                disabled={isCatalogLoading || airlineOptions.length === 0}
                error={errors.airlineId?.message}
              />
            )}
          />

          <div className="flex flex-col gap-1">
            <Controller
              control={control}
              name="aircraftId"
              render={({ field }) => (
                <Select
                  id="flight-aircraft"
                  label={t('flights.createModal.aircraft')}
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                  }}
                  options={aircraftOptions}
                  disabled={isCatalogLoading || aircraftOptions.length === 0}
                  error={
                    !isCatalogLoading && filteredAircrafts.length === 0
                      ? t('flights.createModal.noAircraftForAirline')
                      : errors.aircraftId?.message
                  }
                />
              )}
            />
            {selectedAircraft ? (
              <p className="text-small text-text-muted">
                {t('flights.createModal.capacityHint', {
                  capacity: selectedAircraft.seatCapacity,
                })}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Input
              id="flight-dep-terminal"
              label={t('flights.createModal.departureTerminal')}
              placeholder="T1"
              {...register('departureTerminal')}
            />
            <Input
              id="flight-arr-terminal"
              label={t('flights.createModal.arrivalTerminal')}
              placeholder="T1"
              {...register('arrivalTerminal')}
            />
          </div>

          <Controller
            control={control}
            name="departureAirportId"
            render={({ field }) => (
              <Select
                id="flight-departure-airport"
                label={t('flights.createModal.departureAirport')}
                value={field.value}
                onValueChange={field.onChange}
                options={airportOptions}
                disabled={isCatalogLoading || airportOptions.length === 0}
                error={errors.departureAirportId?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="arrivalAirportId"
            render={({ field }) => (
              <Select
                id="flight-arrival-airport"
                label={t('flights.createModal.arrivalAirport')}
                value={field.value}
                onValueChange={field.onChange}
                options={airportOptions}
                disabled={isCatalogLoading || airportOptions.length === 0}
                error={errors.arrivalAirportId?.message}
              />
            )}
          />

          <Input
            id="flight-departure-time"
            type="datetime-local"
            label={t('flights.createModal.departureTime')}
            helperText={t('flights.createModal.timezoneHint', { timezone: departureTimeZone })}
            error={errors.departureTime?.message}
            {...register('departureTime')}
          />

          <Input
            id="flight-arrival-time"
            type="datetime-local"
            label={t('flights.createModal.arrivalTime')}
            helperText={t('flights.createModal.timezoneHint', { timezone: arrivalTimeZone })}
            error={errors.arrivalTime?.message}
            {...register('arrivalTime')}
          />
        </div>

        <fieldset className="flex flex-col gap-2 rounded-md border border-border bg-surface-subtle/50 p-3">
          <legend className="px-1 text-body font-semibold text-text-primary">
            {t('flights.createModal.recurrenceDays')}
          </legend>
          <p className="text-small text-text-muted">{t('flights.createModal.recurrenceHint')}</p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_VALUES.map((day) => {
              const active = (recurrenceDays ?? []).includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    'rounded-md border px-3 py-1.5 text-small font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-brand-primary bg-brand-primary text-white'
                      : 'border-border bg-surface text-text-secondary hover:bg-surface-subtle',
                  )}
                >
                  {t(`flights.weekdays.${day}`)}
                </button>
              );
            })}
          </div>
          {(recurrenceDays ?? []).length > 0 ? (
            <div className="mt-1 max-w-xs">
              <Input
                id="flight-recurrence-end-date"
                type="date"
                label={t('flights.createModal.recurrenceEndDate')}
                error={errors.recurrenceEndDate?.message}
                {...register('recurrenceEndDate')}
              />
            </div>
          ) : null}
        </fieldset>

        <div className="flex flex-col gap-3 rounded-md border border-border p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-body font-bold text-text-primary">
              {t('flights.createModal.allocationsTitle')}
            </h3>
            <span
              data-testid="allocated-seats-summary"
              className={cn(
                'text-small font-bold',
                isOverCapacity
                  ? 'text-semantic-danger-foreground'
                  : 'text-semantic-success-foreground',
              )}
            >
              {t('flights.createModal.allocatedTotal', {
                allocated: totalAllocatedSeats,
                capacity: aircraftCapacity,
              })}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {fields.map((fieldItem, index) => {
              const rowErrors = errors.fareClassAllocations?.[index];
              const watchedRow = watchedAllocations?.[index];
              const rowAllIn =
                (Number(watchedRow?.baseFare) || 0) +
                (Number(watchedRow?.taxAmount) || 0) +
                (Number(watchedRow?.surcharge) || 0);
              return (
                <div
                  key={fieldItem.id}
                  className="grid grid-cols-1 gap-2 rounded-md border border-border bg-surface-subtle/40 p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <Controller
                      control={control}
                      name={`fareClassAllocations.${index}.cabinClass`}
                      render={({ field }) => (
                        <Select
                          id={`alloc-cabin-${index}`}
                          label={t('flights.createModal.cabinClass')}
                          value={field.value}
                          onValueChange={field.onChange}
                          options={cabinOptions}
                        />
                      )}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <Input
                      id={`alloc-code-${index}`}
                      label={t('flights.createModal.classCode')}
                      error={rowErrors?.classCode?.message}
                      {...register(`fareClassAllocations.${index}.classCode`)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      id={`alloc-family-${index}`}
                      label={t('flights.createModal.fareFamilyName')}
                      error={rowErrors?.fareFamilyName?.message}
                      {...register(`fareClassAllocations.${index}.fareFamilyName`)}
                    />
                  </div>
                  <div className="flex items-end justify-end sm:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length <= 1}
                      onClick={() => remove(index)}
                      aria-label={t('flights.createModal.removeAllocation', { index: index + 1 })}
                      className="text-semantic-danger-foreground hover:bg-semantic-danger/10"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="sm:col-span-3">
                    <Input
                      id={`alloc-base-fare-${index}`}
                      type="number"
                      min={0}
                      label={t('flights.createModal.baseFare')}
                      error={rowErrors?.baseFare?.message}
                      {...register(`fareClassAllocations.${index}.baseFare`)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      id={`alloc-tax-${index}`}
                      type="number"
                      min={0}
                      label={t('flights.createModal.taxAmount')}
                      error={rowErrors?.taxAmount?.message}
                      {...register(`fareClassAllocations.${index}.taxAmount`)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      id={`alloc-surcharge-${index}`}
                      type="number"
                      min={0}
                      label={t('flights.createModal.surcharge')}
                      error={rowErrors?.surcharge?.message}
                      {...register(`fareClassAllocations.${index}.surcharge`)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      id={`alloc-seats-${index}`}
                      type="number"
                      min={1}
                      step={1}
                      label={t('flights.createModal.seatsCapacity')}
                      error={rowErrors?.seatsCapacity?.message}
                      className={cn(
                        isOverCapacity &&
                          'border-semantic-danger text-semantic-danger-foreground focus-visible:border-semantic-danger focus-visible:ring-semantic-danger',
                      )}
                      {...register(`fareClassAllocations.${index}.seatsCapacity`)}
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <p className="text-right text-small font-medium text-text-secondary tabular-nums">
                      {t('flights.createModal.allInPreview', {
                        amount: formatVnd(rowAllIn),
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-start">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const existingCodes = (watchedAllocations ?? []).map((row) => row.classCode);
                append(createUniqueAllocationRow(existingCodes, 'ECONOMY'));
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('flights.createModal.addAllocation')}
            </Button>
          </div>

          {isOverCapacity ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-semantic-danger/40 bg-semantic-danger/10 p-3 text-small font-semibold text-semantic-danger-foreground"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {t('flights.createModal.capacityExceededWarning', {
                  allocated: totalAllocatedSeats,
                  capacity: aircraftCapacity,
                })}
              </span>
            </div>
          ) : allocationsArrayError ? (
            <div
              role="alert"
              className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 p-3 text-small font-semibold text-semantic-danger-foreground"
            >
              {allocationsArrayError}
            </div>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
