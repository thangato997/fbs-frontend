import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle } from 'lucide-react';
import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import {
  createUpdateFlightStatusSchema,
  EDITABLE_FLIGHT_STATUS_OPTIONS,
  IROPS_DELAY_THRESHOLD_MINUTES,
  toUpdateFlightStatusFormValues,
  toUpdateFlightStatusPayload,
  type UpdateFlightStatusFormValues,
} from '../flightSchemas';
import type { AdminFlightItem, UpdateFlightStatusRequest } from '../types';

export interface UpdateFlightStatusModalProps {
  flight: AdminFlightItem;
  departureTimeZone?: string;
  arrivalTimeZone?: string;
  onClose: () => void;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (flightId: number, payload: UpdateFlightStatusRequest) => void;
}

const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function UpdateFlightStatusModal({
  flight,
  departureTimeZone = DEFAULT_TIME_ZONE,
  arrivalTimeZone = DEFAULT_TIME_ZONE,
  onClose,
  isSubmitting,
  submitError,
  onSubmit,
}: UpdateFlightStatusModalProps) {
  const { t } = useTranslation('admin');

  const schema = useMemo(
    () =>
      createUpdateFlightStatusSchema(t, {
        departureTimeZone,
        arrivalTimeZone,
      }),
    [t, departureTimeZone, arrivalTimeZone],
  );
  const statusOptions = useMemo(
    () =>
      EDITABLE_FLIGHT_STATUS_OPTIONS.map((value) => ({
        value,
        label: t(`flights.status.${value}`),
      })),
    [t],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateFlightStatusFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toUpdateFlightStatusFormValues(flight),
    mode: 'onTouched',
  });

  const selectedStatus = useWatch({ control, name: 'status' });
  const delayMinutesRaw = useWatch({ control, name: 'delayMinutes' });
  const parsedDelayMinutes = Number(delayMinutesRaw);
  const isIrops =
    selectedStatus === 'CANCELLED' ||
    (selectedStatus === 'DELAYED' &&
      Number.isFinite(parsedDelayMinutes) &&
      parsedDelayMinutes >= IROPS_DELAY_THRESHOLD_MINUTES);

  const handleValidSubmit = (values: UpdateFlightStatusFormValues) => {
    onSubmit(
      flight.id,
      toUpdateFlightStatusPayload(values, {
        departureTimeZone,
        arrivalTimeZone,
      }),
    );
  };

  return (
    <Modal
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSubmitting) {
          onClose();
        }
      }}
      title={t('flights.statusModal.title', { flightNumber: flight.flightNumber })}
      description={t('flights.statusModal.description', {
        origin: flight.origin,
        destination: flight.destination,
      })}
      className="max-w-md"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('flights.statusModal.cancel')}
          </Button>
          <Button
            type="submit"
            form="update-flight-status-form"
            loading={isSubmitting}
            disabled={isSubmitting}
          >
            {isSubmitting ? t('flights.statusModal.saving') : t('flights.statusModal.save')}
          </Button>
        </>
      }
    >
      <form
        id="update-flight-status-form"
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleValidSubmit)(event);
        }}
        className="flex flex-col gap-3"
      >
        {submitError ? (
          <div
            role="alert"
            className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
          >
            {submitError}
          </div>
        ) : null}

        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Select
              id="flight-status-select"
              label={t('flights.statusModal.statusLabel')}
              value={field.value}
              onValueChange={field.onChange}
              options={statusOptions}
            />
          )}
        />

        {selectedStatus === 'DELAYED' ? (
          <>
            <Input
              id="flight-delay-minutes"
              type="number"
              min={1}
              step={1}
              label={t('flights.statusModal.delayMinutes')}
              error={errors.delayMinutes?.message}
              {...register('delayMinutes')}
            />
            <Input
              id="flight-new-departure-time"
              type="datetime-local"
              label={t('flights.statusModal.newDepartureTime')}
              helperText={t('flights.createModal.timezoneHint', { timezone: departureTimeZone })}
              error={errors.newDepartureTime?.message}
              {...register('newDepartureTime')}
            />
            <Input
              id="flight-new-arrival-time"
              type="datetime-local"
              label={t('flights.statusModal.newArrivalTime')}
              helperText={t('flights.createModal.timezoneHint', { timezone: arrivalTimeZone })}
              error={errors.newArrivalTime?.message}
              {...register('newArrivalTime')}
            />
          </>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="flight-status-reason"
            className="text-body font-semibold text-text-primary"
          >
            {t('flights.statusModal.reason')}
          </label>
          <textarea
            id="flight-status-reason"
            rows={2}
            placeholder={t('flights.statusModal.reasonPlaceholder')}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text-primary placeholder:text-text-muted transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
            {...register('reason')}
          />
        </div>

        {isIrops ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-semantic-warning/40 bg-semantic-warning/15 p-3 text-small text-semantic-warning-foreground"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t('flights.statusModal.iropsWarning')}</span>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
