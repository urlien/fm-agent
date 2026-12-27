<p align="center">
  <img src="docs/mascot/whisper.png" width="104" alt="悄悄告诉你一个好消息喵" />
</p>

<h1 align="center">FM Agent</h1>

<p align="center">
  悄悄塞进 AI 编程客户端角落的小电台——干活别只听系统那两声「叮」，切对话照样稳稳响着喵。
</p>

<p align="center">
  <a href="https://urlien.github.io/fm-agent/"><img src="https://img.shields.io/badge/Live%20Demo-%E5%9C%A8%E7%BA%BF%E9%9B%B6%E5%AE%89%E8%A3%85%E8%AF%95%E5%90%AC-f0893e?style=flat-square" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/Stations-99%20HTTPS-34d399?style=flat-square" alt="99 HTTPS Stations" />
  <img src="https://img.shields.io/badge/Core-398%20KB%20Zero--CDN-5a8ef0?style=flat-square" alt="398 KB Zero-CDN" />
  <img src="https://img.shields.io/badge/A11y-Keyboard%20%26%20Contrast-a78bfa?style=flat-square" alt="Keyboard & Contrast" />
  <img src="https://img.shields.io/badge/License-MIT-eceae4?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <a href="https://urlien.github.io/fm-agent/"><b>在线零安装试听 (Live Demo)</b></a> ·
  <a href="#这小家伙能干嘛">功能亮点</a> ·
  <a href="#三端兼容矩阵">三端兼容</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#扩充台源与投喂小鱼干">贡献电台</a>
</p>

面向 **Windows** 平台的轻量级、零冲突、**一仓三用** **AI 编程客户端内置 FM 电台插件**。

一份核心（~400 KB，内置 `hls.light.min.js`，零外部 CDN 依赖），实测支持 **Antigravity**、**Codex（本地 MCP 内嵌面板 + 可选伴随浮窗）** 与独立浏览器，并提供 **DSH** 实验性注入脚本。Antigravity、DSH 与 Codex 伴随浮窗均为零常驻后台；Codex 本地 MCP 面板通过单用户命名管道共享短生命周期 `ffplay.exe` 播放进程，以支持跨对话不断播。

<details>
<summary><b>English Quick Summary</b></summary>

**FM Agent** is a Windows-only lightweight (~400 KB, zero-CDN, single-repository) portable FM radio plugin focused on **Antigravity**, **DSH** (experimental), **Codex** (local MCP inline panel + optional loopback companion window), and standalone browsers.

- **99 HTTPS live radio stations** (CNR national, 24 regional groups, plus 20 curated Lo-Fi / Ambient / Synth / Blues / Jazz / Classical / Storytelling stations; live-probed before release, re-check anytime via `npm run check:live`).
- **Local multi-format loop FM** persisted in `IndexedDB` (`MP3 / M4A / FLAC / WAV / OGG / OPUS / AAC / WEBM / MKA`).
- **Online stream & Bilibili share-text parser** with a collapsible mini-player (`—` collapse video while audio keeps playing, `×` close).
- **Built-in theme palette & keyboard/contrast accessibility** (auto-darkened accent text for light backgrounds ≥ 4.6:1 contrast, `:focus-visible` rings, keyboard-visible delete buttons, `Escape` focus return, `Enter/Space` actions, `prefers-reduced-motion`).
- **Dual Codex integration (zero client patching)**: (1) experimental local MCP plugin (`adapters/codex/sidebar/` + `.agents/plugins/marketplace.json`, inline panel verified visible in chat with shared Windows named-pipe `ffplay.exe` cross-chat playback for the 99 built-in HTTPS stations; independent left-sidebar placement is host-controlled/unverified), and (2) zero-intrusive loopback companion window (`http://127.0.0.1:17891/` that exits automatically seconds after the window closes, keeping local files / Bilibili / theme palette).

Quick start: `npm run build` / `npm run check` / `npm test` / `npm run install:antigravity` / `npm run install:dsh` / `npm run launch:codex` / `npm run stop:codex-panel` (or double-click `install.bat` on Windows).

</details>

<p align="center">
  <img src="docs/preview-dark.png" width="260" alt="暗色模式 + 4 列地区折叠抽屉" />
  <img src="docs/preview-light-palette.png" width="260" alt="莱茵纸白浅色模式 + 调色盘" />
  <img src="docs/preview-bilibili.png" width="260" alt="B 站分享文案直连 + 迷你播放器" />
</p>

## 这小家伙能干嘛？

