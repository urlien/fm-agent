'use strict';

/**
 * FM Agent — 共享无损 ASAR 安装 / 卸载引擎
 * 供 Antigravity（Mode B 原版无损注入）与 DSH（实验性）共用。
 * - 零依赖直接解析与重写 app.asar（保留未修改文件的 integrity 与 unpacked 标记）
 * - 自动读取 app.asar 内 package.json 的 main 字段，自动识别主进程入口
 * - 首次写入前自动备份 app.asar.fm-agent-backup
 * - 运行时动态读取 resources/fm-radio/fm-radio.bundle.js，后续升级电台免重打 ASAR
 * - 仅注入本地主应用窗口（过滤外部 https 登录/网页弹窗与 DevTools）
 * - 不支持启用 ASAR 完整性校验（Electron Fuses）的签名客户端
 *
 * 用法:
 *   node adapters/electron/install.cjs --resources <resourcesDir> [--name <AppName>] [--dry-run] [--uninstall]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, execSync } = require('child_process');

const BLOCK_SIZE = 4 * 1024 * 1024;
const MARKER_START = '/* === FM_AGENT_HOOK_START === */';
const MARKER_END = '/* === FM_AGENT_HOOK_END === */';
const LEGACY_MARKERS = [
  ['/* === AGENT_FM_RADIO_DSH_HOOK_START === */', '/* === AGENT_FM_RADIO_DSH_HOOK_END === */']
];

function computeIntegrity(buf) {
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const blocks = [];
  if (buf.length === 0) {
    blocks.push(crypto.createHash('sha256').update(Buffer.alloc(0)).digest('hex'));
  } else {
    for (let i = 0; i < buf.length; i += BLOCK_SIZE) {
      blocks.push(crypto.createHash('sha256').update(buf.subarray(i, i + BLOCK_SIZE)).digest('hex'));
    }
  }
  return { algorithm: 'SHA256', hash, blockSize: BLOCK_SIZE, blocks };
}

