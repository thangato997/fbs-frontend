import { describe, expect, it } from 'vitest';
import {
  buildSearchCriteria,
  buildSearchQueryParams,
  isValidIsoDate,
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

const ONE_WAY_BASE =
  'tripType=ONE_WAY&origin=SGN&destination=HAN&departDate=2026-12-28&adult=1&child=0&infant=0';
const ROUND_TRIP_BASE =
  'tripType=ROUND_TRIP&origin=SGN&destination=HAN&departDate=2026-12-28&adult=1&child=0&infant=0';

describe('flight search params', () => {
  it('validates real calendar ISO dates', () => {
    expect(isValidIsoDate('2026-12-28')).toBe(true);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-2-1')).toBe(false);
    expect(isValidIsoDate('invalid')).toBe(false);
  });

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
        'tripType=ONE_WAY&origin=sgn&destination=han&departDate=2026-12-28&cabinClass=UNKNOWN',
      ),
    );
    expect(parsed).toEqual({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' }],
      passengers: { adult: 1, child: 0, infant: 0 },
      cabinClass: 'ECONOMY',
    });
  });

  it('rejects ROUND_TRIP without a valid returnDate or with returnDate before departDate', () => {
    expect(parseSearchQueryParams(new URLSearchParams(ROUND_TRIP_BASE))).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(`${ROUND_TRIP_BASE}&returnDate=invalid`)),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(`${ROUND_TRIP_BASE}&returnDate=2026-02-31`)),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(`${ROUND_TRIP_BASE}&returnDate=2026-12-27`)),
    ).toBeNull();

    const sameDay = parseSearchQueryParams(
      new URLSearchParams(`${ROUND_TRIP_BASE}&returnDate=2026-12-28`),
    );
    expect(sameDay?.segments[1]).toEqual({
      origin: 'HAN',
      destination: 'SGN',
      departDate: '2026-12-28',
    });
  });

  it('rejects identical airports, invalid IATA codes and invalid calendar dates', () => {
    expect(
      parseSearchQueryParams(
        new URLSearchParams(ONE_WAY_BASE.replace('destination=HAN', 'destination=SGN')),
      ),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('origin=SGN', 'origin=SG'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(
        new URLSearchParams(ONE_WAY_BASE.replace('destination=HAN', 'destination=HAN1')),
      ),
    ).toBeNull();
    expect(
      parseSearchQueryParams(
        new URLSearchParams(ONE_WAY_BASE.replace('departDate=2026-12-28', 'departDate=2026-02-31')),
      ),
    ).toBeNull();
    expect(
      parseSearchQueryParams(
        new URLSearchParams(ONE_WAY_BASE.replace('departDate=2026-12-28', 'departDate=invalid')),
      ),
    ).toBeNull();
  });

  it('rejects malformed or BR-02 / BR-03 violating passenger counts', () => {
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('adult=1', 'adult=2abc'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('adult=1', 'adult=0'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('adult=1', 'adult=10'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('child=0', 'child=-1'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('infant=0', 'infant=-1'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('child=0', 'child=9'))),
    ).toBeNull();
    expect(
      parseSearchQueryParams(new URLSearchParams(ONE_WAY_BASE.replace('infant=0', 'infant=2'))),
    ).toBeNull();

    const maxValid = ONE_WAY_BASE.replace('adult=1', 'adult=9').replace('infant=0', 'infant=9');
    expect(parseSearchQueryParams(new URLSearchParams(maxValid))).toEqual({
      tripType: 'ONE_WAY',
      segments: [{ origin: 'SGN', destination: 'HAN', departDate: '2026-12-28' }],
      passengers: { adult: 9, child: 0, infant: 9 },
      cabinClass: 'ECONOMY',
    });
  });
});
