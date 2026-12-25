import { useQuery } from '@tanstack/react-query';
import { Briefcase, RefreshCw, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Skeleton } from '@/components/ui';
import { formatVnd } from '@/lib/format';
import { fetchFlightFareRules } from '../api/fareApi';

export interface FareRulesTarget {
  flightId: number;
  fareClassId: number;
  flightNumber?: string;
}

export interface FareRulesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targets: FareRulesTarget[];
  fareFamilyName: string;
}

export function FareRulesModal({
  open,
  onOpenChange,
  targets,
  fareFamilyName,
}: FareRulesModalProps) {
  const { t, i18n } = useTranslation('booking');
  const { t: tCommon } = useTranslation('common');

  const targetKey = targets.map((target) => `${target.flightId}:${target.fareClassId}`).join(',');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['fare-rules', targetKey, i18n.language],
    queryFn: () =>
      Promise.all(
        targets.map((target) => fetchFlightFareRules(target.flightId, target.fareClassId)),
      ),
    enabled: open && targets.length > 0,
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('fareFamily.fareRulesTitle', { name: fareFamilyName })}
      className="max-w-2xl"
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {tCommon('ui.closeDialog')}
        </Button>
      }
    >
      {isLoading && (
        <div className="space-y-3" aria-busy="true">
          <p className="text-small text-text-muted">{t('fareFamily.fareRulesLoading')}</p>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {isError && (
        <div className="space-y-3 rounded-md border border-semantic-danger/40 bg-surface-subtle p-4">
          <p className="text-body text-semantic-danger-foreground">
            {t('fareFamily.fareRulesError')}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            {t('fareFamily.retry')}
          </Button>
        </div>
      )}

      {data && (
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {data.map((rule, index) => {
            const target = targets[index];

            const carryOnLine =
              rule.baggage.carryOnNote?.trim() ||
              (typeof rule.baggage.carryOnKg === 'number'
                ? t('fareFamily.carryOn', { kg: rule.baggage.carryOnKg })
                : null);

            const checkedLine =
              rule.baggage.checkedBaggageNote?.trim() ||
              (typeof rule.baggage.checkedBaggageKg === 'number'
                ? rule.baggage.checkedBaggageKg > 0
                  ? t('fareFamily.checkedBaggage', { kg: rule.baggage.checkedBaggageKg })
                  : t('fareFamily.noCheckedBaggage')
                : null);

            const baggageLines = [carryOnLine, checkedLine].filter((line): line is string =>
              Boolean(line),
            );

            const refundLines: string[] = [];
            if (rule.refundPolicy.summaryText?.trim()) {
              refundLines.push(rule.refundPolicy.summaryText);
            } else if (rule.refundPolicy.allowed === false) {
              refundLines.push(t('fareFamily.nonRefundable'));
            } else if (rule.refundPolicy.allowed === true) {
              refundLines.push(t('fareFamily.refundAllowed'));
              if (typeof rule.refundPolicy.feeBefore24h === 'number') {
                refundLines.push(
                  t('fareFamily.refundFeeBefore24h', {
                    fee: formatVnd(rule.refundPolicy.feeBefore24h),
                  }),
                );
              }
              if (typeof rule.refundPolicy.feeWithin24h === 'number') {
                refundLines.push(
                  t('fareFamily.refundFeeWithin24h', {
                    fee: formatVnd(rule.refundPolicy.feeWithin24h),
                  }),
                );
              }
              if (rule.refundPolicy.serviceFeeNonRefundable) {
                refundLines.push(t('fareFamily.serviceFeeNonRefundable'));
              }
            }

            const exchangeLines: string[] = [];
            const exchangeSummary = rule.exchangePolicy.summaryText?.trim();
            if (exchangeSummary) {
              exchangeLines.push(exchangeSummary);
              if (typeof rule.exchangePolicy.minimumHoursBeforeDeparture === 'number') {
                const hours = rule.exchangePolicy.minimumHoursBeforeDeparture;
                const mentionsHours = new RegExp(
                  `(?<!\\d)${hours}\\s*(?:giờ|gio|h|hours?)(?![\\p{L}\\p{N}])`,
                  'iu',
                ).test(exchangeSummary);
                if (!mentionsHours) {
                  exchangeLines.push(t('fareFamily.exchangeMinimumHours', { hours }));
                }
              }
            } else if (rule.exchangePolicy.allowed === false) {
              exchangeLines.push(t('fareFamily.nonExchangeable'));
            } else if (rule.exchangePolicy.allowed === true) {
              exchangeLines.push(t('fareFamily.exchangeAllowed'));
              if (typeof rule.exchangePolicy.feeBeforeFlight === 'number') {
                exchangeLines.push(
                  t('fareFamily.exchangeFeeBeforeFlight', {
                    fee: formatVnd(rule.exchangePolicy.feeBeforeFlight),
                  }),
                );
              }
              if (typeof rule.exchangePolicy.minimumHoursBeforeDeparture === 'number') {
                exchangeLines.push(
                  t('fareFamily.exchangeMinimumHours', {
                    hours: rule.exchangePolicy.minimumHoursBeforeDeparture,
                  }),
                );
              }
              if (rule.exchangePolicy.fareDifferenceRule?.trim()) {
                exchangeLines.push(rule.exchangePolicy.fareDifferenceRule);
              }
            }

            const hasAnyRule =
              baggageLines.length > 0 ||
              refundLines.length > 0 ||
              exchangeLines.length > 0 ||
              rule.localizedSections.length > 0;

            return (
              <div key={`${targetKey}-${index}`} className="space-y-4">
                {targets.length > 1 && (
                  <p className="text-body font-bold text-text-primary">
                    {t('fareFamily.segmentRulesTitle', {
                      flight: target?.flightNumber ?? String(target?.flightId ?? ''),
                    })}
                  </p>
                )}

                {baggageLines.length > 0 && (
                  <section className="rounded-lg border border-border bg-surface-subtle p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
                      <Briefcase className="size-4 text-brand-primary" aria-hidden="true" />
                      <span>{t('fareFamily.baggageSection')}</span>
                    </h3>
                    <ul className="list-disc space-y-1 pl-5 text-body text-text-secondary">
                      {baggageLines.map((line, lineIndex) => (
                        <li key={lineIndex}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {refundLines.length > 0 && (
                  <section className="rounded-lg border border-border bg-surface-subtle p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
                      <RotateCcw className="size-4 text-brand-primary" aria-hidden="true" />
                      <span>{t('fareFamily.refundSection')}</span>
                    </h3>
                    <div className="space-y-1 text-body text-text-secondary">
                      {refundLines.map((line, lineIndex) => (
                        <p key={lineIndex}>{line}</p>
                      ))}
                    </div>
                  </section>
                )}

                {exchangeLines.length > 0 && (
                  <section className="rounded-lg border border-border bg-surface-subtle p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
                      <RefreshCw className="size-4 text-brand-primary" aria-hidden="true" />
                      <span>{t('fareFamily.exchangeSection')}</span>
                    </h3>
                    <div className="space-y-1 text-body text-text-secondary">
                      {exchangeLines.map((line, lineIndex) => (
                        <p key={lineIndex}>{line}</p>
                      ))}
                    </div>
                  </section>
                )}

                {rule.localizedSections.map((section, sectionIndex) => (
                  <section
                    key={`${section.title}-${sectionIndex}`}
                    className="rounded-lg border border-border bg-surface p-4"
                  >
                    <h3 className="mb-2 text-body font-bold text-text-primary">{section.title}</h3>
                    <ul className="list-disc space-y-1 pl-5 text-small text-text-secondary">
                      {section.rules.map((item, itemIndex) => (
                        <li key={itemIndex}>{item}</li>
                      ))}
                    </ul>
                  </section>
                ))}

                {!hasAnyRule && (
                  <p className="rounded-md border border-border bg-surface-subtle p-4 text-body text-text-muted">
                    {t('fareFamily.fareRulesEmpty')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
