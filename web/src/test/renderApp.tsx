import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { createQueryClient } from '../api/queryClient';
import { routes } from '../routes';
import { ToastProvider } from '../ui';
import { FakeApi } from './fakeApi';
import { server } from './setup';

/**
 * Renders the real route tree at `path` against a fresh FakeApi, the way
 * main.tsx wires it up. Returns the fake so tests can inspect "server" state.
 */
export function renderApp(path: string, api = new FakeApi()) {
  server.use(...api.handlers);
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { ...queryClient.getDefaultOptions().queries, retry: false } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { api, router, user, queryClient };
}

export const currentPath = (router: ReturnType<typeof createMemoryRouter>) =>
  router.state.location.pathname + router.state.location.search;

export { screen };
