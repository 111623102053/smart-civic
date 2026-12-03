import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { Role } from '../lib/types';
import { Spinner } from './ui/feedback';

export function FullPageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted-foreground">
      <Spinner className="h-7 w-7" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ProtectedRoute({
  roles,
  children,
}: {
  roles?: Role[];
  children?: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <FullPageLoader label="Checking your session…" />
      </div>
    );
  }

  if (!user) {
    const role = (roles?.[0] || 'CITIZEN').toLowerCase();
    return <Navigate to={`/login/${role}`} replace state={{ from: location.pathname }} />;
  }

  if (user.status !== 'ACTIVE') {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="surface max-w-md p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <ShieldAlert className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-bold">Account pending approval</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            An administrator must approve your account before you can access the dashboard.
          </p>
        </div>
      </div>
    );
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children ?? <Outlet />}</>;
}
