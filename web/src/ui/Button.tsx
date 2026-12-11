import clsx from 'clsx';
import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';

import styles from './Button.module.scss';

type Variant = 'primary' | 'inverse' | 'danger';

type Common = { variant?: Variant; className?: string; children: ReactNode };

type ButtonProps = Common & ComponentProps<'button'> & { to?: never; href?: never };
type LinkProps = Common & Omit<ComponentProps<typeof Link>, 'className'> & { to: string; href?: never };
type AnchorProps = Common & ComponentProps<'a'> & { href: string; to?: never };

/** A button, or something that looks like one: pass `to` for an in-app link, `href` for an external one. */
export function Button(props: ButtonProps | LinkProps | AnchorProps) {
  const { variant = 'primary', className, ...rest } = props;
  const classes = clsx(styles.button, styles[variant], className);

  if ('to' in rest && rest.to !== undefined) {
    return <Link {...(rest as Omit<LinkProps, keyof Common>)} className={classes} />;
  }
  if ('href' in rest && rest.href !== undefined) {
    const { target = '_blank', rel = 'noopener noreferrer', ...anchor } = rest as Omit<AnchorProps, keyof Common>;
    return <a {...anchor} target={target} rel={rel} className={classes} />;
  }
  const { type = 'button', ...button } = rest as Omit<ButtonProps, keyof Common>;
  return <button {...button} type={type} className={classes} />;
}
