import type { TFunction } from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { createSearchFormSchema } from './searchSchema';
import type { SearchFormValues } from './searchParams';

let t: TFunction<'flight'>;

beforeAll(async () => {
  await i18n.changeLanguage('vi');
  t = i18n.getFixedT('vi', 'flight') as TFunction<'flight'>;
});

function makeValues(overrides: Partial<SearchFormValues> = {}): SearchFormValues {
  return {
    tripType: 'ROUND_TRIP',
    origin: { codeIata: 'SGN', displayLabel: 'TP.HCM (SGN)' },
    originText: 'TP.HCM (SGN)',
    destination: { codeIata: 'HAN', displayLabel: 'Hà Nội (HAN)' },
    destinationText: 'Hà Nội (HAN)',
    departDate: '2026-12-28',
    returnDate: '2026-12-30',
    adult: 1,
    child: 0,
    infant: 0,
    cabinClass: 'ECONOMY',
    ...overrides,
  };
}

function getIssueMessages(values: SearchFormValues): Record<string, string | undefined> {
  const schema = createSearchFormSchema(t, '2026-12-27');
  const result = schema.safeParse(values);
  if (result.success) {
    return {};
  }
  const messages: Record<string, string | undefined> = {};
  for (const issue of result.error.issues) {
    messages[String(issue.path[0])] = issue.message;
  }
  return messages;
}

describe('createSearchFormSchema (SCR-01)', () => {
  it('accepts a valid round-trip search', () => {
    expect(getIssueMessages(makeValues())).toEqual({});
  });

  it('rejects identical origin and destination (FR-06)', () => {
    const messages = getIssueMessages(
      makeValues({
        destination: { codeIata: 'SGN', displayLabel: 'TP.HCM (SGN)' },
        destinationText: 'TP.HCM (SGN)',
      }),
    );

    expect(messages.destination).toBe('Điểm đến không được trùng điểm khởi hành.');
  });

  it('rejects past departure dates while allowing today', () => {
    expect(getIssueMessages(makeValues({ departDate: '2026-12-26' })).departDate).toBe(
      'Ngày khởi hành không hợp lệ.',
    );
    expect(getIssueMessages(makeValues({ departDate: '2026-12-27' })).departDate).toBeUndefined();
  });

  it('rejects malformed or nonexistent ISO dates for departure and return', () => {
    expect(getIssueMessages(makeValues({ departDate: 'invalid' })).departDate).toBe(
      'Ngày khởi hành không hợp lệ.',
    );
    expect(getIssueMessages(makeValues({ departDate: '2026-02-31' })).departDate).toBe(
      'Ngày khởi hành không hợp lệ.',
    );
    expect(getIssueMessages(makeValues({ returnDate: 'invalid' })).returnDate).toBe(
      'Ngày về không hợp lệ.',
    );
    expect(getIssueMessages(makeValues({ returnDate: '2026-02-31' })).returnDate).toBe(
      'Ngày về không hợp lệ.',
    );
  });

  it('rejects negative child and infant counts', () => {
    expect(getIssueMessages(makeValues({ child: -1 })).child).toBe(
      'Số lượng hành khách không hợp lệ.',
    );
    expect(getIssueMessages(makeValues({ infant: -1 })).infant).toBe(
      'Số lượng hành khách không hợp lệ.',
    );
  });

  it('rejects return dates before departure and requires them for round trips', () => {
    expect(getIssueMessages(makeValues({ returnDate: '2026-12-27' })).returnDate).toBe(
      'Ngày về phải lớn hơn hoặc bằng ngày đi.',
    );
    expect(getIssueMessages(makeValues({ returnDate: '' })).returnDate).toBe(
      'Vui lòng chọn ngày về.',
    );
    expect(
      getIssueMessages(makeValues({ tripType: 'ONE_WAY', returnDate: '' })).returnDate,
    ).toBeUndefined();
  });

  it('enforces BR-02 and BR-03 passenger limits', () => {
    expect(getIssueMessages(makeValues({ adult: 1, infant: 2 })).infant).toBe(
      'Mỗi em bé phải đi kèm 1 người lớn.',
    );
    expect(getIssueMessages(makeValues({ adult: 5, child: 5 })).child).toBe(
      'Tối đa 9 hành khách (không tính em bé).',
    );
    expect(getIssueMessages(makeValues({ adult: 8, child: 1, infant: 8 }))).toEqual({});
  });
});
