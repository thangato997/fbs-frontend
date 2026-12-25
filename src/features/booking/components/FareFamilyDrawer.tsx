import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  Armchair,
  Briefcase,
  Check,
  Luggage,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { components } from '@/api/generated/schema';
import { Badge, Button, Drawer } from '@/components/ui';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  type FareFamilyOption,
  postRepriceItinerary,
  RepriceApiError,
  type RepriceData,
  type RepriceRequest,
} from '../api/fareApi';
import { FareRulesModal, type FareRulesTarget } from './FareRulesModal';
import { RepriceConflictModal, type RepricePriceChangePayload } from './RepriceConflictModal';

type FlightItineraryCard = components['schemas']['FlightItineraryCard'];

export interface FareFamilyLegSelection {
  itinerary: FlightItineraryCard;
  selectedFare: FareFamilyOption;
}

export interface AcceptedPriceChangePayload extends RepricePriceChangePayload {
  /** Timestamp của response 409 để tính clock offset theo BR-08. */
  serverTimestamp?: string;
}

export type FareFamilyProceedPayload = {
  itinerary: FlightItineraryCard;
  selectedFare: FareFamilyOption;
  /** Toàn bộ các leg đã được gửi trong lượt re-price (gồm cả leg hiện tại). */
  legSelections: FareFamilyLegSelection[];
} & (
  | {
      repriceData: RepriceData;
      acceptedPriceChange?: never;
    }
  | {
      acceptedPriceChange: AcceptedPriceChangePayload;
      repriceData?: never;
    }
);

export interface FareFamilyDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: FlightItineraryCard | null;
  passengers: {
    adult: number;
    child: number;
    infant: number;
  };
  /**
   * Các leg đã chọn trước đó trong cùng lượt SCR-03 (khứ hồi / multi-city).
   * Chúng sẽ được gửi chung trong một request re-price với leg hiện tại.
   */
  additionalLegs?: FareFamilyLegSelection[];
  onProceedToBooking: (payload: FareFamilyProceedPayload) => void;
  /**
   * Callback riêng khi user bấm "Chọn chuyến khác" hoặc "Quay lại danh sách chuyến bay"
   * trong modal Re-pricing 409 — tách biệt với hành động đóng drawer thông thường.
   */
  onChooseAnotherFlight?: () => void;
}

interface RepriceSnapshot {
  itinerary: FlightItineraryCard;
  selectedFare: FareFamilyOption;
  legSelections: FareFamilyLegSelection[];
}

interface RepriceMutationVariables {
  snapshot: RepriceSnapshot;
  payload: RepriceRequest;
}

interface ConflictState {
  open: boolean;
  code: 'PRICE_CHANGED' | 'OUT_OF_SEATS' | null;
  message?: string;
  repriceChange?: RepricePriceChangePayload | null;
  serverTimestamp?: string;
  snapshot?: RepriceSnapshot;
}

function hasEnoughSeats(fare: FareFamilyOption, requiredSeats: number): boolean {
  return fare.seatsAvailable > 0 && fare.seatsAvailable >= Math.max(1, requiredSeats);
}

/**
 * `FareFamilyOption` chỉ công bố tổng giá cho cả itinerary, không có giá từng physical segment.
 * Chia tổng tiền đã quote theo số segment để tổng `quotedTotalAmount` gửi lên bằng đúng giá hiển thị.
 */
function splitQuotedTotal(total: number, partCount: number, index: number): number {
  if (partCount <= 0) return 0;
  const rounded = Math.round(total);
  const base = Math.floor(rounded / partCount);
  const remainder = rounded - base * partCount;
  return base + (index < remainder ? 1 : 0);
}

function buildLegSelectedSegments(leg: FareFamilyLegSelection): RepriceRequest['selectedSegments'] {
  const { itinerary, selectedFare } = leg;
  const partCount = itinerary.segments.length;
  if (partCount === 0) return [];

  return itinerary.segments.map((segment, index) => ({
    flightId: segment.flightId,
    fareClassId: selectedFare.fareClassId,
    quotedTotalAmount: splitQuotedTotal(selectedFare.totalAllInAllPassengers, partCount, index),
  }));
}

