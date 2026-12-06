import type { CSSProperties } from 'react';
import type { ExamTiming } from '@shared/exam';
import { dayKeyOf, elapsedRatio, remainingRatio } from '@shared/exam';
import type { TimeState } from '@shared/types';
import { formatClockDuration, formatDurationShort, formatMonthDayWeek, formatTimeOfDay } from '@shared/format';
import { progressColor } from '@shared/color';
import { Progress } from './Progress';
import { SyncBadge } from './SyncBadge';

interface ExamPanelProps {
  timings: ExamTiming[];
  now: number;
  thresholds: number[];
  time: TimeState;
  demo: boolean;
  flashing: boolean;
  onOpenSettings: () => void;
  onCollapse: () => void;
}

interface DayGroup {
  dayKey: string;
  items: ExamTiming[];
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayLabel(dayKey: string, now: number): { label: string; date: string } {
  const target = new Date(dayKey + 'T00:00:00').getTime();
  const diff = Math.round((startOfDay(target) - startOfDay(now)) / 86400000);
  const date = formatMonthDayWeek(target);
  if (diff === 0) return { label: '今天', date };
  if (diff === 1) return { label: '明天', date };
  if (diff === 2) return { label: '后天', date };
  return { label: date, date: '' };
}

function groupByDay(timings: ExamTiming[], now: number): DayGroup[] {
  const today = dayKeyOf(now);
  const groups: DayGroup[] = [];
  for (const timing of timings) {
    if (timing.dayKey < today) continue;
    const last = groups[groups.length - 1];
    if (last && last.dayKey === timing.dayKey) {
      last.items.push(timing);
    } else {
      groups.push({ dayKey: timing.dayKey, items: [timing] });
    }
  }
  return groups;
}

function statusLine(timing: ExamTiming, now: number, thresholds: number[]): { text: string; color: string } {
  if (timing.status === 'ongoing') {
    const remaining = remainingRatio(timing, now);
    return {
      text: '进行中 · 剩余 ' + formatClockDuration(timing.endMs - now),
      color: progressColor(remaining, thresholds),
    };
  }
  if (timing.status === 'upcoming') {
    return { text: '还有 ' + formatDurationShort(timing.startMs - now) + ' 开考', color: '' };
  }
  return { text: '已结束', color: '' };
}

export function ExamPanel({ timings, now, thresholds, time, demo, flashing, onOpenSettings, onCollapse }: ExamPanelProps) {
  const groups = groupByDay(timings, now);
  const total = timings.filter((item) => item.status !== 'finished' || item.dayKey === dayKeyOf(now)).length;

  return (
    <aside className="panel">
      <header className="panel-head">
        <div>
          <div className="panel-kicker">考试安排</div>
          <div className="panel-title">
            {groups.length > 0 ? '近期 ' + total + ' 场' : '还没有安排'}
          </div>
        </div>
        <div className="panel-actions">
          <button className="panel-action panel-collapse" type="button" onClick={onCollapse} aria-label="收起考试列表" title="收起列表">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </button>
          <button className="panel-action" type="button" onClick={onOpenSettings} aria-label="添加考试">
            <span className="panel-action-icon" />
          </button>
        </div>
      </header>

      <div className="panel-scroll">
        {groups.length === 0 ? (
          <div className="panel-empty">
            <p>在设置里添加几场考试，这里会按日期排好。</p>
            <button className="ghost-button" type="button" onClick={onOpenSettings}>
              添加考试
            </button>
          </div>
        ) : (
          groups.map((group) => {
            const heading = dayLabel(group.dayKey, now);
            return (
              <section className="day-group" key={group.dayKey}>
                <div className="day-head">
                  <span className="day-label">{heading.label}</span>
                  {heading.date ? <span className="day-date">{heading.date}</span> : null}
                </div>
                {group.items.map((timing) => {
                  const isOngoing = timing.status === 'ongoing';
                  const status = statusLine(timing, now, thresholds);
                  const name = timing.exam.name || '未命名考试';
                  return (
                    <article
                      className={
                        'exam' +
                        (isOngoing ? ' is-ongoing' : '') +
                        (isOngoing && flashing ? ' is-flashing' : '') +
                        (timing.status === 'finished' ? ' is-finished' : '')
                      }
                      key={timing.exam.id}
                      style={isOngoing ? ({ '--ongoing': status.color } as unknown as CSSProperties) : undefined}
                    >
                      <div className="exam-clock">
                        <span className="exam-start">{formatTimeOfDay(timing.startMs)}</span>
                        <span className="exam-end">{formatTimeOfDay(timing.endMs)}</span>
                      </div>
                      <div className="exam-body">
                        <div className="exam-name">{name}</div>
                        <div className="exam-status" style={status.color ? { color: status.color } : undefined}>
                          {status.text}
                        </div>
                        {isOngoing ? (
                          <div className="exam-progress">
                            <Progress compact ratio={elapsedRatio(timing, now)} color={status.color} />
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })
        )}
      </div>

      <footer className="panel-foot">
        <SyncBadge time={time} demo={demo} />
      </footer>
    </aside>
  );
}
