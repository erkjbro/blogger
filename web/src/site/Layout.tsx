import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';

import { sessionKey } from '../api/queryClient';
import { useSession } from '../auth/session';
import { Loader } from '../ui';
import { Navbar } from './Navbar';

export function Layout() {
  useExpireSession();
  return (
    <>
      <header>
        <Navbar />
      </header>
      <main>
        <Outlet />
      </main>
      <ScrollRestoration />
    </>
  );
}

/** Shown while lazy route code loads on first visit. */
export function LayoutFallback() {
  return <Loader />;
}

/** Flip to signed-out when the session reaches its expiry, without waiting for a 401. */
function useExpireSession() {
  const { session } = useSession();
  const qc = useQueryClient();
  const expiresAt = session?.expiresAt;

  useEffect(() => {
    if (!expiresAt) return;
    const ms = new Date(expiresAt).getTime() - Date.now();
    // setTimeout overflows past ~24.8 days; sessions are far shorter.
    const timer = setTimeout(() => qc.setQueryData(sessionKey, null), Math.max(0, Math.min(ms, 2 ** 31 - 1)));
    return () => clearTimeout(timer);
  }, [expiresAt, qc]);
}
