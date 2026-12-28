import * as PopoverPrimitive from '@radix-ui/react-popover';
import { ChevronDown, Minus, Plus, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { MAX_NON_INFANT_PASSENGERS } from '../searchSchema';

export interface PassengerCounts {
  adult: number;
  child: number;
  infant: number;
}

export interface PassengerStepperProps {
  id: string;
  label: string;
  value: PassengerCounts;
  onChange: (counts: PassengerCounts) => void;
  error?: string;
  className?: string;
  variant?: 'default' | 'inline';
  hideErrorMessage?: boolean;
}

type PassengerKey = 'adult' | 'child' | 'infant';
type PassengerType = 'ADT' | 'CHD' | 'INF';

const PASSENGER_ROWS: ReadonlyArray<{
  key: PassengerKey;
  type: PassengerType;
}> = [
  { key: 'adult', type: 'ADT' },
  { key: 'child', type: 'CHD' },
  { key: 'infant', type: 'INF' },
];

export function PassengerStepper({
  id,
  label,
  value,
  onChange,
  error,
  className,
  variant = 'default',
  hideErrorMessage = false,
}: PassengerStepperProps) {
  const { t } = useTranslation('flight');
  const errorId = `${id}-error`;
  const isInline = variant === 'inline';
  const nonInfantCount = value.adult + value.child;
  const passengerSummary = t('search.passengersSummary', {
    adult: t('search.passengerSummary.adult', { count: value.adult }),
    child: t('search.passengerSummary.child', { count: value.child }),
    infant: t('search.passengerSummary.infant', { count: value.infant }),
  });

  const update = (key: PassengerKey, delta: number) => {
    const next: PassengerCounts = { ...value, [key]: value[key] + delta };

    if (key === 'adult') {
      next.adult = Math.max(1, next.adult);
      // BR-02: each infant requires an accompanying adult.
      next.infant = Math.min(next.infant, next.adult);
    }

    if (key === 'child' || key === 'adult') {
      // BR-03: at most 9 non-infant passengers.
      if (next.adult + next.child > MAX_NON_INFANT_PASSENGERS) {
        return;
      }
    }

    if (key === 'infant') {
      next.infant = Math.max(0, Math.min(next.infant, next.adult));
    }

    onChange(next);
  };

  const isIncreaseDisabled = (key: PassengerKey): boolean => {
    if (key === 'adult') {
      return nonInfantCount >= MAX_NON_INFANT_PASSENGERS;
    }
    if (key === 'child') {
      return nonInfantCount >= MAX_NON_INFANT_PASSENGERS;
    }
    return value.infant >= value.adult;
  };

  const isDecreaseDisabled = (key: PassengerKey): boolean => {
    if (key === 'adult') {
      return value.adult <= 1;
    }
    return value[key] <= 0;
  };

  return (
    <div
      className={cn(isInline ? 'flex w-auto flex-col' : 'flex w-full flex-col gap-1.5', className)}
    >
      <label
        id={`${id}-label`}
        htmlFor={id}
        className={cn(isInline ? 'sr-only' : 'text-body font-semibold text-text-primary')}
      >
        {label}
      </label>

      <PopoverPrimitive.Root>
        <PopoverPrimitive.Trigger asChild>
          {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props -- aria-invalid is a global ARIA state used to expose the form error on the popover trigger */}
          <button
            id={id}
            type="button"
            aria-labelledby={`${id}-label ${id}-value`}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            data-slot="passenger-stepper-trigger"
            className={cn(
              isInline
                ? 'inline-flex h-9 w-auto items-center gap-2 rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-left text-body font-medium text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                : 'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-body text-text-primary transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
              error &&
                (isInline
                  ? 'border-semantic-danger bg-semantic-danger/5 focus-visible:ring-semantic-danger'
                  : 'border-semantic-danger focus-visible:border-semantic-danger focus-visible:ring-semantic-danger'),
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Users
                className={cn(
                  'size-4 shrink-0',
                  isInline ? 'text-brand-primary' : 'text-text-muted',
                )}
                aria-hidden="true"
              />
              <span id={`${id}-value`} className="truncate">
                {passengerSummary}
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={4}
            aria-label={label}
            className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-4 shadow-floating outline-none"
          >
            <div className="flex flex-col gap-4">
              {PASSENGER_ROWS.map(({ key, type }) => {
                const count = value[key];
                const typeLabel = t(`search.passengerTypes.${type}`);
                return (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-body font-semibold text-text-primary">{typeLabel}</p>
                      <p className="text-small text-text-muted">
                        {t(`search.passengerHints.${type}`)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => update(key, -1)}
                        disabled={isDecreaseDisabled(key)}
                        aria-label={t('search.decreasePassenger', { type: typeLabel })}
                        className="inline-flex size-8 items-center justify-center rounded-full border border-border text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
                      >
                        <Minus className="size-4" aria-hidden="true" />
                      </button>
                      <span
                        aria-live="polite"
                        className="w-6 text-center text-body font-bold text-text-primary"
                      >
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => update(key, 1)}
                        disabled={isIncreaseDisabled(key)}
                        aria-label={t('search.increasePassenger', { type: typeLabel })}
                        className="inline-flex size-8 items-center justify-center rounded-full border border-border text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-col gap-1.5 rounded-md bg-surface-subtle px-3 py-2.5">
                <p className="text-small text-text-secondary">{t('search.infantRuleNote')}</p>
                <p className="text-small font-medium text-text-muted">
                  {t('search.maxPassengersNote', { count: nonInfantCount })}
                </p>
              </div>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {error && !hideErrorMessage ? (
        <p
          id={errorId}
          role="alert"
          className="text-small font-medium text-semantic-danger-foreground"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
