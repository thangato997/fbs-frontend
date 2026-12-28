import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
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
  variant?: 'default' | 'inline';
  leadingIcon?: React.ReactNode;
}

export function Select({
  id,
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  error,
  disabled = false,
  className,
  name,
  variant = 'default',
  leadingIcon,
}: SelectProps) {
  const { t } = useTranslation('common');
  const generatedId = React.useId();
  const triggerId = id ?? generatedId;
  const isInline = variant === 'inline';

  return (
    <div
      className={cn(isInline ? 'flex w-auto flex-col' : 'flex w-full flex-col gap-1.5', className)}
    >
      {label && (
        <label
          htmlFor={triggerId}
          className={cn(isInline ? 'sr-only' : 'text-body font-semibold text-text-primary')}
        >
          {label}
        </label>
      )}
      <SelectPrimitive.Root
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={disabled}
        name={name}
      >
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-invalid={Boolean(error) || undefined}
          data-slot="select-trigger"
          className={cn(
            isInline
              ? 'inline-flex h-9 w-auto items-center justify-between gap-2 rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-left text-body font-medium text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60'
              : 'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-body text-text-primary transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
            'data-[placeholder]:text-text-muted',
            error && 'border-semantic-danger focus-visible:ring-semantic-danger',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {leadingIcon}
            <SelectPrimitive.Value placeholder={placeholder ?? t('ui.selectPlaceholder')} />
          </span>
          <SelectPrimitive.Icon asChild>
            <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className={cn(
              'z-50 max-h-60 overflow-hidden rounded-md border border-border bg-surface p-1 shadow-floating',
              isInline ? 'min-w-48' : 'min-w-[var(--radix-select-trigger-width)]',
            )}
          >
            <SelectPrimitive.Viewport>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    'relative flex cursor-pointer select-none items-center justify-between rounded-sm px-2.5 py-2 text-body text-text-primary outline-none transition-colors',
                    'data-[highlighted]:bg-surface-subtle data-[state=checked]:bg-brand-primary-light data-[state=checked]:font-semibold data-[state=checked]:text-brand-primary-hover',
                    'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                  )}
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator>
                    <Check className="size-4 text-brand-primary" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>

      {error && (
        <p role="alert" className="text-small font-medium text-semantic-danger-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