function readAsarFile(asarPath, relPath) {
  const data = fs.readFileSync(asarPath);
  if (data.length < 16 || data.readUInt32LE(0) !== 4) throw new Error('Invalid ASAR header');
  const headerSize = data.readUInt32LE(4);
  const jsonSize = data.readUInt32LE(12);
  if (headerSize < 8 || jsonSize > headerSize - 8 || 8 + headerSize > data.length) {
    throw new Error('Truncated ASAR header');
  }
  const payloadStart = 8 + headerSize;
  const header = JSON.parse(data.subarray(16, 16 + jsonSize).toString('utf8'));
  const parts = relPath.replace(/\\/g, '/').replace(/^\.\//, '').split('/').filter(Boolean);
  let node = header;
  for (const part of parts) {
    if (!node || !node.files || !node.files[part]) return null;
    node = node.files[part];
  }
  if (!node || node.files || node.unpacked || node.size === undefined || node.offset === undefined) {
    return null;
  }
  const off = Number(node.offset);
  return data.subarray(payloadStart + off, payloadStart + off + node.size);
}

function patchAsarArchive(sourceAsarPath, destAsarPath, modifierMap) {
  const data = fs.readFileSync(sourceAsarPath);
  if (data.length < 16 || data.readUInt32LE(0) !== 4) throw new Error('Invalid ASAR header');
  const headerSize = data.readUInt32LE(4);
  const jsonSize = data.readUInt32LE(12);
  if (headerSize < 8 || jsonSize > headerSize - 8 || 8 + headerSize > data.length) {
    throw new Error('Truncated ASAR header');
  }
  const payloadStart = 8 + headerSize;
  const header = JSON.parse(data.subarray(16, 16 + jsonSize).toString('utf8'));
  const bodyChunks = [];
  let currentOffset = 0;
  const modifiedFiles = new Map();

  function processNode(node, prefix, inheritedUnpacked) {
    for (const [name, entry] of Object.entries(node.files || {})) {
      const relPath = prefix ? `${prefix}/${name}` : name;
      const unpacked = Boolean(inheritedUnpacked || entry.unpacked);
      if (entry.files) {
        processNode(entry, relPath, unpacked);
      } else if (entry.link !== undefined || unpacked) {
        continue;
      } else {
        const origOffset = Number(entry.offset);
        let fileBuf = data.subarray(payloadStart + origOffset, payloadStart + origOffset + entry.size);
        if (modifierMap.has(relPath)) {
          const newText = modifierMap.get(relPath)(fileBuf.toString('utf8'));
          fileBuf = Buffer.from(newText, 'utf8');
          entry.size = fileBuf.length;
          entry.integrity = computeIntegrity(fileBuf);
          modifiedFiles.set(relPath, fileBuf);
        }
        entry.offset = String(currentOffset);
        bodyChunks.push(fileBuf);
        currentOffset += fileBuf.length;
      }
    }
  }

  processNode(header, '', false);
  const newJsonBuf = Buffer.from(JSON.stringify(header), 'utf8');
  const alignedJsonSize = Math.ceil(newJsonBuf.length / 4) * 4;
  const headerPre = Buffer.alloc(16 + alignedJsonSize);
  headerPre.writeUInt32LE(4, 0);
  headerPre.writeUInt32LE(8 + alignedJsonSize, 4);
  headerPre.writeUInt32LE(4 + alignedJsonSize, 8);
  headerPre.writeUInt32LE(newJsonBuf.length, 12);
  newJsonBuf.copy(headerPre, 16);

  fs.writeFileSync(destAsarPath, Buffer.concat([headerPre, ...bodyChunks]));
  return modifiedFiles;
}

function stripRange(source, startMarker, endMarker) {
  let text = source;
  while (true) {
    const s = text.indexOf(startMarker);
    const e = s >= 0 ? text.indexOf(endMarker, s + startMarker.length) : -1;
    if (s < 0 || e <= s) break;
    text = text.slice(0, s).replace(/\s+$/, '') + '\n' + text.slice(e + endMarker.length).replace(/^\s+/, '');
  }
  return text;
}

function stripAllHooks(source) {
  let text = stripRange(source, MARKER_START, MARKER_END);
  for (const [s, e] of LEGACY_MARKERS) {
    text = stripRange(text, s, e);
  }
  return text;
}

function resolveMainEntry(asarPath) {
  const pkgBuf = readAsarFile(asarPath, 'package.json');
  if (pkgBuf) {
    try {
      const pkg = JSON.parse(pkgBuf.toString('utf8'));
      if (pkg && typeof pkg.main === 'string' && pkg.main.trim()) {
        const normalized = pkg.main.replace(/\\/g, '/').replace(/^\.\//, '');
        if (readAsarFile(asarPath, normalized)) return { entry: normalized, isEsm: pkg.type === 'module' || normalized.endsWith('.mjs') };
        if (readAsarFile(asarPath, `${normalized}.js`)) return { entry: `${normalized}.js`, isEsm: pkg.type === 'module' };
      }
    } catch (_) {}
  }
  for (const cand of ['dist/main.js', 'lib/main.js', 'out/main.js', 'main.js', 'index.js']) {
    if (readAsarFile(asarPath, cand)) return { entry: cand, isEsm: false };
  }
  return null;
}

function isProcessRunning(appName) {
  if (!appName) return false;
  const names = String(appName)
    .split(',')
    .map((s) => s.trim().replace(/[^a-z0-9._-]/gi, ''))
    .filter(Boolean);
  if (!names.length) return false;
  if (process.platform === 'win32') {
    try {
      const out = execSync('tasklist /NH', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return names.some((n) => new RegExp(`(^|\\r?\\n)${n}[^\\r\\n]*\\.exe`, 'i').test(out));
    } catch (_) {
      return false;
    }
  }
  for (const n of names) {
    try {
      const out = execFileSync('pgrep', ['-fi', n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const pids = String(out || '')
        .split(/\r?\n/)
        .map((line) => parseInt(line.trim().split(/\s+/)[0], 10))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid && pid !== process.ppid);
      if (pids.length > 0) return true;
    } catch (err) {
      if (err && err.code === 'ENOENT') return false;
    }
  }
  return false;
}

function buildHookSnippet(isEsm) {
  if (isEsm) {
    return `
${MARKER_START}
;(async () => {
  try {
    const [{ app }, fs_, path_] = await Promise.all([import('electron'), import('fs'), import('path')]);
    if (app && typeof app.on === 'function') {
      app.on('web-contents-created', (_ev, wc) => {
        if (!wc || typeof wc.on !== 'function') return;
        wc.on('dom-ready', () => {
          try {
            if (wc.isDestroyed && wc.isDestroyed()) return;
            if (wc.getType && wc.getType() !== 'window') return;
            const url = typeof wc.getURL === 'function' ? String(wc.getURL() || '') : '';
            if (!/^(file:|app:|vscode-file:|vscode-webview:|http:\\/\\/(127\\.0\\.0\\.1|localhost)(:|\\/|$))/i.test(url)) return;
            const bundleFile = path_.join(process.resourcesPath, 'fm-radio', 'fm-radio.bundle.js');
            if (fs_.existsSync(bundleFile)) {
              const code = fs_.readFileSync(bundleFile, 'utf8');
              if (code && code.trim()) wc.executeJavaScript(code, true).catch(() => {});
            }
          } catch (_) {}
        });
      });
    }
  } catch (_) {}
})();
${MARKER_END}
`;
  }
  return `
${MARKER_START}
;(() => {
  try {
    const { app } = require('electron');
    const fs_ = require('fs');
    const path_ = require('path');
    if (app && typeof app.on === 'function') {
      app.on('web-contents-created', (_ev, wc) => {
        if (!wc || typeof wc.on !== 'function') return;
        wc.on('dom-ready', () => {
          try {
            if (wc.isDestroyed && wc.isDestroyed()) return;
            if (wc.getType && wc.getType() !== 'window') return;
            const url = typeof wc.getURL === 'function' ? String(wc.getURL() || '') : '';
            if (!/^(file:|app:|vscode-file:|vscode-webview:|http:\\/\\/(127\\.0\\.0\\.1|localhost)(:|\\/|$))/i.test(url)) return;
            const bundleFile = path_.join(process.resourcesPath, 'fm-radio', 'fm-radio.bundle.js');
            if (fs_.existsSync(bundleFile)) {
              const code = fs_.readFileSync(bundleFile, 'utf8');
              if (code && code.trim()) wc.executeJavaScript(code, true).catch(() => {});
            }
          } catch (_) {}
        });
      });
    }
  } catch (_) {}
})();
${MARKER_END}
`;
}

function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const uninstall = argv.includes('--uninstall');
  const resIdx = argv.indexOf('--resources');
  const nameIdx = argv.indexOf('--name');
  const resDir = resIdx >= 0 ? argv[resIdx + 1] : null;
  const appName = nameIdx >= 0 ? argv[nameIdx + 1] : 'ElectronApp';

  if (!resDir || !fs.existsSync(path.join(resDir, 'app.asar'))) {
    console.error('[!] 请通过 --resources <目录> 指定包含 app.asar 的 Electron resources 目录。');
    process.exit(1);
  }

  const asarPath = path.join(resDir, 'app.asar');
  const backupPath = path.join(resDir, 'app.asar.fm-agent-backup');
  const radioDir = path.join(resDir, 'fm-radio');
  const targetBundle = path.join(radioDir, 'fm-radio.bundle.js');
  const sourceBundle = path.resolve(__dirname, '..', '..', 'dist', 'antigravity-fm-radio.bundle.js');

  console.log(`[*] 目标应用: ${appName}`);
  console.log(`[*] resources 目录: ${resDir}`);

  if (!dryRun && isProcessRunning(appName)) {
    console.error(`[!] 检测到 ${appName} 正在运行，请先完全退出后再执行安装或卸载。`);
    process.exit(1);
  }

  if (!uninstall && !fs.existsSync(sourceBundle)) {
    console.error('[!] 缺少核心构建产物:', sourceBundle, '请先运行 node build.cjs');
    process.exit(1);
  }

  const resolved = resolveMainEntry(asarPath);
  if (!resolved) {
    console.error('[!] 未能在 app.asar 中识别主进程入口文件。');
    process.exit(1);
  }
  console.log(`[*] 识别主进程入口: ${resolved.entry} (${resolved.isEsm ? 'ESM' : 'CJS'})`);

  const workDir = dryRun ? fs.mkdtempSync(path.join(os.tmpdir(), 'fm-agent-dry-')) : resDir;
  const stagedAsar = path.join(workDir, 'app.asar.fm-staged');

  try {
    const mod = patchAsarArchive(asarPath, stagedAsar, new Map([
      [resolved.entry, (orig) => {
        const cleaned = stripAllHooks(orig);
        return uninstall ? cleaned : (cleaned.replace(/\s+$/, '') + '\n' + buildHookSnippet(resolved.isEsm));
      }]
    ]));

    const mainBuf = mod.get(resolved.entry);
    if (!mainBuf) throw new Error(`未能在 app.asar 中更新 ${resolved.entry}`);

    const tmpCheck = path.join(os.tmpdir(), `fm-agent-check-${Date.now()}.${resolved.isEsm ? 'mjs' : 'js'}`);
    fs.writeFileSync(tmpCheck, mainBuf);
    try {
      execFileSync(process.execPath, ['--check', tmpCheck]);
    } finally {
      try { fs.unlinkSync(tmpCheck); } catch (_) {}
    }

    if (dryRun) {
      console.log(`[dry-run] 校验通过！${appName} (${resolved.entry}) 语法无误（模式: ${uninstall ? '卸载' : '安装'}）。`);
      return;
    }

    if (!uninstall && !fs.existsSync(backupPath)) {
      fs.copyFileSync(asarPath, backupPath);
      console.log('[+] 已备份原版 app.asar 至:', backupPath);
    }

    fs.renameSync(stagedAsar, asarPath);
    if (uninstall) {
      console.log(`[+] 已从 ${appName} 无损移除 FM Agent 钩子！`);
    } else {
      fs.mkdirSync(radioDir, { recursive: true });
      fs.copyFileSync(sourceBundle, targetBundle);
      console.log(`[+] 已安装 FM Agent 插件至 ${appName}！重启客户端即可使用。`);
    }
  } finally {
    if (dryRun) {
      try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (_) {}
    } else if (fs.existsSync(stagedAsar)) {
      try { fs.unlinkSync(stagedAsar); } catch (_) {}
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = { findMainEntry: resolveMainEntry, patchAsarArchive, stripAllHooks };
