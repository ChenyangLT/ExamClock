import type { Ref } from 'react';
import { pad2 } from '@shared/format';

interface ClockProps {
  date: Date;
  animations: boolean;
  clockRef?: Ref<HTMLDivElement>;
}

export function Clock({ date, animations, clockRef }: ClockProps) {
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());

  return (
    <div className={'clock' + (animations ? ' clock-live' : '')} aria-label="当前时间" ref={clockRef}>
      <span className="clock-static">{hours}</span>
      <span className="clock-colon">:</span>
      <span className="clock-static">{minutes}</span>
      <span className="clock-colon">:</span>
      <span className="clock-seconds">
        {seconds.split('').map((char, index) => (
          <span className={animations ? 'clock-digit tick' : 'clock-digit'} key={seconds + '-' + index}>
            {char}
          </span>
        ))}
      </span>
    </div>
  );
}