function parsePriceChange(
  rc: Partial<RepricePriceChangePayload> | null | undefined,
): RepricePriceChangePayload | null {
  if (!rc) return null;
  if (
    typeof rc.oldTotalAmount !== 'number' ||
    typeof rc.newTotalAmount !== 'number' ||
    typeof rc.newRepriceToken !== 'string' ||
    !rc.newRepriceToken.trim() ||
    !Number.isFinite(rc.oldTotalAmount) ||
    !Number.isFinite(rc.newTotalAmount)
  ) {
    return null;
  }

  return {
    oldTotalAmount: rc.oldTotalAmount,
    newTotalAmount: rc.newTotalAmount,
    priceDifference:
      typeof rc.priceDifference === 'number' && Number.isFinite(rc.priceDifference)
        ? rc.priceDifference
        : rc.newTotalAmount - rc.oldTotalAmount,
    newRepriceToken: rc.newRepriceToken,
    expiresAt: typeof rc.expiresAt === 'string' ? rc.expiresAt : undefined,
  };
}

export function FareFamilyDrawer({
  open,
  onOpenChange,
  itinerary,
  passengers,
  additionalLegs,
  onProceedToBooking,
  onChooseAnotherFlight,
}: FareFamilyDrawerProps) {
  const { t } = useTranslation('booking');
  const { t: tCommon } = useTranslation('common');

  const [selectionState, setSelectionState] = React.useState<{
    itineraryId: string;
    fareClassId: number;
  } | null>(null);

  const [rulesTarget, setRulesTarget] = React.useState<{
    targets: FareRulesTarget[];
    fareFamilyName: string;
  } | null>(null);

  const [repriceError, setRepriceError] = React.useState<string | null>(null);

  const [conflictState, setConflictState] = React.useState<ConflictState>({
    open: false,
    code: null,
  });

  const requiredSeats = passengers.adult + passengers.child;

  const selectedFare = React.useMemo(() => {
    if (!itinerary || itinerary.fareFamilies.length === 0) return null;

    if (selectionState && selectionState.itineraryId === itinerary.itineraryId) {
      const matched = itinerary.fareFamilies.find(
        (f) => f.fareClassId === selectionState.fareClassId,
      );
      if (matched) return matched;
    }

    return (
      itinerary.fareFamilies.find((f) => f.isPopular && hasEnoughSeats(f, requiredSeats)) ??
      itinerary.fareFamilies.find((f) => hasEnoughSeats(f, requiredSeats)) ??
      itinerary.fareFamilies[0] ??
      null
    );
  }, [itinerary, selectionState, requiredSeats]);

  const repriceMutation = useMutation({
    mutationFn: (variables: RepriceMutationVariables) => postRepriceItinerary(variables.payload),
    onSuccess: (repriceData, variables) => {
      if (!open) return;
      if (itinerary?.itineraryId !== variables.snapshot.itinerary.itineraryId) return;
      onOpenChange(false);
      onProceedToBooking({
        ...variables.snapshot,
        repriceData,
      });
    },
    onError: (error: unknown, variables: RepriceMutationVariables) => {
      if (error instanceof RepriceApiError && error.status === 409 && error.conflictBody?.error) {
        const body = error.conflictBody;
        const conflict = body.error;

        if (conflict.code === 'OUT_OF_SEATS') {
          setRepriceError(null);
          setConflictState({
            open: true,
            code: 'OUT_OF_SEATS',
            message: conflict.message,
            snapshot: variables.snapshot,
          });
          return;
        }

        if (conflict.code === 'PRICE_CHANGED') {
          const change = parsePriceChange(conflict.repriceChange);
          if (change) {
            setRepriceError(null);
            setConflictState({
              open: true,
              code: 'PRICE_CHANGED',
              message: conflict.message,
              repriceChange: change,
              serverTimestamp: body.meta?.timestamp,
              snapshot: variables.snapshot,
            });
            return;
          }

          setConflictState({ open: false, code: null });
          setRepriceError(conflict.message?.trim() || t('fareFamily.repriceError'));
          return;
        }

        setConflictState({ open: false, code: null });
        setRepriceError(conflict.message?.trim() || t('fareFamily.repriceError'));
        return;
      }

      setConflictState({ open: false, code: null });
      const message = error instanceof Error ? error.message.trim() : '';
      setRepriceError(message || t('fareFamily.repriceError'));
    },
  });

  if (!itinerary) return null;

  const totalPassengers = passengers.adult + passengers.child + passengers.infant;
  const routeLabel = `${itinerary.departure.airportCode} → ${itinerary.arrival.airportCode}`;

  const handleConfirmSelection = () => {
    if (!selectedFare || repriceMutation.isPending) return;
    if (!hasEnoughSeats(selectedFare, requiredSeats)) return;

    const legSelections = [
      ...(additionalLegs ?? []).filter(
        (leg) => leg.itinerary.itineraryId !== itinerary.itineraryId,
      ),
      { itinerary, selectedFare },
    ];
    const selectedSegments = legSelections.flatMap(buildLegSelectedSegments);
    if (selectedSegments.length === 0) return;

    setRepriceError(null);
    repriceMutation.mutate({
      snapshot: { itinerary, selectedFare, legSelections },
      payload: { selectedSegments, passengers },
    });
  };

  const handleAcceptNewPrice = (repriceChange: RepricePriceChangePayload) => {
    const snapshot = conflictState.snapshot;
    if (!snapshot) return;

    setConflictState({ open: false, code: null });
    onOpenChange(false);
    onProceedToBooking({
      ...snapshot,
      acceptedPriceChange: {
        ...repriceChange,
        serverTimestamp: conflictState.serverTimestamp,
      },
    });
  };

  const handleChooseAnotherFlight = () => {
    setRepriceError(null);
    setConflictState({ open: false, code: null });
    onOpenChange(false);
    onChooseAnotherFlight?.();
  };

  const handleDrawerOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && repriceMutation.isPending) return;
    if (!nextOpen) setRepriceError(null);
    onOpenChange(nextOpen);
  };

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={handleDrawerOpenChange}
        title={t('fareFamily.drawerTitle')}
        description={t('fareFamily.drawerDescription', { route: routeLabel })}
        className="max-w-5xl"
        footer={
          <div className="flex w-full flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            {selectedFare && (
              <div>
                <p className="text-small text-text-muted">
                  {t('fareFamily.totalAllPassengers', { count: totalPassengers })}
                </p>
                <p className="text-h3 font-bold text-brand-primary">
                  {formatVnd(selectedFare.totalAllInAllPassengers)}
                </p>
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={repriceMutation.isPending}
                onClick={() => handleDrawerOpenChange(false)}
              >
                {tCommon('ui.closeDrawer')}
              </Button>
              <Button
                type="button"
                variant="accent"
                disabled={!selectedFare || !hasEnoughSeats(selectedFare, requiredSeats)}
                loading={repriceMutation.isPending}
                onClick={handleConfirmSelection}
              >
                {repriceMutation.isPending
                  ? t('fareFamily.checkingPrice')
                  : t('fareFamily.continueToPassengers')}
              </Button>
            </div>
          </div>
        }
      >
        {repriceError && (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-3 rounded-md border border-semantic-danger/40 bg-surface-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-5 shrink-0 text-semantic-danger"
                aria-hidden="true"
              />
              <p className="text-body text-text-primary">{repriceError}</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleConfirmSelection}>
              {t('fareFamily.retry')}
            </Button>
          </div>
        )}

        <div
          className={cn(
            'grid grid-cols-1 gap-4',
            itinerary.fareFamilies.length === 2 && 'md:grid-cols-2',
            itinerary.fareFamilies.length === 3 && 'md:grid-cols-3',
            itinerary.fareFamilies.length >= 4 && 'md:grid-cols-2 xl:grid-cols-4',
          )}
        >
          {itinerary.fareFamilies.map((fare) => {
            const isSelected = fare.fareClassId === selectedFare?.fareClassId;
            const isSoldOut = fare.seatsAvailable <= 0;
            const lacksSeats = !isSoldOut && !hasEnoughSeats(fare, requiredSeats);
            const isUnavailable = isSoldOut || lacksSeats;

            return (
              <div
                key={fare.fareClassId}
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
                        isUnavailable ? 'text-semantic-danger-foreground' : 'text-semantic-warning',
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
                      <Briefcase className="mt-0.5 size-4 shrink-0 text-brand-primary" />
                      <span>{t('fareFamily.carryOn', { kg: fare.carryOnKg })}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Luggage
                        className={cn(
                          'mt-0.5 size-4 shrink-0',
                          fare.checkedBaggageKg > 0 ? 'text-semantic-success' : 'text-text-muted',
                        )}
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
                      />
                      <span>
                        {fare.seatSelectionFree
                          ? t('fareFamily.freeSeat')
                          : t('fareFamily.paidSeat')}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      {fare.refundable ? (
                        <RotateCcw className="mt-0.5 size-4 shrink-0 text-semantic-success" />
                      ) : (
                        <X className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                      )}
                      <span>
                        {fare.refundable
                          ? t('fareFamily.refundableWithFee', {
                              fee: formatVnd(fare.refundFee ?? 0),
                            })
                          : t('fareFamily.nonRefundable')}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      {fare.exchangeable ? (
                        <RefreshCw className="mt-0.5 size-4 shrink-0 text-semantic-success" />
                      ) : (
                        <X className="mt-0.5 size-4 shrink-0 text-semantic-danger" />
                      )}
                      <span>
                        {fare.exchangeable
                          ? (fare.exchangeFee ?? 0) > 0
                            ? t('fareFamily.exchangeableWithFee', {
                                fee: formatVnd(fare.exchangeFee ?? 0),
                              })
                            : t('fareFamily.exchangeableFree')
                          : t('fareFamily.nonExchangeable')}
                      </span>
                    </li>
                    {fare.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        {item.included ? (
                          <Check className="mt-0.5 size-4 shrink-0 text-semantic-success" />
                        ) : (
                          <X className="mt-0.5 size-4 shrink-0 text-text-muted" />
                        )}
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 space-y-2 pt-3">
                  <button
                    type="button"
                    disabled={repriceMutation.isPending}
                    onClick={() =>
                      setRulesTarget({
                        targets: itinerary.segments.map((segment) => ({
                          flightId: segment.flightId,
                          fareClassId: fare.fareClassId,
                          flightNumber: segment.flightNumber,
                        })),
                        fareFamilyName: fare.fareFamilyName,
                      })
                    }
                    className="w-full text-center text-small font-semibold text-brand-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {t('fareFamily.viewFareRules')}
                  </button>

                  <Button
                    type="button"
                    variant={isSelected ? 'default' : 'outlineBlue'}
                    disabled={isUnavailable || repriceMutation.isPending}
                    onClick={() => {
                      setRepriceError(null);
                      setSelectionState({
                        itineraryId: itinerary.itineraryId,
                        fareClassId: fare.fareClassId,
                      });
                    }}
                    className="w-full"
                  >
                    {isSelected ? t('fareFamily.selectedPackage') : t('fareFamily.selectPackage')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Drawer>

      <FareRulesModal
        open={rulesTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setRulesTarget(null);
        }}
        targets={rulesTarget?.targets ?? []}
        fareFamilyName={rulesTarget?.fareFamilyName ?? ''}
      />

      <RepriceConflictModal
        open={conflictState.open}
        onOpenChange={(nextOpen) => setConflictState((prev) => ({ ...prev, open: nextOpen }))}
        conflictCode={conflictState.code}
        message={conflictState.message}
        repriceChange={conflictState.repriceChange}
        onAcceptNewPrice={handleAcceptNewPrice}
        onChooseAnotherFlight={handleChooseAnotherFlight}
      />
    </>
  );
}
