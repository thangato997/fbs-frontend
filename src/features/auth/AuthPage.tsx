import * as React from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { setAuthSession, useAuthSessionStore } from '@/api/authSession';
import type { components } from '@/api/generated/schema';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { ForgotPasswordPanel } from './components/ForgotPasswordPanel';
import { LoginForm } from './components/LoginForm';
import { OtpVerificationPanel } from './components/OtpVerificationPanel';
import { RegisterForm, type OtpChallengeTransition } from './components/RegisterForm';
import { ResetPasswordPanel } from './components/ResetPasswordPanel';
import { sanitizeRedirectPath } from './schemas';

export type AuthTab = 'login' | 'register';
export type AuthView = 'tabs' | 'otp' | 'forgot-password' | 'reset-password';

export interface AuthPageProps {
  initialTab?: AuthTab;
  initialView?: AuthView;
}

type AuthTokenData = components['schemas']['AuthTokenData'];
type RegisterDraftContact = Pick<
  components['schemas']['RegisterRequest'],
  'fullName' | 'email' | 'phone'
>;

export function AuthPage({ initialTab = 'login', initialView }: AuthPageProps) {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const accessToken = useAuthSessionStore((state) => state.accessToken);

  const queryToken = searchParams.get('token')?.trim() ?? '';
  const queryTab = searchParams.get('tab');
  const queryView = searchParams.get('view');

  const resolvedStartTab: AuthTab =
    queryTab === 'register' || initialTab === 'register' ? 'register' : 'login';

  const resolvedStartView: AuthView = (() => {
    if (initialView) return initialView;
    if (queryView === 'reset-password' || queryToken) return 'reset-password';
    if (queryView === 'forgot-password') return 'forgot-password';
    return 'tabs';
  })();

  const [activeTab, setActiveTab] = useState<AuthTab>(resolvedStartTab);
  const [activeView, setActiveView] = useState<AuthView>(resolvedStartView);
  const [otpSession, setOtpSession] = useState<OtpChallengeTransition | null>(null);
  const [registerDraftContact, setRegisterDraftContact] = useState<
    RegisterDraftContact | undefined
  >(undefined);
  const [loginStatusBanner, setLoginStatusBanner] = useState<string | null>(null);

  const routeSignature = `${location.key}|${location.pathname}|${initialTab}|${initialView ?? ''}|${queryTab ?? ''}|${queryView ?? ''}|${queryToken}`;
  const [prevRouteSignature, setPrevRouteSignature] = useState(routeSignature);
  if (prevRouteSignature !== routeSignature) {
    setPrevRouteSignature(routeSignature);
    setActiveTab(resolvedStartTab);
    setActiveView(resolvedStartView);
    setOtpSession(null);
    setRegisterDraftContact(undefined);
  }

  const loginTabRef = useRef<HTMLButtonElement>(null);
  const registerTabRef = useRef<HTMLButtonElement>(null);

  const resolveDestinationAfterAuth = (): string => {
    const stateFrom = (location.state as { from?: unknown } | null)?.from;
    if (stateFrom) {
      return sanitizeRedirectPath(stateFrom);
    }
    const queryRedirect = searchParams.get('redirect') ?? searchParams.get('returnTo');
    return sanitizeRedirectPath(queryRedirect);
  };

  const handleAuthSuccess = (tokenData: AuthTokenData) => {
    setAuthSession({
      accessToken: tokenData.accessToken,
      refreshToken: tokenData.refreshToken ?? null,
      user: tokenData.user,
    });
    void navigate(resolveDestinationAfterAuth(), { replace: true });
  };

  const switchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setActiveView('tabs');
    if (tab === 'login') {
      setOtpSession(null);
      setRegisterDraftContact(undefined);
    } else {
      setLoginStatusBanner(null);
    }
  };

  if (accessToken && activeView === 'tabs') {
    return <Navigate to={resolveDestinationAfterAuth()} replace />;
  }

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextTab: AuthTab = activeTab === 'login' ? 'register' : 'login';
      switchTab(nextTab);
      if (nextTab === 'login') {
        loginTabRef.current?.focus();
      } else {
        registerTabRef.current?.focus();
      }
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h1 className="text-h2 font-bold tracking-tight text-text-primary">{t('page.title')}</h1>
          <p className="text-body text-text-secondary">{t('page.subtitle')}</p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-brand-primary-light px-3 py-1 text-micro font-bold text-brand-primary">
          {t('page.securityBadge')}
        </span>
      </div>

      <Card className="mx-auto w-full max-w-[460px] p-6 shadow-floating">
        {activeView === 'tabs' ? (
          <>
            <div
              role="tablist"
              aria-label={t('tabs.ariaLabel')}
              className="flex items-center gap-5 border-b border-border"
            >
              <button
                ref={loginTabRef}
                id="auth-tab-login"
                type="button"
                role="tab"
                aria-selected={activeTab === 'login'}
                aria-controls="auth-panel-login"
                tabIndex={activeTab === 'login' ? 0 : -1}
                onClick={() => switchTab('login')}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  '-mb-px border-b-2 pb-2.5 text-h3 font-bold transition-colors focus-visible:rounded-t-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  activeTab === 'login'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-text-muted hover:text-text-primary',
                )}
              >
                {t('tabs.login')}
              </button>

              <button
                ref={registerTabRef}
                id="auth-tab-register"
                type="button"
                role="tab"
                aria-selected={activeTab === 'register'}
                aria-controls="auth-panel-register"
                tabIndex={activeTab === 'register' ? 0 : -1}
                onClick={() => switchTab('register')}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  '-mb-px border-b-2 pb-2.5 text-h3 font-bold transition-colors focus-visible:rounded-t-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  activeTab === 'register'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-text-muted hover:text-text-primary',
                )}
              >
                {t('tabs.register')}
              </button>
            </div>

            {activeTab === 'login' ? (
              <div role="tabpanel" id="auth-panel-login" aria-labelledby="auth-tab-login">
                <LoginForm
                  onSuccess={handleAuthSuccess}
                  onForgotPassword={() => setActiveView('forgot-password')}
                  statusMessage={loginStatusBanner}
                />
              </div>
            ) : (
              <div role="tabpanel" id="auth-panel-register" aria-labelledby="auth-tab-register">
                <RegisterForm
                  initialValues={registerDraftContact}
                  onOtpChallenge={(transition) => {
                    setRegisterDraftContact({
                      fullName: transition.registerPayload.fullName,
                      email: transition.registerPayload.email,
                      phone: transition.registerPayload.phone,
                    });
                    setOtpSession(transition);
                    setActiveView('otp');
                  }}
                />
              </div>
            )}
          </>
        ) : null}

        {activeView === 'otp' && otpSession ? (
          <OtpVerificationPanel
            challenge={otpSession.challenge}
            serverTimestamp={otpSession.serverTimestamp}
            registerPayload={otpSession.registerPayload}
            onVerified={handleAuthSuccess}
            onBackToRegister={() => {
              setOtpSession(null);
              setActiveTab('register');
              setActiveView('tabs');
            }}
          />
        ) : null}

        {activeView === 'forgot-password' ? (
          <ForgotPasswordPanel
            onBackToLogin={() => {
              setActiveTab('login');
              setActiveView('tabs');
            }}
            onProceedToReset={() => setActiveView('reset-password')}
          />
        ) : null}

        {activeView === 'reset-password' ? (
          <ResetPasswordPanel
            initialToken={queryToken}
            onBackToLogin={() => {
              setActiveTab('login');
              setActiveView('tabs');
            }}
            onResetSuccess={() => {
              setLoginStatusBanner(t('login.resetSuccessBanner'));
              setActiveTab('login');
              setActiveView('tabs');
            }}
          />
        ) : null}
      </Card>
    </section>
  );
}
