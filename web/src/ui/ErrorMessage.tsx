import { Button } from './Button';
import styles from './ErrorMessage.module.scss';

type Props = {
  message: string;
  onRetry?: (() => void) | undefined;
  onDismiss?: (() => void) | undefined;
};

export function ErrorMessage({ message, onRetry, onDismiss }: Props) {
  return (
    <div className={styles.error} role="alert">
      <p>{message}</p>
      {(onRetry || onDismiss) && (
        <div className={styles.actions}>
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
          {onDismiss && (
            <Button variant="danger" onClick={onDismiss}>
              Dismiss
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
