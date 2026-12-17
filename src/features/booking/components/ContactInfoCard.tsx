import { useTranslation } from 'react-i18next';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PassengerInfoFormValues } from '../schemas';

export interface ContactInfoCardProps {
  register: UseFormRegister<PassengerInfoFormValues>;
  errors: FieldErrors<PassengerInfoFormValues>;
}

export function ContactInfoCard({ register, errors }: ContactInfoCardProps) {
  const { t } = useTranslation('booking');
  const contactErrors = errors.contact;

  return (
    <Card className="gap-3 p-4 md:p-5">
      <CardHeader className="gap-0.5">
        <CardTitle className="text-headline font-bold">
          {t('passengerForm.contact.title')}
        </CardTitle>
        <CardDescription className="text-small">
          {t('passengerForm.contact.subtitle')}
        </CardDescription>
      </CardHeader>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Input
          id="contact-full-name"
          label={t('passengerForm.contact.fullNameLabel')}
          placeholder={t('passengerForm.contact.fullNamePlaceholder')}
          autoComplete="name"
          error={contactErrors?.fullName?.message}
          {...register('contact.fullName')}
        />
        <Input
          id="contact-email"
          type="email"
          label={t('passengerForm.contact.emailLabel')}
          placeholder={t('passengerForm.contact.emailPlaceholder')}
          autoComplete="email"
          error={contactErrors?.email?.message}
          {...register('contact.email')}
        />
        <Input
          id="contact-phone"
          type="tel"
          inputMode="tel"
          label={t('passengerForm.contact.phoneLabel')}
          placeholder={t('passengerForm.contact.phonePlaceholder')}
          autoComplete="tel"
          error={contactErrors?.phone?.message}
          {...register('contact.phone')}
        />
      </div>
    </Card>
  );
}
