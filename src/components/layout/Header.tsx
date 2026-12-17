import { Globe, Menu, Plane, Search, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { AccountMenu, MobileAccountSection } from './AccountMenu';

export function Header() {
  const { t, i18n } = useTranslation();
  const user = useAuthSessionStore((state) => state.user);
  const { pathname } = useLocation();
  const [openPathname, setOpenPathname] = useState<string | null>(null);
  const [logoutToastVisible, setLogoutToastVisible] = useState(false);
  const [logoutToastVersion, setLogoutToastVersion] = useState(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const isMobileMenuOpen = openPathname === pathname;

  const setIsMobileMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setOpenPathname((prevPath) => {
      const currentlyOpen = prevPath === pathname;
      const shouldOpen = typeof next === 'function' ? next(currentlyOpen) : next;
      return shouldOpen ? pathname : null;
    });
  };

  const currentLanguage = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';

  const toggleLanguage = () => {
    const nextLang = currentLanguage === 'vi' ? 'en' : 'vi';
    void i18n.changeLanguage(nextLang);
  };

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPathname(null);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!logoutToastVisible) return;
    const timer = window.setTimeout(() => setLogoutToastVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [logoutToastVisible, logoutToastVersion]);

  const handleLoggedOut = () => {
    setLogoutToastVisible(true);
    setLogoutToastVersion((version) => version + 1);
    setOpenPathname(null);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-brand-primary text-white shadow-card">
        <div className="mx-auto flex h-header max-w-sanve items-center justify-between gap-3 px-4">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Plane className="h-6 w-6 shrink-0 text-brand-accent" aria-hidden="true" />
            <div className="min-w-0">
              <span className="block truncate text-h3 font-bold tracking-tight text-white">
                {t('app.brand')}
              </span>
              <p className="hidden truncate text-small text-white/85 sm:block">
                {t('app.tagline')}
              </p>
            </div>
          </Link>

          {/* Right Actions: Desktop Nav + Language Toggle + Mobile Menu Button */}
          <div className="flex shrink-0 items-center gap-2">
            <nav aria-label={t('nav.primaryNav')} className="hidden items-center gap-2 md:flex">
              <NavLink
                to="/lookup"
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-body font-medium transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
                    isActive ? 'bg-white/20 text-white' : 'text-white/90',
                  )
                }
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('nav.lookup')}</span>
              </NavLink>

              {user ? (
                <AccountMenu user={user} onLoggedOut={handleLoggedOut} />
              ) : (
                <Button
                  asChild
                  variant="secondary"
                  size="sm"
                  className="bg-brand-accent text-brand-navy hover:bg-brand-accent-hover"
                >
                  <Link to="/login">
                    <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="max-w-36 truncate">{t('nav.login')}</span>
                  </Link>
                </Button>
              )}
            </nav>

            <Button
              ref={menuButtonRef}
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleLanguage}
              aria-label={t('language.switchLabel')}
              className="border-white/30 bg-white/10 px-2.5 text-white hover:bg-white/20 hover:text-white md:px-3"
            >
              <Globe className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
              <span>{t('language.current')}</span>
            </Button>

            <Button
              ref={menuButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={isMobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              className="text-white hover:bg-white/15 hover:text-white md:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        {/* Mobile Drawer (< 768px) */}
        {isMobileMenuOpen ? (
          <div className="md:hidden">
            <button
              type="button"
              aria-label={t('nav.closeMenu')}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 top-header z-30 bg-brand-navy/50 backdrop-blur-[1px]"
            />
            <div
              id="mobile-nav-drawer"
              className="fixed inset-x-0 top-header z-40 border-b border-border bg-surface text-text-primary shadow-floating"
            >
              <nav
                aria-label={t('nav.mobileMenuTitle')}
                className="mx-auto flex max-w-sanve flex-col gap-1 px-4 py-4"
              >
                <NavLink
                  to="/"
                  end
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body font-medium transition-colors',
                      isActive
                        ? 'bg-brand-primary-light text-brand-primary'
                        : 'text-text-primary hover:bg-surface-subtle',
                    )
                  }
                >
                  <Plane className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t('nav.home')}</span>
                </NavLink>

                <NavLink
                  to="/lookup"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body font-medium transition-colors',
                      isActive
                        ? 'bg-brand-primary-light text-brand-primary'
                        : 'text-text-primary hover:bg-surface-subtle',
                    )
                  }
                >
                  <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t('nav.lookup')}</span>
                </NavLink>

                {user ? (
                  <MobileAccountSection
                    user={user}
                    onNavigate={() => setIsMobileMenuOpen(false)}
                    onLoggedOut={handleLoggedOut}
                  />
                ) : (
                  <NavLink
                    to="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body font-medium transition-colors',
                        isActive
                          ? 'bg-brand-primary-light text-brand-primary'
                          : 'text-text-primary hover:bg-surface-subtle',
                      )
                    }
                  >
                    <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('nav.login')}</span>
                  </NavLink>
                )}

                <div className="mt-2 border-t border-border pt-3">
                  <p className="mb-2 px-3 text-small font-medium text-text-muted">
                    {t('nav.languageLabel')}
                  </p>
                  <div className="grid grid-cols-2 gap-2 px-3">
                    <Button
                      type="button"
                      size="sm"
                      variant={currentLanguage === 'vi' ? 'default' : 'outline'}
                      onClick={() => {
                        void i18n.changeLanguage('vi');
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      {t('language.vietnamese')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={currentLanguage === 'en' ? 'default' : 'outline'}
                      onClick={() => {
                        void i18n.changeLanguage('en');
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      {t('language.english')}
                    </Button>
                  </div>
                </div>
              </nav>
            </div>
          </div>
        ) : null}
      </header>

      {logoutToastVisible ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-end px-4">
          <Toast
            key={logoutToastVersion}
            variant="success"
            title={t('account.logoutSuccessTitle')}
            description={t('account.logoutSuccessDescription')}
            onClose={() => setLogoutToastVisible(false)}
            className="pointer-events-auto"
          />
        </div>
      ) : null}
    </>
  );
}
