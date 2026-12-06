import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

export type BookingStepNumber = 1 | 2 | 3 | 4;

export interface BookingStepperProps {
  currentStep: BookingStepNumber;
  stepHrefs?: Partial<Record<BookingStepNumber, string>>;
  onStepClick?: (step: BookingStepNumber) => void;
  className?: string;
}

const BOOKING_STEPS: ReadonlyArray<{
  step: BookingStepNumber;
  labelKey:
    | 'stepper.steps.search'
    | 'stepper.steps.passengers'
    | 'stepper.steps.addons'
    | 'stepper.steps.payment';
  path: string;
}> = [
  { step: 1, labelKey: 'stepper.steps.search', path: '/flights' },
  { step: 2, labelKey: 'stepper.steps.passengers', path: '/booking/passengers' },
  { step: 3, labelKey: 'stepper.steps.addons', path: '/booking/addons' },
  { step: 4, labelKey: 'stepper.steps.payment', path: '/booking/checkout' },
];

export function BookingStepper({
  currentStep,
  stepHrefs,
  onStepClick,
  className,
}: BookingStepperProps) {
  const { t } = useTranslation();
  const activeStepMeta = BOOKING_STEPS.find((item) => item.step === currentStep);

  return (
    <section
      aria-label={t('stepper.ariaLabel')}
      className={cn('w-full border-b border-border bg-surface', className)}
    >
      <div className="mx-auto max-w-sanve px-4 py-3 md:py-4">
        {/* Mobile compact header indicator (< 768px) */}
        <div className="mb-2 flex items-center justify-between gap-2 md:hidden">
          <span className="text-small font-semibold text-brand-primary">
            {t('stepper.stepOf', { current: currentStep, total: BOOKING_STEPS.length })}
          </span>
          {activeStepMeta ? (
            <span className="truncate text-small font-semibold text-text-primary">
              {t(activeStepMeta.labelKey)}
            </span>
          ) : null}
        </div>

        <ol className="flex w-full items-center justify-between gap-1 sm:gap-2">
          {BOOKING_STEPS.map((item, index) => {
            const isCompleted = item.step < currentStep;
            const isCurrent = item.step === currentStep;
            const isLast = index === BOOKING_STEPS.length - 1;
            const label = t(item.labelKey);
            const targetHref = stepHrefs?.[item.step] ?? item.path;

            const circle = (
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-small font-bold transition-colors md:h-8 md:w-8',
                  isCompleted && 'bg-semantic-success text-white',
                  isCurrent && 'bg-brand-primary text-white ring-4 ring-brand-primary-light',
                  !isCompleted &&
                    !isCurrent &&
                    'border border-border-default bg-surface-subtle text-text-muted',
                )}
              >
                {isCompleted ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <span>{item.step}</span>
                )}
              </span>
            );

            return (
              <li
                key={item.step}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn('flex min-w-0 items-center', isLast ? 'shrink-0' : 'flex-1')}
              >
                {isCompleted ? (
                  <Link
                    to={targetHref}
                    onClick={() => onStepClick?.(item.step)}
                    className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {circle}
                    <span className="sr-only text-body font-medium text-text-primary hover:text-brand-primary md:not-sr-only md:inline md:truncate">
                      {label}
                    </span>
                  </Link>
                ) : (
                  <div className="flex min-w-0 items-center gap-2">
                    {circle}
                    <span
                      className={cn(
                        'sr-only text-body md:not-sr-only md:inline md:truncate',
                        isCurrent ? 'font-bold text-brand-primary' : 'font-medium text-text-muted',
                      )}
                    >
                      {label}
                    </span>
                  </div>
                )}

                {!isLast ? (
                  <div
                    aria-hidden="true"
                    className={cn(
                      'mx-1.5 h-0.5 flex-1 rounded-full sm:mx-3',
                      isCompleted ? 'bg-semantic-success' : 'bg-border-default',
                    )}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
