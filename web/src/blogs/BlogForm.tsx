import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { applyServerErrors } from '../lib/forms';
import { blogSchema, type BlogValues } from '../lib/validation';
import { Button, Card, ErrorMessage, TextAreaField, TextField } from '../ui';
import styles from './BlogForm.module.scss';

type Props = {
  defaultValues?: BlogValues;
  submitLabel: string;
  /** Throw to keep the user on the form; errors are shown in place. */
  onSubmit: (values: BlogValues) => Promise<unknown>;
  cancelTo: string;
};

export function BlogForm({ defaultValues = { title: '', content: '' }, submitLabel, onSubmit, cancelTo }: Props) {
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(blogSchema), defaultValues });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (err) {
      applyServerErrors(err, setError, ['title', 'content']);
    }
  });

  return (
    <>
      {errors.root?.server && (
        <ErrorMessage
          message={errors.root.server.message ?? 'Saving failed.'}
          onDismiss={() => clearErrors('root.server')}
        />
      )}
      <Card>
        <form className={styles.form} onSubmit={submit} noValidate>
          <TextField label="Title" placeholder="Title your blog…" error={errors.title?.message} {...register('title')} />
          <TextAreaField
            label="Content"
            placeholder="Start writing your blog…"
            rows={14}
            error={errors.content?.message}
            {...register('content')}
          />
          <div className={styles.actions}>
            <Button variant="inverse" to={cancelTo}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : submitLabel}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
