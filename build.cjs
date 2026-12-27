'use strict';

/**
 * FM Agent — 单仓库全 Agent 构建脚本
 * 一份核心 (stations.json + vendor/hls.light.min.js + src/radio.js) 构建出:
 *   1. dist/antigravity-fm-radio.bundle.js  (Antigravity / DSH / 通用 Electron 共享核心)
 *   2. dist/fm-radio-standalone.html        (Codex / 浏览器零侵入独立迷你浮窗版)
 *
 * 用法:
 *   node build.cjs              # 仅构建 dist/ 产物
 *   node build.cjs --deploy     # 构建并自动热同步已安装的 Antigravity / DSH
 */

const fs = require('fs');
const path = require('path');

const baseDir = __dirname;
const stationsPath = path.join(baseDir, 'stations.json');
const hlsPath = path.join(baseDir, 'vendor', 'hls.light.min.js');
const srcPath = path.join(baseDir, 'src', 'radio.js');
const distDir = path.join(baseDir, 'dist');
const outPath = path.join(distDir, 'antigravity-fm-radio.bundle.js');
const standalonePath = path.join(distDir, 'fm-radio-standalone.html');

const stationsDoc = JSON.parse(fs.readFileSync(stationsPath, 'utf8'));
const stations = Array.isArray(stationsDoc.stations) ? stationsDoc.stations : [];
// Codex installs a self-contained copy of the plugin directory.
fs.copyFileSync(stationsPath, path.join(baseDir, 'adapters/codex/sidebar/stations.json'));
const hlsCode = fs.existsSync(hlsPath) ? fs.readFileSync(hlsPath, 'utf8') : '';
const radioCode = fs.readFileSync(srcPath, 'utf8');

const bundle = [
  `// FM Agent Portable Radio Bundle v${stationsDoc.version || 1}`,
  `// Built: ${new Date().toISOString()} | Stations: ${stations.length}`,
  `// Includes vendored hls.js v1.5.18 (Apache-2.0, https://github.com/video-dev/hls.js) — see THIRD_PARTY_LICENSES.md`,
  `(() => {`,
  `  window.__AG_FM_STATIONS = ${JSON.stringify(stations, null, 2)};`,
  `})();`,
  hlsCode ? `// --- vendored hls.light.min.js (v1.5.18, Apache-2.0) ---\n${hlsCode}\n` : '',
  `// --- radio core ---`,
  radioCode
].join('\n');

const safeInlineJs = bundle.replace(/<\/script/gi, '<\\/script');
const faviconData = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23f0893e' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M4.9 19.1C1 15.2 1 8.8 4.9 4.9'/%3E%3Cpath d='M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5'/%3E%3Ccircle cx='12' cy='12' r='2' fill='%23f0893e' stroke='none'/%3E%3Cpath d='M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5'/%3E%3Cpath d='M19.1 4.9C23 8.8 23 15.2 19.1 19.1'/%3E%3C/svg%3E";
const loopbackPingScript = `<script>
// Keep-alive ping when served by local loopback companion launcher (zero background daemon after window closes)
(() => {
  if (location.protocol !== 'http:' || (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost')) return;
  const ping = () => fetch('/__ping', { method: 'POST', keepalive: true }).catch(() => {});
  ping();
  setInterval(ping, 4000);
  window.addEventListener('beforeunload', () => {
    try { navigator.sendBeacon('/__bye'); } catch (_) {}
  });
})();
</script>`;
function buildStandaloneHtml(withLoopback) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="${faviconData}">
<title>FM Agent Radio</title>
<style>
  html {
    margin: 0;
    padding: 0;
    width: 100%;
    min-height: 100%;
    background: #1a1917;
    color: #eceae4;
    overflow-x: hidden;
  }
  body {
    margin: 0;
    padding: 8px;
    width: 100%;
    min-height: 100vh;
    background: #1a1917;
    color: #eceae4;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    box-sizing: border-box;
    transition: background-color 0.18s ease;
  }
