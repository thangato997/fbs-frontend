import { AlertTriangle, ArrowRight, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui';
import { formatVnd } from '@/lib/format';

export interface RepricePriceChangePayload {
  oldTotalAmount: number;
  newTotalAmount: number;
  priceDifference: number;
  newRepriceToken: string;
  expiresAt?: string;
}

export interface RepriceConflictModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflictCode: 'PRICE_CHANGED' | 'OUT_OF_SEATS' | null;
  message?: string;
  repriceChange?: RepricePriceChangePayload | null;
  onAcceptNewPrice: (newToken: string, newAmount: number) => void;
  onChooseAnotherFlight: () => void;
}

export function RepriceConflictModal({
  open,
  onOpenChange,
  conflictCode,
  message,
  repriceChange,
  onAcceptNewPrice,
  onChooseAnotherFlight,
}: RepriceConflictModalProps) {
  const { t } = useTranslation('common');

  if (!conflictCode) return null;

  const isPriceChanged = conflictCode === 'PRICE_CHANGED' && Boolean(repriceChange);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        isPriceChanged ? t('fareFamily.repriceChangedTitle') : t('fareFamily.outOfSeatsTitle')
      }
      description={
        isPriceChanged
          ? t('fareFamily.repriceChangedDesc')
          : (message ?? t('fareFamily.outOfSeatsDesc'))
      }
      footer={
        isPriceChanged && repriceChange ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onChooseAnotherFlight();
              }}
            >
              {t('fareFamily.chooseAnotherFlight')}
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={() =>
                onAcceptNewPrice(repriceChange.newRepriceToken, repriceChange.newTotalAmount)
              }
            >
              {t('fareFamily.acceptNewPrice')}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onChooseAnotherFlight();
            }}
          >
            {t('fareFamily.backToResults')}
          </Button>
        )
      }
    >
      {isPriceChanged && repriceChange ? (
        <div className="space-y-4">
          {message && (
            <div className="flex items-start gap-2.5 rounded-md border border-semantic-warning/40 bg-surface-subtle p-3">
              <AlertTriangle
                className="mt-0.5 size-5 shrink-0 text-semantic-warning"
                aria-hidden="true"
              />
              <p className="text-body text-text-primary">{message}</p>
            </div>
          )}

          <div className="grid grid-cols-1 items-center gap-3 rounded-lg border border-border bg-surface-subtle p-4 sm:grid-cols-[1fr_auto_1fr]">
            <div>
              <p className="text-small text-text-muted">{t('fareFamily.oldPrice')}</p>
              <p className="text-h3 font-semibold text-text-secondary line-through">
                {formatVnd(repriceChange.oldTotalAmount)}
              </p>
            </div>

            <ArrowRight className="mx-auto size-5 text-brand-primary" aria-hidden="true" />

            <div>
              <p className="text-small text-text-muted">{t('fareFamily.newPrice')}</p>
              <p className="text-h3 font-bold text-brand-primary">
                {formatVnd(repriceChange.newTotalAmount)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md bg-brand-primary-light px-4 py-2.5">
            <span className="text-body font-semibold text-brand-navy">
              {t('fareFamily.priceDifference')}
            </span>
            <span className="text-body font-bold text-brand-primary">
              {repriceChange.priceDifference >= 0 ? '+' : ''}
              {formatVnd(repriceChange.priceDifference)}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-md border border-semantic-danger/40 bg-surface-subtle p-4">
          <XCircle className="mt-0.5 size-5 shrink-0 text-semantic-danger" aria-hidden="true" />
          <p className="text-body text-text-primary">{message ?? t('fareFamily.outOfSeatsDesc')}</p>
        </div>
      )}
    </Modal>
  );
}
