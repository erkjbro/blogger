import type { ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';

import { RequireAuth } from './auth/RequireAuth';
import { Layout, LayoutFallback } from './site/Layout';
import { RouteError } from './site/RouteError';

// Each page is its own chunk, loaded on first visit.
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});

export const routes: RouteObject[] = [
  {
    Component: Layout,
    HydrateFallback: LayoutFallback,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: page(() => import('./site/HomePage')) },
      { path: 'blogs', lazy: page(() => import('./blogs/BlogsPage')) },
      { path: 'blogs/:blogId', lazy: page(() => import('./blogs/BlogPage')) },
      { path: 'users/:userId', lazy: page(() => import('./users/UserPage')) },
      { path: 'login', lazy: page(() => import('./auth/LoginPage')) },
      { path: 'signup', lazy: page(() => import('./auth/SignupPage')) },
      { path: 'sandbox', lazy: page(() => import('./site/SandboxPage')) },
      {
        Component: RequireAuth,
        children: [
          { path: 'blogs/new', lazy: page(() => import('./blogs/NewBlogPage')) },
          { path: 'blogs/:blogId/edit', lazy: page(() => import('./blogs/EditBlogPage')) },
          { path: 'account', lazy: page(() => import('./users/AccountPage')) },
        ],
      },
      // Old URLs from the MERN version.
      { path: 'auth', element: <Navigate to="/login" replace /> },
      { path: 'blog/new', element: <Navigate to="/blogs/new" replace /> },
      { path: '*', lazy: page(() => import('./site/NotFoundPage')) },
    ],
  },
];
