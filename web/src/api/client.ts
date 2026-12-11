import createClient from 'openapi-fetch';

import type { components, paths } from './schema';

export type Schemas = components['schemas'];
export type Blog = Schemas['Blog'];
export type BlogPage = Schemas['BlogPage'];
export type User = Schemas['User'];
export type Account = Schemas['Account'];
export type Session = Schemas['Session'];

/**
 * Typed client generated from api/openapi.yaml (`npm run gen:api`).
 * The API is same-origin (nginx in containers, Vite's proxy in dev), so the
 * httpOnly session cookie rides along automatically.
 */
export const api = createClient<paths>({
  // An absolute base keeps fetch happy outside the browser (tests).
  baseUrl: globalThis.location?.origin ?? '',
  credentials: 'same-origin',
  // Resolve fetch per call rather than capturing it at import, so anything
  // that wraps it later (MSW in tests, devtools) is honored.
  fetch: (request) => globalThis.fetch(request),
});

/** An API failure with the server's message and any per-field problems. */
export class ApiError extends Error {
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }

  get isNotFound() {
    return this.status === 404;
  }
}

type FetchResult<T> = { data?: T; error?: unknown; response: Response };

/**
 * Resolves to the response data, or throws ApiError. Unlike the old useFetch
 * hook, failures always throw, so callers can't carry on as if they succeeded.
 */
export async function unwrap<T>(request: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>;
  try {
    result = await request;
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  const { data, error, response } = result;
  if (response.ok) {
    return data as T;
  }

  const body = (error ?? {}) as Partial<Schemas['Error']>;
  throw new ApiError(
    response.status,
    body.error ?? `Request failed (${response.status})`,
    body.fields ?? {},
  );
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}
