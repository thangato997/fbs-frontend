import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router';
import { BookingStepper, type BookingStepNumber } from '@/components/layout/BookingStepper';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { cn } from '@/lib/utils';

export interface MainLayoutProps {
  children?: ReactNode;
  stepperStep?: BookingStepNumber | null;
  fullBleed?: boolean;
  mainClassName?: string;
}

function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function resolveStepperStepFromPath(pathname: string): BookingStepNumber | null {
  if (matchesRoutePrefix(pathname, '/search')) return 1;
  if (matchesRoutePrefix(pathname, '/flights')) return 1;
  if (matchesRoutePrefix(pathname, '/booking/passengers')) return 2;
  if (matchesRoutePrefix(pathname, '/booking/addons')) return 3;
  if (matchesRoutePrefix(pathname, '/booking/checkout')) return 4;
  return null;
}

export function MainLayout({
  children,
  stepperStep,
  fullBleed = false,
  mainClassName,
}: MainLayoutProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const activeStep = stepperStep === undefined ? resolveStepperStepFromPath(pathname) : stepperStep;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-surface-subtle text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand-accent focus:px-4 focus:py-2 focus:text-body focus:font-semibold focus:text-brand-navy focus:shadow-floating"
      >
        {t('nav.skipToContent')}
      </a>

      <Header />

      {activeStep ? <BookingStepper currentStep={activeStep} /> : null}

      <main
        id="main-content"
        className={cn(
          'w-full flex-1',
          !fullBleed && 'mx-auto max-w-sanve px-4 py-6 md:py-section',
          mainClassName,
        )}
      >
        {children ?? <Outlet />}
      </main>

      <Footer />
    </div>
  );
}
