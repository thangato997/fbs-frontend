import { ArrowLeftRight, ArrowRight, Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { BookingSearchCriteria } from '@/stores/useBookingStore';
import { formatIsoDateDisplay } from '../searchFilters';
import { SearchWidget } from './SearchWidget';

export interface CompactSearchBarProps {
  criteria: BookingSearchCriteria;
  originCityName?: string;
  destinationCityName?: string;
  isEditing: boolean;
  onToggleEdit: (nextOpen: boolean) => void;
  searchKey: string;
}

function formatAirportLabel(cityName: string | undefined, code: string): string {
  return cityName && cityName !== code ? `${cityName} (${code})` : code;
}

export function CompactSearchBar({
  criteria,
  originCityName,
  destinationCityName,
  isEditing,
  onToggleEdit,
  searchKey,
}: CompactSearchBarProps) {
  const { t } = useTranslation('flight');

  const outbound = criteria.segments[0];
  const inbound = criteria.segments[1];
  const isRoundTrip = criteria.tripType === 'ROUND_TRIP';

  const originCode = outbound?.origin ?? '';
  const destinationCode = outbound?.destination ?? '';
  const originLabel = formatAirportLabel(originCityName, originCode);
  const destinationLabel = formatAirportLabel(destinationCityName, destinationCode);

  const passengerParts = [
    t('search.passengerSummary.adult', { count: criteria.passengers.adult }),
    criteria.passengers.child > 0
      ? t('search.passengerSummary.child', { count: criteria.passengers.child })
      : null,
    criteria.passengers.infant > 0
      ? t('search.passengerSummary.infant', { count: criteria.passengers.infant })
      : null,
  ].filter(Boolean);

  const detailItems = [
    outbound
      ? t('results.compactBar.departPrefix', { date: formatIsoDateDisplay(outbound.departDate) })
      : null,
    isRoundTrip && inbound
      ? t('results.compactBar.returnPrefix', { date: formatIsoDateDisplay(inbound.departDate) })
      : null,
    passengerParts.join(', '),
    t(`search.cabinClasses.${criteria.cabinClass}`),
  ].filter(Boolean);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-xl bg-brand-navy px-4 py-3.5 text-white shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-headline font-bold">
            <span className="truncate">{originLabel}</span>
            {isRoundTrip ? (
              <ArrowLeftRight className="size-4 shrink-0 text-brand-accent" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-4 shrink-0 text-brand-accent" aria-hidden="true" />
            )}
            <span className="truncate">{destinationLabel}</span>
            <span className="text-small font-medium text-white/75">
              ·{' '}
              {t(`search.tripTypes.${criteria.tripType === 'ONE_WAY' ? 'ONE_WAY' : 'ROUND_TRIP'}`)}
            </span>
          </div>
          <p className="text-small text-white/85">{detailItems.join(' | ')}</p>
        </div>

        <Button
          type="button"
          variant={isEditing ? 'outline' : 'accent'}
          size="sm"
          aria-expanded={isEditing}
          aria-controls="edit-search-panel"
          onClick={() => onToggleEdit(!isEditing)}
          className={
            isEditing
              ? 'shrink-0 border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white'
              : 'shrink-0 font-bold'
          }
        >
          {isEditing ? (
            <>
              <X className="size-4" aria-hidden="true" />
              {t('results.compactBar.closeEditSearch')}
            </>
          ) : (
            <>
              <Pencil className="size-4" aria-hidden="true" />
              {t('results.compactBar.editSearch')}
            </>
          )}
        </Button>
      </div>

      {isEditing ? (
        <div id="edit-search-panel">
          <SearchWidget
            key={`${searchKey}-${String(isEditing)}`}
            initialCriteria={criteria}
            initialOriginLabel={originLabel}
            initialDestinationLabel={destinationLabel}
            onSubmitted={() => onToggleEdit(false)}
            className="shadow-card"
          />
        </div>
      ) : null}
    </section>
  );
}
