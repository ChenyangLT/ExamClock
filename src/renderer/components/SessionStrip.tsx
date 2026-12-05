import type { ExamTiming } from '@shared/exam';
import { elapsedRatio, remainingRatio } from '@shared/exam';
import { formatClockDuration, formatDurationShort, formatMonthDayWeek, formatTimeOfDay } from '@shared/format';
import { progressColor } from '@shared/color';
import { Progress } from './Progress';

interface SessionStripProps {
  focus: ExamTiming | null;
  now: number;
  thresholds: number[];
  onOpenSettings: () => void;
}

export function SessionStrip({ focus, now, thresholds, onOpenSettings }: SessionStripProps) {
  if (!focus) {
    return (
      <div className="session session-idle">
        <div className="session-idle-line">
          <span className="session-tag">暂无考试</span>
          <button className="text-button" type="button" onClick={onOpenSettings}>
            在设置中添加考试安排
          </button>
        </div>
      </div>
    );
  }

  if (focus.status === 'ongoing') {
    const remaining = remainingRatio(focus, now);
    const color = progressColor(remaining, thresholds);
    const percent = Math.round(remaining * 100);
    return (
      <div className="session session-ongoing">
        <div className="session-head">
          <span className="session-tag">
            <span className="live-dot" style={{ background: color, boxShadow: '0 0 12px ' + color }} />
            正在考试
          </span>
          <span className="session-name">{focus.exam.name || '未命名考试'}</span>
          <span className="session-remain">
            <strong>{formatClockDuration(focus.endMs - now)}</strong>
            <em>剩余</em>
          </span>
        </div>
        <Progress ratio={elapsedRatio(focus, now)} color={color} />
        <div className="session-foot">
          <span>
            {formatTimeOfDay(focus.startMs)} — {formatTimeOfDay(focus.endMs)}
          </span>
          <span>已进行 {Math.round(elapsedRatio(focus, now) * 100)}% · 剩余 {percent}%</span>
        </div>
      </div>
    );
  }

  if (focus.status === 'upcoming') {
    return (
      <div className="session session-upcoming">
        <div className="session-head">
          <span className="session-tag muted">下一场</span>
          <span className="session-name">{focus.exam.name || '未命名考试'}</span>
          <span className="session-next-time">
            {formatMonthDayWeek(focus.startMs)} · {formatTimeOfDay(focus.startMs)}
          </span>
        </div>
        <div className="session-countdown">
          <span>还有</span>
          <strong>{formatDurationShort(focus.startMs - now)}</strong>
        </div>
      </div>
    );
  }

  return (
    <div className="session session-idle">
      <div className="session-idle-line">
        <span className="session-tag">今日考试已结束</span>
        <button className="text-button" type="button" onClick={onOpenSettings}>
          添加下一场
        </button>
      </div>
    </div>
  );
}