<table>
  <tr>
    <td width="104" align="center" valign="middle"><img src="docs/mascot/sparkle.png" width="88" alt="眼睛亮晶晶" /></td>
    <td>
      <b>麻雀虽小，五脏全塞进 398 KB 里了。</b><br />
      不抢主题位、不跟表情包之类的小插件打架，连「把 B 站自习室折起来当白噪音」这种懒人刚需都帮你做好了。先不想装？直接去 <a href="https://urlien.github.io/fm-agent/"><b>在线试听页</b></a> 点两下听听响儿再决定～
    </td>
  </tr>
</table>

- **99 个 HTTPS 直播电台**：央广 8 台 + 全国 24 个省市自治区（东三省各自独立分栏）+ 20 个特色频道（深夜 Lo-Fi / Ambient / Synth / 蓝调爵士 / 古典 / 相声评书 / 戏曲说书），全部统一收在 `stations.json`（发布前探活通过，随时可跑 `npm run check:live` 复检）。
- **极简机械终端 UI**：`28×28px` 工具栏单按钮接入；遇到找不到工具栏的布局时自动降级成可拖动并记住位置的角落浮球。4 列折叠地区抽屉 + 实时搜索，切对话不断播。
- **多格式本地循环 FM**：支持导入 `MP3 / M4A / M4B / MP4 / AAC / FLAC / WAV / OGG / OGA / OPUS / WEBM / MKA`。存浏览器 `IndexedDB`，重启不丢、按需懒加载、不拖慢启动，导入即播、自动无缝循环。
- **在线直链 & B 站分享文案整段直贴**：复制 B 站分享文案不用手动删标题，整段丢进去就能自动抠出标题与 BV 号并自动去重；右下角小窗点「`—`」收起画面后台继续听，点「`×`」干脆关闭（短链 `b23.tv` 会弹出友好提示）。
- **独立调色盘 + 键盘与对比度优化**：右上角调色盘可自定义底色、点缀色与毛玻璃不透明度（45%–100%），内置 5 套深浅预设，选浅色纸白自动切深字并压深点缀字色（保障可读对比度），样式锁死在 `--ag-fm-*` 变量作用域内绝不污染宿主；支持 `:focus-visible` 焦点环、键盘聚焦显式删除按钮、`Escape` 关闭后焦点回位、`Enter/Space` 删除与 `prefers-reduced-motion` 减弱动效。

## 三端兼容矩阵

