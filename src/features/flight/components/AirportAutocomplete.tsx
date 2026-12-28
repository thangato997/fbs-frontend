import { useQuery } from '@tanstack/react-query';
import { Loader2, MapPin } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { searchAirports, type Airport } from '../api';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { SearchFormAirport } from '../searchParams';

export const AIRPORT_AUTOCOMPLETE_DEBOUNCE_MS = 300;

export interface AirportAutocompleteProps {
  id: string;
  label: string;
  placeholder: string;
  value: SearchFormAirport | null;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSelect: (airport: Airport | null) => void;
  error?: string;
  className?: string;
  variant?: 'default' | 'embedded';
  leadingIcon?: ReactNode;
  leadingIconClassName?: string;
  hideErrorMessage?: boolean;
  inputClassName?: string;
  labelClassName?: string;
  dropdownClassName?: string;
}

export function AirportAutocomplete({
  id,
  label,
  placeholder,
  value,
  inputValue,
  onInputChange,
  onSelect,
  error,
  className,
  variant = 'default',
  leadingIcon,
  leadingIconClassName,
  hideErrorMessage = false,
  inputClassName,
  labelClassName,
  dropdownClassName,
}: AirportAutocompleteProps) {
  const { t, i18n } = useTranslation('flight');
  const generatedId = useId();
  const inputId = id || generatedId;
  const listboxId = `${inputId}-listbox`;
  const errorId = `${inputId}-error`;
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isEmbedded = variant === 'embedded';

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmedInput = inputValue.trim();
  const debouncedQuery = useDebouncedValue(trimmedInput, AIRPORT_AUTOCOMPLETE_DEBOUNCE_MS);
  const isDebouncing = trimmedInput !== debouncedQuery;

  const airportsQuery = useQuery({
    queryKey: ['public', 'airports', i18n.language, debouncedQuery.toLowerCase()],
    queryFn: ({ signal }) => searchAirports(debouncedQuery, signal),
    enabled: open && value === null && debouncedQuery.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const options = airportsQuery.data ?? [];
  const canShowDropdown = open && value === null && trimmedInput.length > 0;
  const isLoadingResults = isDebouncing || airportsQuery.isFetching;
  const listboxVisible = canShowDropdown && !isLoadingResults && !airportsQuery.isError;

  const selectAirport = (airport: Airport) => {
    onSelect(airport);
    onInputChange(airport.displayLabel);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleInputChange = (nextValue: string) => {
    onInputChange(nextValue);
    if (value && nextValue !== value.displayLabel) {
      onSelect(null);
    }
    setOpen(true);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      if (listboxVisible && options.length > 0) {
        setActiveIndex((prev) => (prev < options.length - 1 ? prev + 1 : 0));
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (listboxVisible && options.length > 0) {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : options.length - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      const activeOption = activeIndex >= 0 ? options[activeIndex] : undefined;
      if (listboxVisible && activeOption) {
        event.preventDefault();
        selectAirport(activeOption);
      }
    }
  };

  const activeOption =
    listboxVisible && activeIndex >= 0 && activeIndex < options.length
      ? options[activeIndex]
      : undefined;
  const activeOptionId = activeOption ? `${listboxId}-option-${activeIndex}` : undefined;

  useEffect(() => {
    if (!activeOptionId) {
      return;
    }
    const activeElement = document.getElementById(activeOptionId);
    if (typeof activeElement?.scrollIntoView === 'function') {
      activeElement.scrollIntoView({ block: 'nearest' });
    }
  }, [activeOptionId]);

  return (
    <div
      className={cn(
        isEmbedded ? 'flex w-full flex-col' : 'flex w-full flex-col gap-1.5',
        className,
      )}
    >
      {!isEmbedded ? (
        <label htmlFor={inputId} className="text-body font-semibold text-text-primary">
          {label}
        </label>
      ) : null}
      <div
        ref={containerRef}
        className="relative"
        onBlur={(event) => {
          const relatedTarget = event.relatedTarget as Node | null;
          if (relatedTarget && containerRef.current?.contains(relatedTarget)) {
            return;
          }
          setOpen(false);
          setActiveIndex(-1);
        }}
      >
        {isEmbedded ? (
          <label
            htmlFor={inputId}
            className={cn(
              'pointer-events-none absolute left-10 top-2 z-[1] text-micro font-semibold leading-tight text-text-muted',
              labelClassName,
            )}
          >
            {label}
          </label>
        ) : null}
        {leadingIcon ? (
          <span
            className={cn(
              'pointer-events-none absolute top-1/2 -translate-y-1/2',
              isEmbedded ? 'left-3.5 z-[1]' : 'left-3',
              leadingIconClassName,
            )}
            aria-hidden="true"
          >
            {leadingIcon}
          </span>
        ) : (
          <MapPin
            className={cn(
              'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-text-muted',
              isEmbedded ? 'left-3.5 z-[1]' : 'left-3',
              leadingIconClassName,
            )}
            aria-hidden="true"
          />
        )}
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={canShowDropdown}
          aria-controls={listboxVisible && options.length > 0 ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          value={inputValue}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(event) => handleInputChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className={cn(
            isEmbedded
              ? 'h-[60px] w-full rounded-none border-0 bg-transparent pb-2 pl-10 pr-4 pt-5 text-body font-semibold text-text-primary placeholder:font-normal placeholder:text-text-muted transition-colors hover:bg-surface-subtle/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
              : 'h-10 w-full rounded-md border border-border bg-surface py-2 pl-9 pr-3 text-body text-text-primary placeholder:text-text-muted transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
            error &&
              (isEmbedded
                ? 'bg-semantic-danger/5 ring-2 ring-inset ring-semantic-danger focus-visible:ring-semantic-danger'
                : 'border-semantic-danger focus-visible:border-semantic-danger focus-visible:ring-semantic-danger'),
            inputClassName,
          )}
        />

        {canShowDropdown ? (
          <div
            className={cn(
              'absolute left-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-floating',
              isEmbedded ? 'w-full sm:w-80' : 'right-0',
              dropdownClassName,
            )}
          >
            {isLoadingResults ? (
              <div
                role="status"
                className="flex items-center gap-2 px-3 py-2.5 text-body text-text-secondary"
              >
                <Loader2 className="size-4 animate-spin text-text-muted" aria-hidden="true" />
                {t('search.airport.loading')}
              </div>
            ) : airportsQuery.isError ? (
              <div className="flex flex-col items-start gap-2 px-3 py-2.5">
                <p role="alert" className="text-body text-semantic-danger-foreground">
                  {t('search.airport.error')}
                </p>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    inputRef.current?.focus();
                    void airportsQuery.refetch();
                  }}
                  className="rounded-sm text-small font-semibold text-brand-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('search.airport.retry')}
                </button>
              </div>
            ) : options.length === 0 ? (
              <p role="status" className="px-3 py-2.5 text-body text-text-secondary">
                {t('search.airport.empty')}
              </p>
            ) : (
              <div
                id={listboxId}
                role="listbox"
                aria-label={t('search.airport.listboxLabel')}
                className="max-h-72 overflow-y-auto p-1"
              >
                {options.map((airport, index) => (
                  <button
                    key={airport.id ?? `${airport.codeIata}-${index}`}
                    id={`${listboxId}-option-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectAirport(airport)}
                    className={cn(
                      'flex w-full cursor-pointer items-start justify-between gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
                      index === activeIndex
                        ? 'bg-brand-primary-light text-brand-navy'
                        : 'text-text-primary hover:bg-surface-subtle',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body font-semibold">
                        {airport.displayLabel}
                      </span>
                      <span className="block truncate text-small text-text-muted">
                        {airport.airportName}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-sm bg-brand-primary-light px-1.5 py-0.5 text-small font-bold text-brand-primary-hover">
                      {airport.codeIata}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {error && !hideErrorMessage ? (
        <p
          id={errorId}
          role="alert"
          className="text-small font-medium text-semantic-danger-foreground"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
