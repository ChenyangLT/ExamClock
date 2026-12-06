import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig, AppInfo, BackgroundMode, ClockWeight, ExamEntry, PptProgress, TimeState } from '@shared/types';
import { createDefaultConfig, cloneConfig, emptyExam, GITHUB_REPO, GITHUB_USER } from '@shared/defaults';
import { dayKeyOf, parseDateTime } from '@shared/exam';
import { clamp } from '@shared/format';
import { desktopApi } from '../lib/api';
import { FONT_OPTIONS, WEIGHT_OPTIONS } from '../lib/fonts';
import { playDing, unlockAudio } from '../lib/sound';
import { listVoices, speak } from '../lib/voice';

type TabId = 'exams' | 'display' | 'reminder' | 'time' | 'about';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'exams', label: '考试' },
  { id: 'display', label: '外观' },
  { id: 'reminder', label: '提醒' },
  { id: 'time', label: '校时' },
  { id: 'about', label: '关于' },
];

interface SettingsPanelProps {
  open: boolean;
  config: AppConfig;
  info: AppInfo | null;
  time: TimeState;
  demo: boolean;
  onClose: () => void;
  onSave: (config: AppConfig) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'warn') => void;
  onSync: () => void;
}

function Field({ label, hint, children, stacked }: { label: string; hint?: string; children: ReactNode; stacked?: boolean }) {
  return (
    <div className={'field' + (stacked ? ' field-stacked' : '')}>
      <div className="field-copy">
        <span className="field-label">{label}</span>
        {hint ? <span className="field-hint">{hint}</span> : null}
      </div>
      <div className="field-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={'toggle' + (checked ? ' is-on' : '')}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

function SliderField(props: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  const { label, hint, value, min, max, step, display, onChange } = props;
  return (
    <Field label={label} hint={hint}>
      <div className="slider-row">
        <input
          className="slider"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="slider-value">{display}</span>
      </div>
    </Field>
  );
}

function Segmented({ value, options, onChange }: { value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={'segment' + (value === option.value ? ' is-active' : '')}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <header className="settings-section-head">
        <h3>{title}</h3>
        {description ? <p>{description}</p> : null}
      </header>
      <div className="settings-section-body">{children}</div>
    </section>
  );
}

function formatStamp(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => (value < 10 ? '0' + value : String(value));
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function tomorrowKey(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return dayKeyOf(date.getTime());
}

function normalize(input: AppConfig): AppConfig {
  const next = cloneConfig(input);
  next.exams = next.exams
    .map((exam) => {
      const slide = exam.slide && exam.slide > 0 ? Math.round(exam.slide) : undefined;
      return { ...exam, name: exam.name.trim(), slide };
    })
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  next.display.scale = Math.round(clamp(next.display.scale, 0.75, 1.35) * 100) / 100;
  next.display.clockSize = Math.round(clamp(next.display.clockSize, 0.7, 1.6) * 100) / 100;
  next.display.examNameSize = Math.round(clamp(next.display.examNameSize, 0.7, 1.6) * 100) / 100;
  next.display.examMetaSize = Math.round(clamp(next.display.examMetaSize, 0.7, 1.6) * 100) / 100;
  next.display.uiSize = Math.round(clamp(next.display.uiSize, 0.7, 1.6) * 100) / 100;
  next.display.dateSize = Math.round(clamp(next.display.dateSize, 0.7, 1.6) * 100) / 100;
  next.reminder.volume = clamp(next.reminder.volume, 0, 1);
  next.reminder.cueMinutes = next.reminder.cueMinutes
    .map(Number)
    .filter((value) => Number.isFinite(value) && value >= 1 && value <= 180)
    .sort((a, b) => a - b)
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, 5);
  if (next.reminder.cueMinutes.length === 0) next.reminder.cueMinutes = [15, 5];
  next.reminder.thresholds = next.reminder.thresholds
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0 && value < 100)
    .sort((a, b) => b - a)
    .slice(0, 5);
  if (next.reminder.thresholds.length === 0) next.reminder.thresholds = [80, 60, 20];
  return next;
}

function validate(config: AppConfig): string | null {
  for (const exam of config.exams) {
    if (!exam.name) return '有一场考试还没有填写名称';
    const start = parseDateTime(exam.date, exam.start);
    const end = parseDateTime(exam.date, exam.end);
    if (start === null || end === null) return '考试「' + exam.name + '」的日期或时间不完整';
    if (end <= start) return '考试「' + exam.name + '」的结束时间需要晚于开始时间';
  }
  return null;
}

export function SettingsPanel({ open, config, info, time, demo, onClose, onSave, onToast, onSync }: SettingsPanelProps) {
  const [tab, setTab] = useState<TabId>('exams');
  const [draft, setDraft] = useState<AppConfig>(() => cloneConfig(config));
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [progress, setProgress] = useState<PptProgress | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(cloneConfig(config));
      setTab('exams');
      setError('');
      setExportError('');
      setProgress(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !desktopApi) return;
    return desktopApi.onPptProgress((next) => setProgress(next));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const read = () => setVoices(listVoices());
    read();
    const timer = window.setTimeout(read, 600);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const update = (mutate: (next: AppConfig) => void) => {
    setDraft((previous) => {
      const next = cloneConfig(previous);
      mutate(next);
      return next;
    });
  };

  const background = draft.display.background;

  const openUrl = (url: string) => {
    if (desktopApi) desktopApi.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  };

  const updateExam = (id: string, patch: Partial<ExamEntry>) => {
    update((next) => {
      const exam = next.exams.find((item) => item.id === id);
      if (exam) Object.assign(exam, patch);
    });
  };

  const addExam = () => {
    update((next) => {
      next.exams.push(emptyExam(tomorrowKey(), '09:00', '11:00'));
    });
    window.setTimeout(() => {
      const body = document.querySelector('.settings-body');
      if (body) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
    }, 30);
  };

  const removeExam = (id: string) => {
    update((next) => {
      next.exams = next.exams.filter((exam) => exam.id !== id);
    });
  };

  const pickImage = async () => {
    if (!desktopApi) {
      onToast('网页演示模式不能读取本机文件', 'warn');
      return;
    }
    const picked = await desktopApi.pickFile('image');
    if (!picked) return;
    update((next) => {
      next.display.background.imagePath = picked.path;
    });
  };

  const pickSound = async () => {
    if (!desktopApi) {
      onToast('网页演示模式不能读取本机文件', 'warn');
      return;
    }
    const picked = await desktopApi.pickFile('sound');
    if (!picked) return;
    update((next) => {
      next.reminder.soundPath = picked.path;
    });
  };

  const exportConfigFile = async () => {
    if (!desktopApi) {
      onToast('网页演示模式没有本地配置文件', 'warn');
      return;
    }
    try {
      const target = await desktopApi.exportConfig();
      if (target) onToast('配置已导出', 'success');
    } catch (reason) {
      onToast('导出失败：' + String(reason), 'warn');
    }
  };

  const importConfigFile = async () => {
    if (!desktopApi) {
      onToast('网页演示模式不能读取本地文件', 'warn');
      return;
    }
    try {
      const imported = await desktopApi.importConfig();
      if (!imported) return;
      setDraft(cloneConfig(imported));
      setError('');
      onToast('配置已导入，确认后点保存', 'success');
    } catch (reason) {
      onToast('导入失败：' + String(reason), 'warn');
    }
  };

  const runExport = async (path: string) => {
    if (!desktopApi || !path) return;
    setExporting(true);
    setExportError('');
    setProgress({ current: 0, total: 0, message: '正在启动 PowerPoint…' });
    try {
      const result = await desktopApi.exportPpt(path);
      const stamp = new Date().toISOString();
      setDraft((previous) => {
        const next = cloneConfig(previous);
        next.display.background.pptPath = path;
        next.display.background.pptSlides = result.slides;
        next.display.background.pptExportedAt = stamp;
        return next;
      });
      onToast('已导出 ' + result.count + ' 页幻灯片', 'success');
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setExporting(false);
      setProgress(null);
    }
  };

  const pickPpt = async () => {
    if (!desktopApi) {
      onToast('网页演示模式不能读取本机文件', 'warn');
      return;
    }
    const picked = await desktopApi.pickFile('ppt');
    if (!picked) return;
    update((next) => {
      next.display.background.pptPath = picked.path;
      next.display.background.pptSlides = [];
      next.display.background.pptExportedAt = '';
    });
    await runExport(picked.path);
  };

  const handleSave = () => {
    const normalized = normalize(draft);
    const problem = validate(normalized);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    onSave(normalized);
  };

  const examsSorted = draft.exams.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const sourceLabel = demo
    ? '演示模式'
    : time.source === 'ntp'
      ? 'NTP 网络时间'
      : time.source === 'http'
        ? 'HTTP 网络时间'
        : '本机时钟';

  return (
    <div className="settings-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="settings" role="dialog" aria-modal="true" aria-label="设置">
        <header className="settings-head">
          <div>
            <div className="settings-kicker">PREFERENCES</div>
            <h2>设置</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭设置">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <nav className="settings-tabs" aria-label="设置分类">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={'settings-tab' + (tab === item.id ? ' is-active' : '')}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="settings-body">
          {tab === 'exams' ? (
            <>
              <Section title="考试安排" description="按日期和时间排列。正在进行的考试会在列表里放大，并在左侧显示剩余时间。">
                {examsSorted.length === 0 ? (
                  <div className="settings-empty">还没有考试，点下面的按钮添加第一场。</div>
                ) : null}
                <div className="exam-editor-list">
                  {examsSorted.map((exam) => (
                    <div className="exam-editor" key={exam.id}>
                      <div className="exam-editor-top">
                        <input
                          className="input exam-name-input"
                          value={exam.name}
                          placeholder="考试名称，例如 高等数学（上）"
                          maxLength={40}
                          onChange={(event) => updateExam(exam.id, { name: event.target.value })}
                        />
                        <button className="icon-button danger" type="button" onClick={() => removeExam(exam.id)} aria-label="删除这场考试">
                          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                            <path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
                          </svg>
                        </button>
                      </div>
                      <div className="exam-editor-grid">
                        <label className="mini-field">
                          <span>日期</span>
                          <input className="input" type="date" value={exam.date} onChange={(event) => updateExam(exam.id, { date: event.target.value })} />
                        </label>
                        <label className="mini-field">
                          <span>开始</span>
                          <input className="input" type="time" value={exam.start} onChange={(event) => updateExam(exam.id, { start: event.target.value })} />
                        </label>
                        <label className="mini-field">
                          <span>结束</span>
                          <input className="input" type="time" value={exam.end} onChange={(event) => updateExam(exam.id, { end: event.target.value })} />
                        </label>
                        <label className="mini-field">
                          <span>PPT 页</span>
                          <input
                            className="input"
                            type="number"
                            min={1}
                            max={999}
                            placeholder="默认"
                            value={exam.slide ? String(exam.slide) : ''}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              updateExam(exam.id, { slide: Number.isFinite(value) && value > 0 ? Math.round(value) : undefined });
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
                <button className="ghost-button add-exam" type="button" onClick={addExam}>
                  + 添加考试
                </button>
              </Section>
              <Section title="小提示" description="">
                <ul className="settings-tips">
                  <li>日期可以填写任意远的将来，列表只展示今天及之后。</li>
                  <li>PPT 页码留空时，使用「外观」里设置的默认页。</li>
                  <li>考试时长以内可随时修改，正在进行的进度条会立即跟着变化。</li>
                </ul>
              </Section>
            </>
          ) : null}

          {tab === 'display' ? (
            <>
              <Section title="文字与动效">
                <SliderField
                  label="文字大小"
                  hint="整体缩放界面，考试多、屏幕小时可以调小一点。"
                  value={draft.display.scale}
                  min={0.75}
                  max={1.35}
                  step={0.01}
                  display={Math.round(draft.display.scale * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.scale = value; })}
                />
                <Field label="动画效果" hint="数字跳动、呼吸缩放、背景淡入。">
                  <Toggle checked={draft.display.animations} onChange={(value) => update((next) => { next.display.animations = value; })} />
                </Field>
                <Field label="字体" hint="使用系统已安装的字体，保存后应用。">
                  <select
                    className="input font-select"
                    value={draft.display.fontFamily}
                    onChange={(event) => update((next) => { next.display.fontFamily = event.target.value as AppConfig['display']['fontFamily']; })}
                  >
                    {FONT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="时间字重" hint="加粗后远距离大屏更醒目。">
                  <Segmented
                    value={String(draft.display.clockWeight)}
                    options={WEIGHT_OPTIONS.map((option) => ({ value: String(option.value), label: option.label }))}
                    onChange={(value) => update((next) => { next.display.clockWeight = Number(value) as ClockWeight; })}
                  />
                </Field>
                <Field label="显示作者" hint="在底部显示 GitHub 署名，点击可跳转。">
                  <Toggle checked={draft.display.showAuthor} onChange={(value) => update((next) => { next.display.showAuthor = value; })} />
                </Field>
              </Section>

              <Section title="分区字号" description="五块文字可以分别放大或缩小。设置窗口本身不跟着变，方便继续调整。">
                <SliderField
                  label="时间数字"
                  value={draft.display.clockSize}
                  min={0.7}
                  max={1.6}
                  step={0.01}
                  display={Math.round(draft.display.clockSize * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.clockSize = value; })}
                />
                <SliderField
                  label="考试名称"
                  hint="右侧列表和左侧进行中考试的标题。"
                  value={draft.display.examNameSize}
                  min={0.7}
                  max={1.6}
                  step={0.01}
                  display={Math.round(draft.display.examNameSize * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.examNameSize = value; })}
                />
                <SliderField
                  label="考试时间与进度"
                  hint="起止时间、剩余时间、进度条下方的小字。"
                  value={draft.display.examMetaSize}
                  min={0.7}
                  max={1.6}
                  step={0.01}
                  display={Math.round(draft.display.examMetaSize * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.examMetaSize = value; })}
                />
                <SliderField
                  label="日期文字"
                  hint="大时间上方的「今天 / 12月6日 星期日」。"
                  value={draft.display.dateSize}
                  min={0.7}
                  max={1.6}
                  step={0.01}
                  display={Math.round(draft.display.dateSize * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.dateSize = value; })}
                />
                <SliderField
                  label="界面文字"
                  hint="顶部小标、面板标题、底部作者等。"
                  value={draft.display.uiSize}
                  min={0.7}
                  max={1.6}
                  step={0.01}
                  display={Math.round(draft.display.uiSize * 100) + '%'}
                  onChange={(value) => update((next) => { next.display.uiSize = value; })}
                />
                <Field label="默认收起考试列表" hint="收起后，大时间下方会显示最近两场未考科目，点一下即可展开。">
                  <Toggle checked={draft.display.panelCollapsed} onChange={(value) => update((next) => { next.display.panelCollapsed = value; })} />
                </Field>
              </Section>

              <Section title="背景" description="默认纯黑。图片和 PPT 会叠加一层可调的暗化遮罩，保证文字清晰。">
                <Field label="背景类型">
                  <Segmented
                    value={draft.display.background.mode}
                    options={[
                      { value: 'color', label: '纯色' },
                      { value: 'image', label: '图片' },
                      { value: 'ppt', label: 'PPT' },
                    ]}
                    onChange={(value) => update((next) => { next.display.background.mode = value as BackgroundMode; })}
                  />
                </Field>

                {draft.display.background.mode === 'color' ? (
                  <Field label="颜色">
                    <div className="color-row">
                      <input
                        className="color-input"
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(draft.display.background.color) ? draft.display.background.color : '#000000'}
                        onChange={(event) => update((next) => { next.display.background.color = event.target.value; })}
                      />
                      <input
                        className="input mono-input"
                        value={draft.display.background.color}
                        maxLength={7}
                        onChange={(event) => update((next) => { next.display.background.color = event.target.value; })}
                      />
                    </div>
                  </Field>
                ) : null}

                {draft.display.background.mode === 'image' ? (
                  <>
                    <Field label="图片" hint={background.imagePath ? background.imagePath : '支持 PNG、JPG、WebP、BMP。'}>
                      <div className="file-row">
                        <button className="ghost-button" type="button" onClick={() => void pickImage()}>
                          选择图片
                        </button>
                        {background.imagePath ? (
                          <button className="text-button" type="button" onClick={() => update((next) => { next.display.background.imagePath = ''; })}>
                            清除
                          </button>
                        ) : null}
                      </div>
                    </Field>
                    <SliderField
                      label="暗化"
                      value={background.imageDim}
                      min={0}
                      max={0.85}
                      step={0.01}
                      display={Math.round(background.imageDim * 100) + '%'}
                      onChange={(value) => update((next) => { next.display.background.imageDim = value; })}
                    />
                    <SliderField
                      label="模糊"
                      value={background.imageBlur}
                      min={0}
                      max={20}
                      step={1}
                      display={background.imageBlur + ' px'}
                      onChange={(value) => update((next) => { next.display.background.imageBlur = value; })}
                    />
                    <Field label="缓慢缩放" hint="静态图片缓慢呼吸，更有空间感。">
                      <Toggle checked={background.imageZoom} onChange={(value) => update((next) => { next.display.background.imageZoom = value; })} />
                    </Field>
                  </>
                ) : null}

                {draft.display.background.mode === 'ppt' ? (
                  <>
                    <Field label="演示文稿" hint={background.pptPath ? background.pptPath : '支持 PPTX / PPT。导出需要本机安装 PowerPoint 或 WPS。'}>
                      <div className="file-row">
                        <button className="ghost-button" type="button" onClick={() => void pickPpt()} disabled={exporting}>
                          {exporting ? '导出中…' : '选择 PPT'}
                        </button>
                        {background.pptPath ? (
                          <button className="text-button" type="button" onClick={() => void runExport(background.pptPath)} disabled={exporting}>
                            重新导出
                          </button>
                        ) : null}
                      </div>
                    </Field>
                    <div className="ppt-status">
                      {background.pptSlides.length > 0
                        ? '已缓存 ' + background.pptSlides.length + ' 页' + (background.pptExportedAt ? ' · ' + formatStamp(background.pptExportedAt) : '')
                        : '尚未导出。导出后每页会生成高清图片，考试中直接切换。'}
                      {exporting && progress ? <em>{progress.message}</em> : null}
                      {exportError ? <em className="error-text">{exportError}</em> : null}
                    </div>
                    <SliderField
                      label="默认页"
                      hint="没有为考试单独指定页码时，显示这一页。"
                      value={background.pptSlideDefault}
                      min={1}
                      max={Math.max(1, background.pptSlides.length)}
                      step={1}
                      display={'第 ' + background.pptSlideDefault + ' 页'}
                      onChange={(value) => update((next) => { next.display.background.pptSlideDefault = value; })}
                    />
                    <SliderField
                      label="暗化"
                      value={background.pptDim}
                      min={0}
                      max={0.8}
                      step={0.01}
                      display={Math.round(background.pptDim * 100) + '%'}
                      onChange={(value) => update((next) => { next.display.background.pptDim = value; })}
                    />
                    <Field label="动画状态" hint="导出的图片是每页动画播放结束后的最终画面。">
                      <span className="muted-note">PowerPoint 导出为静态图，无需播放动画。</span>
                    </Field>
                  </>
                ) : null}
              </Section>
            </>
          ) : null}

          {tab === 'reminder' ? (
            <>
              <Section title="提醒" description="默认关闭。开启后，剩余时间跨过下面的节点时会响一声。">
                <Field label="开启提醒">
                  <Toggle
                    checked={draft.reminder.enabled}
                    onChange={(value) => {
                      if (value) unlockAudio();
                      update((next) => { next.reminder.enabled = value; });
                    }}
                  />
                </Field>
                <Field label="闪烁提醒" hint="到节点时，大钟和进行中的考试行会渐变发光呼吸约 8 秒。">
                  <Toggle checked={draft.reminder.flashEnabled} onChange={(value) => update((next) => { next.reminder.flashEnabled = value; })} />
                </Field>
                <Field label="语音提醒" hint="用系统语音念出考试名称和剩余时间，默认关闭。">
                  <Toggle
                    checked={draft.reminder.voiceEnabled}
                    onChange={(value) => {
                      if (value) speak({ text: '语音提醒已开启', voiceName: draft.reminder.voiceName, volume: draft.reminder.volume });
                      update((next) => { next.reminder.voiceEnabled = value; });
                    }}
                  />
                </Field>
                <Field label="音色" hint={voices.length > 0 ? '音色来自系统语音库，可先试听。' : '暂未检测到语音库，会使用默认中文音色。'}>
                  <div className="file-row">
                    <select
                      className="input font-select"
                      value={draft.reminder.voiceName}
                      onChange={(event) => update((next) => { next.reminder.voiceName = event.target.value; })}
                    >
                      <option value="">默认中文音色</option>
                      {voices
                        .slice()
                        .sort((a, b) => Number(b.lang.toLowerCase().startsWith('zh')) - Number(a.lang.toLowerCase().startsWith('zh')))
                        .map((voice) => (
                          <option key={voice.name + voice.lang} value={voice.name}>
                            {voice.name}（{voice.lang}）
                          </option>
                        ))}
                    </select>
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() => speak({ text: '考试还有十五分钟开始，请做好准备。', voiceName: draft.reminder.voiceName, volume: draft.reminder.volume })}
                    >
                      试听
                    </button>
                  </div>
                </Field>
                <SliderField
                  label="音量"
                  value={draft.reminder.volume}
                  min={0}
                  max={1}
                  step={0.01}
                  display={Math.round(draft.reminder.volume * 100) + '%'}
                  onChange={(value) => update((next) => { next.reminder.volume = value; })}
                />
                <Field label="提示音" hint={draft.reminder.soundPath ? draft.reminder.soundPath : '默认是一声轻盈的合成铃音。'}>
                  <div className="file-row">
                    <button className="ghost-button" type="button" onClick={() => { unlockAudio(); playDing(draft.reminder.volume, draft.reminder.soundPath); }}>
                      试听
                    </button>
                    <button className="text-button" type="button" onClick={() => void pickSound()}>
                      自定义
                    </button>
                    {draft.reminder.soundPath ? (
                      <button className="text-button" type="button" onClick={() => update((next) => { next.reminder.soundPath = ''; })}>
                        恢复默认
                      </button>
                    ) : null}
                  </div>
                </Field>
              </Section>

              <Section title="提醒节点" description="按剩余时间计算，建议从高到低填写。跨过节点时只响一次。">
                <div className="threshold-list">
                  {draft.reminder.thresholds.map((threshold, index) => (
                    <div className="threshold" key={index}>
                      <span className="threshold-label">剩余</span>
                      <input
                        className="input threshold-input"
                        type="number"
                        min={1}
                        max={99}
                        value={Number.isFinite(threshold) ? String(threshold) : ''}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          update((next) => {
                            next.reminder.thresholds[index] = Number.isFinite(value) ? value : 0;
                          });
                        }}
                      />
                      <span className="threshold-label">%</span>
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => update((next) => { next.reminder.thresholds.splice(index, 1); })}
                        disabled={draft.reminder.thresholds.length <= 1}
                      >
                        移除
                      </button>
                    </div>
                  ))}
                  <button
                    className="ghost-button add-exam"
                    type="button"
                    disabled={draft.reminder.thresholds.length >= 5}
                    onClick={() => update((next) => { next.reminder.thresholds.push(10); })}
                  >
                    + 添加节点
                  </button>
                </div>
              </Section>

              <Section title="考前提醒节点" description="按开考前多少分钟计算。跨过节点时提醒一次，适合提前收卷或进场。">
                <div className="threshold-list">
                  {draft.reminder.cueMinutes.map((minutes, index) => (
                    <div className="threshold" key={index}>
                      <span className="threshold-label">考前</span>
                      <input
                        className="input threshold-input"
                        type="number"
                        min={1}
                        max={180}
                        value={Number.isFinite(minutes) ? String(minutes) : ''}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          update((next) => {
                            next.reminder.cueMinutes[index] = Number.isFinite(value) ? value : 0;
                          });
                        }}
                      />
                      <span className="threshold-label">分钟</span>
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => update((next) => { next.reminder.cueMinutes.splice(index, 1); })}
                        disabled={draft.reminder.cueMinutes.length <= 1}
                      >
                        移除
                      </button>
                    </div>
                  ))}
                  <button
                    className="ghost-button add-exam"
                    type="button"
                    disabled={draft.reminder.cueMinutes.length >= 5}
                    onClick={() => update((next) => { next.reminder.cueMinutes.push(10); })}
                  >
                    + 添加节点
                  </button>
                </div>
              </Section>
            </>
          ) : null}

          {tab === 'time' ? (
            <>
              <Section title="校时" description="启动时会自动联网校准，之后按间隔重新校准。NTP 走 UDP 123 端口，被网络拦截时自动改用 HTTP。">
                <div className="sync-card">
                  <div className="sync-card-row">
                    <span>当前来源</span>
                    <strong>{sourceLabel}</strong>
                  </div>
                  <div className="sync-card-row">
                    <span>与设备时间偏差</span>
                    <strong>{time.offsetMs === 0 ? '0 ms' : (time.offsetMs > 0 ? '+' : '') + Math.round(time.offsetMs) + ' ms'}</strong>
                  </div>
                  <div className="sync-card-row">
                    <span>上次同步</span>
                    <strong>{time.syncedAt ? new Date(time.syncedAt).toLocaleString('zh-CN') : '尚未同步'}</strong>
                  </div>
                  {time.error ? <div className="sync-card-error">{time.error}</div> : null}
                  <button className="ghost-button" type="button" onClick={onSync} disabled={time.syncing || demo}>
                    {time.syncing ? '正在校时…' : '立即校时'}
                  </button>
                </div>
              </Section>

              <Section title="服务器">
                <Field label="NTP 服务器" hint="每行一个，按顺序尝试。" stacked>
                  <textarea
                    className="input textarea"
                    rows={4}
                    value={draft.time.ntpServers.join('\n')}
                    onChange={(event) => update((next) => {
                      next.time.ntpServers = event.target.value.split('\n').map((line) => line.trim()).filter(Boolean);
                    })}
                  />
                </Field>
                <Field label="HTTP 兜底" hint="NTP 全部失败时，读取网页响应头里的时间。">
                  <Toggle checked={draft.time.httpFallback} onChange={(value) => update((next) => { next.time.httpFallback = value; })} />
                </Field>
                <Field label="自动校时间隔">
                  <div className="inline-unit">
                    <input
                      className="input small-input"
                      type="number"
                      min={5}
                      max={240}
                      value={draft.time.syncIntervalMin}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        update((next) => { next.time.syncIntervalMin = Number.isFinite(value) ? Math.round(value) : 30; });
                      }}
                    />
                    <span className="unit">分钟</span>
                  </div>
                </Field>
              </Section>
            </>
          ) : null}

          {tab === 'about' ? (
            <>
              <Section title="考试时钟 ExamClock">
                <div className="about-block">
                  <div className="about-name">考试时钟</div>
                  <div className="about-version">版本 {info?.version ?? '1.0.0'} · Windows</div>
                  <p className="about-text">
                    一个安静的全屏考试时钟。左侧是联网校准的时间，右侧是考试安排，进度条会随着时间慢慢变色。
                  </p>
                  <div className="about-links">
                    <button className="ghost-button" type="button" onClick={() => openUrl('https://github.com/' + GITHUB_USER + '/' + GITHUB_REPO)}>
                      GitHub 项目
                    </button>
                    <button className="ghost-button" type="button" onClick={() => openUrl('https://github.com/' + GITHUB_USER + '/' + GITHUB_REPO + '/releases/latest')}>
                      下载最新版
                    </button>
                    <button className="ghost-button" type="button" onClick={() => openUrl('https://github.com/' + GITHUB_USER + '/' + GITHUB_REPO + '/issues')}>
                      反馈问题
                    </button>
                  </div>
                  <div className="about-author">
                    作者 <button className="text-button" type="button" onClick={() => openUrl('https://github.com/' + GITHUB_USER)}>@{GITHUB_USER}</button>
                  </div>
                </div>
              </Section>

              <Section title="配置文件">
                <Field label="配置位置" hint={info?.configPath ?? '网页演示模式下没有本地配置文件。'} stacked>
                  <div className="file-row">
                    <button className="ghost-button" type="button" disabled={!desktopApi} onClick={() => desktopApi?.openConfigFolder()}>
                      打开所在文件夹
                    </button>
                  </div>
                </Field>
                <Field label="导入 / 导出" hint="把考试安排、外观与提醒设置存成 JSON，换电脑或重装时导入即可。">
                  <div className="file-row">
                    <button className="ghost-button" type="button" disabled={!desktopApi} onClick={() => void exportConfigFile()}>
                      导出配置
                    </button>
                    <button className="ghost-button" type="button" disabled={!desktopApi} onClick={() => void importConfigFile()}>
                      导入配置
                    </button>
                  </div>
                </Field>
                <Field label="退出确认" hint="右键菜单退出时先确认一次。">
                  <Toggle checked={draft.window.confirmExit} onChange={(value) => update((next) => { next.window.confirmExit = value; })} />
                </Field>
              </Section>

              <Section title="其他">
                <ul className="settings-tips">
                  <li>F2 随时打开设置，Esc 关闭。</li>
                  <li>右键任意位置可以打开菜单，里面也能设置、重新校时和退出。</li>
                  <li>本软件以 MIT 协议开源，基于 Electron 与 React 构建。</li>
                </ul>
                <button
                  className="text-button danger-text"
                  type="button"
                  onClick={() => {
                    if (window.confirm('恢复默认设置？所有考试安排也会被清空。')) {
                      setDraft(createDefaultConfig());
                      setError('');
                    }
                  }}
                >
                  恢复默认设置
                </button>
              </Section>
            </>
          ) : null}
        </div>

        <footer className="settings-foot">
          <div className="settings-error">{error || exportError}</div>
          <div className="settings-actions">
            <button className="ghost-button" type="button" onClick={onClose}>
              取消
            </button>
            <button className="primary-button" type="button" onClick={handleSave}>
              保存
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
