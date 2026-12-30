import { cn } from '@/lib/utils';

export type SeatTileVisualState =
  | 'Available'
  | 'Selected'
  | 'Occupied'
  | 'ExtraLegroom'
  | 'ExitRow';

export interface SeatTileProps {
  seatNumber: string;
  state: SeatTileVisualState;
  disabled?: boolean;
  feeLabel?: string;
  onClick?: () => void;
}

const stateStyles: Record<SeatTileVisualState, string> = {
  Available:
    'border-border bg-surface text-text-primary hover:border-brand-primary hover:bg-brand-primary-light/40',
  Selected:
    'border-brand-primary bg-brand-primary text-white shadow-sm ring-2 ring-brand-primary/30',
  Occupied:
    'border-border bg-slate-200 text-slate-400 cursor-not-allowed line-through',
  ExtraLegroom:
    'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100',
  ExitRow:
    'border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
};

export function SeatTile({
  seatNumber,
  state,
  disabled = false,
  feeLabel,
  onClick,
}: SeatTileProps) {
  const isOccupied = state === 'Occupied';

  return (
    <button
      type="button"
      data-slot="seat-tile"
      data-seat-state={state}
      data-seat-number={seatNumber}
      aria-label={`${seatNumber} (${state})${feeLabel ? ` ${feeLabel}` : ''}`}
      disabled={isOccupied || disabled}
      onClick={onClick}
      className={cn(
        'flex h-10 w-10 items-center justify-center rounded-md border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
        stateStyles[state],
        disabled && !isOccupied && 'cursor-not-allowed opacity-60',
      )}
    >
      {seatNumber}
    </button>
  );
}
