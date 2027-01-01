import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import {
  Controller,
  type Control,
  type UseFormSetValue,
  type UseFormTrigger,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { SavedPassenger } from '@/features/member';
import { normalizeIataName } from '@/lib/format';
import type { PassengerType } from '@/lib/passengerRules';
import { getNationalityOptions } from '../nationalities';
import { getPassengerIdentityKeys } from '../passengerIdentity';
import {
  getPassengerTitleOptions,
  normalizeDocumentNumber,
  normalizeIataNameLive,
  type PassengerFormValues,
  type PassengerInfoFormValues,
} from '../schemas';
import { SavedPassengerQuickSelect } from './SavedPassengerQuickSelect';

type PassengerField = keyof PassengerFormValues;

const EMPTY_SAVED_PASSENGERS: SavedPassenger[] = [];

export interface PassengerCardProps {
  index: number;
  type: PassengerType;
  control: Control<PassengerInfoFormValues>;
  trigger: UseFormTrigger<PassengerInfoFormValues>;
  setValue: UseFormSetValue<PassengerInfoFormValues>;
  allPassengers: PassengerFormValues[];
  isInternational: boolean;
  showSaveToProfile: boolean;
  showQuickSelect: boolean;
  segmentDepartureDates: string[];
  savedPassengers?: SavedPassenger[];
}

function resolveTitleForSlot(
  savedPassenger: SavedPassenger,
  type: PassengerType,
): PassengerFormValues['title'] {
  const allowedTitles = getPassengerTitleOptions(type);
  if (allowedTitles.includes(savedPassenger.title)) {
    return savedPassenger.title;
  }

  const isFemale =
    savedPassenger.gender === 'FEMALE' ||
    savedPassenger.title === 'MISS' ||
    savedPassenger.title === 'MS' ||
    savedPassenger.title === 'MRS';

  if (type === 'ADT') {
    return isFemale ? 'MS' : 'MR';
  }
  return isFemale ? 'MISS' : 'MSTR';
}

function passengerFieldName<F extends PassengerField>(index: number, field: F) {
  return `passengers.${index}.${field}` as const;
}

function isComposingEvent(event: { nativeEvent: Event }): boolean {
  return (
    'isComposing' in event.nativeEvent &&
    Boolean((event.nativeEvent as Event & { isComposing?: boolean }).isComposing)
  );
}

function getTypeLabel(t: TFunction<'booking'>, type: PassengerType): string {
  switch (type) {
    case 'ADT':
      return t('passengerForm.passengerTypes.ADT.label');
    case 'CHD':
      return t('passengerForm.passengerTypes.CHD.label');
    case 'INF':
      return t('passengerForm.passengerTypes.INF.label');
  }
}

export function PassengerCard({
  index,
  type,
  control,
  trigger,
  setValue,
  allPassengers,
  isInternational,
  showSaveToProfile,
  showQuickSelect,
  segmentDepartureDates,
  savedPassengers,
}: PassengerCardProps) {
  const { t, i18n } = useTranslation('booking');
  const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';
  const resolvedSavedPassengers = savedPassengers ?? EMPTY_SAVED_PASSENGERS;
  const nationalityOptions = useMemo(() => {
    const extraCodes = [
      ...allPassengers.map((passenger) => passenger.nationality),
      ...resolvedSavedPassengers.map((passenger) => passenger.nationality),
    ];
    return getNationalityOptions(locale, extraCodes);
  }, [locale, allPassengers, resolvedSavedPassengers]);
  const titleOptions = useMemo(
    () => getPassengerTitleOptions(type).map((value) => ({ value, label: value })),
    [type],
  );
  const typeLabel = getTypeLabel(t, type);

  const usedPassengerKeys = useMemo(() => {
    const keys = new Set<string>();
    allPassengers.forEach((passenger, passengerIndex) => {
      if (passengerIndex === index) return;
      for (const key of getPassengerIdentityKeys(passenger)) {
        keys.add(key);
      }
    });
    return keys;
  }, [allPassengers, index]);

  const accompanyingAdultOptions = useMemo(() => {
    const adults = allPassengers.filter((passenger) => passenger.type === 'ADT');
    const assignedToOtherInfants = new Set(
      allPassengers
        .filter(
          (passenger, passengerIndex) =>
            passengerIndex !== index &&
            passenger.type === 'INF' &&
            Boolean(passenger.accompanyingAdtTempId),
        )
        .map((passenger) => passenger.accompanyingAdtTempId),
    );

    return adults.map((adult, adultIndex) => {
      const name = `${adult.lastName} ${adult.firstName}`.trim().replace(/\s+/g, ' ');
      return {
        value: adult.tempId,
        label: name
          ? t('passengerForm.passengers.adultOptionNamed', {
              name,
              index: adultIndex + 1,
            })
          : t('passengerForm.passengers.adultOption', { index: adultIndex + 1 }),
        disabled: assignedToOtherInfants.has(adult.tempId),
      };
    });
  }, [allPassengers, index, t]);

  const handleSelectSavedPassenger = (savedPassenger: SavedPassenger) => {
    const title = resolveTitleForSlot(savedPassenger, type);
    const documentNumber =
      isInternational && savedPassenger.documentType !== 'PASSPORT'
        ? ''
        : normalizeDocumentNumber(savedPassenger.documentNumber ?? '');

    const updates: Array<[PassengerField, string]> = [
      ['title', title],
      ['lastName', normalizeIataName(savedPassenger.lastName)],
      ['firstName', normalizeIataName(savedPassenger.firstName)],
      ['dob', savedPassenger.dob],
      ['nationality', savedPassenger.nationality.trim().toUpperCase()],
      ['documentNumber', documentNumber],
      ['passportExpiry', savedPassenger.passportExpiry ?? ''],
    ];

    for (const [field, value] of updates) {
      setValue(passengerFieldName(index, field), value, {
        shouldDirty: true,
        shouldTouch: true,
      });
    }
    setValue(passengerFieldName(index, 'saveToProfile'), false, {
      shouldDirty: true,
      shouldTouch: true,
    });
    void trigger(updates.map(([field]) => passengerFieldName(index, field)));
  };

  return (
    <Card className="gap-3 p-4 md:p-5">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
        <CardTitle className="text-headline font-bold">
          {t('passengerForm.passengers.cardTitle', {
            index: index + 1,
            type: typeLabel,
          })}
        </CardTitle>
        {type === 'INF' ? (
          <Badge variant="warning">{t('passengerForm.passengers.infBadge')}</Badge>
        ) : null}
      </CardHeader>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {showQuickSelect ? (
          <SavedPassengerQuickSelect
            id={`passenger-${index}-saved-passenger`}
            passengerType={type}
            segmentDepartureDates={segmentDepartureDates}
            savedPassengers={resolvedSavedPassengers}
            usedPassengerKeys={usedPassengerKeys}
            onSelect={handleSelectSavedPassenger}
          />
        ) : null}

        {/* Title */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'title')}
          render={({ field, fieldState }) => (
            <Select
              id={`passenger-${index}-title`}
              label={t('passengerForm.passengers.titleLabel')}
              placeholder={t('passengerForm.passengers.titlePlaceholder')}
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                void trigger(field.name);
              }}
              options={titleOptions}
              error={fieldState.error?.message}
            />
          )}
        />

        {/* Last name (BR-06) */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'lastName')}
          render={({ field, fieldState }) => (
            <div className="lg:col-span-2">
              <Input
                id={`passenger-${index}-last-name`}
                ref={field.ref}
                name={field.name}
                value={field.value}
                label={t('passengerForm.passengers.lastNameLabel')}
                placeholder={t('passengerForm.passengers.lastNamePlaceholder')}
                helperText={t('passengerForm.passengers.lastNameHelper')}
                error={fieldState.error?.message}
                autoComplete="off"
                onChange={(event) =>
                  field.onChange(
                    isComposingEvent(event)
                      ? event.target.value
                      : normalizeIataNameLive(event.target.value),
                  )
                }
                onCompositionEnd={(event) =>
                  field.onChange(normalizeIataNameLive(event.currentTarget.value))
                }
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

        {/* First & middle name (BR-06) */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'firstName')}
          render={({ field, fieldState }) => (
            <div className="lg:col-span-3">
              <Input
                id={`passenger-${index}-first-name`}
                ref={field.ref}
                name={field.name}
                value={field.value}
                label={t('passengerForm.passengers.firstNameLabel')}
                placeholder={t('passengerForm.passengers.firstNamePlaceholder')}
                helperText={t('passengerForm.passengers.firstNameHelper')}
                error={fieldState.error?.message}
                autoComplete="off"
                onChange={(event) =>
                  field.onChange(
                    isComposingEvent(event)
                      ? event.target.value
                      : normalizeIataNameLive(event.target.value),
                  )
                }
                onCompositionEnd={(event) =>
                  field.onChange(normalizeIataNameLive(event.currentTarget.value))
                }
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

        {/* DOB (BR-01) */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'dob')}
          render={({ field, fieldState }) => (
            <DatePicker
              id={`passenger-${index}-dob`}
              label={t('passengerForm.passengers.dobLabel')}
              value={field.value}
              key={`${index}-${field.value}`}
              dobMode
              onChange={(value) => {
                field.onChange(value);
                void trigger(field.name);
              }}
              error={fieldState.error?.message}
              className="lg:col-span-2"
            />
          )}
        />

        {/* Nationality */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'nationality')}
          render={({ field, fieldState }) => (
            <Select
              id={`passenger-${index}-nationality`}
              label={t('passengerForm.passengers.nationalityLabel')}
              placeholder={t('passengerForm.passengers.nationalityPlaceholder')}
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                void trigger(field.name);
              }}
              options={nationalityOptions}
              error={fieldState.error?.message}
              className="lg:col-span-2"
            />
          )}
        />

        {/* Document number (CCCD / Passport) */}
        <Controller
          control={control}
          name={passengerFieldName(index, 'documentNumber')}
          render={({ field, fieldState }) => (
            <div className="lg:col-span-2">
              <Input
                id={`passenger-${index}-document-number`}
                ref={field.ref}
                name={field.name}
                value={field.value}
                label={
                  isInternational
                    ? t('passengerForm.passengers.documentNumberLabelIntl')
                    : t('passengerForm.passengers.documentNumberLabelDomestic')
                }
                helperText={
                  isInternational
                    ? t('passengerForm.passengers.documentNumberHelperIntl')
                    : t('passengerForm.passengers.documentNumberHelperDomestic')
                }
                error={fieldState.error?.message}
                autoComplete="off"
                onChange={(event) =>
                  field.onChange(
                    isComposingEvent(event)
                      ? event.target.value
                      : normalizeDocumentNumber(event.target.value),
                  )
                }
                onCompositionEnd={(event) =>
                  field.onChange(normalizeDocumentNumber(event.currentTarget.value))
                }
                onBlur={() => {
                  const normalized = normalizeDocumentNumber(field.value);
                  if (normalized !== field.value) {
                    field.onChange(normalized);
                  }
                  field.onBlur();
                }}
              />
            </div>
          )}
        />

        {/* Passport expiry (international only, BR-07) */}
        {isInternational ? (
          <Controller
            control={control}
            name={passengerFieldName(index, 'passportExpiry')}
            render={({ field, fieldState }) => (
              <div className="flex flex-col gap-1.5 lg:col-span-3">
                <DatePicker
                  id={`passenger-${index}-passport-expiry`}
                  label={t('passengerForm.passengers.passportExpiryLabel')}
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    void trigger(field.name);
                  }}
                  error={fieldState.error?.message}
                />
                {!fieldState.error ? (
                  <p className="text-small text-text-muted">
                    {t('passengerForm.passengers.passportExpiryHelper')}
                  </p>
                ) : null}
              </div>
            )}
          />
        ) : null}

        {/* Accompanying adult (INF only, BR-02) */}
        {type === 'INF' ? (
          <Controller
            control={control}
            name={passengerFieldName(index, 'accompanyingAdtTempId')}
            render={({ field, fieldState }) => (
              <Select
                id={`passenger-${index}-accompanying-adult`}
                label={t('passengerForm.passengers.accompanyingAdultLabel')}
                placeholder={t('passengerForm.passengers.accompanyingAdultPlaceholder')}
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  void trigger(field.name);
                }}
                options={accompanyingAdultOptions}
                error={fieldState.error?.message}
                className="lg:col-span-3"
              />
            )}
          />
        ) : null}

        {/* Save to frequent passengers (member) */}
        {showSaveToProfile && type === 'ADT' ? (
          <Controller
            control={control}
            name={passengerFieldName(index, 'saveToProfile')}
            render={({ field }) => (
              <label className="inline-flex cursor-pointer items-center gap-2 text-small text-text-secondary select-none sm:col-span-2 lg:col-span-6">
                <input
                  type="checkbox"
                  checked={Boolean(field.value)}
                  onChange={(event) => field.onChange(event.target.checked)}
                  onBlur={field.onBlur}
                  className="size-4 rounded-sm border border-border accent-brand-primary"
                />
                <span>{t('passengerForm.passengers.saveToProfileLabel')}</span>
              </label>
            )}
          />
        ) : null}
      </div>
    </Card>
  );
}
