import { Check, Circle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { evaluatePasswordStrength } from '../schemas';

export interface PasswordCriteriaBoxProps {
  password: string;
}

export function PasswordCriteriaBox({ password }: PasswordCriteriaBoxProps) {
  const { t } = useTranslation('auth');
  const strength = evaluatePasswordStrength(password);

  const items = [
    { key: 'minLength', met: strength.minLength, label: t('passwordRules.minLength') },
    { key: 'uppercase', met: strength.hasUppercase, label: t('passwordRules.uppercase') },
    { key: 'lowercase', met: strength.hasLowercase, label: t('passwordRules.lowercase') },
    { key: 'number', met: strength.hasNumber, label: t('passwordRules.number') },
    { key: 'special', met: strength.hasSpecial, label: t('passwordRules.special') },
  ] as const;

  return (
    <div
      className={cn(
        'rounded-md border px-3 py-2 text-small transition-colors',
        strength.isValid
          ? 'border-semantic-success/40 bg-[#eaf8f0] text-semantic-success-foreground'
          : 'border-border bg-surface-subtle text-text-secondary',
      )}
    >
      <p className="flex items-center gap-1.5 font-medium">
        {strength.isValid ? (
          <Check className="size-3.5 shrink-0 text-semantic-success" aria-hidden="true" />
        ) : null}
        <span>{t('passwordRules.summary')}</span>
      </p>
      {password.length > 0 && !strength.isValid ? (
        <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.key}
              className={cn(
                'flex items-center gap-1.5 text-micro',
                item.met ? 'font-medium text-semantic-success-foreground' : 'text-text-muted',
              )}
            >
              {item.met ? (
                <Check className="size-3 shrink-0 text-semantic-success" aria-hidden="true" />
              ) : (
                <Circle className="size-2.5 shrink-0" aria-hidden="true" />
              )}
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
