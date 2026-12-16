import { ArrowLeft } from 'lucide-react';
import * as React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';
import { Button } from '@/components/ui/button';
import { calcServerClockOffset, getRemainingTtlSeconds } from '@/lib/passengerRules';
import { AuthAlertBanner } from './AuthAlertBanner';
import { OtpInput } from './OtpInput';

type AuthTokenData = components['schemas']['AuthTokenData'];
type OtpChallengeData = components['schemas']['OtpChallengeData'];
type RegisterRequest = components['schemas']['RegisterRequest'];

export interface OtpVerificationPanelProps {
  challenge: OtpChallengeData;
  serverTimestamp: string;
  registerPayload: RegisterRequest;
  onVerified: (tokenData: AuthTokenData) => void;
  onBackToRegister: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(safe / 60)).padStart(2, '0');
  const seconds = String(safe % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function OtpVerificationPanel({
  challenge,
  serverTimestamp,
  registerPayload,
  onVerified,
  onBackToRegister,
}: OtpVerificationPanelProps) {
  const { t } = useTranslation('auth');
  const [activeChallenge, setActiveChallenge] = useState<OtpChallengeData>(challenge);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(() =>
    calcServerClockOffset(serverTimestamp),
  );
  const [otpCode, setOtpCode] = useState('');
  const [otpRemainingSeconds, setOtpRemainingSeconds] = useState<number>(() =>
    getRemainingTtlSeconds(challenge.otpExpiresAt, calcServerClockOffset(serverTimestamp)),
  );
  const [resendSecondsLeft, setResendSecondsLeft] = useState<number>(() =>
    Math.max(0, challenge.resendAvailableInSeconds ?? 60),
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setOtpRemainingSeconds(getRemainingTtlSeconds(activeChallenge.otpExpiresAt, clockOffsetMs));
      setResendSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeChallenge.otpExpiresAt, clockOffsetMs]);

  const handleOtpChange = (nextCode: string) => {
    setOtpCode(nextCode);
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const handleVerifySubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (otpCode.length < 6) {
      setErrorMessage(t('validation.otpIncomplete'));
      return;
    }

    setIsVerifying(true);
    try {
      const { data, error, response } = await apiClient.POST('/auth/verify-otp', {
        body: {
          identifier: activeChallenge.identifier,
          otpCode,
        },
      });

      if (data?.success && data.data) {
        onVerified(data.data);
        return;
      }

      if (response.status === 429 || error?.error?.code === 'RATE_LIMIT_EXCEEDED') {
        setErrorMessage(error?.error?.message || t('otp.errors.rateLimited'));
        return;
      }

      setErrorMessage(error?.error?.message || t('otp.errors.invalidOrExpired'));
    } catch {
      setErrorMessage(t('common.genericError'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendSecondsLeft > 0 || isResending || isVerifying) {
      return;
    }

    setErrorMessage(null);
    setInfoMessage(null);
    setIsResending(true);

    try {
      const { data, error, response } = await apiClient.POST('/auth/register', {
        body: registerPayload,
      });

      if (data?.success && data.data) {
        const nextOffset = calcServerClockOffset(data.meta.timestamp);
        setActiveChallenge(data.data);
        setClockOffsetMs(nextOffset);
        setOtpRemainingSeconds(getRemainingTtlSeconds(data.data.otpExpiresAt, nextOffset));
        setResendSecondsLeft(Math.max(0, data.data.resendAvailableInSeconds ?? 60));
        setOtpCode('');
        setInfoMessage(
          t('otp.resentSuccess', {
            destination: data.data.maskedDestination,
          }),
        );
        return;
      }

      if (response.status === 429 || error?.error?.code === 'RATE_LIMIT_EXCEEDED') {
        setErrorMessage(error?.error?.message || t('register.errors.rateLimited'));
        return;
      }

      setErrorMessage(error?.error?.message || t('common.genericError'));
    } catch {
      setErrorMessage(t('common.genericError'));
    } finally {
      setIsResending(false);
    }
  };

  const isBusy = isVerifying || isResending;

  return (
    <form onSubmit={handleVerifySubmit} noValidate className="flex flex-col gap-4">
      <div className="space-y-1">
        <h2 className="text-h3 font-bold text-text-primary">{t('otp.heading')}</h2>
        <p className="text-small text-text-secondary">
          {t('otp.description', {
            destination: activeChallenge.maskedDestination,
            maxAttempts: activeChallenge.maxAttemptsPerHour,
          })}
        </p>
      </div>

      {infoMessage ? <AuthAlertBanner variant="success" message={infoMessage} /> : null}
      {errorMessage ? <AuthAlertBanner variant="error" message={errorMessage} /> : null}

      <OtpInput
        value={otpCode}
        onChange={handleOtpChange}
        disabled={isBusy}
        hasError={Boolean(errorMessage)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-body font-bold text-semantic-danger">
          {otpRemainingSeconds > 0
            ? t('otp.expiresRemaining', { time: formatMmSs(otpRemainingSeconds) })
            : t('otp.expired')}
        </p>

        <button
          type="button"
          onClick={handleResendOtp}
          disabled={resendSecondsLeft > 0 || isBusy}
          className="text-small font-semibold text-brand-primary transition-colors hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:font-normal disabled:text-text-muted disabled:no-underline"
        >
          {resendSecondsLeft > 0
            ? t('otp.resendCountdown', { seconds: resendSecondsLeft })
            : t('otp.resendButton')}
        </button>
      </div>

      <Button
        type="submit"
        variant="accent"
        loading={isVerifying}
        disabled={isBusy}
        className="h-[42px] w-full"
      >
        {t('otp.submitButton')}
      </Button>

      <button
        type="button"
        onClick={onBackToRegister}
        disabled={isBusy}
        className="inline-flex items-center justify-center gap-1.5 text-small font-medium text-text-secondary hover:text-brand-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>{t('otp.backToRegister')}</span>
      </button>
    </form>
  );
}
