import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { clearAuthSession } from '@/api/authSession';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function ForbiddenPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();

  const handleSwitchAccount = () => {
    clearAuthSession();
    void navigate('/login', { replace: true });
  };

  return (
    <Card className="mx-auto w-full max-w-md p-6 text-center">
      <ShieldAlert className="mx-auto h-12 w-12 text-brand-primary mb-3" aria-hidden="true" />
      <h1 className="text-h3 font-bold tracking-tight text-text-primary">{t('forbidden.title')}</h1>
      <p className="text-body text-text-secondary mb-6">{t('forbidden.description')}</p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link to="/">{t('forbidden.backHome')}</Link>
        </Button>
        <Button variant="accent" onClick={handleSwitchAccount} className="w-full sm:w-auto">
          {t('forbidden.switchAccount')}
        </Button>
      </div>
    </Card>
  );
}
