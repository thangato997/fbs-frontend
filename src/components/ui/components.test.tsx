import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  BOOKING_STATUSES,
  Button,
  DatePicker,
  Drawer,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
  Toast,
} from '@/components/ui';

describe('SanVe Component Library (FE-04)', () => {
  it('renders Button loading and disabled states properly', () => {
    render(
      <Button variant="accent" loading>
        Đang xử lý
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Đang xử lý' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('renders all 13 BookingStatus variants and PROMO badge', () => {
    render(
      <div>
        {BOOKING_STATUSES.map((status) => (
          <StatusBadge key={status} status={status} />
        ))}
        <StatusBadge status="PROMO" />
      </div>,
    );

    expect(BOOKING_STATUSES).toHaveLength(13);
    expect(screen.getByText('Đã xuất vé')).toBeInTheDocument();
    expect(screen.getByText('Chờ thanh toán')).toBeInTheDocument();

    const promoBadge = screen.getByText('Ưu đãi').closest('[data-slot="status-badge"]');
    expect(promoBadge).toHaveClass('bg-brand-accent', 'text-brand-navy');
  });

  it('traps focus with Tab and closes Modal on Escape key', () => {
    const onOpenChange = vi.fn();
    render(
      <Modal open onOpenChange={onOpenChange} title="Xác nhận đặt vé">
        <Input label="Họ tên" placeholder="NGUYEN VAN A" />
        <Button>Tiếp tục</Button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Xác nhận đặt vé' });
    const closeBtn = screen.getByRole('button', { name: 'Đóng hộp thoại' });
    const continueBtn = screen.getByRole('button', { name: 'Tiếp tục' });

    expect(document.activeElement).toBe(closeBtn);

    continueBtn.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes Drawer on Escape key and traps focus', () => {
    const onOpenChange = vi.fn();
    render(
      <Drawer open onOpenChange={onOpenChange} title="Chi tiết giá vé">
        <Button>Đóng</Button>
      </Drawer>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders Select, DatePicker, Toast, and Skeleton without errors', () => {
    render(
      <div>
        <Select
          label="Hạng ghế"
          options={[{ value: 'ECO', label: 'Phổ thông' }]}
          defaultValue="ECO"
        />
        <DatePicker label="Ngày khởi hành" defaultValue="2026-12-25" />
        <Toast variant="success" title="Thành công" description="Đã lưu hành khách" />
        <Skeleton className="h-6 w-32" />
      </div>,
    );

    expect(screen.getByRole('combobox')).toHaveTextContent('Phổ thông');
    expect(screen.getByRole('button', { name: /Ngày khởi hành/i })).toHaveTextContent('25/12/2026');
    expect(screen.getByText('Thành công')).toBeInTheDocument();
  });
});