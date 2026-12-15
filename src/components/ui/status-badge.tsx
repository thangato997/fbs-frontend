import { type VariantProps } from 'class-variance-authority';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileEdit,
  RefreshCw,
  RotateCcw,
  Tag,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { type badgeVariants } from '@/components/ui/badge-variants';
import { type StatusBadgeType } from '@/components/ui/status-badge-variants';
import { cn } from '@/lib/utils';

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

interface StatusMeta {
  variant: BadgeVariant;
  className?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_CONFIG: Record<StatusBadgeType, StatusMeta> = {
  DRAFT: {
    variant: 'outline',
    className: 'bg-surface-subtle text-text-secondary border-border',
    icon: FileEdit,
  },
  PENDING_PAYMENT: {
    variant: 'warning',
    icon: Clock,
  },
  PAID_PENDING_TICKET: {
    variant: 'default',
    icon: RefreshCw,
  },
  TICKETED: {
    variant: 'success',
    icon: CheckCircle2,
  },
  TICKETING_FAILED: {
    variant: 'destructive',
    icon: XCircle,
  },
  LATE_PAYMENT: {
    variant: 'destructive',
    icon: AlertTriangle,
  },
  EXPIRED: {
    variant: 'outline',
    className: 'bg-surface-subtle text-text-muted border-border',
    icon: Clock,
  },
  CANCELLED: {
    variant: 'destructive',
    icon: Ban,
  },
  SCHEDULE_CHANGED: {
    variant: 'warning',
    icon: CalendarClock,
  },
  CHANGE_REQUESTED: {
    variant: 'warning',
    icon: RefreshCw,
  },
  EXCHANGED: {
    variant: 'success',
    icon: CheckCircle2,
  },
  REFUND_REQUESTED: {
    variant: 'warning',
    icon: RotateCcw,
  },
  REFUNDED: {
    variant: 'secondary',
    icon: RotateCcw,
  },
  PROMO: {
    variant: 'destructive',
    className: 'bg-semantic-danger text-white font-bold',
    icon: Tag,
  },
};

export interface StatusBadgeProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  status: StatusBadgeType;
  label?: React.ReactNode;
  showIcon?: boolean;
}

export function StatusBadge({
  status,
  label,
  showIcon = true,
  className,
  ...props
}: StatusBadgeProps) {
  const { t } = useTranslation('common');
  const meta = STATUS_CONFIG[status];
  const Icon = meta.icon;
  const displayLabel = label ?? t(`bookingStatus.${status}`);

  return (
    <Badge
      data-slot="status-badge"
      data-status={status}
      variant={meta.variant}
      className={cn(meta.className, className)}
      {...props}
    >
      {showIcon && <Icon aria-hidden="true" />}
      <span>{displayLabel}</span>
    </Badge>
  );
}
