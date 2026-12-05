import { app } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { PptExportResult, PptProgress } from '@shared/types';

function scriptPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'ppt-export.ps1')
    : join(__dirname, '../../resources/ppt-export.ps1');
}

function cacheDirFor(pptPath: string): string {
  const stat = statSync(pptPath);
  const hash = createHash('sha1')
    .update(pptPath + '|' + stat.mtimeMs + '|' + stat.size)
    .digest('hex')
    .slice(0, 12);
  return join(app.getPath('userData'), 'ppt-cache', hash);
}

function pruneCache(keep: number): void {
  try {
    const root = join(app.getPath('userData'), 'ppt-cache');
    if (!existsSync(root)) return;
    const entries = readdirSync(root)
      .map((name) => {
        const full = join(root, name);
        try {
          return { full, mtime: statSync(full).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((item): item is { full: string; mtime: number } => item !== null)
      .sort((a, b) => b.mtime - a.mtime);
    for (const entry of entries.slice(keep)) {
      try {
        rmSync(entry.full, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

export function exportPpt(
  pptPath: string,
  onProgress: (progress: PptProgress) => void,
): Promise<PptExportResult> {
  return new Promise<PptExportResult>((resolve, reject) => {
    if (!pptPath || !existsSync(pptPath)) {
      reject(new Error('找不到 PPT 文件，请重新选择'));
      return;
    }
    let dir = '';
    try {
      dir = cacheDirFor(pptPath);
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

    const args = [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath(),
      '-PptPath',
      pptPath,
      '-OutDir',
      dir,
      '-Width',
      '2560',
      '-Height',
      '1440',
    ];

    const child = spawn('powershell.exe', args, { windowsHide: true });
    let stdoutBuffer = '';
    let stderrText = '';
    let errorMessage = '';
    let settled = false;

    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      action();
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish(() => reject(new Error('导出超时，请检查 PowerPoint 是否被弹窗阻塞')));
    }, 300000);

    const handleLine = (line: string) => {
      if (!line) return;
      if (line.startsWith('PROGRESS ')) {
        const parts = line.split(' ');
        const current = Number(parts[1]);
        const total = Number(parts[2]);
        if (Number.isFinite(current) && Number.isFinite(total)) {
          onProgress({ current, total, message: '正在导出第 ' + current + ' / ' + total + ' 页' });
        }
        return;
      }
      if (line.startsWith('ERROR ')) {
        errorMessage = line.slice(6).trim();
      }
    };

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split('\n');
      stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) handleLine(line.trim());
    });
    child.stderr.on('data', (chunk: string) => {
      stderrText += chunk;
    });
    child.on('error', (error) => {
      finish(() => reject(new Error('无法启动 PowerShell：' + error.message)));
    });
    child.on('close', (code) => {
      if (stdoutBuffer.trim()) handleLine(stdoutBuffer.trim());
      const files = existsSync(dir)
        ? readdirSync(dir)
            .filter((name) => name.startsWith('slide-') && name.endsWith('.png'))
            .sort()
        : [];
      if (code === 0 && files.length > 0 && !errorMessage) {
        onProgress({ current: files.length, total: files.length, message: '导出完成' });
        pruneCache(3);
        finish(() =>
          resolve({
            count: files.length,
            slides: files.map((name) => join(dir, name)),
            dir,
          }),
        );
        return;
      }
      const detail = errorMessage || stderrText.trim() || '导出失败';
      finish(() => reject(new Error(detail)));
    });
  });
}
