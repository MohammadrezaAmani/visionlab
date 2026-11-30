import { Progress } from '@/template/shadcn/progress';
import type { CSSProperties } from 'react';
export function ProgressBar({
  value,
  max = 100,
  className,
  style,
}: {
  value: number;
  max?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Progress
      value={max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0}
      className={className}
      style={style}
      aria-valuetext={`${value} / ${max}`}
    />
  );
}
