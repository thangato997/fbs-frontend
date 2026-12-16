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
export { ForbiddenPage } from './ForbiddenPage';
export { ProtectedRoute, type ProtectedRouteProps } from './components/ProtectedRoute';
export {
  hasRequiredRole,
  MEMBER_ROLES,
  ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  SUPER_ADMIN_ROLES,
  type UserRole,
} from './rbac';
