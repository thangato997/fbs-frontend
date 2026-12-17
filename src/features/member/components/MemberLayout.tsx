import { useQuery } from '@tanstack/react-query';
import { Bell, Gift, LogOut, MonitorSmartphone, Ticket, User, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { fetchMemberProfile, memberQueryKeys } from '../api';

function formatPoints(points: number, locale: 'vi' | 'en'): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'vi-VN').format(points);
}

function sidebarLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'bg-brand-primary-light text-brand-primary'
      : 'text-text-secondary hover:bg-surface-subtle hover:text-text-primary',
  );
}

export function MemberLayout() {
  const { t, i18n } = useTranslation('member');
  const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';
  const user = useAuthSessionStore((state) => state.user);
  const logout = useAuthSessionStore((state) => state.logout);
  const isLoggingOut = useAuthSessionStore((state) => state.isLoggingOut);

  const profileQuery = useQuery({
    queryKey: memberQueryKeys.profile(user?.id ?? null),
    queryFn: fetchMemberProfile,
  });

  const profile = profileQuery.data;
  const displayName = profile?.fullName?.trim() || user?.fullName?.trim() || t('sidebar.memberFallback');
  const email = profile?.email || user?.email || '';
  const loyaltyTier = profile?.loyaltyTier || user?.loyaltyTier || '';
  const loyaltyPoints = profile?.loyaltyPoints ?? user?.loyaltyPoints ?? 0;
  const priceAlertsCount = profile?.activePriceAlertsCount ?? 0;

  return (
    <section aria-label={t('page.sectionAriaLabel')} className="flex flex-col gap-4">
      <h1 className="sr-only">{t('page.memberTitle')}</h1>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[256px_minmax(0,1fr)] lg:items-start">
        <aside
          aria-label={t('sidebar.navLabel')}
          className="flex w-full flex-col gap-4 rounded-[10px] border border-border bg-surface px-[18px] py-5 shadow-card"
        >
          <div className="flex flex-col gap-1.5 rounded-lg bg-brand-navy p-3.5 text-white">
            {profileQuery.isLoading && !profile ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-5 w-36 bg-white/20" />
                <Skeleton className="h-4 w-44 bg-white/15" />
                <Skeleton className="h-6 w-full bg-white/15" />
              </div>
            ) : (
              <>
                <p className="truncate text-headline font-bold leading-[22px] text-white">
                  {displayName}
                </p>
                <p className="truncate text-small text-brand-primary-light">{email}</p>
                <div className="flex items-center justify-between gap-2 pt-1.5">
                  {loyaltyTier ? (
                    <span className="inline-flex items-center rounded-full bg-brand-accent px-2.5 py-1 text-micro font-bold text-text-primary">
                      {loyaltyTier}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="font-mono text-body font-bold text-brand-accent">
                    {t('sidebar.points', { points: formatPoints(loyaltyPoints, locale) })}
                  </span>
                </div>
                <p className="text-small leading-[18px] text-brand-primary-light">
                  {t('sidebar.pointsNote')}
                </p>
              </>
            )}
          </div>

          <nav aria-label={t('sidebar.navLabel')} className="flex flex-col gap-1">
            <NavLink to="/member/profile" end className={sidebarLinkClass}>
              <User className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.profile')}</span>
            </NavLink>
            <NavLink to="/member/saved-passengers" className={sidebarLinkClass}>
              <Users className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.savedPassengers')}</span>
            </NavLink>
            <NavLink to="/member/bookings" className={sidebarLinkClass}>
              <Ticket className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.bookings')}</span>
            </NavLink>
            <div className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-body text-text-secondary">
              <Bell className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.priceAlerts', { count: priceAlertsCount })}</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-body text-text-secondary">
              <Gift className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.rewards')}</span>
            </div>
          </nav>

          <div
            aria-label={t('sidebar.accountActions')}
            className="flex flex-col gap-2 border-t border-border pt-3"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start border-semantic-danger/40 text-semantic-danger hover:bg-semantic-danger/10 hover:text-semantic-danger-foreground"
              loading={isLoggingOut}
              disabled={isLoggingOut}
              onClick={() => {
                void logout();
              }}
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.logout')}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title={t('sidebar.logoutAllHint')}
              className="h-auto min-h-8 w-full justify-start whitespace-normal py-2 text-left text-semantic-danger hover:bg-semantic-danger/10 hover:text-semantic-danger-foreground"
              loading={isLoggingOut}
              disabled={isLoggingOut}
              onClick={() => {
                void logout({ allDevices: true });
              }}
            >
              <MonitorSmartphone className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('sidebar.logoutAllDevices')}</span>
            </Button>
          </div>
        </aside>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </section>
  );
}
