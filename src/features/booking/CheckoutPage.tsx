import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { OrderSummarySidebar } from './components/OrderSummarySidebar';
import { retreatBookingWizard } from './bookingWizard';
import { fetchBookingStatus, getBookingStatusMeta } from './api/bookingResultApi';
import { useBookingStore } from '@/stores/useBookingStore';
import { createIntentIdempotencyKey } from '@/api/authSession';
import { initiatePayment, type InitiatePaymentData } from './api/paymentApi';
import { formatVnd } from '@/lib/format';
import { QRCodeSVG } from 'qrcode.react';
import { Modal } from '@/components/ui/modal';

const METHODS = ['VNPAY_QR', 'MOMO', 'NAPAS_ATM', 'CARD_INTL'] as const;
type PaymentMethod = (typeof METHODS)[number];

export function CheckoutPage() {
  const { t } = useTranslation('booking');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedPnr = searchParams.get('pnr')?.trim().toUpperCase() ?? '';
  const booking = useBookingStore((state) => state.bookingCreated);
  const offset = useBookingStore((state) => state.serverClockOffsetMs);
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [accepted, setAccepted] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [now, setNow] = useState(() => new Date().getTime());
  const [resyncing, setResyncing] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState(false);
  const [paymentResult, setPaymentResult] = useState<{ identity: string; result: InitiatePaymentData } | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [serverPollSeconds, setServerPollSeconds] = useState(5);
  const [expiryCheck, setExpiryCheck] = useState<'idle' | 'confirmed' | 'failed'>('idle');
  const paymentGeneration = useRef(0);
  const statusGeneration = useRef(0);
  const retryStatusRef = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const attempt = useRef<{ identity: string; key: string } | null>(null);
  const statusRun = useRef<{ identity: string; promise: Promise<void> } | null>(null);
  const priorBookingIdentity = useRef(booking ? `${booking.bookingId}:${booking.pnrCode.trim().toUpperCase()}` : '');
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; paymentGeneration.current += 1; statusGeneration.current += 1; };
  }, []);
  const pnrMatches = !requestedPnr || booking?.pnrCode.toUpperCase() === requestedPnr;
  const hasContext = Boolean(booking?.bookingId && booking.pnrCode && booking.priceBreakdown && pnrMatches);
  const bookingIdentity = booking ? `${booking.bookingId}:${booking.pnrCode.trim().toUpperCase()}` : '';
  const currentPayment = paymentResult?.identity === bookingIdentity ? paymentResult.result : null;
  useEffect(() => {
    if (priorBookingIdentity.current === bookingIdentity) return;
    priorBookingIdentity.current = bookingIdentity;
    paymentGeneration.current += 1;
    setPaymentResult(null);
    setQrOpen(false);
    setExpiryCheck('idle');
    setPaymentError(false);
    setStatusError(false);
    setSubmitting(false);
    inFlight.current = false;
    attempt.current = null;
  }, [bookingIdentity]);
  const deadline = booking ? Date.parse(booking.ttlExpiresAt) : Number.NaN;
  const deadlineValid = Number.isFinite(deadline);
  const remaining = deadlineValid ? Math.max(0, Math.ceil((deadline - (now + offset)) / 1000)) : 0;
  const ttlElapsed = booking?.status === 'PENDING_PAYMENT' && (!deadlineValid || remaining === 0);
  const expired = Boolean(booking?.status === 'EXPIRED' || (ttlElapsed && !currentPayment) || (ttlElapsed && currentPayment && expiryCheck === 'confirmed'));
  const terminal = booking?.status !== 'PENDING_PAYMENT';

  const beginPayment = async () => {
    if (inFlight.current || currentPayment || !booking || !method || !accepted || expired || terminal || resyncing || statusError || !hasContext) return;
    const identity = `${bookingIdentity}:${method}`;
    if (!attempt.current || attempt.current.identity !== identity) attempt.current = { identity, key: createIntentIdempotencyKey() };
    const key = attempt.current.key;
    const request = ++paymentGeneration.current;
    inFlight.current = true;
    setSubmitting(true);
    setPaymentError(false);
    try {
      const result = await initiatePayment({ bookingId: booking.bookingId, paymentMethod: method, returnUrl: new URL(`/booking/result/${booking.pnrCode}`, window.location.origin).toString() }, key);
      const current = useBookingStore.getState().bookingCreated;
      if (!mounted.current || request !== paymentGeneration.current || !current || current.bookingId !== booking.bookingId || current.pnrCode.toUpperCase() !== booking.pnrCode.toUpperCase() || current.status !== 'PENDING_PAYMENT' || method !== result.paymentMethod || result.bookingId !== booking.bookingId || result.pnrCode.toUpperCase() !== booking.pnrCode.toUpperCase()) return;
      const currentRemaining = Date.parse(current.ttlExpiresAt) - (Date.now() + useBookingStore.getState().serverClockOffsetMs);
      if (!Number.isFinite(currentRemaining) || currentRemaining <= 0 || Date.parse(result.ttlExpiresAt) <= Date.now() + useBookingStore.getState().serverClockOffsetMs) return;
      if (result.paymentUrl) {
        const url = new URL(result.paymentUrl);
        if (url.protocol !== 'https:') throw new Error('unsafe payment url');
        window.location.assign(url.toString());
      } else if (result.qrCodeData || result.qrImageUrl) { setPaymentResult({ identity: bookingIdentity, result }); setQrOpen(true); setExpiryCheck('idle'); }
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
    const identity = bookingIdentity;
    const syncStatus = (): Promise<void> => {
      if (statusRun.current?.identity === identity) return statusRun.current.promise;
      const id = ++statusGeneration.current;
      setResyncing(true);
      setStatusError(false);
      setNow(Date.now());
      const promise = fetchBookingStatus(booking.pnrCode).then((status) => {
        if (!active || id !== statusGeneration.current || status.bookingId !== booking.bookingId || status.pnrCode.trim().toUpperCase() !== booking.pnrCode.trim().toUpperCase()) throw new Error('Booking status identity mismatch');
        const current = useBookingStore.getState().bookingCreated;
        if (!current || current.bookingId !== booking.bookingId || current.pnrCode.trim().toUpperCase() !== booking.pnrCode.trim().toUpperCase()) throw new Error('Booking changed');
        const meta = getBookingStatusMeta(booking.pnrCode);
        const absoluteExpiry = status.ttlExpiresAt && Number.isFinite(Date.parse(status.ttlExpiresAt))
          ? status.ttlExpiresAt
          : typeof status.ttlRemainingSeconds === 'number' && Number.isFinite(status.ttlRemainingSeconds)
            ? new Date((meta?.fetchedAtMs ?? Date.now()) + (meta?.serverClockOffsetMs ?? 0) + status.ttlRemainingSeconds * 1000).toISOString()
            : current.ttlExpiresAt;
        useBookingStore.getState().setBookingCreated({ ...current, status: status.status, ttlExpiresAt: absoluteExpiry, ttlRemainingSeconds: status.ttlRemainingSeconds ?? current.ttlRemainingSeconds }, Date.now() + (meta?.serverClockOffsetMs ?? 0));
        setServerPollSeconds(Math.max(2, Math.min(15, status.pollingIntervalSeconds || 5)));
        const stillPendingAndExpired = status.status === 'PENDING_PAYMENT' && (!Number.isFinite(Date.parse(absoluteExpiry)) || Date.parse(absoluteExpiry) <= Date.now() + (meta?.serverClockOffsetMs ?? 0));
        if (stillPendingAndExpired) setExpiryCheck('confirmed');
        else setExpiryCheck('idle');
        setNow(Date.now());
      }).catch(() => {
        if (active && id === statusGeneration.current) { setStatusError(true); if (ttlElapsed) setExpiryCheck('failed'); }
      }).finally(() => {
        if (active && id === statusGeneration.current) setResyncing(false);
        if (statusRun.current?.identity === identity) statusRun.current = null;
      });
      statusRun.current = { identity, promise };
      return promise;
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void syncStatus();
    };
    retryStatusRef.current = () => { void syncStatus(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const pollTimer = window.setInterval(() => {
      if (currentPayment && qrOpen && (booking.status === 'PENDING_PAYMENT' || booking.status === 'PAID_PENDING_TICKET')) void syncStatus();
    }, serverPollSeconds * 1000);
    if (ttlElapsed && expiryCheck === 'idle') {
      void syncStatus();
    }
    return () => {
      active = false;
      statusGeneration.current += 1;
      window.clearInterval(pollTimer);
      if (statusRun.current?.identity === identity) statusRun.current = null;
      retryStatusRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [booking, bookingIdentity, currentPayment, hasContext, qrOpen, serverPollSeconds, ttlElapsed, expiryCheck]);

  useEffect(() => {
    if (booking && booking.status !== 'PENDING_PAYMENT' && booking.status !== 'EXPIRED' && pnrMatches) {
      navigate(`/booking/result/${encodeURIComponent(booking.pnrCode)}`, { replace: true });
    }
  }, [booking, navigate, pnrMatches]);

  if (!hasContext) {
    return <Card className="mx-auto max-w-3xl p-6"><h1 className="text-h2 font-bold">{t('checkout.missingTitle')}</h1><p className="mt-2 text-text-secondary">{t(requestedPnr ? 'checkout.recoveryDescription' : 'checkout.missingDescription')}</p><div className="mt-5 flex gap-3"><Button onClick={() => navigate(retreatBookingWizard('SCR-06') ?? '/booking/passengers')}>{t('checkout.back')}</Button>{requestedPnr && <Button variant="outline" onClick={() => navigate('/lookup')}>{t('checkout.recoverBooking')}</Button>}</div></Card>;
  }

  return <div className="mx-auto grid w-full max-w-[1016px] grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
    <section className="flex flex-col gap-5">
      <Card className="p-5 md:p-6"><div className={`mb-4 rounded-md px-4 py-3 font-mono text-lg font-bold ${remaining < 180 ? 'bg-semantic-danger/10 text-semantic-danger-foreground' : 'bg-surface-subtle text-text-primary'}`} aria-live="polite">{t('checkout.ttl', { time: `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}` })}</div>{resyncing && <p role="status">{t('checkout.syncing')}</p>}<CardHeader className="p-0"><CardTitle>{t('checkout.title')}</CardTitle></CardHeader><fieldset className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><legend className="sr-only">{t('checkout.methodLabel')}</legend>{METHODS.map((option) => <label key={option} className={`flex min-h-20 cursor-pointer items-center gap-3 rounded-lg border p-4 focus-within:ring-2 focus-within:ring-ring ${method === option ? 'border-primary bg-brand-primary-light/30' : 'border-border'} ${currentPayment ? 'cursor-not-allowed opacity-60' : ''}`}><input type="radio" name="payment-method" value={option} checked={method === option} disabled={Boolean(currentPayment)} onChange={() => setMethod(option)} className="size-4 accent-brand-primary"/><span className="font-semibold">{t(`checkout.methods.${option}`)}</span></label>)}</fieldset>{attempted && !method && <p role="alert" className="mt-2 text-small text-semantic-danger-foreground">{t('checkout.methodRequired')}</p>}</Card>
      <Card className="p-5 md:p-6"><label className="flex items-start gap-3 text-small text-text-secondary"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 size-4 accent-brand-primary"/><span>{t('checkout.terms')}</span></label>{attempted && !accepted && <p role="alert" className="mt-2 text-small text-semantic-danger-foreground">{t('checkout.termsRequired')}</p>}{paymentError && <p role="alert" className="mt-3 text-small text-semantic-danger-foreground">{t('checkout.paymentError')}</p>}{statusError && <div role="alert" className="mt-3 text-small text-semantic-danger-foreground"><p>{t('checkout.statusError')}</p><Button type="button" variant="outline" className="mt-2" onClick={() => retryStatusRef.current?.()}>{t('checkout.retryStatus')}</Button></div>}<Button className="mt-5 w-full" disabled={!accepted || !method || expired || terminal || resyncing || statusError || submitting || Boolean(paymentResult)} onClick={() => { setAttempted(true); void beginPayment(); }}>{submitting ? t('checkout.submitting') : t('checkout.payCta')}</Button></Card>
    </section>
    <OrderSummarySidebar />
    {currentPayment && <Modal open={qrOpen && !expired} onOpenChange={setQrOpen} title={t('checkout.qrTitle')} description={t('checkout.qrPending')}><div className="flex flex-col items-center gap-3">{currentPayment.qrCodeData && (isSafeHttpsUrl(currentPayment.qrCodeData) ? <SafeQrImage url={currentPayment.qrCodeData} alt={t('checkout.qrAlt')} /> : <QRCodeSVG value={currentPayment.qrCodeData} size={224} level="M" includeMargin aria-label={t('checkout.qrAlt')} />)}{currentPayment.qrImageUrl && <SafeQrImage url={currentPayment.qrImageUrl} alt={t('checkout.qrAlt')} />}{!currentPayment.qrCodeData && !isSafeHttpsUrl(currentPayment.qrImageUrl) && <p role="alert">{t('checkout.qrUnavailable')}</p>}<p>{t('checkout.amount', { amount: formatVnd(currentPayment.amount) })}</p>{statusError && <div role="alert" className="text-center text-semantic-danger-foreground"><p>{t('checkout.statusError')}</p><Button type="button" variant="outline" onClick={() => retryStatusRef.current?.()}>{t('checkout.retryStatus')}</Button></div>}</div></Modal>}
    {currentPayment && !qrOpen && !expired && booking?.status === 'PENDING_PAYMENT' && <Button type="button" variant="outline" onClick={() => setQrOpen(true)}>{t('checkout.reopenQr')}</Button>}
    <Modal open={expired} onOpenChange={() => {}} title={t('checkout.expiredTitle')} description={t('checkout.expiredDescription')}><Button onClick={() => navigate('/')}>{t('checkout.searchAgain')}</Button></Modal>
  </div>;
}

function isSafeHttpsUrl(value?: string | null): boolean {
  if (!value) return false;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

function SafeQrImage({ url, alt }: { url: string; alt: string }) {
  return isSafeHttpsUrl(url) ? <img src={url} alt={alt} className="mx-auto max-h-64" /> : null;
}
