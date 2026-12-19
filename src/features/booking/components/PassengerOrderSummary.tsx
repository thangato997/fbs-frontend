import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatVnd } from '@/lib/format';
import type { BookingRepriceData } from '@/stores/useBookingStore';
import type { PassengerCounts } from '../schemas';

export interface PassengerOrderSummaryProps {
  itinerary: BookingRepriceData | null;
  isInternational: boolean;
  counts: PassengerCounts;
  onBack: () => void;
}

export function PassengerOrderSummary({
  itinerary,
  isInternational,
  counts,
  onBack,
}: PassengerOrderSummaryProps) {
  const { t } = useTranslation('booking');

  const priceBreakdown = itinerary?.priceBreakdown;
  const segments = itinerary?.segments ?? [];

  return (
    <aside
      className="lg:sticky lg:top-24 lg:self-start"
      aria-label={t('passengerForm.summary.title')}
    >
      <Card className="gap-3 p-4 shadow-card md:p-5">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <CardTitle className="text-headline font-bold">
            {t('passengerForm.summary.title')}
          </CardTitle>
          <Badge variant={isInternational ? 'default' : 'secondary'}>
            {isInternational
              ? t('passengerForm.internationalBadge')
              : t('passengerForm.domesticBadge')}
          </Badge>
        </CardHeader>

        {segments.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-md bg-brand-primary-light p-3">
            {segments.map((segment, index) => (
              <div
                key={`${segment.flightId}-${index}`}
                className="flex flex-col gap-0.5 text-small text-brand-navy"
              >
                <p className="font-bold">
                  {segment.departure.airportCode} → {segment.arrival.airportCode} ·{' '}
                  {segment.airlineName} ({segment.flightNumber})
                </p>
                <p className="text-brand-navy/80">
                  {segment.departure.displayTime} {segment.departure.displayDate} (
                  {segment.departure.timezoneLabel})
                  {segment.arrival.dayOffset > 0
                    ? ` · ${t('passengerForm.summary.dayBadge', { days: segment.arrival.dayOffset })}`
                    : null}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-md bg-surface-subtle p-3 text-small text-text-muted">
            {t('passengerForm.summary.noItinerary')}
          </p>
        )}

        <p className="text-small text-text-secondary">
          {t('passengerForm.summary.passengerCount', {
            adult: counts.adult,
            child: counts.child,
            infant: counts.infant,
          })}
        </p>

        <div className="h-px bg-border" aria-hidden="true" />

        <dl className="flex flex-col gap-2 text-small">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-text-secondary">{t('passengerForm.summary.baseFare')}</dt>
            <dd className="font-semibold text-text-primary">
              {formatVnd(priceBreakdown?.totalBaseFare ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-text-secondary">{t('passengerForm.summary.taxes')}</dt>
            <dd className="font-semibold text-text-primary">
              {formatVnd(priceBreakdown?.totalTaxAndSurcharge ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-text-secondary">{t('passengerForm.summary.serviceFee')}</dt>
            <dd className="font-semibold text-text-primary">
              {formatVnd(priceBreakdown?.totalServiceFee ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
            <dt className="text-body font-bold text-text-primary">
              {t('passengerForm.summary.total')}
            </dt>
            <dd className="text-h3 font-bold text-semantic-danger-foreground">
              {formatVnd(priceBreakdown?.totalAllInAmount ?? 0)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2">
          <Button type="submit" variant="accent" size="lg" className="w-full">
            {t('passengerForm.actions.continue')}
          </Button>
          <Button type="button" variant="outline" className="w-full" onClick={onBack}>
            {t('passengerForm.actions.back')}
          </Button>
        </div>

        <p className="text-center text-small text-text-muted">
          {t('passengerForm.summary.priceNote')}
        </p>
      </Card>
    </aside>
  );
}
