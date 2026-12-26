import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useBookingStore, type BookingSearchCriteria } from '@/stores/useBookingStore';
import { AirportAutocomplete } from './AirportAutocomplete';
import { PassengerStepper } from './PassengerStepper';
import {
  CABIN_CLASSES,
  SEARCH_PATH,
  SEARCH_TRIP_TYPES,
  buildSearchCriteria,
  buildSearchQueryParams,
  type SearchFormValues,
} from '../searchParams';
import { createSearchFormSchema, getLocalTodayIsoDate } from '../searchSchema';

export interface SearchWidgetProps {
  initialCriteria?: BookingSearchCriteria | null;
  initialOriginLabel?: string;
  initialDestinationLabel?: string;
  onSubmitted?: (criteria: BookingSearchCriteria) => void;
  className?: string;
}

const DEFAULT_VALUES: SearchFormValues = {
  tripType: 'ROUND_TRIP',
  origin: null,
  originText: '',
  destination: null,
  destinationText: '',
  departDate: '',
  returnDate: '',
  adult: 1,
  child: 0,
  infant: 0,
  cabinClass: 'ECONOMY',
};

function buildInitialValues(
  initialCriteria?: BookingSearchCriteria | null,
  initialOriginLabel?: string,
  initialDestinationLabel?: string,
): SearchFormValues {
  if (!initialCriteria) {
    return DEFAULT_VALUES;
  }

  const outbound = initialCriteria.segments[0];
  const inbound = initialCriteria.segments[1];
  const originLabel = outbound ? initialOriginLabel || outbound.origin : '';
  const destinationLabel = outbound ? initialDestinationLabel || outbound.destination : '';

  return {
    tripType: initialCriteria.tripType === 'ONE_WAY' ? 'ONE_WAY' : 'ROUND_TRIP',
    origin: outbound ? { codeIata: outbound.origin, displayLabel: originLabel } : null,
    originText: originLabel,
    destination: outbound
      ? { codeIata: outbound.destination, displayLabel: destinationLabel }
      : null,
    destinationText: destinationLabel,
    departDate: outbound?.departDate ?? '',
    returnDate: initialCriteria.tripType === 'ROUND_TRIP' ? (inbound?.departDate ?? '') : '',
    adult: initialCriteria.passengers.adult ?? 1,
    child: initialCriteria.passengers.child ?? 0,
    infant: initialCriteria.passengers.infant ?? 0,
    cabinClass: initialCriteria.cabinClass,
  };
}

