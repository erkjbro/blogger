import { Navigate, Outlet, useLocation } from 'react-router';

import { Loader } from '../ui';
import { useSession } from './session';

/** Layout route: renders children only for signed-in users, else sends them to log in. */
export function RequireAuth() {
  const { user, isPending } = useSession();
  const location = useLocation();

  if (isPending) return <Loader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}
