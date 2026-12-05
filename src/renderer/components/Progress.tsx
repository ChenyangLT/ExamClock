import { withAlpha } from '@shared/color';

interface ProgressProps {
  ratio: number;
  color: string;
  compact?: boolean;
}

export function Progress({ ratio, color, compact }: ProgressProps) {
  const width = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className={'progress' + (compact ? ' progress-compact' : '')}>
      <div
        className="progress-fill"
        style={{
          width: width.toFixed(3) + '%',
          background: 'linear-gradient(90deg, ' + withAlpha(color, 0.55) + ', ' + color + ')',
          boxShadow: '0 0 22px ' + withAlpha(color, 0.45) + ', 0 0 6px ' + withAlpha(color, 0.65),
        }}
      >
        {!compact ? <span className="progress-cap" style={{ background: color }} /> : null}
      </div>
    </div>
  );
}
