import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';

import { applyServerErrors } from '../lib/forms';
import { signupSchema } from '../lib/validation';
import { Button, Card, ErrorMessage, Page, TextField, useToast } from '../ui';
import styles from './AuthPages.module.scss';
import { safeNext, useSession, useSignup } from './session';

export default function SignupPage() {
  const { user } = useSession();
  const signup = useSignup();
  const navigate = useNavigate();
  const notify = useToast();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  if (user && !isSubmitting) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const session = await signup.mutateAsync(values);
      notify(`Welcome, ${session.user.name}!`);
      navigate(next, { replace: true });
    } catch (err) {
      applyServerErrors(err, setError, ['name', 'email', 'password']);
    }
  });

  return (
    <Page title="Create an account" docTitle="Sign up" accent="secondary">
      {errors.root?.server && <ErrorMessage message={errors.root.server.message ?? 'Signup failed.'} />}
      <Card className={styles.card}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <TextField label="Name" autoComplete="name" error={errors.name?.message} {...register('name')} />
          <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters. Spaces and symbols welcome."
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account…' : 'Sign up'}
          </Button>
        </form>
      </Card>
      <p className={styles.switch}>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </Page>
  );
}