| 客户端 | 接入方式 | 侵入性 | 状态 |
| :--- | :--- | :--- | :--- |
| **Antigravity** | **Mode A**：检测到 `resources/custom-theme/` 时热注入 `current.js`（`Ctrl+R` 即生效）；**Mode B**：原版客户端自动走无损 ASAR 注入 + 原版备份（仅注入本地窗口，不碰登录/外链弹窗） | 极低 / 可一键卸载 | 已实测 |
| **DSH** | 无损 ASAR Hook 动态加载 `resources/fm-radio/fm-radio.bundle.js`，首次自动备份 `app.asar.fm-agent-backup` | 低 / 可一键卸载 | 实验性（脚本已就绪，欢迎实测反馈） |
| **Codex** | **① 本地 MCP 内嵌面板（实验版）**：通过本地插件市场加载，对话内已实测可见，Windows 命名管道共享 `ffplay.exe` 实现跨对话续播（仅内置 99 台，需 FFmpeg）；<br />**② 零侵入伴随浮窗（已实测）**：`http://127.0.0.1:17891/` 无边框应用窗，保留本地音频 / B 站 / 调色盘 | 零改包 | 内嵌实验版 / 浮窗已实测 |
| **独立浏览器** | 打开 [在线试听页](https://urlien.github.io/fm-agent/)、运行 `node adapters/codex/launch.cjs`，或直接双击 `dist/fm-radio-standalone.html` | 零侵入 | 已实测 |

<table>
  <tr>
    <td width="104" align="center" valign="middle"><img src="docs/mascot/smug.png" width="88" alt="机智得意脸" /></td>
    <td>
      <b>为什么 Codex 提供「MCP 内嵌面板 + 伴随浮窗」双路线？</b><br />
      Windows 版 Codex 是 Microsoft Store MSIX 签名包（位于 <code>C:\Program Files\WindowsApps\</code>，受 TrustedInstaller 保护，绝不能硬改包体）。好在官方插件体系支持本地 MCP 应用——通过 <code>.agents/plugins/marketplace.json</code> 注册后，<b>可在对话内直接渲染内嵌面板</b>，并用本机命名管道共享 <code>ffplay.exe</code> 播放内置 99 台（不开放 HTTP 端口，切对话不断播；独立左侧栏入口位置由客户端版本决定，目前尚未确认可固定）。<br />
      如果想用本地音频导入、B 站小窗或调色盘，随时回切 <code>adapters/codex/launch.cjs</code> 零侵入伴随浮窗（带 <code>/__ping</code> + <code>/__bye</code> 心跳，关窗几秒自动退出）；配套 Skill 也已默认优先走 <code>open_radio</code> 内嵌面板，按需拉起浮窗。
    </td>
  </tr>
</table>

## 目录结构

```text
fm-agent/
├── stations.json                    # 99/99 全 HTTPS 统一电台清单
├── src/radio.js                     # 全端共享播放内核、调色盘与无障碍 UI
├── vendor/hls.light.min.js          # 本地内置 HLS 解码器 (v1.5.18, Apache-2.0)
├── LICENSE                          # MIT 许可证
├── THIRD_PARTY_LICENSES.md          # 第三方组件许可（hls.js Apache-2.0 全文）
├── build.cjs                        # 单仓构建脚本（bundle / standalone / docs demo / Codex 台表同步）
├── install.bat                      # Windows 一键菜单安装入口（CRLF）
├── .agents/plugins/
│   └── marketplace.json             # Codex 仓库级本地插件市场清单
├── .github/                         # Issue 表单与 PR 检查清单
├── scripts/
│   ├── check.cjs                    # 零依赖静态校验、Codex 清单检查与 --live 台源探活
│   └── sidebar.test.cjs             # Codex MCP 面板与 stdio 协议离线测试
├── docs/
│   ├── index.html                   # GitHub Pages 在线试听引导页
│   ├── demo.html                    # 无心跳纯静态浏览器试听版
│   ├── preview-*.png                # 暗色 / 浅色 / B 站小窗预览截图
│   └── mascot/                      # 异色瞳猫娘表情包贴纸
├── adapters/
│   ├── antigravity/install.cjs      # Antigravity 双模式安装/卸载器
│   ├── dsh/install.cjs              # DSH 实验性安装/卸载器
│   ├── electron/install.cjs         # Antigravity Mode B / DSH 共享无损 ASAR 引擎
│   └── codex/
│       ├── sidebar/                 # Codex 本地 MCP 内嵌面板（Windows 实验版）
│       │   ├── .codex-plugin/plugin.json
│       │   ├── .mcp.json
│       │   ├── server.cjs           # JSON-RPC stdio MCP 服务与 UI 资源装配
│       │   ├── panel.html           # 轻量内嵌面板（搜索 / 地区筛选 / 收起 / 切台）
│       │   ├── audio.cjs            # 本机命名管道共享 ffplay.exe 播放进程
│       │   └── stations.json        # 构建时同步的台表副本
│       ├── launch.cjs               # Codex 零侵入本地回环浮窗启动器
│       ├── 打开迷你电台.cmd          # Windows 双击快捷启动
│       └── skill/SKILL.md           # Codex 原生 Skill 清单（优先 MCP 面板）
├── package.json                     # 零依赖 npm scripts 快捷入口
└── dist/
    ├── antigravity-fm-radio.bundle.js
    └── fm-radio-standalone.html
```

## 快速开始

### 方式一：Windows 一键菜单
双击根目录的 `install.bat`，按提示选数字就行：`1` Antigravity / `2` DSH（实验性）/ `3` Codex 迷你浮窗 / `4` 卸载 / `5` 校验。

### 方式二：命令行（Windows）

```bash
# 1. 重新构建 dist/ 与 docs/demo.html（改完 stations.json 或 src/radio.js 后执行）
node build.cjs

# 2. 安装 / 热更新到 Antigravity（支持 --dry-run / --uninstall / --resources <dir>）
node adapters/antigravity/install.cjs

# 3. 安装 / 卸载到 DSH（实验性，需先完全退出 DSH）
node adapters/dsh/install.cjs
node adapters/dsh/install.cjs --uninstall

# 4. 启动 Codex 零侵入迷你浮窗（关闭窗口自动退出）
node adapters/codex/launch.cjs
```

懒得记长命令？直接用 `npm run`（零依赖，连 `npm install` 都不用跑）：

```bash
npm run build                # 构建 dist/、docs/demo.html 与 Codex 插件台表副本
npm run check                # 静态校验清单、Codex 插件配置、语法、产物、图片与换行符
npm run check:live           # 静态校验 + 并发实测全部 99 台 HTTPS 可达性
npm test                     # 运行 Codex MCP 面板离线测试 (node --test)
npm run install:antigravity  # 安装 / 热更新 Antigravity
npm run install:dsh          # 安装到 DSH
npm run launch:codex         # 启动 Codex 独立迷你浮窗
npm run stop:codex-panel     # 停止 Codex MCP 后台共享播放进程
```

### Codex 本地 MCP 内嵌面板（Windows 实验版）
需要 Node.js 18+、支持本地插件的 Codex CLI 以及 `PATH` 中可用的 FFmpeg（含 `ffplay.exe`）。在仓库根目录运行：

```powershell
codex plugin marketplace add (Get-Location).Path
codex plugin add fm-radio@urlien-fm
codex plugin list -m urlien-fm --json
```

重启客户端或新建本地对话后，尝试说「打开 FM Agent 电台面板」。插件声明了 [全局侧栏和对话面板入口](https://developers.openai.com/plugins/build/extensions)，实际呈现位置由客户端决定（当前已实测可在对话内以 `inline` 卡片呈现，独立左侧栏入口尚未确认）。若宿主仅提供工具调用，可直接说「用 `radio_status` 查江苏新闻广播」「用 `radio_control` 播放 `js-news-937`」「停止电台」。台表更新后运行 `npm run build` 并重新安装插件；卸载前先执行 `npm run stop:codex-panel`，再运行 `codex plugin remove fm-radio@urlien-fm` 和 `codex plugin marketplace remove urlien-fm`。

### 启用 Codex Skill（可选）
把 `adapters/codex/skill/` 整个目录复制到 `%USERPROFILE%\.codex\skills\fm-agent\`。Skill 会优先调用 `open_radio` 内嵌面板；需要本地音频、B 站小窗或调色盘时，再拉起 `adapters/codex/launch.cjs` 独立迷你浮窗。

## 已知限制

- **Codex MCP 面板边界**：目前仅播放内置 99 个 HTTPS 台源（本地文件、B 站与调色盘保留在伴随浮窗中），需 `PATH` 中有 `ffplay.exe`；独立左侧栏入口与固定条位置取决于客户端宿主支持。播放中调整音量会重启 `ffplay.exe` 重连直播；关闭面板或切对话后后台继续播放（单次最长 6 小时），退出客户端前请点「停止」或运行 `npm run stop:codex-panel`（停止后空闲控制进程会自动退出）。

- **B 站小窗跨源限制**：受浏览器同源策略约束，主面板无法直接控制 `player.bilibili.com` iframe 内的音量或真暂停。播放 B 站音轨时主面板音量条会置灰，请在小窗内调音量；主面板播放键用于停止并关闭小窗。
- **Codex 浮窗端口隔离**：浏览器按端口区分 `IndexedDB` 本地存储。若默认 `17891` 端口被占用而自动切换到 `17892`，浮窗顶部会弹出提示，释放 `17891` 后即可找回原端口导入的本地歌单。
- **ASAR 完整性校验与严格 CSP**：开启 ASAR Integrity（Electron Fuses）的签名客户端不能使用 ASAR 注入；启用严格 `Content-Security-Policy` 的宿主页面可能拦截外部音频流或 B 站 iframe，此时建议改用独立浮窗或在线试听页。
- **公共直播流时效性**：99 个 HTTPS 台源均为公开广播流，发布前已全量探活通过，但上游地址随时可能调整或限速；遇到断流欢迎跑 `npm run check:live` 复检并提 Issue/PR。

## 扩充台源与投喂小鱼干

欢迎提交 PR 一起把电台列表塞得更丰富！编辑 `stations.json` 中的 `stations` 数组即可，单条格式如下：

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

小要求：`hls` 需为带 CORS 头（`Access-Control-Allow-Origin: *`）的真实可用 HTTPS `.m3u8` 清单与 `.ts`/`.aac` 音轨；`mp3` 需为可直接通过浏览器 `<audio>` 播放的 HTTPS 音频流（非 HTML 页面）。改完跑一遍 `node build.cjs` 与 `npm run check`（可加 `node scripts/check.cjs --live --id <slug>` 单台实测；注：`--live` 校验清单、CORS 头与首片可读性，最终出声仍取决于宿主编解码器）。

<table>
  <tr>
    <td width="108" align="center" valign="middle"><img src="docs/mascot/beg.png" width="92" alt="求投喂小鱼干" /></td>
    <td>
      <b>觉得这个小玩意儿写代码时挺解闷？</b><br />
      顺手点右上角 <b>Star</b> 当作投喂小鱼干吧～也欢迎丢个 Issue 推荐你深夜最爱听的宝藏台！<br />
      <sub>开源协议：<a href="LICENSE">MIT License</a> © 2026 urlien · 第三方组件：内置 hls.js v1.5.18 采用 Apache-2.0 协议，详见 <a href="THIRD_PARTY_LICENSES.md">THIRD_PARTY_LICENSES.md</a> · 在线试听：<a href="https://urlien.github.io/fm-agent/">urlien.github.io/fm-agent</a></sub>
    </td>
  </tr>
</table>
