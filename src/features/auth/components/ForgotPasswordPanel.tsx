import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  createForgotPasswordSchema,
  isValidEmail,
  type ForgotPasswordFormValues,
} from '../schemas';
import { AuthAlertBanner } from './AuthAlertBanner';

export interface ForgotPasswordPanelProps {
  onBackToLogin: () => void;
  onProceedToReset: () => void;
}

export function ForgotPasswordPanel({ onBackToLogin, onProceedToReset }: ForgotPasswordPanelProps) {
  const { t } = useTranslation('auth');
  const [apiError, setApiError] = useState<string | null>(null);
  const [maskedEmailSent, setMaskedEmailSent] = useState<string | null>(null);

  const schema = useMemo(() => createForgotPasswordSchema(t), [t]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, touchedFields, dirtyFields, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      email: '',
    },
  });

  const emailValue = useWatch({ control, name: 'email', defaultValue: '' });
  const isEmailValid =
    Boolean(touchedFields.email || dirtyFields.email) && !errors.email && isValidEmail(emailValue);

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setApiError(null);
    setMaskedEmailSent(null);

    try {
      const { data, error, response } = await apiClient.POST('/auth/forgot-password', {
        body: { email: values.email.trim() },
      });

      if (data?.success && data.data) {
        setMaskedEmailSent(data.data.maskedEmail);
        return;
      }

      if (response.status === 429 || error?.error?.code === 'RATE_LIMIT_EXCEEDED') {
        setApiError(error?.error?.message || t('forgotPassword.errors.rateLimited'));
        return;
      }

      setApiError(error?.error?.message || t('common.genericError'));
    } catch {
      setApiError(t('common.genericError'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <h2 className="text-h3 font-bold text-text-primary">{t('forgotPassword.heading')}</h2>
        <p className="text-small text-text-secondary">{t('forgotPassword.description')}</p>
      </div>

      {apiError ? <AuthAlertBanner variant="error" message={apiError} /> : null}

      {maskedEmailSent ? (
        <div className="flex flex-col gap-3">
          <AuthAlertBanner
            variant="success"
            message={t('forgotPassword.sentBanner', { maskedEmail: maskedEmailSent })}
          />
          <Button
            type="button"
            variant="default"
            onClick={onProceedToReset}
            className="h-11 w-full"
          >
            {t('forgotPassword.proceedToResetButton')}
          </Button>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3.5">
        <Input
          label={t('forgotPassword.emailLabel')}
          type="email"
          placeholder={t('forgotPassword.emailPlaceholder')}
          autoComplete="email"
          disabled={isSubmitting}
          error={errors.email?.message}
          helperText={t('forgotPassword.tokenHint')}
          rightIcon={
            isEmailValid ? (
              <Check className="size-4 text-semantic-success" aria-hidden="true" />
            ) : undefined
          }
          className={cn(
            'h-[42px]',
            isEmailValid && 'border-semantic-success focus-visible:border-semantic-success',
          )}
          {...register('email')}
        />

        <Button
          type="submit"
          variant="outlineBlue"
          loading={isSubmitting}
          className="h-10 w-full bg-brand-primary-light font-bold"
        >
          {t('forgotPassword.submitButton')}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 border-t border-border pt-3 text-small">
        {!maskedEmailSent ? (
          <button
            type="button"
            onClick={onProceedToReset}
            className="font-medium text-brand-primary hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('forgotPassword.haveTokenLink')}
          </button>
        ) : null}

        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-1.5 font-medium text-text-secondary hover:text-brand-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>{t('common.backToLogin')}</span>
        </button>
      </div>
    </div>
  );
}
