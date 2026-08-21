import { forwardRef, type ButtonHTMLAttributes, type AnchorHTMLAttributes, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

type Variant = 'default' | 'primary' | 'amber' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const variantClass: Record<Variant, string> = {
  default: '',
  primary: 'btn-primary',
  amber: 'btn-amber',
  danger: 'btn-danger',
};

const sizeClass: Record<Size, string> = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  bracketed?: boolean;
  children: ReactNode;
};

/** Terminal button — text in brackets `[ LABEL ]` by default, inverted video on hover. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'md', bracketed = true, children, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cn('btn', variantClass[variant], sizeClass[size], className)} {...rest}>
      {bracketed ? <span className="text-fg/60">[</span> : null}
      <span>{children}</span>
      {bracketed ? <span className="text-fg/60">]</span> : null}
    </button>
  );
});

type ButtonLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

/** Same visual language as Button, rendered as a Next.js Link. */
export function ButtonLink({ href, variant = 'default', size = 'md', children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={cn('btn', variantClass[variant], sizeClass[size], className)}
      {...(rest as object)}
    >
      <span className="text-fg/60">[</span>
      <span>{children}</span>
      <span className="text-fg/60">]</span>
    </Link>
  );
}
