'use strict';

/**
 * Antigravity 适配器（双模式自动识别）
 * - Mode A (热注入，零触碰 app.asar)：检测到 resources/custom-theme/ 目录时，直接更新 current.js 并支持 Ctrl+R 热刷新。
 * - Mode B (原版 Antigravity)：委托给通用 adapters/electron/install.cjs 做无损 ASAR 注入与自动备份。
 *
 * 用法:
 *   node adapters/antigravity/install.cjs [--dry-run] [--uninstall] [--resources <dir>]
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const START_MARKER = '// === AG_FM_RADIO_START ===';
const END_MARKER = '// === AG_FM_RADIO_END ===';

function findAntigravityResources(customArg) {
  if (customArg && fs.existsSync(customArg)) return customArg;
  const envDir = process.env.ANTIGRAVITY_DIR;
  const candidates = [
    envDir && path.join(envDir, 'resources'),
    envDir,
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'resources'),
    path.join(process.env.LOCALAPPDATA || '', 'Antigravity', 'resources'),
    'C:\\Program Files\\Antigravity\\resources',
    'D:\\Antigravity\\resources',
    '/Applications/Antigravity.app/Contents/Resources',
    '/opt/Antigravity/resources',
    '/usr/lib/antigravity/resources'
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'custom-theme')) || fs.existsSync(path.join(dir, 'app.asar'))) {
      return dir;
    }
  }
  return null;
}

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const uninstall = argv.includes('--uninstall');
const resIdx = argv.indexOf('--resources');
const customRes = resIdx >= 0 ? argv[resIdx + 1] : null;

const resDir = findAntigravityResources(customRes);
if (!resDir) {
  console.error('[!] 未自动检测到 Antigravity 安装目录，可通过 --resources <路径> 或 ANTIGRAVITY_DIR 指定。');
  process.exit(1);
}

const customThemeDir = path.join(resDir, 'custom-theme');
const currentJsPath = path.join(customThemeDir, 'current.js');
const sourceBundle = path.resolve(__dirname, '..', '..', 'dist', 'antigravity-fm-radio.bundle.js');

if (fs.existsSync(customThemeDir)) {
  console.log(`[*] 检测到 Antigravity custom-theme 热注入目录: ${customThemeDir} (Mode A · 零 ASAR 改动)`);
  if (!uninstall && !fs.existsSync(sourceBundle)) {
    console.error('[!] 缺少构建产物:', sourceBundle, '请先运行 node build.cjs');
    process.exit(1);
  }
  if (dryRun) {
    console.log(`[dry-run] 校验通过！Mode A 将${uninstall ? '移除' : '写入'} ${currentJsPath}`);
    process.exit(0);
  }

  let existing = fs.existsSync(currentJsPath) ? fs.readFileSync(currentJsPath, 'utf8') : '';
  const s = existing.indexOf(START_MARKER);
  const e = s >= 0 ? existing.indexOf(END_MARKER, s + START_MARKER.length) : -1;
  if (uninstall) {
    if (s >= 0 && e > s) {
      existing = existing.slice(0, s).replace(/\s+$/, '') + '\n' + existing.slice(e + END_MARKER.length).replace(/^\s+/, '');
      fs.writeFileSync(currentJsPath, existing, 'utf8');
      console.log('[+] 已从 Antigravity current.js 移除 FM Agent，按 Ctrl+R 生效。');
    } else {
      console.log('[*] current.js 中未发现 FM Agent 片段，无需卸载。');
    }
    process.exit(0);
  }

  const bundle = fs.readFileSync(sourceBundle, 'utf8');
  const section = `${START_MARKER}\n${bundle}\n${END_MARKER}\n`;
  if (s >= 0 && e > s) {
    existing = existing.slice(0, s).replace(/\s+$/, '') + '\n\n' + section + existing.slice(e + END_MARKER.length).replace(/^\s+/, '');
  } else {
    existing = existing.replace(/\s+$/, '') + '\n\n' + section;
  }
  fs.writeFileSync(currentJsPath, existing, 'utf8');
  console.log('[+] 已热部署至 Antigravity！按 Ctrl+R 刷新窗口即可生效。');
  process.exit(0);
}

// Mode B: Stock Antigravity -> universal ASAR hooker
console.log(`[*] 未检测到 custom-theme 目录，切换至 Mode B（原版 Antigravity 无损 ASAR 注入）`);
const electronInstaller = path.resolve(__dirname, '..', 'electron', 'install.cjs');
const forwardArgs = [electronInstaller, '--name', 'Antigravity', '--resources', resDir];
if (dryRun) forwardArgs.push('--dry-run');
if (uninstall) forwardArgs.push('--uninstall');
execFileSync(process.execPath, forwardArgs, { stdio: 'inherit' });
