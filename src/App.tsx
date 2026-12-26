import { QueryClientProvider } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes } from 'react-router';
import { registerAuthSessionSync } from '@/api/authSession';
import { createAppQueryClient } from '@/api/queryClient';
import { MainLayout } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { AdminLayout, AdminVouchersPage } from '@/features/admin';
import {
  ADMIN_ROLES,
  AuthPage,
  ForbiddenPage,
  MEMBER_ROLES,
  OPS_ADMIN_ROLES,
  ProtectedRoute,
  SUPER_ADMIN_ROLES,
} from '@/features/auth';
import { BookingResultPage, PassengerInfoPage } from '@/features/booking';
import { MemberBookingsPage, MemberLayout, MemberProfilePage } from '@/features/member';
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

function AdminPlaceholderPage({
  titleKey,
  descriptionKey,
}: {
  titleKey: ParseKeys<'admin'>;
  descriptionKey: ParseKeys<'admin'>;
}) {
  const { t } = useTranslation('admin');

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
          <Route path="/member" element={<MemberLayout />}>
            <Route index element={<Navigate to="/member/profile" replace />} />
            <Route path="profile" element={<MemberProfilePage />} />
            <Route path="saved-passengers" element={<MemberProfilePage />} />
            <Route path="bookings" element={<MemberBookingsPage />} />
            <Route path="*" element={<Navigate to="/member/profile" replace />} />
          </Route>
        </Route>
        <Route
          path="/flights"
          element={
            <PlaceholderPage
              titleKey="stepper.steps.search"
              descriptionKey="app.welcomeDescription"
            />
          }
        />
        <Route path="/booking/passengers" element={<PassengerInfoPage />} />
        <Route
          path="/booking/addons"
          element={
            <PlaceholderPage
              titleKey="stepper.steps.addons"
              descriptionKey="app.welcomeDescription"
            />
          }
        />
        <Route
          path="/booking/checkout"
          element={
            <PlaceholderPage
              titleKey="stepper.steps.payment"
              descriptionKey="app.welcomeDescription"
            />
          }
        />
        <Route path="/booking/result" element={<BookingResultPage />} />
        <Route path="/booking/result/:pnrCode" element={<BookingResultPage />} />
        <Route path="/403" element={<ForbiddenPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
      <Route element={<ProtectedRoute allowedRoles={ADMIN_ROLES} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route
            index
            element={
              <AdminPlaceholderPage
                titleKey="pages.dashboard.title"
                descriptionKey="pages.dashboard.description"
              />
            }
          />
          <Route
            path="bookings"
            element={
              <AdminPlaceholderPage
                titleKey="pages.bookings.title"
                descriptionKey="pages.bookings.description"
              />
            }
          />
          <Route
            path="failed-orders"
            element={
              <AdminPlaceholderPage
                titleKey="pages.failedOrders.title"
                descriptionKey="pages.failedOrders.description"
              />
            }
          />
          <Route
            path="refunds"
            element={
              <AdminPlaceholderPage
                titleKey="pages.refunds.title"
                descriptionKey="pages.refunds.description"
              />
            }
          />
          <Route path="promotions" element={<AdminVouchersPage />} />
          <Route
            path="reports"
            element={
              <AdminPlaceholderPage
                titleKey="pages.reports.title"
                descriptionKey="pages.reports.description"
              />
            }
          />
          <Route element={<ProtectedRoute allowedRoles={OPS_ADMIN_ROLES} />}>
            <Route
              path="flights"
              element={
                <AdminPlaceholderPage
                  titleKey="pages.flights.title"
                  descriptionKey="pages.flights.description"
                />
              }
            />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={SUPER_ADMIN_ROLES} />}>
            <Route
              path="users"
              element={
                <AdminPlaceholderPage
                  titleKey="pages.users.title"
                  descriptionKey="pages.users.description"
                />
              }
            />
            <Route
              path="audit-logs"
              element={
                <AdminPlaceholderPage
                  titleKey="pages.auditLogs.title"
                  descriptionKey="pages.auditLogs.description"
                />
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

// Lazily initialized module singleton so React StrictMode's double-invoked
// initializers never create/discard duplicate browser routers.
let appRouter: ReturnType<typeof createBrowserRouter> | null = null;

function getAppRouter() {
  if (!appRouter) {
    appRouter = createBrowserRouter([
      {
        path: '*',
        element: <AppRoutes />,
      },
    ]);
  }
  return appRouter;
}

export function App() {
  const [queryClient] = useState(createAppQueryClient);
  const [router] = useState(getAppRouter);

  // Sync auth session across tabs (storage event + BroadcastChannel) for the
  // lifetime of the real browser app. Kept out of module scope so tests and
  // non-browser environments stay side-effect free.
  useEffect(() => {
    return registerAuthSessionSync();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

export default App;
