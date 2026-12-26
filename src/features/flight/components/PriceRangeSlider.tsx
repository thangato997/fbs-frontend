import { useTranslation } from 'react-i18next';
import { formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface PriceRangeSliderProps {
  idPrefix?: string;
  min: number;
  max: number;
  value: [number, number];
  step?: number;
  disabled?: boolean;
  onChange: (next: [number, number]) => void;
}

const DEFAULT_STEP_VND = 50_000;

export function PriceRangeSlider({
  idPrefix = 'price-range',
  min,
  max,
  value,
  step = DEFAULT_STEP_VND,
  disabled = false,
  onChange,
}: PriceRangeSliderProps) {
  const { t } = useTranslation('flight');

  const hasValidRange = Number.isFinite(min) && Number.isFinite(max) && max > min;
  const effectiveStep = hasValidRange ? Math.min(Math.max(1, step), max - min) : 1;
  // Snap track bounds to step multiples so both ends remain reachable via keyboard/mouse.
  const effectiveMin = hasValidRange ? Math.floor(min / effectiveStep) * effectiveStep : 0;
  const effectiveMax = hasValidRange ? Math.ceil(max / effectiveStep) * effectiveStep : 0;
  const span = effectiveMax - effectiveMin;

  const clampedMin = hasValidRange
    ? Math.min(Math.max(value[0], effectiveMin), effectiveMax)
    : effectiveMin;
  const clampedMax = hasValidRange
    ? Math.max(Math.min(value[1], effectiveMax), clampedMin)
    : effectiveMax;

  const startPercent = hasValidRange ? ((clampedMin - effectiveMin) / span) * 100 : 0;
  const endPercent = hasValidRange ? ((clampedMax - effectiveMin) / span) * 100 : 100;
  const isDisabled = disabled || !hasValidRange;

  const handleMinChange = (rawValue: number) => {
    const nextMin = Math.min(Math.max(rawValue, effectiveMin), clampedMax);
    onChange([nextMin, clampedMax]);
  };

  const handleMaxChange = (rawValue: number) => {
    const nextMax = Math.max(Math.min(rawValue, effectiveMax), clampedMin);
    onChange([clampedMin, nextMax]);
  };

  const thumbClasses = cn(
    'pointer-events-none absolute inset-x-0 top-1/2 h-5 w-full -translate-y-1/2 appearance-none bg-transparent outline-none',
    '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-brand-primary [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-card [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110',
    '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-brand-primary [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-card [&::-moz-range-thumb]:transition-transform [&::-moz-range-thumb]:hover:scale-110',
    'focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-ring focus-visible:[&::-webkit-slider-thumb]:ring-offset-2',
    'focus-visible:[&::-moz-range-thumb]:ring-2 focus-visible:[&::-moz-range-thumb]:ring-ring focus-visible:[&::-moz-range-thumb]:ring-offset-2',
    isDisabled && 'opacity-50',
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-small font-semibold text-text-primary">
        <span>{formatVnd(clampedMin)}</span>
        <span className="text-text-muted">—</span>
        <span>{formatVnd(clampedMax)}</span>
      </div>

      <div className="relative h-6">
        <div
          className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-border"
          aria-hidden="true"
        />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand-primary"
          style={{ left: `${startPercent}%`, right: `${100 - endPercent}%` }}
          aria-hidden="true"
        />

        <input
          id={`${idPrefix}-min`}
          type="range"
          min={effectiveMin}
          max={effectiveMax}
          step={effectiveStep}
          value={clampedMin}
          disabled={isDisabled}
          aria-label={t('results.filters.minPriceLabel')}
          aria-valuetext={formatVnd(clampedMin)}
          onChange={(event) => handleMinChange(Number(event.target.value))}
          className={cn(thumbClasses, startPercent > 85 ? 'z-20' : 'z-10')}
        />

        <input
          id={`${idPrefix}-max`}
          type="range"
          min={effectiveMin}
          max={effectiveMax}
          step={effectiveStep}
          value={clampedMax}
          disabled={isDisabled}
          aria-label={t('results.filters.maxPriceLabel')}
          aria-valuetext={formatVnd(clampedMax)}
          onChange={(event) => handleMaxChange(Number(event.target.value))}
          className={cn(thumbClasses, startPercent > 85 ? 'z-10' : 'z-20')}
        />
      </div>
    </div>
  );
}
