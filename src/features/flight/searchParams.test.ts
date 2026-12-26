import { describe, expect, it } from 'vitest';
import {
  buildSearchCriteria,
  buildSearchQueryParams,
  parseSearchQueryParams,
  type SearchFormValues,
} from './searchParams';

const baseValues: SearchFormValues = {
  tripType: 'ROUND_TRIP',
  origin: { codeIata: 'SGN', displayLabel: 'TP.HCM (SGN)' },
  originText: 'TP.HCM (SGN)',
  destination: { codeIata: 'HAN', displayLabel: 'Hà Nội (HAN)' },
  destinationText: 'Hà Nội (HAN)',
  departDate: '2026-12-28',
  returnDate: '2026-12-30',
  adult: 2,
  child: 1,
  infant: 1,
  cabinClass: 'BUSINESS',
};

describe('flight search params', () => {
  it('builds round-trip criteria with outbound and return segments', () => {
    const criteria = buildSearchCriteria(baseValues);

    expect(criteria).toEqual({
      tripType: 'ROUND_TRIP',
      segments: [
        { origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' },
        { origin: 'HAN', destination: 'SGN', departDate: '2026-12-30' },
      ],
      passengers: { adult: 2, child: 1, infant: 1 },
      cabinClass: 'BUSINESS',
    });
  });

  it('builds one-way criteria with a single segment', () => {
    const criteria = buildSearchCriteria({ ...baseValues, tripType: 'ONE_WAY' });

    expect(criteria?.segments).toEqual([
      { origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' },
    ]);
  });

  it('returns null when an airport is missing', () => {
    expect(buildSearchCriteria({ ...baseValues, origin: null })).toBeNull();
    expect(buildSearchCriteria({ ...baseValues, destination: null })).toBeNull();
  });

  it('serializes and parses round-trip query params', () => {
    const criteria = buildSearchCriteria(baseValues)!;
    const params = buildSearchQueryParams(criteria);

    expect(params.get('tripType')).toBe('ROUND_TRIP');
    expect(params.get('origin')).toBe('SGN');
    expect(params.get('destination')).toBe('HAN');
    expect(params.get('departDate')).toBe('2026-12-28');
    expect(params.get('returnDate')).toBe('2026-12-30');
    expect(params.get('adult')).toBe('2');
    expect(params.get('child')).toBe('1');
    expect(params.get('infant')).toBe('1');
    expect(params.get('cabinClass')).toBe('BUSINESS');

    expect(parseSearchQueryParams(params)).toEqual(criteria);
  });

  it('omits returnDate for one-way searches', () => {
    const criteria = buildSearchCriteria({ ...baseValues, tripType: 'ONE_WAY' })!;
    const params = buildSearchQueryParams(criteria);

    expect(params.has('returnDate')).toBe(false);
    expect(parseSearchQueryParams(params)).toEqual(criteria);
  });

  it('rejects incomplete query params and falls back to ECONOMY cabin', () => {
    expect(parseSearchQueryParams(new URLSearchParams('origin=SGN'))).toBeNull();

    const parsed = parseSearchQueryParams(
      new URLSearchParams(
        'tripType=ONE_WAY&origin=sgn&destination=han&departDate=2026-12-28&cabinClass=UNKNOWN&adult=0',
      ),
    );
    expect(parsed).toEqual({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' }],
      passengers: { adult: 1, child: 0, infant: 0 },
      cabinClass: 'ECONOMY',
    });
  });
});
