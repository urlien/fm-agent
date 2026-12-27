'use strict';

/**
 * FM Agent — 零依赖仓库自检与台源校验脚本
 * 用法:
 *   node scripts/check.cjs                         # 静态校验 (清单/语法/产物/隐私/换行符)
 *   node scripts/check.cjs --live                  # 静态校验 + 并发实测全部 99 台 HTTPS 可达性
 *   node scripts/check.cjs --live --region 江苏    # 仅探活指定地区
 *   node scripts/check.cjs --live --id <slug>      # 仅探活指定台源
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const liveMode = argv.includes('--live');

function getArgValue(flag) {
  const idx = argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < argv.length) return argv[idx + 1];
  return null;
}

const filterRegion = getArgValue('--region');
const filterId = getArgValue('--id');

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
  console.error(`[FAIL] ${msg}`);
}

function ok(msg) {
  console.log(`[OK]   ${msg}`);
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readBytes(rel) {
  return fs.readFileSync(path.join(ROOT, rel));
}

// 1. Validate stations.json
let stations = [];
try {
  const raw = JSON.parse(readText('stations.json'));
  if (!raw || !Array.isArray(raw.stations) || raw.stations.length === 0) {
    fail('stations.json: missing non-empty stations array');
  } else {
    stations = raw.stations;
    const seenIds = new Set();
    const seenUrls = new Set();
    let stationErrs = 0;

    for (const [i, st] of stations.entries()) {
      const label = st && st.id ? `station[${st.id}]` : `station#${i}`;
      for (const field of ['id', 'name', 'freq', 'region', 'type']) {
        if (!st || typeof st[field] !== 'string' || !st[field].trim()) {
          fail(`${label}: missing or empty string field "${field}"`);
          stationErrs++;
        }
      }
      if (!st || (st.format !== 'hls' && st.format !== 'mp3')) {
        fail(`${label}: invalid format "${st && st.format}" (expected "hls" or "mp3")`);
        stationErrs++;
      }
      if (!st || typeof st.url !== 'string' || !st.url.startsWith('https://')) {
        fail(`${label}: url must start with https:// (got "${st && st.url}")`);
        stationErrs++;
      }
      if (st && st.id) {
        if (seenIds.has(st.id)) {
          fail(`${label}: duplicate id "${st.id}"`);
          stationErrs++;
        }
        seenIds.add(st.id);
      }
      if (st && st.url) {
        if (seenUrls.has(st.url)) {
          fail(`${label}: duplicate url "${st.url}"`);
          stationErrs++;
        }
        seenUrls.add(st.url);
      }
    }

    if (stationErrs === 0) {
      const regions = new Set(stations.map((s) => s.region)).size;
      ok(`stations.json valid (${stations.length} stations, ${regions} regions, 100% HTTPS, zero duplicates)`);
    }
  }
} catch (err) {
  fail(`stations.json: parse error - ${err.message}`);
}

if (readTextForSidebar('stations.json') !== readTextForSidebar('adapters/codex/sidebar/stations.json')) {
  fail('Codex sidebar stations out of date. Run npm run build.');
}
function readTextForSidebar(rel) {
  return JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')));
}

// 1b. Codex MCP plugin manifest & panel placeholder checks
let codexErrs = 0;
try {
  const mp = JSON.parse(readText('.agents/plugins/marketplace.json'));
  if (!Array.isArray(mp.plugins) || mp.plugins[0]?.source?.path !== './adapters/codex/sidebar') {
    fail('.agents/plugins/marketplace.json: plugins[0].source.path must be "./adapters/codex/sidebar"');
    codexErrs++;
  }
} catch (err) {
  fail(`.agents/plugins/marketplace.json: invalid JSON or missing - ${err.message}`);
  codexErrs++;
}
try {
  const pj = JSON.parse(readText('adapters/codex/sidebar/.codex-plugin/plugin.json'));
  if (pj.name !== 'fm-radio' || pj.mcpServers !== './.mcp.json') {
    fail('adapters/codex/sidebar/.codex-plugin/plugin.json: expected name="fm-radio" and mcpServers="./.mcp.json"');
    codexErrs++;
  }
} catch (err) {
  fail(`adapters/codex/sidebar/.codex-plugin/plugin.json: invalid JSON or missing - ${err.message}`);
  codexErrs++;
}
try {
  const mcp = JSON.parse(readText('adapters/codex/sidebar/.mcp.json'));
  if (mcp.mcpServers?.['fm-radio']?.command !== 'node') {
    fail('adapters/codex/sidebar/.mcp.json: expected mcpServers["fm-radio"].command === "node"');
    codexErrs++;
  }
} catch (err) {
  fail(`adapters/codex/sidebar/.mcp.json: invalid JSON or missing - ${err.message}`);
  codexErrs++;
}
const panelPath = path.join(ROOT, 'adapters/codex/sidebar/panel.html');
if (!fs.existsSync(panelPath) || !readText('adapters/codex/sidebar/panel.html').includes('/*STATIONS*/')) {
  fail('adapters/codex/sidebar/panel.html: missing file or /*STATIONS*/ placeholder');
  codexErrs++;
}
if (codexErrs === 0) {
  ok('Codex MCP plugin manifests and panel placeholder verified');
}

