import type { TFunction } from 'i18next';
import { z } from 'zod';

export interface PasswordStrengthResult {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isValid: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NORMALIZED_PHONE_RE = /^(?:\+?\d{9,15}|0\d{8,11})$/;

const AUTH_ROUTE_PREFIXES = ['/login', '/register', '/forgot-password', '/reset-password'] as const;

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);

  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecial,
    isValid: minLength && hasUppercase && hasLowercase && hasNumber && hasSpecial,
  };
}

export function normalizePhoneInput(raw: string): string {
  return raw.trim().replace(/[\s.-]+/g, '');
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizePhoneInput(raw);
  return NORMALIZED_PHONE_RE.test(normalized);
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_RE.test(raw.trim());
}

export function isValidEmailOrPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return false;
  }
  return trimmed.includes('@') ? isValidEmail(trimmed) : isValidPhone(trimmed);
}

export interface RedirectPathObject {
  pathname?: string;
  search?: string;
  hash?: string;
}

function hasUnsafeRedirectChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

export function sanitizeRedirectPath(candidate: unknown): string {
  let rawPath = '';

  if (typeof candidate === 'string') {
    rawPath = candidate.trim();
  } else if (candidate && typeof candidate === 'object') {
    const loc = candidate as RedirectPathObject;
    if (typeof loc.pathname === 'string') {
      rawPath = `${loc.pathname}${loc.search ?? ''}${loc.hash ?? ''}`.trim();
    }
  }

  // Reject empty strings, ASCII control characters, backslashes, non-root-relative paths, and // prefixes
  if (
    !rawPath ||
    hasUnsafeRedirectChars(rawPath) ||
    !rawPath.startsWith('/') ||
    rawPath.startsWith('//')
  ) {
    return '/';
  }

  let parsed: URL;
  try {
    parsed = new URL(rawPath, 'https://sanve.local');
  } catch {
    return '/';
  }

  if (parsed.origin !== 'https://sanve.local') {
    return '/';
  }

  const normalizedPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  const isAuthLoop = AUTH_ROUTE_PREFIXES.some(
    (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
  );

  return isAuthLoop ? '/' : normalizedPath;
}

function buildStrongPasswordZod(t: TFunction<'auth'>) {
  return z.string().superRefine((val, ctx) => {
    const strength = evaluatePasswordStrength(val);
    if (!strength.minLength) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('validation.passwordMinLength'),
      });
      return;
    }
    if (!strength.hasUppercase) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('validation.passwordUppercase'),
      });
      return;
    }
    if (!strength.hasLowercase) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('validation.passwordLowercase'),
      });
      return;
    }
    if (!strength.hasNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('validation.passwordNumber'),
      });
      return;
    }
    if (!strength.hasSpecial) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('validation.passwordSpecial'),
      });
    }
  });
}

export function createLoginSchema(t: TFunction<'auth'>) {
  return z.object({
    identifier: z
      .string()
      .trim()
      .min(1, t('validation.identifierRequired'))
      .refine((val) => isValidEmailOrPhone(val), {
        message: t('validation.identifierInvalid'),
      }),
    password: z.string().min(1, t('validation.passwordRequired')),
    rememberMe: z.boolean(),
  });
}

export type LoginFormValues = z.infer<ReturnType<typeof createLoginSchema>>;

export function createRegisterSchema(t: TFunction<'auth'>) {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(1, t('validation.fullNameRequired'))
        .min(2, t('validation.fullNameMin'))
        .max(120),
      email: z
        .string()
        .trim()
        .min(1, t('validation.emailRequired'))
        .refine((val) => isValidEmail(val), {
          message: t('validation.emailInvalid'),
        }),
      phone: z
        .string()
        .trim()
        .min(1, t('validation.phoneRequired'))
        .refine((val) => isValidPhone(val), {
          message: t('validation.phoneInvalid'),
        }),
      password: buildStrongPasswordZod(t),
      confirmPassword: z.string().min(1, t('validation.confirmPasswordRequired')),
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.confirmPasswordMismatch'),
    });
}

export type RegisterFormValues = z.infer<ReturnType<typeof createRegisterSchema>>;

export function createForgotPasswordSchema(t: TFunction<'auth'>) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, t('validation.emailRequired'))
      .refine((val) => isValidEmail(val), {
        message: t('validation.emailInvalid'),
      }),
  });
}

export type ForgotPasswordFormValues = z.infer<ReturnType<typeof createForgotPasswordSchema>>;

export function createResetPasswordSchema(t: TFunction<'auth'>) {
  return z
    .object({
      token: z.string().trim().min(1, t('validation.resetTokenRequired')),
      newPassword: buildStrongPasswordZod(t),
      confirmPassword: z.string().min(1, t('validation.confirmPasswordRequired')),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.confirmPasswordMismatch'),
    });
}

export type ResetPasswordFormValues = z.infer<ReturnType<typeof createResetPasswordSchema>>;
