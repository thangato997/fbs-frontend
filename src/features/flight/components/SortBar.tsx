import { CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { FlightSortBy } from '../api';
import { SORT_OPTIONS } from '../searchFilters';

export interface SortBarProps {
  sortBy: FlightSortBy;
  onSortChange: (nextSort: FlightSortBy) => void;
  activeFilterCount: number;
  onOpenMobileFilters: () => void;
}

export function SortBar({
  sortBy,
  onSortChange,
  activeFilterCount,
  onOpenMobileFilters,
}: SortBarProps) {
  const { t } = useTranslation('flight');

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-card md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenMobileFilters}
          className="lg:hidden"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span>{t('results.filters.openMobile')}</span>
          {activeFilterCount > 0 ? (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand-primary text-micro font-bold text-white">
              {activeFilterCount}
            </span>
          ) : null}
        </Button>

        <span className="text-small font-medium text-text-muted">{t('results.sort.label')}</span>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t('results.sort.label')}
        >
          {SORT_OPTIONS.map((option) => {
            const isActive = sortBy === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSortChange(option)}
                className={cn(
                  'rounded-full px-3 py-1 text-micro font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                  isActive
                    ? 'bg-brand-primary text-white'
                    : 'bg-surface-subtle text-text-secondary hover:bg-brand-primary-light hover:text-brand-primary',
                )}
              >
                {t(`results.sort.options.${option}`)}
              </button>
            );
          })}
        </div>
      </div>

      <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-semantic-success/10 px-2.5 py-1 text-micro font-bold text-semantic-success-foreground">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        {t('results.sort.allInBadge')}
      </span>
    </div>
  );
}