</style>
</head>
<body>
<script>window.__AG_FM_STANDALONE = true;</script>
<script>
${safeInlineJs}
</script>
${withLoopback ? loopbackPingScript : ''}
</body>
</html>
`;
}
const standaloneHtml = buildStandaloneHtml(true);

fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(outPath, bundle, 'utf8');
fs.writeFileSync(standalonePath, standaloneHtml, 'utf8');
console.log(`[+] Built ${outPath} (${(Buffer.byteLength(bundle, 'utf8') / 1024).toFixed(1)} KB, ${stations.length} stations)`);
console.log(`[+] Built ${standalonePath} (${(Buffer.byteLength(standaloneHtml, 'utf8') / 1024).toFixed(1)} KB)`);

const docsDir = path.join(baseDir, 'docs');
if (fs.existsSync(docsDir)) {
  const demoHtmlPath = path.join(docsDir, 'demo.html');
  fs.writeFileSync(demoHtmlPath, buildStandaloneHtml(false), 'utf8');
  console.log(`[+] Synced live demo: ${demoHtmlPath}`);
}

function findAntigravityResources() {
  const envDir = process.env.ANTIGRAVITY_DIR;
  const candidates = [
    envDir && path.join(envDir, 'resources'),
    envDir,
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'resources'),
    path.join(process.env.LOCALAPPDATA || '', 'Antigravity', 'resources'),
    'C:\\Program Files\\Antigravity\\resources',
    'D:\\Antigravity\\resources',
    '/Applications/Antigravity.app/Contents/Resources'
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'app.asar')) || fs.existsSync(path.join(dir, 'custom-theme'))) {
      return dir;
    }
  }
  return null;
}

function findDshRadioDirs() {
  const found = [];
  const roots = [
    process.env.DSH_DIR,
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'dsh'),
    path.join(process.env.LOCALAPPDATA || '', 'dsh'),
    'C:\\Program Files\\dsh',
    'D:\\dsh'
  ].filter(Boolean);
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const direct = path.join(root, 'resources', 'fm-radio');
    if (fs.existsSync(direct)) found.push(direct);
    try {
      const appDirs = fs.readdirSync(root).filter((d) => /^app-/i.test(d)).sort().reverse();
      for (const d of appDirs) {
        const cand = path.join(root, d, 'resources', 'fm-radio');
        if (fs.existsSync(cand)) found.push(cand);
      }
    } catch (_) {}
  }
  return [...new Set(found)];
}

if (process.argv.includes('--deploy')) {
  const agRes = findAntigravityResources();
  if (agRes) {
    const customThemeDir = path.join(agRes, 'custom-theme');
    const fmRadioDir = path.join(agRes, 'fm-radio');
    if (fs.existsSync(customThemeDir)) {
      const currentJsPath = path.join(customThemeDir, 'current.js');
      const startMarker = '// === AG_FM_RADIO_START ===';
      const endMarker = '// === AG_FM_RADIO_END ===';
      const section = `${startMarker}\n${bundle}\n${endMarker}\n`;
      let existing = fs.existsSync(currentJsPath) ? fs.readFileSync(currentJsPath, 'utf8') : '';
      const s = existing.indexOf(startMarker);
      const e = s >= 0 ? existing.indexOf(endMarker, s + startMarker.length) : -1;
      if (s >= 0 && e > s) {
        existing = existing.slice(0, s).replace(/\s+$/, '') + '\n\n' + section + existing.slice(e + endMarker.length).replace(/^\s+/, '');
      } else {
        existing = existing.replace(/\s+$/, '') + '\n\n' + section;
      }
      fs.writeFileSync(currentJsPath, existing, 'utf8');
      console.log(`[+] Hot-deployed into Antigravity custom-theme: ${currentJsPath}`);
    }
    if (fs.existsSync(fmRadioDir)) {
      fs.copyFileSync(outPath, path.join(fmRadioDir, 'fm-radio.bundle.js'));
      console.log(`[+] Hot-synced into Antigravity fm-radio: ${fmRadioDir}`);
    }
  } else {
    console.log('[*] 未检测到已挂载的 Antigravity 目录，可使用 node adapters/antigravity/install.cjs 安装。');
  }

  for (const dshRadioDir of findDshRadioDirs()) {
    try {
      fs.copyFileSync(outPath, path.join(dshRadioDir, 'fm-radio.bundle.js'));
      console.log(`[+] Hot-synced into DSH: ${dshRadioDir}`);
    } catch (_) {}
  }
}
