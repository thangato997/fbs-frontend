import { Mail, Phone, Plane } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';

export function Footer() {
  const { t } = useTranslation();
  const user = useAuthSessionStore((state) => state.user);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-border bg-brand-navy text-white">
      <div className="mx-auto max-w-sanve px-4 py-8 md:py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="space-y-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <Plane className="h-5 w-5 text-brand-accent" aria-hidden="true" />
              <span className="text-h3 font-bold tracking-tight text-white">{t('app.brand')}</span>
            </Link>
            <p className="text-body text-white/80">{t('footer.description')}</p>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-headline font-semibold text-white">
              {t('footer.quickLinksTitle')}
            </h2>
            <ul className="space-y-1.5 text-body text-white/80">
              <li>
                <Link
                  to="/"
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {t('footer.links.searchFlights')}
                </Link>
              </li>
              <li>
                <Link
                  to="/lookup"
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {t('footer.links.lookupBooking')}
                </Link>
              </li>
              <li>
                <Link
                  to={user ? '/account' : '/login'}
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {t('footer.links.memberAccount')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-headline font-semibold text-white">{t('footer.supportTitle')}</h2>
            <ul className="space-y-1.5 text-body text-white/80">
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-brand-accent" aria-hidden="true" />
                <a
                  href="tel:19001234"
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {t('footer.supportHotline')}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-brand-accent" aria-hidden="true" />
                <a
                  href="mailto:support@sanve.vn"
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {t('footer.supportEmail')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-white/15 pt-5 text-small text-white/70">
          {t('footer.copyright', { year: currentYear })}
        </div>
      </div>
    </footer>
  );
}
