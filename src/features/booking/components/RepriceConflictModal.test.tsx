import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { RepriceConflictModal, type RepricePriceChangePayload } from './RepriceConflictModal';

const makeChange = (
  overrides: Partial<RepricePriceChangePayload> = {},
): RepricePriceChangePayload => ({
  oldTotalAmount: 2090000,
  newTotalAmount: 2290000,
  priceDifference: 200000,
  newRepriceToken: 'rp_new_123',
  expiresAt: '2026-12-20T07:15:00Z',
  ...overrides,
});

describe('FE-08 RepriceConflictModal', () => {
  it('không render gì khi conflictCode là null', () => {
    const { container } = render(
      <RepriceConflictModal
        open
        onOpenChange={vi.fn()}
        conflictCode={null}
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('hiển thị chênh lệch dương và xử lý cả 2 nút ở trạng thái PRICE_CHANGED', () => {
    const onOpenChange = vi.fn();
    const onAcceptNewPrice = vi.fn();
    const onChooseAnotherFlight = vi.fn();
    const change = makeChange();

    render(
      <RepriceConflictModal
        open
        onOpenChange={onOpenChange}
        conflictCode="PRICE_CHANGED"
        message="Giá vé chặng SGN → HAN đã tăng."
        repriceChange={change}
        onAcceptNewPrice={onAcceptNewPrice}
        onChooseAnotherFlight={onChooseAnotherFlight}
      />,
    );

    expect(screen.getByText('Giá vé vừa được cập nhật từ hãng hàng không')).toBeInTheDocument();
    expect(screen.getByText('Giá vé chặng SGN → HAN đã tăng.')).toBeInTheDocument();
    expect(screen.getByText('2.090.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('2.290.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('+200.000 ₫')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý giá mới' }));
    expect(onAcceptNewPrice).toHaveBeenCalledWith(change);

    fireEvent.click(screen.getByRole('button', { name: 'Chọn chuyến khác' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onChooseAnotherFlight).toHaveBeenCalledTimes(1);
  });

  it('hiển thị chênh lệch âm và bằng 0 đúng định dạng', () => {
    const { rerender } = render(
      <RepriceConflictModal
        open
        onOpenChange={vi.fn()}
        conflictCode="PRICE_CHANGED"
        repriceChange={makeChange({
          oldTotalAmount: 2290000,
          newTotalAmount: 2090000,
          priceDifference: -200000,
        })}
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={vi.fn()}
      />,
    );

    expect(screen.getByText('-200.000 ₫')).toBeInTheDocument();

    rerender(
      <RepriceConflictModal
        open
        onOpenChange={vi.fn()}
        conflictCode="PRICE_CHANGED"
        repriceChange={makeChange({
          oldTotalAmount: 2090000,
          newTotalAmount: 2090000,
          priceDifference: 0,
        })}
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={vi.fn()}
      />,
    );

    expect(screen.getByText('0 ₫')).toBeInTheDocument();
    expect(screen.queryByText('+0 ₫')).not.toBeInTheDocument();
  });

  it('fallback sang giao diện OUT_OF_SEATS khi PRICE_CHANGED thiếu repriceChange', () => {
    const onOpenChange = vi.fn();
    const onChooseAnotherFlight = vi.fn();

    render(
      <RepriceConflictModal
        open
        onOpenChange={onOpenChange}
        conflictCode="PRICE_CHANGED"
        message="Không có dữ liệu giá mới."
        repriceChange={null}
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={onChooseAnotherFlight}
      />,
    );

    expect(screen.getByText('Hạng vé đã hết chỗ')).toBeInTheDocument();
    expect(screen.getByText('Không có dữ liệu giá mới.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại danh sách chuyến bay' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onChooseAnotherFlight).toHaveBeenCalledTimes(1);
  });

  it('không lặp message mặc định của OUT_OF_SEATS nhưng hiển thị message tùy chỉnh', () => {
    const defaultDesc =
      'Rất tiếc, hạng vé bạn chọn vừa hết ghế trống. Vui lòng quay lại danh sách để chọn chuyến bay hoặc hạng vé khác.';
    const { rerender } = render(
      <RepriceConflictModal
        open
        onOpenChange={vi.fn()}
        conflictCode="OUT_OF_SEATS"
        message={defaultDesc}
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={vi.fn()}
      />,
    );

    expect(screen.getAllByText(defaultDesc)).toHaveLength(1);

    rerender(
      <RepriceConflictModal
        open
        onOpenChange={vi.fn()}
        conflictCode="OUT_OF_SEATS"
        message="Chuyến VN 214 chỉ còn 0 ghế."
        onAcceptNewPrice={vi.fn()}
        onChooseAnotherFlight={vi.fn()}
      />,
    );

    expect(screen.getByText(defaultDesc)).toBeInTheDocument();
    expect(screen.getByText('Chuyến VN 214 chỉ còn 0 ghế.')).toBeInTheDocument();
  });
});
