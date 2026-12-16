import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.ComponentProps<'input'> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function Input({
  className,
  type = 'text',
  id,
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  disabled,
  ...props
}: InputProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-body font-semibold text-text-primary">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-text-muted [&_svg]:size-4">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          type={type}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          data-slot="input"
          className={cn(
            'h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text-primary placeholder:text-text-muted transition-colors',
            'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
            'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
            error &&
              'border-semantic-danger focus-visible:border-semantic-danger focus-visible:ring-semantic-danger',
            leftIcon && 'pl-9',
            rightIcon && 'pr-9',
            className,
          )}
          {...props}
        />
        {rightIcon && (
          <span className="absolute right-3 flex items-center text-text-muted [&_svg]:size-4">
            {rightIcon}
          </span>
        )}
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-small font-medium text-semantic-danger-foreground"
        >
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-small text-text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
