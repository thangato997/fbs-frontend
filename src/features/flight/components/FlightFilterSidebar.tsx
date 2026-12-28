import { useTranslation } from 'react-i18next';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FlightSearchFilterAggregations, FlightTimeSlot } from '../api';
import {
  STOP_FILTER_OPTIONS,
  TIME_SLOT_OPTIONS,
  countActiveFilters,
  type FlightFilterState,
  type StopFilterBucket,
} from '../searchFilters';
import { PriceRangeSlider } from './PriceRangeSlider';

export interface FlightFilterSidebarProps {
  aggregations: FlightSearchFilterAggregations | null;
  filters: FlightFilterState;
  onChange: (next: FlightFilterState) => void;
  onReset: () => void;
  /** Remove outer card chrome when rendered inside the mobile filter drawer. */
  embedded?: boolean;
  /** True while the very first search request has not returned filter bounds yet. */
  isInitialLoading?: boolean;
  idPrefix?: string;
}

function toggleItem<T>(items: readonly T[], value: T): T[] {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
}

function getStopMinPrice(
  stops: FlightSearchFilterAggregations['stops'] | undefined,
  bucket: StopFilterBucket,
): number | null {
  if (!stops) return null;
  if (bucket === 0) return stops.directMinPrice ?? null;
  if (bucket === 1) return stops.oneStopMinPrice ?? null;
  return stops.twoPlusStopsMinPrice ?? null;
}

