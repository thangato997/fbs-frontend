import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Globe, Plane } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes } from 'react-router';
import { useAppStore } from '@/stores/useAppStore';

function HomePage() {
  const { t, i18n } = useTranslation();
  const isInitialized = useAppStore((state) => state.isInitialized);

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'vi' ? 'en' : 'vi';
    void i18n.changeLanguage(nextLang);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1016px] items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <Plane className="h-6 w-6 text-sky-600" aria-hidden="true" />
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                {t('app.brand')}
              </span>
              <p className="text-xs text-slate-500">{t('app.tagline')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t('language.switchLabel')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Globe className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>{t('language.current')}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1016px] px-4 py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            {isInitialized ? t('app.statusReady') : null}
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            {t('app.welcomeTitle')}
          </h1>
          <p className="mt-2 text-base text-slate-600">{t('app.welcomeDescription')}</p>
        </section>
      </main>
    </div>
  );
}

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<HomePage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
