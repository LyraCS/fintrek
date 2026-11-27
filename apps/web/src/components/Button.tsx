import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  children: ReactNode;
};

export function Button({
  variant = 'primary',
  loading = false,
  className = '',
  children,
  disabled,
  ...rest
}: Props) {
  const base =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-5 py-3 text-sm font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50';
  const tone =
    variant === 'primary'
      ? 'bg-accent text-white hover:bg-accent-strong'
      : 'border border-line bg-surface text-ink hover:bg-canvas';

  return (
    <button {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={`${base} ${tone} ${className}`}>
      {loading && (
        <span
          aria-hidden="true"
          className="mr-2 inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
}
