# 考试时钟 · ExamClock

一个给考场大屏用的全屏时钟：左边是联网校准到秒的时间，右边是接下来几场考试，正在考的那场会放大，下面跟着一条会变色的进度条。

Windows 10 / 11 · [下载安装包](https://github.com/ChenyangLT/ExamClock/releases) · [网页演示](https://chenyanglt.github.io/ExamClock/)

![主界面](docs/screenshot-clock.png)

把右侧列表收起来后，只留时间、进行中的考试和最近两场：

![收起列表](docs/screenshot-collapsed.png)

## 功能

- 启动即全屏，左边是很大的时分秒，时间来自 NTP 校时；连不上网时自动退回本机时钟。
- 右侧按日期列出考试，正在进行的考试放大显示，并给出剩余时间和进度。右上角可以把列表收起来，留出整块屏幕给时间，下面只显示最近两场。
- 进度条按剩余时间变色，默认在剩余 80%、60%、20% 处切换，绿 → 黄 → 红；阈值可在配置里改。
- 鼠标移到左下角或右下角会出现「最小化」，点一下收起来；右键菜单里有设置（F2）、重新校时、打开配置目录和退出。
- 外观里字号分成五块（时间数字 / 考试名称 / 考试时间与进度 / 日期 / 界面文字），默认给考试信息和日期放大了些；字体支持 Inter / 微软雅黑 / 等线 / 黑体 / 宋体 / 楷体，时间默认黑体加粗。动画、作者署名、背景也在这里，改完立即生效并写回 config.json。
- 背景支持纯黑、图片和 PPT。图片可以调暗化、模糊和缓慢缩放；PPT 选择一次文件后，程序会调用本机的 PowerPoint（或 WPS）把每一页导出成图片，考试还可以单独指定用第几页。
- 提醒默认关闭。打开后，剩余时间经过百分比节点或考前若干分钟时会「叮」一声，大钟和正在进行的考试一起渐变发光；还可以用系统语音把科目和剩余时间念出来（默认关）。声音可以用内置的，也可以选自己的 wav 文件。
- 配置默认保存在 %APPDATA%\ExamClock\config.json；如果 exe 同目录放了一份 config.json，就优先用那份（方便做成便携版）。手改保存后程序会自动重载。

## 使用

1. 安装后双击运行，进入全屏。
2. 右键 → 设置，在「考试」页添加日期、开始时间、结束时间；「PPT 页」留空表示用外观里的默认页。
3. 需要换背景就去「外观」页，选择图片或 PPT。
4. 退出：右键 → 退出。左下、右下的角落按钮是最小化，不是关闭。

考试结束时间必须晚于开始时间。跨午夜的考试请拆成两条（例如 22:00–23:59 和次日 00:00–00:40）。

## 配置

config.json 的完整结构如下，设置界面改的就是这个文件：

```json
{
  "version": 1,
  "exams": [
    {
      "id": "math-final",
      "name": "高等数学（上）",
      "date": "2026-01-12",
      "start": "09:00",
      "end": "11:00",
      "slide": 3
    }
  ],
  "display": {
    "scale": 1,
    "animations": true,
    "showAuthor": true,
    "fontFamily": "simhei",
    "clockWeight": 700,
    "clockSize": 1,
    "examNameSize": 1.12,
    "examMetaSize": 1.15,
    "dateSize": 1.2,
    "uiSize": 1,
    "panelCollapsed": false,
    "background": {
      "mode": "color",
      "color": "#000000",
      "imagePath": "",
      "imageDim": 0.35,
      "imageBlur": 0,
      "imageZoom": true,
      "pptPath": "",
      "pptSlideDefault": 1,
      "pptDim": 0.42,
      "pptSlides": [],
      "pptExportedAt": ""
    }
  },
  "reminder": {
    "enabled": false,
    "volume": 0.7,
    "soundPath": "",
    "thresholds": [80, 60, 20],
    "cueMinutes": [15, 5],
    "flashEnabled": true,
    "voiceEnabled": false,
    "voiceName": ""
  },
  "time": {
    "ntpServers": ["ntp.aliyun.com", "cn.pool.ntp.org", "time.windows.com"],
    "httpFallback": true,
    "syncIntervalMin": 30
  },
  "window": { "confirmExit": true }
}
```

- `display.scale`：整体缩放，1 为原始大小，设置里可在 75%–135% 之间调。
- `display.fontFamily`：界面与时间用的字体，`inter` / `yahei` / `dengxian` / `simhei` / `simsun` / `kaiti`。
- `display.clockSize`、`examNameSize`、`examMetaSize`、`dateSize`、`uiSize`：分区字号，1 为默认，范围 0.7–1.6。
- `display.panelCollapsed`：为 `true` 时启动就收起右侧考试列表。
- `display.background.mode`：`color` / `image` / `ppt`。
- `exams[].slide`：这场考试用 PPT 的第几页，省略则用 `pptSlideDefault`。
- `reminder.thresholds`：剩余百分比节点，默认 80、60、20，同时也是进度条变色的节点。
- `reminder.cueMinutes`：考前多少分钟也提醒，默认 15、5。
- `reminder.flashEnabled`：节点到时是否让大钟和进行中的考试渐变发光；`voiceEnabled` 打开后用系统语音念出科目与剩余时间。
- `time.ntpServers`：按顺序尝试，都失败时走 HTTP 时间，再失败用本机时钟。

## PPT 背景

- 需要本机装有 PowerPoint 或 WPS 演示。选择 PPT 后会调用它逐页导出 PNG，缓存到 %APPDATA%\ExamClock\ppt-cache；源文件改动后会按文件指纹重新导出。
- 导出的是每一页静止时的画面，相当于这一页所有动画播完后的样子，不会逐帧播放 PPT 动画。
- 幻灯片比例和屏幕不一致时按 cover 方式裁切铺满。
- 只在选择文件或文件变化时导出，考试进行中切换页码不会重新打开 PowerPoint。

## 从源码构建

需要 Node.js 22+ 和 pnpm。

```bash
pnpm install
pnpm dev        # 开发模式
pnpm build      # 编译到 out/
pnpm dist       # 打 Windows NSIS 安装包，输出到 release/
```

网页演示版（GitHub Pages）是同一套界面，只是没有 Electron 的文件和时间接口，会使用内置演示数据：

```bash
pnpm web:dev
PAGES_BASE=/ExamClock/ pnpm web:build
```

## 目录

- `src/main`：Electron 主进程，窗口、NTP 校时、配置读写、PPT 导出。
- `src/preload`：暴露给渲染进程的接口。
- `src/renderer`：React 界面，时钟、考试列表、设置面板。
- `src/shared`：考试状态、时间格式、配色等共用逻辑。
- `resources/ppt-export.ps1`：调用 PowerPoint COM 导出幻灯片的脚本。
- `scripts/capture.mjs`：用 Electron 离屏截图，方便改界面时对比。

## 已知限制

- 只支持 Windows。
- 网页演示版不能读本机时间接口和文件，数据和背景是演示用的。
- PPT 导出依赖本机 Office 或 WPS，没装的话只能用图片背景。

## 许可

MIT License，见 [LICENSE](LICENSE)。作者 [@ChenyangLT](https://github.com/ChenyangLT)。
