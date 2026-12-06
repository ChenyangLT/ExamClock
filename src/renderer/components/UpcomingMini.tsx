import type { ExamTiming } from '@shared/exam';
import { formatDurationShort, formatTimeOfDay } from '@shared/format';

interface UpcomingMiniProps {
  timings: ExamTiming[];
  now: number;
  onExpand: () => void;
}

export function UpcomingMini({ timings, now, onExpand }: UpcomingMiniProps) {
  const upcoming = timings
    .filter((timing) => timing.status === 'upcoming')
    .sort((a, b) => a.startMs - b.startMs)
    .slice(0, 2);

  if (upcoming.length === 0) return null;

  return (
    <div className="upcoming-mini">
      <div className="upcoming-mini-head">
        <span>接下来</span>
        <button className="text-button upcoming-mini-expand" type="button" onClick={onExpand}>
          展开安排
        </button>
      </div>
      <div className="upcoming-mini-list">
        {upcoming.map((timing) => (
          <button className="upcoming-mini-row" type="button" key={timing.exam.id} onClick={onExpand}>
            <span className="upcoming-mini-name">{timing.exam.name || '未命名考试'}</span>
            <span className="upcoming-mini-time">
              {formatTimeOfDay(timing.startMs)} — {formatTimeOfDay(timing.endMs)}
            </span>
            <span className="upcoming-mini-count">还有 {formatDurationShort(timing.startMs - now)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
