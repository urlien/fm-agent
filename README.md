# FM Agent

<p align="center">
  <a href="https://urlien.github.io/fm-agent/"><img src="https://img.shields.io/badge/Live%20Demo-%E5%9C%A8%E7%BA%BF%E9%9B%B6%E5%AE%89%E8%A3%85%E8%AF%95%E5%90%AC-f0893e?style=flat-square" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/Stations-99%20Verified%20HTTPS-34d399?style=flat-square" alt="99 Verified HTTPS Stations" />
  <img src="https://img.shields.io/badge/Core-398%20KB%20Zero--CDN-5a8ef0?style=flat-square" alt="398 KB Zero-CDN" />
  <img src="https://img.shields.io/badge/License-MIT-eceae4?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <a href="https://urlien.github.io/fm-agent/"><b>在线零安装试听 (Live Demo)</b></a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#多端兼容矩阵">多端兼容</a> ·
  <a href="#扩充或贡献电台">贡献电台</a>
</p>

轻量级、零冲突、单仓库多端通用的 **AI 编程客户端内置 FM 电台插件**。

一份核心（~397 KB，内置 `hls.light.min.js`，零外部 CDN 依赖、零后台常驻守护进程），同时适配 **Antigravity**、**DSH**、**Codex** 以及任意可写 Electron AI 客户端（Cursor / Windsurf / Trae / Claude Desktop / Cherry Studio 等）。

<details>
<summary><b>English Quick Summary</b></summary>

**FM Agent** is a lightweight (~397 KB, zero-CDN, single-repository) portable FM radio plugin built for AI coding clients — **Antigravity**, **DSH**, **Codex**, and any writable Electron AI app.

- **99 verified HTTPS live radio stations** (CNR national, 24 regional groups, plus 20 curated Lo-Fi / Ambient / Synth / Blues / Jazz / Classical / Storytelling stations).
- **Local multi-format loop FM** persisted in `IndexedDB` (`MP3 / M4A / FLAC / WAV / OGG / OPUS / AAC / WEBM / MKA`).
- **Online stream & Bilibili share-text parser** with a collapsible mini-player (`—` collapse video while audio keeps playing, `×` close).
- **Built-in theme palette** (dark & auto-contrast light presets + opacity slider, strictly scoped via `--ag-fm-*` variables).
- **Zero-intrusive Codex companion window** (`http://127.0.0.1:17891/` loopback server that exits automatically seconds after the window closes) + optional native Codex Skill (`adapters/codex/skill/SKILL.md`).

Quick start: `npm run build` / `npm run install:antigravity` / `npm run install:dsh` / `npm run launch:codex` (or double-click `install.bat` on Windows).

</details>

<p align="center">
  <img src="docs/preview-dark.png" width="260" alt="暗色模式 + 4 列地区折叠抽屉" />
  <img src="docs/preview-light-palette.png" width="260" alt="莱茵纸白浅色模式 + 调色盘" />
  <img src="docs/preview-bilibili.png" width="260" alt="B 站分享文案直连 + 迷你播放器" />
</p>

## 核心特性

- **99 个实测可用直播电台**：覆盖央广 8 台 + 全国 24 个省市自治区（东三省独立分栏）+ 20 个特色频道（Lo-Fi / Ambient / Synth / 蓝调 / 爵士 / 古典 / 相声评书 / 戏曲说书），全部统一为标准清单 `stations.json`。
- **极简机械终端 UI**：`28×28px` 工具栏单按钮接入（找不到工具栏时自动降级为可拖动记忆位置的角落迷你浮球），4 列折叠地区抽屉 + 关键词实时检索，切换对话不断播。
- **多格式本地循环 FM**：支持导入 `MP3 / M4A / M4B / MP4 / AAC / FLAC / WAV / OGG / OGA / OPUS / WEBM / MKA`，持久化在浏览器 `IndexedDB`，重启不丢、按需懒加载、不影响宿主启动速度。
- **在线直链 & B 站分享文案直贴**：支持音频/HLS 直链与完整 B 站分享文案（自动抠取标题与 BV 号并自动去重），呼出带「`—` 收起画面后台继续播」和「`×` 关闭」的迷你播放器；短链 `b23.tv` 会给出友好提示。
- **独立调色盘**：右上角调色盘支持自定义底色、点缀色、毛玻璃不透明度（45%–100%），内置 5 套深浅预设，选浅色底自动切换深色文字，样式严格隔离在 `--ag-fm-*` 变量作用域内，绝不污染宿主主题。

## 多端兼容矩阵

| 客户端 | 接入方式 | 侵入性 | 状态 |
| :--- | :--- | :--- | :--- |
| **Antigravity** | **Mode A**：检测到 `resources/custom-theme/` 时热注入 `current.js`（`Ctrl+R` 即生效）；**Mode B**：原版客户端自动走无损 ASAR 注入 + 原版备份 | 极低 / 可一键卸载 | 已实测 |
| **DSH** | 无损 ASAR Hook 动态加载 `resources/fm-radio/fm-radio.bundle.js`，首次自动备份 `app.asar.fm-agent-backup` | 低 / 可一键卸载 | 脚本已就绪 |
| **Codex** | **零侵入本地回环迷你浮窗**（`http://127.0.0.1:17891/`，`336×560` 无边框应用窗）+ 可选原生 Skill | 零侵入 | 已实测 |
| **其他 Electron 客户端**（Cursor / Windsurf / Claude Desktop / Cherry Studio 等） | 通用 ASAR 注入器 `adapters/electron/install.cjs`（自动读取 `package.json` 的 `main` 入口，兼容 CJS / ESM） | 低 / 可一键卸载 | 脚本已就绪 |
| **独立浏览器** | 直接运行 `node adapters/codex/launch.cjs` 或打开 `dist/fm-radio-standalone.html` | 零侵入 | 已实测 |

