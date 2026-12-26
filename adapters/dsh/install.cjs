'use strict';

/**
 * DSH (DeepSeek Desktop) 无损 FM Agent 安装 / 卸载器
 * 底层复用通用 Electron ASAR 安装器 adapters/electron/install.cjs
 *
 * 用法:
 *   node adapters/dsh/install.cjs [--dry-run] [--uninstall] [--resources <dir>]
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function findDshResourcesDir(customArg) {
  if (customArg && fs.existsSync(path.join(customArg, 'app.asar'))) return customArg;
  const roots = [
    process.env.DSH_DIR,
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'dsh'),
    path.join(process.env.LOCALAPPDATA || '', 'dsh'),
    'C:\\Program Files\\dsh',
    'D:\\dsh',
    '/Applications/DSH.app/Contents/Resources'
  ].filter(Boolean);
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    if (fs.existsSync(path.join(root, 'app.asar'))) return root;
    if (fs.existsSync(path.join(root, 'resources', 'app.asar'))) {
      return path.join(root, 'resources');
    }
    try {
      const appDirs = fs.readdirSync(root)
        .filter((d) => /^app-/i.test(d))
        .sort()
        .reverse();
      for (const d of appDirs) {
        const cand = path.join(root, d, 'resources');
        if (fs.existsSync(path.join(cand, 'app.asar'))) return cand;
      }
    } catch (_) {}
  }
  return null;
}

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const uninstall = argv.includes('--uninstall');
const resIdx = argv.indexOf('--resources');
const customRes = resIdx >= 0 ? argv[resIdx + 1] : null;

const resDir = findDshResourcesDir(customRes);
if (!resDir) {
  console.error('[!] 未找到 DSH 安装目录（resources/app.asar），可通过 --resources <路径> 或 DSH_DIR 手动指定。');
  process.exit(1);
}

const electronInstaller = path.resolve(__dirname, '..', 'electron', 'install.cjs');
const forwardArgs = [electronInstaller, '--name', 'dsh,deepseek', '--resources', resDir];
if (dryRun) forwardArgs.push('--dry-run');
if (uninstall) forwardArgs.push('--uninstall');
execFileSync(process.execPath, forwardArgs, { stdio: 'inherit' });
