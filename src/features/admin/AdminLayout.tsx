import { AlertTriangle, Globe, LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router';
import { clearAuthSession, getAuthSession } from '@/api/authSession';
import { AccountMenu } from '@/components/layout/AccountMenu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { hasRequiredRole } from '@/features/auth';
import { cn } from '@/lib/utils';
import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS } from './adminNav';

export interface AdminLayoutProps {
  /** Số đơn lỗi xuất vé hiển thị trên badge đỏ (có thể truyền từ query thực tế ở sprint sau). */
  failedOrdersCount?: number;
}

export function AdminLayout({ failedOrdersCount = 0 }: AdminLayoutProps) {
  const { t, i18n } = useTranslation('admin');
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const session = getAuthSession();
  const user = session?.user ?? null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const visibleItems = ADMIN_NAV_ITEMS.filter((item) => hasRequiredRole(user, item.allowedRoles));

  const handleToggleLanguage = () => {
    const nextLang = i18n.language.startsWith('vi') ? 'en' : 'vi';
    void i18n.changeLanguage(nextLang);
  };

  const handleLogout = () => {
    clearAuthSession();
    void navigate('/login', { replace: true });
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col border-r border-border-default bg-surface-card">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-border-default px-5">
        <Link
          to="/admin"
          onClick={onNavigate}
          className="flex flex-col rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          <span className="text-h4 font-bold tracking-tight text-brand-primary">
            {t('layout.brandTitle')}
          </span>
          <span className="text-caption text-text-secondary">{t('layout.brandSubtitle')}</span>
        </Link>
        {onNavigate ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onNavigate}
            aria-label={t('layout.closeSidebar')}
            className="lg:hidden"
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
              <p className="px-3 text-caption font-semibold uppercase tracking-wider text-text-secondary">
                {t(group.labelKey)}
              </p>
              <ul className="space-y-1">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.end}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center justify-between gap-2 rounded-md px-3 py-2 text-body font-medium transition-colors',
                            isActive
                              ? 'bg-brand-primary/10 text-brand-primary'
                              : 'text-text-primary hover:bg-surface-muted',
                          )
                        }
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{t(item.labelKey)}</span>
                        </span>
                        {item.showFailedBadge && failedOrdersCount > 0 ? (
                          <span
                            data-testid="sidebar-failed-orders-badge"
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-semantic-error px-1.5 text-caption font-semibold text-white"
                          >
                            {failedOrdersCount > 99 ? '99+' : failedOrdersCount}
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
      <div className="space-y-2 border-t border-border-default p-3">
        <div className="px-2 py-1.5">
          <p className="truncate text-body font-medium text-text-primary">{user.fullName}</p>
          <div className="mt-1 flex items-center gap-2">
            <Badge variant="secondary">
              {t(`layout.roleBadge.${user.role}` as 'layout.roleBadge.CS_STAFF')}
            </Badge>
          </div>
        </div>
        <Button asChild variant="outline" size="sm" className="w-full justify-start">
          <Link to="/" onClick={onNavigate}>
            {t('layout.backToSite')}
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="w-full justify-start text-semantic-error hover:text-semantic-error"
        >
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
          {t('layout.logout')}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface-page">
      {/* Desktop fixed 240px Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-60 max-w-[80vw]">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area offset by 240px on desktop */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        {/* Topbar (dùng div thay vì header để không trùng role "banner" với MainLayout) */}
        <div
          role="region"
          aria-label={t('layout.brandTitle')}
          className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-border-default bg-surface-card px-4 md:px-6"
        >
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('layout.openSidebar')}
              className="lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            {failedOrdersCount > 0 ? (
              <Link
                to="/admin/failed-orders"
                className="inline-flex items-center gap-1.5 rounded-full bg-semantic-error/10 px-3 py-1 text-caption font-semibold text-semantic-error transition-colors hover:bg-semantic-error/20"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('layout.failedOrdersBadge', { count: failedOrdersCount })}</span>
              </Link>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleLanguage}
              className="gap-1.5"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>{i18n.language.startsWith('vi') ? 'VI' : 'EN'}</span>
            </Button>
            <AccountMenu
              user={user}
              onLoggedOut={() => {
                void navigate('/login', { replace: true });
              }}
            />
          </div>
        </div>

        {/* Outlet for nested /admin/** pages */}
        <main id="main-content" className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