> **为什么 Codex 采用零侵入迷你浮窗？**
> Windows 版 Codex 以 Microsoft Store MSIX 签名包形式安装在 `C:\Program Files\WindowsApps\`（受 TrustedInstaller 与签名保护，改包会破坏更新与运行），且 `~/.codex/plugins/` 仅承载 MCP / Skill / 工具而非任意 UI 脚本。因此本仓库通过 `adapters/codex/launch.cjs` 提供轻量本地回环伴随浮窗：
> - 相比直接打开 `file://`，稳定的 `127.0.0.1` 源确保 `IndexedDB` 本地歌单持久化与 B 站 iframe 均可正常工作；
> - 内置 `/__ping` + `/__bye` 心跳机制，**关闭迷你浮窗数秒后本地 Node 进程自动退出，零后台常驻**；
> - 附带 `adapters/codex/skill/SKILL.md`，放进 `~/.codex/skills/fm-agent/` 后即可直接在 Codex 对话里说「打开电台 / 放个 FM」一键唤起。

## 目录结构

```text
fm-agent/
├── stations.json                    # 99 台统一电台清单
├── src/radio.js                     # 全端共享播放内核与极简 UI
├── vendor/hls.light.min.js          # 本地内置 HLS 解码器 (v1.5.18)
├── build.cjs                        # 单仓构建脚本（bundle + standalone）
├── install.bat                      # Windows 一键菜单安装入口
├── docs/                            # 界面预览截图
├── adapters/
│   ├── antigravity/install.cjs      # Antigravity 双模式安装/卸载器
│   ├── dsh/install.cjs              # DSH 安装/卸载器
│   ├── electron/install.cjs         # 通用 Electron 无损 ASAR 安装/卸载器
│   └── codex/
│       ├── launch.cjs               # Codex / 通用零侵入本地回环浮窗启动器
│       ├── launch-radio.sh          # macOS / Linux 一键启动脚本
│       ├── 打开迷你电台.cmd          # Windows 双击快捷启动
│       └── skill/SKILL.md           # Codex 原生 Skill 清单
├── package.json                     # 零依赖 npm scripts 快捷入口
└── dist/
    ├── antigravity-fm-radio.bundle.js
    └── fm-radio-standalone.html
```

## 快速开始

### 方式一：Windows 一键菜单
双击根目录的 `install.bat`，按提示选择对应客户端即可（`1` Antigravity / `2` DSH / `3` Codex 迷你浮窗 / `4` 其他 Electron 客户端 / `5` 卸载）。

### 方式二：命令行（Windows / macOS / Linux）

```bash
# 1. 重新构建 dist/ 产物（修改 stations.json 或 src/radio.js 后执行）
node build.cjs

# 2. 安装 / 热更新到 Antigravity（支持 --dry-run / --uninstall / --resources <dir>）
node adapters/antigravity/install.cjs

# 3. 安装 / 卸载到 DSH（需先完全退出 DSH）
node adapters/dsh/install.cjs
node adapters/dsh/install.cjs --uninstall

# 4. 启动 Codex / 通用零侵入迷你浮窗（关闭窗口自动退出）
node adapters/codex/launch.cjs
# 或在 macOS / Linux 上：
sh adapters/codex/launch-radio.sh

# 5. 安装到任意其他 Electron AI 客户端（请先退出目标应用）
node adapters/electron/install.cjs --resources "<目标应用的 resources 目录>" --name "<进程名>"
```

也可以使用 `npm run` 快捷命令（零依赖，无需 `npm install`）：

```bash
npm run build                # 构建 dist/
npm run install:antigravity  # 安装 / 热更新 Antigravity
npm run install:dsh          # 安装到 DSH
npm run launch:codex         # 启动 Codex 独立迷你浮窗
```

### 启用 Codex Skill（可选）
将 `adapters/codex/skill/` 目录复制到 `~/.codex/skills/fm-agent/`（Windows 为 `%USERPROFILE%\.codex\skills\fm-agent\`），之后在 Codex 中直接说「打开电台」或「放个 FM」即可拉起独立迷你浮窗。

## 扩充或贡献电台

欢迎提交 PR 补充稳定可用的电台流！编辑 `stations.json` 中的 `stations` 数组即可，单条格式如下：

```json
{
  "id": "unique-slug",
  "name": "电台显示名称",
  "freq": "FM 89.7",
  "region": "江苏",
  "type": "音乐 流行 省台",
  "format": "hls",
  "url": "https://example.com/playlist.m3u8"
}
```

要求：`hls` 需为带 CORS 头（`Access-Control-Allow-Origin: *`）的真实可用 m3u8 清单与 `.ts` 音轨；`mp3` 需为可直接通过浏览器 `<audio>` 播放的 HTTPS 音频流。修改后执行 `node build.cjs` 重新生成 `dist/`。

## 许可证

[MIT License](LICENSE) © 2026 urlien
