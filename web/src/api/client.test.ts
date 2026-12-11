import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { safeNext } from '../auth/session';
import { server } from '../test/setup';
import { api, ApiError, unwrap } from './client';

describe('unwrap', () => {
  it('returns data on success', async () => {
    server.use(http.get('/api/health', () => HttpResponse.json({ status: 'ok', db: 'ok' })));
    await expect(unwrap(api.GET('/api/health'))).resolves.toEqual({ status: 'ok', db: 'ok' });
  });

  it('throws ApiError with the server message and field errors', async () => {
    server.use(
      http.post('/api/blogs', () =>
        HttpResponse.json({ error: 'validation failed', fields: { title: 'is required' } }, { status: 422 }),
      ),
    );
    const err = await unwrap(api.POST('/api/blogs', { body: { title: '', content: 'hello' } })).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, message: 'validation failed', fields: { title: 'is required' } });
  });

  it('falls back to a generic message when the body is not our error shape', async () => {
    server.use(http.get('/api/health', () => new HttpResponse('bad gateway', { status: 502 })));
    await expect(unwrap(api.GET('/api/health'))).rejects.toMatchObject({ status: 502, message: 'Request failed (502)' });
  });

  it('turns network failures into a readable ApiError', async () => {
    server.use(http.get('/api/health', () => HttpResponse.error()));
    await expect(unwrap(api.GET('/api/health'))).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/reach the server/) });
  });
});

describe('safeNext', () => {
  it.each([
    ['/blogs/new', '/blogs/new'],
    ['/account?tab=1', '/account?tab=1'],
    [null, '/blogs'],
    ['https://evil.example', '/blogs'],
    ['//evil.example', '/blogs'],
    ['/\\evil.example', '/blogs'],
  ])('%s -> %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});
