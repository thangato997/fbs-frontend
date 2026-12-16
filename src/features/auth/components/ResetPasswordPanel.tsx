import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  createResetPasswordSchema,
  evaluatePasswordStrength,
  type ResetPasswordFormValues,
} from '../schemas';
import { AuthAlertBanner } from './AuthAlertBanner';
import { PasswordCriteriaBox } from './PasswordCriteriaBox';

export interface ResetPasswordPanelProps {
  initialToken?: string;
  onResetSuccess: () => void;
  onBackToLogin: () => void;
}

export function ResetPasswordPanel({
  initialToken = '',
  onResetSuccess,
  onBackToLogin,
}: ResetPasswordPanelProps) {
  const { t } = useTranslation('auth');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const schema = useMemo(() => createResetPasswordSchema(t), [t]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, touchedFields, dirtyFields, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      token: initialToken,
      newPassword: '',
      confirmPassword: '',
    },
  });

  const [newPasswordVal, confirmPasswordVal] = useWatch({
    control,
    name: ['newPassword', 'confirmPassword'],
  });

  const isPasswordValid =
    Boolean(touchedFields.newPassword || dirtyFields.newPassword) &&
    !errors.newPassword &&
    evaluatePasswordStrength(newPasswordVal).isValid;
  const isConfirmValid =
    Boolean(touchedFields.confirmPassword || dirtyFields.confirmPassword) &&
    !errors.confirmPassword &&
    confirmPasswordVal.length > 0 &&
    confirmPasswordVal === newPasswordVal;

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setApiError(null);

    try {
      const { data, error } = await apiClient.POST('/auth/reset-password', {
        body: {
          token: values.token.trim(),
          newPassword: values.newPassword,
        },
      });

      if (data?.success) {
        onResetSuccess();
        return;
      }

      setApiError(error?.error?.message || t('resetPassword.errors.invalidOrExpiredToken'));
    } catch {
      setApiError(t('common.genericError'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3.5">
      <div className="space-y-1">
        <h2 className="text-h3 font-bold text-text-primary">{t('resetPassword.heading')}</h2>
        <p className="text-small text-text-secondary">{t('resetPassword.description')}</p>
      </div>

      {apiError ? <AuthAlertBanner variant="error" message={apiError} /> : null}

      <Input
        label={t('resetPassword.tokenLabel')}
        placeholder={t('resetPassword.tokenPlaceholder')}
        autoComplete="off"
        disabled={isSubmitting}
        error={errors.token?.message}
        className="h-[42px] font-mono"
        {...register('token')}
      />

      <Input
        label={t('resetPassword.newPasswordLabel')}
        type={showNewPassword ? 'text' : 'password'}
        placeholder={t('resetPassword.newPasswordPlaceholder')}
        autoComplete="new-password"
        disabled={isSubmitting}
        error={errors.newPassword?.message}
        rightIcon={
          <span className="flex items-center gap-1.5">
            {isPasswordValid ? (
              <Check className="size-4 text-semantic-success" aria-hidden="true" />
            ) : null}
            <button
              type="button"
              onClick={() => setShowNewPassword((prev) => !prev)}
              aria-label={showNewPassword ? t('common.hidePassword') : t('common.showPassword')}
              className="inline-flex size-6 items-center justify-center rounded-sm text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
        }
        className={cn(
          'h-[42px]',
          isPasswordValid && 'border-semantic-success focus-visible:border-semantic-success pr-14',
        )}
        {...register('newPassword')}
      />

      <Input
        label={t('resetPassword.confirmPasswordLabel')}
        type={showConfirmPassword ? 'text' : 'password'}
        placeholder={t('resetPassword.confirmPasswordPlaceholder')}
        autoComplete="new-password"
        disabled={isSubmitting}
        error={errors.confirmPassword?.message}
        rightIcon={
          <span className="flex items-center gap-1.5">
            {isConfirmValid ? (
              <Check className="size-4 text-semantic-success" aria-hidden="true" />
            ) : null}
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? t('common.hidePassword') : t('common.showPassword')}
              className="inline-flex size-6 items-center justify-center rounded-sm text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
        }
        className={cn(
          'h-[42px]',
          isConfirmValid && 'border-semantic-success focus-visible:border-semantic-success pr-14',
        )}
        {...register('confirmPassword')}
      />

      <PasswordCriteriaBox password={newPasswordVal} />

      <Button type="submit" variant="default" loading={isSubmitting} className="h-11 w-full">
        {t('resetPassword.submitButton')}
      </Button>

      <button
        type="button"
        onClick={onBackToLogin}
        disabled={isSubmitting}
        className="inline-flex items-center justify-center gap-1.5 pt-1 text-small font-medium text-text-secondary hover:text-brand-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>{t('common.backToLogin')}</span>
      </button>
    </form>
  );
}
