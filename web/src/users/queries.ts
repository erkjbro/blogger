import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap, type Session } from '../api/client';
import { sessionKey } from '../api/queryClient';
import { blogKeys } from '../blogs/queries';

export const userKeys = {
  detail: (id: string) => ['users', id] as const,
};

export function useUser(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => unwrap(api.GET('/api/users/{id}', { params: { path: { id } } })),
  });
}

export type AccountInput = { name?: string; email?: string };

export function useUpdateAccount(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AccountInput) =>
      unwrap(api.PATCH('/api/users/{id}', { params: { path: { id } }, body })),
    onSuccess: (account) => {
      qc.setQueryData<Session | null>(sessionKey, (s) => (s ? { ...s, user: account } : s));
      // The name shows up as the author on every blog card.
      return Promise.all([
        qc.invalidateQueries({ queryKey: userKeys.detail(id) }),
        qc.invalidateQueries({ queryKey: blogKeys.all }),
      ]);
    },
  });
}

export function useDeleteAccount(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/users/{id}', { params: { path: { id } } })),
    // The caller navigates away first and then clears the session (see
    // AccountPage), so the protected page doesn't bounce through /login.
    onSuccess: () => {
      qc.removeQueries({ queryKey: userKeys.detail(id) });
      // Their blogs are gone too (ON DELETE CASCADE).
      void qc.invalidateQueries({ queryKey: blogKeys.all });
    },
  });
}
