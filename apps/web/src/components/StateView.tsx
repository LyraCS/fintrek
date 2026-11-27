import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from './Button.js';

type Props = {
  variant: 'loading' | 'error' | 'empty';
  title: string;
  description?: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
  children?: ReactNode;
};

export function StateView({
  variant,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  children,
}: Props) {
  if (variant === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-40 animate-pulse rounded bg-line" aria-hidden="true" />
          <div className="h-5 w-24 animate-pulse rounded bg-line" aria-hidden="true" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
          <div className="h-16 animate-pulse rounded-lg bg-canvas" />
          <div className="h-16 animate-pulse rounded-lg bg-canvas" />
          <div className="h-16 animate-pulse rounded-lg bg-canvas" />
        </div>
        <div className="h-24 animate-pulse rounded-lg bg-canvas" aria-hidden="true" />
        <p className="text-sm text-muted">{title}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface p-8 text-center">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="max-w-prose text-sm text-muted">{description}</p>}
      {children}
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-5 text-sm font-medium text-ink transition hover:bg-canvas"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && (
        <Button variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
