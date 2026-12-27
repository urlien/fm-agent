// Antigravity Portable FM Radio Plugin
// Minimalist, theme-agnostic, single-button FM radio for Google Antigravity

(() => {
    if (window.__antigravityFmRadioLoaded) return;
    window.__antigravityFmRadioLoaded = true;

    const BUILTIN_STATIONS = Array.isArray(window.__AG_FM_STATIONS) ? window.__AG_FM_STATIONS : [];
    const STORAGE_KEY_STATION = 'ag_fm_last_station_id';
    const STORAGE_KEY_VOLUME = 'ag_fm_volume';
    const STORAGE_KEY_CUSTOM_LINKS = 'ag_fm_custom_links_v1';
    const STORAGE_KEY_THEME = 'ag_fm_theme_v1';
    const STORAGE_KEY_FLOAT_POS = 'ag_fm_float_pos_v1';
    const LOCAL_DB_NAME = 'ag_fm_local_radio_db';
    const LOCAL_DB_STORE = 'tracks';

    const DEFAULT_THEME = {
        bg: '#1a1917',
        accent: '#f0893e',
        opacity: 0.96
    };

    function loadThemePref() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_THEME);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_THEME };
            return {
                bg: /^#[0-9a-f]{6}$/i.test(parsed.bg) ? parsed.bg : DEFAULT_THEME.bg,
                accent: /^#[0-9a-f]{6}$/i.test(parsed.accent) ? parsed.accent : DEFAULT_THEME.accent,
                opacity: clampNumber(Number(parsed.opacity), 0.45, 1, DEFAULT_THEME.opacity)
            };
        } catch (_) {
            return { ...DEFAULT_THEME };
        }
    }

    function saveThemePref(t) {
        try {
            localStorage.setItem(STORAGE_KEY_THEME, JSON.stringify(t));
        } catch (_) {}
    }

    function hexToRgb(hex) {
        const clean = String(hex || '#12151c').replace('#', '');
        const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
        return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
        };
    }

    function isLightHex(hex) {
        const { r, g, b } = hexToRgb(hex);
        return (0.299 * r + 0.587 * g + 0.114 * b) > 168;
    }

    function srgbLuminance(hex) {
        const { r, g, b } = hexToRgb(hex);
        const chan = [r, g, b].map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
    }

    function contrastRatio(hexA, hexB) {
        const l1 = srgbLuminance(hexA);
        const l2 = srgbLuminance(hexB);
        const hi = Math.max(l1, l2);
        const lo = Math.min(l1, l2);
        return (hi + 0.05) / (lo + 0.05);
    }

    function ensureReadableAccent(accentHex, bgHex, minRatio = 4.6) {
        if (!isLightHex(bgHex)) return accentHex;
        let { r, g, b } = hexToRgb(accentHex);
        const toHex = () => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
        let candidate = toHex();
        for (let i = 0; i < 18 && contrastRatio(candidate, bgHex) < minRatio; i++) {
            r = Math.floor(r * 0.86);
            g = Math.floor(g * 0.86);
            b = Math.floor(b * 0.86);
            candidate = toHex();
        }
        return candidate;
    }

    function applyPanelTheme(el) {
        if (!el) return;
        const { bg, accent, opacity } = state.theme;
        const bgRgb = hexToRgb(bg);
        const acRgb = hexToRgb(accent);
        const light = isLightHex(bg);
        const accentText = ensureReadableAccent(accent, bg, 4.6);
        el.style.setProperty('--ag-fm-bg', `rgba(${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}, ${opacity})`);
        el.style.setProperty('--ag-fm-bar-bg', light ? 'rgba(15, 23, 42, 0.05)' : 'rgba(0, 0, 0, 0.24)');
        el.style.setProperty('--ag-fm-fg', light ? '#181715' : '#eceae4');
        el.style.setProperty('--ag-fm-muted', light ? '#57534c' : '#8a867d');
        el.style.setProperty('--ag-fm-border', light ? 'rgba(24, 23, 21, 0.14)' : 'rgba(255, 255, 255, 0.11)');
        el.style.setProperty('--ag-fm-surface', light ? 'rgba(24, 23, 21, 0.05)' : 'rgba(255, 255, 255, 0.055)');
        el.style.setProperty('--ag-fm-surface-hover', light ? 'rgba(24, 23, 21, 0.1)' : 'rgba(255, 255, 255, 0.11)');
        el.style.setProperty('--ag-fm-accent', accent);
        el.style.setProperty('--ag-fm-accent-text', accentText);
        el.style.setProperty('--ag-fm-warn', light ? '#9a5b00' : '#fbbf24');
        el.style.setProperty('--ag-fm-err', light ? '#b91c1c' : '#f87171');
        el.style.setProperty('--ag-fm-accent-bg', `rgba(${acRgb.r}, ${acRgb.g}, ${acRgb.b}, ${light ? 0.14 : 0.15})`);
        el.style.setProperty('--ag-fm-accent-border', `rgba(${acRgb.r}, ${acRgb.g}, ${acRgb.b}, 0.48)`);
        el.style.setProperty('--ag-fm-play-bg', accent);
        el.style.setProperty('--ag-fm-play-fg', isLightHex(accent) ? '#141311' : '#ffffff');
        if (window.__AG_FM_STANDALONE === true && document.body) {
            const shellBg = light ? '#ecebe6' : bg;
            const shellFg = light ? '#181715' : '#eceae4';
            document.documentElement.style.background = shellBg;
            document.body.style.background = shellBg;
            document.body.style.color = shellFg;
        }
    }

    let localStations = [];
    let customLinkStations = loadCustomLinks();
    let activeObjectUrl = null;
    let biliIframeHost = null;

    function loadCustomLinks() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_LINKS);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function saveCustomLinks() {
        try {
            localStorage.setItem(STORAGE_KEY_CUSTOM_LINKS, JSON.stringify(customLinkStations));
        } catch (_) {}
    }

    function parseUserLinkInput(rawInput) {
        const text = String(rawInput || '').trim();
        if (!text) return null;

        // 1. Check for Bilibili BV id (supports full share text like "【标题】 https://www.bilibili.com/video/BV...")
        const bvMatch = text.match(/BV[0-9A-Za-z]{10}/);
        if (bvMatch) {
            const bvid = bvMatch[0];
            const titleMatch = text.match(/【([^】]+)】/);
            const cleanTitle = (titleMatch ? titleMatch[1] : `B站 ${bvid}`).trim().slice(0, 48);
            return {
                id: `bili-${bvid}-${Date.now().toString(36).slice(-4)}`,
                name: cleanTitle,
                freq: 'B站',
                region: '自定',
                type: '自定 b站 bilibili 视频 音乐',
                format: 'bili',
                bvid,
                url: `https://www.bilibili.com/video/${bvid}`
            };
        }

        // 2. Direct audio / HLS URL
        const urlMatch = text.match(/https?:\/\/\S+/i);
        if (!urlMatch) return null;
        const url = urlMatch[0].replace(/[),.;\]]+$/, '');
        if (/^https?:\/\/b23\.tv\//i.test(url)) {
            return { __shortBili: true };
        }
        const prefixName = text.replace(urlMatch[0], '').replace(/[【】\[\]]/g, '').trim();
        let fallbackName = '自定义电台';
        try {
            const u = new URL(url);
            const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || u.hostname);
            fallbackName = seg.replace(/\.[^.]+$/, '') || u.hostname;
        } catch (_) {}
        const isHls = /\.m3u8(\?|$)/i.test(url);
        return {
            id: `link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            name: (prefixName || fallbackName).slice(0, 48),
            freq: isHls ? 'HLS' : 'URL',
            region: '自定',
            type: '自定 链接 在线 音乐',
            format: isHls ? 'hls' : 'mp3',
            url
        };
    }

    function addCustomLink(rawInput) {
        const st = parseUserLinkInput(rawInput);
        if (!st) return null;
        if (st.__shortBili) return { __shortBili: true };
        const existingIdx = customLinkStations.findIndex((item) =>
            (st.bvid && item.bvid === st.bvid) || (!st.bvid && item.url === st.url)
        );
        let target = st;
        if (existingIdx >= 0) {
            target = { ...customLinkStations[existingIdx], name: st.name || customLinkStations[existingIdx].name };
            customLinkStations = [target, ...customLinkStations.filter((_, i) => i !== existingIdx)];
        } else {
            customLinkStations = [st, ...customLinkStations];
        }
        saveCustomLinks();
        state.region = '自定';
        state.regionsOpen = false;
        state.linkBoxOpen = false;
        syncUI();
        playStation(target.id);
        return target;
    }

    function deleteCustomLink(id) {
        const wasCurrent = state.currentId === id;
        customLinkStations = customLinkStations.filter((s) => s.id !== id);
        saveCustomLinks();
        if (wasCurrent) {
            stopPlayback(true);
            const all = getAllStations();
            state.currentId = all[0] ? all[0].id : '';
            try { localStorage.setItem(STORAGE_KEY_STATION, state.currentId); } catch (_) {}
        }
        if (state.region === '自定' && customLinkStations.length === 0) {
            state.region = '全部';
        }
        syncUI();
    }

    function getAllStations() {
        return [...customLinkStations, ...localStations, ...BUILTIN_STATIONS];
    }

    function safeStorageGet(key) {
        try { return localStorage.getItem(key); } catch (_) { return null; }
    }

    const state = {
        currentId: safeStorageGet(STORAGE_KEY_STATION) || (BUILTIN_STATIONS[0] && BUILTIN_STATIONS[0].id) || '',
        region: '全部',
        query: '',
        regionsOpen: false,
        linkBoxOpen: false,
        paletteOpen: false,
        theme: loadThemePref(),
        playing: false,
        status: 'idle', // idle | loading | playing | error
        statusText: '已暂停',
        volume: clampNumber(parseFloat(safeStorageGet(STORAGE_KEY_VOLUME)), 0, 1, 0.7),
        muted: false,
        panelOpen: false
    };

    if (!getAllStations().some((s) => s.id === state.currentId) && !state.currentId.startsWith('local-') && BUILTIN_STATIONS.length > 0) {
        state.currentId = BUILTIN_STATIONS[0].id;
    }

    let localDbPromise = null;
    function openLocalDB() {
        if (localDbPromise) return localDbPromise;
        localDbPromise = new Promise((resolve, reject) => {
            if (!window.indexedDB) {
                localDbPromise = null;
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            const req = indexedDB.open(LOCAL_DB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(LOCAL_DB_STORE)) {
                    db.createObjectStore(LOCAL_DB_STORE, { keyPath: 'id' });
                }
            };
            req.onsuccess = (e) => {
                const db = e.target.result;
                db.onclose = () => { localDbPromise = null; };
                db.onversionchange = () => {
                    try { db.close(); } catch (_) {}
                    localDbPromise = null;
                };
                resolve(db);
            };
            req.onerror = () => {
                localDbPromise = null;
                reject(req.error);
            };
        });
        return localDbPromise;
    }

    const EXT_MIME_MAP = {
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        m4b: 'audio/mp4',
        mp4: 'audio/mp4',
        aac: 'audio/aac',
        flac: 'audio/flac',
        wav: 'audio/wav',
        ogg: 'audio/ogg',
        oga: 'audio/ogg',
        opus: 'audio/opus',
        webm: 'audio/webm',
        mka: 'audio/x-matroska',
        weba: 'audio/webm'
    };

    function parseAudioExt(filename) {
        const m = String(filename || '').match(/\.([a-z0-9]+)$/i);
        return m ? m[1].toLowerCase() : '';
    }

    async function loadLocalStationsFromDB() {
        try {
            const db = await openLocalDB();
            const list = await new Promise((resolve, reject) => {
                const tx = db.transaction(LOCAL_DB_STORE, 'readonly');
                const store = tx.objectStore(LOCAL_DB_STORE);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
            localStations = list
                .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0))
                .map((item) => ({
                    id: item.id,
                    name: item.name,
                    freq: (item.ext ? item.ext.toUpperCase() : 'LOCAL'),
                    region: '本地',
                    type: `本地 音乐 循环 ${item.ext || ''}`.trim(),
                    format: 'local'
                }));
            if (!getAllStations().some((s) => s.id === state.currentId) && BUILTIN_STATIONS.length > 0) {
                state.currentId = BUILTIN_STATIONS[0].id;
            }
            syncUI();
        } catch (e) {
            console.warn('[AG FM] Local DB load skipped:', e);
        }
    }

    async function getLocalBlobById(id) {
        const db = await openLocalDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(LOCAL_DB_STORE, 'readonly');
            const req = tx.objectStore(LOCAL_DB_STORE).get(id);
            req.onsuccess = () => resolve(req.result ? req.result.blob : null);
            req.onerror = () => reject(req.error);
        });
    }

    async function importLocalFiles(fileList) {
        const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
        if (!files.length) return;
        try {
            const db = await openLocalDB();
            const added = [];
            const baseTs = Date.now();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(LOCAL_DB_STORE, 'readwrite');
                const store = tx.objectStore(LOCAL_DB_STORE);
                files.forEach((file, idx) => {
                    const ext = parseAudioExt(file.name);
                    const cleanName = file.name.replace(/\.[^.]+$/, '').trim() || file.name;
                    const mime = file.type || EXT_MIME_MAP[ext] || '';
                    const blob = mime && !file.type ? file.slice(0, file.size, mime) : file;
                    const rec = {
                        id: `local-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                        name: cleanName,
                        ext,
                        blob,
                        addedAt: baseTs + idx
                    };
                    store.put(rec);
                    added.push({
                        id: rec.id,
                        name: rec.name,
                        freq: ext ? ext.toUpperCase() : 'LOCAL',
                        region: '本地',
                        type: `本地 音乐 循环 ${ext}`.trim(),
                        format: 'local'
                    });
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
            localStations = [...localStations, ...added];
            state.region = '本地';
            state.regionsOpen = false;
            syncUI();
            if (added.length > 0) {
                playStation(added[0].id);
            }
        } catch (e) {
            console.error('[AG FM] Import failed:', e);
            state.status = 'error';
            state.statusText = '导入失败';
            syncUI();
        }
    }

    async function deleteLocalStation(id) {
        try {
            const db = await openLocalDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(LOCAL_DB_STORE, 'readwrite');
                tx.objectStore(LOCAL_DB_STORE).delete(id);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (e) {
            console.warn('[AG FM] Delete local track error:', e);
        }
        const wasCurrent = state.currentId === id;
        localStations = localStations.filter((s) => s.id !== id);
        if (wasCurrent) {
            stopPlayback(true);
            const all = getAllStations();
            state.currentId = all[0] ? all[0].id : '';
            try { localStorage.setItem(STORAGE_KEY_STATION, state.currentId); } catch (_) {}
        }
        if (state.region === '本地' && localStations.length === 0) {
            state.region = '全部';
        }
        syncUI();
    }

    let audioEl = null;
    let hlsInstance = null;
    let loadTimeout = null;
    let stallTimeout = null;
    let stallRetries = 0;
    let panelEl = null;
    let triggerBtnEl = null;
    let attemptToken = 0;
    let activeAudioToken = 0;
    let lastListKey = '';
    let lastRegionsKey = '';
    let lastPanelHeight = 0;

    function clampNumber(val, min, max, fallback) {
        return Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;
    }

    function getCurrentStation() {
        const all = getAllStations();
        return all.find((s) => s.id === state.currentId) || all[0] || null;
    }

    function getFilteredStations() {
        const q = (state.query || '').trim().toLowerCase();
        return getAllStations().filter((s) => {
            if (state.region !== '全部' && s.region !== state.region) return false;
            if (!q) return true;
            return (
                (s.name && s.name.toLowerCase().includes(q)) ||
                (s.region && s.region.toLowerCase().includes(q)) ||
                (s.freq && s.freq.toLowerCase().includes(q)) ||
                (s.type && s.type.toLowerCase().includes(q))
            );
        });
    }

    function getRegions() {
        const order = [
            '全部', '自定', '本地', '特色', '央广',
            '江苏', '上海', '浙江', '安徽',
            '福建', '广东', '广西', '海南',
            '北京', '天津', '河北', '山西',
            '河南', '山东', '湖北', '湖南',
            '江西', '四川', '重庆', '云南',
            '贵州', '陕西', '甘肃', '宁夏',
            '青海', '新疆', '内蒙古',
            '辽宁', '吉林', '黑龙江'
        ];
        const present = new Set(getAllStations().map((s) => s.region).filter(Boolean));
        const result = ['全部'];
        for (const r of order.slice(1)) {
            if (present.has(r)) result.push(r);
        }
        for (const r of present) {
            if (!result.includes(r)) result.push(r);
        }
        return result;
    }

    function countRegion(reg) {
        const all = getAllStations();
        if (reg === '全部') return all.length;
        return all.filter((s) => s.region === reg).length;
    }

    function ensureAudio() {
        if (audioEl) return audioEl;
        audioEl = document.createElement('audio');
        audioEl.id = 'ag-fm-audio-engine';
        audioEl.preload = 'none';
        audioEl.volume = state.muted ? 0 : state.volume;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);

        audioEl.addEventListener('playing', () => {
            if (!activeAudioToken || activeAudioToken !== attemptToken) return;
            clearLoadTimeout();
            stallRetries = 0;
            state.playing = true;
            state.status = 'playing';
            const cur = getCurrentStation();
            state.statusText = cur && cur.format === 'local' ? 'LOCAL' : 'LIVE';
            syncUI();
        });

        audioEl.addEventListener('waiting', () => {
            if (!activeAudioToken || activeAudioToken !== attemptToken) return;
            if (state.playing || state.status === 'loading') {
                state.status = 'loading';
                state.statusText = '缓冲中';
                syncUI();
                clearStallTimeout();
                const token = activeAudioToken;
                stallTimeout = setTimeout(() => {
                    if (!token || token !== attemptToken) return;
                    if (state.status === 'loading') {
                        const cur = getCurrentStation();
                        if (cur && cur.format !== 'local' && cur.format !== 'bili' && stallRetries < 1) {
                            stallRetries++;
                            state.statusText = '重连中';
                            syncUI();
                            playStation(cur.id, true);
                            return;
                        }
                        state.playing = false;
                        state.status = 'error';
                        state.statusText = '流已中断';
                        syncUI();
                    }
                }, 18000);
            }
        });

        audioEl.addEventListener('pause', () => {
            if (!activeAudioToken || activeAudioToken !== attemptToken) return;
            clearStallTimeout();
            if (state.status !== 'loading' && state.status !== 'error') {
                state.playing = false;
                state.status = 'idle';
                state.statusText = '已暂停';
                syncUI();
            }
        });

        return audioEl;
    }

    function clearLoadTimeout() {
        if (loadTimeout) {
            clearTimeout(loadTimeout);
            loadTimeout = null;
        }
        clearStallTimeout();
    }

    function clearStallTimeout() {
        if (stallTimeout) {
            clearTimeout(stallTimeout);
            stallTimeout = null;
        }
    }

    function destroyHls() {
        if (hlsInstance) {
            try { hlsInstance.destroy(); } catch (_) {}
            hlsInstance = null;
        }
    }

    function revokeActiveObjectUrl() {
        if (activeObjectUrl) {
            try { URL.revokeObjectURL(activeObjectUrl); } catch (_) {}
            activeObjectUrl = null;
        }
    }

    function destroyBiliPlayer() {
        if (biliIframeHost) {
            try { biliIframeHost.remove(); } catch (_) {}
            biliIframeHost = null;
        }
    }

    function stopPlayback(updateState = true) {
        attemptToken++;
        activeAudioToken = 0;
        clearLoadTimeout();
        destroyHls();
        destroyBiliPlayer();
        revokeActiveObjectUrl();
        if (audioEl) {
            try {
                audioEl.onended = null;
                audioEl.pause();
                audioEl.removeAttribute('src');
                audioEl.load();
            } catch (_) {}
        }
        if (updateState) {
            state.playing = false;
            state.status = 'idle';
            state.statusText = '已暂停';
            syncUI();
        }
    }

    function startStream(url, format, token, onFail) {
        const audio = ensureAudio();
        activeAudioToken = token;
        clearLoadTimeout();
        destroyHls();

        audio.volume = state.muted ? 0 : state.volume;

        loadTimeout = setTimeout(() => {
            if (token !== attemptToken) return;
            if (state.status === 'loading') {
                onFail('连接超时');
            }
        }, 18000);

        const isHls = format === 'hls' || /\.m3u8(\?|$)/i.test(url);

        if (isHls) {
            const HlsCtor = window.Hls;
            if (HlsCtor && typeof HlsCtor.isSupported === 'function' && HlsCtor.isSupported()) {
                const hls = new HlsCtor({
                    enableWorker: false,
                    lowLatencyMode: false,
                    liveSyncDurationCount: 4,
                    liveMaxLatencyDurationCount: 10,
                    backBufferLength: 20,
                    maxBufferLength: 30,
                    manifestLoadingTimeOut: 15000,
                    manifestLoadingMaxRetry: 3,
                    levelLoadingTimeOut: 15000,
                    levelLoadingMaxRetry: 3,
                    fragLoadingTimeOut: 20000,
                    fragLoadingMaxRetry: 4
                });
                hlsInstance = hls;
                let mediaRecoveries = 0;
                hls.on(HlsCtor.Events.ERROR, (_ev, data) => {
                    if (token !== attemptToken) return;
                    if (data && data.fatal) {
                        if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
                            mediaRecoveries++;
                            hls.recoverMediaError();
                            return;
                        }
                        destroyHls();
                        onFail('流加载失败');
                    }
                });
                hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
                    if (token !== attemptToken) return;
                    audio.play().catch(() => {
                        if (token !== attemptToken) return;
                        onFail('播放被拦截');
                    });
                });
                hls.loadSource(url);
                hls.attachMedia(audio);
                return;
            }
            if (audio.canPlayType('application/vnd.apple.mpegurl')) {
                audio.src = url;
                audio.play().catch(() => {
                    if (token !== attemptToken) return;
                    onFail('播放失败');
                });
                return;
            }
            onFail('不支持 HLS');
            return;
        }

        // Direct MP3 / AAC HTTP stream
        const onNativeErr = () => {
            audio.removeEventListener('error', onNativeErr);
            if (token !== attemptToken) return;
            onFail('连接失败');
        };
        audio.addEventListener('error', onNativeErr, { once: true });
        audio.src = url;
        audio.play().catch(() => {
            if (token !== attemptToken) return;
            onFail('播放失败');
        });
    }

    function playLocalTrack(station, token) {
        const audio = ensureAudio();
        activeAudioToken = token;
        getLocalBlobById(station.id)
            .then((blob) => {
                if (token !== attemptToken) return;
                if (!blob) {
                    state.playing = false;
                    state.status = 'error';
                    state.statusText = '文件已丢失';
                    syncUI();
                    return;
                }
                revokeActiveObjectUrl();
                activeObjectUrl = URL.createObjectURL(blob);
                audio.volume = state.muted ? 0 : state.volume;
                audio.onended = () => {
                    if (token !== attemptToken) return;
                    if (localStations.length <= 1) {
                        audio.currentTime = 0;
                        audio.play().catch(() => {});
                    } else {
                        const idx = localStations.findIndex((s) => s.id === station.id);
                        const next = localStations[(idx + 1) % localStations.length];
                        if (next) playStation(next.id);
                    }
                };
                audio.src = activeObjectUrl;
                audio.play().catch((err) => {
                    if (token !== attemptToken) return;
                    state.playing = false;
                    state.status = 'error';
                    state.statusText = err && err.name === 'NotSupportedError' ? '格式不支持' : '播放失败';
                    syncUI();
                });
            })
            .catch(() => {
                if (token !== attemptToken) return;
                state.playing = false;
                state.status = 'error';
                state.statusText = '读取失败';
                syncUI();
            });
    }

    function playBiliStation(station, token) {
        destroyBiliPlayer();
        const isStandalone = window.__AG_FM_STANDALONE === true;
        const host = document.createElement('div');
        host.id = 'ag-fm-bili-host';
        host.style.cssText = isStandalone
            ? 'width:100%;max-width:340px;margin:8px auto 0;border-radius:6px;overflow:hidden;border:1px solid rgba(255,255,255,0.16);box-shadow:0 8px 22px rgba(0,0,0,0.4);background:#11141a;color:#e5e7eb;font-family:inherit;font-size:11px;user-select:none;'
            : 'position:fixed;right:12px;bottom:12px;width:248px;z-index:999997;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,0.16);box-shadow:0 10px 28px rgba(0,0,0,0.55);background:#11141a;color:#e5e7eb;font-family:inherit;font-size:11px;user-select:none;';

        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;height:24px;padding:0 6px 0 9px;background:rgba(255,255,255,0.06);border-bottom:1px solid rgba(255,255,255,0.08);';

        const label = document.createElement('span');
        label.textContent = station.name || `B站 ${station.bvid}`;
        label.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;opacity:0.82;font-size:10px;';

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;align-items:center;gap:2px;flex-shrink:0;';

        const minBtn = document.createElement('button');
        minBtn.type = 'button';
        minBtn.textContent = '—';
        minBtn.title = '收起画面（后台继续播）';
        minBtn.style.cssText = 'background:transparent;border:none;color:#cbd5e1;cursor:pointer;width:20px;height:20px;border-radius:4px;font-size:11px;line-height:1;display:inline-flex;align-items:center;justify-content:center;';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '×';
        closeBtn.title = '关闭并停止播放';
        closeBtn.style.cssText = 'background:transparent;border:none;color:#cbd5e1;cursor:pointer;width:20px;height:20px;border-radius:4px;font-size:14px;line-height:1;display:inline-flex;align-items:center;justify-content:center;';

        const frameWrap = document.createElement('div');
        const expandedHeight = isStandalone ? '168px' : '140px';
        frameWrap.style.cssText = `width:100%;height:${expandedHeight};background:#000;`;

        const iframe = document.createElement('iframe');
        iframe.src = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(station.bvid)}&page=1&high_quality=0&danmaku=0&autoplay=1`;
        iframe.allow = 'autoplay; fullscreen';
        iframe.setAttribute('scrolling', 'no');
        iframe.setAttribute('frameborder', '0');
        iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;';
        frameWrap.appendChild(iframe);

        let collapsed = false;
        minBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            collapsed = !collapsed;
            frameWrap.style.height = collapsed ? '0px' : expandedHeight;
            minBtn.textContent = collapsed ? '▢' : '—';
            minBtn.title = collapsed ? '展开小窗' : '收起画面（后台继续播）';
        });
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            stopPlayback(true);
        });

        actions.appendChild(minBtn);
        actions.appendChild(closeBtn);
        bar.appendChild(label);
        bar.appendChild(actions);
        host.appendChild(bar);
        host.appendChild(frameWrap);
        document.body.appendChild(host);
        biliIframeHost = host;
        if (token !== attemptToken) return;
        state.playing = true;
        state.status = 'playing';
        state.statusText = 'B站';
        syncUI();
    }

    function playStation(stationId, isAutoRetry = false) {
        const station = getAllStations().find((s) => s.id === stationId) || getCurrentStation();
        if (!station) return;

        if (!isAutoRetry) stallRetries = 0;
        state.currentId = station.id;
        try { localStorage.setItem(STORAGE_KEY_STATION, station.id); } catch (_) {}

        stopPlayback(false);
        const token = ++attemptToken;
        state.playing = true;
        state.status = 'loading';
        state.statusText = isAutoRetry ? '重连中' : (station.format === 'local' ? '读取中' : '连接中');
        syncUI();

        if (station.format === 'bili') {
            playBiliStation(station, token);
            return;
        }

        if (station.format === 'local') {
            playLocalTrack(station, token);
            return;
        }

        startStream(station.url, station.format, token, (reason) => {
            if (token !== attemptToken) return;
            if (station.fallbackUrl) {
                state.status = 'loading';
                state.statusText = '切备用源';
                syncUI();
                startStream(
                    station.fallbackUrl,
                    station.fallbackFormat || 'hls',
                    token,
                    (fallbackReason) => {
                        if (token !== attemptToken) return;
                        state.playing = false;
                        state.status = 'error';
                        state.statusText = fallbackReason || reason;
                        syncUI();
                    }
                );
            } else {
                state.playing = false;
                state.status = 'error';
                state.statusText = reason;
                syncUI();
            }
        });
    }

    function togglePlay() {
        if (state.playing || state.status === 'loading') {
            stopPlayback(true);
        } else {
            playStation(state.currentId);
        }
    }

    function stepStation(delta) {
        const list = getFilteredStations();
        if (!list.length) return;
        const idx = list.findIndex((s) => s.id === state.currentId);
        const nextIdx = idx < 0
            ? (delta < 0 ? list.length - 1 : 0)
            : (idx + delta + list.length) % list.length;
        playStation(list[nextIdx].id);
    }

    function setVolume(val) {
        state.volume = clampNumber(val, 0, 1, 0.7);
        state.muted = state.volume === 0;
        try { localStorage.setItem(STORAGE_KEY_VOLUME, String(state.volume)); } catch (_) {}
        if (audioEl) audioEl.volume = state.muted ? 0 : state.volume;
        syncUI();
    }

    function toggleMute() {
        state.muted = !state.muted;
        if (!state.muted && state.volume === 0) state.volume = 0.5;
        if (audioEl) audioEl.volume = state.muted ? 0 : state.volume;
        syncUI();
    }

    const RADIO_ICON_SVG = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
            <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
            <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>
            <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
            <path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/>
        </svg>
    `;

    const ICONS = {
        palette: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".7" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".7" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".7" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".7" fill="currentColor"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A4.6 4.6 0 0 0 22 10.8C22 5.9 17.5 2 12 2Z"/></svg>',
        close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
        prev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6v12"/><path d="M18 6l-8 6 8 6V6z"/></svg>',
        next: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6v12"/><path d="M6 6l8 6-8 6V6z"/></svg>',
        play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>',
        pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
        volOn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
        volOff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M22 9l-6 6M16 9l6 6"/></svg>',
        link: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
        upload: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>'
    };

    function ensureStyles() {
        if (document.getElementById('ag-fm-radio-styles')) return;
        const style = document.createElement('style');
        style.id = 'ag-fm-radio-styles';
        style.textContent = `
            #ag-fm-trigger-btn {
                position: relative;
                width: 28px;
                height: 28px;
                padding: 0;
                align-self: center;
                flex-shrink: 0;
                -webkit-app-region: no-drag;
            }
            #ag-fm-trigger-btn .ag-fm-dot {
                position: absolute;
                right: 3px;
                top: 3px;
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background: #34d399;
                box-shadow: 0 0 6px rgba(52, 211, 153, 0.85);
                opacity: 0;
                transform: scale(0.6);
                transition: opacity 0.18s ease, transform 0.18s ease;
                pointer-events: none;
            }
            #ag-fm-trigger-btn[data-state="playing"] .ag-fm-dot {
                opacity: 1;
                transform: scale(1);
            }
            #ag-fm-trigger-btn[data-state="loading"] .ag-fm-dot {
                opacity: 1;
                background: #fbbf24;
                box-shadow: 0 0 6px rgba(251, 191, 36, 0.85);
                animation: agFmPulse 0.9s ease-in-out infinite alternate;
            }
            @keyframes agFmPulse {
                from { opacity: 0.35; transform: scale(0.8); }
                to { opacity: 1; transform: scale(1.1); }
            }

            #ag-fm-panel {
                position: fixed;
                z-index: 999998;
                width: 304px;
                max-width: calc(100vw - 20px);
                background: var(--ag-fm-bg, rgba(26, 25, 23, 0.96));
                color: var(--ag-fm-fg, #eceae4);
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.12));
                border-radius: 6px;
                box-shadow: 0 18px 42px rgba(0, 0, 0, 0.52);
                backdrop-filter: blur(18px);
                -webkit-backdrop-filter: blur(18px);
                padding: 0;
                overflow: hidden;
                font-family: inherit;
                font-size: 12px;
                user-select: none;
                box-sizing: border-box;
                animation: agFmFadeIn 0.13s cubic-bezier(0.16, 1, 0.3, 1);
            }
            #ag-fm-panel * { box-sizing: border-box; }
            @keyframes agFmFadeIn {
                from { opacity: 0; transform: translateY(5px) scale(0.985); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }

            .ag-fm-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                height: 30px;
                padding: 0 8px 0 12px;
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.24));
                border-bottom: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-kicker {
                display: flex;
                align-items: center;
                gap: 7px;
                font-family: "Cascadia Mono", "JetBrains Mono", Consolas, monospace;
                font-size: 10.5px;
                letter-spacing: 0.08em;
                color: var(--ag-fm-muted, #8a867d);
                white-space: nowrap;
                min-width: 0;
            }
            .ag-fm-led {
                width: 6px;
                height: 6px;
                background: var(--ag-fm-muted, #8a867d);
                flex-shrink: 0;
                transition: background 0.18s ease, box-shadow 0.18s ease;
            }
            .ag-fm-led[data-state="playing"] {
                background: var(--ag-fm-accent, #f0893e);
                box-shadow: 0 0 8px var(--ag-fm-accent, #f0893e);
            }
            .ag-fm-led[data-state="loading"] {
                background: #fbbf24;
                animation: agFmPulse 0.8s ease-in-out infinite alternate;
            }
            .ag-fm-led[data-state="error"] {
                background: #ef4444;
            }
            .ag-fm-badge {
                white-space: nowrap;
                color: var(--ag-fm-muted, #8a867d);
            }
            .ag-fm-badge[data-state="playing"] { color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e)); }
            .ag-fm-badge[data-state="loading"] { color: var(--ag-fm-warn, #fbbf24); }
            .ag-fm-badge[data-state="error"] { color: var(--ag-fm-err, #f87171); }
            .ag-fm-head-actions {
                display: flex;
                align-items: center;
                gap: 2px;
                flex-shrink: 0;
            }
            .ag-fm-ic-btn {
                background: transparent;
                border: 1px solid transparent;
                color: var(--ag-fm-muted, #8a867d);
                cursor: pointer;
                width: 24px;
                height: 24px;
                border-radius: 3px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                padding: 0;
                transition: all 0.14s ease;
            }
            .ag-fm-ic-btn:hover {
                color: var(--ag-fm-fg, #eceae4);
                background: var(--ag-fm-surface-hover, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-ic-btn.active {
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
                border-color: var(--ag-fm-accent-border, rgba(240, 137, 62, 0.45));
                background: var(--ag-fm-accent-bg, rgba(240, 137, 62, 0.15));
            }

            .ag-fm-body {
                padding: 12px 12px 10px;
            }
            .ag-fm-now {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 10px;
            }
            .ag-fm-title {
                font-size: 15px;
                font-weight: 600;
                line-height: 1.3;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                min-width: 0;
                flex: 1;
            }
            .ag-fm-sub {
                font-family: "Cascadia Mono", "JetBrains Mono", Consolas, monospace;
                font-size: 11px;
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
                white-space: nowrap;
                flex-shrink: 0;
            }

            .ag-fm-controls {
                display: flex;
                align-items: center;
                gap: 5px;
                padding-bottom: 10px;
                margin-bottom: 10px;
                border-bottom: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-btn {
                background: var(--ag-fm-surface, rgba(255, 255, 255, 0.06));
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
                color: inherit;
                border-radius: 4px;
                height: 28px;
                width: 28px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                flex-shrink: 0;
                padding: 0;
                transition: border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
            }
            .ag-fm-btn:hover {
                border-color: var(--ag-fm-accent-border, rgba(240, 137, 62, 0.45));
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
            }
            .ag-fm-btn:active { transform: scale(0.95); }
            .ag-fm-btn-play {
                width: 34px;
                height: 28px;
                border-radius: 4px;
                background: var(--ag-fm-play-bg, #f0893e);
                color: var(--ag-fm-play-fg, #141311);
                border: 1px solid var(--ag-fm-play-bg, #f0893e);
            }
            .ag-fm-btn-play:hover {
                color: var(--ag-fm-play-fg, #141311);
                opacity: 0.9;
            }

            .ag-fm-vol {
                flex: 1;
                display: flex;
                align-items: center;
                gap: 6px;
                min-width: 0;
                margin-left: 4px;
            }
            .ag-fm-mute {
                background: transparent;
                border: none;
                color: var(--ag-fm-muted, #8a867d);
                cursor: pointer;
                padding: 2px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
            }
            .ag-fm-mute:hover { color: var(--ag-fm-fg, #eceae4); }
            .ag-fm-slider {
                flex: 1;
                min-width: 0;
                height: 3px;
                accent-color: var(--ag-fm-accent, #f0893e);
                cursor: pointer;
            }
            .ag-fm-vol-pct {
                font-family: "Cascadia Mono", "JetBrains Mono", Consolas, monospace;
                font-size: 10.5px;
                color: var(--ag-fm-muted, #8a867d);
                width: 30px;
                text-align: right;
                font-variant-numeric: tabular-nums;
                flex-shrink: 0;
            }

            .ag-fm-palette-box {
                display: flex;
                flex-direction: column;
                gap: 7px;
                margin-bottom: 10px;
                padding: 8px 9px;
                border-radius: 4px;
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.24));
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-palette-box[hidden] { display: none; }
            .ag-fm-pal-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                font-size: 11px;
            }
            .ag-fm-pal-row > span:first-child {
                color: var(--ag-fm-muted, #8a867d);
                flex-shrink: 0;
                width: 32px;
                white-space: nowrap;
            }
            .ag-fm-swatches {
                display: flex;
                align-items: center;
                gap: 6px;
                flex: 1;
            }
            .ag-fm-swatch {
                width: 15px;
                height: 15px;
                border-radius: 50%;
                border: 1.5px solid rgba(255, 255, 255, 0.25);
                cursor: pointer;
                padding: 0;
                flex-shrink: 0;
                transition: transform 0.12s ease;
            }
            .ag-fm-swatch:hover { transform: scale(1.14); }
            .ag-fm-swatch.active {
                box-shadow: 0 0 0 2px var(--ag-fm-accent, #f0893e);
            }
            .ag-fm-color-pick {
                width: 18px;
                height: 16px;
                border: none;
                background: transparent;
                padding: 0;
                cursor: pointer;
                flex-shrink: 0;
            }
            .ag-fm-pal-alpha {
                flex: 1;
                min-width: 0;
                height: 3px;
                accent-color: var(--ag-fm-accent, #f0893e);
                cursor: pointer;
            }
            .ag-fm-pal-reset {
                background: transparent;
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.14));
                color: var(--ag-fm-muted, #8a867d);
                border-radius: 3px;
                padding: 1px 6px;
                font-size: 11px;
                cursor: pointer;
                white-space: nowrap;
                flex-shrink: 0;
            }
            .ag-fm-pal-reset:hover { color: var(--ag-fm-fg, #eceae4); }

            .ag-fm-filter-row {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-bottom: 8px;
            }
            .ag-fm-region-toggle {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                height: 28px;
                padding: 0 9px;
                border-radius: 4px;
                border: 1px solid var(--ag-fm-accent-border, rgba(240, 137, 62, 0.45));
                background: var(--ag-fm-accent-bg, rgba(240, 137, 62, 0.15));
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
                font-size: 12px;
                cursor: pointer;
                white-space: nowrap;
                flex-shrink: 0;
                transition: background 0.14s ease;
            }
            .ag-fm-region-toggle:hover { opacity: 0.9; }
            .ag-fm-region-caret {
                font-size: 9px;
                opacity: 0.85;
                transition: transform 0.15s ease;
            }
            .ag-fm-region-toggle[aria-expanded="true"] .ag-fm-region-caret {
                transform: rotate(180deg);
            }
            .ag-fm-search {
                flex: 1;
                min-width: 0;
                height: 28px;
                padding: 0 9px;
                border-radius: 4px;
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.24));
                color: inherit;
                font-size: 12px;
                outline: none;
            }
            .ag-fm-search:focus {
                border-color: var(--ag-fm-accent-border, rgba(240, 137, 62, 0.5));
            }
            .ag-fm-search::placeholder {
                color: var(--ag-fm-muted, #8a867d);
            }
            .ag-fm-tabs {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 4px;
                margin-bottom: 8px;
                padding: 6px;
                border-radius: 4px;
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.24));
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-tabs[hidden] { display: none; }
            .ag-fm-tab {
                background: var(--ag-fm-surface, rgba(255, 255, 255, 0.04));
                border: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.08));
                color: inherit;
                opacity: 0.78;
                border-radius: 3px;
                padding: 4px 2px;
                font-size: 12px;
                cursor: pointer;
                text-align: center;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                transition: all 0.14s ease;
            }
            .ag-fm-tab:hover { opacity: 1; }
            .ag-fm-tab.active {
                background: var(--ag-fm-accent-bg, rgba(240, 137, 62, 0.16));
                border-color: var(--ag-fm-accent-border, rgba(240, 137, 62, 0.48));
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
                opacity: 1;
            }

            .ag-fm-list {
                display: flex;
                flex-direction: column;
                gap: 2px;
                max-height: 206px;
                overflow-y: auto;
                padding-right: 2px;
                scrollbar-width: thin;
            }
            .ag-fm-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                width: 100%;
                background: transparent;
                border: none;
                border-left: 2px solid transparent;
                border-radius: 3px;
                padding: 6px 8px;
                color: inherit;
                cursor: pointer;
                text-align: left;
                font-size: 12.5px;
                transition: background 0.12s ease;
            }
            .ag-fm-item:hover { background: var(--ag-fm-surface, rgba(255, 255, 255, 0.06)); }
            .ag-fm-item.active {
                background: var(--ag-fm-accent-bg, rgba(240, 137, 62, 0.15));
                border-left-color: var(--ag-fm-accent, #f0893e);
                color: var(--ag-fm-fg, #ffffff);
            }
            .ag-fm-item-name {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                flex: 1;
            }
            .ag-fm-item-freq {
                font-family: "Cascadia Mono", "JetBrains Mono", Consolas, monospace;
                font-size: 10.5px;
                color: var(--ag-fm-muted, #8a867d);
                white-space: nowrap;
                flex-shrink: 0;
                font-variant-numeric: tabular-nums;
            }
            .ag-fm-item.active .ag-fm-item-freq {
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
            }
            .ag-fm-item-del {
                background: transparent;
                border: none;
                color: inherit;
                opacity: 0;
                cursor: pointer;
                padding: 0 3px;
                font-size: 12px;
                line-height: 1;
                border-radius: 3px;
                flex-shrink: 0;
                transition: opacity 0.12s ease, color 0.12s ease;
            }
            .ag-fm-item:hover .ag-fm-item-del,
            .ag-fm-item:focus-within .ag-fm-item-del,
            .ag-fm-item-del:focus-visible { opacity: 0.78; }
            .ag-fm-item-del:hover { opacity: 1 !important; color: #f87171; }

            .ag-fm-link-box {
                display: flex;
                gap: 6px;
                padding: 8px 12px;
                border-top: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.24));
            }
            .ag-fm-link-box[hidden] { display: none; }
            .ag-fm-link-input {
                flex: 1;
                min-width: 0;
                height: 28px;
                padding: 0 8px;
                border-radius: 4px;
                border: 1px solid var(--ag-fm-accent-border, rgba(240, 137, 62, 0.45));
                background: var(--ag-fm-surface, rgba(255, 255, 255, 0.06));
                color: inherit;
                font-size: 12px;
                outline: none;
            }
            .ag-fm-link-ok {
                height: 28px;
                padding: 0 10px;
                border-radius: 4px;
                border: none;
                background: var(--ag-fm-accent, #f0893e);
                color: var(--ag-fm-play-fg, #141311);
                font-size: 12px;
                font-weight: 600;
                cursor: pointer;
                white-space: nowrap;
                flex-shrink: 0;
            }
            .ag-fm-link-ok:hover { opacity: 0.9; }

            .ag-fm-foot {
                display: flex;
                border-top: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
                background: var(--ag-fm-bar-bg, rgba(0, 0, 0, 0.22));
            }
            .ag-fm-foot-btn {
                flex: 1;
                height: 34px;
                border: none;
                background: transparent;
                color: var(--ag-fm-muted, #8a867d);
                font-size: 12px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 5px;
                cursor: pointer;
                white-space: nowrap;
                transition: background 0.14s ease, color 0.14s ease;
            }
            .ag-fm-foot-btn + .ag-fm-foot-btn {
                border-left: 1px solid var(--ag-fm-border, rgba(255, 255, 255, 0.1));
            }
            .ag-fm-foot-btn:hover, .ag-fm-foot-btn.active {
                background: var(--ag-fm-surface, rgba(255, 255, 255, 0.06));
                color: var(--ag-fm-accent-text, var(--ag-fm-accent, #f0893e));
            }
            #ag-fm-panel :focus-visible,
            #ag-fm-trigger-btn:focus-visible,
            #ag-fm-bili-host button:focus-visible {
                outline: 2px solid var(--ag-fm-accent, #f0893e);
                outline-offset: 1px;
            }
            @media (prefers-reduced-motion: reduce) {
                #ag-fm-panel,
                #ag-fm-trigger-btn .ag-fm-dot,
                .ag-fm-led[data-state="loading"] {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function positionPanel(anchorBtn) {
        if (!panelEl || !anchorBtn) return;
        const rect = anchorBtn.getBoundingClientRect();
        const panelRect = panelEl.getBoundingClientRect();
        const gap = 8;
        let left = rect.left;
        let top = rect.top - panelRect.height - gap;

        if (left + panelRect.width > window.innerWidth - 10) {
            left = window.innerWidth - panelRect.width - 10;
        }
        if (left < 10) left = 10;
        if (top < 10) top = rect.bottom + gap;
        top = Math.max(10, Math.min(top, window.innerHeight - panelRect.height - 10));

        panelEl.style.left = `${Math.round(left)}px`;
        panelEl.style.top = `${Math.round(top)}px`;
    }

    function closePanel() {
        if (panelEl) {
            panelEl.remove();
            panelEl = null;
        }
        lastListKey = '';
        lastRegionsKey = '';
        lastPanelHeight = 0;
        state.panelOpen = false;
    }

    function renderPanel() {
        if (!panelEl) return;
        const current = getCurrentStation();
        const filtered = getFilteredStations();

        const led = panelEl.querySelector('.ag-fm-led');
        const badge = panelEl.querySelector('.ag-fm-badge');
        const titleEl = panelEl.querySelector('.ag-fm-title');
        const subEl = panelEl.querySelector('.ag-fm-sub');
        const playBtn = panelEl.querySelector('.ag-fm-btn-play');
        const muteBtn = panelEl.querySelector('.ag-fm-mute');
        const slider = panelEl.querySelector('.ag-fm-slider');
        const pctEl = panelEl.querySelector('.ag-fm-vol-pct');
        const regionToggle = panelEl.querySelector('.ag-fm-region-toggle');
        const regionLabel = panelEl.querySelector('.ag-fm-region-label');
        const tabsEl = panelEl.querySelector('.ag-fm-tabs');
        const listEl = panelEl.querySelector('.ag-fm-list');
        const palBtn = panelEl.querySelector('.ag-fm-palette-btn');
        const linkBtn = panelEl.querySelector('.ag-fm-link-btn');

        if (led) led.dataset.state = state.status;
        if (badge) {
            badge.textContent = state.statusText;
            badge.dataset.state = state.status;
        }
        if (palBtn) palBtn.classList.toggle('active', state.paletteOpen);
        if (linkBtn) linkBtn.classList.toggle('active', state.linkBoxOpen);
        if (titleEl) titleEl.textContent = current ? current.name : '暂无电台';
        if (subEl) subEl.textContent = current ? `${current.freq} / ${current.region}` : '';
        const isBusy = state.playing || state.status === 'loading';
        const isBiliActive = Boolean(current && current.format === 'bili' && isBusy);
        if (playBtn) {
            playBtn.innerHTML = isBusy ? ICONS.pause : ICONS.play;
            playBtn.title = isBiliActive ? '停止并关闭 B 站小窗' : (isBusy ? '暂停' : '播放');
        }
        if (muteBtn) {
            muteBtn.innerHTML = (state.muted || state.volume === 0) ? ICONS.volOff : ICONS.volOn;
            muteBtn.disabled = isBiliActive;
            muteBtn.style.opacity = isBiliActive ? '0.35' : '';
            muteBtn.style.cursor = isBiliActive ? 'not-allowed' : '';
        }
        if (slider) {
            slider.value = String(Math.round((state.muted ? 0 : state.volume) * 100));
            slider.disabled = isBiliActive;
            slider.style.opacity = isBiliActive ? '0.35' : '';
            slider.style.cursor = isBiliActive ? 'not-allowed' : '';
        }
        if (pctEl) pctEl.textContent = isBiliActive ? '小窗' : `${Math.round((state.muted ? 0 : state.volume) * 100)}%`;
        const volWrap = panelEl.querySelector('.ag-fm-vol');
        if (volWrap) volWrap.title = isBiliActive ? 'B 站音量请在小窗内调节' : '';

        if (regionToggle && regionLabel) {
            regionToggle.setAttribute('aria-expanded', state.regionsOpen ? 'true' : 'false');
            regionLabel.textContent = `${state.region} (${countRegion(state.region)})`;
        }

        if (tabsEl) {
            tabsEl.hidden = !state.regionsOpen;
            if (state.regionsOpen) {
                const regions = getRegions();
                const regKey = regions.map((r) => `${r}:${countRegion(r)}`).join('|');
                if (regKey !== lastRegionsKey) {
                    tabsEl.innerHTML = '';
                    for (const reg of regions) {
                        const tab = document.createElement('button');
                        tab.type = 'button';
                        tab.dataset.region = reg;
                        tab.className = 'ag-fm-tab' + (reg === state.region ? ' active' : '');
                        tab.textContent = reg;
                        tab.title = `${reg} (${countRegion(reg)} 台)`;
                        tab.addEventListener('click', (e) => {
                            e.stopPropagation();
                            state.region = reg;
                            state.regionsOpen = false;
                            renderPanel();
                        });
                        tabsEl.appendChild(tab);
                    }
                    lastRegionsKey = regKey;
                } else {
                    tabsEl.querySelectorAll('.ag-fm-tab').forEach((tab) => {
                        tab.classList.toggle('active', tab.dataset.region === state.region);
                    });
                }
            }
        }

        const linkBox = panelEl.querySelector('.ag-fm-link-box');
        if (linkBox) linkBox.hidden = !state.linkBoxOpen;

        const palBox = panelEl.querySelector('.ag-fm-palette-box');
        if (palBox) {
            palBox.hidden = !state.paletteOpen;
            if (state.paletteOpen) {
                const bgPick = palBox.querySelector('.ag-fm-bg-pick');
                const acPick = palBox.querySelector('.ag-fm-ac-pick');
                const alphaSlider = palBox.querySelector('.ag-fm-pal-alpha');
                const alphaVal = palBox.querySelector('.ag-fm-pal-alpha-val');
                if (bgPick) bgPick.value = state.theme.bg;
                if (acPick) acPick.value = state.theme.accent;
                if (alphaSlider) alphaSlider.value = String(Math.round(state.theme.opacity * 100));
                if (alphaVal) alphaVal.textContent = `${Math.round(state.theme.opacity * 100)}%`;
                palBox.querySelectorAll('.ag-fm-swatch[data-bg]').forEach((b) => {
                    b.classList.toggle('active', b.dataset.bg.toLowerCase() === state.theme.bg.toLowerCase());
                });
                palBox.querySelectorAll('.ag-fm-swatch[data-ac]').forEach((b) => {
                    b.classList.toggle('active', b.dataset.ac.toLowerCase() === state.theme.accent.toLowerCase());
                });
            }
        }
        applyPanelTheme(panelEl);

        if (listEl) {
            const listKey = filtered.map((s) => `${s.id}:${s.name}:${s.freq}`).join('|') + '|' + (state.query ? '1' : '0');
            if (listKey !== lastListKey) {
                listEl.innerHTML = '';
                if (filtered.length === 0) {
                    const empty = document.createElement('div');
                    empty.className = 'ag-fm-empty';
                    empty.style.cssText = 'padding:18px 8px;text-align:center;font-size:12px;color:var(--ag-fm-muted,#8a867d);';
                    empty.textContent = state.query ? '未找到匹配频道，试试清空搜索词' : '当前分组暂无频道';
                    listEl.appendChild(empty);
                }
                for (const st of filtered) {
                    const item = document.createElement('button');
                    item.type = 'button';
                    item.dataset.stationId = st.id;
                    item.className = 'ag-fm-item' + (st.id === state.currentId ? ' active' : '');
                    item.innerHTML = `<span class="ag-fm-item-name"></span><span class="ag-fm-item-freq"></span>`;
                    item.querySelector('.ag-fm-item-name').textContent = st.name;
                    item.querySelector('.ag-fm-item-freq').textContent = st.freq;
                    if (st.format === 'local' || st.region === '自定') {
                        const delBtn = document.createElement('span');
                        delBtn.className = 'ag-fm-item-del';
                        delBtn.textContent = '×';
                        delBtn.setAttribute('role', 'button');
                        delBtn.tabIndex = 0;
                        const delLabel = st.format === 'local' ? `移除本地音频 ${st.name}` : `移除链接 ${st.name}`;
                        delBtn.title = st.format === 'local' ? '移除此本地音频' : '移除此链接';
                        delBtn.setAttribute('aria-label', delLabel);
                        const doDelete = (e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            if (st.format === 'local') deleteLocalStation(st.id);
                            else deleteCustomLink(st.id);
                        };
                        delBtn.addEventListener('click', doDelete);
                        delBtn.addEventListener('keydown', (e) => {
                            if (e.key === 'Enter' || e.key === ' ') doDelete(e);
                        });
                        item.appendChild(delBtn);
                    }
                    item.addEventListener('click', (e) => {
                        e.stopPropagation();
                        playStation(st.id);
                    });
                    listEl.appendChild(item);
                }
                lastListKey = listKey;
            } else {
                listEl.querySelectorAll('.ag-fm-item').forEach((item) => {
                    item.classList.toggle('active', item.dataset.stationId === state.currentId);
                });
            }
        }
        if (window.__AG_FM_STANDALONE !== true && panelEl && triggerBtnEl) {
            const curHeight = panelEl.offsetHeight;
            if (curHeight !== lastPanelHeight) {
                lastPanelHeight = curHeight;
                positionPanel(triggerBtnEl);
            }
        }
    }

    function syncUI() {
        if (triggerBtnEl) {
            triggerBtnEl.dataset.state = state.status;
            const cur = getCurrentStation();
            triggerBtnEl.title = cur
                ? `FM 电台 · ${cur.name} (${state.statusText})`
                : 'FM 电台';
        }
        if (panelEl) renderPanel();
    }

    function openPanel(anchorBtn) {
        if (panelEl) {
            closePanel();
            return;
        }
        lastListKey = '';
        lastRegionsKey = '';
        lastPanelHeight = 0;
        ensureStyles();
        panelEl = document.createElement('div');
        panelEl.id = 'ag-fm-panel';
        panelEl.setAttribute('role', 'dialog');
        panelEl.setAttribute('aria-label', 'FM 电台');
        panelEl.innerHTML = `
            <div class="ag-fm-head">
                <div class="ag-fm-kicker"><span class="ag-fm-led" aria-hidden="true"></span><span>AUDIO //</span><span class="ag-fm-badge" role="status" aria-live="polite"></span></div>
                <div class="ag-fm-head-actions">
                    <button type="button" class="ag-fm-ic-btn ag-fm-palette-btn" title="自定义面板颜色与透明度">${ICONS.palette}</button>
                    <button type="button" class="ag-fm-ic-btn ag-fm-close" aria-label="关闭" title="关闭">${ICONS.close}</button>
                </div>
            </div>
            <div class="ag-fm-body">
                <div class="ag-fm-palette-box" hidden>
                    <div class="ag-fm-pal-row">
                        <span>底色</span>
                        <div class="ag-fm-swatches">
                            <button type="button" class="ag-fm-swatch" data-bg="#1a1917" style="background:#1a1917" title="莱茵炭黑"></button>
                            <button type="button" class="ag-fm-swatch" data-bg="#12151c" style="background:#12151c" title="深曜石"></button>
                            <button type="button" class="ag-fm-swatch" data-bg="#0f1b24" style="background:#0f1b24" title="深海蓝"></button>
                            <button type="button" class="ag-fm-swatch" data-bg="#181324" style="background:#181324" title="午夜紫"></button>
                            <button type="button" class="ag-fm-swatch" data-bg="#f5f4ef" style="background:#f5f4ef" title="莱茵纸白"></button>
                            <input type="color" class="ag-fm-color-pick ag-fm-bg-pick" title="自定义底色">
                        </div>
                    </div>
                    <div class="ag-fm-pal-row">
                        <span>点缀</span>
                        <div class="ag-fm-swatches">
                            <button type="button" class="ag-fm-swatch" data-ac="#f0893e" style="background:#f0893e" title="莱茵橙"></button>
                            <button type="button" class="ag-fm-swatch" data-ac="#5a8ef0" style="background:#5a8ef0" title="深海蓝"></button>
                            <button type="button" class="ag-fm-swatch" data-ac="#7fb23a" style="background:#7fb23a" title="生命绿"></button>
                            <button type="button" class="ag-fm-swatch" data-ac="#34d399" style="background:#34d399" title="翡翠绿"></button>
                            <button type="button" class="ag-fm-swatch" data-ac="#e8606f" style="background:#e8606f" title="绯红"></button>
                            <input type="color" class="ag-fm-color-pick ag-fm-ac-pick" title="自定义点缀色">
                        </div>
                    </div>
                    <div class="ag-fm-pal-row">
                        <span>透明</span>
                        <input type="range" class="ag-fm-pal-alpha" min="45" max="100" value="96" aria-label="面板不透明度">
                        <span class="ag-fm-pal-alpha-val" style="width:28px;text-align:right;opacity:0.65">96%</span>
                        <button type="button" class="ag-fm-pal-reset" title="恢复默认外观">重置</button>
                    </div>
                </div>
                <div class="ag-fm-now">
                    <div class="ag-fm-title"></div>
                    <div class="ag-fm-sub"></div>
                </div>
                <div class="ag-fm-controls">
                    <button type="button" class="ag-fm-btn ag-fm-prev" title="上一台">${ICONS.prev}</button>
                    <button type="button" class="ag-fm-btn ag-fm-btn-play" title="播放/暂停">${ICONS.play}</button>
                    <button type="button" class="ag-fm-btn ag-fm-next" title="下一台">${ICONS.next}</button>
                    <div class="ag-fm-vol">
                        <button type="button" class="ag-fm-mute" title="静音">${ICONS.volOn}</button>
                        <input type="range" class="ag-fm-slider" min="0" max="100" value="70" aria-label="音量">
                        <span class="ag-fm-vol-pct">70%</span>
                    </div>
                </div>
                <div class="ag-fm-filter-row">
                    <button type="button" class="ag-fm-region-toggle" aria-expanded="false" title="展开/收起地区分组">
                        <span class="ag-fm-region-label">全部</span>
                        <span class="ag-fm-region-caret">▾</span>
                    </button>
                    <input type="text" class="ag-fm-search" placeholder="检索频道 / 地区…" aria-label="搜索电台">
                </div>
                <div class="ag-fm-tabs" hidden></div>
                <div class="ag-fm-list"></div>
            </div>
            <div class="ag-fm-link-box" hidden>
                <input type="text" class="ag-fm-link-input" placeholder="粘贴 B 站分享文案/BV 或直链 URL…">
                <button type="button" class="ag-fm-link-ok">添加</button>
            </div>
            <div class="ag-fm-foot">
                <button type="button" class="ag-fm-foot-btn ag-fm-link-btn" title="粘贴音频直链或 B 站分享链接（自动识别 BV 号）">${ICONS.link}<span>添加链接 / B站</span></button>
                <button type="button" class="ag-fm-foot-btn ag-fm-local-btn" title="导入本地音频作为循环 FM（MP3 / M4A / FLAC / WAV / OGG / OPUS / AAC / WEBM）">${ICONS.upload}<span>导入本地音频</span></button>
            </div>
            <input type="file" class="ag-fm-file-input" accept="audio/*,.mp3,.m4a,.m4b,.mp4,.aac,.flac,.wav,.ogg,.oga,.opus,.webm,.weba,.mka" multiple hidden>
        `;

        panelEl.addEventListener('click', (e) => e.stopPropagation());
        panelEl.querySelector('.ag-fm-close').addEventListener('click', closePanel);
        const fileInput = panelEl.querySelector('.ag-fm-file-input');
        const linkInput = panelEl.querySelector('.ag-fm-link-input');
        panelEl.querySelector('.ag-fm-palette-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            state.paletteOpen = !state.paletteOpen;
            if (state.paletteOpen) state.linkBoxOpen = false;
            renderPanel();
        });
        const updateTheme = (patch) => {
            state.theme = { ...state.theme, ...patch };
            saveThemePref(state.theme);
            renderPanel();
        };
        panelEl.querySelectorAll('.ag-fm-swatch[data-bg]').forEach((b) => {
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                updateTheme({ bg: b.dataset.bg });
            });
        });
        panelEl.querySelectorAll('.ag-fm-swatch[data-ac]').forEach((b) => {
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                updateTheme({ accent: b.dataset.ac });
            });
        });
        panelEl.querySelector('.ag-fm-bg-pick').addEventListener('input', (e) => {
            updateTheme({ bg: e.target.value });
        });
        panelEl.querySelector('.ag-fm-ac-pick').addEventListener('input', (e) => {
            updateTheme({ accent: e.target.value });
        });
        panelEl.querySelector('.ag-fm-pal-alpha').addEventListener('input', (e) => {
            updateTheme({ opacity: clampNumber(Number(e.target.value) / 100, 0.45, 1, DEFAULT_THEME.opacity) });
        });
        panelEl.querySelector('.ag-fm-pal-reset').addEventListener('click', (e) => {
            e.stopPropagation();
            updateTheme({ ...DEFAULT_THEME });
        });
        panelEl.querySelector('.ag-fm-link-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            state.linkBoxOpen = !state.linkBoxOpen;
            if (state.linkBoxOpen) state.paletteOpen = false;
            renderPanel();
            if (state.linkBoxOpen && linkInput) setTimeout(() => linkInput.focus(), 30);
        });
        const submitLink = () => {
            if (!linkInput) return;
            const added = addCustomLink(linkInput.value);
            if (added && added.__shortBili) {
                state.status = 'error';
                state.statusText = '请用含BV号链接';
                syncUI();
            } else if (added) {
                linkInput.value = '';
            } else {
                state.status = 'error';
                state.statusText = '链接无效';
                syncUI();
            }
        };
        panelEl.querySelector('.ag-fm-link-ok').addEventListener('click', (e) => {
            e.stopPropagation();
            submitLink();
        });
        linkInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submitLink();
            }
        });
        panelEl.querySelector('.ag-fm-local-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (fileInput) {
                fileInput.value = '';
                fileInput.click();
            }
        });
        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) {
                importLocalFiles(e.target.files);
            }
        });
        panelEl.querySelector('.ag-fm-prev').addEventListener('click', () => stepStation(-1));
        panelEl.querySelector('.ag-fm-btn-play').addEventListener('click', togglePlay);
        panelEl.querySelector('.ag-fm-next').addEventListener('click', () => stepStation(1));
        panelEl.querySelector('.ag-fm-mute').addEventListener('click', toggleMute);
        panelEl.querySelector('.ag-fm-slider').addEventListener('input', (e) => {
            setVolume(Number(e.target.value) / 100);
        });
        panelEl.querySelector('.ag-fm-region-toggle').addEventListener('click', (e) => {
            e.stopPropagation();
            state.regionsOpen = !state.regionsOpen;
            renderPanel();
        });
        const searchInput = panelEl.querySelector('.ag-fm-search');
        searchInput.value = state.query;
        searchInput.addEventListener('input', (e) => {
            state.query = e.target.value;
            renderPanel();
        });

        document.body.appendChild(panelEl);
        state.panelOpen = true;
        renderPanel();
        positionPanel(anchorBtn);
    }

    function isHorizontalFlexRow(el) {
        if (!el || el === document.body) return false;
        const cs = window.getComputedStyle(el);
        return (cs.display === 'flex' || cs.display === 'inline-flex') &&
               cs.flexDirection !== 'column' &&
               cs.flexDirection !== 'column-reverse';
    }

    function findToolbarMountTarget() {
        // 1. Antigravity: right next to meme picker or Add context
        const memeBtn = document.getElementById('ag-meme-trigger-btn');
        if (memeBtn && memeBtn.parentElement) {
            return { parent: memeBtn.parentElement, refNode: memeBtn.nextSibling };
        }

        const addBtn = document.querySelector('button[aria-label="Add context"]');
        if (addBtn && addBtn.parentElement && isHorizontalFlexRow(addBtn.parentElement)) {
            return { parent: addBtn.parentElement, refNode: addBtn.nextSibling };
        }

        const modelBtn = document.querySelector('button[data-testid="model-selector-trigger"]');
        if (modelBtn) {
            let child = modelBtn;
            let parent = child.parentElement;
            for (let depth = 0; depth < 6 && parent && parent !== document.body; depth++) {
                if (isHorizontalFlexRow(parent) && parent.children.length > 1) {
                    return { parent, refNode: child };
                }
                child = parent;
                parent = parent.parentElement;
            }
            if (modelBtn.parentElement) {
                return { parent: modelBtn.parentElement, refNode: modelBtn };
            }
        }

        // 2. Antigravity / DSH / Cursor / Windsurf / Trae / Claude Desktop / Cherry Studio / Generic Electron chat composer toolbar
        const fallbackBtn =
            document.querySelector('.agy-composer-footer button') ||
            document.querySelector('[data-testid="agent-input-box"] button') ||
            document.querySelector('[data-testid="composer-toolbar"] button') ||
            document.querySelector('[aria-label="Attach files"], [aria-label="Upload file"], [aria-label="添加附件"]') ||
            document.querySelector('form textarea ~ div button') ||
            document.querySelector('[class*="composer"] footer button') ||
            document.querySelector('[class*="input-bar"] button');
        if (fallbackBtn && fallbackBtn.parentElement && isHorizontalFlexRow(fallbackBtn.parentElement)) {
            return { parent: fallbackBtn.parentElement, refNode: fallbackBtn.nextSibling };
        }

        return null;
    }

    function mountFloatingFallbackButton() {
        if (document.getElementById('ag-fm-trigger-btn')) return;
        ensureStyles();
        const btn = document.createElement('button');
        btn.id = 'ag-fm-trigger-btn';
        btn.type = 'button';
        btn.setAttribute('aria-label', 'FM 电台');
        btn.setAttribute('data-no-drag', '');
        btn.dataset.state = state.status;
        btn.dataset.floating = 'true';
        btn.title = 'FM 电台（点击展开，按住可拖动位置）';
        btn.className = 'ag-fm-trigger';
        let savedPos = null;
        try {
            const raw = localStorage.getItem(STORAGE_KEY_FLOAT_POS);
            if (raw) savedPos = JSON.parse(raw);
        } catch (_) {}
        const initStyle = (savedPos && Number.isFinite(savedPos.left) && Number.isFinite(savedPos.top))
            ? `left:${Math.max(8, Math.min(window.innerWidth - 38, savedPos.left))}px;top:${Math.max(8, Math.min(window.innerHeight - 38, savedPos.top))}px;`
            : 'right:18px;bottom:74px;';
        btn.style.cssText = `position:fixed;${initStyle}z-index:999996;width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,0.16);background:rgba(26,25,23,0.9);color:#eceae4;box-shadow:0 6px 18px rgba(0,0,0,0.4);backdrop-filter:blur(10px);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;-webkit-app-region:no-drag;`;
        btn.innerHTML = RADIO_ICON_SVG + '<span class="ag-fm-dot"></span>';

        let dragging = false;
        let moved = false;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;
        btn.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const rect = btn.getBoundingClientRect();
            dragging = true;
            moved = false;
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;
            try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        });
        btn.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!moved && Math.hypot(dx, dy) > 4) moved = true;
            if (!moved) return;
            const nl = Math.max(8, Math.min(window.innerWidth - 38, origLeft + dx));
            const nt = Math.max(8, Math.min(window.innerHeight - 38, origTop + dy));
            btn.style.left = `${nl}px`;
            btn.style.top = `${nt}px`;
            btn.style.right = 'auto';
            btn.style.bottom = 'auto';
            if (panelEl) positionPanel(btn);
        });
        btn.addEventListener('pointerup', (e) => {
            if (!dragging) return;
            dragging = false;
            try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
            if (moved) {
                const rect = btn.getBoundingClientRect();
                try { localStorage.setItem(STORAGE_KEY_FLOAT_POS, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) })); } catch (_) {}
            }
        });
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (moved) { moved = false; return; }
            openPanel(btn);
        });
        document.body.appendChild(btn);
        triggerBtnEl = btn;
        syncUI();
    }

    function mountRadioButton() {
        const existing = document.getElementById('ag-fm-trigger-btn');
        if (existing) {
            // If we were on floating fallback and a real toolbar appeared later, upgrade cleanly
            if (existing.dataset.floating === 'true') {
                const target = findToolbarMountTarget();
                if (target && target.parent) {
                    existing.remove();
                } else {
                    triggerBtnEl = existing;
                    return;
                }
            } else {
                triggerBtnEl = existing;
                return;
            }
        }
        const target = findToolbarMountTarget();
        if (!target || !target.parent) {
            if (window.__AG_FM_ALLOW_FLOATING !== false && document.body) {
                mountFloatingFallbackButton();
            }
            return;
        }

        ensureStyles();
        const btn = document.createElement('button');
        btn.id = 'ag-fm-trigger-btn';
        btn.type = 'button';
        btn.setAttribute('aria-label', 'FM 电台');
        btn.setAttribute('data-no-drag', '');
        btn.dataset.state = state.status;
        btn.title = 'FM 电台';
        btn.className = 'ag-fm-trigger rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer transition-colors inline-flex items-center justify-center';
        btn.innerHTML = RADIO_ICON_SVG + '<span class="ag-fm-dot"></span>';

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            openPanel(btn);
        });

        target.parent.insertBefore(btn, target.refNode);
        triggerBtnEl = btn;
        syncUI();
    }

    document.addEventListener('click', (e) => {
        if (window.__AG_FM_STANDALONE === true) return;
        if (!panelEl) return;
        if (panelEl.contains(e.target)) return;
        if (triggerBtnEl && triggerBtnEl.contains(e.target)) return;
        closePanel();
    });

    document.addEventListener('keydown', (e) => {
        if (window.__AG_FM_STANDALONE === true) return;
        if (e.key === 'Escape' && panelEl) {
            closePanel();
            if (triggerBtnEl && typeof triggerBtnEl.focus === 'function') {
                triggerBtnEl.focus();
            }
        }
    });

    window.addEventListener('resize', () => {
        if (panelEl && triggerBtnEl) positionPanel(triggerBtnEl);
    });

    function bootstrap() {
        ensureStyles();
        loadLocalStationsFromDB();
        if (window.__AG_FM_STANDALONE === true) {
            openPanel(null);
            if (panelEl) {
                panelEl.style.position = 'relative';
                panelEl.style.left = 'auto';
                panelEl.style.top = 'auto';
                panelEl.style.width = '100%';
                panelEl.style.maxWidth = '340px';
                panelEl.style.margin = '0 auto';
                panelEl.style.boxShadow = 'none';
                panelEl.style.border = 'none';
                const closeBtn = panelEl.querySelector('.ag-fm-close');
                if (closeBtn) closeBtn.style.display = 'none';
            }
            return;
        }
        mountRadioButton();
        let mountDebounceTimer = null;
        const observer = new MutationObserver(() => {
            const existing = document.getElementById('ag-fm-trigger-btn');
            if (existing && existing.dataset.floating !== 'true') return;
            const delay = existing ? 400 : 50;
            if (mountDebounceTimer) return;
            mountDebounceTimer = setTimeout(() => {
                mountDebounceTimer = null;
                const cur = document.getElementById('ag-fm-trigger-btn');
                if (!cur || cur.dataset.floating === 'true') {
                    mountRadioButton();
                }
            }, delay);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        setInterval(() => {
            const existing = document.getElementById('ag-fm-trigger-btn');
            if (!existing || existing.dataset.floating === 'true') {
                mountRadioButton();
            }
        }, 2500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
    } else {
        bootstrap();
    }
})();
