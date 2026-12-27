'use strict';

/**
 * Codex / 通用零侵入独立迷你浮窗启动器（本地回环，关闭窗口自动退出，零后台常驻）
 * 相比直接打开 file://:
 *   1. 提供稳定 http://127.0.0.1:<port>/ 源，确保 IndexedDB 本地 FLAC/MP3 持久化跨重启可用
 *   2. 修复 B 站 iframe 在 file:// 下的 Referer / 跨域限制
 *   3. 内置心跳检测（/__ping & /__bye），关闭迷你浮窗约 12s 后自动退出本进程
 *
 * 用法:
 *   node adapters/codex/launch.cjs [--port 17891] [--no-open]
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const argv = process.argv.slice(2);
const noOpen = argv.includes('--no-open');
const portIdx = argv.indexOf('--port');
const preferredPort = portIdx >= 0 ? Number(argv[portIdx + 1]) || 17891 : 17891;

const htmlPath = path.resolve(__dirname, '..', '..', 'dist', 'fm-radio-standalone.html');
if (!fs.existsSync(htmlPath)) {
  console.error('[!] 未找到构建产物:', htmlPath, '请先运行 node build.cjs');
  process.exit(1);
}

function findBrowserExecutable() {
  if (process.platform === 'win32') {
    const candidates = [
      path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  } else if (process.platform === 'darwin') {
    const candidates = [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  }
  return null;
}

function openMiniWindow(url) {
  const browser = findBrowserExecutable();
  if (browser) {
    const child = spawn(browser, [`--app=${url}`, '--window-size=336,560', '--no-first-run'], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    return browser;
  }
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
  return 'default-browser';
}

function checkExistingHealth(port) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: '/__health', timeout: 800 }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(res.statusCode === 200 && body.includes('fm-agent-ok')));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function startServerOnAvailablePort(startPort) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  let activePort = startPort;
  let lastSeen = Date.now();
  let hadClient = false;
  let byeTimer = null;

  function renderHtml() {
    let out = html;
    if (activePort !== startPort) {
      const warnBanner = `<div id="ag-fm-port-warn" role="status" style="width:100%;max-width:340px;margin:0 auto 8px;padding:7px 10px;border-radius:6px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.45);color:#fde68a;font-size:11.5px;line-height:1.45;box-sizing:border-box;">端口 ${startPort} 被占用，已改用 ${activePort}。原端口下的本地歌单需释放 ${startPort} 后可见。</div>`;
      out = out.replace('<body>', `<body>\n${warnBanner}`);
    }
    return out;
  }

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (urlPath === '/__health') {
      lastSeen = Date.now();
      if (byeTimer) { clearTimeout(byeTimer); byeTimer = null; }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('fm-agent-ok');
      return;
    }
    if (urlPath === '/__ping') {
      hadClient = true;
      lastSeen = Date.now();
      if (byeTimer) { clearTimeout(byeTimer); byeTimer = null; }
      res.writeHead(204);
      res.end();
      return;
    }
    if (urlPath === '/__bye') {
      if (byeTimer) clearTimeout(byeTimer);
      res.writeHead(204);
      res.end();
      // Give brief grace period for reload/navigation before auto-exit
      byeTimer = setTimeout(() => {
        if (Date.now() - lastSeen >= 2500) {
          server.close(() => process.exit(0));
          setTimeout(() => process.exit(0), 500).unref();
        }
      }, 3000);
      byeTimer.unref();
      return;
    }
    if (urlPath === '/' || urlPath === '/index.html') {
      try { html = fs.readFileSync(htmlPath, 'utf8'); } catch (_) {}
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderHtml());
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  // Periodic idle reaper: zero lingering daemon once window closes
  const reaper = setInterval(() => {
    const idleMs = Date.now() - lastSeen;
    if ((hadClient && idleMs > 12000) || (!hadClient && idleMs > 120000)) {
      clearInterval(reaper);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 500).unref();
    }
  }, 3000);
  reaper.unref();

  for (let p = startPort; p < startPort + 20; p++) {
    try {
      await new Promise((resolve, reject) => {
        const onErr = (err) => reject(err);
        server.once('error', onErr);
        server.listen(p, '127.0.0.1', () => {
          server.removeListener('error', onErr);
          activePort = p;
          resolve();
        });
      });
      return { server, port: p };
    } catch (err) {
      if (err && err.code === 'EADDRINUSE') continue;
      throw err;
    }
  }
  throw new Error('No available loopback port found in range');
}

(async () => {
  const alreadyUp = await checkExistingHealth(preferredPort);
  if (alreadyUp) {
    const url = `http://127.0.0.1:${preferredPort}/`;
    console.log(`[*] 检测到 FM Agent 服务已在运行: ${url}`);
    if (!noOpen) openMiniWindow(url);
    return;
  }

  const { port } = await startServerOnAvailablePort(preferredPort);
  const url = `http://127.0.0.1:${port}/`;
  console.log(`[+] FM Agent 独立浮窗服务已就绪: ${url}`);
  if (port !== preferredPort) {
    console.warn(`[!] 原端口 ${preferredPort} 被占用，已临时切换到 ${port}；浏览器按端口隔离 IndexedDB，释放 ${preferredPort} 后可恢复原本地歌单。`);
  }
  if (!noOpen) {
    const launcher = openMiniWindow(url);
    console.log(`[+] 已启动迷你浮窗 (${path.basename(launcher)})，关闭浮窗后服务将自动退出。`);
  }
})();
