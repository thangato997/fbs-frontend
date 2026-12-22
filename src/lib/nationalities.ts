import type { SelectOption } from '@/components/ui/select';

const COMMON_NATIONALITY_CODES = [
  'VN',
  'US',
  'GB',
  'FR',
  'DE',
  'JP',
  'KR',
  'CN',
  'AU',
  'CA',
  'SG',
  'TH',
  'MY',
  'ID',
  'PH',
  'NZ',
  'IN',
  'TW',
  'HK',
  'LA',
  'KH',
  'RU',
  'IT',
  'ES',
  'NL',
  'SE',
  'CH',
  'AE',
] as const;

const FALLBACK_NAMES: Record<string, { vi: string; en: string }> = {
  VN: { vi: 'Viß╗çt Nam', en: 'Vietnam' },
  US: { vi: 'Hoa Kß╗│', en: 'United States' },
  GB: { vi: 'V╞░╞íng quß╗æc Anh', en: 'United Kingdom' },
  FR: { vi: 'Ph├íp', en: 'France' },
  DE: { vi: '─Éß╗⌐c', en: 'Germany' },
  JP: { vi: 'Nhß║¡t Bß║ún', en: 'Japan' },
  KR: { vi: 'H├án Quß╗æc', en: 'South Korea' },
  CN: { vi: 'Trung Quß╗æc', en: 'China' },
  AU: { vi: '├Üc', en: 'Australia' },
  CA: { vi: 'Canada', en: 'Canada' },
  SG: { vi: 'Singapore', en: 'Singapore' },
  TH: { vi: 'Th├íi Lan', en: 'Thailand' },
  MY: { vi: 'Malaysia', en: 'Malaysia' },
  ID: { vi: 'Indonesia', en: 'Indonesia' },
  PH: { vi: 'Philippines', en: 'Philippines' },
};

export function getNationalityOptions(
  locale: 'vi' | 'en',
  extraCodes: readonly string[] = [],
): SelectOption[] {
  let displayNames: Intl.DisplayNames | null = null;
  try {
    displayNames = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    displayNames = null;
  }

  const codes: string[] = [...COMMON_NATIONALITY_CODES];
  const seen = new Set<string>(codes);
  for (const rawCode of extraCodes) {
    const code = rawCode.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && !seen.has(code)) {
      seen.add(code);
      codes.push(code);
    }
  }

  return codes.map((code) => {
    const localized = displayNames?.of(code);
    const fallback = FALLBACK_NAMES[code]?.[locale];
    return {
      value: code,
      label: localized && localized !== code ? localized : (fallback ?? code),
    };
  });
}
