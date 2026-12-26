import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock, Plane } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AirportEndpointInfo, FlightItineraryCard } from '../api';
import { formatDurationMinutes } from '../searchFilters';

export interface FlightCardProps {
  itinerary: FlightItineraryCard;
  requiredSeats: number;
  onSelect: (itinerary: FlightItineraryCard) => void;
}

const AIRLINE_BADGE_COLORS: Record<string, string> = {
  VN: 'bg-[#005a8d] text-white',
  VJ: 'bg-[#e53935] text-white',
  QH: 'bg-[#2e7d32] text-white',
  VU: 'bg-[#1b5ec2] text-white',
};

function formatEndpointMeta(endpoint: AirportEndpointInfo): string {
  const parts = [endpoint.airportCode];
  if (endpoint.terminal) {
    parts.push(endpoint.terminal);
  }
  return `${parts.join(' · ')} (${endpoint.timezoneLabel})`;
}

export function FlightCard({ itinerary, requiredSeats, onSelect }: FlightCardProps) {
  const { t, i18n } = useTranslation('flight');
  const [expanded, setExpanded] = useState(false);

  const locale = i18n.language.startsWith('en') ? 'en' : 'vi';
  const detailsId = `flight-details-${itinerary.itineraryId}`;
  const isDirect = itinerary.stopsCount === 0;
  const hasAvailableFare =
    itinerary.fareFamilies.length === 0 ||
    itinerary.fareFamilies.some((fare) => fare.seatsAvailable >= Math.max(1, requiredSeats));

  const badgeColor = AIRLINE_BADGE_COLORS[itinerary.airlineCode] ?? 'bg-brand-navy text-white';

  return (
    <article
      className={cn(
        'rounded-xl border border-border bg-surface p-4 shadow-card transition-colors sm:p-5',
        expanded ? 'border-brand-primary' : 'hover:border-brand-primary/50',
      )}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* Airline Info */}
        <div className="flex min-w-0 flex-col gap-1 md:w-44 md:shrink-0">
          <div className="flex items-center gap-2.5">
            {itinerary.airlineLogoUrl ? (
              <img
                src={itinerary.airlineLogoUrl}
                alt={itinerary.airlineName}
                className="size-7 shrink-0 rounded-md object-contain"
              />
            ) : (
              <span
                className={cn(
                  'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-micro font-bold',
                  badgeColor,
                )}
                aria-hidden="true"
              >
                {itinerary.airlineCode}
              </span>
            )}
            <span className="truncate text-body font-semibold text-text-primary">
              {itinerary.airlineName}
            </span>
          </div>
          <p className="text-small text-text-muted">
            {itinerary.primaryFlightNumber} · {itinerary.aircraftModel}
          </p>
        </div>

        {/* Flight Timeline */}
        <div className="flex flex-1 items-center justify-between gap-3 md:justify-center md:gap-5">
          <div className="min-w-0 text-left">
            <p className="text-h3 font-bold text-text-primary">{itinerary.departure.displayTime}</p>
            <p className="text-small text-text-muted">{formatEndpointMeta(itinerary.departure)}</p>
          </div>

          <div className="flex min-w-24 max-w-36 flex-1 flex-col items-center gap-1">
            <span className="text-small font-medium text-text-secondary">
              {formatDurationMinutes(itinerary.totalDurationMinutes, locale)}
            </span>
            <div className="relative flex w-full items-center">
              <span
                className="size-1.5 shrink-0 rounded-full bg-brand-primary"
                aria-hidden="true"
              />
              <span className="h-0.5 flex-1 bg-brand-primary" aria-hidden="true" />
              <Plane className="size-3.5 shrink-0 text-brand-primary" aria-hidden="true" />
            </div>
            <span
              className={cn(
                'text-center text-micro font-bold',
                isDirect ? 'text-semantic-success-foreground' : 'text-semantic-warning-foreground',
              )}
            >
              {isDirect
                ? t('results.card.direct')
                : itinerary.stopSummaryText.trim() ||
                  t(`results.filters.stopLabels.${itinerary.stopsCount >= 2 ? 2 : 1}`)}
            </span>
          </div>

          <div className="min-w-0 text-right">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <p className="text-h3 font-bold text-text-primary">{itinerary.arrival.displayTime}</p>
              {itinerary.arrival.dayOffset > 0 ? (
                <span className="rounded bg-semantic-warning/15 px-1.5 py-0.5 text-micro font-bold text-semantic-warning-foreground">
                  {t('results.card.dayBadge', { count: itinerary.arrival.dayOffset })}
                </span>
              ) : null}
            </div>
            <p className="text-small text-text-muted">{formatEndpointMeta(itinerary.arrival)}</p>
          </div>
        </div>

        {/* All-in Price & CTA */}
        <div className="flex flex-row items-center justify-between gap-3 border-t border-border pt-3 md:w-44 md:shrink-0 md:flex-col md:items-end md:justify-center md:gap-1.5 md:border-t-0 md:pt-0">
          <div className="text-left md:text-right">
            <p className="text-h3 font-bold text-semantic-danger-foreground">
              {formatVnd(itinerary.lowestAllInPrice)}
            </p>
            <p className="text-micro text-text-muted">{t('results.card.allInSubtitle')}</p>
          </div>

          <Button
            type="button"
            variant="accent"
            size="sm"
            disabled={!hasAvailableFare}
            onClick={() => onSelect(itinerary)}
            className="min-w-32 font-bold md:w-full"
          >
            {hasAvailableFare ? t('results.card.selectFlight') : t('results.card.soldOut')}
          </Button>
        </div>
      </div>

      {/* Accordion Toggle */}
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-small font-semibold text-brand-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
        >
          {expanded ? (
            <>
              <ChevronUp className="size-4" aria-hidden="true" />
              {t('results.card.hideDetails')}
            </>
          ) : (
            <>
              <ChevronDown className="size-4" aria-hidden="true" />
              {t('results.card.showDetails')}
            </>
          )}
        </button>
      </div>

      {/* Expandable Segment Details */}
      {expanded ? (
        <div
          id={detailsId}
          className="mt-3 space-y-3 rounded-lg border border-border bg-surface-subtle p-3.5 sm:p-4"
        >
          {itinerary.segments.map((segment, index) => {
            const layover = itinerary.layovers?.[index];
            return (
              <div key={`${segment.flightId}-${index}`} className="space-y-3">
                <div className="flex flex-col gap-2 rounded-md bg-surface p-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-body font-bold text-text-primary">
                      {segment.airlineName} · {segment.flightNumber}
                    </p>
                    <p className="text-small text-text-muted">{segment.aircraftModel}</p>
                    <p className="inline-flex items-center gap-1 text-micro font-medium text-text-secondary">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {t('results.card.flightDuration', {
                        duration: formatDurationMinutes(segment.durationMinutes, locale),
                      })}
                    </p>
                  </div>

                  <div className="space-y-2 text-small">
                    <div>
                      <p className="font-bold text-text-primary">
                        {segment.departure.displayTime}
                        {segment.departure.displayDate
                          ? ` · ${segment.departure.displayDate}`
                          : ''}{' '}
                        ({segment.departure.timezoneLabel})
                      </p>
                      <p className="text-text-secondary">
                        {segment.departure.airportName} ({segment.departure.airportCode})
                        {segment.departure.terminal
                          ? ` · ${t('results.card.terminal', { terminal: segment.departure.terminal })}`
                          : ''}
                      </p>
                    </div>

                    <div>
                      <p className="flex flex-wrap items-center gap-1.5 font-bold text-text-primary">
                        <span>
                          {segment.arrival.displayTime}
                          {segment.arrival.displayDate ? ` · ${segment.arrival.displayDate}` : ''} (
                          {segment.arrival.timezoneLabel})
                        </span>
                        {segment.arrival.dayOffset > 0 ? (
                          <span className="rounded bg-semantic-warning/15 px-1.5 py-0.5 text-micro font-bold text-semantic-warning-foreground">
                            {t('results.card.dayBadge', { count: segment.arrival.dayOffset })}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-text-secondary">
                        {segment.arrival.airportName} ({segment.arrival.airportCode})
                        {segment.arrival.terminal
                          ? ` · ${t('results.card.terminal', { terminal: segment.arrival.terminal })}`
                          : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {layover ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-semantic-warning/60 bg-semantic-warning/10 px-3 py-2 text-small">
                    <span className="font-semibold text-semantic-warning-foreground">
                      {t('results.card.layoverLabel', {
                        airport: layover.airportName ?? layover.airportCode ?? '',
                        code: layover.airportCode ?? '',
                        duration: formatDurationMinutes(layover.durationMinutes ?? 0, locale),
                      })}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-micro font-bold',
                        layover.meetsMct === false
                          ? 'text-semantic-danger-foreground'
                          : 'text-semantic-success-foreground',
                      )}
                    >
                      {layover.meetsMct === false ? (
                        <>
                          <AlertTriangle className="size-3.5" aria-hidden="true" />
                          {t('results.card.mctWarning')}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          {t('results.card.mctMet')}
                        </>
                      )}
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}
