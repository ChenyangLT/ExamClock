import type { ClockWeight, FontFamily } from '@shared/types';

export const FONT_STACKS: Record<FontFamily, string> = {
  inter: "'Inter', 'Microsoft YaHei UI', 'PingFang SC', 'Segoe UI', system-ui, sans-serif",
  yahei: "'Microsoft YaHei UI', 'Microsoft YaHei', 'Inter', system-ui, sans-serif",
  dengxian: "'DengXian', '等线', 'Microsoft YaHei UI', 'Inter', system-ui, sans-serif",
  simhei: "'SimHei', '黑体', 'Microsoft YaHei UI', 'Inter', sans-serif",
  simsun: "'SimSun', '宋体', 'Songti SC', 'Inter', serif",
  kaiti: "'KaiTi', '楷体', 'Kaiti SC', 'Inter', serif",
};

export const FONT_OPTIONS: Array<{ value: FontFamily; label: string }> = [
  { value: 'inter', label: 'Inter（内置）' },
  { value: 'yahei', label: '微软雅黑' },
  { value: 'dengxian', label: '等线' },
  { value: 'simhei', label: '黑体' },
  { value: 'simsun', label: '宋体' },
  { value: 'kaiti', label: '楷体' },
];

export const WEIGHT_OPTIONS: Array<{ value: ClockWeight; label: string }> = [
  { value: 200, label: '细' },
  { value: 400, label: '常规' },
  { value: 700, label: '加粗' },
];
