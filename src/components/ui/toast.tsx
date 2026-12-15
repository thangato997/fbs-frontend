import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastProps {
  title: string;
  description?: string;
  variant?: ToastVariant;
  onClose?: () => void;
  className?: string;
}

const TOAST_STYLES: Record<
  ToastVariant,
  { container: string; icon: React.ComponentType<{ className?: string }>; iconColor: string }
> = {
  info: {
    container: 'border-brand-primary/30 bg-brand-primary-light text-brand-navy',
    icon: Info,
    iconColor: 'text-brand-primary',
  },
  success: {
    container: 'border-semantic-success/30 bg-surface text-text-primary',
    icon: CheckCircle2,
    iconColor: 'text-semantic-success',
  },
  warning: {
    container: 'border-semantic-warning/40 bg-surface text-text-primary',
    icon: AlertTriangle,
    iconColor: 'text-semantic-warning',
  },
  error: {
    container: 'border-semantic-danger/40 bg-surface text-text-primary',
    icon: XCircle,
    iconColor: 'text-semantic-danger',
  },
};

export function Toast({ title, description, variant = 'info', onClose, className }: ToastProps) {
  const { t } = useTranslation('common');
  const style = TOAST_STYLES[variant];
  const Icon = style.icon;

  return (
    <div
      role="status"
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      data-slot="toast"
      className={cn(
        'flex w-full max-w-sm items-start gap-3 rounded-lg border p-4 shadow-floating transition-all',
        style.container,
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', style.iconColor)} aria-hidden="true" />
      <div className="flex-1 space-y-1">
        <p className="text-body font-bold">{title}</p>
        {description && <p className="text-small text-text-secondary">{description}</p>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label={t('ui.closeNotification')}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-text-muted hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
