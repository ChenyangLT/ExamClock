import type { TimeState } from '@shared/types';
import { formatOffset, formatSyncTime } from '@shared/format';

interface SyncBadgeProps {
  time: TimeState;
  demo: boolean;
}

export function SyncBadge({ time, demo }: SyncBadgeProps) {
  let tone = 'ok';
  let label = '本机时钟';
  let detail = '时间来自设备';

  if (demo) {
    label = '演示模式';
    detail = '时间来自你的设备，桌面版会自动联网对时';
    tone = 'demo';
  } else if (time.syncing) {
    label = '正在校时';
    detail = '正在向授时服务器请求时间';
    tone = 'busy';
  } else if (time.source === 'ntp' || time.source === 'http') {
    label = time.source === 'ntp' ? 'NTP 对时' : 'HTTP 对时';
    detail = (time.server ? time.server + ' · ' : '') + '同步于 ' + formatSyncTime(time.syncedAt) + ' · 偏差 ' + formatOffset(time.offsetMs);
    tone = 'ok';
  } else if (time.error) {
    label = '本机时钟';
    detail = time.error;
    tone = 'warn';
  }

  return (
    <div className="sync-badge" title={detail}>
      <span className={'sync-dot tone-' + tone} />
      <span className="sync-label">{label}</span>
      <span className="sync-detail">{detail}</span>
    </div>
  );
}
