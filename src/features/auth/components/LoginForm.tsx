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
import { isMockEnabled } from '@/mocks/index';
import {
  createLoginSchema,
  isValidEmailOrPhone,
  normalizePhoneInput,
  type LoginFormValues,
} from '../schemas';
import { AuthAlertBanner } from './AuthAlertBanner';

type AuthTokenData = components['schemas']['AuthTokenData'];

export interface LoginFormProps {
  onSuccess: (tokenData: AuthTokenData) => void;
  onForgotPassword: () => void;
  statusMessage?: string | null;
}

export function LoginForm({ onSuccess, onForgotPassword, statusMessage }: LoginFormProps) {
  const { t } = useTranslation('auth');
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isOauthLoading, setIsOauthLoading] = useState(false);

  const schema = useMemo(() => createLoginSchema(t), [t]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, touchedFields, dirtyFields, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      identifier: '',
      password: '',
      rememberMe: false,
    },
  });

  const identifierValue = useWatch({ control, name: 'identifier', defaultValue: '' });
  const isIdentifierValid =
    Boolean(touchedFields.identifier || dirtyFields.identifier) &&
    !errors.identifier &&
    isValidEmailOrPhone(identifierValue);

  const onSubmit = async (values: LoginFormValues) => {
    setApiError(null);
    const trimmed = values.identifier.trim();
    const normalizedIdentifier = trimmed.includes('@') ? trimmed : normalizePhoneInput(trimmed);

    try {
      const { data, error, response } = await apiClient.POST('/auth/login', {
        body: {
          identifier: normalizedIdentifier,
          password: values.password,
          rememberMe: values.rememberMe,
        },
      });

      if (data?.success && data.data) {
        onSuccess(data.data);
        return;
      }

      if (response.status === 423 || error?.error?.code === 'ACCOUNT_LOCKED') {
        setApiError(error?.error?.message || t('login.errors.accountLocked'));
        return;
      }

      if (
        response.status === 403 ||
        String(error?.error?.code ?? '') === 'ACCOUNT_NOT_VERIFIED'
      ) {
        setApiError(error?.error?.message || t('login.errors.accountNotVerified'));
        return;
      }

      if (response.status === 401 || error?.error?.code === 'UNAUTHORIZED') {
        setApiError(error?.error?.message || t('login.errors.invalidCredentials'));
        return;
      }

      setApiError(error?.error?.message || t('common.genericError'));
    } catch {
      setApiError(t('common.genericError'));
    }
  };

  const handleGoogleSignIn = async () => {
    setApiError(null);

    if (!isMockEnabled()) {
      setApiError(t('login.errors.oauthUnavailable'));
      return;
    }

    setIsOauthLoading(true);
    try {
      const { data, error } = await apiClient.POST('/auth/oauth2/google', {
        body: { idToken: 'mock_google_id_token' },
      });

      if (data?.success && data.data) {
        onSuccess(data.data);
        return;
      }

      setApiError(error?.error?.message || t('login.errors.oauthUnavailable'));
    } catch {
      setApiError(t('login.errors.oauthUnavailable'));
    } finally {
      setIsOauthLoading(false);
    }
  };

  const handleFacebookSignIn = () => {
    setApiError(t('login.errors.facebookUnavailable'));
  };

  const isBusy = isSubmitting || isOauthLoading;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-2.5">
      {statusMessage ? <AuthAlertBanner variant="success" message={statusMessage} /> : null}

      <Input
        label={t('login.identifierLabel')}
        placeholder={t('login.identifierPlaceholder')}
        autoComplete="username"
        disabled={isBusy}
        error={errors.identifier?.message}
        rightIcon={
          isIdentifierValid ? (
            <Check className="size-4 text-semantic-success" aria-hidden="true" />
          ) : undefined
        }
        className={cn(
          'h-[42px]',
          isIdentifierValid && 'border-semantic-success focus-visible:border-semantic-success',
        )}
        {...register('identifier')}
      />

      <Input
        label={t('login.passwordLabel')}
        type={showPassword ? 'text' : 'password'}
        placeholder={t('login.passwordPlaceholder')}
        autoComplete="current-password"
        disabled={isBusy}
        error={errors.password?.message}
        helperText={t('login.lockoutHint')}
        rightIcon={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
            className="inline-flex size-6 items-center justify-center rounded-sm text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        }
        className="h-[42px]"
        {...register('password')}
      />

      <div className="flex items-center justify-between gap-2 text-small">
        <label className="inline-flex cursor-pointer items-center gap-2 text-text-secondary select-none">
          <input
            type="checkbox"
            disabled={isBusy}
            className="size-4 rounded-sm border-border accent-brand-primary focus-visible:ring-2 focus-visible:ring-ring"
            {...register('rememberMe')}
          />
          <span>{t('login.rememberMe')}</span>
        </label>

        <button
          type="button"
          disabled={isBusy}
          onClick={onForgotPassword}
          className="font-medium text-brand-primary hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('login.forgotPasswordLink')}
        </button>
      </div>

      <Button
        type="submit"
        variant="accent"
        loading={isSubmitting}
        disabled={isBusy}
        className="h-11 w-full"
      >
        {t('login.submitButton')}
      </Button>

      {apiError ? <AuthAlertBanner variant="error" message={apiError} /> : null}

      <p className="text-center text-small text-text-muted">{t('login.oauthDivider')}</p>

      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="outline"
          loading={isOauthLoading}
          disabled={isBusy}
          onClick={handleGoogleSignIn}
          className="h-10 border-[#bdbdbd] bg-surface font-bold text-text-primary"
        >
          <span aria-hidden="true" className="font-extrabold">
            G
          </span>
          <span>{t('login.googleButton')}</span>
        </Button>

        <Button
          type="button"
          variant="outlineBlue"
          disabled={isBusy}
          onClick={handleFacebookSignIn}
          className="h-10 bg-brand-primary-light font-bold text-brand-primary"
        >
          <span aria-hidden="true" className="font-extrabold">
            f
          </span>
          <span>{t('login.facebookButton')}</span>
        </Button>
      </div>
    </form>
  );
}
