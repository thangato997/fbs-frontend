import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatVnd } from '@/lib/format';
import { useBookingStore } from '@/stores/useBookingStore';
import type { PassengerCounts } from '../schemas';

interface AirportLocalTime {
  formatted: string;
  calendarDay: number;
}

function parseAirportLocalTime(
  localDateTime: string,
  timezoneLabel: string,
): AirportLocalTime | null {
  const match = localDateTime.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?([+-])(\d{2}):?(\d{2})$/,
  );
  if (!match) return null;

  const [, yearText, monthText, dayText, hour, minute, , sign, offsetHour, offsetMinute] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hours = Number(hour);
  const minutes = Number(minute);
  const offsetHours = Number(offsetHour);
  const offsetMinutes = Number(offsetMinute);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    hours > 23 ||
    minutes > 59 ||
    offsetHours > 14 ||
    offsetMinutes > 59 ||
    (offsetHours === 14 && offsetMinutes !== 0)
  ) {
    return null;
  }

  const offset = `${sign}${String(offsetHours).padStart(2, '0')}:${String(offsetMinutes).padStart(2, '0')}`;
  const offsetLabel =
    offset === '+00:00' || offset === '-00:00'
      ? 'GMT'
      : `GMT${sign}${offsetHours}${offsetMinutes ? `:${String(offsetMinutes).padStart(2, '0')}` : ''}`;
  return {
    formatted: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} · ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} (${offsetLabel || timezoneLabel})`,
    calendarDay: Math.floor(Date.UTC(year, month - 1, day) / 86400000),
  };
}

function formatDayBadge(dayOffset: number, locale: string): string {
  if (locale.startsWith('en')) return `+${dayOffset} ${dayOffset === 1 ? 'day' : 'days'}`;
  return `+${dayOffset} ngày`;
}
interface OrderSummarySidebarProps {
  counts: PassengerCounts;
  children?: ReactNode;
}

export function OrderSummarySidebar({ counts, children }: OrderSummarySidebarProps) {
  const { t, i18n } = useTranslation('booking');
  const itinerary = useBookingStore((state) => state.itinerary);
  const booking = useBookingStore((state) => state.bookingCreated);
  const seatTotal = useBookingStore((state) =>
    state.seatSelections.length ? state.seatQuoteTotal : 0,
  );
  const ancillaryTotal = useBookingStore((state) =>
    state.ancillaries.length ? state.ancillaryQuoteTotal : 0,
  );
  const hasSeatSelections = useBookingStore((state) => state.seatSelections.length > 0);
  const hasAncillaries = useBookingStore((state) => state.ancillaries.length > 0);

  const segments = booking?.segments ?? itinerary?.segments ?? [];
  const quote = segments.length ? itinerary?.priceBreakdown : undefined;
  const confirmed = booking?.priceBreakdown;
  const breakdown = confirmed ?? quote;
  const total = confirmed
    ? confirmed.grandTotal
    : quote && seatTotal !== null && ancillaryTotal !== null
      ? quote.totalAllInAmount + seatTotal + ancillaryTotal
      : null;
  const rows: { label: string; amount: number | null; discount?: boolean }[] = breakdown
    ? [
        { label: t('passengerForm.summary.baseFare'), amount: breakdown.totalBaseFare },
        { label: t('passengerForm.summary.taxes'), amount: breakdown.totalTaxAndSurcharge },
        { label: t('passengerForm.summary.serviceFee'), amount: breakdown.totalServiceFee },
      ]
    : [];

  if (confirmed) {
    rows.push({
      label: t('passengerForm.summary.seatsAndAddons'),
      amount: confirmed.totalAncillary,
    });
    if (confirmed.discountAmount > 0) {
      rows.push({
        label: t('passengerForm.summary.discount'),
        amount: confirmed.discountAmount,
        discount: true,
      });
    }
  } else if (quote) {
    if (hasSeatSelections)
      rows.push({ label: t('passengerForm.summary.seats'), amount: seatTotal });
    if (hasAncillaries)
      rows.push({ label: t('passengerForm.summary.addons'), amount: ancillaryTotal });
  }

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
          {itinerary && (
            <Badge variant={itinerary.isInternational ? 'default' : 'secondary'}>
              {t(
                itinerary.isInternational
                  ? 'passengerForm.internationalBadge'
                  : 'passengerForm.domesticBadge',
              )}
            </Badge>
          )}
        </CardHeader>

        {segments.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-md bg-brand-primary-light p-3">
            {segments.map(({ flightId, departure, arrival, airlineName, flightNumber }, index) => {
              const departureLocalTime = parseAirportLocalTime(
                departure.localDateTime,
                departure.timezoneLabel,
              );
              const arrivalLocalTime = parseAirportLocalTime(
                arrival.localDateTime,
                arrival.timezoneLabel,
              );
              const dayOffset =
                departureLocalTime && arrivalLocalTime
                  ? Math.max(0, arrivalLocalTime.calendarDay - departureLocalTime.calendarDay)
                  : 0;
              return (
                <div
                  key={`${flightId}-${index}`}
                  className="flex flex-col gap-0.5 text-small text-brand-navy"
                >
                  <p className="font-bold">
                    {departure.airportCode} → {arrival.airportCode} · {airlineName} ({flightNumber})
                  </p>
                  <p className="text-brand-navy/80">
                    {departureLocalTime?.formatted ?? t('passengerForm.summary.timeUnavailable')}
                    {' → '}
                    {arrivalLocalTime?.formatted ?? t('passengerForm.summary.timeUnavailable')}
                    {dayOffset > 0 ? ` · ${formatDayBadge(dayOffset, i18n.language)}` : null}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-md bg-surface-subtle p-3 text-small text-text-muted">
            {t('passengerForm.summary.noItinerary')}
          </p>
        )}

        <p className="text-small text-text-secondary">
          {t('passengerForm.summary.passengerCount', { ...counts })}
        </p>

        <div aria-live="polite" aria-atomic="true">
          {breakdown && (
            <dl className="flex flex-col gap-2 text-small">
              {rows.map(({ label, amount, discount }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <dt className="text-text-secondary">{label}</dt>
                  <dd className="font-semibold text-text-primary">
                    {amount === null
                      ? t('passengerForm.summary.pending')
                      : `${discount ? '−' : ''}${formatVnd(amount)}`}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <dt className="text-body font-bold text-text-primary">
                  {t(confirmed ? 'passengerForm.summary.total' : 'passengerForm.summary.estimate')}
                </dt>
                <dd className="text-h3 font-bold text-semantic-danger-foreground">
                  {total === null ? t('passengerForm.summary.pending') : formatVnd(total)}
                </dd>
              </div>
            </dl>
          )}
        </div>
        {children}
      </Card>
    </aside>
  );
}
