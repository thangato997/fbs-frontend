import { Check, ChevronDown } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  label?: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
  name?: string;
}

export function Select({
  id,
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Chọn...',
  error,
  disabled = false,
  className,
  name,
}: SelectProps) {
  const generatedId = React.useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [internalValue, setInternalValue] = React.useState(defaultValue ?? '');
  const selectedValue = value !== undefined ? value : internalValue;
  const [open, setOpen] = React.useState(false);

  const selectedOption = options.find((opt) => opt.value === selectedValue);

  React.useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleSelect = (option: SelectOption) => {
    if (option.disabled) return;
    if (value === undefined) {
      setInternalValue(option.value);
    }
    onValueChange?.(option.value);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={cn('relative flex w-full flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={triggerId} className="text-body font-semibold text-text-primary">
          {label}
        </label>
      )}
      {name && <input type="hidden" name={name} value={selectedValue} />}
      <button
        id={triggerId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-invalid={Boolean(error) || undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        data-slot="select-trigger"
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-body transition-colors',
          'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
          'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
          error && 'border-semantic-danger focus-visible:ring-semantic-danger',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-text-muted')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-text-muted transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute top-full z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-surface p-1 shadow-floating"
        >
          {options.map((option) => {
            const isSelected = option.value === selectedValue;
            return (
              <li
                key={option.value}
                role="option"
                tabIndex={option.disabled ? -1 : 0}
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                onClick={() => handleSelect(option)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(option);
                  }
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-sm px-2.5 py-2 text-body transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'bg-brand-primary-light font-semibold text-brand-primary-hover'
                    : 'text-text-primary hover:bg-surface-subtle',
                  option.disabled && 'pointer-events-none opacity-50',
                )}
              >
                <span className="truncate">{option.label}</span>
                {isSelected && <Check className="size-4 text-brand-primary" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-small font-medium text-semantic-danger-foreground">
          {error}
        </p>
      )}
    </div>
  );
}