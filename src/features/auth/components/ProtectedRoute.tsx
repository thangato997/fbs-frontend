import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';
import { hasRequiredRole, type UserRole } from '../rbac';

export interface ProtectedRouteProps {
  allowedRoles?: readonly UserRole[];
  redirectTo?: string;
  forbiddenTo?: string;
  children?: React.ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  redirectTo = '/login',
  forbiddenTo = '/403',
  children,
}: ProtectedRouteProps) {
  const accessToken = useAuthSessionStore((state) => state.accessToken);
  const user = useAuthSessionStore((state) => state.user);
  const location = useLocation();

  // Chưa đăng nhập → về trang đăng nhập, nhớ url đang cố truy cập.
  if (!accessToken || !user) {
    return (
      <Navigate
        to={redirectTo}
        replace
        state={{
          from: { pathname: location.pathname, search: location.search, hash: location.hash },
        }}
      />
    );
  }

  // Có quyền yêu cầu nhưng role không đủ → về trang 403.
  if (allowedRoles && !hasRequiredRole(user, allowedRoles)) {
    return (
      <Navigate to={forbiddenTo} replace state={{ from: location.pathname, requiredRoles: allowedRoles }} />
    );
  }

  return <>{children ?? <Outlet />}</>;
}
