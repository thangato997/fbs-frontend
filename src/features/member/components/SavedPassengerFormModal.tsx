import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { normalizeDocumentNumber, normalizeIataName, normalizeIataNameLive } from '@/lib/format';
import { getNationalityOptions } from '@/lib/nationalities';
import { addCalendarMonths } from '@/lib/passengerRules';
import type { SavePassengerRequest } from '../api';
import {
  createSavedPassengerSchema,
  derivePassengerType,
  DOCUMENT_TYPES,
  EMPTY_SAVED_PASSENGER_FORM,
  getTodayIsoDate,
  PASSENGER_GENDERS,
  PASSENGER_TITLE_OPTIONS,
  type SavedPassengerFormValues,
} from '../schemas';

export interface SavedPassengerFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: SavePassengerRequest) => void;
  isSubmitting: boolean;
  submitError: string | null;
}

export function SavedPassengerFormModal({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
  submitError,
}: SavedPassengerFormModalProps) {
  const { t, i18n } = useTranslation('member');
  const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';

  const schema = useMemo(() => createSavedPassengerSchema(t), [t]);
  const nationalityOptions = useMemo(() => getNationalityOptions(locale), [locale]);

  const titleOptions = useMemo(
    () => PASSENGER_TITLE_OPTIONS.map((value) => ({ value, label: value })),
    [],
  );
  const genderOptions = useMemo(
    () => PASSENGER_GENDERS.map((value) => ({ value, label: t(`passengerForm.genders.${value}`) })),
    [t],
  );
  const documentTypeOptions = useMemo(
    () =>
      DOCUMENT_TYPES.map((value) => ({ value, label: t(`passengerForm.documentTypes.${value}`) })),
    [t],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SavedPassengerFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: EMPTY_SAVED_PASSENGER_FORM,
  });

  useEffect(() => {
    if (open) {
      reset(EMPTY_SAVED_PASSENGER_FORM);
    }
  }, [open, reset]);

  const dob = useWatch({ control, name: 'dob', defaultValue: '' });
  const derivedType = derivePassengerType(dob);
  const todayIso = getTodayIsoDate();
  const minPassportExpiry = addCalendarMonths(todayIso, 6) ?? undefined;

  const handleFormSubmit = (values: SavedPassengerFormValues) => {
    onSubmit({
      title: values.title,
      lastName: normalizeIataName(values.lastName),
      firstName: normalizeIataName(values.firstName),
      gender: values.gender,
      dob: values.dob,
      nationality: values.nationality.trim().toUpperCase(),
      documentType: values.documentType,
      documentNumber: normalizeDocumentNumber(values.documentNumber) || null,
      passportExpiry: values.passportExpiry || null,
      loyaltyCardNumber: values.loyaltyCardNumber.trim().toUpperCase() || null,
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('passengerForm.title')}
      description={t('passengerForm.description')}
      className="max-w-2xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            {t('passengerForm.cancel')}
          </Button>
          <Button
            type="submit"
            form="saved-passenger-form"
            loading={isSubmitting}
            disabled={isSubmitting}
          >
            {isSubmitting ? t('passengerForm.saving') : t('passengerForm.submit')}
          </Button>
        </>
      }
    >
      <form
        id="saved-passenger-form"
        noValidate
        onSubmit={handleSubmit(handleFormSubmit)}
        className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1"
      >
        {submitError ? (
          <div
            role="alert"
            className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
          >
            {submitError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <Controller
            control={control}
            name="title"
            render={({ field, fieldState }) => (
              <Select
                id="saved-passenger-title"
                label={t('passengerForm.titleLabel')}
                placeholder={t('passengerForm.titlePlaceholder')}
                value={field.value}
                onValueChange={field.onChange}
                options={titleOptions}
                error={fieldState.error?.message}
                className="sm:col-span-2"
              />
            )}
          />
          <Controller
            control={control}
            name="gender"
            render={({ field, fieldState }) => (
              <Select
                id="saved-passenger-gender"
                label={t('passengerForm.genderLabel')}
                placeholder={t('passengerForm.genderPlaceholder')}
                value={field.value}
                onValueChange={field.onChange}
                options={genderOptions}
                error={fieldState.error?.message}
                className="sm:col-span-2"
              />
            )}
          />
          <Controller
            control={control}
            name="nationality"
            render={({ field, fieldState }) => (
              <Select
                id="saved-passenger-nationality"
                label={t('passengerForm.nationalityLabel')}
                placeholder={t('passengerForm.nationalityPlaceholder')}
                value={field.value}
                onValueChange={field.onChange}
                options={nationalityOptions}
                error={fieldState.error?.message}
                className="sm:col-span-2"
              />
            )}
          />

          <Controller
            control={control}
            name="lastName"
            render={({ field, fieldState }) => (
              <div className="sm:col-span-3">
                <Input
                  id="saved-passenger-last-name"
                  ref={field.ref}
                  name={field.name}
                  value={field.value}
                  label={t('passengerForm.lastNameLabel')}
                  placeholder={t('passengerForm.lastNamePlaceholder')}
                  helperText={t('passengerForm.nameHelper')}
                  error={fieldState.error?.message}
                  autoComplete="off"
                  onChange={(event) => field.onChange(normalizeIataNameLive(event.target.value))}
                  onBlur={() => {
                    const normalized = normalizeIataName(field.value);
                    if (normalized !== field.value) {
                      field.onChange(normalized);
                    }
                    field.onBlur();
                  }}
                />
              </div>
            )}
          />
          <Controller
            control={control}
            name="firstName"
            render={({ field, fieldState }) => (
              <div className="sm:col-span-3">
                <Input
                  id="saved-passenger-first-name"
                  ref={field.ref}
                  name={field.name}
                  value={field.value}
                  label={t('passengerForm.firstNameLabel')}
                  placeholder={t('passengerForm.firstNamePlaceholder')}
                  error={fieldState.error?.message}
                  autoComplete="off"
                  onChange={(event) => field.onChange(normalizeIataNameLive(event.target.value))}
                  onBlur={() => {
                    const normalized = normalizeIataName(field.value);
                    if (normalized !== field.value) {
                      field.onChange(normalized);
                    }
                    field.onBlur();
                  }}
                />
              </div>
            )}
          />

          <Controller
            control={control}
            name="dob"
            render={({ field, fieldState }) => (
              <div className="flex flex-col gap-1.5 sm:col-span-3">
                <DatePicker
                  id="saved-passenger-dob"
                  label={t('passengerForm.dobLabel')}
                  value={field.value}
                  onChange={field.onChange}
                  maxDate={todayIso}
                  error={fieldState.error?.message}
                />
                {derivedType ? (
                  <p className="text-small text-text-muted">
                    {t('passengerForm.derivedTypeLabel', {
                      type: t(`savedPassengers.typeLabels.${derivedType}`),
                    })}
                  </p>
                ) : null}
              </div>
            )}
          />
          <Controller
            control={control}
            name="documentType"
            render={({ field, fieldState }) => (
              <Select
                id="saved-passenger-document-type"
                label={t('passengerForm.documentTypeLabel')}
                value={field.value}
                onValueChange={field.onChange}
                options={documentTypeOptions}
                error={fieldState.error?.message}
                className="sm:col-span-3"
              />
            )}
          />

          <Controller
            control={control}
            name="documentNumber"
            render={({ field, fieldState }) => (
              <div className="sm:col-span-3">
                <Input
                  id="saved-passenger-document-number"
                  ref={field.ref}
                  name={field.name}
                  value={field.value}
                  label={t('passengerForm.documentNumberLabel')}
                  placeholder={t('passengerForm.documentNumberPlaceholder')}
                  helperText={t('passengerForm.documentNumberHelper')}
                  error={fieldState.error?.message}
                  autoComplete="off"
                  onChange={(event) =>
                    field.onChange(normalizeDocumentNumber(event.target.value))
                  }
                  onBlur={field.onBlur}
                />
              </div>
            )}
          />
          <Controller
            control={control}
            name="passportExpiry"
            render={({ field, fieldState }) => (
              <div className="flex flex-col gap-1.5 sm:col-span-3">
                <DatePicker
                  id="saved-passenger-passport-expiry"
                  label={t('passengerForm.passportExpiryLabel')}
                  value={field.value}
                  onChange={field.onChange}
                  minDate={minPassportExpiry}
                  error={fieldState.error?.message}
                />
                <p className="text-small text-text-muted">
                  {t('passengerForm.passportExpiryHelper')}
                </p>
              </div>
            )}
          />

          <div className="sm:col-span-3">
            <Input
              id="saved-passenger-loyalty-card"
              label={t('passengerForm.loyaltyCardLabel')}
              placeholder={t('passengerForm.loyaltyCardPlaceholder')}
              error={errors.loyaltyCardNumber?.message}
              autoComplete="off"
              {...register('loyaltyCardNumber')}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
