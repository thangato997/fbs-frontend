import { useMutation } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Drawer } from '@/components/ui';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  type FareFamilyOption,
  postRepriceItinerary,
  RepriceApiError,
  type RepriceRequest,
} from '../api/fareApi';
import {
  type AcceptedPriceChangePayload,
  buildLegSelectedSegments,
  buildLegSelections,
  calcTotalAllLegsAmount,
  type FareFamilyLegSelection,
  type FareFamilyProceedPayload,
  type FlightItineraryCard,
  hasEnoughSeats,
  parsePriceChange,
} from '../fareHelpers';
import { FareFamilyCard } from './FareFamilyCard';
import { FareRulesModal, type FareRulesTarget } from './FareRulesModal';
import { RepriceConflictModal, type RepricePriceChangePayload } from './RepriceConflictModal';

export type { AcceptedPriceChangePayload, FareFamilyLegSelection, FareFamilyProceedPayload };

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
   * Chế độ hoạt động:
   * - `reprice` (mặc định): gọi API re-price rồi chuyển sang `SCR-04`.
   * - `select`: chỉ chọn gói giá cho chặng đi (`ROUND_TRIP`) mà chưa gọi re-price.
   */
  mode?: 'reprice' | 'select';
  /** Nhãn tùy chỉnh cho nút xác nhận ở footer (ví dụ khi chọn chặng đi khứ hồi). */
  confirmLabel?: string;
  /** Callback khi chọn xong gói giá ở chế độ `mode="select"`. */
  onSelectFare?: (selection: FareFamilyLegSelection) => void;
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

interface FareFamilyDrawerSessionProps extends Omit<
  FareFamilyDrawerProps,
  'itinerary' | 'open' | 'onSelectFare'
> {
  itinerary: FlightItineraryCard;
  selectionState: { itineraryId: string; fareClassId: number } | null;
  onSelectFareOption: (itineraryId: string, fareClassId: number) => void;
  onConfirmSelectFare?: (selection: FareFamilyLegSelection) => void;
}

function FareFamilyDrawerSession({
  onOpenChange,
  itinerary,
  passengers,
  additionalLegs,
  mode = 'reprice',
  confirmLabel,
  onProceedToBooking,
  onChooseAnotherFlight,
  selectionState,
  onSelectFareOption,
  onConfirmSelectFare,
}: FareFamilyDrawerSessionProps) {
  const { t } = useTranslation('booking');
  const { t: tCommon } = useTranslation('common');

  const [rulesTarget, setRulesTarget] = React.useState<{
    targets: FareRulesTarget[];
    fareFamilyName: string;
  } | null>(null);

  const [repriceError, setRepriceError] = React.useState<string | null>(null);

  const [conflictState, setConflictState] = React.useState<ConflictState>({
    open: false,
    code: null,
  });

  const isActiveSessionRef = React.useRef(true);
  React.useEffect(() => {
    isActiveSessionRef.current = true;
    return () => {
      isActiveSessionRef.current = false;
    };
  }, []);

  const requiredSeats = passengers.adult + passengers.child;

  const selectedFare = React.useMemo(() => {
    if (itinerary.fareFamilies.length === 0) return null;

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
    onSuccess: (result, variables) => {
      if (!isActiveSessionRef.current) return;
      onOpenChange(false);
      onProceedToBooking({
        ...variables.snapshot,
        repriceData: result.data,
        serverTimestamp: result.serverTimestamp,
      });
    },
    onError: (error: unknown, variables: RepriceMutationVariables) => {
      if (!isActiveSessionRef.current) return;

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

  const totalPassengers = passengers.adult + passengers.child + passengers.infant;
  const routeLabel = `${itinerary.departure.airportCode} → ${itinerary.arrival.airportCode}`;
  const previewLegSelections = selectedFare
    ? buildLegSelections(itinerary, selectedFare, additionalLegs)
    : [];
  const hasMultipleLegs = previewLegSelections.length > 1;
  const totalAllLegsAmount = calcTotalAllLegsAmount(previewLegSelections);

  const handleConfirmSelection = () => {
    if (!selectedFare || repriceMutation.isPending) return;
    if (!hasEnoughSeats(selectedFare, requiredSeats)) return;

    if (mode === 'select') {
      onOpenChange(false);
      onConfirmSelectFare?.({ itinerary, selectedFare });
      return;
    }

    const legSelections = buildLegSelections(itinerary, selectedFare, additionalLegs);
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
        open
        onOpenChange={handleDrawerOpenChange}
        title={t('fareFamily.drawerTitle')}
        description={t('fareFamily.drawerDescription', { route: routeLabel })}
        className="max-w-5xl"
        footer={
          <div className="flex w-full flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            {selectedFare && (
              <div>
                <p className="text-small text-text-muted">
                  {hasMultipleLegs
                    ? t('fareFamily.totalAllLegsPassengers', {
                        legs: previewLegSelections.length,
                        count: totalPassengers,
                      })
                    : t('fareFamily.totalAllPassengers', { count: totalPassengers })}
                </p>
                <p className="text-h3 font-bold text-brand-primary">
                  {formatVnd(totalAllLegsAmount)}
                </p>
                {hasMultipleLegs && (
                  <p className="text-micro text-text-muted">
                    {t('fareFamily.currentLegAmount', {
                      route: routeLabel,
                      amount: formatVnd(selectedFare.totalAllInAllPassengers),
                    })}
                  </p>
                )}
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
                  : (confirmLabel ?? t('fareFamily.continueToPassengers'))}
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
          {itinerary.fareFamilies.map((fare) => (
            <FareFamilyCard
              key={fare.fareClassId}
              fare={fare}
              isSelected={fare.fareClassId === selectedFare?.fareClassId}
              requiredSeats={requiredSeats}
              disabled={repriceMutation.isPending}
              onSelect={() => {
                setRepriceError(null);
                onSelectFareOption(itinerary.itineraryId, fare.fareClassId);
              }}
              onViewRules={() =>
                setRulesTarget({
                  targets: itinerary.segments.map((segment) => ({
                    flightId: segment.flightId,
                    fareClassId: fare.fareClassId,
                    flightNumber: segment.flightNumber,
                  })),
                  fareFamilyName: fare.fareFamilyName,
                })
              }
            />
          ))}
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

export function FareFamilyDrawer({
  open,
  itinerary,
  onOpenChange,
  passengers,
  additionalLegs,
  mode,
  confirmLabel,
  onSelectFare,
  onProceedToBooking,
  onChooseAnotherFlight,
}: FareFamilyDrawerProps) {
  const [selectionState, setSelectionState] = React.useState<{
    itineraryId: string;
    fareClassId: number;
  } | null>(null);

  if (!open || !itinerary) return null;

  return (
    <FareFamilyDrawerSession
      key={itinerary.itineraryId}
      itinerary={itinerary}
      onOpenChange={onOpenChange}
      passengers={passengers}
      additionalLegs={additionalLegs}
      mode={mode}
      confirmLabel={confirmLabel}
      onProceedToBooking={onProceedToBooking}
      onChooseAnotherFlight={onChooseAnotherFlight}
      selectionState={selectionState}
      onSelectFareOption={(itineraryId, fareClassId) =>
        setSelectionState({ itineraryId, fareClassId })
      }
      onConfirmSelectFare={onSelectFare}
    />
  );
}
