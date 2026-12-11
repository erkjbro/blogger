import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { ApiError, errorMessage } from '../api/client';

/**
 * Puts a failed submission's errors on the form: per-field messages from a
 * 409/422 go under their inputs, anything else becomes the form-level error.
 */
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fieldNames: readonly Path<T>[],
) {
  if (err instanceof ApiError) {
    let placed = false;
    for (const [field, problem] of Object.entries(err.fields)) {
      if ((fieldNames as readonly string[]).includes(field)) {
        setError(field as Path<T>, { type: 'server', message: `${capitalize(field)} ${problem}` });
        placed = true;
      }
    }
    if (placed) return;
  }
  setError('root.server', { type: 'server', message: errorMessage(err) });
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
