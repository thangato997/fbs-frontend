import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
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
import '@/i18n';

describe('SanVe Component Library (FE-04)', () => {
  it('renders Button variants (including outlineBlue), loading and disabled states properly', () => {
    render(
      <div>
        <Button variant="outlineBlue">Xem chi tiết</Button>
        <Button variant="accent" loading>
          Đang xử lý
        </Button>
      </div>,
    );

    const outlineBlueBtn = screen.getByRole('button', { name: 'Xem chi tiết' });
    expect(outlineBlueBtn).toHaveClass('border-brand-primary', 'text-brand-primary');

    const loadingBtn = screen.getByRole('button', { name: 'Đang xử lý' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('renders all 13 BookingStatus variants and PROMO badge with Figma colors', () => {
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
    expect(promoBadge).toHaveClass('bg-semantic-danger', 'text-white');
  });

  it('manages focus inside Radix Modal and closes on Escape key', () => {
    const onOpenChange = vi.fn();
    render(
      <Modal
        open
        onOpenChange={onOpenChange}
        title="Xác nhận đặt vé"
        description="Kiểm tra thông tin"
      >
        <Input label="Họ tên" placeholder="NGUYEN VAN A" />
        <Button>Tiếp tục</Button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Xác nhận đặt vé' });
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes Radix Drawer on Escape key', () => {
    const onOpenChange = vi.fn();
    render(
      <Drawer open onOpenChange={onOpenChange} title="Chi tiết giá vé">
        <Button>Đóng</Button>
      </Drawer>,
    );

    const drawer = screen.getByRole('dialog', { name: 'Chi tiết giá vé' });
    fireEvent.keyDown(drawer, { key: 'Escape' });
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

  it('opens DatePicker on the future minDate month when no value is selected', () => {
    const futureDate = new Date();
    futureDate.setMonth(futureDate.getMonth() + 2, 15);
    const futureYear = futureDate.getFullYear();
    const futureMonth = futureDate.getMonth() + 1;
    const futureMinDate = `${futureYear}-${String(futureMonth).padStart(2, '0')}-15`;

    render(<DatePicker label="Ngày đi" minDate={futureMinDate} />);

    fireEvent.click(screen.getByRole('button', { name: /Ngày đi/i }));

    expect(screen.getByText(`Tháng ${futureMonth}/${futureYear}`)).toBeInTheDocument();
  });

  it('supports DOB year/month selection and keeps typed dates in ISO form', () => {
    function Harness() {
      const [value, setValue] = React.useState('2000-02-29');
      return <><DatePicker dobMode label="DOB" value={value} onChange={setValue} /><output data-testid="iso">{value}</output></>;
    }
    render(<Harness />);
    const input = screen.getByRole('textbox', { name: 'DOB' });
    fireEvent.change(input, { target: { value: '15/03/2001' } });
    expect(input).toHaveValue('15/03/2001');
    expect(screen.getByTestId('iso')).toHaveTextContent('2001-03-15');
    fireEvent.change(input, { target: { value: '29/02/2000' } });
    expect(screen.getByTestId('iso')).toHaveTextContent('2000-02-29');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Chọn năm' }), { target: { value: '1999' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Chọn tháng' }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: '28' }));
    expect(screen.getByTestId('iso')).toHaveTextContent('1999-02-28');
  });

  it('rejects invalid, incomplete and out of range typed DOB instead of retaining old value', () => {
    function Harness() {
      const [value, setValue] = React.useState('2000-02-29');
      return <><DatePicker dobMode label="DOB" value={value} onChange={setValue} minDate="1990-01-01" maxDate="2010-12-31" /><output data-testid="iso">{value}</output></>;
    }
    render(<Harness />);
    const input = screen.getByRole('textbox', { name: 'DOB' });
    fireEvent.change(input, { target: { value: '29/02/1900' } });
    expect(screen.getByTestId('iso')).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '31/02/2000' } });
    expect(screen.getByTestId('iso')).toBeEmptyDOMElement();
    fireEvent.change(input, { target: { value: '29/02/200' } });
    expect(screen.getByTestId('iso')).toBeEmptyDOMElement();
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByTestId('iso')).toBeEmptyDOMElement();
    fireEvent.change(input, { target: { value: '29/02/2000' } });
    expect(screen.getByTestId('iso')).toHaveTextContent('2000-02-29');
  });

  it('keeps focus and partial draft while controlled DOB changes character by character, then syncs external reset and prefill', () => {
    function Harness() {
      const [value, setValue] = React.useState('1990-01-20');
      return <><DatePicker dobMode label="DOB" value={value} onChange={setValue} /><output data-testid="iso">{value}</output><button onClick={() => setValue('')}>Reset</button><button onClick={() => setValue('2010-12-31')}>Prefill</button></>;
    }
    render(<Harness />);
    const input = screen.getByRole('textbox', { name: 'DOB' });
    input.focus();
    for (const value of ['2', '29', '29/', '29/0', '29/02/', '29/02/2', '29/02/20', '29/02/200', '29/02/2000']) {
      fireEvent.change(input, { target: { value } });
      expect(input).toHaveFocus();
      expect(input).toHaveValue(value);
      expect(screen.getByTestId('iso')).toHaveTextContent(value === '29/02/2000' ? '2000-02-29' : '');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(input).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Prefill' }));
    expect(input).toHaveValue('31/12/2010');
  });

  it('restores invalid-state accessibility on the default picker trigger when error text is hidden', () => {
    render(<DatePicker label="Departure" error="Required" hideErrorMessage />);
    const trigger = screen.getByRole('button', { name: 'Departure' });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAttribute('aria-describedby', `${trigger.id}-error`);
    expect(trigger).toHaveAttribute('data-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
