import { ArrowRight, Headphones, Plane, ShieldCheck, Tag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SearchWidget, type SearchRoutePreset } from './components/SearchWidget';

type PopularAirportCode = 'SGN' | 'HAN' | 'DAD';

interface PopularRouteConfig {
  id: string;
  originCode: PopularAirportCode;
  destinationCode: PopularAirportCode;
}

const POPULAR_ROUTES: readonly PopularRouteConfig[] = [
  { id: 'sgn-han', originCode: 'SGN', destinationCode: 'HAN' },
  { id: 'sgn-dad', originCode: 'SGN', destinationCode: 'DAD' },
  { id: 'han-dad', originCode: 'HAN', destinationCode: 'DAD' },
  { id: 'han-sgn', originCode: 'HAN', destinationCode: 'SGN' },
];

export function HomePage() {
  const { t } = useTranslation(['common', 'flight']);
  const [routePreset, setRoutePreset] = useState<SearchRoutePreset | null>(null);

  const handleSelectRoute = (route: PopularRouteConfig) => {
    setRoutePreset((prev) => ({
      origin: {
        codeIata: route.originCode,
        displayLabel: t(`flight:home.popularRoutes.airports.${route.originCode}.displayLabel`),
      },
      destination: {
        codeIata: route.destinationCode,
        displayLabel: t(`flight:home.popularRoutes.airports.${route.destinationCode}.displayLabel`),
      },
      version: (prev?.version ?? 0) + 1,
    }));
  };

  const highlights = [
    {
      key: 'allIn',
      icon: ShieldCheck,
      title: t('flight:hero.highlights.allIn'),
      description: t('flight:hero.highlightDescriptions.allIn'),
    },
    {
      key: 'noHidden',
      icon: Tag,
      title: t('flight:hero.highlights.noHidden'),
      description: t('flight:hero.highlightDescriptions.noHidden'),
    },
    {
      key: 'support',
      icon: Headphones,
      title: t('flight:hero.highlights.support'),
      description: t('flight:hero.highlightDescriptions.support'),
    },
  ] as const;

  return (
    <div className="flex flex-col">
      {/* Full-bleed compact Hero sitting flush below Header so SearchWidget is 100% above the fold */}
      <section className="relative w-full bg-gradient-to-br from-brand-navy via-[#133568] to-[#1d4f91] text-white">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -right-24 -top-28 size-80 rounded-full bg-brand-primary/35 blur-3xl" />
          <div className="absolute -bottom-24 -left-20 size-64 rounded-full bg-brand-accent/15 blur-3xl" />
          <Plane className="absolute right-[max(1rem,calc((100%-1016px)/2-2rem))] top-4 size-36 rotate-12 text-white/10 md:size-44" />
        </div>

        <div className="relative mx-auto max-w-sanve px-4 pb-6 pt-5 sm:pb-7 sm:pt-6 md:pb-8">
          <div className="mx-auto mb-4 max-w-3xl text-center md:mb-5">
            <h1 className="text-h1 font-bold tracking-tight text-white sm:text-display">
              {t('app.welcomeTitle')}
            </h1>
            <p className="mt-1.5 text-body text-white/85 sm:text-body-lg">
              {t('flight:hero.subtitle')}
            </p>
          </div>

          <SearchWidget routePreset={routePreset} />
        </div>
      </section>

      {/* Value Proposition / Trust Strip */}
      <section
        aria-label={t('flight:hero.eyebrow')}
        className="mx-auto w-full max-w-sanve px-4 pt-6 md:pt-8"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
          {highlights.map(({ key, icon: Icon, title, description }) => (
            <div
              key={key}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 shadow-card"
            >
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-primary-light text-brand-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-body font-bold text-text-primary">{title}</h2>
                <p className="mt-0.5 text-small text-text-secondary">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Popular Routes Quick-Picks (no hardcoded prices/durations to stay aligned with Backend API) */}
      <section className="mx-auto w-full max-w-sanve px-4 pb-10 pt-8 md:pb-12">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-h2 font-bold tracking-tight text-text-primary">
              {t('flight:home.popularRoutes.title')}
            </h2>
            <p className="mt-0.5 text-body text-text-secondary">
              {t('flight:home.popularRoutes.subtitle')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 md:gap-4">
          {POPULAR_ROUTES.map((route) => {
            const originCity = t(`flight:home.popularRoutes.airports.${route.originCode}.city`);
            const destinationCity = t(
              `flight:home.popularRoutes.airports.${route.destinationCode}.city`,
            );

            return (
              <button
                key={route.id}
                type="button"
                onClick={() => handleSelectRoute(route)}
                className="group flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-left shadow-card transition-all hover:border-brand-primary hover:shadow-floating focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-h3 font-bold tracking-tight text-brand-navy">
                    <span>{route.originCode}</span>
                    <ArrowRight
                      className="size-4 shrink-0 text-brand-primary transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>{route.destinationCode}</span>
                  </div>
                  <p className="text-body font-medium text-text-secondary">
                    {originCity} → {destinationCity}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                  <span className="text-small text-text-muted">
                    {t('flight:home.popularRoutes.liveFareHint')}
                  </span>
                  <span className="shrink-0 rounded-md bg-brand-primary-light px-2 py-1 text-micro font-semibold text-brand-primary transition-colors group-hover:bg-brand-primary group-hover:text-white">
                    {t('flight:home.popularRoutes.selectRoute')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
