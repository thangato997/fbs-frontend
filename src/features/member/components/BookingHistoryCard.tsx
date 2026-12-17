import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { Toast } from '@/components/ui/toast';
import { formatVnd } from '@/lib/format';
import { calcServerClockOffset, getRemainingTtlSeconds } from '@/lib/passengerRules';
import { cn } from '@/lib/utils';
import {
  downloadMemberEticket,
  fetchMemberBookings,
  MEMBER_BOOKING_TABS,
  memberQueryKeys,
  type MemberBookingItem,
  type MemberBookingTab,
} from '../api';

const PAGE_SIZE = 10;

function formatCountdown(totalSeconds: number): string {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function useTtlCountdown(expiresAt: string | null | undefined, clockOffsetMs: number) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const expiryMs = new Date(expiresAt).getTime();
    const timer = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (Number.isFinite(expiryMs) && nextNow + clockOffsetMs >= expiryMs) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, clockOffsetMs]);

  return expiresAt ? getRemainingTtlSeconds(expiresAt, clockOffsetMs, nowMs) : null;
}

interface MemberBookingRowProps {
  item: MemberBookingItem;
  clockOffsetMs: number;
  onDownloadError: () => void;
}

function MemberBookingRow({ item, clockOffsetMs, onDownloadError }: MemberBookingRowProps) {
  const { t } = useTranslation('member');
  const [isDownloading, setIsDownloading] = useState(false);
  const remainingSeconds = useTtlCountdown(item.ttlExpiresAt, clockOffsetMs);
  const isHoldExpired = Boolean(item.ttlExpiresAt) && remainingSeconds !== null && remainingSeconds <= 0;

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const blob = await downloadMemberEticket(item.pnrCode);
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = `eticket-${item.pnrCode}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      onDownloadError();
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="font-mono text-body font-bold text-brand-primary">
            {t('bookings.pnrLabel', { pnr: item.pnrCode })}
          </p>
          <StatusBadge status={item.status} showIcon={false} />
        </div>

        <p className="text-body font-medium text-text-primary">
          {item.routeSummary} · {item.flightNumber} | {item.departureLocal} ·{' '}
          {item.departureDateLabel} ({item.timezoneLabel})
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {typeof item.passengerCount === 'number' ? (
            <span className="text-small text-text-muted">
              {t('bookings.passengerCount', { count: item.passengerCount })}
            </span>
          ) : null}
          {item.ttlExpiresAt && remainingSeconds !== null ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-small font-medium',
                isHoldExpired ? 'text-semantic-danger-foreground' : 'text-semantic-warning-foreground',
              )}
            >
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              {isHoldExpired
                ? t('bookings.ttlExpired')
                : t('bookings.ttlRemaining', {
                    time: formatCountdown(remainingSeconds),
                  })}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
        <p className="text-headline font-bold text-semantic-danger">
          {formatVnd(item.grandTotal)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {item.availableActions.map((action) => {
            if (action === 'MANAGE_BOOKING') {
              return (
                <Button
                  key={action}
                  asChild
                  variant="outlineBlue"
                  size="sm"
                  className="h-[34px] rounded-md px-4 text-button font-bold"
                >
                  <Link to={`/lookup?pnr=${encodeURIComponent(item.pnrCode)}`}>
                    {t('bookings.actions.MANAGE_BOOKING')}
                  </Link>
                </Button>
              );
            }

            if (action === 'CONTINUE_PAYMENT') {
              if (isHoldExpired) {
                return (
                  <Button
                    key={action}
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled
                    className="h-[34px] rounded-md px-4 text-button font-bold text-text-primary"
                  >
                    {t('bookings.actions.CONTINUE_PAYMENT')}
                  </Button>
                );
              }
              return (
                <Button
                  key={action}
                  asChild
                  variant="accent"
                  size="sm"
                  className="h-[34px] rounded-md px-4 text-button font-bold text-text-primary"
                >
                  <Link to={`/booking/checkout?pnr=${encodeURIComponent(item.pnrCode)}`}>
                    {t('bookings.actions.CONTINUE_PAYMENT')}
                  </Link>
                </Button>
              );
            }

            if (action === 'DOWNLOAD_ETICKET') {
              return (
                <Button
                  key={action}
                  type="button"
                  variant="outlineBlue"
                  size="sm"
                  className="h-[34px] rounded-md px-4 text-button font-bold"
                  loading={isDownloading}
                  disabled={isDownloading}
                  onClick={() => {
                    void handleDownload();
                  }}
                >
                  {isDownloading
                    ? t('bookings.actions.downloading')
                    : t('bookings.actions.DOWNLOAD_ETICKET')}
                </Button>
              );
            }

            return null;
          })}
        </div>
      </div>
    </li>
  );
}

export function BookingHistoryCard() {
  const { t } = useTranslation('member');
  const user = useAuthSessionStore((state) => state.user);
  const userId = user?.id ?? null;
  const [activeTab, setActiveTab] = useState<MemberBookingTab>('UPCOMING');
  const [page, setPage] = useState(0);
  const [downloadErrorVisible, setDownloadErrorVisible] = useState(false);
  const tabRefs = useRef<Record<MemberBookingTab, HTMLButtonElement | null>>({
    UPCOMING: null,
    COMPLETED: null,
    CANCELLED: null,
  });

  const bookingsQuery = useQuery({
    queryKey: memberQueryKeys.bookings(userId, activeTab, page, PAGE_SIZE),
    queryFn: () => fetchMemberBookings(activeTab, page, PAGE_SIZE),
  });

  const result = bookingsQuery.data;
  const bookingsData = result?.data;
  const clockOffsetMs = result?.serverTimestamp
    ? calcServerClockOffset(result.serverTimestamp)
    : 0;

  useEffect(() => {
    if (!downloadErrorVisible) return;
    const timer = window.setTimeout(() => setDownloadErrorVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [downloadErrorVisible]);

  const selectTab = (tab: MemberBookingTab) => {
    setActiveTab(tab);
    setPage(0);
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentTab: MemberBookingTab,
  ) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const currentIndex = MEMBER_BOOKING_TABS.indexOf(currentTab);
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex =
      (currentIndex + delta + MEMBER_BOOKING_TABS.length) % MEMBER_BOOKING_TABS.length;
    const nextTab = MEMBER_BOOKING_TABS[nextIndex];
    if (!nextTab) return;
    selectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const tabCounts = bookingsData?.tabCounts ?? {
    UPCOMING: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  const items = bookingsData?.items ?? [];
  const pagination = bookingsData?.pagination;

  return (
    <>
      <Card className="gap-3.5 rounded-[10px] border-border p-5 shadow-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-h3 font-bold leading-6 text-text-primary">
              {t('bookings.title')}
            </h2>
            <p className="text-small text-text-muted">{t('bookings.subtitle')}</p>
          </div>

          <div
            role="tablist"
            aria-label={t('bookings.tabsLabel')}
            className="flex flex-wrap items-center gap-2"
          >
            {MEMBER_BOOKING_TABS.map((tab) => {
              const isActive = tab === activeTab;
              return (
                <button
                  key={tab}
                  ref={(element) => {
                    tabRefs.current[tab] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`member-bookings-tab-${tab}`}
                  aria-selected={isActive}
                  aria-controls={isActive ? `member-bookings-panel-${tab}` : undefined}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => selectTab(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, tab)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-micro font-bold leading-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isActive
                      ? 'bg-brand-primary text-white'
                      : 'bg-surface-subtle text-text-secondary hover:bg-border/60',
                  )}
                >
                  {t(`bookings.tabs.${tab}`, { count: tabCounts[tab] })}
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="tabpanel"
          id={`member-bookings-panel-${activeTab}`}
          aria-labelledby={`member-bookings-tab-${activeTab}`}
          className="flex flex-col gap-3"
        >
          {bookingsQuery.isLoading ? (
            <div className="flex flex-col gap-2" aria-hidden="true">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : bookingsQuery.isError ? (
            <div className="flex flex-col items-start gap-2 rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2">
              <p role="alert" className="text-body font-medium text-semantic-danger-foreground">
                {t('bookings.loadError')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void bookingsQuery.refetch()}
              >
                {t('bookings.retry')}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-1 rounded-md border border-dashed border-border bg-surface-subtle px-4 py-8 text-center">
              <p className="text-body font-semibold text-text-primary">
                {t(`bookings.empty.${activeTab}`)}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {items.map((item) => (
                <MemberBookingRow
                  key={`${item.bookingId}-${item.pnrCode}`}
                  item={item}
                  clockOffsetMs={clockOffsetMs}
                  onDownloadError={() => setDownloadErrorVisible(true)}
                />
              ))}
            </ul>
          )}

          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 0}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                {t('bookings.pagination.previous')}
              </Button>
              <span className="text-small text-text-muted">
                {t('bookings.pagination.pageInfo', {
                  page: page + 1,
                  totalPages: pagination.totalPages,
                })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages - 1}
                onClick={() =>
                  setPage((current) =>
                    Math.min(Math.max(0, pagination.totalPages - 1), current + 1),
                  )
                }
              >
                {t('bookings.pagination.next')}
              </Button>
            </div>
          ) : null}
        </div>
      </Card>

      {downloadErrorVisible ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-end px-4">
          <Toast
            variant="error"
            title={t('bookings.downloadError')}
            onClose={() => setDownloadErrorVisible(false)}
            className="pointer-events-auto"
          />
        </div>
      ) : null}
    </>
  );
}
