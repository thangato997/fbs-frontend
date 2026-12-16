import { describe, expect, it } from 'vitest';
import {
  evaluatePasswordStrength,
  isValidEmailOrPhone,
  normalizePhoneInput,
  sanitizeRedirectPath,
} from './schemas';

describe('auth domain validation & redirect helpers (FE-09)', () => {
  describe('evaluatePasswordStrength', () => {
    it.each([
      {
        password: '',
        expected: {
          minLength: false,
          hasUppercase: false,
          hasLowercase: false,
          hasNumber: false,
          hasSpecial: false,
          isValid: false,
        },
      },
      {
        password: 'San@12',
        expected: {
          minLength: false,
          hasUppercase: true,
          hasLowercase: true,
          hasNumber: true,
          hasSpecial: true,
          isValid: false,
        },
      },
      {
        password: 'sanve@2026!',
        expected: {
          minLength: true,
          hasUppercase: false,
          hasLowercase: true,
          hasNumber: true,
          hasSpecial: true,
          isValid: false,
        },
      },
      {
        password: 'SANVE@2026!',
        expected: {
          minLength: true,
          hasUppercase: true,
          hasLowercase: false,
          hasNumber: true,
          hasSpecial: true,
          isValid: false,
        },
      },
      {
        password: 'SanVe@abcd!',
        expected: {
          minLength: true,
          hasUppercase: true,
          hasLowercase: true,
          hasNumber: false,
          hasSpecial: true,
          isValid: false,
        },
      },
      {
        password: 'SanVe2026A',
        expected: {
          minLength: true,
          hasUppercase: true,
          hasLowercase: true,
          hasNumber: true,
          hasSpecial: false,
          isValid: false,
        },
      },
      {
        password: 'SanVe@2026!',
        expected: {
          minLength: true,
          hasUppercase: true,
          hasLowercase: true,
          hasNumber: true,
          hasSpecial: true,
          isValid: true,
        },
      },
    ])('evaluates "$password" accurately', ({ password, expected }) => {
      expect(evaluatePasswordStrength(password)).toEqual(expected);
    });
  });

  describe('normalizePhoneInput & isValidEmailOrPhone', () => {
    it('normalizes spaces, dots, and hyphens in phone numbers', () => {
      expect(normalizePhoneInput('0909 888 684')).toBe('0909888684');
      expect(normalizePhoneInput('+84 909-888.684')).toBe('+84909888684');
    });

    it('accepts valid emails and phone numbers while rejecting malformed identifiers', () => {
      expect(isValidEmailOrPhone('an.nguyen@email.com')).toBe(true);
      expect(isValidEmailOrPhone('0909 888 684')).toBe(true);
      expect(isValidEmailOrPhone('+84909888684')).toBe(true);
      expect(isValidEmailOrPhone('not-an-email')).toBe(false);
      expect(isValidEmailOrPhone('12345')).toBe(false);
      expect(isValidEmailOrPhone('bad@domain')).toBe(false);
    });
  });

  describe('sanitizeRedirectPath', () => {
    it('preserves safe internal paths with query and hash', () => {
      expect(sanitizeRedirectPath('/booking/passengers?step=2#contact')).toBe(
        '/booking/passengers?step=2#contact',
      );
      expect(
        sanitizeRedirectPath({
          pathname: '/flights',
          search: '?from=SGN&to=HAN',
          hash: '',
        }),
      ).toBe('/flights?from=SGN&to=HAN');
    });

    it('blocks external URLs, protocol-relative paths, backslash bypasses, and auth loops', () => {
      expect(sanitizeRedirectPath('https://evil.example/steal')).toBe('/');
      expect(sanitizeRedirectPath('//evil.example/steal')).toBe('/');
      expect(sanitizeRedirectPath('/\\evil.example')).toBe('/');
      expect(sanitizeRedirectPath('/\t/evil.example')).toBe('/');
      expect(sanitizeRedirectPath('/\n/evil.example')).toBe('/');
      expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/');
      expect(sanitizeRedirectPath('/login')).toBe('/');
      expect(sanitizeRedirectPath('/login?redirect=/flights')).toBe('/');
      expect(sanitizeRedirectPath('/register')).toBe('/');
      expect(sanitizeRedirectPath('/forgot-password')).toBe('/');
      expect(sanitizeRedirectPath('/reset-password?token=abc')).toBe('/');
      expect(sanitizeRedirectPath(undefined)).toBe('/');
    });
  });
});
