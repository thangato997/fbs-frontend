import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  PhoneCall,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import {
  type BookingLookupData,
  type BookingStatusData,
  downloadEticketPdfBlob,
  fetchBookingStatus,
  loadGuestCheckoutSession,
  saveGuestCheckoutSession,
} from '@/api/bookingResultApi';
import { apiClient } from '@/api/client';
import { Button, Skeleton, StatusBadge } from '@/components/ui';
import { formatVnd } from '@/lib/format';

export type ResultUiState =
  | 'PAID_PENDING_TICKET'
  | 'TICKETED'
  | 'TICKETING_FAILED'
  | 'LATE_PAYMENT'
  | 'PAYMENT_FAILED_RETRYABLE'
  | 'EXPIRED';

export function resolveResultUiState(data: BookingStatusData): ResultUiState {
  switch (data.status) {
    case 'PAID_PENDING_TICKET':
      return 'PAID_PENDING_TICKET';
    case 'TICKETED':
      return 'TICKETED';
    case 'TICKETING_FAILED':
      return 'TICKETING_FAILED';
    case 'LATE_PAYMENT':
      return 'LATE_PAYMENT';
    case 'PENDING_PAYMENT':
      return 'PAYMENT_FAILED_RETRYABLE';
    case 'EXPIRED':
    case 'CANCELLED':
    default:
      return 'EXPIRED';
  }
}

export function BookingResultPage() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { pnrCode = '' } = useParams<{ pnrCode: string }>();
  const normalizedPnr = pnrCode.trim().toUpperCase();

  const [copied, setCopied] = React.useState(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);

  const statusQuery = useQuery({
    queryKey: ['booking-status', normalizedPnr],
    queryFn: () => fetchBookingStatus(normalizedPnr),
    enabled: normalizedPnr.length > 0,
    refetchInterval: (query) => {
      const currentStatus = query.state.data?.status;
      if (currentStatus === 'PAID_PENDING_TICKET') {
        const intervalSec = query.state.data?.pollingIntervalSeconds ?? 3;
        return Math.max(1000, intervalSec * 1000);
      }
      return false;
    },
  });

  if (!normalizedPnr) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-lg border border-border bg-surface p-6 text-center">
          <p className="text-body text-text-secondary">{t('bookingResult.missingPnr')}</p>
          <Button className="mt-4" onClick={() => navigate('/')}>
            {t('bookingResult.searchNewFlight')}
          </Button>
        </div>
      </div>
    );
  }

  if (statusQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8" aria-busy="true">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    );
  }

  if (statusQuery.isError || !statusQuery.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="space-y-4 rounded-lg border border-semantic-danger/40 bg-surface p-6 text-center">
          <p className="text-body text-semantic-danger-foreground">{t('bookingResult.loadError')}</p>
          <Button type="button" onClick={() => void statusQuery.refetch()}>
            <RefreshCw className="size-4" />
            <span>Thử lại</span>
          </Button>
        </div>
      </div>
    );
  }

  const booking = statusQuery.data;
  const uiState = resolveResultUiState(booking);

  const handleCopyPnr = async () => {
    try {
      await navigator.clipboard.writeText(booking.pnrCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const savedSession = loadGuestCheckoutSession(booking.pnrCode);
      let bookingToken = savedSession?.bookingToken;

      if (!bookingToken && savedSession && (savedSession.lastName || savedSession.email)) {
        const lookupRes = await apiClient.post<{ success: true; data: BookingLookupData }>(
          '/public/bookings/lookup',
          {
            pnrCode: booking.pnrCode,
            lastName: savedSession.lastName,
            email: savedSession.email,
          },
        );
        bookingToken = lookupRes.data.data.bookingToken;
        saveGuestCheckoutSession({ ...savedSession, bookingToken });
      }

      const blob = await downloadEticketPdfBlob(booking.pnrCode, bookingToken);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SanVe-ETicket-${booking.pnrCode}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      {/* Header PNR & Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5 shadow-card">
        <div>
          <p className="text-small text-text-muted">{t('bookingResult.pnrLabel')}</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-wider text-brand-navy">
              {booking.pnrCode}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyPnr()}
            >
              {copied ? (
                <Check className="size-4 text-semantic-success" />
              ) : (
                <Copy className="size-4" />
              )}
              <span>{copied ? t('bookingResult.copiedPnr') : t('bookingResult.copyPnr')}</span>
            </Button>
          </div>
        </div>
        <StatusBadge status={booking.status} />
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
            <p className="text-body text-text-secondary">
              {t('bookingResult.pendingTicketDesc')}
            </p>
          </div>
        </div>
      )}

      {/* State (2): TICKETED -> Banner xanh + Bảng vé 13 số + PDF */}
      {uiState === 'TICKETED' && (
        <div className="space-y-6">
          <div className="flex items-start gap-4 rounded-lg border border-semantic-success/40 bg-emerald-50/70 p-6">
            <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-semantic-success" />
            <div className="space-y-1">
              <h1 className="text-h3 font-bold text-brand-navy">
                {t('bookingResult.ticketedTitle')}
              </h1>
              <p className="text-body text-text-secondary">
                {t('bookingResult.ticketedDesc', {
                  email: booking.contact?.email ?? 'email',
                })}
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

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link to={`/lookup?pnr=${booking.pnrCode}`}>
              <Button type="button" variant="outlineBlue">
                <ExternalLink className="size-4" />
                <span>{t('bookingResult.manageBooking')}</span>
              </Button>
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
              <p className="text-body text-text-secondary">
                {t('bookingResult.latePaymentDesc')}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-2">
            <div>
              <p className="text-small text-text-muted">{t('bookingResult.transactionRefLabel')}</p>
              <p className="font-mono font-bold text-text-primary">
                {booking.paymentSummary?.transactionRef ?? '—'}
              </p>
            </div>
            {booking.paymentSummary?.paidAmount && (
              <div>
                <p className="text-small text-text-muted">Số tiền ghi nhận hoàn 100%</p>
                <p className="font-bold text-semantic-success">
                  {formatVnd(booking.paymentSummary.paidAmount)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* State (5): Thanh toán lỗi còn TTL -> Banner đỏ + Thử thanh toán lại về SCR-06 */}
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
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="accent"
              onClick={() => navigate(`/booking/checkout?pnr=${booking.pnrCode}`)}
            >
              <RefreshCw className="size-4" />
              <span>{t('bookingResult.retryPayment')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* State (6): EXPIRED -> Hết hạn giữ chỗ + Tìm chuyến bay mới */}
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
            <Button type="button" onClick={() => navigate('/')}>
              <Search className="size-4" />
              <span>{t('bookingResult.searchNewFlight')}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