// 2. Syntax check all JS/CJS files
const JS_FILES = [
  'src/radio.js',
  'build.cjs',
  'scripts/check.cjs',
  'scripts/sidebar.test.cjs',
  'adapters/antigravity/install.cjs',
  'adapters/dsh/install.cjs',
  'adapters/electron/install.cjs',
  'adapters/codex/launch.cjs',
  'adapters/codex/sidebar/server.cjs',
  'adapters/codex/sidebar/audio.cjs',
  'dist/antigravity-fm-radio.bundle.js',
];

let jsErrs = 0;
for (const rel of JS_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    fail(`syntax check: missing file ${rel}`);
    jsErrs++;
    continue;
  }
  const res = spawnSync(process.execPath, ['--check', full], { encoding: 'utf8' });
  if (res.status !== 0) {
    fail(`syntax check failed: ${rel}\n${(res.stderr || res.stdout || '').trim()}`);
    jsErrs++;
  }
}
if (jsErrs === 0) {
  ok(`node --check passed (${JS_FILES.length} files)`);
}

// 3. Build artifacts & docs/demo.html safety
const ARTIFACTS = [
  'dist/antigravity-fm-radio.bundle.js',
  'dist/fm-radio-standalone.html',
  'docs/demo.html',
  'docs/index.html',
];
let artErrs = 0;
for (const rel of ARTIFACTS) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    fail(`artifact missing: ${rel}`);
    artErrs++;
  } else if (fs.statSync(full).size === 0) {
    fail(`artifact empty: ${rel}`);
    artErrs++;
  }
}
if (fs.existsSync(path.join(ROOT, 'docs/demo.html'))) {
  const demoHtml = readText('docs/demo.html');
  if (demoHtml.includes('/__ping') || demoHtml.includes('/__bye')) {
    fail('docs/demo.html must not contain loopback heartbeat endpoints (/__ping or /__bye)');
    artErrs++;
  }
}
if (artErrs === 0) {
  ok('artifacts present and docs/demo.html free of loopback heartbeat');
}

// 4. Verify README.md relative image references
try {
  const readme = readText('README.md');
  const imgMatches = [...readme.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
  const localImgs = [...new Set(imgMatches.filter((u) => !/^https?:\/\//i.test(u)))];
  let imgErrs = 0;
  for (const imgRel of localImgs) {
    if (!fs.existsSync(path.join(ROOT, imgRel))) {
      fail(`README.md references missing image: ${imgRel}`);
      imgErrs++;
    }
  }
  if (imgErrs === 0) {
    ok(`README.md local images verified (${localImgs.length} assets)`);
  }
} catch (err) {
  fail(`README.md check failed: ${err.message}`);
}

// 5. Cross-platform line ending hygiene
let eolErrs = 0;
const lfFiles = ['adapters/codex/launch-radio.sh'];
for (const rel of lfFiles) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(`line-ending check: missing ${rel}`);
    eolErrs++;
    continue;
  }
  if (readBytes(rel).includes(13)) {
    fail(`${rel}: contains CR (CRLF); shell scripts must use LF`);
    eolErrs++;
  }
}
const crlfFiles = ['install.bat', 'adapters/codex/打开迷你电台.cmd'];
for (const rel of crlfFiles) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(`line-ending check: missing ${rel}`);
    eolErrs++;
    continue;
  }
  const buf = readBytes(rel);
  let hasCRLF = false;
  let loneLF = false;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 10) {
      if (i > 0 && buf[i - 1] === 13) hasCRLF = true;
      else loneLF = true;
    }
  }
  if (!hasCRLF || loneLF) {
    fail(`${rel}: must use CRLF line endings (hasCRLF=${hasCRLF}, loneLF=${loneLF})`);
    eolErrs++;
  }
}
if (eolErrs === 0) {
  ok('line endings verified (LF for .sh, CRLF for .bat/.cmd)');
}

