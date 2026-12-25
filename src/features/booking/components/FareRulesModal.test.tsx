import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import type { components } from '@/api/generated/schema';
import * as fareApi from '../api/fareApi';
import { FareRulesModal } from './FareRulesModal';

type FareRulesData = components['schemas']['FareRulesData'];

const makeRules = (overrides: Partial<FareRulesData> = {}): FareRulesData => ({
  flightId: 10214,
  fareClassId: 3001,
  classCode: 'ECO_LITE',
  fareFamilyName: 'Eco Lite',
  cabinClass: 'ECONOMY',
  baggage: {
    carryOnKg: 7,
    checkedBaggageKg: 23,
    carryOnNote: '1 kiện xách tay tối đa 7kg',
    checkedBaggageNote: '1 kiện ký gửi tối đa 23kg',
  },
  refundPolicy: {
    allowed: true,
    feeBefore24h: 300000,
    feeWithin24h: 500000,
    serviceFeeNonRefundable: true,
    summaryText: 'Hoàn vé chịu phí.',
  },
  exchangePolicy: {
    allowed: true,
    feeBeforeFlight: 360000,
    minimumHoursBeforeDeparture: 3,
    fareDifferenceRule: 'Thu chênh lệch giá vé.',
    summaryText: 'Đổi vé chịu phí.',
  },
  localizedSections: [{ title: 'Điều kiện khác', rules: ['Không hoàn tiền sau khởi hành.'] }],
  ...overrides,
});

function renderModal(
  targets: Array<{ flightId: number; fareClassId: number; flightNumber?: string }>,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <FareRulesModal open onOpenChange={vi.fn()} targets={targets} fareFamilyName="Eco Lite" />
    </QueryClientProvider>,
  );
}

afterEach(async () => {
  vi.restoreAllMocks();
  await i18n.changeLanguage('vi');
});

describe('FE-08 FareRulesModal', () => {
  it('gọi fare-rules cho mọi target và hiển thị tiêu đề từng chuyến', async () => {
    const spy = vi
      .spyOn(fareApi, 'fetchFlightFareRules')
      .mockImplementation(async (flightId, fareClassId) =>
        makeRules({
          flightId,
          fareClassId,
          localizedSections: [{ title: `Rules ${flightId}`, rules: ['Rule'] }],
        }),
      );

    renderModal([
      { flightId: 10214, fareClassId: 3001, flightNumber: 'VN 214' },
      { flightId: 10215, fareClassId: 3001, flightNumber: 'VN 800' },
    ]);

    expect(await screen.findByText('Điều kiện vé chuyến VN 214')).toBeInTheDocument();
    expect(screen.getByText('Điều kiện vé chuyến VN 800')).toBeInTheDocument();
    expect(spy.mock.calls).toEqual([
      [10214, 3001],
      [10215, 3001],
    ]);
  });

  it('fallback sang các field cấu trúc khi backend không trả text', async () => {
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockResolvedValue(
      makeRules({
        baggage: { carryOnKg: 7, checkedBaggageKg: 23 },
        refundPolicy: {
          allowed: true,
          feeBefore24h: 300000,
          feeWithin24h: 500000,
          serviceFeeNonRefundable: true,
        },
        exchangePolicy: {
          allowed: true,
          feeBeforeFlight: 360000,
          minimumHoursBeforeDeparture: 3,
          fareDifferenceRule: 'Thu chênh lệch giá vé.',
        },
        localizedSections: [],
      }),
    );

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(await screen.findByText('Hành lý xách tay 7kg')).toBeInTheDocument();
    expect(screen.getByText('Hành lý ký gửi 23kg')).toBeInTheDocument();
    expect(screen.getByText('Có thể hoàn vé')).toBeInTheDocument();
    expect(screen.getByText('Hoàn vé trước 24 giờ: 300.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Hoàn vé trong vòng 24 giờ: 500.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Phí dịch vụ không hoàn lại')).toBeInTheDocument();
    expect(screen.getByText('Có thể đổi vé')).toBeInTheDocument();
    expect(screen.getByText('Phí đổi vé: 360.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Đổi vé trước khởi hành tối thiểu 3 giờ')).toBeInTheDocument();
  });

  it('hiển thị thông báo trống khi không có loại điều kiện nào', async () => {
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockResolvedValue(
      makeRules({
        baggage: {},
        refundPolicy: {},
        exchangePolicy: {},
        localizedSections: [],
      }),
    );

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(await screen.findByText('Chưa có điều kiện giá vé chi tiết.')).toBeInTheDocument();
  });

  it('dùng key i18n cho trạng thái lỗi và nút thử lại (EN)', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockRejectedValue(new Error('network'));

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(
      await screen.findByText('Unable to load fare rules. Please try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('fallback độc lập từng dòng hành lý khi chỉ có 1 note', async () => {
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockResolvedValue(
      makeRules({
        baggage: {
          carryOnKg: 10,
          carryOnNote: '1 kiện xách tay đặc biệt 10kg',
          checkedBaggageKg: 23,
        },
        localizedSections: [],
      }),
    );

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(await screen.findByText('1 kiện xách tay đặc biệt 10kg')).toBeInTheDocument();
    expect(screen.getByText('Hành lý ký gửi 23kg')).toBeInTheDocument();
  });

  it('hiển thị thêm minimumHoursBeforeDeparture khi exchange summaryText chưa đề cập', async () => {
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockResolvedValue(
      makeRules({
        exchangePolicy: {
          allowed: true,
          feeBeforeFlight: 360000,
          minimumHoursBeforeDeparture: 3,
          summaryText: 'Đổi vé chịu phí 360.000đ + chênh lệch giá vé.',
        },
        localizedSections: [],
      }),
    );

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(
      await screen.findByText('Đổi vé chịu phí 360.000đ + chênh lệch giá vé.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Đổi vé trước khởi hành tối thiểu 3 giờ')).toBeInTheDocument();
  });

  it('không lặp minimumHoursBeforeDeparture khi exchange summaryText tiếng Việt đã chứa số giờ', async () => {
    vi.spyOn(fareApi, 'fetchFlightFareRules').mockResolvedValue(
      makeRules({
        exchangePolicy: {
          allowed: true,
          feeBeforeFlight: 360000,
          minimumHoursBeforeDeparture: 3,
          summaryText: 'Đổi vé trước 3 giờ khởi hành, phí 360.000đ.',
        },
        localizedSections: [],
      }),
    );

    renderModal([{ flightId: 10214, fareClassId: 3001 }]);

    expect(
      await screen.findByText('Đổi vé trước 3 giờ khởi hành, phí 360.000đ.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Đổi vé trước khởi hành tối thiểu 3 giờ')).not.toBeInTheDocument();
  });
});
