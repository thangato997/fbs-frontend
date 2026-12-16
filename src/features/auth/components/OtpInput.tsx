import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  hasError = false,
}: OtpInputProps) {
  const { t } = useTranslation('auth');
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  const digits = React.useMemo(() => {
    const clean = value.replace(/\D/g, '').slice(0, length);
    return Array.from({ length }, (_, idx) => clean[idx] ?? '');
  }, [value, length]);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const commitDigits = (nextDigits: string[]) => {
    onChange(nextDigits.join(''));
  };

  const handleChange = (index: number, rawInput: string) => {
    const extracted = rawInput.replace(/\D/g, '');
    if (!extracted) {
      const next = [...digits];
      next[index] = '';
      commitDigits(next);
      return;
    }

    const next = [...digits];
    for (let offset = 0; offset < extracted.length && index + offset < length; offset += 1) {
      next[index + offset] = extracted[offset] ?? '';
    }
    commitDigits(next);

    const nextFocusIndex = Math.min(length - 1, index + extracted.length);
    if (index + extracted.length < length) {
      focusBox(nextFocusIndex);
    } else {
      inputRefs.current[length - 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        commitDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        commitDigits(next);
        focusBox(index - 1);
      }
      return;
    }

    if (event.key === 'Delete') {
      event.preventDefault();
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        commitDigits(next);
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusBox(index - 1);
      return;
    }

    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pastedDigits) {
      return;
    }

    const next = [...digits];
    const startIndex =
      pastedDigits.length >= length || index === 0 || !digits.some(Boolean) ? 0 : index;
    let lastFilled = startIndex;

    for (
      let offset = 0;
      offset < pastedDigits.length && startIndex + offset < length;
      offset += 1
    ) {
      next[startIndex + offset] = pastedDigits[offset] ?? '';
      lastFilled = startIndex + offset;
    }

    commitDigits(next);
    focusBox(Math.min(length - 1, lastFilled + (lastFilled < length - 1 ? 1 : 0)));
  };

  return (
    <div
      role="group"
      aria-label={t('otp.groupAriaLabel')}
      className="flex w-full items-center justify-between gap-2"
    >
      {digits.map((digit, index) => {
        const isFilled = digit.length === 1;
        return (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            disabled={disabled}
            value={digit}
            placeholder="_"
            aria-label={t('otp.digitAriaLabel', { index: index + 1 })}
            aria-invalid={hasError || undefined}
            onChange={(e) => handleChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={(e) => handlePaste(index, e)}
            onFocus={(e) => e.currentTarget.select()}
            className={cn(
              'h-[52px] min-w-0 flex-1 rounded-md bg-surface text-center text-h2 font-bold transition-colors placeholder:text-text-muted',
              'focus-visible:border-2 focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
              'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
              hasError
                ? 'border-2 border-semantic-danger text-semantic-danger-foreground'
                : isFilled
                  ? 'border-2 border-brand-primary text-brand-primary'
                  : 'border border-[#bdbdbd] text-text-primary',
            )}
          />
        );
      })}
    </div>
  );
}