// 6. Third-party license compliance (hls.js Apache-2.0)
let licErrs = 0;
const thirdPartyPath = path.join(ROOT, 'THIRD_PARTY_LICENSES.md');
if (!fs.existsSync(thirdPartyPath)) {
  fail('THIRD_PARTY_LICENSES.md missing');
  licErrs++;
} else {
  const licText = readText('THIRD_PARTY_LICENSES.md');
  if (!licText.includes('Apache License') || !licText.includes('hls.js')) {
    fail('THIRD_PARTY_LICENSES.md must include Apache License and hls.js attribution');
    licErrs++;
  }
}
const bundlePath = path.join(ROOT, 'dist/antigravity-fm-radio.bundle.js');
if (fs.existsSync(bundlePath)) {
  const bundleHead = readText('dist/antigravity-fm-radio.bundle.js').slice(0, 1024);
  if (!bundleHead.includes('Apache-2.0')) {
    fail('dist/antigravity-fm-radio.bundle.js missing Apache-2.0 attribution header');
    licErrs++;
  }
}
if (licErrs === 0) {
  ok('third-party license notice verified (hls.js Apache-2.0)');
}

const TEST_ORIGIN = 'https://urlien.github.io';

function hasValidCors(res) {
  const acao = (res.headers.get('access-control-allow-origin') || '').trim();
  return acao === '*' || acao.toLowerCase() === TEST_ORIGIN;
}

function firstUriAfterStreamInf(lines) {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j] && !lines[j].startsWith('#')) return lines[j];
      }
    }
  }
  return null;
}

function firstMediaUri(lines) {
  for (const line of lines) {
    if (line && !line.startsWith('#')) return line;
  }
  return null;
}

