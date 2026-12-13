import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface DatePickerProps {
  id?: string;
  label?: string;
  value?: string; // ISO YYYY-MM-DD
  defaultValue?: string;
  onChange?: (isoDate: string) => void;
  minDate?: string; // ISO YYYY-MM-DD
  maxDate?: string; // ISO YYYY-MM-DD
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
}

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIsoParts(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function formatDisplayDate(iso?: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return '';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

export function DatePicker({
  id,
  label,
  value,
  defaultValue,
  onChange,
  minDate,
  maxDate,
  placeholder = 'DD/MM/YYYY',
  error,
  disabled = false,
  className,
}: DatePickerProps) {
  const generatedId = React.useId();
  const triggerId = id ?? generatedId;
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [internalValue, setInternalValue] = React.useState(defaultValue ?? '');
  const selectedIso = value !== undefined ? value : internalValue;
  const [open, setOpen] = React.useState(false);

  const initialDate = React.useMemo(() => {
    const parsed = parseIsoParts(selectedIso);
    if (parsed) {
      return { year: parsed.year, month: parsed.month - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [selectedIso]);

  const [viewYear, setViewYear] = React.useState<number>(initialDate.year);
  const [viewMonth, setViewMonth] = React.useState<number>(initialDate.month);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePickDay = (day: number) => {
    const iso = toIsoDate(viewYear, viewMonth, day);
    if ((minDate && iso < minDate) || (maxDate && iso > maxDate)) return;
    if (value === undefined) setInternalValue(iso);
    onChange?.(iso);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={cn('relative flex w-full flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={triggerId} className="text-body font-semibold text-text-primary">
          {label}
        </label>
      )}
      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-invalid={Boolean(error) || undefined}
        onClick={() => setOpen((prev) => !prev)}
        data-slot="date-picker-trigger"
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-body transition-colors',
          'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
          'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
          error && 'border-semantic-danger focus-visible:ring-semantic-danger',
        )}
      >
        <span className={cn(!selectedIso && 'text-text-muted')}>
          {selectedIso ? formatDisplayDate(selectedIso) : placeholder}
        </span>
        <CalendarIcon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label ?? 'Chọn ngày'}
          className="absolute top-full z-50 mt-1 w-72 rounded-lg border border-border bg-surface p-3 shadow-floating"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              className="inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-body font-bold text-brand-navy">
              Tháng {viewMonth + 1}/{viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              className="inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS_VI.map((dayName) => (
              <span key={dayName} className="py-1 text-small font-semibold text-text-muted">
                {dayName}
              </span>
            ))}
            {Array.from({ length: firstDayWeekday }).map((_, idx) => (
              <span key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isSelected = iso === selectedIso;
              const isOutOfRange = Boolean((minDate && iso < minDate) || (maxDate && iso > maxDate));

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isOutOfRange}
                  onClick={() => handlePickDay(day)}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-md text-body transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'bg-primary font-bold text-primary-foreground'
                      : 'text-text-primary hover:bg-brand-primary-light hover:text-brand-primary',
                    isOutOfRange && 'pointer-events-none opacity-35',
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-small font-medium text-semantic-danger-foreground">
          {error}
        </p>
      )}
    </div>
  );
}