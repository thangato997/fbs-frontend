import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Home,
  Info,
  Loader2,
  PhoneCall,
  Plane,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { getAuthSession } from '@/api/authSession';
import { Button, Skeleton, StatusBadge } from '@/components/ui';
import { buttonVariants } from '@/components/ui/button-variants';
import {
  BOOKING_ROUTES,
  BookingStatusError,
  clearGuestBookingToken,
  downloadEticketPdfBlob,
  DownloadPdfError,
  fetchBookingStatus,
  getBookingStatusMeta,
  getRemainingTtlSeconds,
  hasTtlInfo,
  loadGuestCheckoutSession,
  lookupGuestBooking,
  resolveResultUiState,
  saveGuestCheckoutSession,
  type BookingStatusData,
} from '@/features/booking/api/bookingResultApi';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useBookingStore } from '@/stores/useBookingStore';

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationMinutes(
  durationMinutes: number,
  t: ReturnType<typeof useTranslation<'booking'>>['t'],
): string {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours > 0) {
    return t('bookingResult.durationHoursMinutes', { hours, minutes });
  }
  return t('bookingResult.durationMinutesOnly', { minutes });
}

function computeStatusRefetchInterval(
  data: BookingStatusData | undefined,
  dataUpdatedAt: number,
  pnrCode: string,
): number | false {
  if (!data) return false;
  if (data.status === 'PAID_PENDING_TICKET') {
    const intervalSec = data.pollingIntervalSeconds ?? 3;
    return Math.max(1000, intervalSec * 1000);
  }
  if (data.status === 'PENDING_PAYMENT') {
    if (!hasTtlInfo(data)) {
      const intervalSec = data.pollingIntervalSeconds ?? 3;
      return Math.max(1000, intervalSec * 1000);
    }
    const meta = getBookingStatusMeta(pnrCode);
    const serverClockOffsetMs =
      meta?.serverClockOffsetMs ?? useBookingStore.getState().serverClockOffsetMs;
    const remaining = getRemainingTtlSeconds(data, {
      nowMs: Date.now(),
      receivedAtMs: meta?.fetchedAtMs ?? dataUpdatedAt,
      serverClockOffsetMs,
    });
    if (remaining > 0) {
      return 15000;
    }
  }
  return false;
}