export function FlightFilterSidebar({
  aggregations,
  filters,
  onChange,
  onReset,
  embedded = false,
  isInitialLoading = false,
  idPrefix = 'filter',
}: FlightFilterSidebarProps) {
  const { t } = useTranslation('flight');

  const priceMin = aggregations?.priceRange?.min;
  const priceMax = aggregations?.priceRange?.max;
  const hasPriceBounds =
    typeof priceMin === 'number' && typeof priceMax === 'number' && priceMax >= priceMin;
  const sliderBounds: [number, number] = hasPriceBounds ? [priceMin, priceMax] : [0, 0];
  const activePriceValue: [number, number] = filters.priceRange ?? sliderBounds;

  const activeCount = countActiveFilters(filters, aggregations?.priceRange);

  const handleToggleStop = (bucket: StopFilterBucket) => {
    onChange({
      ...filters,
      stops: toggleItem(filters.stops, bucket),
    });
  };

  const handleToggleAirline = (airlineCode: string) => {
    onChange({
      ...filters,
      airlineCodes: toggleItem(filters.airlineCodes, airlineCode),
    });
  };

  const handleToggleTimeSlot = (
    field: 'departureTimeSlots' | 'arrivalTimeSlots',
    slot: FlightTimeSlot,
  ) => {
    onChange({
      ...filters,
      [field]: toggleItem(filters[field], slot),
    });
  };

  const handlePriceChange = (nextRange: [number, number]) => {
    const isFullRange = hasPriceBounds && nextRange[0] <= priceMin && nextRange[1] >= priceMax;
    onChange({
      ...filters,
      priceRange: isFullRange ? null : nextRange,
    });
  };

  const airlines = aggregations?.airlines ?? [];

  return (
    <div
      className={cn(
        'flex flex-col gap-5',
        !embedded && 'rounded-xl border border-border bg-surface px-4 py-5 shadow-card',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-headline font-bold text-text-primary">{t('results.filters.title')}</h2>
        <button
          type="button"
          onClick={onReset}
          disabled={activeCount === 0}
          className="text-small font-semibold text-brand-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:text-text-muted disabled:no-underline"
        >
          {t('results.filters.reset')}
        </button>
      </div>

      {/* Stops */}
      <fieldset className="space-y-2.5 border-t border-border pt-4">
        <legend className="text-body font-semibold text-text-primary">
          {t('results.filters.stopsTitle')}
        </legend>
        {STOP_FILTER_OPTIONS.map((bucket) => {
          const minPrice = getStopMinPrice(aggregations?.stops, bucket);
          const inputId = `${idPrefix}-stop-${bucket}`;
          return (
            <label
              key={bucket}
              htmlFor={inputId}
              className="flex cursor-pointer items-center justify-between gap-2 text-small text-text-secondary"
            >
              <span className="flex items-center gap-2">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={filters.stops.includes(bucket)}
                  onChange={() => handleToggleStop(bucket)}
                  className="size-4 rounded border-border accent-brand-primary"
                />
                <span>{t(`results.filters.stopLabels.${bucket}`)}</span>
              </span>
              <span className="shrink-0 text-micro text-text-muted">
                {minPrice !== null ? formatVnd(minPrice) : '—'}
              </span>
            </label>
          );
        })}
      </fieldset>

      {/* Airlines */}
      {airlines.length > 0 ? (
        <fieldset className="space-y-2.5 border-t border-border pt-4">
          <legend className="text-body font-semibold text-text-primary">
            {t('results.filters.airlinesTitle')}
          </legend>
          {airlines.map((airline) => {
            const code = airline.airlineCode ?? '';
            if (!code) return null;
            const inputId = `${idPrefix}-airline-${code}`;
            return (
              <label
                key={code}
                htmlFor={inputId}
                className="flex cursor-pointer items-start justify-between gap-2 text-small text-text-secondary"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={filters.airlineCodes.includes(code)}
                    onChange={() => handleToggleAirline(code)}
                    className="mt-0.5 size-4 shrink-0 rounded border-border accent-brand-primary"
                  />
                  <span className="min-w-0 leading-snug">
                    <span className="block truncate">
                      {airline.airlineName ?? code} ({code})
                    </span>
                    {typeof airline.flightCount === 'number' ? (
                      <span className="text-micro text-text-muted">
                        {t('results.filters.airlineCount', { count: airline.flightCount })}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-micro text-text-muted">
                  {typeof airline.minPrice === 'number' ? formatVnd(airline.minPrice) : '—'}
                </span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {/* Departure Time Slots (BR-14 airport local time) */}
      <fieldset className="space-y-2.5 border-t border-border pt-4">
        <legend className="text-body font-semibold text-text-primary">
          {t('results.filters.departureTimeTitle')}
        </legend>
        <p className="text-micro text-text-muted">{t('results.filters.localTimeHint')}</p>
        {TIME_SLOT_OPTIONS.map((slot) => {
          const inputId = `${idPrefix}-dep-${slot.value}`;
          return (
            <label
              key={slot.value}
              htmlFor={inputId}
              className="flex cursor-pointer items-center justify-between gap-2 text-small text-text-secondary"
            >
              <span className="flex items-center gap-2">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={filters.departureTimeSlots.includes(slot.value)}
                  onChange={() => handleToggleTimeSlot('departureTimeSlots', slot.value)}
                  className="size-4 rounded border-border accent-brand-primary"
                />
                <span>{t(`results.filters.timeSlots.${slot.value}`)}</span>
              </span>
              <span className="shrink-0 text-micro text-text-muted">{slot.rangeLabel}</span>
            </label>
          );
        })}
      </fieldset>

      {/* Arrival Time Slots (BR-14 airport local time) */}
      <fieldset className="space-y-2.5 border-t border-border pt-4">
        <legend className="text-body font-semibold text-text-primary">
          {t('results.filters.arrivalTimeTitle')}
        </legend>
        {TIME_SLOT_OPTIONS.map((slot) => {
          const inputId = `${idPrefix}-arr-${slot.value}`;
          return (
            <label
              key={slot.value}
              htmlFor={inputId}
              className="flex cursor-pointer items-center justify-between gap-2 text-small text-text-secondary"
            >
              <span className="flex items-center gap-2">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={filters.arrivalTimeSlots.includes(slot.value)}
                  onChange={() => handleToggleTimeSlot('arrivalTimeSlots', slot.value)}
                  className="size-4 rounded border-border accent-brand-primary"
                />
                <span>{t(`results.filters.timeSlots.${slot.value}`)}</span>
              </span>
              <span className="shrink-0 text-micro text-text-muted">{slot.rangeLabel}</span>
            </label>
          );
        })}
      </fieldset>

      {/* Dual Range Price Slider */}
      <div className="space-y-2.5 border-t border-border pt-4">
        <h3 className="text-body font-semibold text-text-primary">
          {t('results.filters.priceRangeTitle')}
        </h3>
        {hasPriceBounds ? (
          <PriceRangeSlider
            idPrefix={`${idPrefix}-price`}
            min={priceMin}
            max={priceMax}
            value={activePriceValue}
            onChange={handlePriceChange}
          />
        ) : isInitialLoading ? (
          <p className="text-small text-text-muted">—</p>
        ) : (
          <p className="text-small text-text-muted">{t('results.filters.noPriceRange')}</p>
        )}
      </div>
    </div>
  );
}
