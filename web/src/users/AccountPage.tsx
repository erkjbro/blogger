import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import type { Account } from '../api/client';
import { errorMessage } from '../api/client';
import { sessionKey } from '../api/queryClient';
import { useSession } from '../auth/session';
import { applyServerErrors } from '../lib/forms';
import { formatDate } from '../lib/format';
import { accountSchema } from '../lib/validation';
import { Button, Card, ConfirmDialog, ErrorMessage, Page, TextField, useToast } from '../ui';
import styles from './AccountPage.module.scss';
import { useDeleteAccount, useUpdateAccount } from './queries';

/** Rendered under RequireAuth, so there's always a user. */
export default function AccountPage() {
  const { user } = useSession();
  if (!user) return null;
  return <AccountSettings account={user} />;
}

function AccountSettings({ account }: { account: Account }) {
  const updateAccount = useUpdateAccount(account.id);
  const deleteAccount = useDeleteAccount(account.id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const notify = useToast();
  const [confirming, setConfirming] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(accountSchema),
    defaultValues: { name: account.name, email: account.email },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const updated = await updateAccount.mutateAsync(values);
      reset({ name: updated.name, email: updated.email });
      notify('Account updated.');
    } catch (err) {
      applyServerErrors(err, setError, ['name', 'email']);
    }
  });

  const handleDelete = () =>
    deleteAccount.mutate(undefined, {
      onSuccess: async () => {
        // Leave the protected page before dropping the session; otherwise
        // RequireAuth sees no user and bounces to /login first.
        await navigate('/', { replace: true });
        qc.setQueryData(sessionKey, null);
        notify('Your account and blogs have been deleted.');
      },
      onSettled: () => setConfirming(false),
    });

  return (
    <Page title="Your account" docTitle="Account" subtitle={`Member since ${formatDate(account.createdAt)}`}>
      <Link to={`/users/${account.id}`}>View your public profile</Link>

      {errors.root?.server && <ErrorMessage message={errors.root.server.message ?? 'Update failed.'} />}
      <Card className={styles.card}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <TextField label="Name" autoComplete="name" error={errors.name?.message} {...register('name')} />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            hint="Only you can see your email."
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </form>
      </Card>

      <section className={styles.danger} aria-labelledby="danger-zone">
        <h2 id="danger-zone">Danger zone</h2>
        <p>Deleting your account also deletes every blog you’ve written.</p>
        {deleteAccount.error && (
          <ErrorMessage message={errorMessage(deleteAccount.error)} onDismiss={() => deleteAccount.reset()} />
        )}
        <Button variant="danger" onClick={() => setConfirming(true)}>
          Delete your account
        </Button>
      </section>

      <ConfirmDialog
        open={confirming}
        title="Delete your account?"
        message={<p>Your account and all of your blogs will be permanently deleted. This can’t be undone.</p>}
        confirmLabel="Delete my account"
        pending={deleteAccount.isPending}
        onConfirm={handleDelete}
        onCancel={() => setConfirming(false)}
      />
    </Page>
  );
}
