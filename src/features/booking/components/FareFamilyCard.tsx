import { Armchair, Briefcase, Check, Luggage, RefreshCw, RotateCcw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, Button } from '@/components/ui';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FareFamilyOption } from '../api/fareApi';
import { hasEnoughSeats } from '../fareHelpers';

export interface FareFamilyCardProps {
  fare: FareFamilyOption;
  isSelected: boolean;
  requiredSeats: number;
  disabled?: boolean;
  onSelect: () => void;
  onViewRules: () => void;
}

export function FareFamilyCard({
  fare,
  isSelected,
  requiredSeats,
  disabled = false,
  onSelect,
  onViewRules,
}: FareFamilyCardProps) {
  const { t } = useTranslation('booking');

  const isSoldOut = fare.seatsAvailable <= 0;
  const lacksSeats = !isSoldOut && !hasEnoughSeats(fare, requiredSeats);
  const isUnavailable = isSoldOut || lacksSeats;

  const refundLabel = !fare.refundable
    ? t('fareFamily.nonRefundable')
    : fare.refundFee === 0
      ? t('fareFamily.refundableFree')
      : typeof fare.refundFee === 'number' && fare.refundFee > 0
        ? t('fareFamily.refundableWithFee', { fee: formatVnd(fare.refundFee) })
        : t('fareFamily.refundAllowed');

  const exchangeLabel = !fare.exchangeable
    ? t('fareFamily.nonExchangeable')
    : fare.exchangeFee === 0
      ? t('fareFamily.exchangeableFree')
      : typeof fare.exchangeFee === 'number' && fare.exchangeFee > 0
        ? t('fareFamily.exchangeableWithFee', { fee: formatVnd(fare.exchangeFee) })
        : t('fareFamily.exchangeAllowed');

  return (
    <div
      data-slot="fare-family-card"
      className={cn(
        'flex flex-col justify-between rounded-lg border p-4 transition-all',
        isSelected
          ? 'border-2 border-brand-primary bg-brand-primary-light/30 shadow-sm'
          : 'border-border bg-surface hover:border-brand-primary/50',
        isUnavailable && 'opacity-60',
      )}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-h3 font-bold text-brand-navy">{fare.fareFamilyName}</h3>
            <p className="text-small text-text-muted">{fare.cabinClass}</p>
          </div>
          {fare.isPopular && (
            <Badge variant="default" className="bg-brand-primary text-white">
              {t('fareFamily.popularBadge')}
            </Badge>
          )}
        </div>

        <div className="border-b border-border pb-3">
          <p className="text-h2 font-bold text-brand-primary">
            {formatVnd(fare.totalAllInPerAdult)}
          </p>
          <p className="text-small text-text-muted">{t('fareFamily.allInPerAdult')}</p>
          <p
            className={cn(
              'mt-1 text-small font-semibold',
              isUnavailable ? 'text-semantic-danger-foreground' : 'text-semantic-warning-foreground',
            )}
          >
            {isSoldOut
              ? t('fareFamily.soldOut')
              : lacksSeats
                ? t('fareFamily.notEnoughSeats', {
                    count: fare.seatsAvailable,
                    required: Math.max(1, requiredSeats),
                  })
                : t('fareFamily.seatsLeft', { count: fare.seatsAvailable })}
          </p>
        </div>

        <ul className="space-y-2.5 text-small text-text-primary">
          <li className="flex items-start gap-2">
            <Briefcase className="mt-0.5 size-4 shrink-0 text-brand-primary" aria-hidden="true" />
            <span>{t('fareFamily.carryOn', { kg: fare.carryOnKg })}</span>
          </li>
          <li className="flex items-start gap-2">
            <Luggage
              className={cn(
                'mt-0.5 size-4 shrink-0',
                fare.checkedBaggageKg > 0 ? 'text-semantic-success' : 'text-text-muted',
              )}
              aria-hidden="true"
            />
            <span>
              {fare.checkedBaggageKg > 0
                ? t('fareFamily.checkedBaggage', { kg: fare.checkedBaggageKg })
                : t('fareFamily.noCheckedBaggage')}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Armchair
              className={cn(
                'mt-0.5 size-4 shrink-0',
                fare.seatSelectionFree ? 'text-semantic-success' : 'text-text-muted',
              )}
              aria-hidden="true"
            />
            <span>
              {fare.seatSelectionFree ? t('fareFamily.freeSeat') : t('fareFamily.paidSeat')}
            </span>
          </li>
          <li className="flex items-start gap-2">
            {fare.refundable ? (
              <RotateCcw
                className="mt-0.5 size-4 shrink-0 text-semantic-success"
                aria-hidden="true"
              />
            ) : (
              <X className="mt-0.5 size-4 shrink-0 text-semantic-danger" aria-hidden="true" />
            )}
            <span>{refundLabel}</span>
          </li>
          <li className="flex items-start gap-2">
            {fare.exchangeable ? (
              <RefreshCw
                className="mt-0.5 size-4 shrink-0 text-semantic-success"
                aria-hidden="true"
              />
            ) : (
              <X className="mt-0.5 size-4 shrink-0 text-semantic-danger" aria-hidden="true" />
            )}
            <span>{exchangeLabel}</span>
          </li>
          {fare.highlights.map((item, idx) => (
            <li key={`${item.text}-${idx}`} className="flex items-start gap-2">
              {item.included ? (
                <Check
                  className="mt-0.5 size-4 shrink-0 text-semantic-success"
                  aria-hidden="true"
                />
              ) : (
                <X className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden="true" />
              )}
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 space-y-2 pt-3">
        <button
          type="button"
          disabled={disabled}
          onClick={onViewRules}
          className="w-full text-center text-small font-semibold text-brand-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('fareFamily.viewFareRules')}
        </button>

        <Button
          type="button"
          variant={isSelected ? 'default' : 'outlineBlue'}
          disabled={isUnavailable || disabled}
          onClick={onSelect}
          className="w-full"
        >
          {isSelected ? t('fareFamily.selectedPackage') : t('fareFamily.selectPackage')}
        </Button>
      </div>
    </div>
  );
}
