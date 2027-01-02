import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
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
  variant?: 'default' | 'embedded';
  hideErrorMessage?: boolean;
  dobMode?: boolean;
}

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIsoParts(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day > daysInMonth) return null;
  return { year, month, day };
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
  placeholder,
  error,
  disabled = false,
  className,
  variant = 'default',
  hideErrorMessage = false,
  dobMode = false,
}: DatePickerProps) {
  const { t } = useTranslation('common');
  const generatedId = React.useId();
  const triggerId = id ?? generatedId;
  const errorId = `${triggerId}-error`;
  const isEmbedded = variant === 'embedded';

  const [internalValue, setInternalValue] = React.useState(defaultValue ?? '');
  const selectedIso = value !== undefined ? value : internalValue;
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(() => formatDisplayDate(selectedIso));
  const [draftDirty, setDraftDirty] = React.useState(false);
  const [inputError, setInputError] = React.useState(false);
  const previousSelectedIso = React.useRef(selectedIso);
  const lastEmittedIso = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (previousSelectedIso.current === selectedIso) return;
    previousSelectedIso.current = selectedIso;
    if (lastEmittedIso.current === selectedIso) {
      lastEmittedIso.current = null;
      return;
    }
    setDraft(formatDisplayDate(selectedIso));
    setDraftDirty(false);
    setInputError(false);
  }, [selectedIso]);
  const effectiveError = error || (dobMode && inputError ? t('ui.invalidDate') : undefined);
  const handleDraftChange = (nextDraft: string) => {
    setDraft(nextDraft);
    setDraftDirty(true);
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(nextDraft.trim());
    const iso = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
    const valid = Boolean(parseIsoParts(iso)) && !(minDate && iso < minDate) && !(maxDate && iso > maxDate);
    setInputError(!valid);
    if (value === undefined) setInternalValue(valid ? iso : '');
    lastEmittedIso.current = valid ? iso : '';
    onChange?.(valid ? iso : '');
  };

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

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  const weekdaysRaw = t('ui.weekdaysShort', { returnObjects: true });
  const weekdays = Array.isArray(weekdaysRaw)
    ? (weekdaysRaw as string[])
    : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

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
    if (dobMode) {
      setDraft(formatDisplayDate(iso));
      setDraftDirty(false);
      setInputError(false);
      lastEmittedIso.current = iso;
    }
    setOpen(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      return;
    }

    const selectedParts = parseIsoParts(selectedIso);
    if (selectedParts) {
      setViewYear(selectedParts.year);
      setViewMonth(selectedParts.month - 1);
      return;
    }

    const minParts = parseIsoParts(minDate);
    if (!minParts) {
      return;
    }
    const minMonth = minParts.month - 1;
    const viewingBeforeMinMonth =
      viewYear < minParts.year || (viewYear === minParts.year && viewMonth < minMonth);
    if (viewingBeforeMinMonth) {
      setViewYear(minParts.year);
      setViewMonth(minMonth);
    }
  };

  return (
    <div
      className={cn(
        isEmbedded ? 'relative flex w-full flex-col' : 'flex w-full flex-col gap-1.5',
        className,
      )}
    >
      {label && !isEmbedded && (
        <label htmlFor={triggerId} className="text-body font-semibold text-text-primary">
          {label}
        </label>
      )}
      {label && isEmbedded && (
        <label
          htmlFor={triggerId}
          className="pointer-events-none absolute left-10 top-2 z-[1] text-micro font-semibold leading-tight text-text-muted"
        >
          {label}
        </label>
      )}
      <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        {dobMode ? <div className="relative flex w-full items-center">
          <input
            id={triggerId}
            type="text"
            inputMode="numeric"
            value={draftDirty ? draft : formatDisplayDate(selectedIso)}
            placeholder={placeholder ?? t('ui.datePickerPlaceholder')}
            onChange={(event) => {
              const nextDraft = event.target.value;
              handleDraftChange(nextDraft);
            }}
            disabled={disabled}
            aria-invalid={Boolean(effectiveError) || undefined}
            aria-describedby={effectiveError ? errorId : undefined}
            data-invalid={Boolean(effectiveError) || undefined}
            data-slot="date-picker-input"
            className={cn('h-10 w-full rounded-md border border-border bg-surface px-3 pr-10 text-body focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', effectiveError && 'border-semantic-danger')}
          />
          <PopoverPrimitive.Trigger asChild><button type="button" aria-label={t('ui.selectDateAriaLabel')} disabled={disabled} className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-r-md text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><CalendarIcon className="size-4" aria-hidden="true" /></button></PopoverPrimitive.Trigger>
        </div> : <PopoverPrimitive.Trigger asChild><button
            id={triggerId}
            type="button"
            disabled={disabled}
            aria-describedby={error ? errorId : undefined}
            data-invalid={Boolean(error) || undefined}
            data-slot="date-picker-trigger"
            className={cn(
              isEmbedded
                ? 'flex min-h-[60px] w-full items-center gap-2.5 rounded-none border-0 bg-transparent pb-2 pl-3.5 pr-3 pt-5 text-left text-body transition-colors hover:bg-surface-subtle/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60'
                : 'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-body transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
              error &&
                (isEmbedded
                  ? 'bg-semantic-danger/5 ring-2 ring-inset ring-semantic-danger focus-visible:ring-semantic-danger'
                  : 'border-semantic-danger focus-visible:ring-semantic-danger'),
            )}
          >
            {isEmbedded ? (
              <>
                <CalendarIcon className="size-4 shrink-0 text-brand-primary" aria-hidden="true" />
                <span
                  className={cn(
                    'truncate text-body font-semibold text-text-primary',
                    !selectedIso && 'font-normal text-text-muted',
                  )}
                >
                  {selectedIso
                    ? formatDisplayDate(selectedIso)
                    : (placeholder ?? t('ui.datePickerPlaceholder'))}
                </span>
              </>
            ) : (
              <>
                <span className={cn(!selectedIso && 'text-text-muted')}>
                  {selectedIso
                    ? formatDisplayDate(selectedIso)
                    : (placeholder ?? t('ui.datePickerPlaceholder'))}
                </span>
                <CalendarIcon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
              </>
            )}
          </button></PopoverPrimitive.Trigger>}

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={4}
            aria-label={label ?? t('ui.selectDateAriaLabel')}
            className="z-50 w-72 rounded-lg border border-border bg-surface p-3 shadow-floating outline-none"
          >
            {dobMode ? <div className="mb-2 grid grid-cols-2 gap-2"><select aria-label={t('ui.selectYear')} className="h-9 rounded border border-border bg-surface px-2" value={viewYear} onChange={(event) => setViewYear(Number(event.target.value))}>{Array.from({ length: 121 }, (_, i) => new Date().getFullYear() - i).map((year) => <option key={year} value={year}>{year}</option>)}</select><select aria-label={t('ui.selectMonth')} className="h-9 rounded border border-border bg-surface px-2" value={viewMonth} onChange={(event) => setViewMonth(Number(event.target.value))}>{Array.from({ length: 12 }, (_, month) => <option key={month} value={month}>{month + 1}</option>)}</select></div> : <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label={t('ui.prevMonth')}
                className="inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="text-body font-bold text-brand-navy">
                {t('ui.monthYear', { month: viewMonth + 1, year: viewYear })}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label={t('ui.nextMonth')}
                className="inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>}

            <div className="grid grid-cols-7 gap-1 text-center">
              {weekdays.map((dayName) => (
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
                const isOutOfRange = Boolean(
                  (minDate && iso < minDate) || (maxDate && iso > maxDate),
                );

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
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {effectiveError && (
        <p
          id={errorId}
          role="alert"
          aria-label={hideErrorMessage ? effectiveError : undefined}
          className={cn('text-small font-medium text-semantic-danger-foreground', hideErrorMessage && 'sr-only')}
        >
          {hideErrorMessage ? null : effectiveError}
        </p>
      )}
    </div>
  );
}