async function fetchWithTimeout(url, opts, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    return { res, controller, timer };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function probeOne(st) {
  try {
    if (st.format === 'hls') {
      const s1 = await fetchWithTimeout(st.url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'Origin': TEST_ORIGIN,
          'User-Agent': 'fm-agent-check/1.0',
        },
      }, 8000);
      let res = s1.res;
      let text;
      try {
        if (!res.ok) {
          return { st, ok: false, reason: `HTTP ${res.status}` };
        }
        if (!hasValidCors(res)) {
          const acao = res.headers.get('access-control-allow-origin') || '(none)';
          return { st, ok: false, reason: `missing/invalid CORS header (ACAO=${acao})` };
        }
        text = await res.text();
      } finally {
        clearTimeout(s1.timer);
      }
      if (!text.includes('#EXTM3U')) {
        return { st, ok: false, reason: 'missing #EXTM3U header' };
      }

      let mediaUrl = res.url || st.url;
      let lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (text.includes('#EXT-X-STREAM-INF')) {
        const variantRel = firstUriAfterStreamInf(lines);
        if (!variantRel) {
          return { st, ok: false, reason: 'master playlist missing variant URI' };
        }
        mediaUrl = new URL(variantRel, mediaUrl).href;
        const s2 = await fetchWithTimeout(mediaUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            'Origin': TEST_ORIGIN,
            'User-Agent': 'fm-agent-check/1.0',
          },
        }, 8000);
        const res2 = s2.res;
        try {
          if (!res2.ok) {
            return { st, ok: false, reason: `variant playlist HTTP ${res2.status}` };
          }
          if (!hasValidCors(res2)) {
            const acao2 = res2.headers.get('access-control-allow-origin') || '(none)';
            return { st, ok: false, reason: `variant missing/invalid CORS (ACAO=${acao2})` };
          }
          text = await res2.text();
        } finally {
          clearTimeout(s2.timer);
        }
        if (!text.includes('#EXTM3U')) {
          return { st, ok: false, reason: 'variant missing #EXTM3U header' };
        }
        mediaUrl = res2.url || mediaUrl;
        lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      }

      const segRel = firstMediaUri(lines);
      if (!segRel) {
        return { st, ok: false, reason: 'media playlist has no segment URI' };
      }
      const segUrl = new URL(segRel, mediaUrl).href;
      const s3 = await fetchWithTimeout(segUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'Origin': TEST_ORIGIN,
          'Range': 'bytes=0-1023',
          'User-Agent': 'fm-agent-check/1.0',
        },
      }, 8000);
      const resSeg = s3.res;
      const segStatusOk = resSeg.ok;
      const segCorsOk = hasValidCors(resSeg);
      const segAcao = resSeg.headers.get('access-control-allow-origin') || '(none)';
      const segCt = (resSeg.headers.get('content-type') || '').toLowerCase();
      try { s3.controller.abort(); } catch (_) {}
      clearTimeout(s3.timer);
      if (!segStatusOk) {
        return { st, ok: false, reason: `first segment HTTP ${resSeg.status}` };
      }
      if (!segCorsOk) {
        return { st, ok: false, reason: `first segment missing/invalid CORS (ACAO=${segAcao})` };
      }
      if (segCt.startsWith('text/html')) {
        return { st, ok: false, reason: `first segment returned HTML (${segCt})` };
      }
      return { st, ok: true };
    } else {
      const s = await fetchWithTimeout(st.url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'Range': 'bytes=0-1023',
          'User-Agent': 'fm-agent-check/1.0',
        },
      }, 8000);
      const res = s.res;
      const validStatus = res.status === 200 || res.status === 206;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      try { s.controller.abort(); } catch (_) {}
      clearTimeout(s.timer);
      if (!validStatus) {
        return { st, ok: false, reason: `HTTP ${res.status}` };
      }
      if (ct.startsWith('text/html')) {
        return { st, ok: false, reason: `returned HTML instead of audio (${ct})` };
      }
      return { st, ok: true };
    }
  } catch (err) {
    return { st, ok: false, reason: err.name === 'AbortError' ? 'timeout (8s/step)' : err.message };
  }
}

async function runLiveProbes() {
  let targets = stations;
  if (filterRegion) targets = targets.filter((s) => s.region === filterRegion);
  if (filterId) targets = targets.filter((s) => s.id === filterId);

  if (targets.length === 0) {
    fail(`live probe: no stations matched filters (region=${filterRegion || '*'}, id=${filterId || '*'})`);
    return;
  }

  console.log(`\n[*] Probing ${targets.length} HTTPS station(s) with concurrency 8...`);
  const concurrency = 8;
  let idx = 0;
  let passCount = 0;
  const failures = [];

  async function worker() {
    while (idx < targets.length) {
      const cur = targets[idx++];
      const res = await probeOne(cur);
      if (res.ok) passCount++;
      else failures.push(res);
    }
  }

  const workers = [];
  for (let w = 0; w < Math.min(concurrency, targets.length); w++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  if (failures.length === 0) {
    ok(`live probe: ${passCount}/${targets.length} OK, 0 failed (verified HTTPS, CORS & first media segment for HLS, non-HTML stream response for MP3; final decoding still depends on host browser codecs)`);
  } else {
    for (const f of failures) {
      fail(`live probe [${f.st.id}] ${f.st.name} (${f.st.region}/${f.st.format}): ${f.reason}`);
    }
    console.error(`[FAIL] live probe summary: ${passCount}/${targets.length} OK, ${failures.length} failed`);
  }
}

(async () => {
  if (liveMode && stations.length > 0) {
    await runLiveProbes();
  }
  if (warnings.length > 0) {
    console.warn(`Warnings: ${warnings.length}`);
  }
  if (errors.length > 0) {
    console.error(`\nCheck failed with ${errors.length} error(s).`);
    process.exit(1);
  }
  console.log('\nAll checks passed.');
})();
