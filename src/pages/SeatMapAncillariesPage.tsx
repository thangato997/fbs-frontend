import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Luggage, ShieldCheck, Utensils } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import {
  fetchFlightAncillaries,
  fetchSeatMap,
  getOrCreateBookingSessionId,
  postHoldSeat,
  SeatHoldConflictError,
} from '@/api/seatAncillaryApi';
import { SeatTile, type SeatTileVisualState } from '@/components/booking/SeatTile';
import { Badge, Button, Card } from '@/components/ui';
import {
  type BookingPassengerForSeat,
  getExitRowRestrictionReason,
} from '@/features/booking/seatSafety';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface SeatAncillariesRouteState {
  flights?: Array<{
    flightId: number;
    origin: string;
    destination: string;
    departureDateIso: string;
    durationMinutes: number;
    aircraftModel: string;
  }>;
  passengers?: BookingPassengerForSeat[];
  baseFareTotal?: number;
}

const DEFAULT_FLIGHTS = [
  {
    flightId: 10214,
    origin: 'SGN',
    destination: 'HAN',
    departureDateIso: '2026-12-30',
    durationMinutes: 130,
    aircraftModel: 'Airbus A321',
  },
];

const DEFAULT_PASSENGERS: BookingPassengerForSeat[] = [
  {
    id: 'pax_1',
    fullName: 'NGUYEN VAN A',
    passengerType: 'ADT',
    dateOfBirth: '1992-05-10',
    hasInfantAttached: false,
  },
];

