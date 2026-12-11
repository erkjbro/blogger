import { z } from 'zod';

// Our CSP has no 'unsafe-eval'. Without this, zod probes `new Function()` to
// decide whether it can JIT-compile schemas, which logs a CSP violation.
z.config({ jitless: true });

// Mirrors the API's rules (api/internal/httpapi/validate.go) so most mistakes
// are caught before a request; the server stays the source of truth.

const name = z.string().trim().min(1, 'Name is required').max(80, 'Name must be at most 80 characters');

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .pipe(z.email('Enter a valid email address').max(254, 'Email is too long'));

const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password must be at most 72 bytes');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const signupSchema = z.object({ name, email, password: newPassword });

export const accountSchema = z.object({ name, email });

export const blogSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title must be at most 200 characters'),
  content: z
    .string()
    .trim()
    .min(5, 'Content must be at least 5 characters')
    .max(100_000, 'Content must be at most 100,000 characters'),
});

export type LoginValues = z.output<typeof loginSchema>;
export type SignupValues = z.output<typeof signupSchema>;
export type AccountValues = z.output<typeof accountSchema>;
export type BlogValues = z.output<typeof blogSchema>;
