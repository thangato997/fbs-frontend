import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { OrderSummarySidebar } from './components/OrderSummarySidebar';
import { retreatBookingWizard } from './bookingWizard';
import { fetchBookingStatus, getBookingStatusMeta } from './api/bookingResultApi';
import { useBookingStore } from '@/stores/useBookingStore';
import { createIntentIdempotencyKey } from '@/api/authSession';
import { initiatePayment, type InitiatePaymentData } from './api/paymentApi';
import { formatVnd } from '@/lib/format';

const METHODS = ['VNPAY_QR', 'MOMO', 'NAPAS_ATM', 'CARD_INTL'] as const;
type PaymentMethod = (typeof METHODS)[number];

export function CheckoutPage() {
  const { t } = useTranslation('booking');
  const navigate = useNavigate();
  const booking = useBookingStore((state) => state.bookingCreated);
  const offset = useBookingStore((state) => state.serverClockOffsetMs);
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [accepted, setAccepted] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [now, setNow] = useState(() => new Date().getTime());
  const [resyncing, setResyncing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState(false);
  const [paymentResult, setPaymentResult] = useState<InitiatePaymentData | null>(null);
  const requestId = useRef(0);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const attempt = useRef<{ identity: string; key: string } | null>(null);
  useEffect(() => () => { mounted.current = false; requestId.current += 1; }, []);
  const hasContext = Boolean(booking?.bookingId && booking.pnrCode && booking.priceBreakdown);
  const deadline = booking ? Date.parse(booking.ttlExpiresAt) : Number.NaN;
  const deadlineValid = Number.isFinite(deadline);
  const remaining = deadlineValid ? Math.max(0, Math.ceil((deadline - (now + offset)) / 1000)) : 0;
  const expired = !deadlineValid || remaining === 0 || booking?.status === 'EXPIRED';
  const terminal = booking?.status !== 'PENDING_PAYMENT';

  const beginPayment = async () => {
    if (inFlight.current || !booking || !method || !accepted || expired || terminal || resyncing) return;
    const identity = `${booking.bookingId}:${method}`;
    if (!attempt.current || attempt.current.identity !== identity) attempt.current = { identity, key: createIntentIdempotencyKey() };
    const key = attempt.current.key;
    const request = ++requestId.current;
    inFlight.current = true;
    setSubmitting(true);
    setPaymentError(false);
    try {
      const result = await initiatePayment({ bookingId: booking.bookingId, paymentMethod: method, returnUrl: new URL(`/booking/result/${booking.pnrCode}`, window.location.origin).toString() }, key);
      const current = useBookingStore.getState().bookingCreated;
      if (!mounted.current || request !== requestId.current || !current || current.bookingId !== booking.bookingId || current.status !== 'PENDING_PAYMENT') return;
      const currentRemaining = Date.parse(current.ttlExpiresAt) - (Date.now() + useBookingStore.getState().serverClockOffsetMs);
      if (!Number.isFinite(currentRemaining) || currentRemaining <= 0 || Date.parse(result.ttlExpiresAt) <= Date.now() + useBookingStore.getState().serverClockOffsetMs) return;
      if (result.paymentUrl) {
        const url = new URL(result.paymentUrl);
        if (url.protocol !== 'https:') throw new Error('unsafe payment url');
        window.location.assign(url.toString());
      } else if (result.qrCodeData || result.qrImageUrl) setPaymentResult(result);
      else throw new Error('missing payment instructions');
    } catch {
      setPaymentError(true);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!booking || !hasContext) return;
    let active = true;
    const syncStatus = async () => {
      const id = ++requestId.current;
      setResyncing(true);
      setNow(Date.now());
      try {
        const status = await fetchBookingStatus(booking.pnrCode);
        if (!active || id !== requestId.current || status.bookingId !== booking.bookingId || status.pnrCode.toUpperCase() !== booking.pnrCode.toUpperCase()) return;
        const current = useBookingStore.getState().bookingCreated;
        if (!current || current.bookingId !== booking.bookingId) return;
        const meta = getBookingStatusMeta(booking.pnrCode);
        useBookingStore.getState().setBookingCreated({
          ...current,
          status: status.status,
          ttlExpiresAt: status.ttlExpiresAt ?? '',
          ttlRemainingSeconds: status.ttlRemainingSeconds ?? 0,
        }, Date.now() + (meta?.serverClockOffsetMs ?? 0));
        setNow(Date.now());
      } catch {
        // Do not allow payment when the server state cannot be verified after wake.
      } finally {
        if (active && id === requestId.current) setResyncing(false);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void syncStatus();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      requestId.current += 1;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [booking, hasContext]);

  if (!hasContext) {
    return <Card className="mx-auto max-w-3xl p-6"><h1 className="text-h2 font-bold">{t('checkout.missingTitle')}</h1><p className="mt-2 text-text-secondary">{t('checkout.missingDescription')}</p><Button className="mt-5" onClick={() => navigate(retreatBookingWizard('SCR-06') ?? '/booking/passengers')}>{t('checkout.back')}</Button></Card>;
  }

  return <div className="mx-auto grid w-full max-w-[1016px] grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
    <section className="flex flex-col gap-5">
      <Card className="p-5 md:p-6"><div className={`mb-4 rounded-md px-4 py-3 font-mono text-lg font-bold ${remaining < 180 ? 'bg-semantic-danger/10 text-semantic-danger-foreground' : 'bg-surface-subtle text-text-primary'}`} aria-live="polite">{t('checkout.ttl', { time: `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}` })}</div>{resyncing && <p role="status">{t('checkout.syncing')}</p>}<CardHeader className="p-0"><CardTitle>{t('checkout.title')}</CardTitle></CardHeader><fieldset className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><legend className="sr-only">{t('checkout.methodLabel')}</legend>{METHODS.map((option) => <label key={option} className={`flex min-h-20 cursor-pointer items-center gap-3 rounded-lg border p-4 focus-within:ring-2 focus-within:ring-ring ${method === option ? 'border-primary bg-brand-primary-light/30' : 'border-border'}`}><input type="radio" name="payment-method" value={option} checked={method === option} onChange={() => setMethod(option)} className="size-4 accent-brand-primary"/><span className="font-semibold">{t(`checkout.methods.${option}`)}</span></label>)}</fieldset>{attempted && !method && <p role="alert" className="mt-2 text-small text-semantic-danger-foreground">{t('checkout.methodRequired')}</p>}</Card>
      <Card className="p-5 md:p-6"><label className="flex items-start gap-3 text-small text-text-secondary"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 size-4 accent-brand-primary"/><span>{t('checkout.terms')}</span></label>{attempted && !accepted && <p role="alert" className="mt-2 text-small text-semantic-danger-foreground">{t('checkout.termsRequired')}</p>}{paymentError && <p role="alert" className="mt-3 text-small text-semantic-danger-foreground">{t('checkout.paymentError')}</p>}<Button className="mt-5 w-full" disabled={!accepted || !method || expired || terminal || resyncing || submitting} onClick={() => { setAttempted(true); void beginPayment(); }}>{submitting ? t('checkout.submitting') : t('checkout.payCta')}</Button></Card>
    </section>
    <OrderSummarySidebar />
    {paymentResult && <Card role="dialog" aria-modal="true" aria-label={t('checkout.qrTitle')} className="fixed inset-0 z-50 m-auto h-fit max-w-md"><h2 className="text-h2 font-bold">{t('checkout.qrTitle')}</h2>{paymentResult.qrImageUrl && <img src={new URL(paymentResult.qrImageUrl).protocol === 'https:' ? paymentResult.qrImageUrl : undefined} alt={t('checkout.qrAlt')} className="mx-auto max-h-64"/>}<p className="break-all font-mono">{paymentResult.qrCodeData}</p><p>{t('checkout.amount', { amount: formatVnd(paymentResult.amount) })}</p></Card>}
    {expired && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="checkout-expired-title"><Card className="w-full max-w-md"><h2 id="checkout-expired-title" className="text-h2 font-bold">{t('checkout.expiredTitle')}</h2><p className="text-text-secondary">{t('checkout.expiredDescription')}</p><Button onClick={() => navigate('/')}>{t('checkout.searchAgain')}</Button></Card></div>}
  </div>;
}
