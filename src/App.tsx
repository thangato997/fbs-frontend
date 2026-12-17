import { QueryClientProvider } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, Route, RouterProvider, Routes } from 'react-router';
import { registerAuthSessionSync } from '@/api/authSession';
import { createAppQueryClient } from '@/api/queryClient';
import { MainLayout } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { AdminLayout } from '@/features/admin';
import {
  ADMIN_ROLES,
  AuthPage,
  ForbiddenPage,
  MEMBER_ROLES,
  OPS_ADMIN_ROLES,
  ProtectedRoute,
  SUPER_ADMIN_ROLES,
} from '@/features/auth';
import { PassengerInfoPage } from '@/features/booking';
import { useAppStore } from '@/stores/useAppStore';

function HomePage() {
  const { t } = useTranslation();
  const isInitialized = useAppStore((state) => state.isInitialized);

  return (
    <Card className="p-6 md:p-8">
      {isInitialized ? (
        <Badge variant="success">
          <span className="h-2 w-2 rounded-full bg-semantic-success" aria-hidden="true" />
          {t('app.statusReady')}
        </Badge>
      ) : null}
      <h1 className="text-h1 font-bold tracking-tight text-text-primary">
        {t('app.welcomeTitle')}
      </h1>
      <p className="text-body-lg text-text-secondary">{t('app.welcomeDescription')}</p>
    </Card>
  );
}

function PlaceholderPage({
  titleKey,
  descriptionKey,
}: {
  titleKey: ParseKeys<'common'>;
  descriptionKey: ParseKeys<'common'>;
}) {
  const { t } = useTranslation();

  return (
    <Card className="p-6 md:p-8">
      <h1 className="text-h1 font-bold tracking-tight text-text-primary">{t(titleKey)}</h1>
      <p className="text-body-lg text-text-secondary">{t(descriptionKey)}</p>
    </Card>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route
          path="/lookup"
          element={
            <PlaceholderPage
              titleKey="pages.lookupTitle"
              descriptionKey="pages.lookupDescription"
            />
          }
        />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage initialTab="register" />} />
        <Route path="/forgot-password" element={<AuthPage initialView="forgot-password" />} />
        <Route path="/reset-password" element={<AuthPage initialView="reset-password" />} />
        <Route element={<ProtectedRoute allowedRoles={MEMBER_ROLES} />}>
          <Route
            path="/account"
            element={
              <PlaceholderPage
                titleKey="pages.accountTitle"
                descriptionKey="pages.accountDescription"
              />
            }
          />
          <Route
            path="/member"
            element={
              <PlaceholderPage
                titleKey="pages.memberTitle"
                descriptionKey="pages.memberDescription"
              />
            }
          />
          <Route
            path="/member/*"
            element={
              <PlaceholderPage
                titleKey="pages.memberTitle"
                descriptionKey="pages.memberDescription"
              />
            }
          />
        </Route>
