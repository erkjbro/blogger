import styles from './Loader.module.scss';

export function Loader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className={styles.wrapper} role="status">
      <div className={styles.spinner} aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </div>
  );
}
