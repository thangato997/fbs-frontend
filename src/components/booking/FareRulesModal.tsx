import { useQuery } from '@tanstack/react-query';
import { Briefcase, RefreshCw, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fetchFlightFareRules } from '@/api/fareApi';
import { Button, Modal, Skeleton } from '@/components/ui';

export interface FareRulesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flightId: number | null;
  fareClassId: number | null;
  fareFamilyName: string;
}

export function FareRulesModal({
  open,
  onOpenChange,
  flightId,
  fareClassId,
  fareFamilyName,
}: FareRulesModalProps) {
  const { t } = useTranslation('common');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['fare-rules', flightId, fareClassId],
    queryFn: () => fetchFlightFareRules(flightId!, fareClassId!),
    enabled: open && flightId !== null && fareClassId !== null,
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('fareFamily.fareRulesTitle', { name: fareFamilyName })}
      className="max-w-2xl"
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {t('ui.closeDialog')}
        </Button>
      }
    >
      {isLoading && (
        <div className="space-y-3" aria-busy="true">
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
            Thử lại
          </Button>
        </div>
      )}

      {data && (
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          <section className="rounded-lg border border-border bg-surface-subtle p-4">
            <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
              <Briefcase className="size-4 text-brand-primary" aria-hidden="true" />
              <span>{t('fareFamily.baggageSection')}</span>
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-body text-text-secondary">
              {data.baggage.carryOnNote && <li>{data.baggage.carryOnNote}</li>}
              {data.baggage.checkedBaggageNote && <li>{data.baggage.checkedBaggageNote}</li>}
            </ul>
          </section>

          <section className="rounded-lg border border-border bg-surface-subtle p-4">
            <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
              <RotateCcw className="size-4 text-brand-primary" aria-hidden="true" />
              <span>{t('fareFamily.refundSection')}</span>
            </h3>
            <p className="text-body text-text-secondary">{data.refundPolicy.summaryText}</p>
          </section>

          <section className="rounded-lg border border-border bg-surface-subtle p-4">
            <h3 className="mb-2 flex items-center gap-2 text-body font-bold text-brand-navy">
              <RefreshCw className="size-4 text-brand-primary" aria-hidden="true" />
              <span>{t('fareFamily.exchangeSection')}</span>
            </h3>
            <p className="text-body text-text-secondary">{data.exchangePolicy.summaryText}</p>
          </section>

          {data.localizedSections.map((section) => (
            <section
              key={section.title}
              className="rounded-lg border border-border bg-surface p-4"
            >
              <h3 className="mb-2 text-body font-bold text-text-primary">{section.title}</h3>
              <ul className="list-disc space-y-1 pl-5 text-small text-text-secondary">
                {section.rules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}
