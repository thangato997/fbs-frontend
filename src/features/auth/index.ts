export { AuthPage, type AuthPageProps, type AuthTab, type AuthView } from './AuthPage';
export {
  createForgotPasswordSchema,
  createLoginSchema,
  createRegisterSchema,
  createResetPasswordSchema,
  evaluatePasswordStrength,
  isValidEmail,
  isValidEmailOrPhone,
  isValidPhone,
  normalizePhoneInput,
  sanitizeRedirectPath,
} from './schemas';
