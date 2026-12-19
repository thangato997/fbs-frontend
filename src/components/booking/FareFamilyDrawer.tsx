import { useMutation } from '@tanstack/react-query';
import { Armchair, Briefcase, Check, Luggage, RefreshCw, RotateCcw, X } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  type FareFamilyOption,
  postRepriceItinerary,
  RepriceApiError,
  type RepriceData,
} from '@/api/fareApi';
import type { components } from '@/api/generated/schema';
import { FareRulesModal } from '@/components/booking/FareRulesModal';
import {
  RepriceConflictModal,
  type RepricePriceChangePayload,
} from '@/components/booking/RepriceConflictModal';
import { Badge, Button, Drawer } from '@/components/ui';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';

type FlightItineraryCard = components['schemas']['FlightItineraryCard'];

export interface FareFamilyDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: FlightItineraryCard | null;
  passengers: {
    adult: number;
    child: number;
    infant: number;
  };
  onProceedToBooking: (payload: {
    itinerary: FlightItineraryCard;
    selectedFare: FareFamilyOption;
    repriceData: RepriceData;
  }) => void;
  /**
   * Callback riêng khi user bấm "Chọn chuyến khác" hoặc "Quay lại danh sách chuyến bay"
   * trong modal Re-pricing 409 — tách biệt với hành động đóng drawer thông thường.
   */
  onChooseAnotherFlight?: () => void;
}

