import { zodResolver } from '@hookform/resolvers/zod';
import { Armchair, ArrowLeftRight, PlaneLanding, PlaneTakeoff, Search } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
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
  type SearchFormAirport,
  type SearchFormValues,
} from '../searchParams';
import { createSearchFormSchema, getLocalTodayIsoDate } from '../searchSchema';

export interface SearchRoutePreset {
  origin: SearchFormAirport;
  destination: SearchFormAirport;
  version: number;
}

export interface SearchWidgetProps {
  initialCriteria?: BookingSearchCriteria | null;
  initialOriginLabel?: string;
  initialDestinationLabel?: string;
  routePreset?: SearchRoutePreset | null;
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
  routePreset,
  onSubmitted,
  className,
}: SearchWidgetProps = {}) {
  const { t } = useTranslation('flight');
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const lastAppliedPresetVersion = useRef<number | null>(null);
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

  useEffect(() => {
    if (!routePreset || lastAppliedPresetVersion.current === routePreset.version) {
      return;
    }
    lastAppliedPresetVersion.current = routePreset.version;

    setValue('origin', routePreset.origin, { shouldDirty: true });
    setValue('originText', routePreset.origin.displayLabel, { shouldDirty: true });
    setValue('destination', routePreset.destination, { shouldDirty: true });
    setValue('destinationText', routePreset.destination.displayLabel, { shouldDirty: true });
    clearErrors(['origin', 'destination']);

    if (typeof formRef.current?.scrollIntoView === 'function') {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    formRef.current?.querySelector<HTMLButtonElement>('#search-depart-date')?.focus();
  }, [routePreset, setValue, clearErrors]);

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

  const fieldErrors = [
    { id: 'search-origin-error', message: errors.origin?.message },
    { id: 'search-destination-error', message: errors.destination?.message },
    { id: 'search-depart-date-error', message: errors.departDate?.message },
    { id: 'search-return-date-error', message: errors.returnDate?.message },
    { id: 'search-passengers-error', message: passengerError },
  ].filter((entry): entry is { id: string; message: string } => Boolean(entry.message));

  const isRoundTrip = tripType === 'ROUND_TRIP';

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      aria-label={t('search.submit')}
      className={cn(
        'rounded-2xl border border-border/80 bg-surface p-3 shadow-floating sm:p-4',
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={t('search.tripTypeLabel')}
        className="mb-3 inline-flex rounded-full bg-surface-subtle p-1"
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
                formRef.current
                  ?.querySelector<HTMLButtonElement>(`#search-trip-tab-${nextType}`)
                  ?.focus();
              }}
              onClick={() => handleTripTypeChange(type)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-body font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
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

      <div
        id="search-widget-panel"
        role="tabpanel"
        aria-labelledby={`search-trip-tab-${tripType}`}
        className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start"
      >
        {/* Main Segmented Bar (Origin ⇄ Destination | Depart | Return) */}
        <div className="flex flex-col rounded-xl border border-border bg-surface lg:col-start-1 lg:row-start-1 lg:flex-row lg:items-stretch">
          {/* Origin + Swap + Destination */}
          <div className="relative grid flex-1 grid-cols-1 divide-y divide-border border-b border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:border-b-0 lg:border-r">
            <Controller
              control={control}
              name="origin"
              render={({ field, fieldState }) => (
                <AirportAutocomplete
                  id="search-origin"
                  variant="embedded"
                  hideErrorMessage
                  label={t('search.originLabel')}
                  placeholder={t('search.originPlaceholder')}
                  value={field.value}
                  inputValue={originText}
                  leadingIcon={
                    <PlaneTakeoff className="size-4 text-brand-primary" aria-hidden="true" />
                  }
                  inputClassName="rounded-t-xl pr-12 sm:rounded-tr-none sm:pr-6 lg:rounded-l-xl lg:rounded-tr-none"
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
              className="absolute right-3.5 top-1/2 z-20 size-8 -translate-y-1/2 rounded-full border-border bg-surface text-brand-primary shadow-card transition-transform hover:scale-105 hover:bg-brand-primary-light sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
            >
              <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            </Button>

            <Controller
              control={control}
              name="destination"
              render={({ field, fieldState }) => (
                <AirportAutocomplete
                  id="search-destination"
                  variant="embedded"
                  hideErrorMessage
                  label={t('search.destinationLabel')}
                  placeholder={t('search.destinationPlaceholder')}
                  value={field.value}
                  inputValue={destinationText}
                  leadingIcon={
                    <PlaneLanding className="size-4 text-semantic-danger" aria-hidden="true" />
                  }
                  leadingIconClassName="sm:left-7"
                  labelClassName="sm:left-13"
                  inputClassName="pr-12 sm:pl-13 sm:pr-4"
                  dropdownClassName="sm:left-auto sm:right-0 lg:left-0 lg:right-auto"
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

          {/* Dates */}
          <div
            className={cn(
              'grid shrink-0',
              isRoundTrip
                ? 'grid-cols-2 divide-x divide-border lg:w-[308px]'
                : 'grid-cols-1 lg:w-[164px]',
            )}
          >
            <Controller
              control={control}
              name="departDate"
              render={({ field, fieldState }) => (
                <DatePicker
                  id="search-depart-date"
                  variant="embedded"
                  hideErrorMessage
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

            {isRoundTrip ? (
              <Controller
                control={control}
                name="returnDate"
                render={({ field, fieldState }) => (
                  <DatePicker
                    id="search-return-date"
                    variant="embedded"
                    hideErrorMessage
                    label={t('search.returnDateLabel')}
                    placeholder={t('search.returnDatePlaceholder')}
                    value={field.value}
                    onChange={field.onChange}
                    minDate={returnMinDate}
                    error={fieldState.error?.message}
                  />
                )}
              />
            ) : null}
          </div>
        </div>

        {/* Options Row (Passengers + Cabin Class) + Inline Errors */}
        <div className="flex flex-col gap-2 lg:col-start-1 lg:row-start-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <PassengerStepper
              id="search-passengers"
              variant="inline"
              hideErrorMessage
              label={t('search.passengersLabel')}
              value={{ adult, child, infant }}
              onChange={handlePassengerChange}
              error={passengerError}
            />

            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

            <Controller
              control={control}
              name="cabinClass"
              render={({ field, fieldState }) => (
                <Select
                  id="search-cabin-class"
                  variant="inline"
                  label={t('search.cabinClassLabel')}
                  leadingIcon={
                    <Armchair className="size-4 shrink-0 text-brand-primary" aria-hidden="true" />
                  }
                  options={cabinOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>

          {fieldErrors.length > 0 ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-semantic-danger/5 px-3 py-2">
              {fieldErrors.map((entry) => (
                <p
                  key={entry.id}
                  id={entry.id}
                  role="alert"
                  className="text-small font-medium text-semantic-danger-foreground"
                >
                  {entry.message}
                </p>
              ))}
            </div>
          ) : null}
        </div>

        {/* Primary CTA Button */}
        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="h-12 w-full whitespace-nowrap rounded-xl px-5 font-bold shadow-card lg:col-start-2 lg:row-start-1 lg:h-[62px] lg:w-auto lg:min-w-44"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          {t('search.submit')}
        </Button>
      </div>
    </form>
  );
}
