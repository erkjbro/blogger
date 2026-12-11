import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, ApiError, unwrap, type Session } from '../api/client';
import { sessionKey } from '../api/queryClient';

async function fetchSession(): Promise<Session | null> {
  try {
    return await unwrap(api.GET('/api/auth/me'));
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/** The signed-in session, or null when signed out. */
export function useSession() {
  const query = useQuery({
    queryKey: sessionKey,
    queryFn: fetchSession,
    staleTime: 5 * 60_000,
  });
  return {
    session: query.data ?? null,
    user: query.data?.user ?? null,
    isPending: query.isPending,
  };
}

export type LoginInput = { email: string; password: string };
export type SignupInput = LoginInput & { name: string };

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginInput) => unwrap(api.POST('/api/auth/login', { body })),
    onSuccess: (session) => qc.setQueryData(sessionKey, session),
  });
}

export function useSignup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SignupInput) => unwrap(api.POST('/api/auth/signup', { body })),
    onSuccess: (session) => qc.setQueryData(sessionKey, session),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/auth/logout')),
    onSettled: () => qc.setQueryData(sessionKey, null),
  });
}

/** Only allow same-site relative paths as post-login redirects. */
export function safeNext(next: string | null, fallback = '/blogs'): string {
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) {
    return next;
  }
  return fallback;
}