export function FareFamilyDrawer({
  open,
  onOpenChange,
  itinerary,
  passengers,
  onProceedToBooking,
  onChooseAnotherFlight,
}: FareFamilyDrawerProps) {
  const { t } = useTranslation('common');

  const [selectionState, setSelectionState] = React.useState<{
    itineraryId: string;
    fareClassId: number;
  } | null>(null);

  const [rulesTarget, setRulesTarget] = React.useState<{
    flightId: number;
    fareClassId: number;
    fareFamilyName: string;
  } | null>(null);

  const [conflictState, setConflictState] = React.useState<{
    open: boolean;
    code: 'PRICE_CHANGED' | 'OUT_OF_SEATS' | null;
    message?: string;
    repriceChange?: RepricePriceChangePayload | null;
  }>({
    open: false,
    code: null,
  });

  const primaryFlightId = itinerary?.segments[0]?.flightId ?? 0;

  const selectedFare = React.useMemo(() => {
    if (!itinerary || itinerary.fareFamilies.length === 0) return null;

    if (selectionState && selectionState.itineraryId === itinerary.itineraryId) {
      const matched = itinerary.fareFamilies.find(
        (f) => f.fareClassId === selectionState.fareClassId,
      );
      if (matched) return matched;
    }

    return (
      itinerary.fareFamilies.find((f) => f.isPopular && f.seatsAvailable > 0) ??
      itinerary.fareFamilies.find((f) => f.seatsAvailable > 0) ??
      itinerary.fareFamilies[0] ??
      null
    );
  }, [itinerary, selectionState]);

  const repriceMutation = useMutation({
    mutationFn: postRepriceItinerary,
    onSuccess: (repriceData) => {
      if (!itinerary || !selectedFare) return;
      onOpenChange(false);
      onProceedToBooking({
        itinerary,
        selectedFare,
        repriceData,
      });
    },
    onError: (error: unknown) => {
      if (error instanceof RepriceApiError && error.status === 409 && error.conflictBody?.error) {
        const rc = error.conflictBody.error.repriceChange;
        setConflictState({
          open: true,
          code: error.conflictBody.error.code,
          message: error.conflictBody.error.message,
          repriceChange:
            rc &&
            typeof rc.oldTotalAmount === 'number' &&
            typeof rc.newTotalAmount === 'number' &&
            typeof rc.newRepriceToken === 'string'
              ? {
                  oldTotalAmount: rc.oldTotalAmount,
                  newTotalAmount: rc.newTotalAmount,
                  priceDifference: rc.priceDifference ?? rc.newTotalAmount - rc.oldTotalAmount,
                  newRepriceToken: rc.newRepriceToken,
                  expiresAt: rc.expiresAt,
                }
              : null,
        });
      }
    },
  });

  if (!itinerary) return null;

  const totalPassengers = passengers.adult + passengers.child + passengers.infant;
  const routeLabel = `${itinerary.departure.airportCode} → ${itinerary.arrival.airportCode}`;

  const handleConfirmSelection = () => {
    if (!selectedFare || !primaryFlightId) return;
    repriceMutation.mutate({
      selectedSegments: [
        {
          flightId: primaryFlightId,
          fareClassId: selectedFare.fareClassId,
          quotedTotalAmount: selectedFare.totalAllInAllPassengers,
        },
      ],
      passengers,
    });
  };

  const handleAcceptNewPrice = (newToken: string, newAmount: number) => {
    if (!itinerary || !selectedFare) return;
    setConflictState({ open: false, code: null });
    onOpenChange(false);

    const syntheticReprice: RepriceData = {
      repriceToken: newToken,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      priceChanged: true,
      isInternational: itinerary.isInternational,
      segments: itinerary.segments.map((seg) => ({
        flightId: seg.flightId,
        fareClassId: selectedFare.fareClassId,
        fareFamilyName: selectedFare.fareFamilyName,
        flightNumber: seg.flightNumber,
        airlineCode: seg.airlineCode,
        airlineName: seg.airlineName,
        aircraftModel: seg.aircraftModel,
        departure: seg.departure,
        arrival: seg.arrival,
        seatsAvailable: selectedFare.seatsAvailable,
      })),
      priceBreakdown: {
        totalBaseFare: selectedFare.baseFare,
        totalTaxAndSurcharge: selectedFare.taxAmount + selectedFare.surcharge,
        totalServiceFee: selectedFare.serviceFee,
        totalAllInAmount: newAmount,
        currency: selectedFare.currency ?? 'VND',
        passengerBreakdown: [],
      },
    };

    onProceedToBooking({
      itinerary,
      selectedFare: { ...selectedFare, totalAllInAllPassengers: newAmount },
      repriceData: syntheticReprice,
    });
  };

  const handleChooseAnotherFlight = () => {
    setConflictState({ open: false, code: null });
    onOpenChange(false);
    onChooseAnotherFlight?.();
  };

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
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
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('ui.closeDrawer')}
              </Button>
              <Button
                type="button"
                variant="accent"
                disabled={!selectedFare || selectedFare.seatsAvailable <= 0}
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

            return (
              <div
                key={fare.fareClassId}
                data-slot="fare-family-card"
                className={cn(
                  'flex flex-col justify-between rounded-lg border p-4 transition-all',
                  isSelected
                    ? 'border-2 border-brand-primary bg-brand-primary-light/30 shadow-sm'
                    : 'border-border bg-surface hover:border-brand-primary/50',
                  isSoldOut && 'opacity-60',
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
                        isSoldOut ? 'text-semantic-danger-foreground' : 'text-semantic-warning',
                      )}
                    >
                      {isSoldOut
                        ? t('fareFamily.soldOut')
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
                    onClick={() =>
                      setRulesTarget({
                        flightId: primaryFlightId,
                        fareClassId: fare.fareClassId,
                        fareFamilyName: fare.fareFamilyName,
                      })
                    }
                    className="w-full text-center text-small font-semibold text-brand-primary underline-offset-4 hover:underline"
                  >
                    {t('fareFamily.viewFareRules')}
                  </button>

                  <Button
                    type="button"
                    variant={isSelected ? 'default' : 'outlineBlue'}
                    disabled={isSoldOut}
                    onClick={() =>
                      setSelectionState({
                        itineraryId: itinerary.itineraryId,
                        fareClassId: fare.fareClassId,
                      })
                    }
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
        flightId={rulesTarget?.flightId ?? null}
        fareClassId={rulesTarget?.fareClassId ?? null}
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