export function SeatMapAncillariesPage() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as SeatAncillariesRouteState | null) ?? null;

  const flights = routeState?.flights?.length ? routeState.flights : DEFAULT_FLIGHTS;
  const passengers = routeState?.passengers?.length ? routeState.passengers : DEFAULT_PASSENGERS;
  const baseFareTotal = routeState?.baseFareTotal ?? 2090000;

  const [sessionId] = React.useState<string>(() => getOrCreateBookingSessionId());
  const [activeFlightIndex, setActiveFlightIndex] = React.useState(0);
  const [activePassengerId, setActivePassengerId] = React.useState(passengers[0]?.id ?? 'pax_1');

  // key: `${flightId}_${passengerId}`
  const [selectedSeats, setSelectedSeats] = React.useState<
    Record<string, { seatNumber: string; extraFee: number }>
  >({});
  const [occupiedOverride, setOccupiedOverride] = React.useState<Record<string, boolean>>({});
  const [selectedBaggage, setSelectedBaggage] = React.useState<
    Record<string, { code: string; price: number }>
  >({});
  const [selectedMeals, setSelectedMeals] = React.useState<
    Record<string, { code: string; price: number }>
  >({});
  const [selectedInsurance, setSelectedInsurance] = React.useState<boolean>(false);
  const [toast, setToast] = React.useState<{ type: 'warning' | 'error'; message: string } | null>(
    null,
  );

  const activeFlight = flights[activeFlightIndex] ?? flights[0]!;
  const activePassenger =
    passengers.find((p) => p.id === activePassengerId) ?? passengers[0]!;
  const selectionKey = `${activeFlight.flightId}_${activePassenger.id}`;

  const seatMapQuery = useQuery({
    queryKey: ['seat-map', activeFlight.flightId, sessionId],
    queryFn: () => fetchSeatMap(activeFlight.flightId, sessionId),
  });

  const ancillariesQuery = useQuery({
    queryKey: ['ancillaries', activeFlight.flightId],
    queryFn: () => fetchFlightAncillaries(activeFlight.flightId),
  });

  const holdSeatMutation = useMutation({
    mutationFn: (vars: { seatNumber: string; extraFee: number }) =>
      postHoldSeat(activeFlight.flightId, {
        seatNumber: vars.seatNumber,
        sessionId,
      }),
    onSuccess: (_data, vars) => {
      setSelectedSeats((prev) => ({
        ...prev,
        [selectionKey]: { seatNumber: vars.seatNumber, extraFee: vars.extraFee },
      }));
      setToast(null);
    },
    onError: (err: unknown, vars) => {
      if (err instanceof SeatHoldConflictError) {
        setOccupiedOverride((prev) => ({
          ...prev,
          [`${activeFlight.flightId}_${vars.seatNumber}`]: true,
        }));
        setToast({
          type: 'error',
          message: t('seatAncillaries.seatConflict409Toast', { seat: vars.seatNumber }),
        });
      }
    },
  });

  const handleSeatClick = (seat: {
    seatNumber: string;
    seatType: string;
    status: string;
    extraFee: number;
  }) => {
    if (activePassenger.passengerType === 'INF') return;

    const overrideKey = `${activeFlight.flightId}_${seat.seatNumber}`;
    if (seat.status !== 'AVAILABLE' || occupiedOverride[overrideKey]) {
      return;
    }

    if (seat.seatType === 'EXIT_ROW') {
      const restriction = getExitRowRestrictionReason(
        activePassenger,
        activeFlight.departureDateIso,
      );
      if (restriction) {
        const messageMap = {
          CHD: t('seatAncillaries.exitRowRestrictedCHD'),
          INF_ATTACHED: t('seatAncillaries.exitRowRestrictedINF'),
          AGE_60_PLUS: t('seatAncillaries.exitRowRestrictedSenior'),
        } as const;
        setToast({ type: 'warning', message: messageMap[restriction] });
        return;
      }
    }

    holdSeatMutation.mutate({
      seatNumber: seat.seatNumber,
      extraFee: seat.extraFee ?? 0,
    });
  };

  // Tính Order Summary tức thì
  const seatFeeTotal = Object.values(selectedSeats).reduce((sum, s) => sum + s.extraFee, 0);
  const baggageFeeTotal = Object.values(selectedBaggage).reduce((sum, b) => sum + b.price, 0);
  const mealFeeTotal = Object.values(selectedMeals).reduce((sum, m) => sum + m.price, 0);
  const insuranceUnitPrice = 150000;
  const insuranceFeeTotal = selectedInsurance ? insuranceUnitPrice * passengers.length : 0;
  const grandTotal =
    baseFareTotal + seatFeeTotal + baggageFeeTotal + mealFeeTotal + insuranceFeeTotal;

  const isShortFlightForMeal = activeFlight.durationMinutes < 60;
  const isInfantActive = activePassenger.passengerType === 'INF';

  const handleGoToCheckout = () => {
    navigate('/booking/checkout', {
      state: {
        ...routeState,
        sessionId,
        selectedSeats,
        selectedBaggage,
        selectedMeals,
        selectedInsurance,
        grandTotal,
      },
    });
  };

  // Nhóm ghế theo hàng (đọc từ seatMapQuery.data.rows theo schema OpenAPI)
  const seatsByRow = React.useMemo(() => {
    type FlatSeat = {
      seatNumber: string;
      seatType: string;
      status: string;
      extraFee: number;
    };

    const rawRows = (seatMapQuery.data?.rows ?? []) as Array<{
      rowNumber?: number;
      seats?: FlatSeat[];
    }>;

    return rawRows
      .map((row, idx) => {
        const rowNum = row.rowNumber ?? idx + 1;
        return [rowNum, row.seats ?? []] as [number, FlatSeat[]];
      })
      .sort((a, b) => a[0] - b[0]);
  }, [seatMapQuery.data]);

  const baggageOptions = (ancillariesQuery.data?.baggage ?? [
    { code: 'BAG_20KG', name: '20kg Ký gửi', price: 220000 },
    { code: 'BAG_30KG', name: '30kg Ký gửi', price: 320000 },
  ]) as Array<{ code: string; name: string; price: number }>;

  const mealOptions = (ancillariesQuery.data?.meals ?? [
    { code: 'MEAL_CHICKEN', name: 'Cơm gà nướng mật ong', price: 95000 },
    { code: 'MEAL_BEEF', name: 'Mì bò xào', price: 110000 },
  ]) as Array<{ code: string; name: string; price: number }>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-h1 font-bold text-brand-navy">{t('seatAncillaries.pageTitle')}</h1>
          <p className="text-body text-text-secondary">{t('seatAncillaries.pageDescription')}</p>
        </div>
        <Button type="button" variant="outline" onClick={handleGoToCheckout}>
          {t('seatAncillaries.skipToCheckout')}
        </Button>
      </div>

      {toast && (
        <div
          role="alert"
          className={cn(
            'flex items-center gap-3 rounded-lg border px-4 py-3 text-small font-medium',
            toast.type === 'warning'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-red-300 bg-red-50 text-red-900',
          )}
        >
          <AlertTriangle className="size-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Tab chọn chặng bay */}
      <div className="flex flex-wrap gap-2">
        {flights.map((f, idx) => (
          <Button
            key={f.flightId}
            type="button"
            variant={idx === activeFlightIndex ? 'default' : 'outline'}
            onClick={() => setActiveFlightIndex(idx)}
          >
            {t('seatAncillaries.flightTabLabel', {
              index: idx + 1,
              origin: f.origin,
              destination: f.destination,
            })}
          </Button>
        ))}
      </div>

      {/* Tab chọn hành khách */}
      <div className="flex flex-wrap gap-2">
        {passengers.map((p) => {
          const paxSeat = selectedSeats[`${activeFlight.flightId}_${p.id}`]?.seatNumber;
          const isActive = p.id === activePassenger.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePassengerId(p.id)}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-small transition-all',
                isActive
                  ? 'border-brand-primary bg-brand-primary-light/30 font-semibold text-brand-
