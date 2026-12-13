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
import { Badge } from '@/components/ui/badge';
import { type badgeVariants } from '@/components/ui/badge-variants';
import { type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const BOOKING_STATUSES = [
  'DRAFT',
  'PENDING_PAYMENT',
  'PAID_PENDING_TICKET',
  'TICKETED',
  'TICKETING_FAILED',
  'LATE_PAYMENT',
  'EXPIRED',
  'CANCELLED',
  'SCHEDULE_CHANGED',
  'CHANGE_REQUESTED',
  'EXCHANGED',
  'REFUND_REQUESTED',
  'REFUNDED',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type StatusBadgeType = BookingStatus | 'PROMO';

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

interface StatusMeta {
  labelVi: string;
  labelEn: string;
  variant: BadgeVariant;
  className?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_CONFIG: Record<StatusBadgeType, StatusMeta> = {
  DRAFT: {
    labelVi: 'Bản nháp',
    labelEn: 'Draft',
    variant: 'outline',
    className: 'bg-surface-subtle text-text-secondary border-border',
    icon: FileEdit,
  },
  PENDING_PAYMENT: {
    labelVi: 'Chờ thanh toán',
    labelEn: 'Pending Payment',
    variant: 'warning',
    icon: Clock,
  },
  PAID_PENDING_TICKET: {
    labelVi: 'Đang xuất vé',
    labelEn: 'Issuing Ticket',
    variant: 'default',
    icon: RefreshCw,
  },
  TICKETED: {
    labelVi: 'Đã xuất vé',
    labelEn: 'Ticketed',
    variant: 'success',
    icon: CheckCircle2,
  },
  TICKETING_FAILED: {
    labelVi: 'Lỗi xuất vé',
    labelEn: 'Ticketing Failed',
    variant: 'destructive',
    icon: XCircle,
  },
  LATE_PAYMENT: {
    labelVi: 'Thanh toán trễ',
    labelEn: 'Late Payment',
    variant: 'destructive',
    icon: AlertTriangle,
  },
  EXPIRED: {
    labelVi: 'Hết hạn giữ chỗ',
    labelEn: 'Expired',
    variant: 'outline',
    className: 'bg-surface-subtle text-text-muted border-border',
    icon: Clock,
  },
  CANCELLED: {
    labelVi: 'Đã hủy',
    labelEn: 'Cancelled',
    variant: 'destructive',
    icon: Ban,
  },
  SCHEDULE_CHANGED: {
    labelVi: 'Thay đổi lịch bay',
    labelEn: 'Schedule Changed',
    variant: 'warning',
    icon: CalendarClock,
  },
  CHANGE_REQUESTED: {
    labelVi: 'Đang đổi vé',
    labelEn: 'Change Requested',
    variant: 'warning',
    icon: RefreshCw,
  },
  EXCHANGED: {
    labelVi: 'Đã đổi vé',
    labelEn: 'Exchanged',
    variant: 'success',
    icon: CheckCircle2,
  },
  REFUND_REQUESTED: {
    labelVi: 'Đang hoàn tiền',
    labelEn: 'Refund Requested',
    variant: 'warning',
    icon: RotateCcw,
  },
  REFUNDED: {
    labelVi: 'Đã hoàn tiền',
    labelEn: 'Refunded',
    variant: 'secondary',
    icon: RotateCcw,
  },
  PROMO: {
    labelVi: 'Ưu đãi',
    labelEn: 'Promo',
    variant: 'secondary',
    className: 'bg-brand-accent text-brand-navy font-bold',
    icon: Tag,
  },
};

export interface StatusBadgeProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  status: StatusBadgeType;
  lang?: 'vi' | 'en';
  label?: React.ReactNode;
  showIcon?: boolean;
}

export function StatusBadge({
  status,
  lang = 'vi',
  label,
  showIcon = true,
  className,
  ...props
}: StatusBadgeProps) {
  const meta = STATUS_CONFIG[status];
  const Icon = meta.icon;
  const displayLabel = label ?? (lang === 'en' ? meta.labelEn : meta.labelVi);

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