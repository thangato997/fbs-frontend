import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';
import { normalizePhoneDigits } from '@/lib/format';
import {
  fetchMemberProfile,
  memberQueryKeys,
  updateMemberProfile,
  type MemberProfile,
} from '../api';
import {
  createMemberProfileSchema,
  formatDisplayDate,
  formatPoints,
  getErrorMessage,
  type MemberProfileFormValues,
} from '../schemas';

function toFormValues(profile: MemberProfile): MemberProfileFormValues {
  return {
    fullName: profile.fullName ?? '',
    phone: profile.phone ?? '',
  };
}

export function ProfileCard() {
  const { t, i18n } = useTranslation('member');
  const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';
  const queryClient = useQueryClient();
  const user = useAuthSessionStore((state) => state.user);
  const [toastVisible, setToastVisible] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: memberQueryKeys.profile(user?.id ?? null),
    queryFn: fetchMemberProfile,
  });

  const profile = profileQuery.data;
  const schema = useMemo(() => createMemberProfileSchema(t), [t]);
  const formValues = useMemo(() => (profile ? toFormValues(profile) : undefined), [profile]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MemberProfileFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      fullName: profile?.fullName ?? '',
      phone: profile?.phone ?? '',
    },
    values: formValues,
    resetOptions: { keepDirtyValues: true },
  });

  const updateMutation = useMutation({
    mutationFn: updateMemberProfile,
    onSuccess: (updated) => {
      queryClient.setQueryData(memberQueryKeys.profile(user?.id ?? null), updated);
      const session = useAuthSessionStore.getState();
      if (session.accessToken && session.user) {
        session.setSession({
          accessToken: session.accessToken,
          user: {
            ...session.user,
            fullName: updated.fullName,
            phone: updated.phone ?? null,
            loyaltyPoints: updated.loyaltyPoints,
            loyaltyTier: updated.loyaltyTier,
          },
        });
      }
      reset(toFormValues(updated));
      setApiError(null);
      setToastVisible(true);
    },
    onError: (error) => {
      setApiError(getErrorMessage(error, t('profile.saveError')));
    },
  });

  useEffect(() => {
    if (!toastVisible) return;
    const timer = window.setTimeout(() => setToastVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [toastVisible]);

  const onSubmit = (values: MemberProfileFormValues) => {
    setApiError(null);
    const phone = normalizePhoneDigits(values.phone);
    updateMutation.mutate({
      fullName: values.fullName.trim().replace(/\s+/g, ' '),
      phone: phone || null,
    });
  };

  if (profileQuery.isLoading) {
    return (
      <Card className="gap-3.5 rounded-[10px] border-border p-5 shadow-card">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-4 w-72 max-w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </Card>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <Card className="gap-3 rounded-[10px] border-border p-5 shadow-card">
        <p role="alert" className="text-body font-medium text-semantic-danger-foreground">
          {t('profile.loadError')}
        </p>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => void profileQuery.refetch()}>
            {t('profile.retry')}
          </Button>
        </div>
      </Card>
    );
  }

  const stats = [
    { label: t('profile.emailLabel'), value: profile.email, wide: true },
    { label: t('profile.tierLabel'), value: profile.loyaltyTier },
    { label: t('profile.pointsLabel'), value: formatPoints(profile.loyaltyPoints, locale) },
    { label: t('profile.priceAlertsLabel'), value: String(profile.activePriceAlertsCount) },
    { label: t('profile.vouchersLabel'), value: String(profile.availableVouchersCount) },
    { label: t('profile.memberSinceLabel'), value: formatDisplayDate(profile.createdAt) },
  ];

  return (
    <>
      <Card className="gap-3.5 rounded-[10px] border-border p-5 shadow-card">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-h3 font-bold leading-6 text-text-primary">{t('profile.title')}</h2>
          <p className="text-small text-text-muted">{t('profile.subtitle')}</p>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className={
                stat.wide
                  ? 'col-span-2 rounded-md bg-surface-subtle px-3 py-2 sm:col-span-3'
                  : 'rounded-md bg-surface-subtle px-3 py-2'
              }
            >
              <dt className="text-small text-text-muted">{stat.label}</dt>
              <dd className="break-words text-body font-semibold text-text-primary">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-3 border-t border-border pt-3"
        >
          {apiError ? (
            <div
              role="alert"
              className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
            >
              {apiError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="member-profile-full-name"
              label={t('profile.fullNameLabel')}
              placeholder={t('profile.fullNamePlaceholder')}
              autoComplete="name"
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Input
              id="member-profile-phone"
              label={t('profile.phoneLabel')}
              placeholder={t('profile.phonePlaceholder')}
              autoComplete="tel"
              error={errors.phone?.message}
              {...register('phone')}
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="default"
              loading={updateMutation.isPending || isSubmitting}
              disabled={updateMutation.isPending || isSubmitting}
            >
              {updateMutation.isPending ? t('profile.saving') : t('profile.saveButton')}
            </Button>
          </div>
        </form>
      </Card>

      {toastVisible ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-end px-4">
          <Toast
            variant="success"
            title={t('profile.saveSuccess')}
            description={t('profile.saveSuccessDescription')}
            onClose={() => setToastVisible(false)}
            className="pointer-events-auto"
          />
        </div>
      ) : null}
    </>
  );
}
