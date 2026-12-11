import { http, HttpResponse, type JsonBodyType } from 'msw';

import type { Account, Blog } from '../api/client';

/**
 * An in-memory stand-in for the Go API, implementing just enough of
 * api/openapi.yaml for UI tests. "Signed in" is a flag rather than a cookie.
 */

type StoredUser = Account & { password: string };

export const ALICE: StoredUser = {
  id: '00000000-0000-4000-8000-0000000000a1',
  name: 'Alice',
  email: 'alice@example.test',
  password: 'alice-password',
  createdAt: '2026-01-01T00:00:00Z',
};

export const BOB: StoredUser = {
  id: '00000000-0000-4000-8000-0000000000b2',
  name: 'Bob',
  email: 'bob@example.test',
  password: 'bob-password',
  createdAt: '2026-02-01T00:00:00Z',
};

export function makeBlog(n: number, author: StoredUser = ALICE): Blog {
  const ts = new Date(Date.UTC(2026, 5, 1) + n * 86_400_000).toISOString();
  return {
    id: `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    title: `Post number ${n}`,
    content: `Content of post ${n}.`,
    author: { id: author.id, name: author.name },
    createdAt: ts,
    updatedAt: ts,
  };
}

const apiError = (status: number, error: string, fields?: Record<string, string>) =>
  HttpResponse.json(fields ? { error, fields } : { error }, { status });

export class FakeApi {
  users: StoredUser[] = [ALICE, BOB].map((u) => ({ ...u }));
  blogs: Blog[] = [makeBlog(1, ALICE), makeBlog(2, BOB)];
  currentUserId: string | null = null;

  signIn(user: StoredUser) {
    this.currentUserId = user.id;
    return this;
  }

  private me() {
    return this.users.find((u) => u.id === this.currentUserId) ?? null;
  }

  private session(user: StoredUser) {
    const { password: _password, ...account } = user;
    return { user: account, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
  }

  private sorted() {
    return [...this.blogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  handlers = [
    http.get('/api/auth/me', () => {
      const me = this.me();
      return me ? HttpResponse.json(this.session(me)) : apiError(401, 'authentication required');
    }),

    http.post('/api/auth/login', async ({ request }) => {
      const { email, password } = (await request.json()) as { email: string; password: string };
      const user = this.users.find((u) => u.email === email && u.password === password);
      if (!user) return apiError(401, 'invalid email or password');
      this.currentUserId = user.id;
      return HttpResponse.json(this.session(user));
    }),

    http.post('/api/auth/signup', async ({ request }) => {
      const body = (await request.json()) as { name: string; email: string; password: string };
      if (this.users.some((u) => u.email === body.email)) {
        return apiError(409, 'an account with this email already exists', { email: 'is already registered' });
      }
      const user: StoredUser = { ...body, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      this.users.push(user);
      this.currentUserId = user.id;
      return HttpResponse.json(this.session(user), { status: 201 });
    }),

    http.post('/api/auth/logout', () => {
      this.currentUserId = null;
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('/api/blogs', ({ request }) => {
      const url = new URL(request.url);
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const all = this.sorted();
      return HttpResponse.json({ blogs: all.slice(offset, offset + limit), total: all.length, limit, offset });
    }),

    http.get('/api/blogs/:id', ({ params }) => {
      const blog = this.blogs.find((b) => b.id === params.id);
      return blog ? HttpResponse.json(blog) : apiError(404, 'blog not found');
    }),

    http.post('/api/blogs', async ({ request }) => {
      const me = this.me();
      if (!me) return apiError(401, 'authentication required');
      const body = (await request.json()) as { title: string; content: string };
      const now = new Date().toISOString();
      const blog: Blog = { ...body, id: crypto.randomUUID(), author: { id: me.id, name: me.name }, createdAt: now, updatedAt: now };
      this.blogs.push(blog);
      return HttpResponse.json(blog, { status: 201 });
    }),

    http.patch('/api/blogs/:id', async ({ params, request }) => {
      const me = this.me();
      if (!me) return apiError(401, 'authentication required');
      const blog = this.blogs.find((b) => b.id === params.id);
      if (!blog) return apiError(404, 'blog not found');
      if (blog.author.id !== me.id) return apiError(403, 'you do not have permission to do that');
      Object.assign(blog, (await request.json()) as object, { updatedAt: new Date().toISOString() });
      return HttpResponse.json(blog);
    }),

    http.delete('/api/blogs/:id', ({ params }) => {
      const me = this.me();
      if (!me) return apiError(401, 'authentication required');
      const blog = this.blogs.find((b) => b.id === params.id);
      if (!blog) return apiError(404, 'blog not found');
      if (blog.author.id !== me.id) return apiError(403, 'you do not have permission to do that');
      this.blogs = this.blogs.filter((b) => b !== blog);
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('/api/users/:id', ({ params }) => {
      const u = this.users.find((x) => x.id === params.id);
      return u ? HttpResponse.json({ id: u.id, name: u.name, createdAt: u.createdAt }) : apiError(404, 'user not found');
    }),

    http.get('/api/users/:id/blogs', ({ params }) => {
      if (!this.users.some((u) => u.id === params.id)) return apiError(404, 'user not found');
      return HttpResponse.json({ blogs: this.sorted().filter((b) => b.author.id === params.id) });
    }),

    http.patch('/api/users/:id', async ({ params, request }) => {
      const me = this.me();
      if (!me) return apiError(401, 'authentication required');
      if (me.id !== params.id) return apiError(403, 'you do not have permission to do that');
      const body = (await request.json()) as { name?: string; email?: string };
      if (body.email && this.users.some((u) => u.email === body.email && u.id !== me.id)) {
        return apiError(409, 'an account with this email already exists', { email: 'is already registered' });
      }
      Object.assign(me, body);
      return HttpResponse.json(this.session(me).user);
    }),

    http.delete('/api/users/:id', ({ params }) => {
      const me = this.me();
      if (!me || me.id !== params.id) return apiError(403, 'you do not have permission to do that');
      this.users = this.users.filter((u) => u !== me);
      this.blogs = this.blogs.filter((b) => b.author.id !== me.id);
      this.currentUserId = null;
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

/** A one-off handler returning a fixed error, for failure-path tests. */
export function failWith(method: 'get' | 'post' | 'patch' | 'delete', path: string, status: number, body: JsonBodyType) {
  return http[method](path, () => HttpResponse.json(body, { status }));
}
