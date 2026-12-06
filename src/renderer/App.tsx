import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { AppConfig, AppInfo, TimeState } from '@shared/types';
import { allTimings, focusTiming, remainingRatio } from '@shared/exam';
import { GITHUB_REPO, GITHUB_USER } from '@shared/defaults';
import { formatDateCN } from '@shared/format';
import { Background } from './components/Background';
import { Clock } from './components/Clock';
import { ExamPanel } from './components/ExamPanel';
import { SessionStrip } from './components/SessionStrip';
import { SettingsPanel } from './components/SettingsPanel';
import { UpcomingMini } from './components/UpcomingMini';
import { desktopApi } from './lib/api';
import { createDemoConfig } from './lib/demo';
import { FONT_STACKS } from './lib/fonts';
import { playDing, unlockAudio } from './lib/sound';
import { useNow } from './lib/useNow';
import { speak, warmUpVoices } from './lib/voice';

interface ToastState {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warn';
}

const FALLBACK_TIME: TimeState = {
  offsetMs: 0,
  syncedAt: 0,
  source: 'local',
  server: '',
  error: '',
  syncing: false,
};

function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  return (
    <div className={'toast tone-' + toast.tone} role="status" key={toast.id}>
      {toast.text}
    </div>
  );
}

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [time, setTime] = useState<TimeState>(FALLBACK_TIME);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [webMenu, setWebMenu] = useState<{ x: number; y: number } | null>(null);
  const [demo, setDemo] = useState(false);
  const [flashUntil, setFlashUntil] = useState(0);
  const now = useNow(250);
  const [clockWidth, setClockWidth] = useState(0);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const firedRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    let alive = true;
    if (desktopApi) {
      void desktopApi.getConfig().then((value) => { if (alive) setConfig(value); });
      void desktopApi.getInfo().then((value) => { if (alive) setInfo(value); });
      void desktopApi.getTimeState().then((value) => { if (alive) setTime(value); });
      const offTime = desktopApi.onTimeState((value) => setTime(value));
      const offConfig = desktopApi.onConfigChange((value) => setConfig(value));
      const offCommand = desktopApi.onCommand((command) => {
        if (command === 'settings') setSettingsOpen(true);
      });
      return () => {
        alive = false;
        offTime();
        offConfig();
        offCommand();
      };
    }
    setDemo(true);
    setConfig(createDemoConfig());
    setTime({ ...FALLBACK_TIME, syncedAt: Date.now(), server: '本机时钟' });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    warmUpVoices();
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsOpen(false);
        setWebMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentMs = now + time.offsetMs;
  const flashing = currentMs < flashUntil;
  const exams = config ? config.exams : [];
  const thresholds = config ? config.reminder.thresholds : [80, 60, 20];

  const timings = useMemo(() => allTimings(exams, currentMs), [exams, currentMs]);
  const focus = useMemo(() => focusTiming(timings, currentMs), [timings, currentMs]);

  useEffect(() => {
    const previous = lastTickRef.current;
    lastTickRef.current = currentMs;
    if (!config || !config.reminder.enabled || previous === null) return;
    if (currentMs - previous > 6000) return;
    const reminder = config.reminder;
    const trigger = (key: string, message: string) => {
      if (firedRef.current.has(key)) return;
      firedRef.current.add(key);
      playDing(reminder.volume, reminder.soundPath);
      showToast(message, 'warn');
      if (reminder.flashEnabled) setFlashUntil(currentMs + 8000);
      if (reminder.voiceEnabled) {
        speak({ text: message.replace(' · ', '，'), voiceName: reminder.voiceName, volume: reminder.volume });
      }
    };
    for (const timing of timings) {
      if (timing.status === 'ongoing') {
        const before = remainingRatio(timing, previous) * 100;
        const after = remainingRatio(timing, currentMs) * 100;
        if (after > before) continue;
        for (const raw of reminder.thresholds) {
          const threshold = Number(raw);
          if (!Number.isFinite(threshold) || threshold <= 0 || threshold >= 100) continue;
          if (!(before > threshold && after <= threshold)) continue;
          trigger(
            timing.exam.id + '|percent|' + timing.exam.date + '|' + threshold,
            (timing.exam.name || '考试') + ' · 剩余 ' + threshold + '%',
          );
        }
      }
      if (timing.status === 'upcoming') {
        const beforeMin = (timing.startMs - previous) / 60000;
        const afterMin = (timing.startMs - currentMs) / 60000;
        if (afterMin > beforeMin) continue;
        for (const raw of reminder.cueMinutes) {
          const minutes = Number(raw);
          if (!Number.isFinite(minutes) || minutes <= 0) continue;
          if (!(beforeMin > minutes && afterMin <= minutes)) continue;
          trigger(
            timing.exam.id + '|cue|' + timing.exam.date + '|' + minutes,
            (timing.exam.name || '考试') + ' · ' + minutes + ' 分钟后开考',
          );
        }
      }
    }
  }, [currentMs, config, timings, showToast]);

  useEffect(() => {
    const el = clockRef.current;
    if (!el) return;
    const update = () => setClockWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [config]);

  const openSettings = useCallback(() => setSettingsOpen(true), []);

  const handleTogglePanel = useCallback(() => {
    setConfig((previous) => {
      if (!previous) return previous;
      const next: AppConfig = {
        ...previous,
        display: { ...previous.display, panelCollapsed: !previous.display.panelCollapsed },
      };
      if (desktopApi) {
        desktopApi.saveConfig(next).then(setConfig).catch(() => {});
      }
      return next;
    });
  }, []);

  const openUrl = useCallback((url: string) => {
    if (desktopApi) desktopApi.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  }, []);

  const handleSave = useCallback(
    (next: AppConfig) => {
      if (desktopApi) {
        desktopApi
          .saveConfig(next)
          .then((saved) => {
            setConfig(saved);
            setSettingsOpen(false);
            showToast('设置已保存', 'success');
          })
          .catch((reason) => showToast('保存失败：' + String(reason), 'warn'));
        return;
      }
      setConfig(next);
      setSettingsOpen(false);
      showToast('设置已保存（演示模式仅保存在本次页面）', 'success');
    },
    [showToast],
  );

  const handleSync = useCallback(() => {
    if (!desktopApi) {
      showToast('网页演示模式使用设备时间', 'info');
      return;
    }
    desktopApi
      .syncTime()
      .then((value) => {
        setTime(value);
        showToast(value.error ? '校时失败，仍使用本机时间' : '校时完成', value.error ? 'warn' : 'success');
      })
      .catch((reason) => showToast('校时失败：' + String(reason), 'warn'));
  }, [showToast]);

  const handleMinimize = useCallback(() => {
    if (desktopApi) desktopApi.minimize();
    else showToast('网页版是演示页面，Windows 桌面版支持一键最小化');
  }, [showToast]);

  const handleContextMenu = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      if (desktopApi) desktopApi.showMenu();
      else setWebMenu({ x: event.clientX, y: event.clientY });
    },
    [],
  );

  if (!config) {
    return (
      <div className="app app-boot">
        <div className="boot-mark">
          <span>考试时钟</span>
          <em>ExamClock</em>
        </div>
      </div>
    );
  }

  const animations = config.display.animations;
  const scale = config.display.scale || 1;
  const fontStack = FONT_STACKS[config.display.fontFamily] || FONT_STACKS.inter;
  const themeStyle = {
    '--ui-font': fontStack,
    '--clock-weight': String(config.display.clockWeight || 200),
    '--fs-clock': String(config.display.clockSize || 1),
    '--fs-exam-name': String(config.display.examNameSize || 1),
    '--fs-exam-meta': String(config.display.examMetaSize || 1),
    '--fs-ui': String(config.display.uiSize || 1),
    '--fs-date': String(config.display.dateSize || 1.2),
  } as CSSProperties;
  const zoomStyle: CSSProperties = {
    width: 100 / scale + '%',
    height: 100 / scale + '%',
    transform: 'scale(' + scale + ')',
  };
  const slide =
    focus && focus.exam.slide && focus.exam.slide > 0
      ? focus.exam.slide
      : config.display.background.pptSlideDefault;
  const releasesUrl = 'https://github.com/' + GITHUB_USER + '/' + GITHUB_REPO + '/releases/latest';

  return (
    <div
      className={
        'app' +
        (animations ? '' : ' no-motion') +
        (demo ? ' is-demo' : '') +
        (flashing ? ' is-flashing' : '') +
        (config.display.panelCollapsed ? ' is-collapsed' : '')
      }
      style={themeStyle}
      onContextMenu={handleContextMenu}
    >
      <Background settings={config.display.background} slide={slide} animations={animations} />

      <div className="zoom" style={zoomStyle}>
        <div className={'stage' + (config.display.panelCollapsed ? ' is-solo' : '')}>
          <main className="primary">
            <div className="eyebrow">EXAM CLOCK</div>
            <div className="date-line">{formatDateCN(currentMs)}</div>
            <div className={'clock-shell' + (flashing ? ' is-flashing' : '')}>
              <Clock date={new Date(currentMs)} animations={animations} clockRef={clockRef} />
            </div>
            <div
              className="under-clock"
              style={clockWidth ? ({ '--clock-w': clockWidth + 'px' } as CSSProperties) : undefined}
            >
              <SessionStrip focus={focus} now={currentMs} thresholds={thresholds} onOpenSettings={openSettings} />
              {config.display.panelCollapsed ? (
                <UpcomingMini timings={timings} now={currentMs} onExpand={handleTogglePanel} />
              ) : null}
            </div>
          </main>

          {config.display.panelCollapsed ? null : (
            <ExamPanel
              timings={timings}
              now={currentMs}
              thresholds={thresholds}
              time={time}
              demo={demo}
              flashing={flashing}
              onOpenSettings={openSettings}
              onCollapse={handleTogglePanel}
            />
          )}
        </div>
      </div>

      <button className="corner-hit corner-left" type="button" onClick={handleMinimize} aria-label="最小化">
        <span className="corner-line" />
        <span className="corner-text">最小化</span>
      </button>
      <button className="corner-hit corner-right" type="button" onClick={handleMinimize} aria-label="最小化">
        <span className="corner-line" />
        <span className="corner-text">最小化</span>
      </button>

      <footer className="author">
        {config.display.showAuthor ? (
          <>
            <button className="author-link" type="button" onClick={() => openUrl('https://github.com/' + GITHUB_USER)}>
              @{GITHUB_USER}
            </button>
            <span className="author-sep">·</span>
            <span className="author-app">ExamClock</span>
          </>
        ) : (
          <span className="author-app">ExamClock</span>
        )}
        {demo ? (
          <>
            <span className="author-sep">·</span>
            <button className="author-link demo-link" type="button" onClick={() => openUrl(releasesUrl)}>
              下载 Windows 版
            </button>
          </>
        ) : null}
        <button className={'author-gear' + (config.display.showAuthor ? '' : ' is-alone')} type="button" onClick={openSettings} aria-label="设置">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <path d="M4 7h9M18 7h2M4 17h2M10 17h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            <circle cx="15.5" cy="7" r="2.3" stroke="currentColor" strokeWidth="1.6" fill="none" />
            <circle cx="8.5" cy="17" r="2.3" stroke="currentColor" strokeWidth="1.6" fill="none" />
          </svg>
        </button>
      </footer>

      <SettingsPanel
        open={settingsOpen}
        config={config}
        info={info}
        time={time}
        demo={demo}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSave}
        onToast={showToast}
        onSync={handleSync}
      />

      <Toast toast={toast} />

      {webMenu ? (
        <div
          className="context-backdrop"
          onMouseDown={() => setWebMenu(null)}
          onContextMenu={(event) => {
            event.preventDefault();
            setWebMenu(null);
          }}
        >
          <div
            className="context-menu"
            style={{ left: Math.min(webMenu.x, window.innerWidth - 200), top: Math.min(webMenu.y, window.innerHeight - 160) }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setWebMenu(null);
                setSettingsOpen(true);
              }}
            >
              设置
            </button>
            <button
              type="button"
              onClick={() => {
                setWebMenu(null);
                openUrl('https://github.com/' + GITHUB_USER + '/' + GITHUB_REPO);
              }}
            >
              打开 GitHub
            </button>
            <button type="button" onClick={() => { setWebMenu(null); handleMinimize(); }}>
              最小化
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
