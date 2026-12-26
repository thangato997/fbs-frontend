import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';

/**
 * Placeholder destination for `/search?...` until SCR-02 (FE-07) is implemented.
 */
export function SearchPlaceholderPage() {
  const { t } = useTranslation('flight');

  return (
    <Card className="p-6 md:p-8">
      <h1 className="text-h1 font-bold tracking-tight text-text-primary">
        {t('searchPage.title')}
      </h1>
      <p className="mt-2 text-body-lg text-text-secondary">{t('searchPage.description')}</p>
    </Card>
  );
}
