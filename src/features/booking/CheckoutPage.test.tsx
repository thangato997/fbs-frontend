import { fireEvent, render, screen, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { StrictMode } from 'react';
import { CheckoutPage } from './CheckoutPage';
import { useBookingStore, type BookingCreatedData } from '@/stores/useBookingStore';
import '@/i18n';
import i18n from '@/i18n';
import * as bookingApi from './api/bookingResultApi';
import * as paymentApi from './api/paymentApi';

const booking = {
  bookingId: 90001, pnrCode: 'TST123', status: 'PENDING_PAYMENT', ttlExpiresAt: '2099-01-01T12:00:00Z', ttlRemainingSeconds: 900,
  contact: { fullName: 'TEST USER', email: 'test@example.com', phone: '0900000000' }, segments: [], passengers: [],
  priceBreakdown: { totalBaseFare: 1000000, totalTaxAndSurcharge: 100000, totalServiceFee: 0, totalAncillary: 0, discountAmount: 0, grandTotal: 1100000, currency: 'VND' },
} as BookingCreatedData;

function renderPage(entry = '/booking/checkout', strict = false) {
  const app = <MemoryRouter initialEntries={[entry]}><Routes><Route path="/booking/checkout" element={<CheckoutPage />} /><Route path="/booking/passengers" element={<div>Passenger step</div>} /><Route path="/booking/result/:pnr" element={<div>Booking result</div>} /><Route path="/" element={<div>SCR-01 Home</div>} /></Routes></MemoryRouter>;
  return render(strict ? <StrictMode>{app}</StrictMode> : app);
}

describe('SCR-06 checkout Phase 1', () => {
  beforeEach(async () => { useBookingStore.getState().resetBooking(); await i18n.changeLanguage('en'); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('renders responsive payment options, current order total and allows method selection', () => {
    useBookingStore.getState().setBookingCreated(booking);
    renderPage();
    expect(screen.getByText('Choose a payment method')).toBeInTheDocument();
    expect(screen.getByText('1.100.000 ₫')).toBeInTheDocument();
    const radio = screen.getByRole('radio', { name: 'MoMo' });
    fireEvent.click(radio);
    expect(radio).toBeChecked();
  });

  it('requires terms and method before enabling payment CTA', () => {
    useBookingStore.getState().setBookingCreated(booking);
    renderPage();
    const cta = screen.getByRole('button', { name: 'Continue to payment' });
    expect(cta).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    expect(cta).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(cta).toBeEnabled();
  });

  it('initiates once on rapid clicks and sends a UUIDv4 key', async () => {
    useBookingStore.getState().setBookingCreated(booking);
    let finish!: (result: Awaited<ReturnType<typeof paymentApi.initiatePayment>>) => void;
    const initiate = vi.spyOn(paymentApi, 'initiatePayment').mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    const cta = screen.getByRole('button', { name: 'Continue to payment' });
    fireEvent.click(cta);
    fireEvent.click(cta);
    expect(initiate).toHaveBeenCalledOnce();
    expect(initiate.mock.calls[0]?.[1]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    await act(async () => finish({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'QR-SAMPLE', ttlExpiresAt: '2099-01-01T12:00:00Z' }));
    expect(screen.getByRole('dialog', { name: 'Scan to pay' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Payment QR code' })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toContainElement(document.querySelector('svg[aria-label="Payment QR code"]'));
  });

  it('polls QR payment status and routes to SCR-07 after terminal confirmation; closing does not retry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'QR-PAYLOAD', ttlExpiresAt: '2030-01-01T00:04:00Z' });
    const status = vi.spyOn(bookingApi, 'fetchBookingStatus').mockResolvedValue({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'TICKETED', pollingIntervalSeconds: 3 });
    renderPage('/booking/checkout?pnr=TST123');
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(status).toHaveBeenCalled();
    expect(screen.getByText('Booking result')).toBeInTheDocument();
  });

  it('stops QR polling after close and reopens pending QR without a second initiation', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    const initiate = vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'QR-PAYLOAD', ttlExpiresAt: '2030-01-01T00:04:00Z' });
    const status = vi.spyOn(bookingApi, 'fetchBookingStatus').mockResolvedValue({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'PENDING_PAYMENT', pollingIntervalSeconds: 3 });
    renderPage('/booking/checkout?pnr=TST123');
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(status).not.toHaveBeenCalled();
    expect(initiate).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Continue to payment' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Reopen payment QR' }));
    expect(screen.getByRole('dialog', { name: 'Scan to pay' })).toBeInTheDocument();
    expect(initiate).toHaveBeenCalledOnce();
  });

  it('hides booking A QR immediately when store identity changes to booking B', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    const initiate = vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'BOOKING-A-QR', ttlExpiresAt: '2030-01-01T00:04:00Z' });
    renderPage('/booking/checkout?pnr=TST123');
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); });
    expect(screen.getByRole('dialog', { name: 'Scan to pay' })).toBeInTheDocument();
    useBookingStore.getState().setBookingCreated({ ...booking, bookingId: 90002, pnrCode: 'BOOKB2', ttlExpiresAt: '2030-01-01T00:05:00Z' });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(screen.queryByRole('dialog', { name: 'Scan to pay' })).not.toBeInTheDocument();
    expect(screen.queryByText('BOOKING-A-QR')).not.toBeInTheDocument();
    expect(initiate).toHaveBeenCalledOnce();
  });

  it('keeps expiry recovery closed on network uncertainty and allows status retry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:00:01Z' });
    vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'QR-PAYLOAD', ttlExpiresAt: '2030-01-01T00:00:01Z' });
    const status = vi.spyOn(bookingApi, 'fetchBookingStatus').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'PENDING_PAYMENT', pollingIntervalSeconds: 3, ttlExpiresAt: '2030-01-01T00:00:10Z' });
    renderPage('/booking/checkout?pnr=TST123');
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByRole('dialog', { name: 'Booking hold expired' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('We could not verify this booking');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry status check' })); await Promise.resolve(); await Promise.resolve(); });
    expect(status).toHaveBeenCalledTimes(2);
    expect(Date.parse(useBookingStore.getState().bookingCreated?.ttlExpiresAt ?? '')).toBe(Date.parse('2030-01-01T00:00:10Z'));
  });

  it('rechecks status at QR TTL expiry before showing recovery', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:00:02Z' });
    vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'QR-PAYLOAD', ttlExpiresAt: '2030-01-01T00:00:02Z' });
    const status = vi.spyOn(bookingApi, 'fetchBookingStatus').mockResolvedValue({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'PENDING_PAYMENT', pollingIntervalSeconds: 3 });
    renderPage('/booking/checkout?pnr=TST123');
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); await Promise.resolve(); });
    expect(status).toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Booking hold expired' })).toBeInTheDocument();
  });

  it('ignores malformed QR image URLs without crashing and still renders payload QR', async () => {
    useBookingStore.getState().setBookingCreated(booking);
    vi.spyOn(paymentApi, 'initiatePayment').mockResolvedValue({ paymentId: 1, transactionRef: 'TX-1', bookingId: booking.bookingId, pnrCode: booking.pnrCode, paymentMethod: 'VNPAY_QR', amount: 10, currency: 'VND', status: 'PENDING', qrCodeData: 'SAFE-PAYLOAD', qrImageUrl: 'javascript:alert(1)', ttlExpiresAt: '2099-01-01T12:00:00Z' });
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' })); await Promise.resolve(); });
    expect(screen.getByRole('dialog', { name: 'Scan to pay' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Payment QR code' })).toBeInTheDocument();
    expect(document.querySelector('img[src^="javascript:"]')).toBeNull();
  });

  it('reuses the same idempotency key after an uncertain API error', async () => {
    useBookingStore.getState().setBookingCreated(booking);
    const initiate = vi.spyOn(paymentApi, 'initiatePayment').mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Error('network'));
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'VNPay QR' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    await act(async () => { await Promise.resolve(); });
    expect(initiate).toHaveBeenCalledTimes(2);
    expect(initiate.mock.calls[0]?.[1]).toBe(initiate.mock.calls[1]?.[1]);
  });

  it('shows a safe error and blocks payment after expiry', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:00:00Z' });
    const initiate = vi.spyOn(paymentApi, 'initiatePayment');
    renderPage();
    expect(initiate).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('handles missing booking context and routes back to passenger step', () => {
    renderPage();
    expect(screen.getByText('Booking details are unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to passengers' }));
    expect(screen.getByText('Passenger step')).toBeInTheDocument();
  });

  it('fails closed for a requested PNR that differs from the stored booking', () => {
    useBookingStore.getState().setBookingCreated(booking);
    const initiate = vi.spyOn(paymentApi, 'initiatePayment');
    renderPage('/booking/checkout?pnr=OTHER1');
    expect(screen.getByText('This session has no exact booking context. The status API does not return the price breakdown needed for checkout. Use booking lookup to recover the booking; this checkout cannot reconstruct its totals.')).toBeInTheDocument();
    expect(screen.queryByText('Choose a payment method')).not.toBeInTheDocument();
    expect(initiate).not.toHaveBeenCalled();
  });

  it('routes a terminal paid status to its result page without requiring TTL', () => {
    useBookingStore.getState().setBookingCreated({ ...booking, status: 'TICKETED', ttlExpiresAt: '' });
    renderPage();
    expect(screen.getByText('Booking result')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps payment blocked after failed status refresh and permits retry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    const status = vi.spyOn(bookingApi, 'fetchBookingStatus').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'PENDING_PAYMENT', pollingIntervalSeconds: 3, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    renderPage('/booking/checkout?pnr=TST123');
    await act(async () => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByRole('alert')).toHaveTextContent('We could not verify this booking');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry status check' })); await Promise.resolve(); await Promise.resolve(); });
    expect(status).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('We could not verify this booking. Payment is paused until its status is checked.')).not.toBeInTheDocument();
  });

  it('uses server clock offset and warns below 180 seconds', () => {
    vi.useFakeTimers();
    const now = Date.parse('2030-01-01T00:00:00Z');
    vi.setSystemTime(now);
    useBookingStore.getState().setServerClockOffsetMs(1000);
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: new Date(now + 181_000).toISOString() });
    renderPage();
    expect(screen.getByText('Time left: 03:00')).not.toHaveClass('text-semantic-danger-foreground');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('Time left: 02:59')).toHaveClass('text-semantic-danger-foreground');
  });

  it('clamps exact expiry to zero, locks CTA and navigates modal to SCR-01', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:00:00Z' });
    renderPage();
    expect(screen.getByText('Time left: 00:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Search for flights' }));
    expect(screen.getByText('SCR-01 Home')).toBeInTheDocument();
  });

  it('expires after tab sleep and resynchronizes authoritative booking status', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    const statusSpy = vi.spyOn(bookingApi, 'fetchBookingStatus').mockResolvedValue({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'EXPIRED', pollingIntervalSeconds: 3, ttlExpiresAt: '2030-01-01T00:04:00Z' });
    renderPage();
    await act(async () => { vi.setSystemTime('2030-01-01T00:06:00Z'); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); await Promise.resolve(); });
    expect(statusSpy).toHaveBeenCalledWith('TST123');
    expect(useBookingStore.getState().bookingCreated?.status).toBe('EXPIRED');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('ignores a stale status response after booking context changes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-01T00:00:00Z');
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '2030-01-01T00:05:00Z' });
    let resolveStatus!: (value: Awaited<ReturnType<typeof bookingApi.fetchBookingStatus>>) => void;
    const statusSpy = vi.spyOn(bookingApi, 'fetchBookingStatus').mockImplementation(() => new Promise((resolve) => { resolveStatus = resolve; }));
    renderPage();
    await act(async () => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); });
    expect(statusSpy).toHaveBeenCalledOnce();
    useBookingStore.getState().setBookingCreated({ ...booking, bookingId: 90002, pnrCode: 'NEW123' });
    await act(async () => { resolveStatus({ bookingId: booking.bookingId, pnrCode: booking.pnrCode, status: 'EXPIRED', pollingIntervalSeconds: 3, ttlExpiresAt: '2030-01-01T00:04:00Z' }); await Promise.resolve(); });
    expect(useBookingStore.getState().bookingCreated?.bookingId).toBe(90002);
    expect(useBookingStore.getState().bookingCreated?.status).toBe('PENDING_PAYMENT');
  });

  it('fails closed for missing or invalid deadline', () => {
    useBookingStore.getState().setBookingCreated({ ...booking, ttlExpiresAt: '' });
    renderPage();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