export function BookingResultPage() {
  const { t } = useTranslation('booking');
  const navigate = useNavigate();
  const { pnrCode = '' } = useParams<{ pnrCode: string }>();
  const normalizedPnr = pnrCode.trim().toUpperCase();

  const [copied, setCopied] = React.useState(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const copyTimerRef = React.useRef<number | null>(null);
  const prevTtlRef = React.useRef<number | null>(null);
  const expiryRefetchKeyRef = React.useRef<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['booking-status', normalizedPnr],
    queryFn: () => fetchBookingStatus(normalizedPnr),
    enabled: normalizedPnr.length > 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: (failureCount, error) =>
      !(error instanceof BookingStatusError && error.status === 404) && failureCount < 1,
    refetchInterval: (query) =>
      computeStatusRefetchInterval(query.state.data, query.state.dataUpdatedAt, normalizedPnr),
  });

  const {
    data: booking,
    dataUpdatedAt: statusUpdatedAt,
    isFetching: isFetchingStatus,
    refetch: refetchStatus,
  } = statusQuery;
  const statusMeta = booking ? getBookingStatusMeta(normalizedPnr) : undefined;
  const storeClockOffsetMs = useBookingStore((state) => state.serverClockOffsetMs);
  const serverClockOffsetMs = statusMeta?.serverClockOffsetMs ?? storeClockOffsetMs;
  const receivedAtMs = statusMeta?.fetchedAtMs ?? statusUpdatedAt;
  const effectiveNowMs = receivedAtMs > 0 ? Math.max(nowMs, receivedAtMs) : nowMs;

  const ttlOptions = React.useMemo(
    () => ({
      nowMs: effectiveNowMs,
      receivedAtMs: receivedAtMs > 0 ? receivedAtMs : undefined,
      serverClockOffsetMs,
    }),
    [effectiveNowMs, receivedAtMs, serverClockOffsetMs],
  );

  const hasBookingTtl = booking ? hasTtlInfo(booking) : false;
  const ttlRemaining = booking ? getRemainingTtlSeconds(booking, ttlOptions) : 0;
  const shouldTickTtl = booking?.status === 'PENDING_PAYMENT' && hasBookingTtl && ttlRemaining > 0;

  React.useEffect(() => {
    if (!shouldTickTtl) {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [shouldTickTtl]);

  React.useEffect(() => {
    prevTtlRef.current = null;
    expiryRefetchKeyRef.current = null;
  }, [normalizedPnr]);

  React.useEffect(() => {
    if (!booking || booking.status !== 'PENDING_PAYMENT' || !hasBookingTtl) {
      prevTtlRef.current = null;
      return;
    }

    const prevTtl = prevTtlRef.current;
    prevTtlRef.current = ttlRemaining;

    const snapshotKey = `${normalizedPnr}:${statusUpdatedAt}`;
    if (
      prevTtl !== null &&
      prevTtl > 0 &&
      ttlRemaining === 0 &&
      !isFetchingStatus &&
      expiryRefetchKeyRef.current !== snapshotKey
    ) {
      expiryRefetchKeyRef.current = snapshotKey;
      void refetchStatus();
    }
  }, [
    booking,
    hasBookingTtl,
    ttlRemaining,
    normalizedPnr,
    statusUpdatedAt,
    isFetchingStatus,
    refetchStatus,
  ]);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!normalizedPnr) {
    return (
      <div className="mx-auto max-w-3xl py-6">
        <div className="rounded-lg border border-border bg-surface p-6 text-center">
          <p className="text-body text-text-secondary">{t('bookingResult.missingPnr')}</p>
          <Button className="mt-4" onClick={() => navigate(BOOKING_ROUTES.FLIGHTS)}>
            {t('bookingResult.searchNewFlight')}
          </Button>
        </div>
      </div>
    );
  }

  if (statusQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy="true">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    );
  }

  if (statusQuery.isError || !booking) {
    const isNotFound =
      statusQuery.error instanceof BookingStatusError &&
      (statusQuery.error.status === 404 || statusQuery.error.code === 'BOOKING_NOT_FOUND');

    if (isNotFound) {
      return (
        <div className="mx-auto max-w-3xl py-6">
          <div className="space-y-4 rounded-lg border border-border bg-surface p-6 text-center">
            <h1 className="text-h3 font-bold text-brand-navy">
              {t('bookingResult.notFoundTitle')}
            </h1>
            <p className="text-body text-text-secondary">
              {t('bookingResult.notFoundDesc', { pnr: normalizedPnr })}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to={`${BOOKING_ROUTES.LOOKUP}?pnr=${encodeURIComponent(normalizedPnr)}`}
                className={cn(buttonVariants({ variant: 'outlineBlue' }))}
              >
                <ExternalLink className="size-4" />
                <span>{t('bookingResult.lookupBooking')}</span>
              </Link>
              <Button type="button" onClick={() => navigate(BOOKING_ROUTES.FLIGHTS)}>
                <Search className="size-4" />
                <span>{t('bookingResult.searchNewFlight')}</span>
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-3xl py-6">
        <div className="space-y-4 rounded-lg border border-semantic-danger/40 bg-surface p-6 text-center">
          <p className="text-body text-semantic-danger-foreground">
            {t('bookingResult.loadError')}
          </p>
          <Button type="button" onClick={() => void refetchStatus()}>
            <RefreshCw className="size-4" />
            <span>{t('bookingResult.retry')}</span>
          </Button>
        </div>
      </div>
    );
  }

  const uiState = resolveResultUiState(booking, ttlOptions);
  const displayStatus = uiState === 'EXPIRED' ? 'EXPIRED' : booking.status;

  const handleCopyPnr = async () => {
    try {
      await navigator.clipboard.writeText(booking.pnrCode);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setDownloadError(null);

    try {
      const savedSession = loadGuestCheckoutSession(booking.pnrCode);
      let bookingToken = savedSession?.bookingToken;
      const hadCachedToken = Boolean(bookingToken);

      const bookingStore = useBookingStore.getState();
      const matchesStoreBooking =
        bookingStore.bookingCreated?.pnrCode?.toUpperCase() === booking.pnrCode.toUpperCase();
      const lookupEmail =
        savedSession?.email ?? (matchesStoreBooking ? bookingStore.contact?.email : undefined);
      const lookupLastName =
        savedSession?.lastName ??
        (matchesStoreBooking ? bookingStore.passengers[0]?.lastName : undefined);

      const isAuthenticated = Boolean(getAuthSession().accessToken);

      const performLookup = async (): Promise<string> => {
        const lookupData = await lookupGuestBooking({
          pnrCode: booking.pnrCode,
          lastName: lookupLastName,
          email: lookupEmail,
        });
        saveGuestCheckoutSession({
          pnrCode: booking.pnrCode,
          lastName: lookupLastName,
          email: lookupEmail,
          bookingToken: lookupData.bookingToken,
          tokenExpiresAt: new Date(
            Date.now() + (lookupData.tokenExpiresInSeconds ?? 1800) * 1000,
          ).toISOString(),
        });
        return lookupData.bookingToken;
      };

      if (!bookingToken && !isAuthenticated) {
        if (!lookupLastName && !lookupEmail) {
          setDownloadError(t('bookingResult.downloadPdfAuthError'));
          return;
        }
        bookingToken = await performLookup();
      }

      let blob: Blob;
      try {
        blob = await downloadEticketPdfBlob(booking.pnrCode, bookingToken);
      } catch (err) {
        if (err instanceof DownloadPdfError && (err.status === 401 || err.status === 403)) {
          clearGuestBookingToken(booking.pnrCode);
          if (isAuthenticated && hadCachedToken) {
            blob = await downloadEticketPdfBlob(booking.pnrCode, undefined);
          } else if (!isAuthenticated && hadCachedToken && (lookupLastName || lookupEmail)) {
            bookingToken = await performLookup();
            blob = await downloadEticketPdfBlob(booking.pnrCode, bookingToken);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SanVe-ETicket-${booking.pnrCode}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (err instanceof DownloadPdfError && (err.status === 401 || err.status === 403)) {
        clearGuestBookingToken(booking.pnrCode);
        setDownloadError(t('bookingResult.downloadPdfAuthError'));
      } else {
        setDownloadError(t('bookingResult.downloadPdfError'));
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header PNR & Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5 shadow-card">
        <div>
          <p className="text-small text-text-muted">{t('bookingResult.pnrLabel')}</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-wider text-brand-navy">
              {booking.pnrCode}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyPnr()}>
              {copied ? (
                <Check className="size-4 text-semantic-success" />
              ) : (
                <Copy className="size-4" />
              )}
              <span>{copied ? t('bookingResult.copiedPnr') : t('bookingResult.copyPnr')}</span>
            </Button>
            <span className="sr-only" aria-live="polite">
              {copied ? t('bookingResult.copiedPnrAnnouncement', { pnr: booking.pnrCode }) : ''}
            </span>
          </div>
        </div>
        <StatusBadge status={displayStatus} />
      </div>

      {/* State (1): PAID_PENDING_TICKET -> Spinner + Polling 3s */}
      {uiState === 'PAID_PENDING_TICKET' && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-4 rounded-lg border border-brand-primary/30 bg-brand-primary-light p-6"
        >
          <Loader2 className="mt-0.5 size-7 shrink-0 animate-spin text-brand-primary" />
          <div className="space-y-1">
            <h1 className="text-h3 font-bold text-brand-navy">
              {t('bookingResult.pendingTicketTitle')}
            </h1>
            <p className="text-body text-text-secondary">{t('bookingResult.pendingTicketDesc')}</p>
          </div>
        </div>
      )}

      {/* State (2): TICKETED -> Banner xanh + Bảng vé 13 số + Hành trình + PDF */}
      {uiState === 'TICKETED' && (
        <div className="space-y-6">
          <div className="flex items-start gap-4 rounded-lg border border-semantic-success/40 bg-emerald-50/70 p-6">
            <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-semantic-success" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.ticketedTitle')}
              </h1>
              <p className="text-body text-text-secondary">
                {booking.contact?.email
                  ? t('bookingResult.ticketedDescWithEmail', { email: booking.contact.email })
                  : t('bookingResult.ticketedDescNoEmail')}
              </p>
            </div>
          </div>

          {booking.tickets && booking.tickets.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
              <div className="border-b border-border px-5 py-3.5">
                <h2 className="text-h3 font-bold text-brand-navy">
                  {t('bookingResult.ticketsTableTitle')}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-body">
                  <thead className="bg-surface-subtle text-small font-semibold text-text-secondary">
                    <tr>
                      <th className="px-5 py-3">{t('bookingResult.passengerCol')}</th>
                      <th className="px-5 py-3">{t('bookingResult.ticketNumberCol')}</th>
                      <th className="px-5 py-3">{t('bookingResult.seatCol')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {booking.tickets.map((tk) => (
                      <tr key={`${tk.bookingPassengerId}-${tk.bookingSegmentId}`}>
                        <td className="px-5 py-3.5 font-semibold text-text-primary">
                          {tk.passengerName}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-bold text-brand-primary">
                          {tk.formattedTicketNumber ?? tk.ticketNumber}
                        </td>
                        <td className="px-5 py-3.5 text-text-secondary">
                          {tk.seatNumber ?? '—'} ·{' '}
                          {(tk.includedBaggageKg ?? 0) + (tk.extraBaggageKg ?? 0)}kg
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {booking.segments && booking.segments.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
              <div className="border-b border-border px-5 py-3.5">
                <h2 className="text-h3 font-bold text-brand-navy">
                  {t('bookingResult.itinerarySummaryTitle')}
                </h2>
              </div>
              <div className="divide-y divide-border">
                {booking.segments.map((segment, index) => (
                  <div
                    key={`${segment.flightId}-${index}`}
                    className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Plane className="size-4 text-brand-primary" aria-hidden="true" />
                        <span className="font-bold text-brand-navy">
                          {segment.airlineName} · {segment.flightNumber}
                        </span>
                        {segment.fareFamilyName && (
                          <span className="rounded bg-brand-primary-light px-2 py-0.5 text-caption font-semibold text-brand-primary">
                            {segment.fareFamilyName}
                          </span>
                        )}
                      </div>
                      <p className="text-small text-text-secondary">
                        {segment.aircraftModel} ·{' '}
                        {formatDurationMinutes(segment.durationMinutes, t)}
                      </p>
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-body">
                      <div>
                        <p className="font-bold text-brand-navy">
                          {segment.departure.displayTime} ({segment.departure.timezoneLabel})
                        </p>
                        <p className="text-small font-semibold text-text-primary">
                          {segment.departure.airportCode} · {segment.departure.cityName}
                        </p>
                        <p className="text-caption text-text-muted">
                          {segment.departure.displayDate}
                          {segment.departure.terminal
                            ? ` · ${t('bookingResult.terminalLabel', { terminal: segment.departure.terminal })}`
                            : ''}
                        </p>
                      </div>

                      <span className="text-text-muted" aria-hidden="true">
                        →
                      </span>

                      <div className="text-right sm:text-left">
                        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:justify-start">
                          <p className="font-bold text-brand-navy">
                            {segment.arrival.displayTime} ({segment.arrival.timezoneLabel})
                          </p>
                          {segment.arrival.dayOffset > 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-caption font-semibold text-amber-800">
                              {t('bookingResult.dayBadge', { count: segment.arrival.dayOffset })}
                            </span>
                          )}
                        </div>
                        <p className="text-small font-semibold text-text-primary">
                          {segment.arrival.airportCode} · {segment.arrival.cityName}
                        </p>
                        <p className="text-caption text-text-muted">
                          {segment.arrival.displayDate}
                          {segment.arrival.terminal
                            ? ` · ${t('bookingResult.terminalLabel', { terminal: segment.arrival.terminal })}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {booking.paymentSummary && (
            <div className="rounded-lg border border-border bg-surface p-5 shadow-card">
              <h2 className="mb-3 text-h3 font-bold text-brand-navy">
                {t('bookingResult.paymentSummaryTitle')}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-small text-text-muted">
                    {t('bookingResult.paymentMethodLabel')}
                  </p>
                  <p className="font-semibold text-text-primary">
                    {booking.paymentSummary.paymentMethodLabel ??
                      booking.paymentSummary.paymentMethod ??
                      '—'}
                  </p>
                </div>
                <div>
                  <p className="text-small text-text-muted">
                    {t('bookingResult.transactionRefLabel')}
                  </p>
                  <p className="font-mono font-bold text-text-primary">
                    {booking.paymentSummary.transactionRef ?? '—'}
                  </p>
                </div>
                {typeof booking.paymentSummary.paidAmount === 'number' && (
                  <div>
                    <p className="text-small text-text-muted">
                      {t('bookingResult.paidAmountLabel')}
                    </p>
                    <p className="font-bold text-brand-navy">
                      {formatVnd(booking.paymentSummary.paidAmount)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {downloadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-semantic-danger/40 bg-red-50/70 p-4 text-body text-semantic-danger-foreground"
            >
              <XCircle className="mt-0.5 size-5 shrink-0" />
              <span>{downloadError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link to={BOOKING_ROUTES.HOME} className={cn(buttonVariants({ variant: 'outline' }))}>
              <Home className="size-4" />
              <span>{t('bookingResult.backToHome')}</span>
            </Link>
            <Link
              to={`${BOOKING_ROUTES.LOOKUP}?pnr=${encodeURIComponent(booking.pnrCode)}`}
              className={cn(buttonVariants({ variant: 'outlineBlue' }))}
            >
              <ExternalLink className="size-4" />
              <span>{t('bookingResult.manageBooking')}</span>
            </Link>
            <Button
              type="button"
              variant="accent"
              loading={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
            >
              <Download className="size-4" />
              <span>
                {downloadingPdf
                  ? t('bookingResult.downloadingPdf')
                  : t('bookingResult.downloadPdf')}
              </span>
            </Button>
          </div>
        </div>
      )}

      {/* State (3): TICKETING_FAILED -> Banner cam SLA 30p + Hotline + Mã GD */}
      {uiState === 'TICKETING_FAILED' && (
        <div className="space-y-4 rounded-lg border border-semantic-warning/50 bg-amber-50/70 p-6">
          <div className="flex items-start gap-4">
            <AlertTriangle className="mt-0.5 size-7 shrink-0 text-semantic-warning" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.ticketingFailedTitle')}
              </h1>
              <p className="text-body text-text-secondary">
                {t('bookingResult.ticketingFailedDesc', {
                  sla: booking.ticketingFailureInfo?.slaMinutes ?? 30,
                })}
              </p>
              {booking.ticketingFailureInfo?.reason && (
                <p className="text-small text-text-muted">
                  {t('bookingResult.failureReasonLabel')}: {booking.ticketingFailureInfo.reason}
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-2">
            <div>
              <p className="text-small text-text-muted">{t('bookingResult.transactionRefLabel')}</p>
              <p className="font-mono font-bold text-text-primary">
                {booking.ticketingFailureInfo?.transactionRef ??
                  booking.paymentSummary?.transactionRef ??
                  '—'}
              </p>
            </div>
            <div>
              <p className="text-small text-text-muted">{t('bookingResult.hotlineLabel')}</p>
              <p className="flex items-center gap-1.5 font-bold text-brand-primary">
                <PhoneCall className="size-4" />
                <span>{booking.ticketingFailureInfo?.supportHotline ?? '1900 888 684'}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* State (4): LATE_PAYMENT (BR-13) -> Banner cảnh báo thanh toán muộn + hoàn tiền 100% */}
      {uiState === 'LATE_PAYMENT' && (
        <div className="space-y-4 rounded-lg border border-semantic-warning/50 bg-amber-50/70 p-6">
          <div className="flex items-start gap-4">
            <AlertTriangle className="mt-0.5 size-7 shrink-0 text-semantic-warning" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.latePaymentTitle')}
              </h1>
              <p className="text-body text-text-secondary">{t('bookingResult.latePaymentDesc')}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-2">
            <div>
              <p className="text-small text-text-muted">{t('bookingResult.transactionRefLabel')}</p>
              <p className="font-mono font-bold text-text-primary">
                {booking.paymentSummary?.transactionRef ?? '—'}
              </p>
            </div>
            {typeof booking.paymentSummary?.paidAmount === 'number' && (
              <div>
                <p className="text-small text-text-muted">{t('bookingResult.refundAmountLabel')}</p>
                <p className="font-bold text-semantic-success">
                  {formatVnd(booking.paymentSummary.paidAmount)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* State (5a): Thanh toán lỗi còn TTL & được phép retry -> Banner đỏ + Thử thanh toán lại về SCR-06 */}
      {uiState === 'PAYMENT_FAILED_RETRYABLE' && (
        <div className="space-y-4 rounded-lg border border-semantic-danger/40 bg-red-50/60 p-6">
          <div className="flex items-start gap-4">
            <XCircle className="mt-0.5 size-7 shrink-0 text-semantic-danger" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.paymentFailedTitle')}
              </h1>
              <p className="text-body text-text-secondary">
                {booking.lastPaymentFailureReason ?? t('bookingResult.paymentFailedDesc')}
              </p>
              {hasBookingTtl && ttlRemaining > 0 && (
                <p className="text-small font-semibold text-semantic-danger-foreground">
                  {t('bookingResult.ttlRemainingLabel')}: {formatCountdown(ttlRemaining)}
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="accent"
              onClick={() =>
                navigate(`${BOOKING_ROUTES.CHECKOUT}?pnr=${encodeURIComponent(booking.pnrCode)}`)
              }
            >
              <RefreshCw className="size-4" />
              <span>{t('bookingResult.retryPayment')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* State (5b): Thanh toán lỗi nhưng canRetryPayment = false -> Hiện lý do lỗi, không hiện nút retry */}
      {uiState === 'PAYMENT_FAILED_NON_RETRYABLE' && (
        <div className="space-y-4 rounded-lg border border-semantic-danger/40 bg-red-50/60 p-6">
          <div className="flex items-start gap-4">
            <XCircle className="mt-0.5 size-7 shrink-0 text-semantic-danger" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.paymentFailedTitle')}
              </h1>
              <p className="text-body text-text-secondary">{booking.lastPaymentFailureReason}</p>
              <p className="text-small text-text-muted">{t('bookingResult.retryNotAllowedDesc')}</p>
              {hasBookingTtl && ttlRemaining > 0 && (
                <p className="text-small font-semibold text-brand-primary">
                  {t('bookingResult.ttlRemainingLabel')}: {formatCountdown(ttlRemaining)}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* State (5c): PENDING_PAYMENT bình thường (chưa thất bại) */}
      {uiState === 'PAYMENT_WAITING' && (
        <div className="space-y-4 rounded-lg border border-brand-primary/30 bg-brand-primary-light/60 p-6">
          <div className="flex items-start gap-4">
            <Clock className="mt-0.5 size-7 shrink-0 text-brand-primary" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.paymentWaitingTitle')}
              </h1>
              <p className="text-body text-text-secondary">
                {t('bookingResult.paymentWaitingDesc')}
              </p>
              {hasBookingTtl && ttlRemaining > 0 && (
                <p className="text-small font-semibold text-brand-primary">
                  {t('bookingResult.ttlRemainingLabel')}: {formatCountdown(ttlRemaining)}
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="accent"
              onClick={() =>
                navigate(`${BOOKING_ROUTES.CHECKOUT}?pnr=${encodeURIComponent(booking.pnrCode)}`)
              }
            >
              <span>{t('bookingResult.proceedToPayment')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* State (6): EXPIRED -> Hết hạn giữ chỗ + Tìm chuyến bay mới (/flights) */}
      {uiState === 'EXPIRED' && (
        <div className="space-y-4 rounded-lg border border-border bg-surface-subtle p-6">
          <div className="flex items-start gap-4">
            <Clock className="mt-0.5 size-7 shrink-0 text-text-muted" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.expiredTitle')}
              </h1>
              <p className="text-body text-text-secondary">{t('bookingResult.expiredDesc')}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="button" onClick={() => navigate(BOOKING_ROUTES.FLIGHTS)}>
              <Search className="size-4" />
              <span>{t('bookingResult.searchNewFlight')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* State (7): CANCELLED */}
      {uiState === 'CANCELLED' && (
        <div className="space-y-4 rounded-lg border border-border bg-surface-subtle p-6">
          <div className="flex items-start gap-4">
            <XCircle className="mt-0.5 size-7 shrink-0 text-text-muted" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.cancelledTitle')}
              </h1>
              <p className="text-body text-text-secondary">{t('bookingResult.cancelledDesc')}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="button" onClick={() => navigate(BOOKING_ROUTES.FLIGHTS)}>
              <Search className="size-4" />
              <span>{t('bookingResult.searchNewFlight')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* State (8): Các trạng thái hậu mãi / khác (DRAFT, SCHEDULE_CHANGED, REFUNDED...) */}
      {uiState === 'OTHER_STATUS' && (
        <div className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <div className="flex items-start gap-4">
            <Info className="mt-0.5 size-7 shrink-0 text-brand-primary" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.otherStatusTitle')}
              </h1>
              <p className="text-body text-text-secondary">{t('bookingResult.otherStatusDesc')}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Link
              to={`${BOOKING_ROUTES.LOOKUP}?pnr=${encodeURIComponent(booking.pnrCode)}`}
              className={cn(buttonVariants({ variant: 'outlineBlue' }))}
            >
              <ExternalLink className="size-4" />
              <span>{t('bookingResult.manageBooking')}</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
