import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from './client';

export const sessionKey = ['session'] as const;

/**
 * Any 401 means the session cookie is gone or expired: drop the cached
 * session so the UI switches to signed-out immediately.
 */
function onError(client: () => QueryClient) {
  return (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      client().setQueryData(sessionKey, null);
    }
  };
}

export function createQueryClient() {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: onError(() => client) }),
    mutationCache: new MutationCache({ onError: onError(() => client) }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Retrying a 4xx won't change the answer.
        retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
    },
  });
  return client;
}
