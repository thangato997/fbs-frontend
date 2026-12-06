import { QueryClientProvider } from '@tanstack/react-query';
import { Globe, Plane } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Route, Routes } from 'react-router';
import { createAppQueryClient } from '@/api/queryClient';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAppStore } from '@/stores/useAppStore';

function HomePage() {
  const { t, i18n } = useTranslation();
  const isInitialized = useAppStore((state) => state.isInitialized);

  const toggleLanguage = () => {
    const nextLang = i18n.resolvedLanguage === 'vi' ? 'en' : 'vi';
    void i18n.changeLanguage(nextLang);
  };

  return (
    <div className="min-h-screen bg-surface-subtle text-text-primary">
      <header className="bg-brand-primary text-white">
        <div className="mx-auto flex h-header max-w-sanve items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <Plane className="h-6 w-6 text-brand-accent" aria-hidden="true" />
            <div>
              <span className="text-h3 font-bold tracking-tight text-white">{t('app.brand')}</span>
              <p className="text-small text-white/85">{t('app.tagline')}</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleLanguage}
            aria-label={t('language.switchLabel')}
            className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <Globe className="h-4 w-4 text-white/90" aria-hidden="true" />
            <span>{t('language.current')}</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-sanve px-4 py-section">
        <Card className="p-8">
          {isInitialized ? (
            <Badge variant="success">
              <span className="h-2 w-2 rounded-full bg-semantic-success" aria-hidden="true" />
              {t('app.statusReady')}
            </Badge>
          ) : null}
          <h1 className="text-h1 font-bold tracking-tight text-text-primary">
            {t('app.welcomeTitle')}
          </h1>
          <p className="text-body-lg text-text-secondary">{t('app.welcomeDescription')}</p>
        </Card>
      </main>
    </div>
  );
}

export function App() {
  const [queryClient] = useState(createAppQueryClient);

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
