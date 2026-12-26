import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';

export interface FlightCardSkeletonProps {
  count?: number;
}

export function FlightCardSkeleton({ count = 5 }: FlightCardSkeletonProps) {
  const { t } = useTranslation('flight');

  return (
    <div
      role="status"
      aria-label={t('results.states.loadingLabel')}
      className="flex flex-col gap-4"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          data-testid="flight-card-skeleton"
          className="rounded-xl border border-border bg-surface p-4 shadow-card sm:p-5"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2.5 md:w-44">
              <Skeleton className="size-7 rounded-md" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>

            <div className="flex flex-1 items-center justify-between gap-4 md:justify-center">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-14" />
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="flex flex-1 max-w-32 flex-col items-center gap-1.5">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-1 w-full rounded-full" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="flex flex-col items-end space-y-1.5">
                <Skeleton className="h-5 w-14" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 md:w-44 md:flex-col md:items-end">
              <div className="space-y-1.5 md:flex md:flex-col md:items-end">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-9 w-32 rounded-md md:w-full" />
            </div>
          </div>

          <div className="mt-3 border-t border-border pt-2.5">
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
      ))}
    </div>
  );
}
