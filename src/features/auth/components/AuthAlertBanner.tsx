import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AuthAlertVariant = 'error' | 'success' | 'info';

export interface AuthAlertBannerProps {
  message: string;
  variant?: AuthAlertVariant;
  className?: string;
}

const ALERT_STYLES: Record<
  AuthAlertVariant,
  {
    container: string;
    icon: typeof AlertTriangle;
    iconClass: string;
  }
> = {
  error: {
    container: 'border-semantic-danger bg-[#fdecec] text-semantic-danger-foreground',
    icon: AlertTriangle,
    iconClass: 'text-semantic-danger',
  },
  success: {
    container: 'border-semantic-success/50 bg-[#eaf8f0] text-semantic-success-foreground',
    icon: CheckCircle2,
    iconClass: 'text-semantic-success',
  },
  info: {
    container: 'border-brand-primary/40 bg-brand-primary-light text-brand-navy',
    icon: Info,
    iconClass: 'text-brand-primary',
  },
};

export function AuthAlertBanner({ message, variant = 'error', className }: AuthAlertBannerProps) {
  const config = ALERT_STYLES[variant];
  const Icon = config.icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'flex w-full items-start gap-2 rounded-md border px-3 py-2 text-small leading-[18px]',
        config.container,
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', config.iconClass)} aria-hidden="true" />
      <p className="min-w-0 flex-1 font-medium">{message}</p>
    </div>
  );
}
