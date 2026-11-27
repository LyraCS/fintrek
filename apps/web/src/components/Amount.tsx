import { amountPresentation, formatIDR, type AmountKind } from '@fintrack/shared/money';

type Props = {
  value: bigint;
  kind: AmountKind;
  className?: string;
};

export function Amount({ value, kind, className = '' }: Props) {
  const { sign, label } = amountPresentation(kind);

  return (
    <span className={`flex flex-col items-end gap-1 text-right tabular-nums ${className}`}>
      <span className="text-xl font-semibold text-ink">{`${sign} ${formatIDR(value)}`}</span>
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
    </span>
  );
}
