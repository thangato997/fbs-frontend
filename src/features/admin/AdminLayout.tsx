import { useQuery } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { AlertTriangle, Globe, LogOut, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuthSessionStore, type AuthUser } from '@/api/authSession';
import { AccountMenu } from '@/components/layout/AccountMenu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { hasRequiredRole, type UserRole } from '@/features/auth';
import { cn } from '@/lib/utils';
import {
  ADMIN_NAV_GROUPS,
  ADMIN_NAV_ITEMS,
  type AdminNavBadgeKey,
  type AdminNavItem,
} from './adminNav';
import { adminDashboardQueryKeys, fetchAdminDashboardSummary } from './api';

const ROLE_BADGE_KEYS: Partial<Record<UserRole, ParseKeys<'admin'>>> = {
  CS_STAFF: 'layout.roleBadge.CS_STAFF',
  OPS_ADMIN: 'layout.roleBadge.OPS_ADMIN',
  SUPER_ADMIN: 'layout.roleBadge.SUPER_ADMIN',
};

const BADGE_LABEL_KEYS: Record<AdminNavBadgeKey, ParseKeys<'admin'>> = {
  exceptionQueueCount: 'layout.failedOrdersBadge',
  pendingRefundExchangeCount: 'layout.pendingRefundsBadge',
  reconciliationDiscrepancyCount: 'layout.reconciliationBadge',
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AdminLayoutProps {
  /**
   * Optional override for the failed-orders badge count (e.g. unit tests).
   * Passing this disables the `GET /admin/dashboard/summary` query, leaving
   * the refunds and reconciliation sidebar badges at `0`.
   */
  failedOrdersCount?: number;
}

interface AdminSidebarContentProps {
  user: AuthUser;
  visibleItems: readonly AdminNavItem[];
  badgeCounts: Record<AdminNavBadgeKey, number>;
  badgeTestIdPrefix: string;
  isLoggingOut: boolean;
  onLogout: () => Promise<void>;
  onNavigate?: () => void;
  onClose?: () => void;
  closeButtonRef?: RefObject<HTMLButtonElement | null>;
}

function AdminSidebarContent({
  user,
  visibleItems,
  badgeCounts,
  badgeTestIdPrefix,
  isLoggingOut,
  onLogout,
  onNavigate,
  onClose,
  closeButtonRef,
}: AdminSidebarContentProps) {
  const { t } = useTranslation(['admin', 'common']);
  const displayName = user.fullName.trim() || user.email;
  const roleLabelKey = ROLE_BADGE_KEYS[user.role];
  const roleLabel = roleLabelKey ? t(roleLabelKey) : user.role;

  return (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link
          to="/admin"
          onClick={onNavigate}
          className="flex flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <span className="text-h3 font-bold tracking-tight text-white">
            {t('layout.brandTitle')}
          </span>
          <span className="text-caption text-white/70">{t('layout.brandSubtitle')}</span>
        </Link>
        {onClose ? (
          <Button
            ref={closeButtonRef}
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={t('layout.closeSidebar')}
            className="text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/80 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {/* Role-filtered navigation */}
      <nav
        aria-label={t('layout.sidebarAriaLabel')}
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {ADMIN_NAV_GROUPS.map((group) => {
          const groupItems = visibleItems.filter((item) => item.group === group.key);
          if (groupItems.length === 0) return null;

          return (
            <div key={group.key} className="space-y-1">
              <p className="px-3 text-caption font-semibold uppercase tracking-wider text-white/55">
                {t(group.labelKey)}
              </p>
              <ul className="space-y-1">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : 0;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.end}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center justify-between gap-2 rounded-md px-3 py-2 text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
                            isActive
                              ? 'bg-brand-primary text-white'
                              : 'text-white/85 hover:bg-white/10 hover:text-white',
                          )
                        }
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{t(item.labelKey)}</span>
                        </span>
                        {item.badgeKey && badgeCount > 0 ? (
                          <span
                            data-testid={`${badgeTestIdPrefix}-${item.id}-badge`}
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-semantic-danger px-1.5 text-caption font-semibold text-white"
                          >
                            <span aria-hidden="true">
                              {badgeCount > 99 ? '99+' : badgeCount}
                            </span>
                            <span className="sr-only">
                              {' '}
                              ({t(BADGE_LABEL_KEYS[item.badgeKey], { count: badgeCount })})
                            </span>
                          </span>
                        ) : null}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Bottom user info & actions */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className="px-2 py-1.5">
          <p className="truncate text-body font-medium text-white">{displayName}</p>
          <div className="mt-1 flex items-center gap-2">
            <Badge variant="secondary" className="bg-white/15 text-white">
              {roleLabel}
            </Badge>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="w-full justify-start border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/80"
        >
          <Link to="/" onClick={onNavigate}>
            {t('layout.backToSite')}
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          loading={isLoggingOut}
          disabled={isLoggingOut}
          onClick={() => {
            void onLogout();
          }}
          className="group w-full justify-start text-white/90 hover:bg-semantic-danger/25 hover:text-white focus-visible:ring-white/80"
        >
          {isLoggingOut ? null : (
            <LogOut
              className="h-4 w-4 shrink-0 text-semantic-danger group-hover:text-white"
              aria-hidden="true"
            />
          )}
          <span>{isLoggingOut ? t('account.loggingOut', { ns: 'common' }) : t('layout.logout')}</span>
        </Button>
      </div>
    </div>
  );
}

export function AdminLayout({ failedOrdersCount: failedOrdersCountProp }: AdminLayoutProps) {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [openPathname, setOpenPathname] = useState<string | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);
  const shouldRestoreFocusRef = useRef(false);
  const mobileMenuOpen = openPathname === pathname;

  const accessToken = useAuthSessionStore((state) => state.accessToken);
  const user = useAuthSessionStore((state) => state.user);
  const logout = useAuthSessionStore((state) => state.logout);
  const isLoggingOut = useAuthSessionStore((state) => state.isLoggingOut);

  const summaryQuery = useQuery({
    queryKey: adminDashboardQueryKeys.summary(user?.id ?? null),
    queryFn: fetchAdminDashboardSummary,
    enabled: Boolean(accessToken && user) && failedOrdersCountProp === undefined,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!mobileMenuOpen) {
      if (shouldRestoreFocusRef.current) {
        shouldRestoreFocusRef.current = false;
        mobileMenuButtonRef.current?.focus();
      }
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    mobileCloseButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        shouldRestoreFocusRef.current = true;
        setOpenPathname(null);
        return;
      }

      if (event.key === 'Tab' && mobileDialogRef.current) {
        const focusable = Array.from(
          mobileDialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusable.length === 0) return;

        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !mobileDialogRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !mobileDialogRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const desktopMediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setOpenPathname(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    desktopMediaQuery?.addEventListener('change', handleMediaChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      desktopMediaQuery?.removeEventListener('change', handleMediaChange);
    };
  }, [mobileMenuOpen]);

  if (!accessToken || !user) {
    return <Navigate to="/login" replace />;
  }

  const failedOrdersCount = failedOrdersCountProp ?? summaryQuery.data?.exceptionQueueCount ?? 0;
  const badgeCounts: Record<AdminNavBadgeKey, number> = {
    exceptionQueueCount: failedOrdersCount,
    pendingRefundExchangeCount: summaryQuery.data?.pendingRefundExchangeCount ?? 0,
    reconciliationDiscrepancyCount: summaryQuery.data?.reconciliationDiscrepancyCount ?? 0,
  };
  const visibleItems = ADMIN_NAV_ITEMS.filter((item) => hasRequiredRole(user, item.allowedRoles));
  const currentLanguage = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';

  const closeMobileMenu = (restoreFocus = false) => {
    shouldRestoreFocusRef.current = restoreFocus;
    setOpenPathname(null);
  };

  const handleToggleLanguage = () => {
    const nextLang = currentLanguage === 'vi' ? 'en' : 'vi';
    void i18n.changeLanguage(nextLang);
  };

  const handleLogout = async () => {
    await logout();
    void navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-surface-subtle text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand-accent focus:px-4 focus:py-2 focus:text-body focus:font-semibold focus:text-brand-navy focus:shadow-floating"
      >
        {t('nav.skipToContent', { ns: 'common' })}
      </a>

      {/* Desktop fixed 240px Sidebar */}
      <aside
        inert={mobileMenuOpen || undefined}
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60"
      >
        <AdminSidebarContent
          user={user}
          visibleItems={visibleItems}
          badgeCounts={badgeCounts}
          badgeTestIdPrefix="sidebar"
          isLoggingOut={isLoggingOut}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            data-testid="admin-mobile-backdrop"
            className="fixed inset-0 bg-brand-navy/50"
            aria-hidden="true"
            onClick={() => closeMobileMenu(true)}
          />
          <div
            ref={mobileDialogRef}
            id="admin-mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label={t('layout.sidebarAriaLabel')}
            className="relative z-10 w-60 max-w-[80vw] shadow-floating"
          >
            <AdminSidebarContent
              user={user}
              visibleItems={visibleItems}
              badgeCounts={badgeCounts}
              badgeTestIdPrefix="mobile-sidebar"
              isLoggingOut={isLoggingOut}
              onLogout={handleLogout}
              onNavigate={() => closeMobileMenu(false)}
              onClose={() => closeMobileMenu(true)}
              closeButtonRef={mobileCloseButtonRef}
            />
          </div>
        </div>
      ) : null}

      {/* Main Content Area offset by 240px on desktop */}
      <div
        inert={mobileMenuOpen || undefined}
        className="flex min-w-0 flex-1 flex-col lg:pl-60"
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-border-default bg-surface px-3 sm:gap-4 sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              ref={mobileMenuButtonRef}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpenPathname(mobileMenuOpen ? null : pathname)}
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-sidebar"
              aria-label={mobileMenuOpen ? t('layout.closeSidebar') : t('layout.openSidebar')}
              className="shrink-0 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            {failedOrdersCount > 0 ? (
              <Link
                to="/admin/failed-orders"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-semantic-danger/10 px-3 py-1 text-caption font-semibold text-semantic-danger-foreground transition-colors hover:bg-semantic-danger/20"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('layout.failedOrdersBadge', { count: failedOrdersCount })}</span>
              </Link>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleLanguage}
              aria-label={t('language.switchLabel', { ns: 'common' })}
              className="gap-1.5"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>{currentLanguage === 'vi' ? 'VI' : 'EN'}</span>
            </Button>
            <AccountMenu
              user={user}
              onLoggedOut={() => {
                void navigate('/login', { replace: true });
              }}
            />
          </div>
        </header>

        {/* Outlet for nested /admin/** pages */}
        <main id="main-content" className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
