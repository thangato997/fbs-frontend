import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  type BookingCreatedData,
  type BookingPassenger,
  useBookingStore,
} from '@/stores/useBookingStore';
import type { PassengerCounts } from '../schemas';

interface AirportLocalTime {
  formatted: string;
  calendarDay: number;
}

type SummaryRowId =
  | 'baseFare'
  | 'taxes'
  | 'serviceFee'
  | 'seats'
  | 'addons'
  | 'seatsAndAddons'
  | 'discount';

function parseAirportLocalTime(localDateTime: string): AirportLocalTime | null {
  const match = localDateTime.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|([+-])(\d{2}):?(\d{2}))$/,
  );
  if (!match) return null;

  const [, yearText, monthText, dayText, hour, minute, second, tz, sign, offsetHour, offsetMinute] =
    match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hours = Number(hour);
  const minutes = Number(minute);
  const seconds = second !== undefined ? Number(second) : 0;
  const isUtc = tz === 'Z';
  const offsetHours = isUtc ? 0 : Number(offsetHour);
  const offsetMinutes = isUtc ? 0 : Number(offsetMinute);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    hours > 23 ||
    minutes > 59 ||
    seconds > 59 ||
    offsetHours > 14 ||
    offsetMinutes > 59 ||
    (offsetHours === 14 && offsetMinutes !== 0)
  ) {
    return null;
  }

  const isZeroOffset = isUtc || (offsetHours === 0 && offsetMinutes === 0);
  const offsetLabel = isZeroOffset
    ? 'GMT+0'
    : `GMT${sign}${offsetHours}${offsetMinutes ? `:${String(offsetMinutes).padStart(2, '0')}` : ''}`;
  return {
    formatted: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} · ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} (${offsetLabel})`,
    calendarDay: Math.floor(Date.UTC(year, month - 1, day) / 86_400_000),
  };
}

function countTypedPassengers(passengers: readonly { type: string }[]): PassengerCounts {
  let adult = 0;
  let child = 0;
  let infant = 0;
  for (const passenger of passengers) {
    if (passenger.type === 'ADT') adult += 1;
    else if (passenger.type === 'CHD') child += 1;
    else if (passenger.type === 'INF') infant += 1;
  }
  return { adult, child, infant };
}

function resolvePassengerCounts(
  counts: PassengerCounts | undefined,
  bookingPassengers: BookingCreatedData['passengers'] | undefined,
  draftPassengers: BookingPassenger[] | undefined,
  searchCounts: PassengerCounts | undefined,
): PassengerCounts | null {
  if (counts) return counts;
  if (bookingPassengers && bookingPassengers.length > 0) {
    return countTypedPassengers(bookingPassengers);
  }
  if (draftPassengers && draftPassengers.length > 0) {
    return countTypedPassengers(draftPassengers);
  }
  if (searchCounts) return searchCounts;
  return null;
}

export interface OrderSummarySidebarProps {
  counts?: PassengerCounts;
  children?: ReactNode;
}

export function OrderSummarySidebar({ counts, children }: OrderSummarySidebarProps) {
  const { t } = useTranslation('booking');
  const itinerary = useBookingStore((state) => state.itinerary);
  const booking = useBookingStore((state) => state.bookingCreated);
  const draftPassengers = useBookingStore((state) => (counts ? undefined : state.passengers));
  const searchCounts = useBookingStore((state) =>
    counts ? undefined : state.searchCriteria?.passengers,
  );
  const seatTotal = useBookingStore((state) =>
    state.seatSelections.length ? state.seatQuoteTotal : 0,
  );
  const ancillaryTotal = useBookingStore((state) =>
    state.ancillaries.length ? state.ancillaryQuoteTotal : 0,
  );
  const hasSeatSelections = useBookingStore((state) => state.seatSelections.length > 0);
  const hasAncillaries = useBookingStore((state) => state.ancillaries.length > 0);

  const resolvedCounts = resolvePassengerCounts(
    counts,
    booking?.passengers,
    draftPassengers,
    searchCounts,
  );

  const segments = booking?.segments ?? itinerary?.segments ?? [];
  const quote = segments.length ? itinerary?.priceBreakdown : undefined;
  const confirmed = booking?.priceBreakdown;
  const breakdown = confirmed ?? quote;
  const total = confirmed
    ? confirmed.grandTotal
    : quote && seatTotal !== null && ancillaryTotal !== null
      ? quote.totalAllInAmount + seatTotal + ancillaryTotal
      : null;
  const rows: { id: SummaryRowId; label: string; amount: number | null; discount?: boolean }[] =
    breakdown
      ? [
          {
            id: 'baseFare',
            label: t('passengerForm.summary.baseFare'),
            amount: breakdown.totalBaseFare,
          },
          {
            id: 'taxes',
            label: t('passengerForm.summary.taxes'),
            amount: breakdown.totalTaxAndSurcharge,
          },
          {
            id: 'serviceFee',
            label: t('passengerForm.summary.serviceFee'),
            amount: breakdown.totalServiceFee,
          },
        ]
      : [];

  if (confirmed) {
    if (confirmed.totalAncillary > 0) {
      rows.push({
        id: 'seatsAndAddons',
        label: t('passengerForm.summary.seatsAndAddons'),
        amount: confirmed.totalAncillary,
      });
    }
    if (confirmed.discountAmount > 0) {
      const promoCode = confirmed.promoCode?.trim();
      rows.push({
        id: 'discount',
        label: promoCode
          ? t('passengerForm.summary.discountWithCode', { code: promoCode })
          : t('passengerForm.summary.discount'),
        amount: confirmed.discountAmount,
        discount: true,
      });
    }
  } else if (quote) {
    if (hasSeatSelections) {
      rows.push({ id: 'seats', label: t('passengerForm.summary.seats'), amount: seatTotal });
    }
    if (hasAncillaries) {
      rows.push({
        id: 'addons',
        label: t('passengerForm.summary.addons'),
        amount: ancillaryTotal,
      });
    }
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
              const departureLocalTime = parseAirportLocalTime(departure.localDateTime);
              const arrivalLocalTime = parseAirportLocalTime(arrival.localDateTime);
              const dayOffset =
                departureLocalTime && arrivalLocalTime
                  ? Math.max(0, arrivalLocalTime.calendarDay - departureLocalTime.calendarDay)
                  : Math.max(0, arrival.dayOffset);
              const matchedItinerarySegment = itinerary?.segments[index];
              const fareFamilyName =
                matchedItinerarySegment?.flightId === flightId
                  ? matchedItinerarySegment.fareFamilyName
                  : undefined;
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
                    {dayOffset > 0
                      ? ` · ${t('passengerForm.summary.dayBadge', { count: dayOffset })}`
                      : null}
                  </p>
                  {fareFamilyName ? (
                    <p className="text-brand-navy/80">
                      {t('passengerForm.summary.fareFamily', { name: fareFamilyName })}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-md bg-surface-subtle p-3 text-small text-text-muted">
            {t('passengerForm.summary.noItinerary')}
          </p>
        )}

        {resolvedCounts ? (
          <p className="text-small text-text-secondary">
            {t('passengerForm.summary.passengerCount', { ...resolvedCounts })}
          </p>
        ) : null}

        <div aria-live="polite" aria-atomic="true">
          {breakdown && (
            <>
              <div className="mb-3 h-px bg-border" aria-hidden="true" />
              <dl className="flex flex-col gap-2 text-small">
                {rows.map(({ id, label, amount, discount }) => (
                  <div key={id} className="flex items-center justify-between gap-2">
                    <dt className="text-text-secondary">{label}</dt>
                    <dd
                      className={cn(
                        'font-semibold',
                        discount ? 'text-semantic-success-foreground' : 'text-text-primary',
                      )}
                    >
                      {amount === null
                        ? t('passengerForm.summary.pending')
                        : `${discount ? '−' : ''}${formatVnd(amount)}`}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                  <dt className="text-body font-bold text-text-primary">
                    {t('passengerForm.summary.total')}
                  </dt>
                  <dd className="text-h3 font-bold text-semantic-danger-foreground">
                    {total === null ? t('passengerForm.summary.pending') : formatVnd(total)}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </div>
        {children}
      </Card>
    </aside>
  );
}
