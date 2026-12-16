import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import type { components } from '@/api/generated/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  createRegisterSchema,
  evaluatePasswordStrength,
  isValidEmail,
  isValidPhone,
  normalizePhoneInput,
  type RegisterFormValues,
} from '../schemas';
import { AuthAlertBanner } from './AuthAlertBanner';
import { PasswordCriteriaBox } from './PasswordCriteriaBox';

type RegisterRequest = components['schemas']['RegisterRequest'];
type OtpChallengeData = components['schemas']['OtpChallengeData'];

export interface OtpChallengeTransition {
  challenge: OtpChallengeData;
  serverTimestamp: string;
  registerPayload: RegisterRequest;
}

export interface RegisterFormProps {
  initialValues?: Pick<Partial<RegisterRequest>, 'fullName' | 'email' | 'phone'>;
  onOtpChallenge: (payload: OtpChallengeTransition) => void;
}

export function RegisterForm({ initialValues, onOtpChallenge }: RegisterFormProps) {
  const { t } = useTranslation('auth');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const schema = useMemo(() => createRegisterSchema(t), [t]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, touchedFields, dirtyFields, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      fullName: initialValues?.fullName ?? '',
      email: initialValues?.email ?? '',
      phone: initialValues?.phone ?? '',
      password: '',
      confirmPassword: '',
    },
  });

  const [fullNameVal, emailVal, phoneVal, passwordVal, confirmPasswordVal] = useWatch({
    control,
    name: ['fullName', 'email', 'phone', 'password', 'confirmPassword'],
  });

  const isFullNameValid =
    Boolean(touchedFields.fullName || dirtyFields.fullName) &&
    !errors.fullName &&
    fullNameVal.trim().length >= 2;
  const isEmailValid =
    Boolean(touchedFields.email || dirtyFields.email) && !errors.email && isValidEmail(emailVal);
  const isPhoneValid =
    Boolean(touchedFields.phone || dirtyFields.phone) && !errors.phone && isValidPhone(phoneVal);
  const isPasswordValid =
    Boolean(touchedFields.password || dirtyFields.password) &&
    !errors.password &&
    evaluatePasswordStrength(passwordVal).isValid;
  const isConfirmValid =
    Boolean(touchedFields.confirmPassword || dirtyFields.confirmPassword) &&
    !errors.confirmPassword &&
    confirmPasswordVal.length > 0 &&
    confirmPasswordVal === passwordVal;

  const onSubmit = async (values: RegisterFormValues) => {
    setApiError(null);

    const payload: RegisterRequest = {
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      phone: normalizePhoneInput(values.phone),
      password: values.password,
    };

    try {
      const { data, error, response } = await apiClient.POST('/auth/register', {
        body: payload,
      });

      if (data?.success && data.data) {
        onOtpChallenge({
          challenge: data.data,
          serverTimestamp: data.meta.timestamp,
          registerPayload: payload,
        });
        return;
      }

      if (response.status === 429 || error?.error?.code === 'RATE_LIMIT_EXCEEDED') {
        setApiError(error?.error?.message || t('register.errors.rateLimited'));
        return;
      }

      if (response.status === 400 || response.status === 409) {
        setApiError(error?.error?.message || t('register.errors.duplicateAccount'));
        return;
      }

      setApiError(error?.error?.message || t('common.genericError'));
    } catch {
      setApiError(t('common.genericError'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3">
      <h2 className="text-h3 font-bold text-text-primary">{t('register.heading')}</h2>

      {apiError ? <AuthAlertBanner variant="error" message={apiError} /> : null}

      <Input
        label={t('register.fullNameLabel')}
        placeholder={t('register.fullNamePlaceholder')}
        autoComplete="name"
        disabled={isSubmitting}
        error={errors.fullName?.message}
        rightIcon={
          isFullNameValid ? (
            <Check className="size-4 text-semantic-success" aria-hidden="true" />
          ) : undefined
        }
        className={cn(
          'h-[42px]',
          isFullNameValid && 'border-semantic-success focus-visible:border-semantic-success',
        )}
        {...register('fullName')}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label={t('register.emailLabel')}
          type="email"
          placeholder={t('register.emailPlaceholder')}
          autoComplete="email"
          disabled={isSubmitting}
          error={errors.email?.message}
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

        <Input
          label={t('register.phoneLabel')}
          type="tel"
          placeholder={t('register.phonePlaceholder')}
          autoComplete="tel"
          disabled={isSubmitting}
          error={errors.phone?.message}
          rightIcon={
            isPhoneValid ? (
              <Check className="size-4 text-semantic-success" aria-hidden="true" />
            ) : undefined
          }
          className={cn(
            'h-[42px]',
            isPhoneValid && 'border-semantic-success focus-visible:border-semantic-success',
          )}
          {...register('phone')}
        />
      </div>

      <Input
        label={t('register.passwordLabel')}
        type={showPassword ? 'text' : 'password'}
        placeholder={t('register.passwordPlaceholder')}
        autoComplete="new-password"
        disabled={isSubmitting}
        error={errors.password?.message}
        rightIcon={
          <span className="flex items-center gap-1.5">
            {isPasswordValid ? (
              <Check className="size-4 text-semantic-success" aria-hidden="true" />
            ) : null}
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
              className="inline-flex size-6 items-center justify-center rounded-sm text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
        }
        className={cn(
          'h-[42px]',
          isPasswordValid && 'border-semantic-success focus-visible:border-semantic-success pr-14',
        )}
        {...register('password')}
      />

      <Input
        label={t('register.confirmPasswordLabel')}
        type={showConfirmPassword ? 'text' : 'password'}
        placeholder={t('register.confirmPasswordPlaceholder')}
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

      <PasswordCriteriaBox password={passwordVal} />

      <Button type="submit" variant="default" loading={isSubmitting} className="h-11 w-full">
        {t('register.submitButton')}
      </Button>
    </form>
  );
}
