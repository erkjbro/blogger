import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';

import { applyServerErrors } from '../lib/forms';
import { loginSchema } from '../lib/validation';
import { Button, Card, ErrorMessage, Page, TextField } from '../ui';
import styles from './AuthPages.module.scss';
import { safeNext, useLogin, useSession } from './session';

const showDemoHint = import.meta.env.VITE_DEMO_HINT !== 'false';

export default function LoginPage() {
  const { user } = useSession();
  const login = useLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  // Already signed in (or just signed in): go where they were headed.
  if (user) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values);
      navigate(next, { replace: true });
    } catch (err) {
      applyServerErrors(err, setError, ['email', 'password']);
    }
  });

  const signupHref = params.get('next') ? `/signup?next=${encodeURIComponent(next)}` : '/signup';

  return (
    <Page title="Log in" accent="secondary">
      {errors.root?.server && <ErrorMessage message={errors.root.server.message ?? 'Login failed.'} />}
      <Card className={styles.card}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Logging in…' : 'Log in'}
          </Button>
        </form>
      </Card>
      <p className={styles.switch}>
        New here? <Link to={signupHref}>Create an account</Link>
      </p>
      {showDemoHint && (
        <p className={styles.demo}>
          Local demo account: <code>demo@vob.local</code> / <code>demo1234</code>
        </p>
      )}
    </Page>
  );
}
