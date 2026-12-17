import * as PopoverPrimitive from '@radix-ui/react-popover';
import { ChevronDown, Loader2, LogOut, ShieldCheck, Ticket, User } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';
import { useAuthSessionStore, type AuthUser } from '@/api/authSession';
import { buttonVariants } from '@/components/ui/button-variants';
import { ADMIN_ROLES, hasRequiredRole } from '@/features/auth/rbac';
import { cn } from '@/lib/utils';

const DESKTOP_MENU_ITEM_CLASS =
  'flex items-center gap-2 rounded-md px-3 py-2 text-body font-medium text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function getInitials(user: AuthUser): string {
  const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (first) {
    const last = parts[parts.length - 1] ?? first;
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }
  return user.email.slice(0, 2).toUpperCase();
}

function useLogoutAction(onLoggedOut: () => void) {
  const logout = useAuthSessionStore((state) => state.logout);
  const isLoggingOut = useAuthSessionStore((state) => state.isLoggingOut);

  const handleLogout = async () => {
    await logout();
    onLoggedOut();
  };

  return { isLoggingOut, handleLogout };
}

function mobileNavLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'bg-brand-primary-light text-brand-primary'
      : 'text-text-primary hover:bg-surface-subtle',
  );
}

export interface AccountMenuProps {
  user: AuthUser;
  onLoggedOut: () => void;
}

export function AccountMenu({ user, onLoggedOut }: AccountMenuProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { isLoggingOut, handleLogout } = useLogoutAction(onLoggedOut);
  const displayName = user.fullName.trim() || user.email;
  const isAdmin = hasRequiredRole(user, ADMIN_ROLES);
  const initials = getInitials(user);

  const handleLogoutClick = async () => {
    await handleLogout();
    setOpen(false);
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={displayName}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'bg-brand-accent text-brand-navy hover:bg-brand-accent-hover',
          )}
        >
          <span
            className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-primary text-[10px] font-bold leading-none text-white"
            aria-hidden="true"
          >
            {initials}
          </span>
          <span className="max-w-36 truncate">{displayName}</span>
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          aria-label={t('account.menuLabel')}
          className="z-50 w-64 rounded-lg border border-border bg-surface p-2 text-text-primary shadow-floating outline-none"
        >
          <div className="border-b border-border px-3 pb-2.5 pt-1">
            <p className="truncate text-body font-bold text-text-primary">{displayName}</p>
            <p className="truncate text-small text-text-muted">{user.email}</p>
          </div>

          <div className="flex flex-col gap-0.5 py-1.5">
            <Link
              to="/member/profile"
              onClick={() => setOpen(false)}
              className={DESKTOP_MENU_ITEM_CLASS}
            >
              <User className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('account.profile')}</span>
            </Link>
            <Link
              to="/member/bookings"
              onClick={() => setOpen(false)}
              className={DESKTOP_MENU_ITEM_CLASS}
            >
              <Ticket className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('account.bookings')}</span>
            </Link>
            {isAdmin ? (
              <Link to="/admin" onClick={() => setOpen(false)} className={DESKTOP_MENU_ITEM_CLASS}>
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                <span>{t('account.adminPortal')}</span>
              </Link>
            ) : null}
          </div>

          <div className="border-t border-border pt-1.5">
            <button
              type="button"
              disabled={isLoggingOut}
              aria-busy={isLoggingOut || undefined}
              onClick={() => {
                void handleLogoutClick();
              }}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-body font-medium text-semantic-danger transition-colors hover:bg-semantic-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
            >
              {isLoggingOut ? (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isLoggingOut ? t('account.loggingOut') : t('account.logout')}</span>
            </button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export interface MobileAccountSectionProps {
  user: AuthUser;
  onNavigate: () => void;
  onLoggedOut: () => void;
}

export function MobileAccountSection({ user, onNavigate, onLoggedOut }: MobileAccountSectionProps) {
  const { t } = useTranslation();
  const { isLoggingOut, handleLogout } = useLogoutAction(onLoggedOut);
  const displayName = user.fullName.trim() || user.email;
  const isAdmin = hasRequiredRole(user, ADMIN_ROLES);
  const initials = getInitials(user);

  return (
    <div className="mb-2">
      <div className="mb-2 flex items-center gap-3 rounded-lg bg-surface-subtle px-3 py-2.5">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-primary text-small font-bold text-white"
          aria-hidden="true"
        >
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-body font-bold text-text-primary">{displayName}</p>
          <p className="truncate text-small text-text-muted">{user.email}</p>
        </div>
      </div>

      <NavLink to="/member/profile" onClick={onNavigate} className={mobileNavLinkClass}>
        <User className="size-4 shrink-0" aria-hidden="true" />
        <span>{t('account.profile')}</span>
      </NavLink>
      <NavLink to="/member/bookings" onClick={onNavigate} className={mobileNavLinkClass}>
        <Ticket className="size-4 shrink-0" aria-hidden="true" />
        <span>{t('account.bookings')}</span>
      </NavLink>
      {isAdmin ? (
        <NavLink to="/admin" onClick={onNavigate} className={mobileNavLinkClass}>
          <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
          <span>{t('account.adminPortal')}</span>
        </NavLink>
      ) : null}

      <button
        type="button"
        disabled={isLoggingOut}
        aria-busy={isLoggingOut || undefined}
        onClick={() => {
          void handleLogout();
        }}
        className="mt-1.5 flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-body font-medium text-semantic-danger transition-colors hover:bg-semantic-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
      >
        {isLoggingOut ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>{isLoggingOut ? t('account.loggingOut') : t('account.logout')}</span>
      </button>
    </div>
  );
}
