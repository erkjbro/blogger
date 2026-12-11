import clsx from 'clsx';
import type { ReactNode } from 'react';

import styles from './Page.module.scss';

type Props = {
  /** Visible heading; also used for the browser tab unless `docTitle` is set. */
  title?: string;
  docTitle?: string;
  accent?: 'primary' | 'secondary';
  subtitle?: ReactNode;
  children?: ReactNode;
  className?: string;
};

/** Standard page shell: tab title, underlined heading, centered column. */
export function Page({ title, docTitle, accent = 'primary', subtitle, children, className }: Props) {
  const tab = docTitle ?? title;
  return (
    <section className={clsx(styles.page, className)}>
      {/* React 19 hoists <title> into <head>. */}
      <title>{tab ? `${tab} | VOB` : 'Verbose Octo Blog'}</title>
      {title && <h1 className={clsx(styles.heading, styles[accent])}>{title}</h1>}
      {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
      {children}
    </section>
  );
}
