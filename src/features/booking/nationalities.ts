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
  VN: { vi: 'Việt Nam', en: 'Vietnam' },
  US: { vi: 'Hoa Kỳ', en: 'United States' },
  GB: { vi: 'Vương quốc Anh', en: 'United Kingdom' },
  FR: { vi: 'Pháp', en: 'France' },
  DE: { vi: 'Đức', en: 'Germany' },
  JP: { vi: 'Nhật Bản', en: 'Japan' },
  KR: { vi: 'Hàn Quốc', en: 'South Korea' },
  CN: { vi: 'Trung Quốc', en: 'China' },
  AU: { vi: 'Úc', en: 'Australia' },
  CA: { vi: 'Canada', en: 'Canada' },
  SG: { vi: 'Singapore', en: 'Singapore' },
  TH: { vi: 'Thái Lan', en: 'Thailand' },
  MY: { vi: 'Malaysia', en: 'Malaysia' },
  ID: { vi: 'Indonesia', en: 'Indonesia' },
  PH: { vi: 'Philippines', en: 'Philippines' },
};

export function getNationalityOptions(locale: 'vi' | 'en'): SelectOption[] {
  let displayNames: Intl.DisplayNames | null = null;
  try {
    displayNames = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    displayNames = null;
  }

  return COMMON_NATIONALITY_CODES.map((code) => {
    const localized = displayNames?.of(code);
    const fallback = FALLBACK_NAMES[code]?.[locale];
    return {
      value: code,
      label: localized && localized !== code ? localized : (fallback ?? code),
    };
  });
}
