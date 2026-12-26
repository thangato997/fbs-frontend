import { Plane, ShieldCheck, Tag, Headphones } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SearchWidget } from './components/SearchWidget';

export function HomePage() {
  const { t } = useTranslation(['common', 'flight']);

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-3xl bg-brand-navy px-5 pb-28 pt-8 text-white sm:px-8 md:px-12 md:pb-36 md:pt-12">
        <div
          className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-brand-primary/40 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-brand-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <Plane
          className="pointer-events-none absolute -right-6 top-8 size-44 rotate-12 text-white/10 md:right-10 md:size-56"
          aria-hidden="true"
        />

        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-small font-semibold text-brand-accent">
            <Tag className="size-3.5" aria-hidden="true" />
            {t('flight:hero.eyebrow')}
          </span>
          <h1 className="mt-4 text-display font-bold tracking-tight text-white">
            {t('app.welcomeTitle')}
          </h1>
          <p className="mt-3 max-w-xl text-body-lg text-white/85">{t('flight:hero.subtitle')}</p>

          <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-small font-medium text-white/90">
            <li className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-brand-accent" aria-hidden="true" />
              {t('flight:hero.highlights.allIn')}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Tag className="size-4 text-brand-accent" aria-hidden="true" />
              {t('flight:hero.highlights.noHidden')}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Headphones className="size-4 text-brand-accent" aria-hidden="true" />
              {t('flight:hero.highlights.support')}
            </li>
          </ul>
        </div>
      </section>

      <div className="relative z-10 -mt-20 px-1 sm:px-3 md:-mt-24 md:px-6">
        <SearchWidget />
      </div>
    </div>
  );
}
