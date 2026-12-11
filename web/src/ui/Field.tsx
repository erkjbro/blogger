import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';

import styles from './Field.module.scss';

type FieldShellProps = { label: string; error?: string | undefined; hint?: ReactNode; id: string; children: ReactNode };

function FieldShell({ label, error, hint, id, children }: FieldShellProps) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children}
      {hint && !error && <p className={styles.hint}>{hint}</p>}
      {error && (
        <p id={`${id}-error`} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = ComponentProps<'input'> & { label: string; error?: string | undefined; hint?: ReactNode };

/** Labeled input with an accessible error message. Spread react-hook-form's register() into it. */
export function TextField({ label, error, hint, id, ...input }: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell label={label} error={error} hint={hint} id={fieldId}>
      <input
        {...input}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
      />
    </FieldShell>
  );
}

type TextAreaFieldProps = ComponentProps<'textarea'> & { label: string; error?: string | undefined; hint?: ReactNode };

export function TextAreaField({ label, error, hint, id, ...textarea }: TextAreaFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell label={label} error={error} hint={hint} id={fieldId}>
      <textarea
        {...textarea}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
      />
    </FieldShell>
  );
}
