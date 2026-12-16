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

  const booking = statusQuery.