export function SearchWidget({
  initialCriteria,
  initialOriginLabel,
  initialDestinationLabel,
  onSubmitted,
  className,
}: SearchWidgetProps = {}) {
  const { t } = useTranslation('flight');
  const navigate = useNavigate();
  const todayIso = getLocalTodayIsoDate();

  const schema = useMemo(() => createSearchFormSchema(t, todayIso), [t, todayIso]);
  const defaultValues = useMemo(
    () => buildInitialValues(initialCriteria, initialOriginLabel, initialDestinationLabel),
    [initialCriteria, initialOriginLabel, initialDestinationLabel],
  );

  const {
    control,
    setValue,
    getValues,
    clearErrors,
    trigger,
    handleSubmit,
    formState: { errors, submitCount },
  } = useForm<SearchFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const tripType = useWatch({ control, name: 'tripType' }) ?? DEFAULT_VALUES.tripType;
  const originText = useWatch({ control, name: 'originText' }) ?? '';
  const destinationText = useWatch({ control, name: 'destinationText' }) ?? '';
  const departDate = useWatch({ control, name: 'departDate' }) ?? '';
  const adult = useWatch({ control, name: 'adult' }) ?? DEFAULT_VALUES.adult;
  const child = useWatch({ control, name: 'child' }) ?? DEFAULT_VALUES.child;
  const infant = useWatch({ control, name: 'infant' }) ?? DEFAULT_VALUES.infant;

  const hasSubmitted = submitCount > 0;

  const handleTripTypeChange = (nextType: SearchFormValues['tripType']) => {
    if (nextType === tripType) {
      return;
    }
    setValue('tripType', nextType, { shouldValidate: hasSubmitted });
    if (nextType === 'ONE_WAY') {
      setValue('returnDate', '', { shouldDirty: true });
      clearErrors('returnDate');
    }
  };

  const handleSwap = () => {
    const values = getValues();
    setValue('origin', values.destination, { shouldDirty: true });
    setValue('originText', values.destinationText, { shouldDirty: true });
    setValue('destination', values.origin, { shouldDirty: true });
    setValue('destinationText', values.originText, { shouldDirty: true });
    if (hasSubmitted) {
      void trigger(['origin', 'destination']);
    }
  };

  const handlePassengerChange = (counts: { adult: number; child: number; infant: number }) => {
    setValue('adult', counts.adult, { shouldDirty: true });
    setValue('child', counts.child, { shouldDirty: true });
    setValue('infant', counts.infant, { shouldDirty: true });
    if (hasSubmitted) {
      void trigger(['adult', 'child', 'infant']);
    }
  };

  const onSubmit = (values: SearchFormValues) => {
    const criteria = buildSearchCriteria(values);
    if (!criteria) {
      return;
    }

    const bookingStore = useBookingStore.getState();
    bookingStore.resetBooking();
    bookingStore.setSearchCriteria(criteria);
    const query = buildSearchQueryParams(criteria).toString();
    void navigate(`${SEARCH_PATH}?${query}`);
    onSubmitted?.(criteria);
  };

  const cabinOptions = CABIN_CLASSES.map((value) => ({
    value,
    label: t(`search.cabinClasses.${value}`),
  }));

  const returnMinDate = departDate && departDate >= todayIso ? departDate : todayIso;
  const passengerError = errors.infant?.message ?? errors.child?.message ?? errors.adult?.message;

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      aria-label={t('search.submit')}
      className={cn(
        'rounded-2xl border border-border bg-surface p-4 shadow-floating sm:p-6',
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={t('search.tripTypeLabel')}
        className="mb-5 inline-flex rounded-full bg-surface-subtle p-1"
      >
        {SEARCH_TRIP_TYPES.map((type) => {
          const selected = tripType === type;
          return (
            <button
              key={type}
              id={`search-trip-tab-${type}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="search-widget-panel"
              tabIndex={selected ? 0 : -1}
              onKeyDown={(event) => {
                if (
                  event.key !== 'ArrowRight' &&
                  event.key !== 'ArrowLeft' &&
                  event.key !== 'Home' &&
                  event.key !== 'End'
                ) {
                  return;
                }
                event.preventDefault();
                const currentIndex = SEARCH_TRIP_TYPES.indexOf(type);
                let nextIndex = currentIndex;
                if (event.key === 'ArrowRight') {
                  nextIndex = (currentIndex + 1) % SEARCH_TRIP_TYPES.length;
                } else if (event.key === 'ArrowLeft') {
                  nextIndex =
                    (currentIndex - 1 + SEARCH_TRIP_TYPES.length) % SEARCH_TRIP_TYPES.length;
                } else if (event.key === 'Home') {
                  nextIndex = 0;
                } else {
                  nextIndex = SEARCH_TRIP_TYPES.length - 1;
                }
                const nextType = SEARCH_TRIP_TYPES[nextIndex];
                if (!nextType) {
                  return;
                }
                handleTripTypeChange(nextType);
                document.getElementById(`search-trip-tab-${nextType}`)?.focus();
              }}
              onClick={() => handleTripTypeChange(type)}
              className={cn(
                'rounded-full px-4 py-2 text-body font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                selected
                  ? 'bg-brand-primary text-white shadow-card'
                  : 'text-text-secondary hover:text-brand-primary',
              )}
            >
              {t(`search.tripTypes.${type}`)}
            </button>
          );
        })}
      </div>

      <div id="search-widget-panel" role="tabpanel" aria-labelledby={`search-trip-tab-${tripType}`}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:col-span-2">
            <Controller
              control={control}
              name="origin"
              render={({ field, fieldState }) => (
                <AirportAutocomplete
                  id="search-origin"
                  label={t('search.originLabel')}
                  placeholder={t('search.originPlaceholder')}
                  value={field.value}
                  inputValue={originText}
                  onInputChange={(text) => {
                    setValue('originText', text, { shouldDirty: true });
                  }}
                  onSelect={(airport) => {
                    field.onChange(airport);
                    if (hasSubmitted) {
                      void trigger(['origin', 'destination']);
                    }
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleSwap}
              aria-label={t('search.swapAirports')}
              className="mx-auto mt-0 size-10 rounded-full border-border bg-surface text-brand-primary hover:bg-brand-primary-light sm:mt-7"
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" />
            </Button>

            <Controller
              control={control}
              name="destination"
              render={({ field, fieldState }) => (
                <AirportAutocomplete
                  id="search-destination"
                  label={t('search.destinationLabel')}
                  placeholder={t('search.destinationPlaceholder')}
                  value={field.value}
                  inputValue={destinationText}
                  onInputChange={(text) => {
                    setValue('destinationText', text, { shouldDirty: true });
                  }}
                  onSelect={(airport) => {
                    field.onChange(airport);
                    if (hasSubmitted) {
                      void trigger(['origin', 'destination']);
                    }
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>

          <Controller
            control={control}
            name="departDate"
            render={({ field, fieldState }) => (
              <DatePicker
                id="search-depart-date"
                label={t('search.departDateLabel')}
                placeholder={t('search.departDatePlaceholder')}
                value={field.value}
                onChange={(isoDate) => {
                  field.onChange(isoDate);
                  const currentReturn = getValues('returnDate');
                  if (currentReturn && isoDate && currentReturn < isoDate) {
                    setValue('returnDate', '', {
                      shouldDirty: true,
                      shouldValidate: hasSubmitted,
                    });
                  }
                }}
                minDate={todayIso}
                error={fieldState.error?.message}
              />
            )}
          />

          {tripType === 'ROUND_TRIP' ? (
            <Controller
              control={control}
              name="returnDate"
              render={({ field, fieldState }) => (
                <DatePicker
                  id="search-return-date"
                  label={t('search.returnDateLabel')}
                  placeholder={t('search.returnDatePlaceholder')}
                  value={field.value}
                  onChange={field.onChange}
                  minDate={returnMinDate}
                  error={fieldState.error?.message}
                />
              )}
            />
          ) : (
            <div className="hidden md:block" aria-hidden="true" />
          )}

          <PassengerStepper
            id="search-passengers"
            label={t('search.passengersLabel')}
            value={{ adult, child, infant }}
            onChange={handlePassengerChange}
            error={passengerError}
          />

          <Controller
            control={control}
            name="cabinClass"
            render={({ field, fieldState }) => (
              <Select
                id="search-cabin-class"
                label={t('search.cabinClassLabel')}
                options={cabinOptions}
                value={field.value}
                onValueChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        </div>

        <div className="mt-5 flex justify-stretch sm:justify-end">
          <Button type="submit" variant="accent" size="lg" className="w-full sm:w-auto sm:min-w-48">
            <Search className="size-4" aria-hidden="true" />
            {t('search.submit')}
          </Button>
        </div>
      </div>
    </form>
  );
}
