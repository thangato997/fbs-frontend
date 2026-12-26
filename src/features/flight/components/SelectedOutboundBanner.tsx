import { ArrowRight, CheckCircle2, PlaneTakeoff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { FareFamilyLegSelection } from '@/features/booking';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface SelectedOutboundBannerProps {
  activeLegIndex: 0 | 1;
  outboundOrigin: string;
  outboundDestination: string;
  selectedOutbound: FareFamilyLegSelection | null;
  onChangeOutbound: () => void;
}

export function SelectedOutboundBanner({
  activeLegIndex,
  outboundOrigin,
  outboundDestination,
  selectedOutbound,
  onChangeOutbound,
}: SelectedOutboundBannerProps) {
  const { t } = useTranslation('flight');
  const isSelectingReturn = activeLegIndex === 1;

  return (
    <div className="flex flex-col gap-3">
      <nav
        aria-label={t('results.roundTrip.stepAriaLabel')}
        className="flex flex-wrap items-center gap-2 text-small"
      >
        <span
          aria-current={!isSelectingReturn ? 'step' : undefined}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold',
            !isSelectingReturn
              ? 'bg-brand-primary text-white'
              : 'bg-semantic-success/10 text-semantic-success-foreground',
          )}
        >
          {isSelectingReturn ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : null}
          {t('results.roundTrip.stepOutbound')}
        </span>

        <ArrowRight className="size-3.5 text-text-muted" aria-hidden="true" />

        <span
          aria-current={isSelectingReturn ? 'step' : undefined}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold',
            isSelectingReturn
              ? 'bg-brand-primary text-white'
              : 'bg-surface text-text-secondary border border-border',
          )}
        >
          {t('results.roundTrip.stepReturn')}
        </span>
      </nav>

      {isSelectingReturn && selectedOutbound ? (
        <section
          aria-label={t('results.roundTrip.selectedOutboundBadge')}
          className="flex flex-col gap-3 rounded-xl border border-brand-primary/30 bg-brand-primary-light/80 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="gap-1">
                <PlaneTakeoff className="size-3" aria-hidden="true" />
                {t('results.roundTrip.selectedOutboundBadge')}
              </Badge>
              <span className="text-body font-bold text-brand-navy">
                {selectedOutbound.itinerary.airlineName} ·{' '}
                {selectedOutbound.itinerary.primaryFlightNumber}
              </span>
              <Badge variant="secondary">{selectedOutbound.selectedFare.fareFamilyName}</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-brand-navy">
              <span className="font-semibold">
                {selectedOutbound.itinerary.departure.airportCode} →{' '}
                {selectedOutbound.itinerary.arrival.airportCode}
              </span>
              <span>
                {selectedOutbound.itinerary.departure.displayTime} (
                {selectedOutbound.itinerary.departure.timezoneLabel}) →{' '}
                {selectedOutbound.itinerary.arrival.displayTime} (
                {selectedOutbound.itinerary.arrival.timezoneLabel})
              </span>
              {selectedOutbound.itinerary.arrival.dayOffset > 0 ? (
                <span className="rounded bg-semantic-warning/15 px-1.5 py-0.5 text-micro font-bold text-semantic-warning-foreground">
                  {t('results.card.dayBadge', {
                    count: selectedOutbound.itinerary.arrival.dayOffset,
                  })}
                </span>
              ) : null}
              <span className="font-bold text-semantic-danger-foreground">
                {formatVnd(selectedOutbound.selectedFare.totalAllInAllPassengers)}
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onChangeOutbound}
            className="shrink-0 bg-surface"
          >
            {t('results.roundTrip.changeOutbound')}
          </Button>
        </section>
      ) : (
        <h2 className="text-headline font-bold text-text-primary">
          {t('results.roundTrip.outboundLegHeading', {
            origin: outboundOrigin,
            destination: outboundDestination,
          })}
        </h2>
      )}
    </div>
  );
}
