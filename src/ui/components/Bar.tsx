interface BarProps {
  value: number;
  max: number;
  tone?: 'progress' | 'hp' | 'exp';
  size?: 'md' | 'lg';
  /** Accessible name; omit for purely decorative bars that sit next to the same numbers in text. */
  label?: string;
}

export function Bar({ value, max, tone = 'progress', size = 'md', label }: BarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const className = `bar${tone === 'hp' ? ' bar-hp' : tone === 'exp' ? ' bar-exp' : ''}${size === 'lg' ? ' bar-lg' : ''}`;
  const a11y = label
    ? {
        role: 'progressbar' as const,
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': max,
        'aria-valuenow': Math.round(value),
      }
    : { 'aria-hidden': true as const };
  return (
    <div className={className} {...a11y}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
