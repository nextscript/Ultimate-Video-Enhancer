// ==UserScript==
// @name         Ultimate Video Enhancer (Sharpen, HDR, Color Boost)
// @name:de      Ultimate Video Enhancer (Schärfe, HDR, Farben)
// @namespace    gvf
// @author       Freak288
// @version      1.18.4
// @description  Instantly improve every video on any website. Adds real-time sharpening, HDR boost, better colors and contrast to all HTML5 videos.
// @description:de  Verbessert sofort jedes Video auf jeder Website. Fügt Schärfe, HDR, bessere Farben und Kontrast in Echtzeit hinzu – für alle HTML5-Videos.
// @match        *://*/*
// @exclude      *://challenges.cloudflare.com/*
// @exclude      *://*/cdn-cgi/challenge-platform/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_info
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @grant        GM_addElement
// @connect      raw.githubusercontent.com
// @connect      github.com
// @connect      api.github.com
// @connect      cdn.jsdelivr.net
// @require      https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js#sha256=acc7e41455a80765b5fd9c7ee1b8078a6d160bbbca455aeae854de65c947d59e
// @connect      colormind.io
// @iconURL      https://raw.githubusercontent.com/nextscript/Ultimate-Video-Enhancer/refs/heads/main/logomes.png
// @downloadURL https://update.greasyfork.org/scripts/561189/Ultimate%20Video%20Enhancer%20%28Sharpen%2C%20HDR%2C%20Color%20Boost%29.user.js
// @updateURL https://update.greasyfork.org/scripts/561189/Ultimate%20Video%20Enhancer%20%28Sharpen%2C%20HDR%2C%20Color%20Boost%29.meta.js
// ==/UserScript==

(function () {
    'use strict';
    if (typeof window === 'undefined') return;

    // -------------------------
    // GVF SVG Import Page Handler
    // -------------------------
    (function handleImportPage() {
        try {
            const host = (location.hostname || '').toLowerCase();
            // Only the official gallery host may install entries. A page-controlled attribute is not trusted.
            const isImportPage = location.protocol === 'https:' && host === 'svg.ts3x.cc';
            if (!isImportPage) return;
            window.__GVF_IMPORT_PAGE__ = true;
            window.GVF_DETECTED = true;
            // Dispatch event so the page can detect GVF regardless of timing
            try {
                document.dispatchEvent(new CustomEvent('gvf-detected'));
            } catch (_) {}

            function gvfInstallModal({ title, message, warn, preview, confirmLabel, cancelLabel, tone }) {
                return new Promise((resolve) => {
                    const host = document.createElement('div');
                    host.setAttribute('data-gvf-install-modal', '1');
                    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
                    const root = host.attachShadow({ mode: 'closed' });
                    const accent = tone === 'error' ? '#ff4444' : '#2a6fdb';
                    root.innerHTML = `
                        <style>
                            .bd{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;
                                font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#eee;padding:16px;box-sizing:border-box}
                            .dlg{background:#16181d;border:1px solid ${accent};border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.6);
                                width:min(560px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden}
                            .hd{padding:14px 16px 6px;font-size:15px;font-weight:700;color:#fff}
                            .bd2{padding:0 16px 12px;overflow:auto}
                            .msg{margin:0 0 10px;white-space:pre-wrap}
                            .warn{margin:0 0 10px;padding:8px 10px;border-radius:6px;background:rgba(255,170,0,.12);
                                border:1px solid rgba(255,170,0,.5);color:#ffcc66;white-space:pre-wrap}
                            pre{margin:0;padding:10px;background:#0c0d10;border:1px solid #2b2f38;border-radius:6px;max-height:220px;overflow:auto;
                                font:12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:#cfd6e4;white-space:pre-wrap;word-break:break-word}
                            .ft{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #2b2f38}
                            button{font:inherit;font-weight:700;padding:7px 14px;border-radius:6px;cursor:pointer;border:1px solid #444;background:#24272e;color:#ddd}
                            button.ok{background:${accent};border-color:${accent};color:#fff}
                            button:focus-visible{outline:2px solid #fff;outline-offset:2px}
                        </style>
                        <div class="bd"><div class="dlg" role="dialog" aria-modal="true">
                            <div class="hd"></div>
                            <div class="bd2"><p class="msg"></p><p class="warn" hidden></p><pre hidden></pre></div>
                            <div class="ft"><button class="no" type="button"></button><button class="ok" type="button"></button></div>
                        </div></div>`;
                    // All dynamic text goes through textContent — entry data is never parsed as HTML.
                    root.querySelector('.hd').textContent = title || 'GVF';
                    root.querySelector('.msg').textContent = message || '';
                    const w = root.querySelector('.warn');
                    if (warn) { w.hidden = false; w.textContent = warn; }
                    const pre = root.querySelector('pre');
                    if (preview) { pre.hidden = false; pre.textContent = preview; }
                    const ok = root.querySelector('.ok');
                    const no = root.querySelector('.no');
                    ok.textContent = confirmLabel || 'OK';
                    const hasCancel = cancelLabel !== null;
                    if (!hasCancel) no.remove(); else no.textContent = cancelLabel || 'Cancel';

                    let done = false;
                    const finish = (val) => {
                        if (done) return; done = true;
                        document.removeEventListener('keydown', onKey, true);
                        host.remove();
                        resolve(val);
                    };
                    const onKey = (e) => {
                        if (!e.isTrusted) return;
                        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
                    };
                    ok.addEventListener('click', (e) => { if (e.isTrusted) finish(true); });
                    if (hasCancel) no.addEventListener('click', (e) => { if (e.isTrusted) finish(false); });
                    root.querySelector('.bd').addEventListener('click', (e) => {
                        if (e.isTrusted && e.target === e.currentTarget) finish(false);
                    });
                    document.addEventListener('keydown', onKey, true);
                    (document.body || document.documentElement).appendChild(host);
                    try { ok.focus(); } catch (_) {}
                });
            }

            function wireButtons() {
                document.querySelectorAll('[data-gvf-install]').forEach(btn => {
                    if (btn.__gvfWired) return;
                    btn.__gvfWired = true;
                    btn.addEventListener('click', async (ev) => {
                        // Ignore synthetic clicks (btn.click() / dispatchEvent from page scripts).
                        if (!ev || !ev.isTrusted) return;
                        if (btn.__gvfBusy) return;
                        btn.__gvfBusy = true;
                        try {
                            const entry = JSON.parse(btn.getAttribute('data-gvf-install') || '{}');
                            if (!entry.label || !entry.code || typeof entry.code !== 'string') {
                                await gvfInstallModal({ title: 'Install failed', message: 'Invalid entry.', confirmLabel: 'OK', cancelLabel: null, tone: 'error' });
                                return;
                            }

                            let codes = [];
                            try {
                                const raw = GM_getValue('gvf_custom_svg_codes', null);
                                if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) codes = p; }
                            } catch (_) {}

                            const exists = codes.find(e => e.label === entry.label);
                            // Auto-detect type if not provided: GLSL code → webgl, otherwise svg
                            const detectedType = entry.type === 'canvas2d' ? 'canvas2d' :
                                entry.type === 'webgl' ? 'webgl' :
                                entry.type === 'svg' ? 'svg' :
                                entry.type === 'audio' ? 'audio' : (
                                /^\s*#version\s+300\s+es/m.test(entry.code) ||
                                /\bvoid\s+main\s*\(/m.test(entry.code) ||
                                /\buniform\s+sampler2D\b/m.test(entry.code)
                                ? 'webgl' : 'svg'
                            );
                            const entryTags = Array.isArray(entry.tags) ? entry.tags : (typeof entry.tags === 'string' ? entry.tags.split(',').map(t => t.trim()).filter(Boolean) : []);
                            const entryCategory = entry.category ? String(entry.category).trim() : '';
                            const entryBlend = entry.blendMode ? String(entry.blendMode) : 'normal';
                            const entryDesc = entry.description ? String(entry.description).trim() : '';
                            // Explicit confirmation with a code preview (one modal, also covers overwrite).
                            const isJsType = detectedType === 'canvas2d' || detectedType === 'audio';
                            const typeName = { webgl: 'GLSL shader', svg: 'SVG filter', canvas2d: 'Canvas 2D script', audio: 'Audio script' }[detectedType] || detectedType;
                            const okInstall = await gvfInstallModal({
                                title: exists ? `Overwrite "${entry.label}"?` : `Install "${entry.label}"?`,
                                message: (exists ? 'A filter with this name already exists and will be replaced.\n' : '')
                                    + `Type: ${typeName} · ${entry.code.length} characters`,
                                warn: isJsType
                                    ? '⚠ This entry contains JavaScript that will run on every website where GVF is active. Only install it if you trust the source.'
                                    : '',
                                preview: String(entry.code).slice(0, 1500) + (entry.code.length > 1500 ? '\n…' : ''),
                                confirmLabel: exists ? 'Overwrite' : 'Install',
                            });
                            if (!okInstall) return;
                            // Re-read storage: the modal may have been open while another tab changed it.
                            try {
                                const raw2 = GM_getValue('gvf_custom_svg_codes', null);
                                const p2 = raw2 ? JSON.parse(raw2) : null;
                                if (Array.isArray(p2)) codes = p2;
                            } catch (_) {}
                            const existsNow = codes.find(e => e.label === entry.label);
                            if (existsNow) {
                                const exists = existsNow;
                                exists.code = entry.code;
                                exists.type = detectedType;
                                exists.enabled = true;
                                exists.tags = entryTags;
                                exists.category = entryCategory;
                                exists.blendMode = entryBlend;
                                if (entryDesc) exists.description = entryDesc;
                            } else {
                                const newEntry = { id: 'csvg_' + Date.now(), label: entry.label, code: entry.code, type: detectedType, enabled: true, blendMode: entryBlend, tags: entryTags, category: entryCategory };
                                if (entryDesc) newEntry.description = entryDesc;
                                codes.push(newEntry);
                            }

                            GM_setValue('gvf_custom_svg_codes', JSON.stringify(codes));

                            const orig = btn.innerHTML;
                            btn.innerHTML = '✓ Installed!';
                            btn.disabled = true;
                            btn.classList.remove('btn-success');
                            btn.classList.add('btn-outline-success');
                            setTimeout(() => {
                                btn.innerHTML = orig;
                                btn.disabled = false;
                                btn.classList.add('btn-success');
                                btn.classList.remove('btn-outline-success');
                            }, 2000);
                        } catch (e) {
                            try { await gvfInstallModal({ title: 'Install failed', message: String(e && e.message || e), confirmLabel: 'OK', cancelLabel: null, tone: 'error' }); } catch (_) {}
                        } finally {
                            btn.__gvfBusy = false;
                        }
                    });
                });
            }

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', wireButtons, { once: true });
            } else {
                wireButtons();
            }
            new MutationObserver(wireButtons).observe(document.documentElement, { childList: true, subtree: true });
        } catch (_) {}
    })();

    if (window.__GVF_IMPORT_PAGE__) return;
    if (window.__GLOBAL_VIDEO_FILTER__) return;
    window.__GLOBAL_VIDEO_FILTER__ = true;

    // -------------------------
    // IDs / Constants
    // -------------------------
    const STYLE_ID = 'global-video-filter-style';
    const SVG_ID = 'global-video-filter-svg';
    const GPU_SVG_ID = 'gvf-gpu-svg';
    const GPU_GAIN_FILTER_ID = 'gvf-gpu-gain-filter';
    const GPU_AUTO_FILTER_ID = 'gvf-gpu-auto-filter';
    const GPU_PROFILE_FILTER_ID = 'gvf-gpu-profile-filter';
    const GPU_LUT_FILTER_ID = 'gvf-gpu-lut-filter';
    const WEBGL_CANVAS_ID = 'gvf-webgl-canvas';
    const WEBGL_WRAPPER_ATTR = 'data-gvf-webgl-wrapper';
    const RECORDING_HUD_ID = 'gvf-recording-hud';
    const CONFIG_MENU_ID = 'gvf-config-menu';
    const LUT_CONFIG_MENU_ID = 'gvf-lut-config-menu';
    const NOTIFICATION_ID = 'gvf-profile-notification';
    const svgNS = 'http://www.w3.org/2000/svg';

    // Base Tone Chain CSS (see GVF_BASE_SETTINGS at the top of the script)
    function baseToneCssString() {
        const b = GVF_BASE_SETTINGS;
        return ` brightness(${b.brightness}) contrast(${b.contrast}) saturate(${b.saturation})`;
    }

    // Hotkeys
    const HDR_TOGGLE_KEY = 'p';
    const PROF_TOGGLE_KEY = 'c';
    const GRADE_HUD_KEY = 'g';
    const IO_HUD_KEY = 'i';
    const AUTO_KEY = 'a';
    const SCOPES_KEY = 's';
    const GPU_MODE_KEY = 'x';
    const COMPARE_KEY = 'u'; // Ctrl+Alt+U: Before/After slider
    const PROFILE_CYCLE_KEY = 'F8'; // F8 / Shift+F8 for profile cycling

    // -------------------------
    // Throttling for less computationally intensive operations
    // -------------------------
    let lastRenderTime = 0;
    const RENDER_THROTTLE = 41; // ~24 FPS cap to reduce GPU load



    // Viewport size cached on resize: window.innerWidth/innerHeight can force a style/layout
    // flush, and the visibility helpers below run on every overlay update.
    let _gvfVpW = window.innerWidth || 0, _gvfVpH = window.innerHeight || 0;
    window.addEventListener('resize', () => {
        _gvfVpW = window.innerWidth || 0;
        _gvfVpH = window.innerHeight || 0;
    }, { passive: true });

    function isVideoRenderable(video) {
        if (!video) return false;
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return false;
        if (video.paused || video.ended) return false;
        const cs = window.getComputedStyle(video);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
        const r = gvfCachedRect(video);
        if (!r || r.width < 40 || r.height < 40) return false;
        if (r.bottom <= 0 || r.right <= 0) return false;
        if (r.top >= _gvfVpH || r.left >= _gvfVpW) return false;
        return true;
    }

    function isHudHostTabActive() {
        try {
            if (document.hidden) return false;
            if (document.visibilityState && document.visibilityState !== 'visible') return false;
            if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
                // Don't hide HUD if a GVF element currently has focus (e.g. slider, textarea, button)
                const focused = document.activeElement;
                if (!focused || !focused.closest(
                    '.gvf-video-overlay-io, .gvf-video-overlay-grade, .gvf-video-overlay, [id^="gvf-"]'
                )) return false;
            }
        } catch (_) { }
        return true;
    }

    function isHudVideoVisible(video) {
        if (!video) return false;
        if (!isHudHostTabActive()) return false;
        if (video.readyState < 1) return false;
        const cs = window.getComputedStyle(video);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
        const r = gvfCachedRect(video);
        if (!r || r.width < 40 || r.height < 40) return false;
        if (r.bottom <= 0 || r.right <= 0) return false;
        if (r.top >= _gvfVpH || r.left >= _gvfVpW) return false;
        return true;
    }

    function getHudPrimaryVideo() {
        if (!isHudHostTabActive()) return null;
        const videos = Array.from(document.querySelectorAll('video'));
        let best = null;
        let bestArea = 0;
        for (const video of videos) {
            if (!isHudVideoVisible(video)) continue;
            const r = gvfCachedRect(video);
            const area = Math.max(0, r.width) * Math.max(0, r.height);
            if (area > bestArea) {
                bestArea = area;
                best = video;
            }
        }
        return best;
    }

    function getGpuPrimaryVideo() {
        const videos = Array.from(document.querySelectorAll('video'));
        let best = null;
        let bestArea = 0;
        for (const video of videos) {
            if (!isVideoRenderable(video)) continue;
            const r = gvfCachedRect(video);
            const area = Math.max(0, r.width) * Math.max(0, r.height);
            if (area > bestArea) {
                bestArea = area;
                best = video;
            }
        }
        return best;
    }

    // Like getGpuPrimaryVideo but also matches paused/ended videos — needed for GLSL overlays
    function getWebglPrimaryVideo() {
        const videos = Array.from(document.querySelectorAll('video'));
        let best = null;
        let bestArea = 0;
        for (const video of videos) {
            if (!video) continue;
            if (gvfIsProbablyTransparentWebm(video)) {
                gvfRemoveCustomWebglCanvasesForVideo(video);
                continue;
            }
            if (video.readyState < 1 || video.videoWidth === 0 || video.videoHeight === 0) continue;
            const cs = window.getComputedStyle(video);
            if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
            const r = gvfCachedRect(video);
            if (!r || r.width < 40 || r.height < 40) continue;
            if (r.bottom <= 0 || r.right <= 0) continue;
            if (r.top >= _gvfVpH || r.left >= _gvfVpW) continue;
            const area = r.width * r.height;
            if (area > bestArea) { bestArea = area; best = video; }
        }
        return best;
    }


    // -------------------------
    // Video frame-ready guard
    // -------------------------
    // Prevents CSS/SVG/WebGL filters from touching HTML5 players while they only show
    // a loading poster/spinner/black prebuffer frame. A video becomes filterable only
    // after the browser has presented at least one decoded frame. Paused/stopped videos
    // stay filterable because the decoded-frame flag is kept until a real reload/reset.
    const GVF_VIDEO_READY_CLASS = 'gvf-video-ready';

    function hasGvfDecodedFrame(video) {
        try { return !!(video && video.__gvfHasDecodedFrame); } catch (_) { return false; }
    }

    function markGvfDecodedFrame(video) {
        try {
            if (!video) return;
            video.__gvfHasDecodedFrame = true;
            video.classList.add(GVF_VIDEO_READY_CLASS);
            try { scheduleOverlayUpdate(); } catch (_) {}
            try { CustomWebglOverlayManager.forceRender(); } catch (_) {}
            try { CustomCanvas2DOverlayManager.forceRender(); } catch (_) {}
        } catch (_) {}
    }

    function isGvfVideoFrameReady(video) {
        try {
            if (!video) return false;
            if (!video.videoWidth || !video.videoHeight) return false;
            if (video.readyState < 2) return false; // HAVE_CURRENT_DATA
            return hasGvfDecodedFrame(video);
        } catch (_) { return false; }
    }

    function requestGvfFrameMark(video) {
        try {
            if (!video || video.__gvfFrameRequestPending || hasGvfDecodedFrame(video)) return;
            if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return;
            video.__gvfFrameRequestPending = true;
            if (typeof video.requestVideoFrameCallback === 'function') {
                video.requestVideoFrameCallback(() => {
                    video.__gvfFrameRequestPending = false;
                    markGvfDecodedFrame(video);
                });
            } else {
                // Browser fallback: wait one paint after HAVE_CURRENT_DATA.
                requestAnimationFrame(() => {
                    video.__gvfFrameRequestPending = false;
                    if (video.readyState >= 2 && video.videoWidth && video.videoHeight) markGvfDecodedFrame(video);
                });
            }
        } catch (_) {
            try { video.__gvfFrameRequestPending = false; } catch (__) {}
        }
    }

    function refreshGvfVideoReadyClasses() {
        try {
            document.querySelectorAll('video').forEach(video => {
                if (isGvfVideoFrameReady(video)) video.classList.add(GVF_VIDEO_READY_CLASS);
                else {
                    video.classList.remove(GVF_VIDEO_READY_CLASS);
                    requestGvfFrameMark(video);
                }
            });
        } catch (_) {}
    }

    function wireGvfVideoReadyGuard(video) {
        try {
            if (!video || video.__gvfReadyGuardWired) return;
            video.__gvfReadyGuardWired = true;
            _gvfReadyGuarded.add(video);
            const maybeReady = () => {
                requestGvfFrameMark(video);
                if (isGvfVideoFrameReady(video)) video.classList.add(GVF_VIDEO_READY_CLASS);
                else video.classList.remove(GVF_VIDEO_READY_CLASS);
                // Fallback for browsers/players where requestVideoFrameCallback is late or unavailable.
                // This still waits until the element has real video dimensions/current frame data.
                clearTimeout(video.__gvfReadyFallbackTimer);
                video.__gvfReadyFallbackTimer = setTimeout(() => {
                    try {
                        if (!hasGvfDecodedFrame(video) && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
                            markGvfDecodedFrame(video);
                        }
                    } catch (_) {}
                }, 180);
                try { scheduleOverlayUpdate(); } catch (_) {}
            };
            const reset = () => {
                video.__gvfHasDecodedFrame = false;
                video.__gvfFrameRequestPending = false;
                video.classList.remove(GVF_VIDEO_READY_CLASS);
                try { scheduleOverlayUpdate(); } catch (_) {}
            };
            const LOAD_EVS = ['loadeddata', 'canplay', 'canplaythrough', 'playing', 'timeupdate', 'pause', 'seeked'];
            const RESET_EVS = ['loadstart', 'emptied', 'abort', 'error'];
            LOAD_EVS.forEach(ev => video.addEventListener(ev, maybeReady, { passive: true }));
            RESET_EVS.forEach(ev => video.addEventListener(ev, reset, { passive: true }));
            // Handler-Referenzen für den Abbau: wenn ein Video dauerhaft aus dem DOM
            // verschwindet, werden Listener und starke Referenzen wieder entfernt.
            video.__gvfReadyGuardHandlers = { maybeReady, reset, evs: LOAD_EVS, resetEvs: RESET_EVS };
            maybeReady();
        } catch (_) {}
    }

    // Weakly-strong hybrid: Registry der verdrahteten Videos (klein) + Sweep über die
    // vorhandene 500-ms-Sicherheitsprüfung. Verwaiste Videos fallen heraus, die Zahl
    // verfolgter Elemente sinkt nach dem Entfernen wieder auf den Ausgangswert.
    const _gvfReadyGuarded = new Set();
    function cleanupGvfReadyGuards() {
        if (!_gvfReadyGuarded.size) return;
        for (const v of Array.from(_gvfReadyGuarded)) {
            if (v.isConnected) continue;
            try {
                const h = v.__gvfReadyGuardHandlers;
                if (h) {
                    h.evs.forEach(ev => v.removeEventListener(ev, h.maybeReady));
                    h.resetEvs.forEach(ev => v.removeEventListener(ev, h.reset));
                }
                clearTimeout(v.__gvfReadyFallbackTimer);
                delete v.__gvfReadyGuardWired;
                delete v.__gvfReadyGuardHandlers;
                delete v.__gvfHasDecodedFrame;
                delete v.__gvfFrameRequestPending;
                v.classList.remove(GVF_VIDEO_READY_CLASS);
            } catch (_) { }
            _gvfReadyGuarded.delete(v);
        }
    }

    // True if any added/removed node is (or contains) an element with one of the given tag names.
    // Page-wide subtree observers fire constantly on sites like YouTube (hover states, tooltips,
    // lazy UI); reacting to every mutation with querySelectorAll + overlay updates stalls the
    // main thread and makes the GLSL render loop miss frames.
    // One shared subtree MutationObserver for the whole script instead of one per feature.
    // Subscribers get the raw mutation list; gvfObserveDom returns { disconnect() }.
    function gvfObserveDom(cb) {
        const self = gvfObserveDom;
        if (!self._subs) {
            self._subs = new Set();
            self._mo = new MutationObserver(mutations => {
                for (const fn of Array.from(self._subs)) {
                    try { fn(mutations); } catch (e) { try { console.warn('[GVF] DOM observer callback failed:', e); } catch (_) { } }
                }
            });
            self._mo.observe(document.documentElement || document.body, { childList: true, subtree: true });
        }
        self._subs.add(cb);
        return { disconnect() { self._subs.delete(cb); } };
    }

    // Live collection: checking .length is O(1), unlike querySelectorAll('video').
    const _gvfVideoElements = document.getElementsByTagName('video');
    function gvfHasVideos() { return _gvfVideoElements.length > 0; }

    function gvfMutationsTouch(mutations, tags) {
        for (const m of mutations) {
            for (const list of [m.addedNodes, m.removedNodes]) {
                for (const node of list) {
                    if (node.nodeType !== 1) continue;
                    if (tags.includes(node.nodeName)) return true;
                    if (node.firstElementChild && node.querySelector(tags.join(','))) return true;
                }
            }
        }
        return false;
    }

    function installGvfVideoReadyGuard() {
        try {
            document.querySelectorAll('video').forEach(wireGvfVideoReadyGuard);
            gvfObserveDom(mutations => {
                if (!gvfMutationsTouch(mutations, ['VIDEO'])) return;
                document.querySelectorAll('video').forEach(wireGvfVideoReadyGuard);
                refreshGvfVideoReadyClasses();
            });
            // Safety net only — skip work in background tabs and on pages without videos.
            // Auch der Verwaisten-Sweep läuft hier (kein eigener Timer).
            setInterval(() => {
                if (document.hidden || !gvfHasVideos()) return;
                refreshGvfVideoReadyClasses();
                cleanupGvfReadyGuards();
            }, 500);
            // Beim Zurückkehren aus dem Hintergrund einmal sofort synchronisieren,
            // statt bis zu 500 ms auf den nächsten Tick zu warten.
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden && gvfHasVideos()) refreshGvfVideoReadyClasses();
            }, { passive: true });
        } catch (_) {}
    }

    installGvfVideoReadyGuard();

    setInterval(() => {
        if (document.hidden || !gvfHasVideos()) return;
        try {
            Array.from(_gvfVideoElements).forEach(v => {
                if (gvfIsProbablyTransparentWebm(v)) gvfRemoveCustomWebglCanvasesForVideo(v);
            });
        } catch (_) {}
    }, 750);


    // -------------------------
    // LOG + DEBUG SWITCH
    // -------------------------
    let logs = true;    // console logs
    let debug = false;    // visual debug (Auto-dot) - DEFAULT FALSE

    // -------------------------
    // CSS.escape Polyfill
    // -------------------------
    const cssEscape = (s) => {
        try {
            if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(s));
        } catch (_) { }
        return String(s).replace(/[^a-zA-Z0-9_-]/g, (m) => '\\' + m);
    };

    // GM keys
    const K = {
        enabled: 'gvf_enabled',
        moody: 'gvf_moody',
        teal: 'gvf_teal',
        vib: 'gvf_vib',
        icons: 'gvf_icons',

        SL: 'gvf_sl',
        SR: 'gvf_sr',
        BL: 'gvf_bl',
        MIG_BL_FLIP: 'gvf_mig_bl_flip',
        MIG_BL_FLIP_PROF: 'gvf_mig_bl_flip_prof',
        WL: 'gvf_wl',
        DN: 'gvf_dn',
        EDGE: 'gvf_edge',

        HDR: 'gvf_hdr',
        HDR_LAST: 'gvf_hdr_last',

        PROF: 'gvf_profile',

        G_HUD: 'gvf_g_hud',
        I_HUD: 'gvf_i_hud',
        S_HUD: 'gvf_s_hud',

        RENDER_MODE: 'gvf_render_mode',

        U_CONTRAST: 'gvf_u_contrast',
        U_BLACK: 'gvf_u_black',
        U_WHITE: 'gvf_u_white',
        U_HIGHLIGHTS: 'gvf_u_highlights',
        U_SHADOWS: 'gvf_u_shadows',
        U_SAT: 'gvf_u_saturation',
        U_VIB: 'gvf_u_vibrance',
        U_SHARP: 'gvf_u_sharpen',
        U_GAMMA: 'gvf_u_gamma',
        U_GRAIN: 'gvf_u_grain',
        U_HUE: 'gvf_u_hue',

        U_R_GAIN: 'gvf_u_r_gain',
        U_G_GAIN: 'gvf_u_g_gain',
        U_B_GAIN: 'gvf_u_b_gain',

        AUTO_ON: 'gvf_auto_on',
        AUTO_STRENGTH: 'gvf_auto_strength',
        AUTO_LOCK_WB: 'gvf_auto_lock_wb',
        NOTIFY: 'gvf_notify',

        LOGS: 'gvf_logs',
        DEBUG: 'gvf_debug',

        // Color blindness filter
        CB_FILTER: 'gvf_cb_filter',

        // Profile Management
        ACTIVE_USER_PROFILE: 'gvf_active_user_profile',
        USER_PROFILES: 'gvf_user_profiles',
        USER_PROFILES_REV: 'gvf_user_profiles_rev',

        // LUT Profile Management
        LUT_ACTIVE_PROFILE: 'gvf_lut_active_profile',
        LUT_PROFILES: 'gvf_lut_profiles',
        LUT_PROFILES_REV: 'gvf_lut_profiles_rev',
        LUT_GROUPS: 'gvf_lut_groups',

        USER_PROFILE_MANAGER_POS: 'gvf_user_profile_manager_pos',
        LUT_PROFILE_MANAGER_POS: 'gvf_lut_profile_manager_pos',
        EXPERT_MANAGER_POS: 'gvf_expert_modal_pos',
        WS_MANAGER_POS: 'gvf_webscaly_modal_pos',

        // Custom SVG filter codes
        CUSTOM_SVG_CODES: 'gvf_custom_svg_codes',

        // GLSL render mode (light = 30fps, normal = 60fps, turbo = up to 120fps/source fps)
        GLSL_MODE: 'gvf_glsl_mode'
    };

    // -------------------------
    // Helpers
    // -------------------------
    const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
    const roundTo = (n, step) => Math.round(n / step) * step;
    const snap0 = (n, eps) => (Math.abs(n) <= eps ? 0 : n);
    const nFix = (n, digits = 1) => Number((Number(n) || 0).toFixed(digits));
    const gmGet = (key, fallback) => { try { return GM_getValue(key, fallback); } catch (_) { return fallback; } };
    const gmSet = (key, val) => { try { GM_setValue(key, val); } catch (_) { } };

    // SVG detail controls for the video filter. Neural WebGPU models are
    // not part of this userscript. Keep the existing storage key for saved settings.
    const WS_KEY = 'gvf_webscaly_settings_v1';
    const WS_DEFAULTS = Object.freeze({ enabled: false, algorithm: 'spatial', scale: 'auto',
        strength: 0.35, denoise: 0.12, deband: 0,
        vibrance: 0, contrast: 0, brightness: 0,
        linearRgbEnabled: false, linearExposureEV: 0, displayGamma: 1 });
    const WS_PRESETS = Object.freeze([
        { name: 'Anime', settings: { algorithm: 'anime4k', scale: '1.5', strength: .15, denoise: .1, deband: .35, vibrance: .1 } },
        { name: 'Live action', settings: { algorithm: 'fsrcnnx', scale: '1.5', strength: .3, denoise: .12, deband: .15 } },
        { name: 'Low-res rescue', settings: { algorithm: 'fsrcnnx', scale: '2', strength: .45, denoise: .3, deband: .3, vibrance: .05, contrast: .05 } },
        { name: 'Soft detail', settings: { algorithm: 'spatial', scale: 'native', strength: .3, denoise: 0, deband: 0 } },
        { name: 'Linear Neutral', settings: { linearRgbEnabled: true, linearExposureEV: 0, displayGamma: 1 } }
    ]);
    function wsNormalize(value) {
        const s = value && typeof value === 'object' ? value : {};
        const pick = (key, allowed) => allowed.includes(s[key]) ? s[key] : WS_DEFAULTS[key];
        const num = (key, min, max) => Number.isFinite(Number(s[key])) ? clamp(Number(s[key]), min, max) : WS_DEFAULTS[key];
        return { enabled: typeof s.enabled === 'boolean' ? s.enabled : WS_DEFAULTS.enabled,
            algorithm: pick('algorithm', ['spatial', 'anime4k', 'fsrcnnx']),
            scale: pick('scale', ['auto', 'native', '1.5', '2']),
            strength: num('strength', 0, 1),
            denoise: num('denoise', 0, 1), deband: num('deband', 0, 1),
            vibrance: num('vibrance', -1, 1), contrast: num('contrast', -1, 1),
            brightness: num('brightness', -1, 1),
            linearRgbEnabled: typeof s.linearRgbEnabled === 'boolean' ? s.linearRgbEnabled : WS_DEFAULTS.linearRgbEnabled,
            linearExposureEV: num('linearExposureEV', -2, 2),
            displayGamma: num('displayGamma', 0.5, 3) };
    }
    function wsNormalizeConfig(data) {
        const sites = Array.isArray(data?.sites) ? data.sites.filter(x => x && typeof x.origin === 'string')
            .slice(0, 200).map(x => ({ origin: x.origin, subdomains: !!x.subdomains, settings: wsNormalize(x.settings) })) : [];
        const presets = Array.isArray(data?.presets) ? data.presets.filter(x => x && typeof x.name === 'string')
            .slice(0, 30).map(x => ({ name: x.name.slice(0, 50), settings: wsNormalize(x.settings) })) : [];
        return { defaults: wsNormalize(data?.defaults), sites, presets,
            preferences: { paused: !!data?.preferences?.paused } };
    }
    function wsLoad() {
        try {
            const raw = gmGet(WS_KEY, null);
            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return wsNormalizeConfig(data);
        } catch (_) { return { defaults: wsNormalize(), sites: [], presets: [], preferences: { paused: false } }; }
    }
    let wsConfig = wsLoad();
    const wsSave = () => gmSet(WS_KEY, JSON.stringify(wsConfig));
    function wsOrigin() { try { return location.origin; } catch (_) { return ''; } }
    function wsSite() {
        const origin = wsOrigin();
        return wsConfig.sites.find(x => x.origin === origin) || wsConfig.sites.find(x => {
            try { const u = new URL(x.origin); return x.subdomains && u.protocol === location.protocol &&
                location.hostname.endsWith('.' + u.hostname); } catch (_) { return false; }
        }) || null;
    }
    function wsActive() { return wsSite()?.settings || wsConfig.defaults; }
    function wsEnabled() {
        const s = wsActive();
        return renderMode === 'svg' && s.enabled && !wsConfig.preferences.paused && !isFilterBlockedByDrm();
    }
    const nowMs = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const isFirefox = () => { try { return /firefox/i.test(navigator.userAgent || ''); } catch (_) { return false; } };

    // -------------------------
    // Custom SVG Codes  { id, label, code, enabled }
    // -------------------------
    let customSvgCodes = [];

    // ── GLSL Domain Blacklist ─────────────────────────────────────────────────
    // Hostnames where GLSL (WebGL) custom filters are blocked (e.g. DRM sites).
    // Stored as JSON array of hostname strings in GM key 'gvf_glsl_domain_blacklist'.
    const K_GLSL_BLACKLIST = 'gvf_glsl_domain_blacklist';

    let _glslBlacklist = [];

    function loadGlslBlacklist() {
        try {
            const raw = gmGet(K_GLSL_BLACKLIST, null);
            if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) { _glslBlacklist = p.map(s => String(s).toLowerCase().trim()).filter(Boolean); return; } }
        } catch (_) {}
        _glslBlacklist = [];
    }

    function saveGlslBlacklist() {
        try { gmSet(K_GLSL_BLACKLIST, JSON.stringify(_glslBlacklist)); } catch (_) {}
    }

    function isCurrentDomainGlslBlacklisted() {
        const host = (location.hostname || '').toLowerCase();
        return _glslBlacklist.some(entry => host === entry || host.endsWith('.' + entry));
    }

    const _isEdgeBrowser = /Edg\//.test(navigator.userAgent);
    function isFilterBlockedByDrm() { return _isEdgeBrowser && isCurrentDomainGlslBlacklisted(); }

    loadGlslBlacklist();

    // ── DRM Auto-Detection ────────────────────────────────────────────────────
    // Strategy: attach an 'encrypted' event listener to every video element as early
    // as possible via MutationObserver. This event fires reliably on DRM content
    // (Crunchyroll, Netflix, Disney+, etc.) and never on plain CDN streams
    // (YouTube, Twitch). No pixel readback, no getSessions() — both were unreliable.
    //
    // Fallback: if the video is already past the encrypted phase when we attach,
    // check video.mediaKeys !== null as a secondary signal. This is weaker but
    // combined with the video being in readyState >= 3 it is reliable enough.
    // YouTube/Twitch do NOT set mediaKeys despite using HLS/DASH.
    let _drmCheckScheduled = false;
    const _drmObservedVideos = new WeakSet();

    function _attachDrmListenerToVideo(video) {
        if (_drmObservedVideos.has(video)) return;
        _drmObservedVideos.add(video);
        // Primary: encrypted event — zero false positives
        video.addEventListener('encrypted', () => {
            if (isCurrentDomainGlslBlacklisted()) return;
            log('[GVF DRM] encrypted event fired on video');
            _autoBlacklistHost('encrypted event');
        }, { once: true });
        log('[GVF DRM] attached encrypted listener to video element');
    }

    function scheduleDrmCheck(delay = 2000) {
        if (_drmCheckScheduled) return;
        if (isCurrentDomainGlslBlacklisted()) return;
        _drmCheckScheduled = true;
        setTimeout(() => {
            _drmCheckScheduled = false;
            _runDrmCheck();
        }, delay);
    }

    function _runDrmCheck() {
        if (isCurrentDomainGlslBlacklisted()) return;
        const all = Array.from(document.querySelectorAll('video'));
        // Attach encrypted listener to ALL video elements found, not just the active one
        all.forEach(v => _attachDrmListenerToVideo(v));

        const video = all.find(v => !v.paused && !v.ended && v.readyState >= 2 && v.videoWidth > 0)
                   || all.find(v => v.videoWidth > 0)
                   || all[0] || null;
        if (!video) { log('[GVF DRM] No video found'); return; }
        if (video.videoWidth === 0) { scheduleDrmCheck(3000); return; }

        // Fallback: video.mediaKeys set means the browser has already negotiated a
        // key system. YouTube and Twitch do NOT set mediaKeys — they use plain HLS/DASH.
        // This catches cases where the encrypted event already fired before we attached.
        const mk = video.mediaKeys || video.webkitMediaKeys || video.mozMediaKeys;
        if (mk && video.readyState >= 3) {
            log('[GVF DRM] mediaKeys present + readyState>=3 → DRM confirmed');
            _autoBlacklistHost('mediaKeys present after playback started');
        }
    }
    function _autoBlacklistHost(reason) {
        const host = (location.hostname || '').toLowerCase();
        if (!host || _glslBlacklist.includes(host)) return;
        _glslBlacklist.push(host);
        saveGlslBlacklist();
        log('[GVF DRM] ' + reason + ' → auto-blacklisted ' + host);
        if (_isEdgeBrowser && renderMode === 'gpu') {
            renderMode = 'svg';
            gmSet(K.RENDER_MODE, renderMode);
            setTimeout(() => {
                try { deactivateWebGLMode(); } catch(_) {}
                try { regenerateSvgImmediately(); } catch(_) {}
                try { showToggleNotification('GPU Mode disabled', false, 'DRM detected — switched to SVG'); } catch(_) {}
            }, 0);
        }
        updateCustomWebglOverlays();
        const modal = document.getElementById('gvf-custom-svg-modal');
        if (modal && modal._gvfRenderList) modal._gvfRenderList();
    }

    function loadCustomSvgCodes() {
        try {
            const raw = gmGet(K.CUSTOM_SVG_CODES, null);
            if (raw) {
                const p = JSON.parse(raw);
                if (Array.isArray(p)) { customSvgCodes = p.filter(e => e && e.id); return; }
            }
        } catch (_) {}
        customSvgCodes = [];
    }

    function saveCustomSvgCodes() {
        try { gmSet(K.CUSTOM_SVG_CODES, JSON.stringify(customSvgCodes)); } catch (_) {}
        // Update count badge in HUD if visible
        const badge = document.getElementById('gvf-svg-codes-count');
        if (badge) {
            const ac = customSvgCodes.filter(e => e.enabled).length;
            badge.textContent = customSvgCodes.length ? `${ac}/${customSvgCodes.length} active` : '';
        }
    }

    function parseCustomSvgCode(codeStr) {
        // Manual parser: extract tag name + attributes, build SVGElements via createElementNS.
        // Avoids DOMParser entirely — no CSP/namespace/whitespace issues.
        try {
            const results = [];
            // Match self-closing or open tags: <tagName attr="val" .../>  or <tagName ...>
            const tagRe = /<([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^>]*?)?)\s*\/?>/g;
            let m;
            while ((m = tagRe.exec(codeStr)) !== null) {
                const tagName = m[1];
                const attrStr = m[2] || '';
                const el = document.createElementNS('http://www.w3.org/2000/svg', tagName);

                // Parse attributes: name="value" or name='value'
                const attrRe = /([a-zA-Z][a-zA-Z0-9_:-]*)\s*=\s*(?:"([\s\S]*?)"|'([\s\S]*?)')/g;
                let am;
                while ((am = attrRe.exec(attrStr)) !== null) {
                    const attrName = am[1];
                    // Normalize whitespace in the value (newlines → space)
                    const attrVal = (am[2] !== undefined ? am[2] : am[3]).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
                    el.setAttribute(attrName, attrVal);
                }
                results.push(el);
            }
            return results.length ? results : null;
        } catch (_) { return null; }
    }


    function gvfIsProbablyTransparentWebm(video) {
        try {
            if (!video || video.tagName !== 'VIDEO') return false;

            const srcs = [];
            if (video.currentSrc) srcs.push(video.currentSrc);
            if (video.src) srcs.push(video.src);
            video.querySelectorAll && video.querySelectorAll('source').forEach(s => {
                if (s.src) srcs.push(s.src);
                if (s.type) srcs.push(s.type);
            });

            const joined = srcs.join(' ').toLowerCase();

            // Most transparent HTML5 videos are VP8/VP9 WebM with alpha.
            if (joined.includes('.webm')) return true;
            if (joined.includes('video/webm')) return true;
            if (joined.includes('vp8') || joined.includes('vp9')) return true;

            // Manual escape hatch for websites:
            // <video data-gvf-alpha="1">
            if (video.hasAttribute('data-gvf-alpha') || video.hasAttribute('data-alpha')) return true;

            return false;
        } catch (_) {
            return false;
        }
    }

    function gvfRemoveCustomWebglCanvasesForVideo(video) {
        try {
            document.querySelectorAll('canvas[data-gvf-custom-webgl-chain="1"]').forEach(c => {
                const vr = video ? video.getBoundingClientRect() : null;
                const cr = c.getBoundingClientRect();
                if (!vr) { c.remove(); return; }
                const overlap = !(cr.right < vr.left || cr.left > vr.right || cr.bottom < vr.top || cr.top > vr.bottom);
                if (overlap || gvfIsProbablyTransparentWebm(video)) c.remove();
            });
        } catch (_) {}
    }

    // -------------------------
    // Custom WebGL Overlay Manager
    // Handles type:'webgl' entries: each active entry gets its own fullscreen canvas
    // overlaid on the primary video. Fragment shader receives:
    //   uniform sampler2D u_video;  (video frame texture)
    //   uniform vec2      u_res;    (canvas width, height)
    //   in vec2           v_uv;     (0..1 UV, WebGL2 / GLSL300)
    // -------------------------
    // ── GLSL overlay shared state ─────────────────────────────────────────────
    let _scrollZoom = 1.0;
    const _ZOOM_MIN = 0.5, _ZOOM_MAX = 8.0, _ZOOM_STEP = 0.15;
    document.addEventListener('wheel', e => {
        // Only zoom when mouse is over a video element
        const vid = document.querySelector('video');
        if (!vid) return;
        // Cached rect: a live getBoundingClientRect() here forced a full reflow on every wheel tick.
        const r = GvfRectCache.get(vid);
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        e.preventDefault();
        const delta = e.deltaY > 0 ? -_ZOOM_STEP : _ZOOM_STEP;
        _scrollZoom = Math.min(_ZOOM_MAX, Math.max(_ZOOM_MIN, _scrollZoom + delta));
    }, { passive: false });
    // Runs fn right after the next frame has been rendered. Layout is clean at that point,
    // so getBoundingClientRect()/getComputedStyle() reads don't force a synchronous reflow.
    function gvfAfterNextPaint(fn) {
        requestAnimationFrame(() => setTimeout(fn, 0));
    }

    // Rect via GvfRectCache for the video/overlay helpers (visibility checks, primary-video
    // selection, HUD positioning). These run on timeupdate/scroll/overlay updates and used to
    // interleave style writes with live getBoundingClientRect() reads -> repeated forced reflows
    // while the page was layout-dirty from hover effects. Falls back to a live read if the cache
    // is not initialised yet.
    function gvfCachedRect(el) {
        try { return GvfRectCache.get(el); } catch (_) { return el.getBoundingClientRect(); }
    }

    // ── GvfRectCache ──────────────────────────────────────────────────────────
    // Root cause of hover-nav lag: _doRender()/drawLoop() called getBoundingClientRect()
    // on the video (and its parent) on EVERY rAF tick (24-60x/sec), unconditionally.
    // getBoundingClientRect() forces a synchronous style/layout flush if anything on the
    // page is layout-dirty. Native player controls (nav/scrubber) run their own hover
    // CSS transitions (opacity/transform on the chrome bar, tooltips being inserted/
    // removed), which dirty layout continuously while hovered. With GLSL filters active,
    // our loop was then forcing a full synchronous reflow on top of that every single
    // frame -> main-thread stalls -> visible video stutter, specifically while hovering.
    // Fix: stop reading layout every frame. Cache the rect and only recompute it when the
    // element could actually have moved/resized (ResizeObserver + scroll/resize), plus a
    // slow safety-net poll. The render loop then does zero forced-layout reads.
    //
    // Mouse-move-outside-the-player lag: the recompute itself (poll + scroll) ran from a
    // timer / *before* the frame's layout (rAF). While the mouse moves over page elements
    // with hover effects, layout is dirty almost all the time, so each of those reads forced
    // a full synchronous reflow of the whole page -> periodic main-thread stalls -> the GLSL
    // loop missed frames. Recomputes now run right AFTER a frame has been rendered, when the
    // browser has just finished layout and reading rects is (nearly) free.
    const GvfRectCache = (() => {
        const _cache = new WeakMap(); // el -> DOMRect
        const _tracked = new Set();
        const _ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(entries => {
            // RO callbacks run after layout -> these reads are clean.
            for (const entry of entries) {
                const el = entry.target;
                if (el.isConnected) _cache.set(el, el.getBoundingClientRect());
            }
        }) : null;
        let _recomputePending = false;
        function _recomputeAll() {
            _recomputePending = false;
            for (const el of _tracked) {
                if (el.isConnected) _cache.set(el, el.getBoundingClientRect());
                else untrack(el); // drop removed elements (and their strong ref in _tracked)
            }
        }
        function _scheduleRecompute() {
            if (_recomputePending) return;
            _recomputePending = true;
            gvfAfterNextPaint(_recomputeAll);
        }
        window.addEventListener('scroll', _scheduleRecompute, { passive: true, capture: true });
        window.addEventListener('resize', _scheduleRecompute, { passive: true });
        document.addEventListener('fullscreenchange', _scheduleRecompute, { passive: true });
        // Safety net for layout shifts that aren't scroll/resize/element-resize
        // (e.g. sibling elements loading in, theater-mode toggles).
        setInterval(() => { if (!document.hidden && _tracked.size) _scheduleRecompute(); }, 400);
        function track(el) {
            if (!el || _tracked.has(el)) return;
            _tracked.add(el);
            if (_ro) { try { _ro.observe(el); } catch (_) {} }
            _cache.set(el, el.getBoundingClientRect());
        }
        function untrack(el) {
            if (!el || !_tracked.has(el)) return;
            _tracked.delete(el);
            if (_ro) { try { _ro.unobserve(el); } catch (_) {} }
            _cache.delete(el);
        }
        function get(el) {
            if (!el) return null;
            if (!_tracked.has(el)) track(el);
            const r = _cache.get(el);
            return r || el.getBoundingClientRect();
        }
        return { get, track, untrack };
    })();

    let _rawMouseClientX = 0, _rawMouseClientY = 0;
    document.addEventListener('mousemove', e => {
        // Store raw client coords — each instance computes relative to its own video BCR
        _rawMouseClientX = e.clientX;
        _rawMouseClientY = e.clientY;
        // Nothing else here: this runs on EVERY mouse event. The old normalized fallback read
        // window.innerWidth/innerHeight, which can force a synchronous style/layout flush — and
        // while the mouse moves over page elements with hover effects the layout is dirty on
        // every event -> forced reflow per mousemove -> GLSL loop misses frames (stutter).
    }, { passive: true });

    function _getStrength() {
        // Returns a 0..1 value representing how many/how intense filters are active
        let s = 0, n = 0;
        if (enabled)     { s += 1; n++; }
        if (darkMoody)   { s += 1; n++; }
        if (tealOrange)  { s += 1; n++; }
        if (vibrantSat)  { s += 1; n++; }
        if (normHDR() !== 0) { s += Math.abs(normHDR()); n++; }
        return n > 0 ? Math.min(1, s / n) : 0;
    }

    function _getLayers() {
        let n = 0;
        if (enabled)         n++;
        if (darkMoody)       n++;
        if (tealOrange)      n++;
        if (vibrantSat)      n++;
        if (normHDR() !== 0) n++;
        if (autoOn)          n++;
        return n;
    }

    // ── GVF Frame Analyzer ────────────────────────────────────────────────────
    // Samples the video every 30 frames on a 64x36 canvas.
    // Results → window.__gvfFrameStats, injected as uniforms into all custom WebGL shaders:
    //   u_avg_lum, u_avg_r, u_avg_g, u_avg_b, u_contrast
    const GvfFrameAnalyzer = (() => {
        const _canvas = document.createElement('canvas');
        _canvas.width = 64; _canvas.height = 36;
        const _ctx = _canvas.getContext('2d', { alpha: false, willReadFrequently: true });
        let _frameCount = 0;
        let _video = null;
        window.__gvfFrameStats = { avg_lum: 0.5, avg_r: 0.5, avg_g: 0.5, avg_b: 0.5, contrast: 0.5 };

        function _analyze() {
            if (!_ctx || !_video || _video.readyState < 2 || _video.paused) return;
            try {
                _ctx.drawImage(_video, 0, 0, 64, 36);
                const d = _ctx.getImageData(0, 0, 64, 36).data;
                let sumR = 0, sumG = 0, sumB = 0, sumLum = 0;
                let minLum = 1.0, maxLum = 0.0;
                const n = d.length / 4;
                for (let i = 0; i < d.length; i += 4) {
                    const r = d[i] / 255, g = d[i+1] / 255, b = d[i+2] / 255;
                    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                    sumR += r; sumG += g; sumB += b; sumLum += lum;
                    if (lum < minLum) minLum = lum;
                    if (lum > maxLum) maxLum = lum;
                }
                window.__gvfFrameStats = {
                    avg_lum:  sumLum / n,
                    avg_r:    sumR   / n,
                    avg_g:    sumG   / n,
                    avg_b:    sumB   / n,
                    contrast: maxLum - minLum
                };
            } catch (_) {}
        }

        return {
            setVideo(v) { _video = v; },
            tick() { if (++_frameCount % 30 === 0) _analyze(); }
        };
    })();

    // Parse // @uniform float u_name default min max "Label" annotations from shader code
    // Also parses // @select float u_name default "Label" 0:Option A,1:Option B,2:Option C
    function parseUniformDefs(src) {
        if (!src) return [];
        const defs = [];
        const hasDef = (name) => defs.some(d => d && d.name === name);
        const addSlider = (name, def, min, max, label, pos = 0) => {
            if (!name || hasDef(name)) return;
            const v = Number(def);
            if (!Number.isFinite(v)) return;
            defs.push({ name, def: v, min: Number(min), max: Number(max), label: label || name, kind: 'slider', _pos: pos });
        };

        // @uniform sliders
        const re = /\/\/\s*@uniform\s+float\s+(\w+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)(?:\s+"([^"]*)")?/g;
        let m;
        while ((m = re.exec(src)) !== null)
            addSlider(m[1], parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4]), m[5] || m[1], m.index);

        // Numeric #define sliders, so imported mpv/Anime4K shaders expose controls without editing the GLSL.
        // Supported:
        //   #define STRENGTH 1.0
        //   #define THRESHOLD 0.1
        // Booleans/macros are intentionally ignored.
        const defRe = /^\s*#define\s+([A-Za-z_]\w*)\s+(-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)(?:f)?(?:\s*(?:\/\/\s*(.*))?)?$/mg;
        let dm;
        while ((dm = defRe.exec(src)) !== null) {
            const rawName = dm[1];
            if (/^(PI|M_PI|E|TAU)$/i.test(rawName) || /^P[0-9]+$/i.test(rawName)) continue;
            const val = parseFloat(dm[2]);
            if (!Number.isFinite(val)) continue;
            const uName = 'u_def_' + rawName;
            let min = 0.0, max = Math.max(2.0, Math.abs(val) * 2.0);
            if (val < 0) { min = val * 2.0; max = Math.abs(val) * 2.0; }
            if (val > 0 && val <= 1.0) { min = 0.0; max = 2.0; }
            if (/threshold|thresh|cutoff|limit|scale|strength|curve|amount|blend|mix|gain|sharp/i.test(rawName)) {
                min = 0.0;
                max = Math.max(2.0, Math.abs(val) * 2.0);
            }
            // Preprocessor pattern selectors like LumaSharpenHook's `#define pattern 2`
            // are handled by GVF compatibility code as runtime slider uniforms.
            if (/^pattern$/i.test(rawName)) {
                min = 1.0;
                max = 9.0;
            }
            addSlider(uName, val, min, max, rawName.replace(/_/g, ' '), dm.index);
        }

        // mpv/libplacebo hook shaders get always-visible control sliders even if the shader has no #define controls.
        if (/^\s*\/\/!\s*(?:HOOK|BIND|SAVE|DESC)\b/m.test(src) || /\bHOOKED_(?:tex|texOff|pos|pt|size)\b/.test(src)) {
            addSlider('u_gvf_mix', 1.0, 0.0, 1.0, 'Effect Mix', -20);
            addSlider('u_gvf_offset_scale', 1.0, 0.25, 2.0, 'Offset Scale', -10);
        }

        // KrigBilateral is a multi-pass mpv chroma upscaler. In GVF it runs through
        // a single-pass compatibility implementation, so expose meaningful controls.
        if (/KrigBilateral|LOWRES_Y|CHROMA_tex|LUMA_tex/i.test(src)) {
            addSlider('u_krig_strength', 1.0, 0.0, 2.0, 'Krig Strength', -35);
            addSlider('u_krig_radius', 1.0, 0.5, 3.0, 'Krig Radius', -34);
            addSlider('u_krig_chroma', 1.0, 0.0, 2.0, 'Chroma Restore', -33);
            addSlider('u_krig_luma', 0.35, 0.0, 1.5, 'Luma Protect', -32);
        }


        // Built-in compatibility sliders for common imported mpv shaders.
        // These original files are multi-pass; GVF runs them as safe single-pass approximations.
        if (/Adaptive sharpen|adaptive-sharpen|curve_height|overshoot_ctrl/i.test(src)) {
            addSlider('u_as_strength', 1.0, 0.0, 3.0, 'Adaptive Sharpen Strength', -80);
            addSlider('u_as_radius', 1.0, 0.25, 2.5, 'Adaptive Sharpen Radius', -79);
            addSlider('u_as_edge_threshold', 0.035, 0.0, 0.25, 'Adaptive Edge Threshold', -78);
            addSlider('u_as_clamp', 0.45, 0.05, 1.0, 'Adaptive Clamp', -77);
        }
        if (/Anime4K-v3\.2-Upscale-CNN-x2-\(M\)|conv2d_last_tf|Depth-to-Space/i.test(src)) {
            addSlider('u_a4k_strength', 1.0, 0.0, 2.0, 'Anime4K Strength', -70);
            addSlider('u_a4k_edge', 0.65, 0.0, 2.0, 'Anime4K Edge Boost', -69);
            addSlider('u_a4k_detail', 0.85, 0.0, 2.0, 'Anime4K Detail', -68);
            addSlider('u_a4k_offset', 1.0, 0.25, 2.5, 'Anime4K Radius', -67);
        }


        // Cheap Upscaling Triangulation compatibility controls.
        // Original shader needs compile-time #defines and vertex varyings; GVF runs it as a safe single-pass approximation.
        if (/Cheap Upscaling Triangulation|EDGE_USE_FAST_LUMA|USE_DYNAMIC_BLEND|BLEND_MIN_CONTRAST_EDGE|STATIC_BLEND_SHARPNESS|HARD_EDGES_THRESHOLD|SOFT_EDGES_SHARPENING|HARD_EDGES_SEARCH_MAX_DISTANCE|screenCoords|c05|c06|c09|c10/i.test(src)) {
            addSlider('u_cut_strength', 1.0, 0.0, 2.5, 'CUT Strength', -90);
            addSlider('u_cut_radius', 1.0, 0.25, 2.5, 'CUT Radius', -89);
            addSlider('u_cut_edge_min', 0.02, 0.0, 0.25, 'Edge Min Value', -88);
            addSlider('u_cut_sharpness', 0.50, 0.0, 1.0, 'Blend Sharpness', -87);
            addSlider('u_cut_dynamic', 1.0, 0.0, 1.0, 'Dynamic Blend', -86);
            addSlider('u_cut_fast_luma', 0.0, 0.0, 1.0, 'Fast Luma', -85);
        }


        // FidelityFX FSR v1.x compatibility controls.
        // Original mpv shader uses compile-time #if flags and two passes (EASU + RCAS).
        // GVF runs it as a safe single-pass EASU/RCAS approximation with runtime sliders.
        if (/FidelityFX|FSR_EASU|FSR_RCAS|EASUTEX|FsrEasuTap|FSR_PQ/i.test(src)) {
            addSlider('u_fsr_strength', 1.0, 0.0, 2.0, 'FSR Strength', -100);
            addSlider('u_fsr_radius', 1.0, 0.25, 2.5, 'FSR Radius', -99);
            addSlider('u_fsr_sharpness', 0.70, 0.0, 2.0, 'RCAS Sharpness', -98);
            addSlider('u_fsr_edge', 0.35, 0.0, 1.5, 'EASU Edge', -97);
            addSlider('u_fsr_denoise', 0.60, 0.0, 1.0, 'RCAS Denoise', -96);
        }

        // @select dropdowns — format: // @select float name default "Label" 0:Opt A,1:Opt B
        const re2 = /\/\/\s*@select\s+float\s+(\w+)\s+([\d.eE+-]+)\s+"([^"]*)"\s+([\d.,:\w\s()-]+)/g;
        let m2;
        while ((m2 = re2.exec(src)) !== null) {
            const options = m2[4].trim().split(',').map(o => {
                const [val, ...rest] = o.trim().split(':');
                return { value: parseFloat(val), label: rest.join(':').trim() };
            }).filter(o => !isNaN(o.value));
            if (options.length > 0 && !hasDef(m2[1]))
                defs.push({ name: m2[1], def: parseFloat(m2[2]), label: m2[3], kind: 'select', options, _pos: m2.index });
        }
        // Sort by order of appearance in source
        defs.sort((a, b) => (a._pos ?? 0) - (b._pos ?? 0));
        defs.forEach(d => { try { delete d._pos; } catch (_) {} });
        return defs;
    }

    // Parse Canvas 2D param annotations:
    // // @param name default min max "Label"           → number slider
    // // @paramselect name default "Label" val:Opt,...  → dropdown (string or number)
    function parseParamDefs(src) {
        if (!src) return [];
        const defs = [];
        // @param sliders — use \b or negative lookahead to avoid matching @paramselect
        const re = /\/\/\s*@param(?!select)\s+(\w+)\s+([\d.eE+\-"'A-Za-z:/._-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+"([^"]*)"/g;
        let m;
        while ((m = re.exec(src)) !== null) {
            const def = isNaN(parseFloat(m[2])) ? m[2].replace(/['"]/g,'') : parseFloat(m[2]);
            defs.push({ name: m[1], def, min: parseFloat(m[3]), max: parseFloat(m[4]), label: m[5], kind: 'slider' });
        }
        // @paramselect dropdowns — string or number options
        const re2 = /\/\/\s*@paramselect\s+(\w+)\s+([^\s"]+|"[^"]*")\s+"([^"]*)"\s+(.+)/g;
        let m2;
        while ((m2 = re2.exec(src)) !== null) {
            const rawDef = m2[2].replace(/['"]/g,'');
            const def = isNaN(parseFloat(rawDef)) ? rawDef : parseFloat(rawDef);
            const options = m2[4].trim().split(',').map(o => {
                const col = o.trim().indexOf(':');
                if (col === -1) return null;
                const val = o.trim().slice(0, col).trim().replace(/['"]/g,'');
                const label = o.trim().slice(col+1).trim();
                const numVal = isNaN(parseFloat(val)) ? val : parseFloat(val);
                return { value: numVal, label };
            }).filter(Boolean);
            if (options.length > 0)
                defs.push({ name: m2[1], def, label: m2[3], kind: 'select', options });
        }
        defs.sort((a, b) => src.indexOf('@param' + (a.kind==='select'?'select ':' ') + a.name) - src.indexOf('@param' + (b.kind==='select'?'select ':' ') + b.name));
        return defs;
    }

    // Build a JS variable injection prefix from Canvas 2D entry params
    function buildParamPrefix(entry) {
        const defs = parseParamDefs(entry.code || '');
        if (!defs.length) return '';
        return defs.map(d => {
            const val = (entry.params && entry.params[d.name] !== undefined) ? entry.params[d.name] : d.def;
            return typeof val === 'string' ? `const ${d.name} = ${JSON.stringify(val)};` : `const ${d.name} = ${val};`;
        }).join('\n') + '\n';
    }
    // ─────────────────────────────────────────────────────────────────────────
    // GLSL shared helpers (module-level so validateGlslCode can access them)
    // ─────────────────────────────────────────────────────────────────────────

    let _isWeakGPU = false;

    function _detectWeakGPU(gl) {
        try {
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            if (!ext) return false;
            const renderer = (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
            const vendor   = (gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)   || '').toLowerCase();
            const isIntelIntegrated = /intel/i.test(vendor) && /uhd|hd graphics|\biris\b(?! xe)/i.test(renderer);
            log('[GVF GPU] renderer="' + renderer + '" vendor="' + vendor + '" weakGPU=' + isIntelIntegrated);
            return isIntelIntegrated;
        } catch (_) { return false; }
    }


    function _isMpvHookShader(src) {
        return !!src && (/^\s*\/\/!\s*(?:DESC|HOOK|BIND|SAVE|WIDTH|HEIGHT|COMPONENTS)\b/m.test(src) ||
            /\bHOOKED_(?:tex|texOff|pos|pt|size)\b/.test(src) ||
            /\b\w+_(?:tex|texOff|pt|pos|size)\b/.test(src));
    }

    function _replaceNumericDefinesWithUniforms(src) {
        return String(src || '').replace(/^\s*#define\s+([A-Za-z_]\w*)\s+(-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)(?:f)?(?:\s*(?:\/\/.*)?)?$/mg, (line, name) => {
            if (/^(PI|M_PI|E|TAU|axis|pattern|USE_DYNAMIC_BLEND|EDGE_USE_FAST_LUMA|SOFT_EDGES_SHARPENING|BLEND_MIN_CONTRAST_EDGE|BLEND_MAX_CONTRAST_EDGE|BLEND_MIN_SHARPNESS|BLEND_MAX_SHARPNESS|STATIC_BLEND_SHARPNESS|EDGE_MIN_VALUE|HARD_EDGES_THRESHOLD|SOFT_EDGES_SHARPENING_AMOUNT|HARD_EDGES_SEARCH_MIN_CONTRAST|HARD_EDGES_SEARCH_MAX_DISTANCE|FSR_PQ|FSR_EASU_DERING|FSR_EASU_SIMPLE_ANALYSIS|FSR_EASU_QUIT_EARLY|FSR_EASU_DIR_THRESHOLD|FSR_RCAS_DENOISE|FSR_RCAS_LIMIT|SHARPNESS)$/i.test(name)) return line;
            return `#define ${name} u_def_${name}`;
        });
    }

    function _stripDuplicateNamedFunctions(src) {
        const s0 = String(src || '');
        const seen = new Set();
        let out = '';
        let i = 0;
        const re = /\b(vec4|vec3|vec2|float|int|bool|void)\s+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{/g;
        let m;
        while ((m = re.exec(s0)) !== null) {
            const name = m[2];
            out += s0.slice(i, m.index);
            let brace = m.index + m[0].length - 1;
            let depth = 0;
            let end = brace;
            for (; end < s0.length; end++) {
                const ch = s0[end];
                if (ch === '{') depth++;
                else if (ch === '}') {
                    depth--;
                    if (depth === 0) { end++; break; }
                }
            }
            const fn = s0.slice(m.index, end);
            if (!seen.has(name) || /^gvfHook_\d+$/.test(name)) {
                seen.add(name);
                out += fn;
            }
            i = end;
            re.lastIndex = end;
        }
        out += s0.slice(i);
        return out;
    }

    function _normalizeMpvHookShader(src) {
        if (!_isMpvHookShader(src)) return String(src || '');
        let s = String(src || '').replace(/\r\n/g, '\n');

        // Remove mpv/libplacebo metadata lines; GLSL ES cannot compile them.
        s = s.replace(/^\s*\/\/!\s*[^\n]*$/mg, '');

        // Convert numeric #define constants into uniforms so they become sliders.
        s = _replaceNumericDefinesWithUniforms(s);

        // GLSL ES rejects the C float suffix used by some ports.
        s = s.replace(/(\d+(?:\.\d+)?|\.\d+)([eE][+-]?\d+)?f\b/g, '$1$2');

        // Make every mpv hook unique. Multi-pass files contain many `vec4 hook(){...}` bodies.
        let hookIndex = 0;
        s = s.replace(/\b(vec4|vec3|vec2|float)\s+hook\s*\(\s*\)/g, (all, ret) => `${ret} gvfHook_${hookIndex++}()`);

        // Map mpv texture coordinate helpers to GVF's current input.
        s = s.replace(/\bHOOKED_pos\b/g, 'v_uv');
        s = s.replace(/\bMAIN_pos\b/g, 'v_uv');
        s = s.replace(/\bHOOKED_pt\b/g, '(u_gvf_offset_scale / u_res)');
        s = s.replace(/\bMAIN_pt\b/g, '(u_gvf_offset_scale / u_res)');
        s = s.replace(/\bHOOKED_size\b/g, 'u_res');
        s = s.replace(/\bMAIN_size\b/g, 'u_res');

        // Saved pass aliases (LINELUMA_tex, LOWRES_tex, varL_tex, etc.) are mapped to
        // the current GVF texture. This keeps mpv shaders loadable as-is in a single-pass engine.
        s = s.replace(/\b([A-Za-z_][A-Za-z0-9_]*)_texOff\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, 'gvfPassTexOff($2)');
        s = s.replace(/\b([A-Za-z_][A-Za-z0-9_]*)_tex\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, 'gvfPassTex($2)');

        // A second simpler pass catches non-nested leftovers.
        s = s.replace(/\b([A-Za-z_][A-Za-z0-9_]*)_texOff\s*\(([^)]*)\)/g, 'gvfPassTexOff($2)');
        s = s.replace(/\b([A-Za-z_][A-Za-z0-9_]*)_tex\s*\(([^)]*)\)/g, 'gvfPassTex($2)');

        // mpv/libplacebo global helper aliases used by SSSR/FSRCNN/other multi-pass shaders.
        // input_size[0] in mpv/libplacebo is vec4(width,height,1/width,1/height).
        // Replace indexed forms before the generic token replacement so .xy/.zw access keeps working.
        s = s.replace(/\binput_size\s*\[\s*0\s*\]/g, 'vec4(u_res, 1.0 / u_res)');
        s = s.replace(/\binput_size\s*\[\s*1\s*\]/g, 'vec4(u_res, 1.0 / u_res)');
        s = s.replace(/\binput_size\b/g, 'vec4(u_res, 1.0 / u_res)');
        s = s.replace(/\btex_offset\b/g, 'vec2(0.0)');
        s = s.replace(/\b([A-Za-z_]\w*)_pos\b/g, 'v_uv');
        s = s.replace(/\b([A-Za-z_]\w*)_pt\b/g, '(u_gvf_offset_scale / u_res)');
        s = s.replace(/\b([A-Za-z_]\w*)_size\b/g, 'u_res');
        s = s.replace(/\b([A-Za-z_]\w*)_raw\b/g, 'u_video');
        s = s.replace(/\b([A-Za-z_]\w*)_mul\b/g, 'vec4(1.0)');

        // Remove accidental duplicate helper function bodies from concatenated hook files.
        s = _stripDuplicateNamedFunctions(s);

        // If the mpv shader had hooks, generate a final main that calls the last hook and mixes it.
        if (hookIndex > 0 && !/\bvoid\s+main\s*\(/.test(s)) {
            const last = `gvfHook_${hookIndex - 1}()`;
            s += `\nvoid main(){\n    vec4 _gvf_src = texture(u_video, v_uv);\n    vec4 _gvf_fx = ${last};\n    fragColor = mix(_gvf_src, _gvf_fx, clamp(u_gvf_mix, 0.0, 1.0));\n}\n`;
        }

        return s;
    }



    function _buildAdaptiveSharpenCompatBody(src) {
        // mpv adaptive-sharpen uses HOOKED_texOff(), boolean #defines and mpv hook metadata.
        // This single-pass GVF body preserves the visible intent and exposes safe sliders.
        const raw = String(src || '');
        if (!/Adaptive sharpen|adaptive-sharpen|curve_height|overshoot_ctrl/i.test(raw)) return null;
        return `
        float gvfASLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        vec4 gvfASSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main() {
            vec2 px = (u_as_radius * u_gvf_offset_scale) / u_res;
            vec4 src = gvfASSample(v_uv);

            vec3 n  = gvfASSample(v_uv + vec2( 0.0, -px.y)).rgb;
            vec3 s  = gvfASSample(v_uv + vec2( 0.0,  px.y)).rgb;
            vec3 e  = gvfASSample(v_uv + vec2( px.x,  0.0)).rgb;
            vec3 w  = gvfASSample(v_uv + vec2(-px.x,  0.0)).rgb;
            vec3 ne = gvfASSample(v_uv + vec2( px.x, -px.y)).rgb;
            vec3 nw = gvfASSample(v_uv + vec2(-px.x, -px.y)).rgb;
            vec3 se = gvfASSample(v_uv + vec2( px.x,  px.y)).rgb;
            vec3 sw = gvfASSample(v_uv + vec2(-px.x,  px.y)).rgb;

            vec3 crossBlur = (n + s + e + w + src.rgb * 4.0) * 0.125;
            vec3 boxBlur = (n + s + e + w + ne + nw + se + sw + src.rgb * 4.0) / 12.0;
            vec3 blur = mix(crossBlur, boxBlur, 0.35);

            float gx = gvfASLuma(e) - gvfASLuma(w);
            float gy = gvfASLuma(s) - gvfASLuma(n);
            float edge = smoothstep(u_as_edge_threshold, u_as_edge_threshold + 0.18, length(vec2(gx, gy)));

            vec3 detail = src.rgb - blur;
            vec3 limited = clamp(detail * (0.65 + 1.35 * u_as_strength), -u_as_clamp, u_as_clamp);
            vec3 fx = clamp(src.rgb + limited * edge, 0.0, 1.0);

            fragColor = vec4(mix(src.rgb, fx, clamp(u_gvf_mix, 0.0, 1.0)), src.a);
        }
    `;
    }

    function _buildAnime4KCNNx2MCompatBody(src) {
        // Anime4K CNN x2 M is a true multi-pass CNN with SAVE buffers and depth-to-space.
        // GVF Custom GLSL is single-pass, so this makes the original pasteable and controllable
        // instead of compiling all conv2d_* passes that cannot exist in one fragment program.
        const raw = String(src || '');
        if (!/Anime4K-v3\.2-Upscale-CNN-x2-\(M\)|conv2d_last_tf|Depth-to-Space/i.test(raw)) return null;
        return `
        float gvfA4KLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        vec4 gvfA4KSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main() {
            vec2 px = (u_a4k_offset * u_gvf_offset_scale) / u_res;
            vec4 src = gvfA4KSample(v_uv);

            vec3 c  = src.rgb;
            vec3 l  = gvfA4KSample(v_uv + vec2(-px.x,  0.0)).rgb;
            vec3 r  = gvfA4KSample(v_uv + vec2( px.x,  0.0)).rgb;
            vec3 t  = gvfA4KSample(v_uv + vec2( 0.0, -px.y)).rgb;
            vec3 b  = gvfA4KSample(v_uv + vec2( 0.0,  px.y)).rgb;
            vec3 tl = gvfA4KSample(v_uv + vec2(-px.x, -px.y)).rgb;
            vec3 tr = gvfA4KSample(v_uv + vec2( px.x, -px.y)).rgb;
            vec3 bl = gvfA4KSample(v_uv + vec2(-px.x,  px.y)).rgb;
            vec3 br = gvfA4KSample(v_uv + vec2( px.x,  px.y)).rgb;

            float gx = -gvfA4KLuma(tl) - 2.0 * gvfA4KLuma(l) - gvfA4KLuma(bl)
                       + gvfA4KLuma(tr) + 2.0 * gvfA4KLuma(r) + gvfA4KLuma(br);
            float gy = -gvfA4KLuma(tl) - 2.0 * gvfA4KLuma(t) - gvfA4KLuma(tr)
                       + gvfA4KLuma(bl) + 2.0 * gvfA4KLuma(b) + gvfA4KLuma(br);
            float edge = clamp(length(vec2(gx, gy)) * u_a4k_edge, 0.0, 1.0);

            vec3 blur = (l + r + t + b + c * 4.0) * 0.125;
            vec3 detail = c - blur;
            vec3 fx = clamp(c + detail * u_a4k_detail * smoothstep(0.015, 0.30, edge), 0.0, 1.0);

            vec3 outRgb = mix(c, fx, clamp(u_a4k_strength * (0.35 + edge), 0.0, 1.0));
            fragColor = vec4(mix(c, outRgb, clamp(u_gvf_mix, 0.0, 1.0)), src.a);
        }
        `;
    }


    function _buildLumaSharpenHookCompatBody(src) {
        // LumaSharpenHook uses mpv hook syntax plus `#if pattern == N` blocks.
        // GVF turns numeric #defines into uniforms for sliders, but GLSL preprocessor
        // #if cannot evaluate uniforms. This path converts the shader into a single-pass
        // runtime-branch version, so `pattern`, `sharp_strength`, `sharp_clamp` and
        // `offset_bias` work as sliders without compile errors.
        const raw = String(src || '');
        if (!/LumaSharpenHook/i.test(raw) && !/sharp_strength_luma/i.test(raw) && !(/#define\s+pattern\b/i.test(raw) && /LUMA_texOff\s*\(/i.test(raw))) return null;
        return `
        float gvfLumaSharpenLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        vec3 gvfLumaSharpenSample(vec2 offPx) {
            return texture(u_video, clamp(v_uv + ((offPx * u_gvf_offset_scale) / u_res), vec2(0.0), vec2(1.0))).rgb;
        }

        void main() {
            vec4 colorInput = texture(u_video, v_uv);
            float ori = gvfLumaSharpenLuma(colorInput.rgb);

            float sharp_strength_luma = u_def_sharp_strength;
            float sharp_clamp_safe = max(u_def_sharp_clamp, 0.000001);
            float offset_bias_safe = max(u_def_offset_bias, 0.0);
            int p = int(floor(u_def_pattern + 0.5));

            float px = 1.0;
            float py = 1.0;
            float blur_ori = ori;

            if (p == 1) {
                px = (px / 3.0) * offset_bias_safe;
                py = (py / 3.0) * offset_bias_safe;
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, -py)));
                blur_ori *= 0.5;
                sharp_strength_luma *= 1.5;
            } else if (p == 3) {
                px = px * offset_bias_safe;
                py = py * offset_bias_safe;
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.4 * px, -1.2 * py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-1.2 * px, -0.4 * py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(1.2 * px, 0.4 * py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-0.4 * px, 1.2 * py)));
                blur_ori *= 0.25;
                sharp_strength_luma *= 0.51;
            } else if (p == 4) {
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.5 * px, -py * offset_bias_safe)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(offset_bias_safe * -px, 0.5 * -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(offset_bias_safe * px, 0.5 * py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.5 * -px, py * offset_bias_safe)));
                blur_ori *= 0.25;
                sharp_strength_luma *= 0.666;
            } else if (p == 8) {
                px = px * offset_bias_safe;
                py = py * offset_bias_safe;
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, py)));
                float blur_ori2 = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.0, py)));
                blur_ori2 += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.0, -py)));
                blur_ori2 += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, 0.0)));
                blur_ori2 += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, 0.0)));
                blur_ori2 *= 2.0;
                blur_ori += blur_ori2 + (ori * 4.0);
                blur_ori /= 16.0;
                sharp_strength_luma *= 0.75;
            } else if (p == 9) {
                px = px * offset_bias_safe;
                py = py * offset_bias_safe;
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, py)));
                blur_ori += ori;
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.0, py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(0.0, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, 0.0)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, 0.0)));
                blur_ori /= 9.0;
                sharp_strength_luma *= (8.0 / 9.0);
            } else {
                // Pattern 2 default: normal 9-tap gaussian with 4 texture fetches.
                px = px * 0.5 * offset_bias_safe;
                py = py * 0.5 * offset_bias_safe;
                blur_ori = gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, -py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(px, py)));
                blur_ori += gvfLumaSharpenLuma(gvfLumaSharpenSample(vec2(-px, py)));
                blur_ori *= 0.25;
            }

            float sharp = ori - blur_ori;
            float sharp_strength_luma_clamp = sharp_strength_luma / (2.0 * sharp_clamp_safe);
            float sharp_luma = clamp((sharp * sharp_strength_luma_clamp + 0.5), 0.0, 1.0);
            sharp_luma = (sharp_clamp_safe * 2.0) * sharp_luma - sharp_clamp_safe;

            vec3 sharpened = clamp(colorInput.rgb + vec3(sharp_luma), 0.0, 1.0);
            fragColor = vec4(mix(colorInput.rgb, sharpened, clamp(u_gvf_mix, 0.0, 1.0)), colorInput.a);
        }
        `;
      }

    function _buildKrigBilateralCompatBody(src) {
        // KrigBilateral is a real mpv/libplacebo multi-pass chroma upscaler using
        // LUMA/CHROMA/LOWRES_Y saved buffers, axis-specific passes and vec4*vec3 math.
        // GVF Custom GLSL is single-pass, so compile the original as a safe bilateral
        // chroma/detail approximation with sliders instead of compiling the mpv passes.
        const raw = String(src || '');
        if (!/KrigBilateral|LOWRES_Y|CHROMA_tex|LUMA_tex|CHROMA\.w\s+LUMA\.w/i.test(raw)) return null;
        return `
        float gvfKrigLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        vec4 gvfKrigSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main() {
            vec2 px = (u_krig_radius * u_gvf_offset_scale) / u_res;
            vec4 src = gvfKrigSample(v_uv);

            vec3 c  = src.rgb;
            vec3 l  = gvfKrigSample(v_uv + vec2(-px.x,  0.0)).rgb;
            vec3 r  = gvfKrigSample(v_uv + vec2( px.x,  0.0)).rgb;
            vec3 t  = gvfKrigSample(v_uv + vec2( 0.0, -px.y)).rgb;
            vec3 b  = gvfKrigSample(v_uv + vec2( 0.0,  px.y)).rgb;
            vec3 tl = gvfKrigSample(v_uv + vec2(-px.x, -px.y)).rgb;
            vec3 tr = gvfKrigSample(v_uv + vec2( px.x, -px.y)).rgb;
            vec3 bl = gvfKrigSample(v_uv + vec2(-px.x,  px.y)).rgb;
            vec3 br = gvfKrigSample(v_uv + vec2( px.x,  px.y)).rgb;

            float y = gvfKrigLuma(c);
            float yl = gvfKrigLuma(l);
            float yr = gvfKrigLuma(r);
            float yt = gvfKrigLuma(t);
            float yb = gvfKrigLuma(b);

            float edge = clamp(abs(yr - yl) + abs(yb - yt), 0.0, 1.0);
            float protect = 1.0 - clamp(edge * u_krig_luma, 0.0, 1.0);

            vec3 blur = (l + r + t + b + tl + tr + bl + br + c * 4.0) / 12.0;
            vec3 chromaOnly = c - vec3(y);
            vec3 blurChroma = blur - vec3(gvfKrigLuma(blur));
            vec3 restoredChroma = vec3(y) + mix(blurChroma, chromaOnly, clamp(u_krig_chroma, 0.0, 2.0));

            vec3 detail = c - blur;
            vec3 refined = restoredChroma + detail * (0.35 + 0.85 * u_krig_strength) * protect;
            vec3 fx = clamp(refined, 0.0, 1.0);

            fragColor = vec4(mix(src.rgb, fx, clamp(u_gvf_mix, 0.0, 1.0)), src.a);
        }
        `;
        }

    function _buildSSimSuperResCompatBody(src) {
        // SSimSuperRes/SSSR is a multi-pass mpv/libplacebo shader using SAVE buffers
        // (LOWRES, varL, varH), input_size/tex_offset, *_raw and *_mul. GVF Custom GLSL
        // is a single-pass video overlay, so full mpv framebuffer semantics are impossible here.
        // This compatibility path keeps the original .glsl pasteable and builds a visible
        // SSIM-like single-pass upscale/refine approximation instead of failing compilation.
        const raw = String(src || '');
        if (!/SSimSuperRes|SSSR\s+(?:Downscaling|final pass|varL|varH)/i.test(raw)) return null;
        return `
        float gvfSSSRLuma(vec3 c) { return dot(c * c, vec3(0.2126, 0.7152, 0.0722)); }
        vec4 gvfSSSRSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main() {
            vec2 px = u_gvf_offset_scale / u_res;
            vec4 c0 = gvfSSSRSample(v_uv);

            vec3 cL = gvfSSSRSample(v_uv - vec2(px.x, 0.0)).rgb;
            vec3 cR = gvfSSSRSample(v_uv + vec2(px.x, 0.0)).rgb;
            vec3 cU = gvfSSSRSample(v_uv - vec2(0.0, px.y)).rgb;
            vec3 cD = gvfSSSRSample(v_uv + vec2(0.0, px.y)).rgb;

            vec3 blur = (cL + cR + cU + cD + c0.rgb * 4.0) * 0.125;
            float edge = clamp(
                abs(gvfSSSRLuma(cR) - gvfSSSRLuma(cL)) +
                abs(gvfSSSRLuma(cD) - gvfSSSRLuma(cU)),
                0.0, 1.0
            );

            vec3 detail = c0.rgb - blur;
            float strength = clamp(u_gvf_mix, 0.0, 1.0);
            vec3 refined = c0.rgb + detail * (0.65 + 1.85 * strength) * smoothstep(0.01, 0.25, edge);

            fragColor = vec4(clamp(mix(c0.rgb, refined, strength), 0.0, 1.0), c0.a);
        }
        `;
    }

    function _buildAnime4KOriginalX2CompatBody(src) {
        // Anime4K Original x2 is a multi-pass mpv/libplacebo shader. GVF Custom GLSL is a
        // single-pass overlay renderer, so this compatibility path keeps the source pasteable
        // as-is and internally builds a visible edge-aware x2/refine approximation with sliders.
        const raw = String(src || '');
        if (!/Anime4K-v3\.2-Upscale-Original-x2/i.test(raw)) return null;
        return `
        float gvfAnimeLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        vec4 gvfAnimeSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main(){
            vec2 d = u_gvf_offset_scale / u_res;
            vec4 src = gvfAnimeSample(v_uv);

            float tl = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2(-d.x, -d.y)).rgb);
            float t  = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2( 0.0, -d.y)).rgb);
            float tr = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2( d.x, -d.y)).rgb);
            float l  = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2(-d.x,  0.0)).rgb);
            float c  = gvfAnimeLuma(src.rgb);
            float r  = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2( d.x,  0.0)).rgb);
            float bl = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2(-d.x,  d.y)).rgb);
            float b  = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2( 0.0,  d.y)).rgb);
            float br = gvfAnimeLuma(gvfAnimeSample(v_uv + vec2( d.x,  d.y)).rgb);

            float gx = -tl - 2.0*l - bl + tr + 2.0*r + br;
            float gy = -tl - 2.0*t - tr + bl + 2.0*b + br;
            float edge = clamp(length(vec2(gx, gy)), 0.0, 1.0);

            vec2 dir = normalize(vec2(gx, gy) + vec2(0.00001));
            vec4 a = gvfAnimeSample(v_uv + dir * d);
            vec4 z = gvfAnimeSample(v_uv - dir * d);
            vec4 edgeAvg = (a + z) * 0.5;

            // REFINE_STRENGTH and REFINE_BIAS are generated from the original #define values.
            float refine = clamp((edge * edge * (3.0 - 2.0 * edge)) * u_def_REFINE_STRENGTH + u_def_REFINE_BIAS, 0.0, 1.0);
            vec4 fx = mix(src, edgeAvg, refine);
            fragColor = mix(src, fx, clamp(u_gvf_mix, 0.0, 1.0));
        }
        `;
    }

    function _normalizeUserFrag(src) {
        src = _normalizeMpvHookShader(String(src || ''));
        // Strip @uniform and @select annotation lines — handled separately, not valid GLSL
        let s = src.replace(/^\s*\/\/\s*@uniform[^\r\n]*/mg, '');
        s = s.replace(/^\s*\/\/\s*@select[^\r\n]*/mg, '');

        // Auto-strip #define and local float declarations that match @uniform/@select names
        const uniformNames = parseUniformDefs(src).map(d => d.name);
        uniformNames.forEach(name => {
            s = s.replace(new RegExp('^\\s*#define\\s+' + name + '\\b[^\\r\\n]*', 'mg'), '');
            s = s.replace(new RegExp('^\\s*(?:const\\s+)?float\\s+' + name + '\\s*=[^;]+;[^\\r\\n]*', 'mg'), '');
        });

        // Strip #version if present — we prepend our own
        s = s.replace(/^\s*#version\s+\S+[\t ]*/mg, '');

        // Strip duplicate precision qualifiers — we provide our own
        s = s.replace(/^\s*precision\s+\w+\s+\w+\s*;\s*/mg, '');

        // Strip duplicate declarations of our injected uniforms/ins/outs
        s = s.replace(/^\s*uniform\s+sampler2D\s+u_video\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+sampler2D\s+u_video_raw\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+vec2\s+u_res\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_time\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+vec2\s+u_mouse\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_strength\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_layers\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_zoom\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_avg_lum\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_avg_r\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_avg_g\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_avg_b\s*;\s*/mg, '');
        s = s.replace(/^\s*uniform\s+float\s+u_contrast\s*;\s*/mg, '');
        s = s.replace(/^\s*in\s+vec2\s+v_uv\s*;\s*/mg, '');
        s = s.replace(/^\s*out\s+vec4\s+(?:fragColor|outColor)\s*;\s*/mg, '');

        // Legacy GLSL ES 1.00 / Shadertoy compatibility
        s = s.replace(/\bgl_FragColor\b/g, 'fragColor');
        s = s.replace(/\bgl_FragData\s*\[\s*\d+\s*\]/g, 'fragColor');
        s = s.replace(/\btexture2D\b/g, 'texture');
        s = s.replace(/\btextureCube\b/g, 'texture');
        s = s.replace(/\btexture2DLod(?:EXT)?\b/g, 'textureLod');
        s = s.replace(/\btextureCubeLod(?:EXT)?\b/g, 'textureLod');
        s = s.replace(/\btexture2DProj\b/g, 'textureProj');
        s = s.replace(/\btextureCubeProj\b/g, 'textureProj');
        s = s.replace(/\bshadow2D\b/g, 'texture');
        s = s.replace(/\bvarying\b/g, 'in');
        s = s.replace(/\battribute\b/g, 'in');

        // Common legacy/user aliases -> internal names
        s = s.replace(/\biChannel1\b/g, 'u_video_raw');
        s = s.replace(/\biChannel0\b/g, 'u_video');
        s = s.replace(/\biResolution\b/g, 'vec3(u_res, 0.0)');
        s = s.replace(/\biTime\b/g, 'u_time');
        s = s.replace(/\bvTexCoord\b/g, 'v_uv');
        s = s.replace(/\bvTextureCoord\b/g, 'v_uv');
        s = s.replace(/\btexCoord\b/g, 'v_uv');

        // Remove duplicate varying declarations after alias normalization
        s = s.replace(/^\s*(?:varying|in)\s+vec[234]\s+v_uv\s*;\s*/mg, '');

        // Shadertoy: mainImage(out vec4 fragColor, in vec2 fragCoord) -> void main()
        if (/\bmainImage\s*\(/.test(s) && !/\bvoid\s+main\s*\(/.test(s)) {
            s = s + '\nvoid main(){\n    mainImage(fragColor, v_uv * u_res);\n}';
        }

        // Normalize obvious output aliases in user code
        s = s.replace(/\boutColor\b/g, 'fragColor');

        return s;
    }


    function _buildCheapUpscalingTriangulationCompatBody(src) {
        // Cheap Upscaling Triangulation is written for an emulator-style pipeline:
        // tex0 + vertex varyings (screenCoords/c05/c06/c09/c10) and compile-time #if defines.
        // GVF has only a video texture + v_uv, so this single-pass fallback recreates the
        // triangulation/diagonal blend idea with runtime sliders and no preprocessor macros.
        const raw = String(src || '');
        if (!/Cheap Upscaling Triangulation|EDGE_USE_FAST_LUMA|USE_DYNAMIC_BLEND|BLEND_MIN_CONTRAST_EDGE|STATIC_BLEND_SHARPNESS|HARD_EDGES_THRESHOLD|SOFT_EDGES_SHARPENING|HARD_EDGES_SEARCH_MAX_DISTANCE|screenCoords|c05|c06|c09|c10/i.test(raw)) return null;
        return `
        float gvfCUTLuma(vec3 v) {
            float fast = v.g;
            float full = dot(v, vec3(0.299, 0.587, 0.114));
            return mix(full, fast, step(0.5, u_cut_fast_luma));
        }
        float gvfCUTLinearStep(float edge0, float edge1, float t) {
            return clamp((t - edge0) / max(edge1 - edge0, 0.00001), 0.0, 1.0);
        }
        vec3 gvfCUTSample(vec2 offPx) {
            return texture(u_video, clamp(v_uv + ((offPx * u_cut_radius * u_gvf_offset_scale) / u_res), vec2(0.0), vec2(1.0))).rgb;
        }
        float gvfCUTSharpness(float l1, float l2) {
            float lumaDiff = abs(l1 - l2);
            float dynContrast = gvfCUTLinearStep(u_cut_edge_min, max(u_cut_edge_min + 0.001, u_cut_edge_min + 0.35), lumaDiff);
            float dynamicSharp = mix(0.12, clamp(u_cut_sharpness, 0.0, 1.0), dynContrast);
            float staticSharp = clamp(u_cut_sharpness, 0.0, 1.0) * 0.5;
            return mix(staticSharp, dynamicSharp * 0.5, step(0.5, u_cut_dynamic));
        }
        vec3 gvfCUTBlend(vec3 a, vec3 b, float t) {
            float sh = gvfCUTSharpness(gvfCUTLuma(a), gvfCUTLuma(b));
            return mix(a, b, gvfCUTLinearStep(sh, 1.0 - sh, t));
        }
        bool gvfCUTHasDiagonal(float a, float b, float c, float d) {
            return abs(a - d) * 2.0 + u_cut_edge_min < abs(b - c);
        }
        vec3 gvfCUTTriangle(vec2 pxCoords) {
            vec3 ws = vec3(0.0);
            ws.x = pxCoords.y - pxCoords.x;
            ws.y = 1.0 - ws.x;
            ws.z = (pxCoords.y - ws.x) / (ws.y + 0.02);
            return clamp(ws, 0.0, 1.0);
        }
        vec3 gvfCUTQuad(vec2 pxCoords) {
            return clamp(vec3(pxCoords.x, pxCoords.x, pxCoords.y), 0.0, 1.0);
        }

        void main() {
            vec4 src = texture(u_video, v_uv);

            vec3 t05 = gvfCUTSample(vec2(-0.5, -0.5));
            vec3 t06 = gvfCUTSample(vec2( 0.5, -0.5));
            vec3 t09 = gvfCUTSample(vec2(-0.5,  0.5));
            vec3 t10 = gvfCUTSample(vec2( 0.5,  0.5));

            float l05 = gvfCUTLuma(t05);
            float l06 = gvfCUTLuma(t06);
            float l09 = gvfCUTLuma(t09);
            float l10 = gvfCUTLuma(t10);

            bool d05_10 = gvfCUTHasDiagonal(l05, l06, l09, l10);
            bool d06_09 = gvfCUTHasDiagonal(l06, l05, l10, l09);

            vec2 pxCoords = fract(v_uv * u_res);
            vec3 p0 = t05;
            vec3 p1 = t06;
            vec3 p2 = t09;
            vec3 p3 = t10;

            if (d06_09) {
                p0 = t06;
                p1 = t05;
                p2 = t10;
                p3 = t09;
                pxCoords.x = 1.0 - pxCoords.x;
            }

            vec3 weights;
            if (d05_10 || d06_09) {
                if (pxCoords.y > pxCoords.x) {
                    p1 = p2;
                    weights = gvfCUTTriangle(pxCoords);
                } else {
                    p2 = p1;
                    weights = gvfCUTTriangle(vec2(pxCoords.y, pxCoords.x));
                }
            } else {
                weights = gvfCUTQuad(pxCoords);
            }

            vec3 tri = gvfCUTBlend(
                gvfCUTBlend(p0, p1, weights.x),
                gvfCUTBlend(p2, p3, weights.y),
                weights.z
            );

            vec3 detail = tri - src.rgb;
            vec3 fx = clamp(src.rgb + detail * u_cut_strength, 0.0, 1.0);
            fragColor = vec4(mix(src.rgb, fx, clamp(u_gvf_mix, 0.0, 1.0)), src.a);
        }
        `;
      }


    function _buildFidelityFXFSRCompatBody(src) {
        // FidelityFX FSR v1.x mpv shader is two-pass (EASU -> EASUTEX -> RCAS) and uses
        // compile-time #if flags such as FSR_EASU_QUIT_EARLY / FSR_PQ. GVF Custom GLSL is
        // single-pass, so this fallback keeps the shader importable and slider-controlled
        // without trying to compile the original preprocessor-dependent pass chain.
        const raw = String(src || '');
        if (!/FidelityFX|FSR_EASU|FSR_RCAS|EASUTEX|FsrEasuTap|FSR_PQ/i.test(raw)) return null;
        return `
        float gvfFSRLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        vec4 gvfFSRSample(vec2 uv) { return texture(u_video, clamp(uv, vec2(0.0), vec2(1.0))); }

        void main() {
            vec2 px = (u_fsr_radius * u_gvf_offset_scale) / u_res;
            vec4 src = gvfFSRSample(v_uv);

            vec3 c  = src.rgb;
            vec3 l  = gvfFSRSample(v_uv + vec2(-px.x,  0.0)).rgb;
            vec3 r  = gvfFSRSample(v_uv + vec2( px.x,  0.0)).rgb;
            vec3 t  = gvfFSRSample(v_uv + vec2( 0.0, -px.y)).rgb;
            vec3 b  = gvfFSRSample(v_uv + vec2( 0.0,  px.y)).rgb;
            vec3 tl = gvfFSRSample(v_uv + vec2(-px.x, -px.y)).rgb;
            vec3 tr = gvfFSRSample(v_uv + vec2( px.x, -px.y)).rgb;
            vec3 bl = gvfFSRSample(v_uv + vec2(-px.x,  px.y)).rgb;
            vec3 br = gvfFSRSample(v_uv + vec2( px.x,  px.y)).rgb;

            float gx = -gvfFSRLuma(tl) - 2.0 * gvfFSRLuma(l) - gvfFSRLuma(bl)
                       + gvfFSRLuma(tr) + 2.0 * gvfFSRLuma(r) + gvfFSRLuma(br);
            float gy = -gvfFSRLuma(tl) - 2.0 * gvfFSRLuma(t) - gvfFSRLuma(tr)
                       + gvfFSRLuma(bl) + 2.0 * gvfFSRLuma(b) + gvfFSRLuma(br);
            float edge = clamp(length(vec2(gx, gy)) * u_fsr_edge, 0.0, 1.0);

            // EASU-like edge-aware reconstruction.
            vec3 crossBlur = (l + r + t + b + c * 4.0) * 0.125;
            vec3 diagBlur = (tl + tr + bl + br + c * 4.0) * 0.125;
            vec3 easuBase = mix(crossBlur, diagBlur, 0.35);
            vec3 detail = c - easuBase;
            vec3 easu = clamp(c + detail * (0.65 + 1.45 * u_fsr_strength) * smoothstep(0.02, 0.35, edge), 0.0, 1.0);

            // RCAS-like sharpening with denoise limiter.
            vec3 minRing = min(min(l, r), min(t, b));
            vec3 maxRing = max(max(l, r), max(t, b));
            vec3 ringAvg = (l + r + t + b) * 0.25;
            vec3 noise = abs(c - ringAvg);
            float noiseGate = 1.0 - clamp(gvfFSRLuma(noise) * 6.0 * u_fsr_denoise, 0.0, 1.0);
            vec3 rcas = clamp(easu + (easu - ringAvg) * u_fsr_sharpness * noiseGate, minRing - 0.08, maxRing + 0.08);
            rcas = clamp(rcas, 0.0, 1.0);

            vec3 fx = mix(c, rcas, clamp(u_fsr_strength, 0.0, 1.0));
            fragColor = vec4(mix(c, fx, clamp(u_gvf_mix, 0.0, 1.0)), src.a);
        }
        `;
    }

    function _buildFragSrc(userSrc) {
        const _customUniformDecls = parseUniformDefs(userSrc).filter(d => !/^u_gvf_/.test(d.name)).map(d => `uniform float ${d.name};`).join('\n');
        const body = _buildFidelityFXFSRCompatBody(userSrc) || _buildCheapUpscalingTriangulationCompatBody(userSrc) || _buildLumaSharpenHookCompatBody(userSrc) || _buildAdaptiveSharpenCompatBody(userSrc) || _buildKrigBilateralCompatBody(userSrc) || _buildAnime4KCNNx2MCompatBody(userSrc) || _buildAnime4KOriginalX2CompatBody(userSrc) || _buildSSimSuperResCompatBody(userSrc) || _normalizeUserFrag(userSrc);

        let mainBlock;
        if (body.includes('void main')) {
            mainBlock = body;
        } else {
            const fnRe = /\b(vec4|vec3|vec2|float|void)\s+(\w+)\s*\(([^)]*)\)/g;
            let lastFn = null, m;
            while ((m = fnRe.exec(body)) !== null) lastFn = { ret: m[1], name: m[2], params: m[3] };
            if (lastFn && lastFn.ret !== 'void') {
                const argMap = { 'sampler2D': 'u_video', 'float': '1.0', 'vec3': 'vec3(1.0)', 'vec4': 'vec4(1.0)', 'int': '1', 'bool': 'false' };
                let vec2Count = 0;
                const args = lastFn.params.split(',').map(p => {
                    p = p.trim(); if (!p) return '';
                    const type = p.split(/\s+/)[0];
                    if (type === 'vec2') return vec2Count++ === 0 ? 'v_uv' : 'u_res';
                    return argMap[type] !== undefined ? argMap[type] : '0.0';
                }).filter(Boolean).join(', ');
                const call = `${lastFn.name}(${args})`;
                const fragAssign = lastFn.ret === 'vec4' ? `fragColor = ${call};`
                    : lastFn.ret === 'vec3' ? `fragColor = vec4(${call}, 1.0);`
                    : `float _r = ${call}; fragColor = vec4(_r, _r, _r, 1.0);`;
                mainBlock = `${body}\nvoid main(){\n    ${fragAssign}\n}`;
            } else {
                mainBlock = `void main(){\n${body}\n}`;
            }
        }

        return `#version 300 es
        precision highp float;
        precision highp sampler2D;
        uniform sampler2D u_video;        // input frame for this pass (TEXTURE0)
        uniform sampler2D u_video_raw;    // raw video frame (TEXTURE1)
        uniform vec2 u_res;
        uniform float u_time;
        uniform vec2 u_mouse;
        uniform float u_strength;
        uniform float u_layers;
        uniform float u_zoom;
        uniform float u_avg_lum;
        uniform float u_avg_r;
        uniform float u_avg_g;
        uniform float u_avg_b;
        uniform float u_contrast;
        uniform float u_gvf_mix;
        uniform float u_gvf_offset_scale;
        ${_customUniformDecls}
        in vec2 v_uv;
        out vec4 fragColor;
        vec4 gvfPassTex(vec2 uv) { return texture(u_video, uv); }
        vec4 gvfPassTex(float ignored) { return texture(u_video, v_uv); }
        vec4 gvfPassTex(int ignored) { return texture(u_video, v_uv); }
        vec4 gvfPassTexOff(vec2 offsetPx) { return texture(u_video, v_uv + ((offsetPx * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(float offsetPx) { return texture(u_video, v_uv + ((vec2(offsetPx) * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(ivec2 offsetPx) { return texture(u_video, v_uv + ((vec2(offsetPx) * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(int offsetPx) { return texture(u_video, v_uv + ((vec2(float(offsetPx)) * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(vec2 baseUv, vec2 offsetPx) { return texture(u_video, baseUv + ((offsetPx * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(vec2 baseUv, float offsetPx) { return texture(u_video, baseUv + ((vec2(offsetPx) * u_gvf_offset_scale) / u_res)); }
        vec4 gvfPassTexOff(vec2 baseUv, int offsetPx) { return texture(u_video, baseUv + ((vec2(float(offsetPx)) * u_gvf_offset_scale) / u_res)); }
        ${mainBlock}`;
    }

    const CustomWebglOverlayManager = (() => {
        // ── Single WebGL2 context, Ping-Pong FBO Chain ─────────────────────────
        // All GLSL entries share ONE WebGL2 context and one internal render chain.
        // For blend modes: each entry that has a non-normal blend mode gets a
        // dedicated 2D canvas that copies the GL output via drawImage and applies
        // mix-blend-mode via CSS — no readPixels, no extra GL contexts.
        //
        // _blendCanvases: Map<entry.id, HTMLCanvasElement>  (2D overlay per entry)

        const _compiled = new Map();
        const _blendCanvases = new Map(); // per-entry 2D blend canvas

        let _gl = null;
        let _canvas = null;
        let _alive = true;
        let _rafId = null;
        let _video = null;
        let _hasFrame = false;
        let _forceRender = false; // set to true to force one render while paused (e.g. settings changed)
        // Kontextverlust: Handler-Referenzen bleiben für destroyAll()/Abbau erhalten.
        let _ctxLost = false;
        let _boundCtxLost = null, _boundCtxRestored = null;

        // Cached layout values — style writes only happen when values actually change
        let _cachedL = null, _cachedT = null, _cachedW = null, _cachedH = null;
        let _cachedParent = null; // for reparent guard
        let _cachedPr = null, _cachedPrFrame = -1; // parent BCR cache, invalidated each RAF frame

        let _pingFbo = null, _pongFbo = null;
        let _pingTex = null, _pongTex = null;
        let _fboW = 0, _fboH = 0;

        // Final present pass: downsamples the chain output to the player's device-pixel size
        // so the browser never has to shrink the canvas (its bilinear canvas scaling aliases text).
        let _presentRec = null;

        let _filteredCanvas = null, _filteredCtx = null;
        let _texRaw = null;
        let _rawTexW = 0, _rawTexH = 0;

        // Performance caches: avoid reparsing CSS and avoid work that active shaders do not use.
        let _cachedCssFilterText = null;
        let _cachedCssFilterValue = 'none';

        function _getCssFilterCached() {
            try {
                const s = document.getElementById('global-video-filter-style');
                const txt = s ? (s.textContent || '') : '';
                if (txt === _cachedCssFilterText) return _cachedCssFilterValue;
                _cachedCssFilterText = txt;
                const m = txt.match(/filter\s*:\s*([^!;]+)/);
                _cachedCssFilterValue = (m && m[1] && m[1].trim()) ? m[1].trim() : 'none';
                return _cachedCssFilterValue;
            } catch (_) {
                return 'none';
            }
        }

        function _shaderUsesRawVideo(entry) {
            return !!(entry && /\bu_video_raw\b/.test(entry.code || ''));
        }

        function _shaderUsesFrameStats(entry) {
            return !!(entry && /\bu_avg_(?:lum|r|g|b)\b|\bu_contrast\b/.test(entry.code || ''));
        }

        function _ensureRawTextureStorage(w, h) {
            if (!_gl || !w || !h) return;
            if (_rawTexW === w && _rawTexH === h) return;
            if (!_texRaw) {
                // Nach Kontextverlust leer: Textur bei Bedarf neu anlegen.
                _texRaw = _gl.createTexture();
                _gl.bindTexture(_gl.TEXTURE_2D, _texRaw);
                _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_S, _gl.CLAMP_TO_EDGE);
                _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_T, _gl.CLAMP_TO_EDGE);
                _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MIN_FILTER, _gl.LINEAR);
                _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MAG_FILTER, _gl.LINEAR);
                _gl.pixelStorei(_gl.UNPACK_FLIP_Y_WEBGL, true);
                _gl.bindTexture(_gl.TEXTURE_2D, null);
                _rawTexW = 0; _rawTexH = 0;
            }
            _gl.activeTexture(_gl.TEXTURE1);
            _gl.bindTexture(_gl.TEXTURE_2D, _texRaw);
            _gl.texImage2D(_gl.TEXTURE_2D, 0, _gl.RGBA8, w, h, 0, _gl.RGBA, _gl.UNSIGNED_BYTE, null);
            _gl.bindTexture(_gl.TEXTURE_2D, null);
            _rawTexW = w;
            _rawTexH = h;
        }

        const _vsSource = `#version 300 es
        in vec2 a_pos;
        in vec2 a_uv;
        out vec2 v_uv;
        void main(){
            gl_Position = vec4(a_pos, 0.0, 1.0);
            v_uv = a_uv;
        }`;

        // ── Per-instance GL helpers ────────────────────────────────────────────

        function _compileShader(gl, type, src) {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
                const err = gl.getShaderInfoLog(sh);
                gl.deleteShader(sh);
                throw new Error(err);
            }
            return sh;
        }

        // Einmal je verwaltetem Canvas registriert: Kontextverlust abfangen und
        // die Chain nach der Wiederherstellung mit neuen Programmen/Buffern/
        // Texturen/Framebufern fortsetzen lassen.
        function _bindCtxHandlers() {
            if (!_canvas || _boundCtxLost) return;
            _boundCtxLost = (e) => {
                // preventDefault erlaubt dem Browser die Wiederherstellung.
                try { e.preventDefault(); } catch (_) {}
                _ctxLost = true;
                // Defektes Overlay ausblenden: das Video (ggfs. mit SVG/CSS-Filter)
                // bleibt sichtbar. Die Draw-Schleife läuft weiter, rendert aber nichts.
                _hideWebglCanvases(true);
            };
            _boundCtxRestored = () => {
                if (!_ctxLost) return;
                _ctxLost = false;
                // Alle GL-Objekte der alten Session sind leer: Caches verwerfen,
                // nächste _doRender baut Programme/Buffer/Texturen/FBOs neu auf.
                _compiled.clear();
                _pingFbo = _pongFbo = _pingTex = _pongTex = null;
                _fboW = _fboH = 0;
                _texRaw = null; _rawTexW = _rawTexH = 0;
                _presentRec = null;
                _forceRender = true;
            };
            _canvas.addEventListener('webglcontextlost', _boundCtxLost);
            _canvas.addEventListener('webglcontextrestored', _boundCtxRestored);
        }

        function _initGL(video) {
            if (_canvas && _gl) return true;
            _canvas = document.createElement('canvas');
            _canvas.setAttribute('data-gvf-custom-webgl-chain', '1');
            _canvas.style.cssText = `position:absolute;pointer-events:none;z-index:0;display:none;visibility:hidden;opacity:0;top:0;left:0;`;
            try {
                // preserveDrawingBuffer:true is required so the last rendered frame stays visible when video is paused.
                // powerPreference:'high-performance' ensures dGPU is used on hybrid systems.
                _gl = _canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
                if (!_gl) throw new Error('webgl2 unavailable');
            } catch (e) {
                logW('[GVF WebGL Chain] WebGL2 not available:', e);
                _canvas = null; _gl = null;
                return false;
            }
            _isWeakGPU = _detectWeakGPU(_gl);
            _bindCtxHandlers();
            _filteredCanvas = document.createElement('canvas');
            _filteredCtx = _filteredCanvas.getContext('2d', { alpha: false, willReadFrequently: false });
            _texRaw = _gl.createTexture();
            _gl.bindTexture(_gl.TEXTURE_2D, _texRaw);
            _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_S, _gl.CLAMP_TO_EDGE);
            _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_WRAP_T, _gl.CLAMP_TO_EDGE);
            _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MIN_FILTER, _gl.LINEAR);
            _gl.texParameteri(_gl.TEXTURE_2D, _gl.TEXTURE_MAG_FILTER, _gl.LINEAR);
            _gl.pixelStorei(_gl.UNPACK_FLIP_Y_WEBGL, true);
            _gl.bindTexture(_gl.TEXTURE_2D, null);
            const parent = video.parentElement || document.body;
            parent.insertBefore(_canvas, video.nextSibling);
            return true;
        }

        function _ensureFbos(w, h) {
            const gl = _gl;
            if (_fboW === w && _fboH === h && _pingFbo && _pongFbo) return;
            if (_pingFbo) { gl.deleteFramebuffer(_pingFbo); gl.deleteTexture(_pingTex); }
            if (_pongFbo) { gl.deleteFramebuffer(_pongFbo); gl.deleteTexture(_pongTex); }
            function makeFbo() {
                const tex = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.bindTexture(gl.TEXTURE_2D, null);
                const fbo = gl.createFramebuffer();
                gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                return { fbo, tex };
            }
            const p = makeFbo(); _pingFbo = p.fbo; _pingTex = p.tex;
            const q = makeFbo(); _pongFbo = q.fbo; _pongTex = q.tex;
            _fboW = w; _fboH = h;
        }

        const _presentFsSource = `#version 300 es
        precision highp float;
        uniform sampler2D u_src;
        uniform vec2 u_srcRes;
        uniform vec2 u_dstRes;
        in vec2 v_uv;
        out vec4 fragColor;
        void main(){
            // Area (box) downsample: 4x4 bilinear taps spread over the source footprint of this output pixel.
            vec2 span = 1.0 / u_dstRes; // one output pixel, in source UV units
            vec4 acc = vec4(0.0);
            for (int y = 0; y < 4; y++) {
                for (int x = 0; x < 4; x++) {
                    vec2 o = (vec2(float(x), float(y)) + 0.5) * 0.25 - 0.5;
                    acc += texture(u_src, v_uv + o * span);
                }
            }
            fragColor = acc * (1.0 / 16.0);
        }`;

        function _ensurePresentProgram() {
            if (_presentRec) return _presentRec;
            const gl = _gl;
            try {
                const vs = _compileShader(gl, gl.VERTEX_SHADER, _vsSource);
                const fs = _compileShader(gl, gl.FRAGMENT_SHADER, _presentFsSource);
                const program = gl.createProgram();
                gl.attachShader(program, vs); gl.attachShader(program, fs);
                gl.linkProgram(program);
                if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
                gl.detachShader(program, vs); gl.deleteShader(vs);
                gl.detachShader(program, fs); gl.deleteShader(fs);

                const vao = gl.createVertexArray();
                gl.bindVertexArray(vao);
                const verts = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]);
                const uvs   = new Float32Array([ 0, 0, 1, 0,  0,1, 1,1]);
                const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
                const aPos = gl.getAttribLocation(program, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
                const ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
                const aUv = gl.getAttribLocation(program, 'a_uv'); gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
                gl.bindVertexArray(null);

                _presentRec = {
                    program, vao, vb, ub,
                    uSrc:    gl.getUniformLocation(program, 'u_src'),
                    uSrcRes: gl.getUniformLocation(program, 'u_srcRes'),
                    uDstRes: gl.getUniformLocation(program, 'u_dstRes'),
                };
                return _presentRec;
            } catch (e) {
                logW('[GVF WebGL Chain] Present pass compile error:', e.message);
                return null;
            }
        }

        // Draws srcTex (srcW x srcH) onto the default framebuffer at dstW x dstH.
        function _presentToScreen(srcTex, srcW, srcH, dstW, dstH) {
            const gl = _gl;
            const p = _ensurePresentProgram();
            if (!p) return false;
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, dstW, dstH);
            gl.useProgram(p.program);
            gl.bindVertexArray(p.vao);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, srcTex);
            gl.uniform1i(p.uSrc, 0);
            gl.uniform2f(p.uSrcRes, srcW, srcH);
            gl.uniform2f(p.uDstRes, dstW, dstH);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.bindVertexArray(null);
            return true;
        }

        function _compileEntry(entry) {
            const gl = _gl;
            const sig = entry.id + '||' + entry.code;
            const existing = _compiled.get(entry.id);
            if (existing && existing.sig === sig) return existing;
            if (existing) {
                try { gl.deleteProgram(existing.program); gl.deleteVertexArray(existing.vao); gl.deleteBuffer(existing.vb); gl.deleteBuffer(existing.ub); } catch(_) {}
                _compiled.delete(entry.id);
            }
            try {
                const fragSrc = _buildFragSrc(entry.code);
                const vs = _compileShader(gl, gl.VERTEX_SHADER, _vsSource);
                const fs = _compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
                const program = gl.createProgram();
                gl.attachShader(program, vs); gl.attachShader(program, fs);
                gl.linkProgram(program);
                if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
                gl.detachShader(program, vs); gl.deleteShader(vs);
                gl.detachShader(program, fs); gl.deleteShader(fs);

                const vao = gl.createVertexArray();
                gl.bindVertexArray(vao);
                const verts = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]);
                const uvs   = new Float32Array([ 0, 0, 1, 0,  0,1, 1,1]);
                const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
                const aPos = gl.getAttribLocation(program, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
                const ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
                const aUv = gl.getAttribLocation(program, 'a_uv'); gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
                gl.bindVertexArray(null);

                const unifLocs = {
                    uVideo:    gl.getUniformLocation(program, 'u_video'),
                    uVideoRaw: gl.getUniformLocation(program, 'u_video_raw'),
                    uRes:      gl.getUniformLocation(program, 'u_res'),
                    uTime:     gl.getUniformLocation(program, 'u_time'),
                    uMouse:    gl.getUniformLocation(program, 'u_mouse'),
                    uStrength: gl.getUniformLocation(program, 'u_strength'),
                    uLayers:   gl.getUniformLocation(program, 'u_layers'),
                    uZoom:     gl.getUniformLocation(program, 'u_zoom'),
                    uAvgLum:   gl.getUniformLocation(program, 'u_avg_lum'),
                    uAvgR:     gl.getUniformLocation(program, 'u_avg_r'),
                    uAvgG:     gl.getUniformLocation(program, 'u_avg_g'),
                    uAvgB:     gl.getUniformLocation(program, 'u_avg_b'),
                    uContrast: gl.getUniformLocation(program, 'u_contrast'),
                    uGvfMix: gl.getUniformLocation(program, 'u_gvf_mix'),
                    uGvfOffsetScale: gl.getUniformLocation(program, 'u_gvf_offset_scale'),
                };
                const uniformDefs = parseUniformDefs(entry.code);
                if (!entry.uniforms) entry.uniforms = {};
                uniformDefs.forEach(d => { if (entry.uniforms[d.name] === undefined) entry.uniforms[d.name] = d.def; });
                const customLocs = {};
                uniformDefs.forEach(d => { if (!/^u_gvf_/.test(d.name)) customLocs[d.name] = gl.getUniformLocation(program, d.name); });
                gl.useProgram(program);
                gl.uniform1i(unifLocs.uVideo, 0);
                gl.uniform1i(unifLocs.uVideoRaw, 1);
                const rec = { program, vao, vb, ub, unifLocs, uniformDefs, customLocs, sig };
                _compiled.set(entry.id, rec);
                return rec;
            } catch (e) {
                logW('[GVF WebGL Chain] Compile error for "' + entry.label + '":', e.message);
                return null;
            }
        }

        function _setCommonUniforms(gl, unifLocs, uniformDefs, customLocs, entry, w, h, videoRect) {
            const _fs = window.__gvfFrameStats || {};
            const { uRes, uTime, uMouse, uStrength, uLayers, uZoom, uAvgLum, uAvgR, uAvgG, uAvgB, uContrast, uGvfMix, uGvfOffsetScale } = unifLocs;
            if (uRes)      gl.uniform2f(uRes, w, h);
            if (uTime)     gl.uniform1f(uTime, performance.now() * 0.001);
            if (uMouse) {
                const _vr = videoRect || GvfRectCache.get(_video);
                const _vAsp = _video.videoWidth / (_video.videoHeight || 1);
                const _bAsp = _vr.width / (_vr.height || 1);
                let _contentL = _vr.left, _contentT = _vr.top, _contentW = _vr.width, _contentH = _vr.height;
                if (_vAsp > _bAsp) { _contentH = _vr.width / _vAsp; _contentT = _vr.top + (_vr.height - _contentH) / 2; }
                else if (_vAsp < _bAsp) { _contentW = _vr.height * _vAsp; _contentL = _vr.left + (_vr.width - _contentW) / 2; }
                gl.uniform2f(uMouse, (_rawMouseClientX - _contentL) / (_contentW || 1), 1.0 - (_rawMouseClientY - _contentT) / (_contentH || 1));
            }
            if (uStrength) gl.uniform1f(uStrength, _getStrength());
            if (uLayers)   gl.uniform1f(uLayers,   _getLayers());
            if (uZoom)     gl.uniform1f(uZoom,     _scrollZoom);
            if (uAvgLum)   gl.uniform1f(uAvgLum,   _fs.avg_lum  ?? 0.5);
            if (uAvgR)     gl.uniform1f(uAvgR,     _fs.avg_r    ?? 0.5);
            if (uAvgG)     gl.uniform1f(uAvgG,     _fs.avg_g    ?? 0.5);
            if (uAvgB)     gl.uniform1f(uAvgB,     _fs.avg_b    ?? 0.5);
            if (uContrast) gl.uniform1f(uContrast, _fs.contrast ?? 0.5);
            if (uGvfMix) gl.uniform1f(uGvfMix, Number(entry.uniforms && entry.uniforms.u_gvf_mix !== undefined ? entry.uniforms.u_gvf_mix : 1.0));
            if (uGvfOffsetScale) gl.uniform1f(uGvfOffsetScale, Number(entry.uniforms && entry.uniforms.u_gvf_offset_scale !== undefined ? entry.uniforms.u_gvf_offset_scale : 1.0));
            uniformDefs.forEach(d => { if (customLocs[d.name] != null) gl.uniform1f(customLocs[d.name], entry.uniforms[d.name] ?? d.def); });
        }

        // ── Covered-video guard ────────────────────────────────────────────────
        // While the opaque GLSL canvas covers the video, the <video> underneath still had the
        // full CSS/SVG filter (url(#...) convolutions) applied. That filter is already baked into
        // the GLSL source texture, so the browser was filtering every frame twice. Worse, any
        // repaint over the player (mouse move -> controls/tooltips fading in) forced the filtered
        // video layer to re-rasterize -> FPS drops while moving the mouse. Drop the filter on the
        // covered video; _getCssFilterCached() reads the <style> text, so baking is unaffected.
        const _COVERED_CLASS = 'gvf-glsl-covered';
        let _coveredVideo = null;

        function _ensureCoveredStyle() {
            if (document.getElementById('gvf-glsl-covered-style')) return;
            const st = document.createElement('style');
            st.id = 'gvf-glsl-covered-style';
            st.textContent = `video.${_COVERED_CLASS} { filter: none !important; will-change: auto !important; }`;
            (document.head || document.documentElement).appendChild(st);
        }

        function _setCoveredVideo(video) {
            if (_coveredVideo === video) return;
            if (_coveredVideo) { try { _coveredVideo.classList.remove(_COVERED_CLASS); } catch (_) {} }
            _coveredVideo = video || null;
            if (_coveredVideo) {
                _ensureCoveredStyle();
                try { _coveredVideo.classList.add(_COVERED_CLASS); } catch (_) {}
            }
        }

        function _reparentCanvas(video) {
            if (!_canvas || !video) return;
            const parent = video.parentElement || document.body;
            // Only move the canvas if it left the player or ended up before the video. Requiring it to be
            // the *direct* next sibling made it fight other overlays (blend/Canvas2D canvases, player nodes)
            // inserted right after the video -> DOM mutation + relayout on every frame.
            if (_canvas.parentNode !== parent || (video.compareDocumentPosition(_canvas) & Node.DOCUMENT_POSITION_PRECEDING)) {
                _cachedParent = parent;
                const after = video.nextSibling;
                parent.insertBefore(_canvas, after !== _canvas ? after : null);
            }
        }

        // ── Blend canvas helpers ───────────────────────────────────────────────
        // For entries with non-normal blend modes: a 2D canvas sits on top of the
        // video and copies the GL result of that specific shader pass via drawImage.
        // The main GL canvas stays hidden (display:none) in this case; instead the
        // 2D blend canvases are what the user sees and what bakeWebglOverlaysOntoCanvas picks up.

        function _ensureBlendCanvas(entry, video) {
            const bm = entry.blendMode || 'normal';
            if (bm === 'normal') {
                _removeBlendCanvas(entry.id);
                return null;
            }
            let bc = _blendCanvases.get(entry.id);
            if (!bc) {
                bc = document.createElement('canvas');
                bc.setAttribute('data-gvf-custom-webgl-chain', '1');
                bc.style.cssText = 'position:absolute;pointer-events:none;z-index:1;display:none;top:0;left:0;';
                // Cache ctx2d and style values on the element to avoid repeated lookups
                bc.__ctx2d = bc.getContext('2d', { alpha: true, willReadFrequently: false });
                bc.__styleCache = { l: null, t: null, w: null, h: null, bm: null };
                _blendCanvases.set(entry.id, bc);
                const parent = video.parentElement || document.body;
                parent.insertBefore(bc, video.nextSibling);
            }
            // Only write mixBlendMode when it changes
            if (bc.__styleCache.bm !== bm) { bc.style.mixBlendMode = bm; bc.__styleCache.bm = bm; }
            return bc;
        }

        function _removeBlendCanvas(id) {
            const bc = _blendCanvases.get(id);
            if (bc) { if (bc.isConnected) bc.remove(); _blendCanvases.delete(id); }
        }

        function _removeAllBlendCanvases() {
            for (const bc of _blendCanvases.values()) { if (bc.isConnected) bc.remove(); }
            _blendCanvases.clear();
        }

        function _reparentBlendCanvas(bc, video) {
            if (!bc || !video) return;
            const parent = video.parentElement || document.body;
            if (bc.parentNode !== parent) parent.insertBefore(bc, video.nextSibling);
        }

        function _hideWebglCanvases(clear = false) {
            _setCoveredVideo(null);
            if (_canvas) {
                _canvas.style.display = 'none';
                _canvas.style.visibility = 'hidden';
                _canvas.style.opacity = '0';
                if (clear && _gl) {
                    try {
                        _gl.bindFramebuffer(_gl.FRAMEBUFFER, null);
                        _gl.viewport(0, 0, _canvas.width || 1, _canvas.height || 1);
                        _gl.clearColor(0, 0, 0, 0);
                        _gl.clear(_gl.COLOR_BUFFER_BIT);
                    } catch (_) {}
                }
            }
            for (const bc of _blendCanvases.values()) {
                bc.style.display = 'none'; bc.style.visibility = 'hidden'; bc.style.opacity = '0';
                bc.style.visibility = 'hidden';
                bc.style.opacity = '0';
                if (clear && bc.__ctx2d) {
                    try { bc.__ctx2d.clearRect(0, 0, bc.width || 1, bc.height || 1); } catch (_) {}
                }
            }
        }

        function _showCanvasReady(el) {
            if (!el) return;
            el.style.display = 'block';
            el.style.visibility = 'visible';
            el.style.opacity = '1';
        }

        function _getContentRect(video, vr) {
            const vAsp = (video.videoWidth || 1) / (video.videoHeight || 1);
            const bAsp = vr.width / (vr.height || 1);
            let l = vr.left, t = vr.top, w = vr.width, h = vr.height;
            if (vAsp > bAsp) {
                h = vr.width / vAsp;
                t = vr.top + (vr.height - h) / 2;
            } else if (vAsp < bAsp) {
                w = vr.height * vAsp;
                l = vr.left + (vr.width - w) / 2;
            }
            return { left: l, top: t, width: w, height: h };
        }

        function _doRender(video) {
            if (!_gl || !_canvas) return;
            const gl = _gl;
            const activeEntries = customSvgCodes.filter(e => e && e.enabled && e.type === 'webgl');
            if (!activeEntries.length || !video) {
                _hideWebglCanvases(true);
                return;
            }
            _reparentCanvas(video);
            const prEl = _canvas.parentElement || document.body;
            // Re-query parent BCR only when parent changed or cache is stale (each frame resets via _lastFrameTime check above)
            // Was: unconditional getBoundingClientRect() every rAF tick (forced layout).
            // Now: cached rect, recomputed only on resize/scroll/RO callback (see GvfRectCache).
            const pr = GvfRectCache.get(prEl);
            const r = GvfRectCache.get(video);
            if (!r || r.width < 1 || r.height < 1) {
                _hideWebglCanvases(true);
                return;
            }
            const cr = _getContentRect(video, r);

            const RAW_W = video.videoWidth, RAW_H = video.videoHeight;
            if (!RAW_W || !RAW_H) return;

            // Compile/cache once before uploads so we can determine which auxiliary inputs
            // are actually required by the active shader chain.
            const renderEntries = [];
            for (const entry of activeEntries) {
                const rec = _compileEntry(entry);
                if (rec) renderEntries.push({ entry, rec });
            }
            if (!renderEntries.length) {
                _hideWebglCanvases(true);
                return;
            }

            // Always render at the video's native size — scaling here smears text/detail.
            const w = RAW_W, h = RAW_H;

            // Output size = player size in device pixels (snapped to whole pixels). When the player is
            // smaller than the video, the present pass downsamples on the GPU instead of the browser.
            const dpr = window.devicePixelRatio || 1;
            const snapL = Math.round((cr.left - pr.left) * dpr) / dpr;
            const snapT = Math.round((cr.top  - pr.top)  * dpr) / dpr;
            const dispW = Math.max(1, Math.round(cr.width  * dpr));
            const dispH = Math.max(1, Math.round(cr.height * dpr));
            const outW = Math.min(dispW, w), outH = Math.min(dispH, h);
            const usePresent = (outW !== w || outH !== h) && !!_ensurePresentProgram();
            const cw = usePresent ? outW : w, ch = usePresent ? outH : h;
            const cssW = (dispW / dpr) + 'px', cssH = (dispH / dpr) + 'px';

            if (_canvas.width !== cw || _canvas.height !== ch) { _canvas.width = cw; _canvas.height = ch; }

            gl.viewport(0, 0, w, h);
            _ensureFbos(w, h);

            const needsRawVideo = activeEntries.some(_shaderUsesRawVideo);
            const needsFrameStats = activeEntries.some(_shaderUsesFrameStats);

            // Bake source frame into the already allocated ping texture.
            // texSubImage2D avoids reallocating FBO texture storage every video frame.
            let sourceTex = null;
            try {
                const cssFilter = _getCssFilterCached();
                const noFilter = cssFilter === 'none' || cssFilter === '';
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, _pingTex);

                if (noFilter && w === RAW_W && h === RAW_H) {
                    // Fastest path: one direct video -> GPU upload, no intermediate 2D canvas.
                    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
                } else if (_filteredCtx) {
                    // Required for CSS-filter baking and/or internal resolution scaling.
                    if (_filteredCanvas.width !== w || _filteredCanvas.height !== h) {
                        _filteredCanvas.width = w;
                        _filteredCanvas.height = h;
                    }
                    _filteredCtx.filter = noFilter ? 'none' : cssFilter;
                    _filteredCtx.imageSmoothingEnabled = true;
                    try { _filteredCtx.imageSmoothingQuality = 'high'; } catch (_) {}
                    _filteredCtx.drawImage(video, 0, 0, w, h);
                    window.__gvfFilteredFrame = _filteredCanvas;
                    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, _filteredCanvas);
                }
                gl.bindTexture(gl.TEXTURE_2D, null);
                sourceTex = _pingTex;
            } catch (e) {
                const fb = window.__gvfFilteredFrame;
                if (fb && fb.width === w && fb.height === h) {
                    try {
                        gl.activeTexture(gl.TEXTURE0);
                        gl.bindTexture(gl.TEXTURE_2D, _pingTex);
                        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, fb);
                        gl.bindTexture(gl.TEXTURE_2D, null);
                        sourceTex = _pingTex;
                    } catch (_) { _hideWebglCanvases(true); return; }
                } else {
                    _hideWebglCanvases(true);
                    return;
                }
            }

            // Most custom shaders never use u_video_raw. Previously the same full video
            // frame was uploaded a second time every render regardless.
            if (needsRawVideo && !video.paused) {
                try {
                    _ensureRawTextureStorage(RAW_W, RAW_H);
                    gl.activeTexture(gl.TEXTURE1);
                    gl.bindTexture(gl.TEXTURE_2D, _texRaw);
                    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
                    gl.bindTexture(gl.TEXTURE_2D, null);
                } catch (_) {}
            }

            // CPU readback is only useful for shaders using the auto-analysis uniforms.
            if (needsFrameStats) GvfFrameAnalyzer.tick();

            // Ping-Pong chain — render each entry, copy to blend canvas if needed
            let currentSrc = _pingTex;
            let currentDstFbo = _pongFbo; let currentDstTex = _pongTex;

            const n = renderEntries.length;

            // Determine which entries need blend canvases
            const allNonNormal = renderEntries.every(({ entry }) => (entry.blendMode || 'normal') !== 'normal');

            for (let i = 0; i < n; i++) {
                const entry = renderEntries[i].entry;
                const rec = renderEntries[i].rec;

                const bm = entry.blendMode || 'normal';
                const needsBlendCanvas = bm !== 'normal';
                const isLast = (i === n - 1);

                if (needsBlendCanvas) {
                    // Render to screen so _canvas has the output, then copy to 2D blend canvas.
                    // With the present pass, render into the free FBO first, then downsample to screen.
                    gl.bindFramebuffer(gl.FRAMEBUFFER, usePresent ? currentDstFbo : null);
                    gl.viewport(0, 0, w, h);
                    gl.useProgram(rec.program);
                    gl.bindVertexArray(rec.vao);
                    gl.activeTexture(gl.TEXTURE0);
                    gl.bindTexture(gl.TEXTURE_2D, currentSrc);
                    gl.uniform1i(rec.unifLocs.uVideo, 0);
                    gl.activeTexture(gl.TEXTURE1);
                    gl.bindTexture(gl.TEXTURE_2D, _texRaw);
                    gl.uniform1i(rec.unifLocs.uVideoRaw, 1);
                    _setCommonUniforms(gl, rec.unifLocs, rec.uniformDefs, rec.customLocs, entry, w, h, r);
                    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                    gl.bindVertexArray(null);
                    if (usePresent) _presentToScreen(currentDstTex, w, h, cw, ch);

                    // Copy to 2D blend canvas
                    const bc = _ensureBlendCanvas(entry, video);
                    if (bc) {
                        if (bc.width !== cw || bc.height !== ch) { bc.width = cw; bc.height = ch; }
                        if (bc.style.display !== 'block' || bc.style.visibility !== 'visible') { _showCanvasReady(bc); bc.style.position = 'absolute'; }
                        const sc = bc.__styleCache;
                        const bl = snapL + 'px', bt = snapT + 'px';
                        const bw = cssW, bh = cssH;
                        if (sc.l !== bl) { bc.style.left   = bl; sc.l = bl; }
                        if (sc.t !== bt) { bc.style.top    = bt; sc.t = bt; }
                        if (sc.w !== bw) { bc.style.width  = bw; sc.w = bw; }
                        if (sc.h !== bh) { bc.style.height = bh; sc.h = bh; }
                        _reparentBlendCanvas(bc, video);
                        try {
                            // drawImage overwrites the full canvas — clearRect not needed
                            bc.__ctx2d.drawImage(_canvas, 0, 0, cw, ch);
                        } catch(_) {}
                    }
                    // Do NOT advance currentSrc — next pass still reads from same source
                } else {
                    _removeBlendCanvas(entry.id);

                    // Normal blend: render into FBO (intermediate) or screen (last).
                    // With the present pass, the last entry also goes into an FBO and is downsampled afterwards.
                    if (isLast && !usePresent) {
                        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                    } else {
                        gl.bindFramebuffer(gl.FRAMEBUFFER, currentDstFbo);
                    }
                    gl.viewport(0, 0, w, h);
                    gl.useProgram(rec.program);
                    gl.bindVertexArray(rec.vao);
                    gl.activeTexture(gl.TEXTURE0);
                    gl.bindTexture(gl.TEXTURE_2D, currentSrc);
                    gl.uniform1i(rec.unifLocs.uVideo, 0);
                    gl.activeTexture(gl.TEXTURE1);
                    gl.bindTexture(gl.TEXTURE_2D, _texRaw);
                    gl.uniform1i(rec.unifLocs.uVideoRaw, 1);
                    _setCommonUniforms(gl, rec.unifLocs, rec.uniformDefs, rec.customLocs, entry, w, h, r);
                    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                    gl.bindVertexArray(null);

                    if (isLast && usePresent) _presentToScreen(currentDstTex, w, h, cw, ch);

                    if (!isLast) {
                        if (currentDstTex === _pongTex) { currentSrc = _pongTex; currentDstFbo = _pingFbo; currentDstTex = _pingTex; }
                        else { currentSrc = _pingTex; currentDstFbo = _pongFbo; currentDstTex = _pongTex; }
                    }
                }
            }

            // Show/hide main GL canvas
            if (allNonNormal) {
                // Blend canvases mix with the video underneath, so it must keep its filter.
                _setCoveredVideo(null);
                if (_canvas.style.display !== 'none' || _canvas.style.visibility !== 'hidden') { _canvas.style.display = 'none'; _canvas.style.visibility = 'hidden'; _canvas.style.opacity = '0'; }
            } else {
                _setCoveredVideo(video);
                const nl = snapL + 'px';
                const nt = snapT + 'px';
                const nw = cssW;
                const nh = cssH;
                if (_canvas.style.display !== 'block' || _canvas.style.visibility !== 'visible') { _showCanvasReady(_canvas); _canvas.style.position = 'absolute'; _canvas.style.mixBlendMode = 'normal'; }
                if (_cachedL !== nl) { _canvas.style.left   = nl; _cachedL = nl; }
                if (_cachedT !== nt) { _canvas.style.top    = nt; _cachedT = nt; }
                if (_cachedW !== nw) { _canvas.style.width  = nw; _cachedW = nw; }
                if (_cachedH !== nh) { _canvas.style.height = nh; _cachedH = nh; }
            }

            // Hide blend canvases for entries no longer active
            for (const [id, bc] of _blendCanvases) {
                if (!activeEntries.find(e => e.id === id)) {
                    bc.style.display = 'none'; bc.style.visibility = 'hidden'; bc.style.opacity = '0';
                }
            }

            _hasFrame = true;
        }

        let _lastFrameTime = 0;
        let _lastVideoTime = -1;
        let _lastPresentedFrames = -1;
        const _TARGET_FPS_NORMAL = 60;
        const _TARGET_FPS_TURBO  = 120;
        const _TARGET_FPS_LIGHT  = 30;

        function _getPresentedFrameCount(video) {
            try {
                if (video && typeof video.getVideoPlaybackQuality === 'function') {
                    const q = video.getVideoPlaybackQuality();
                    if (q && Number.isFinite(q.totalVideoFrames)) return q.totalVideoFrames;
                }
                if (video && Number.isFinite(video.webkitDecodedFrameCount)) return video.webkitDecodedFrameCount;
            } catch (_) {}
            return -1;
        }

        function _drawLoop(timestamp) {
            if (!_alive) return;
            _rafId = requestAnimationFrame(_drawLoop);
            if (_ctxLost) return; // Kontext verloren: keine GL-Aufrufe bis zur Wiederherstellung
            if (!_video) return;
            if (document.hidden) return;

            const targetFps = glslMode === 'turbo'
                ? _TARGET_FPS_TURBO
                : (glslMode === 'light' ? _TARGET_FPS_LIGHT : _TARGET_FPS_NORMAL);
            // Tolerance: rAF timestamps jitter around the display interval (esp. while the page repaints
            // hovered elements, e.g. YouTube's masked description box). A strict `< 16.67ms` check then drops
            // every frame that arrives a fraction early -> 30fps/stutter. Duplicate renders are already
            // prevented by the presented-frame check below.
            const frameInterval = (1000 / targetFps) * 0.75;
            if (timestamp - _lastFrameTime < frameInterval) return;

            // While paused: only render if settings changed.
            if (_video.paused) {
                if (!_forceRender) return;
                _forceRender = false;
            } else {
                // Do not run the complete shader chain twice for the same decoded frame.
                // rAF can run at 60/120/144 Hz while the video itself is only 24/30/60 fps.
                const presented = _getPresentedFrameCount(_video);
                if (presented >= 0) {
                    if (presented === _lastPresentedFrames) return;
                    _lastPresentedFrames = presented;
                }
            }

            _lastFrameTime = timestamp;
            _lastVideoTime = _video.currentTime;
            _doRender(_video);
        }

        function update(video) {
            // If video is null but we already have a frozen paused frame, keep _video to preserve the freeze
            if (video === null && _hasFrame && _video && _video.paused) {
                return;
            }
            if (video && video !== _video) {
                _hasFrame = false;
                _lastPresentedFrames = -1;
                _lastVideoTime = -1;
                _hideWebglCanvases(true);
            }
            _video = video;
            const activeEntries = customSvgCodes.filter(e => e && e.enabled && e.type === 'webgl');

            if (!activeEntries.length) {
                _hideWebglCanvases(true);
                _hasFrame = false;
                for (const [id] of _compiled.entries()) {
                    if (!customSvgCodes.find(e => e.id === id)) {
                        const rec = _compiled.get(id);
                        try { if (_gl) { _gl.deleteProgram(rec.program); _gl.deleteVertexArray(rec.vao); _gl.deleteBuffer(rec.vb); _gl.deleteBuffer(rec.ub); } } catch(_) {}
                        _compiled.delete(id);
                    }
                }
                return;
            }

            if (!_gl && video) {
                if (!_initGL(video)) return;
                _drawLoop();
            } else if (_gl && _canvas && video) {
                _reparentCanvas(video);
            }

            // Sync blend canvases: remove those for entries no longer in active list
            for (const id of _blendCanvases.keys()) {
                if (!activeEntries.find(e => e.id === id)) _removeBlendCanvas(id);
            }

            // Remove compiled programs for stale entries
            for (const [id] of _compiled.entries()) {
                if (!customSvgCodes.find(e => e.id === id)) {
                    const rec = _compiled.get(id);
                    try { if (_gl) { _gl.deleteProgram(rec.program); _gl.deleteVertexArray(rec.vao); _gl.deleteBuffer(rec.vb); _gl.deleteBuffer(rec.ub); } } catch(_) {}
                    _compiled.delete(id);
                }
            }
        }

        function destroyAll() {
            _alive = false;
            _setCoveredVideo(null);
            if (_rafId) cancelAnimationFrame(_rafId);
            if (_canvas && _boundCtxLost) {
                try { _canvas.removeEventListener('webglcontextlost', _boundCtxLost); } catch (_) {}
                try { _canvas.removeEventListener('webglcontextrestored', _boundCtxRestored); } catch (_) {}
            }
            _boundCtxLost = _boundCtxRestored = null;
            _ctxLost = false;
            if (_canvas && _canvas.isConnected) _canvas.remove();
            _removeAllBlendCanvases();
            if (_gl) {
                if (_pingFbo) { _gl.deleteFramebuffer(_pingFbo); _gl.deleteTexture(_pingTex); }
                if (_pongFbo) { _gl.deleteFramebuffer(_pongFbo); _gl.deleteTexture(_pongTex); }
                if (_texRaw)  _gl.deleteTexture(_texRaw);
                if (_presentRec) {
                    try { _gl.deleteProgram(_presentRec.program); _gl.deleteVertexArray(_presentRec.vao); _gl.deleteBuffer(_presentRec.vb); _gl.deleteBuffer(_presentRec.ub); } catch(_) {}
                }
                for (const rec of _compiled.values()) {
                    try { _gl.deleteProgram(rec.program); _gl.deleteVertexArray(rec.vao); _gl.deleteBuffer(rec.vb); _gl.deleteBuffer(rec.ub); } catch(_) {}
                }
            }
            _compiled.clear();
            _gl = null; _canvas = null;
            _pingFbo = _pongFbo = _pingTex = _pongTex = null;
            _fboW = _fboH = 0;
            _presentRec = null;
            _rawTexW = _rawTexH = 0;
        }

        function stopAndHide() {
            _video = null;
            _hasFrame = false;
            if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
            _hideWebglCanvases(true);
        }

        function reparentAll() {
            if (_video) _reparentCanvas(_video);
            if (_video) {
                for (const bc of _blendCanvases.values()) _reparentBlendCanvas(bc, _video);
            }
        }

        function forceRender() {
            _forceRender = true;
            if (_video && _video.paused && _gl && !document.hidden) {
                try {
                    _forceRender = false;
                    _doRender(_video);
                } catch (_) {}
            }
        }
        return { update, destroyAll, stopAndHide, reparentAll, forceRender };
    })();

    // Try-compile a GLSL fragment shader and return null on success, error string on failure
    function validateGlslCode(src) {
        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl2');
            if (!gl) return null;
            const fragSrc = _buildFragSrc(src);
            const sh = gl.createShader(gl.FRAGMENT_SHADER);
            gl.shaderSource(sh, fragSrc);
            gl.compileShader(sh);
            const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS);
            const info = ok ? null : (gl.getShaderInfoLog(sh) || 'Unknown error');
            gl.deleteShader(sh);
            return info;
        } catch (e) {
            return e && e.message ? e.message : null;
        }
    }

    function updateCustomWebglOverlays() {
        if (isFirefox()) return;
        if (isCurrentDomainGlslBlacklisted()) {
            // Stop loop and hide canvas immediately — does not destroy GL state permanently
            CustomWebglOverlayManager.stopAndHide();
            return;
        }
        let video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
        GvfFrameAnalyzer.setVideo(video);
        CustomWebglOverlayManager.update(video);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Canvas 2D Overlay Manager
    // Handles type:'canvas2d' entries — each gets its own fullscreen canvas
    // positioned directly after the <video> element (same as WebGL manager).
    // User code receives: ctx, canvas, video, width, height, frame, u_mouse, u_zoom
    // ─────────────────────────────────────────────────────────────────────────
    // Deepgram STT state. Kept private (not on unsafeWindow) so page scripts cannot read
    // the API key, the transcript or the microphone stream, nor start the microphone.
    // Overlay code receives it as the `__gvfDG` parameter; legacy references such as
    // `unsafeWindow.__gvfDG` / `window.__gvfDG` are rewritten to that parameter at compile time.
    const GVF_DG_STATE = {
        ws: null, lines: [], interim: '',
        state: 'idle', error: null,
        mediaRecorder: null, audioCtx: null, stream: null,
        _apiKey: null, _lang: 'de', _maxLines: 5
    };
    const GVF_USER_FN_ARGS = ['ctx','canvas','video','width','height','frame','u_mouse','u_zoom','__gvfDG'];
    function gvfPrepareUserCode(code) {
        return String(code || '').replace(/\b(?:unsafeWindow|window|globalThis|self)\s*\.\s*__gvfDG\b/g, '__gvfDG');
    }

    const CustomCanvas2DOverlayManager = (() => {
        // Map: entry.id -> { canvas, fn, rafId, lastTime }
        const _instances = new Map();

        // Trusted Types (e.g. YouTube) block new Function().
        // GM_addElement injects a <script> bypassing CSP/Trusted Types — it's
        // executed in the page context synchronously before the next microtask.
        function _compileUserFn(code) {
            const args = GVF_USER_FN_ARGS;
            code = gvfPrepareUserCode(code);

            // 1. Direct new Function (works on most sites)
            try { return new Function(...args, code); } catch(e) {
                if (!String(e).includes('Trusted') && !(e instanceof EvalError)) throw e;
            }

            // 2. unsafeWindow.Function (Tampermonkey sandbox bypass)
            try {
                if (typeof unsafeWindow !== 'undefined') {
                    return new unsafeWindow.Function(...args, code);
                }
            } catch(_) {}

            // 3. GM_addElement textContent — synchronously injects into page context,
            //    bypassing Trusted Types CSP (e.g. YouTube). Must use textContent, not src,
            //    because blob URL scripts are async and fn would be null at return time.
            try {
                if (typeof GM_addElement === 'function') {
                    const key = '__gvfFn_' + Math.random().toString(36).slice(2);
                    const wrap = `window["${key}"]=function(${args.join(',')}){${code}}`;
                    GM_addElement('script', { textContent: wrap });
                    const fn = (typeof unsafeWindow !== 'undefined' ? unsafeWindow[key] : null) || window[key];
                    try { delete unsafeWindow[key]; } catch(_) {}
                    try { delete window[key]; } catch(_) {}
                    if (typeof fn === 'function') return fn;
                }
            } catch(_) {}

            return null;
        }

        function _createInstance(entry, video) {
            let fn;
            try {
                const prefix = buildParamPrefix(entry);
                fn = _compileUserFn(prefix + entry.code);
            } catch (e) {
                console.warn('[GVF Canvas2D] Compile error for', entry.label, e);
                return null;
            }
            if (!fn) {
                console.warn('[GVF Canvas2D] Could not compile:', entry.label);
                return null;
            }
            const canvas = document.createElement('canvas');
            canvas.style.cssText = 'display:none;position:absolute;pointer-events:none;z-index:5;';
            canvas.setAttribute('data-gvf-custom-canvas2d', entry.id);

            function _reparentCanvas() {
                const parent = video.parentElement || document.body;
                if (canvas.parentNode !== parent || canvas.previousSibling !== video) {
                    const after = video.nextSibling;
                    parent.insertBefore(canvas, after !== canvas ? after : null);
                }
            }
            _reparentCanvas();

            let lastTime = null;
            let alive = true;

            let _c2dHasFrame = false;
            const _c2dFlags = { forceRender: false }; // shared ref so forceRender() can set it externally

            function drawLoop(now) {
                if (!alive) return;

                if (!video || !video.isConnected || video.readyState < 2) {
                    // Keep frozen frame visible if paused and already rendered once
                    if (!(_c2dHasFrame && video && video.paused)) {
                        canvas.style.display = 'none';
                    }
                    inst.rafId = requestAnimationFrame(drawLoop);
                    return;
                }

                // Freeze: keep last rendered frame visible when paused, skip re-render
                // unless _c2dFlags.forceRender is set (settings changed via shortcut/LUT)
                if (video.paused && _c2dHasFrame) {
                    if (!_c2dFlags.forceRender) {
                        inst.rafId = requestAnimationFrame(drawLoop);
                        return;
                    }
                    _c2dFlags.forceRender = false;
                }

                _reparentCanvas();

                // Cached rects (see GvfRectCache) instead of a getBoundingClientRect() read
                // every rAF tick — avoids forcing layout on top of native hover animations.
                const pr = GvfRectCache.get(canvas.parentElement || document.body);
                const vr = GvfRectCache.get(video);
                if (!vr || vr.width < 1 || vr.height < 1) {
                    canvas.style.display = 'none';
                    inst.rafId = requestAnimationFrame(drawLoop);
                    return;
                }

                canvas.style.display   = 'block';
                canvas.style.position  = 'absolute';
                canvas.style.left      = (vr.left - pr.left) + 'px';
                canvas.style.top       = (vr.top  - pr.top)  + 'px';
                canvas.style.width     = vr.width  + 'px';
                canvas.style.height    = vr.height + 'px';
                canvas.style.mixBlendMode = entry.blendMode || 'normal';

                const dpr = window.devicePixelRatio || 1;
                const w = Math.round(vr.width  * dpr);
                const h = Math.round(vr.height * dpr);
                if (canvas.width !== w || canvas.height !== h) {
                    canvas.width = w;
                    canvas.height = h;
                }

                const frameMs = lastTime !== null ? now - lastTime : 0;
                lastTime = now;

                const ctx2d = canvas.getContext('2d');
                if (!ctx2d) return; // no 2D context available — stop this overlay loop instead of throwing every frame
                ctx2d.clearRect(0, 0, w, h);

                // Letterbox: map canvas coords to actual video content area
                const vAspect = (video.videoWidth || w) / (video.videoHeight || h);
                const cAspect = w / h;
                let vx = 0, vy = 0, vw = w, vh = h;
                if (vAspect > cAspect) {
                    vh = Math.round(w / vAspect);
                    vy = Math.round((h - vh) / 2);
                } else {
                    vw = Math.round(h * vAspect);
                    vx = Math.round((w - vw) / 2);
                }

                ctx2d.save();

                const rawMx = (typeof _rawMouseClientX !== 'undefined' ? _rawMouseClientX : 0);
                const rawMy = (typeof _rawMouseClientY !== 'undefined' ? _rawMouseClientY : 0);
                // Map mouse into vw/vh pixel space (letterbox-corrected, DPR-scaled)
                const relX = ((rawMx - vr.left) / vr.width  * w - vx) / vw;
                const relY = 1.0 - ((rawMy - vr.top)  / vr.height * h - vy) / vh;
                const u_mouse = { x: Math.max(0, Math.min(1, relX)), y: Math.max(0, Math.min(1, relY)) };
                const u_zoom  = (typeof _scrollZoom !== 'undefined' ? _scrollZoom : 1.0);

                ctx2d.translate(vx, vy);
                try {
                    inst.fn(ctx2d, canvas, video, vw, vh, frameMs, u_mouse, u_zoom, GVF_DG_STATE);
                } catch (e) { /* silently skip */ }

                ctx2d.restore();
                _c2dHasFrame = true;
                inst.rafId = requestAnimationFrame(drawLoop);
            }

            const inst = { canvas, fn, rafId: requestAnimationFrame(drawLoop), alive, _c2dFlags };
            inst._stop = () => { alive = false; };
            inst._paramSig = JSON.stringify(entry.params || {});
            return inst;
        }


        function _destroyInstance(inst) {
            if (inst._stop) inst._stop();
            if (inst.rafId) cancelAnimationFrame(inst.rafId);
            if (inst.canvas && inst.canvas.isConnected) inst.canvas.remove();
        }

        // Recompile a single entry's fn in-place (called on param slider change)
        function recompile(entryId) {
            const entry = customSvgCodes.find(e => e && e.id === entryId);
            if (!entry) return;
            const inst = _instances.get(entryId);
            if (!inst) return;
            try {
                const prefix = buildParamPrefix(entry);
                const newFn = _compileUserFn(prefix + entry.code);
                if (newFn) {
                    inst.fn = newFn;
                    inst._paramSig = JSON.stringify(entry.params || {});
                }
            } catch(_) {}
        }

        function update(video) {
            const activeEntries = customSvgCodes.filter(e => e && e.enabled && e.type === 'canvas2d');
            const activeIds = new Set(activeEntries.map(e => e.id));

            // Remove stale instances
            for (const [id, inst] of _instances) {
                if (!activeIds.has(id)) {
                    _destroyInstance(inst);
                    _instances.delete(id);
                }
            }

            if (!video) return;

            // Create or recompile instances
            for (const entry of activeEntries) {
                if (!_instances.has(entry.id)) {
                    const inst = _createInstance(entry, video);
                    if (inst) _instances.set(entry.id, inst);
                } else {
                    // Recompile if params signature changed
                    const inst = _instances.get(entry.id);
                    const paramSig = JSON.stringify(entry.params || {});
                    if (inst._paramSig !== paramSig) {
                        inst._paramSig = paramSig;
                        try {
                            const prefix = buildParamPrefix(entry);
                            const newFn = _compileUserFn(prefix + entry.code);
                            if (newFn) inst.fn = newFn;
                        } catch(_) {}
                    }
                }
            }
        }

        function reparentAll() {
            const video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
            if (!video) return;
            for (const inst of _instances.values()) {
                const parent = video.parentElement || document.body;
                if (inst.canvas.parentNode !== parent || inst.canvas.previousSibling !== video) {
                    const after = video.nextSibling;
                    parent.insertBefore(inst.canvas, after !== inst.canvas ? after : null);
                }
            }
        }

        function destroyAll() {
            for (const inst of _instances.values()) _destroyInstance(inst);
            _instances.clear();
        }

        // Force recompile all active instances with current entry params (called after storage reload)
        function forceRecompileAll(video) {
            const activeEntries = customSvgCodes.filter(e => e && e.enabled && e.type === 'canvas2d');
            for (const entry of activeEntries) {
                const inst = _instances.get(entry.id);
                if (inst) {
                    try {
                        const prefix = buildParamPrefix(entry);
                        const newFn = _compileUserFn(prefix + entry.code);
                        if (newFn) {
                            inst.fn = newFn;
                            inst._paramSig = JSON.stringify(entry.params || {});
                        }
                    } catch(_) {}
                } else if (video) {
                    // Instance doesn't exist yet — create it
                    const newInst = _createInstance(entry, video);
                    if (newInst) _instances.set(entry.id, newInst);
                }
            }
        }

        function forceRender() {
            for (const inst of _instances.values()) {
                if (inst && inst._c2dFlags) inst._c2dFlags.forceRender = true;
            }
        }
        return { update, reparentAll, destroyAll, forceRecompileAll, _compileUserFn, recompile, forceRender };
    })();

    // ─────────────────────────────────────────────────────────────────────────
    // Custom Audio Overlay Manager
    // Handles type:'audio' entries — Web Speech API, no API key required.
    // Each entry runs its JS code once to set up recognition; the code receives:
    //   video, canvas (overlay HTMLCanvasElement), ctx (2D context),
    //   width, height, frame (ms) — same as canvas2d but with audio lifecycle.
    // The code is re-executed on enable/disable, param change, or video change.
    // ─────────────────────────────────────────────────────────────────────────
    const CustomAudioOverlayManager = (() => {
        const _instances = new Map(); // entry.id → { canvas, fn, rafId, alive }

        function _compileUserFn(code) {
            const args = GVF_USER_FN_ARGS;
            code = gvfPrepareUserCode(code);
            try { return new Function(...args, code); } catch(e) {
                try {
                    if (typeof unsafeWindow !== 'undefined')
                        return new unsafeWindow.Function(...args, code);
                } catch(_) {}
                try {
                    if (typeof GM_addElement === 'function') {
                        const key = '__gvfAudioFn_' + Math.random().toString(36).slice(2);
                        const wrap = `window["${key}"]=function(${args.join(',')}){${code}}`;
                        GM_addElement('script', { textContent: wrap });
                        const fn = (typeof unsafeWindow !== 'undefined' ? unsafeWindow[key] : null) || window[key];
                        try { delete unsafeWindow[key]; } catch(_) {}
                        try { delete window[key]; } catch(_) {}
                        if (typeof fn === 'function') return fn;
                    }
                } catch(_) {}
                return null;
            }
        }

        function _createInstance(entry, video) {
            let fn;
            try {
                const prefix = buildParamPrefix(entry);
                fn = _compileUserFn(prefix + entry.code);
            } catch(e) {
                console.warn('[GVF Audio] Compile error:', entry.label, e);
                return null;
            }
            if (!fn) return null;

            const canvas = document.createElement('canvas');
            canvas.style.cssText = 'display:none;position:absolute;pointer-events:none;z-index:5;';
            canvas.setAttribute('data-gvf-custom-audio', entry.id);
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;

            let alive = true;
            const drawLoop = (frameMs) => {
                if (!alive) return;
                // Cached rects (GvfRectCache): live reads here forced a reflow every frame.
                const vr = GvfRectCache.get(video);
                const pr = GvfRectCache.get(video.parentElement || document.body);
                const w = vr.width, h = vr.height;
                if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) {
                    canvas.width  = Math.round(w) || 1;
                    canvas.height = Math.round(h) || 1;
                }
                canvas.style.display  = 'block';
                canvas.style.position = 'absolute';
                canvas.style.left     = (vr.left - pr.left) + 'px';
                canvas.style.top      = (vr.top  - pr.top)  + 'px';
                canvas.style.width    = w + 'px';
                canvas.style.height   = h + 'px';
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.save();
                const rawMx = typeof _rawMouseClientX !== 'undefined' ? _rawMouseClientX : 0;
                const rawMy = typeof _rawMouseClientY !== 'undefined' ? _rawMouseClientY : 0;
                const u_mouse = {
                    x: Math.max(0, Math.min(1, (rawMx - vr.left) / (vr.width  || 1))),
                    y: Math.max(0, Math.min(1, (rawMy - vr.top)  / (vr.height || 1))),
                };
                const u_zoom = typeof _scrollZoom !== 'undefined' ? _scrollZoom : 1.0;
                try { inst.fn(ctx, canvas, video, canvas.width, canvas.height, frameMs, u_mouse, u_zoom, GVF_DG_STATE); } catch(e) {
                    ctx.font = '11px monospace'; ctx.fillStyle = '#ff4444';
                    ctx.fillText('[GVF Audio] ' + e.message, 8, 20);
                }
                ctx.restore();
                inst.rafId = requestAnimationFrame(drawLoop);
            };

            const parent = video.parentElement || document.body;
            parent.insertBefore(canvas, video.nextSibling);

            const inst = { canvas, fn, rafId: null, alive };
            inst._stop = () => { alive = false; };
            inst._paramSig = JSON.stringify(entry.params || {});
            inst.rafId = requestAnimationFrame(drawLoop);
            return inst;
        }

        function _destroyInstance(inst) {
            if (inst._stop) inst._stop();
            if (inst.rafId) cancelAnimationFrame(inst.rafId);
            // Cleanup-Hook: stoppt SpeechRecognition, AudioContext, Timer
            if (inst.canvas && typeof inst.canvas._gvfAudioCleanup === 'function') {
                try { inst.canvas._gvfAudioCleanup(); } catch(_) {}
            }
            if (inst.canvas && inst.canvas.isConnected) inst.canvas.remove();
        }

        function update(video) {
            const activeEntries = customSvgCodes.filter(e => e && e.enabled && e.type === 'audio');
            const activeIds = new Set(activeEntries.map(e => e.id));

            for (const [id, inst] of _instances) {
                if (!activeIds.has(id)) {
                    _destroyInstance(inst);
                    _instances.delete(id);
                }
            }
            if (!video) return;

            for (const entry of activeEntries) {
                if (!_instances.has(entry.id)) {
                    const inst = _createInstance(entry, video);
                    if (inst) _instances.set(entry.id, inst);
                } else {
                    const inst = _instances.get(entry.id);
                    const paramSig = JSON.stringify(entry.params || {});
                    if (inst._paramSig !== paramSig) {
                        inst._paramSig = paramSig;
                        try {
                            const prefix = buildParamPrefix(entry);
                            const newFn = _compileUserFn(prefix + entry.code);
                            if (newFn) inst.fn = newFn;
                        } catch(_) {}
                    }
                }
            }
        }

        function recompile(entryId) {
            const entry = customSvgCodes.find(e => e && e.id === entryId);
            if (!entry) return;
            const inst = _instances.get(entryId);
            if (!inst) return;
            try {
                const prefix = buildParamPrefix(entry);
                const newFn = _compileUserFn(prefix + entry.code);
                if (newFn) { inst.fn = newFn; inst._paramSig = JSON.stringify(entry.params || {}); }
            } catch(_) {}
        }

        function destroyAll() {
            for (const inst of _instances.values()) _destroyInstance(inst);
            _instances.clear();
        }

        function reparentAll() {
            const video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
            if (!video) return;
            for (const inst of _instances.values()) {
                const parent = video.parentElement || document.body;
                if (inst.canvas.parentNode !== parent) {
                    parent.insertBefore(inst.canvas, video.nextSibling);
                }
            }
        }

        return { update, destroyAll, reparentAll, recompile, _compileUserFn };
    })();

    function updateCustomAudioOverlays() {
        let video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
        CustomAudioOverlayManager.update(video);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // GVF Shared Audio Context
    // createMediaElementSource() kann pro Video nur einmal aufgerufen werden.
    // Alle Audio-Filter teilen sich einen einzigen AudioContext + AnalyserNode.
    // Zugriff aus Filter-Code: window.__gvfAudio(video) → { analyser, actx }
    // ─────────────────────────────────────────────────────────────────────────
    (function initGvfSharedAudio() {
        if (unsafeWindow.__gvfAudio) return;
        const _map = new WeakMap(); // video → { actx, analyser, src }
        unsafeWindow.__gvfAudio = function(video) {
            if (!video) return null;
            if (_map.has(video)) {
                const s = _map.get(video);
                if (s.actx.state === 'suspended') s.actx.resume();
                return s;
            }
            try {
                const _w = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
                const AC = _w.AudioContext || _w.webkitAudioContext;
                const actx = new AC();
                const src = actx.createMediaElementSource(video);
                const analyser = actx.createAnalyser();
                analyser.fftSize = 2048;
                analyser.smoothingTimeConstant = 0.8;
                src.connect(analyser);
                src.connect(actx.destination);
                const entry = { actx, analyser, src };
                _map.set(video, entry);
                if (actx.state === 'suspended') actx.resume();
                return entry;
            } catch(e) {
                // Video bereits in anderem AudioContext — versuche bestehenden zu finden
                try {
                    // Fallback: nur Analyser ohne Source (kein Audio-Tap möglich)
                    const _w = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
                    const AC = _w.AudioContext || _w.webkitAudioContext;
                    const actx = new AC();
                    const analyser = actx.createAnalyser();
                    analyser.fftSize = 2048;
                    analyser.smoothingTimeConstant = 0.8;
                    const entry = { actx, analyser, src: null, fallback: true, error: e.message };
                    _map.set(video, entry);
                    return entry;
                } catch(_) { return null; }
            }
        };
    })();

    // ─────────────────────────────────────────────────────────────────────────
    // MediaPipe Loader
    // Loads MediaPipe UMD bundles via GM_addElement (bypasses CSP/Trusted Types).
    // Globals land on unsafeWindow after load.
    // Usage from a canvas2d overlay entry:
    //   const mp = await unsafeWindow.__gvfMP('face_mesh');
    //   mp.FaceMesh, mp.FACEMESH_TESSELATION, mp.drawConnectors
    // ─────────────────────────────────────────────────────────────────────────
    (function initGvfMediaPipe() {
        if (unsafeWindow.__gvfMP) return;

        // Pinned UMD-compatible versions — unpinned jsdelivr paths resolve to
        // newer ES-module builds that throw "Cannot use import statement outside a module".
        // These specific versions ship proper IIFE/UMD bundles.
        const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/';
        const VERS = {
            drawing_utils:       '0.3.1620248257',
            face_mesh:           '0.4.1633559619',
            hands:               '0.4.1646424915',
            pose:                '0.5.1675469404',
            selfie_segmentation: '0.1.1675465747',
        };
        const CDN = (pkg) => `${BASE}${pkg}@${VERS[pkg]}/`;

        const PACKAGES = {
            face_mesh: {
                scripts: [CDN('drawing_utils') + 'drawing_utils.js',
                          CDN('face_mesh')     + 'face_mesh.js'],
                globals: ['FaceMesh', 'FACEMESH_TESSELATION', 'FACEMESH_RIGHT_EYE',
                          'FACEMESH_LEFT_EYE', 'FACEMESH_LIPS', 'drawConnectors', 'drawLandmarks'],
                locateFile: (f) => CDN('face_mesh') + f,
            },
            hands: {
                scripts: [CDN('drawing_utils') + 'drawing_utils.js',
                          CDN('hands')         + 'hands.js'],
                globals: ['Hands', 'HAND_CONNECTIONS', 'drawConnectors', 'drawLandmarks'],
                locateFile: (f) => CDN('hands') + f,
            },
            pose: {
                scripts: [CDN('drawing_utils') + 'drawing_utils.js',
                          CDN('pose')          + 'pose.js'],
                globals: ['Pose', 'POSE_CONNECTIONS', 'drawConnectors', 'drawLandmarks'],
                locateFile: (f) => CDN('pose') + f,
            },
            selfie_segmentation: {
                scripts: [CDN('selfie_segmentation') + 'selfie_segmentation.js'],
                globals: ['SelfieSegmentation'],
                locateFile: (f) => CDN('selfie_segmentation') + f,
            },
        };

        const _loaded  = new Set();
        const _pending = new Map();

        function _loadScript(src) {
            if (_loaded.has(src)) return Promise.resolve();
            if (_pending.has(src)) return _pending.get(src);
            const p = new Promise((resolve, reject) => {
                try {
                    const el = GM_addElement('script', { src, async: false });
                    el.onload  = () => { _loaded.add(src); resolve(); };
                    el.onerror = () => reject(new Error('[GVF MediaPipe] Failed to load: ' + src));
                } catch(e) { reject(e); }
            });
            _pending.set(src, p);
            p.finally(() => _pending.delete(src));
            return p;
        }

        // Returns an object with all globals + locateFile for the requested package.
        // Resolves after all scripts are loaded.
        async function loadPackage(name) {
            const pkg = PACKAGES[name];
            if (!pkg) throw new Error('[GVF MediaPipe] Unknown package: ' + name + '. Available: ' + Object.keys(PACKAGES).join(', '));

            for (const src of pkg.scripts) {
                await _loadScript(src);
            }

            const result = { locateFile: pkg.locateFile };
            for (const g of pkg.globals) {
                result[g] = unsafeWindow[g] ?? null;
            }
            return result;
        }

        // Expose on both: unsafeWindow (Tampermonkey sandbox) and window (page context via GM_addElement/blob)
        unsafeWindow.__gvfMP = loadPackage;
        window.__gvfMP = loadPackage;
    })();

    // ── Deepgram STT ──────────────────────────────────────────────────────────
    // Runs natively in userscript context to bypass Trusted Types / CSP.
    // Canvas2D/audio overlays configure and read the private GVF_DG_STATE via their
    // `__gvfDG` parameter (see GVF_USER_FN_ARGS).
    (function initGvfDeepgram() {
        const dg = GVF_DG_STATE;
        let _retryDelay = 0;      // ms, exponential backoff after failures
        let _retryTimer = null;   // single pending (re)start
        let _stoppedByUs = false; // intentional close → no auto-restart

        function _releaseMic() {
            try { if (dg.stream) dg.stream.getTracks().forEach(t => t.stop()); } catch(_) {}
            dg.stream = null;
        }

        function scheduleStart(delay) {
            if (_retryTimer) return;
            _retryTimer = setTimeout(() => { _retryTimer = null; startDeepgram(); }, Math.max(0, delay | 0));
        }

        function stopDeepgram() {
            if (_retryTimer) { clearTimeout(_retryTimer); _retryTimer = null; }
            _stoppedByUs = true;
            try { if (dg.ws && dg.ws.readyState <= 1) dg.ws.close(1000, 'stop'); } catch(_) {}
            _releaseMic();
            dg.state = 'idle';
        }

        async function startDeepgram() {
            if (dg.state === 'connecting' || dg.state === 'running') return;
            if (!dg._apiKey) return;
            if (document.hidden) return; // never open the microphone for a background tab
            _stoppedByUs = false;
            dg.state = 'connecting';
            dg.error = null;

            // Get fresh mic stream each time
            try {
                if (dg.stream) {
                    dg.stream.getTracks().forEach(t => t.stop());
                    dg.stream = null;
                }
                dg.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            } catch(e) {
                dg.state = 'error';
                dg.error = 'Mic: ' + e.message;
                return;
            }

            const lang = dg._lang === 'auto' ? 'multi' : dg._lang;
            const url = `wss://api.deepgram.com/v1/listen?language=${lang}&model=nova-2&punctuate=true&interim_results=true&encoding=linear16&sample_rate=16000&channels=1&smart_format=true&no_delay=true`;
            const ws = new WebSocket(url, ['token', dg._apiKey]);
            dg.ws = ws;

            ws.onopen = async () => {
                dg.state = 'running';
                _retryDelay = 0;
                try {
                    const ac = new AudioContext();
                    dg.audioCtx = ac;
                    await ac.resume();
                    const actualRate = ac.sampleRate;
                    const targetRate = 16000;
                    const ratio = actualRate / targetRate;
                    const src = ac.createMediaStreamSource(dg.stream);

                    // AudioWorklet — more reliable than deprecated ScriptProcessor
                    const workletCode = `
                        class PCMProcessor extends AudioWorkletProcessor {
                            constructor() { super(); this._ratio = ${ratio}; this._buf = []; }
                            process(inputs) {
                                const input = inputs[0][0];
                                if (!input) return true;
                                for (let i = 0; i < input.length; i++) this._buf.push(input[i]);
                                const outLen = Math.floor(this._buf.length / this._ratio);
                                if (outLen > 0) {
                                    const out = new Float32Array(outLen);
                                    for (let i = 0; i < outLen; i++) {
                                        const pos = i * this._ratio;
                                        const idx = Math.floor(pos);
                                        const frac = pos - idx;
                                        const a = this._buf[idx] || 0;
                                        const b = this._buf[Math.min(idx+1, this._buf.length-1)] || 0;
                                        out[i] = a + frac * (b - a);
                                    }
                                    this._buf = this._buf.slice(Math.floor(outLen * this._ratio));
                                    this.port.postMessage(out);
                                }
                                return true;
                            }
                        }
                        registerProcessor('gvf-pcm', PCMProcessor);
                    `;
                    const blob = new Blob([workletCode], { type: 'application/javascript' });
                    const url = URL.createObjectURL(blob);
                    await ac.audioWorklet.addModule(url);
                    URL.revokeObjectURL(url);

                    const worklet = new AudioWorkletNode(ac, 'gvf-pcm');
                    worklet.port.onmessage = (e) => {
                        if (ws.readyState !== WebSocket.OPEN) return;
                        const float32 = e.data;
                        const int16 = new Int16Array(float32.length);
                        for (let i = 0; i < float32.length; i++)
                            int16[i] = Math.max(-32768, Math.min(32767, float32[i] * 32768));
                        ws.send(int16.buffer);
                    };
                    src.connect(worklet);
                    worklet.connect(ac.destination);
                    dg._worklet = worklet;
                    dg._src = src;
                    console.log('[GVF Deepgram] AudioWorklet started, rate:', actualRate, '→', targetRate);
                } catch(e) {
                    dg.error = 'Audio: ' + e.message;
                    dg.state = 'error';
                    console.error('[GVF Deepgram] Audio error:', e);
                }
            };

            ws.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);
                    // UtteranceEnd — force flush interim as final
                    if (data.type === 'UtteranceEnd' && dg.interim) {
                        dg.lines.push(dg.interim.trim());
                        if (dg.lines.length > (dg._maxLines || 5)) dg.lines.shift();
                        dg.interim = '';
                        return;
                    }
                    const transcript = data?.channel?.alternatives?.[0]?.transcript || '';
                    if (!transcript) return;
                    if (data?.is_final) {
                        dg.lines.push(transcript.trim());
                        if (dg.lines.length > (dg._maxLines || 5)) dg.lines.shift();
                        dg.interim = '';
                    } else {
                        dg.interim = transcript;
                    }
                } catch(_) {}
            };

            ws.onerror = () => { dg.state = 'error'; dg.error = 'WS error'; };

            ws.onclose = (e) => {
                // A newer socket already replaced this one (fast hide/show) — don't touch its state.
                if (dg.ws && dg.ws !== ws) return;
                dg.state = 'idle';
                dg.interim = '';
                try { if (dg._worklet) { dg._worklet.disconnect(); } } catch(_) {}
                try { if (dg._src) { dg._src.disconnect(); } } catch(_) {}
                try { if (dg._processor) { dg._processor.disconnect(); } } catch(_) {}
                try { if (dg.audioCtx) { dg.audioCtx.close(); dg.audioCtx = null; } } catch(_) {}
                dg._worklet = null; dg._processor = null; dg._src = null;
                if (dg.ws === ws) dg.ws = null;
                if (e.code === 1008) { dg.error = 'Invalid API key'; _releaseMic(); return; }
                if (_stoppedByUs || !dg._apiKey) { _releaseMic(); return; }
                // Exponential backoff: 1s, 2s, 4s … max 60s (was a fixed 1s loop on network errors)
                _retryDelay = Math.min(_retryDelay ? _retryDelay * 2 : 1000, 60000);
                scheduleStart(_retryDelay);
            };
        }

        dg._start = startDeepgram;
        dg._stop = stopDeepgram;

        // Keep the stream alive with Deepgram's KeepAlive message instead of tearing the socket
        // down every 20s (the old ws.close(1001) always threw InvalidAccessError: close() only
        // accepts 1000 or 3000-4999). Also auto-starts once an overlay has set an API key.
        // The timer does nothing until an API key exists.
        setInterval(() => {
            if (!dg._apiKey) return;
            if (dg.state === 'running' && dg.ws && dg.ws.readyState === 1) {
                try { dg.ws.send(JSON.stringify({ type: 'KeepAlive' })); } catch(_) {}
                return;
            }
            if (dg.state === 'idle' && !_retryTimer && !document.hidden && dg.error !== 'Invalid API key') {
                startDeepgram();
            }
        }, 8000);

        // Release the microphone while the tab is in the background; resume when visible again.
        document.addEventListener('visibilitychange', () => {
            if (!dg._apiKey) return;
            if (document.hidden) {
                if (dg.state === 'running' || dg.state === 'connecting') stopDeepgram();
            } else if (dg.state === 'idle' && dg.error !== 'Invalid API key') {
                _retryDelay = 0;
                scheduleStart(250);
            }
        });
    })();


    function updateCustomCanvas2DOverlays() {
        if (isFirefox()) return;
        let video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
        CustomCanvas2DOverlayManager.update(video);
    }

    function openCustomSvgModal() {
        if (isFirefox()) {
            alert('Custom Filter Codes are not supported in Firefox.\nThis feature requires WebGL2 capabilities that are currently unavailable in Firefox.');
            return;
        }
        const MODAL_ID = 'gvf-custom-svg-modal';
        const existing = document.getElementById(MODAL_ID);
        if (existing) { existing.remove(); return; }

        const modal = document.createElement('div');
        modal.id = MODAL_ID;
        modal.style.cssText = `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:560px;max-width:96vw;max-height:85vh;background:rgba(18,18,22,0.98);border:2px solid #4a9eff;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,0.85);color:#eaeaea;font-family:system-ui,sans-serif;z-index:2147483647;display:flex;flex-direction:column;padding:18px;user-select:none;pointer-events:auto;`;
        stopEventsOn(modal);
        stopClicksOn(modal);

        // Header
        const hdr = document.createElement('div');
        hdr.style.cssText = `display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding-bottom:10px;border-bottom:2px solid #4a9eff;flex-shrink:0;`;
        const htitle = document.createElement('div');
        htitle.textContent = '⬡ Custom Filter Codes (SVG / WebGL)';
        htitle.style.cssText = `font-size:16px;font-weight:900;color:#fff;text-shadow:0 0 8px #4a9eff;`;

        const hbtns = document.createElement('div');
        hbtns.style.cssText = `display:flex;gap:6px;align-items:center;flex-shrink:0;`;

        const libBtn = document.createElement('button');
        libBtn.textContent = '📚';
        libBtn.title = 'Open SVG Filter Library';
        libBtn.style.cssText = `padding:4px 10px;background:rgba(100,180,255,0.18);color:#a0d4ff;border:1px solid rgba(100,180,255,0.45);border-radius:6px;font-size:16px;font-weight:900;cursor:pointer;`;
        libBtn.addEventListener('mouseenter', () => { libBtn.style.background = 'rgba(100,180,255,0.32)'; });
        libBtn.addEventListener('mouseleave', () => { libBtn.style.background = 'rgba(100,180,255,0.18)'; });
        libBtn.addEventListener('click', () => { window.open('https://svg.ts3x.cc/', '_blank'); });

        // ── Export / Import all filter codes (JSON) ──────────────────────────
        const _mkIoBtn = (text, title) => {
            const b = document.createElement('button');
            b.textContent = text;
            b.title = title;
            b.style.cssText = `padding:4px 10px;background:rgba(100,180,255,0.18);color:#a0d4ff;border:1px solid rgba(100,180,255,0.45);border-radius:6px;font-size:16px;font-weight:900;cursor:pointer;`;
            b.addEventListener('mouseenter', () => { b.style.background = 'rgba(100,180,255,0.32)'; });
            b.addEventListener('mouseleave', () => { b.style.background = 'rgba(100,180,255,0.18)'; });
            stopEventsOn(b);
            return b;
        };
        // Status/confirm dialog shown on top of the modal (replaces alert/confirm).
        // Returns a Promise resolving to the clicked button's value; `.close()` dismisses it (resolves null).
        const IO_TONES = { info: '#4a9eff', success: '#50d890', error: '#ff6060', warn: '#ffb060' };
        const _showIoDialog = ({ title, message, tone = 'info', buttons = [{ label: 'OK', value: true, primary: true }] }) => {
            const prev = modal.querySelector('.gvf-io-dialog');
            if (prev && prev._gvfClose) prev._gvfClose(null);
            const color = IO_TONES[tone] || IO_TONES.info;

            const overlay = document.createElement('div');
            overlay.className = 'gvf-io-dialog';
            overlay.style.cssText = `position:absolute;inset:0;background:rgba(0,0,0,0.6);border-radius:12px;display:flex;align-items:center;justify-content:center;z-index:10;`;
            stopEventsOn(overlay);

            const box = document.createElement('div');
            box.style.cssText = `width:340px;max-width:90%;background:rgba(24,24,30,0.99);border:2px solid ${color};border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,0.8);padding:16px;display:flex;flex-direction:column;gap:12px;`;

            const t = document.createElement('div');
            t.textContent = title;
            t.style.cssText = `font-size:14px;font-weight:900;color:${color};`;

            const m = document.createElement('div');
            m.textContent = message;
            m.style.cssText = `font-size:12px;color:#ddd;white-space:pre-line;line-height:1.5;word-break:break-word;user-select:text;`;

            const row = document.createElement('div');
            row.style.cssText = `display:flex;justify-content:flex-end;gap:8px;`;

            let resolveFn;
            const promise = new Promise(r => { resolveFn = r; });
            const close = (value) => { overlay.remove(); resolveFn(value); };
            overlay._gvfClose = close;
            promise.close = () => close(null);

            buttons.forEach(({ label, value, primary }) => {
                const b = document.createElement('button');
                b.textContent = label;
                b.style.cssText = `padding:5px 14px;border-radius:6px;font-size:12px;font-weight:900;cursor:pointer;border:1px solid ${primary ? color : 'rgba(255,255,255,0.25)'};background:${primary ? color + '33' : 'rgba(255,255,255,0.07)'};color:${primary ? '#fff' : '#bbb'};`;
                stopEventsOn(b);
                b.addEventListener('click', () => close(value));
                row.appendChild(b);
            });

            box.appendChild(t);
            box.appendChild(m);
            if (buttons.length) box.appendChild(row);
            overlay.appendChild(box);
            modal.appendChild(overlay);
            return promise;
        };

        const exportCodesBtn = _mkIoBtn('⬇', 'Export all filter codes (JSON)');
        const importCodesBtn = _mkIoBtn('⬆', 'Import filter codes (JSON)');

        exportCodesBtn.addEventListener('click', () => {
            const codes = customSvgCodes.filter(e => e && e.id && e.id !== '__preview__');
            if (!codes.length) { _showIoDialog({ title: 'Export', message: 'No filter codes to export.', tone: 'warn' }); return; }
            const payload = { schema: 'gvf-custom-filter-codes', ver: 1, exportedAt: Date.now(), codes };
            const d = new Date();
            const pad = n => String(n).padStart(2, '0');
            const fileName = `gvf_filter_codes_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}.json`;
            downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), fileName);
            _showIoDialog({ title: 'Export finished', message: `${codes.length} filter code(s) exported.\n\nFile: ${fileName}`, tone: 'success' });
        });

        const importCodesInput = document.createElement('input');
        importCodesInput.type = 'file';
        importCodesInput.accept = '.json,application/json';
        importCodesInput.style.display = 'none';
        importCodesBtn.addEventListener('click', () => importCodesInput.click());
        importCodesInput.addEventListener('change', async () => {
            const file = importCodesInput.files && importCodesInput.files[0] ? importCodesInput.files[0] : null;
            importCodesInput.value = '';
            if (!file) return;
            _importFilterCodesFromText(await file.text());
        });

        const exampleCodesBtn = _mkIoBtn('🧪', 'Load example filter codes');
        exampleCodesBtn.addEventListener('click', () => {
            if (exampleCodesBtn.disabled) return;
            exampleCodesBtn.disabled = true;
            exampleCodesBtn.style.opacity = '0.5';
            const loading = _showIoDialog({ title: 'Load example', message: 'Loading example filter codes from GitHub…', buttons: [] });
            const done = () => { exampleCodesBtn.disabled = false; exampleCodesBtn.style.opacity = ''; loading.close(); };
            const fail = (reason) => { done(); _showIoDialog({ title: 'Loading example failed', message: reason, tone: 'error' }); };
            GM_xmlhttpRequest({
                method: 'GET',
                url: 'https://raw.githubusercontent.com/nextscript/Ultimate-Video-Enhancer/refs/heads/main/gvf_filter_codes_example.json',
                timeout: 15000,
                onload: (resp) => {
                    if (resp.status < 200 || resp.status >= 300) { fail('HTTP ' + resp.status); return; }
                    done();
                    _importFilterCodesFromText(resp.responseText);
                },
                onerror: () => fail('Network error.'),
                ontimeout: () => fail('Request timed out.'),
            });
        });

        async function _importFilterCodesFromText(text) {
            let incoming;
            try {
                const parsed = JSON.parse(text);
                incoming = Array.isArray(parsed) ? parsed
                    : (parsed && Array.isArray(parsed.codes)) ? parsed.codes
                    : (parsed && parsed.code) ? [parsed] : null;
            } catch (err) {
                _showIoDialog({ title: 'Import failed', message: 'Invalid JSON file.\n' + (err && err.message || ''), tone: 'error' });
                return;
            }
            incoming = (incoming || []).filter(e => e && typeof e.label === 'string' && e.label.trim() && typeof e.code === 'string' && e.code.trim());
            if (!incoming.length) { _showIoDialog({ title: 'Import failed', message: 'No valid filter codes found in this file.', tone: 'error' }); return; }

            const dupes = incoming.filter(e => customSvgCodes.some(c => c.label === e.label.trim()));
            let overwrite = false;
            if (dupes.length) {
                const choice = await _showIoDialog({
                    title: 'Duplicate filters',
                    message: `${dupes.length} filter(s) with the same name already exist:\n` +
                        dupes.slice(0, 8).map(e => '• ' + e.label.trim()).join('\n') +
                        (dupes.length > 8 ? `\n… and ${dupes.length - 8} more` : ''),
                    tone: 'warn',
                    buttons: [
                        { label: 'Cancel', value: 'cancel' },
                        { label: 'Skip', value: 'skip' },
                        { label: 'Overwrite', value: 'overwrite', primary: true },
                    ],
                });
                if (choice === 'cancel' || choice === null) return;
                overwrite = choice === 'overwrite';
            }

            let added = 0, replaced = 0, skipped = 0;
            const usedIds = new Set(customSvgCodes.map(c => c.id));
            incoming.forEach((e, n) => {
                const type = ['svg', 'webgl', 'canvas2d', 'audio'].includes(e.type) ? e.type : (
                    /^\s*#version\s+300\s+es/m.test(e.code) || /\bvoid\s+main\s*\(/m.test(e.code) || /\buniform\s+sampler2D\b/m.test(e.code)
                        ? 'webgl' : 'svg');
                const clean = {
                    ...e,
                    label: e.label.trim(),
                    type,
                    enabled: e.enabled !== false,
                    blendMode: e.blendMode ? String(e.blendMode) : 'normal',
                    tags: Array.isArray(e.tags) ? e.tags : (typeof e.tags === 'string' ? e.tags.split(',').map(t => t.trim()).filter(Boolean) : []),
                    category: e.category ? String(e.category).trim() : '',
                };
                const existing = customSvgCodes.find(c => c.label === clean.label);
                if (existing) {
                    if (!overwrite) { skipped++; return; }
                    Object.assign(existing, clean, { id: existing.id });
                    replaced++;
                } else {
                    let id = clean.id;
                    if (!id || usedIds.has(id) || id === '__preview__') id = 'csvg_' + Date.now() + '_' + n;
                    usedIds.add(id);
                    customSvgCodes.push({ ...clean, id });
                    added++;
                }
            });

            saveCustomSvgCodes();
            regenerateSvgImmediately();
            updateCustomWebglOverlays();
            updateCustomCanvas2DOverlays();
            updateCustomAudioOverlays();
            _syncTypeToggleCheckboxes();
            renderList();
            _showIoDialog({ title: 'Import finished', message: `Added: ${added}\nOverwritten: ${replaced}\nSkipped: ${skipped}`, tone: 'success' });
        }

        const hclose = document.createElement('button');
        hclose.textContent = '✕';
        hclose.style.cssText = `
        background: rgba(255, 255, 255, 0.1);
            border: none;
            color: #fff;
            font-size: 20px;
            cursor: pointer;
            width: 36px;
            height: 36px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s;
            border: 1px solid rgba(255,255,255,0.2);`;
        hclose.addEventListener('click', () => modal.remove());

        hbtns.appendChild(libBtn);
        hbtns.appendChild(exampleCodesBtn);
        hbtns.appendChild(exportCodesBtn);
        hbtns.appendChild(importCodesBtn);
        hbtns.appendChild(importCodesInput);
        hbtns.appendChild(hclose);
        hdr.appendChild(htitle); hdr.appendChild(hbtns);
        modal.appendChild(hdr);

        // ── GLSL Blacklist banner (shown only when current domain is blacklisted) ──
        const blacklistBanner = document.createElement('div');
        blacklistBanner.style.cssText = `display:none;align-items:center;gap:8px;padding:7px 12px;background:rgba(255,80,80,0.12);border:1px solid rgba(255,80,80,0.35);border-radius:8px;margin-bottom:8px;font-size:11px;color:#ff9090;font-weight:700;flex-shrink:0;`;
        const _blIcon = document.createElement('span'); _blIcon.textContent = '🚫';
        const _blText = document.createElement('span'); _blText.textContent = 'GLSL filters are disabled on ';
        const _blHost = document.createElement('b'); _blHost.textContent = location.hostname || 'this site';
        const _blSuffix = document.createElement('span'); _blSuffix.textContent = ' (DRM blacklist)';
        _blText.appendChild(_blHost); _blText.appendChild(_blSuffix);
        blacklistBanner.appendChild(_blIcon); blacklistBanner.appendChild(_blText);
        modal.appendChild(blacklistBanner);
        if (isCurrentDomainGlslBlacklisted()) blacklistBanner.style.display = 'flex';

        // ── Search & Filter bar ───────────────────────────────────────────────
        let _searchText = '';
        let _activeTypeFilter = '';

        const searchBar = document.createElement('div');
        searchBar.style.cssText = `display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-shrink:0;flex-wrap:wrap;`;

        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = '🔍 Search label, tags, category…';
        searchInput.style.cssText = `flex:1;min-width:120px;background:rgba(0,0,0,0.5);border:1px solid rgba(255,255,255,0.18);border-radius:7px;padding:5px 10px;color:#fff;font-size:12px;outline:none;box-sizing:border-box;`;
        searchInput.addEventListener('input', () => { _searchText = searchInput.value.toLowerCase(); renderList(); });

        const typeFilters = [
            { key: '', label: 'All' },
            { key: 'webgl', label: 'GLSL' },
            { key: 'canvas2d', label: '2D' },
            { key: 'svg', label: 'SVG' },
            { key: 'audio', label: '🎙' },
        ];
        const typePillWrap = document.createElement('div');
        typePillWrap.style.cssText = `display:flex;gap:4px;flex-shrink:0;`;
        const _typeFilterBtns = [];
        const _styleTypePill = (btn, active) => {
            btn.style.background = active ? 'rgba(74,158,255,0.35)' : 'rgba(255,255,255,0.07)';
            btn.style.borderColor = active ? '#4a9eff' : 'rgba(255,255,255,0.18)';
            btn.style.color = active ? '#a0d4ff' : '#888';
        };
        typeFilters.forEach(({ key, label }) => {
            const btn = document.createElement('button');
            btn.textContent = label;
            btn.style.cssText = `padding:3px 8px;border:1px solid rgba(255,255,255,0.18);border-radius:5px;font-size:11px;font-weight:900;cursor:pointer;transition:all 0.15s;`;
            _styleTypePill(btn, key === _activeTypeFilter);
            stopEventsOn(btn);
            btn.addEventListener('click', () => {
                _activeTypeFilter = key;
                _typeFilterBtns.forEach((b, i) => _styleTypePill(b, typeFilters[i].key === _activeTypeFilter));
                renderList();
            });
            _typeFilterBtns.push(btn);
            typePillWrap.appendChild(btn);
        });

        searchBar.appendChild(searchInput);
        searchBar.appendChild(typePillWrap);
        modal.appendChild(searchBar);

        // ── Global type-toggle checkboxes ─────────────────────────────────────
        // Tracks which filter types are globally enabled (independent of per-filter .enabled flag)
        const TYPE_TOGGLE_KEY = 'gvf_type_toggles';
        // Derive initial checked state from actual .enabled flags:
        // checked = at least one filter of that type is enabled (or no filters of that type exist yet)
        const _deriveTypeToggles = () => {
            const result = {};
            ['svg', 'webgl', 'canvas2d', 'audio'].forEach(key => {
                const ofType = customSvgCodes.filter(e => (e.type || 'svg') === key);
                result[key] = ofType.length > 0 && ofType.some(e => e.enabled);
            });
            return result;
        };
        let _typeToggles = _deriveTypeToggles();
        const _typeToggleCbs = {};

        // Re-derive checkbox state from the current .enabled flags (e.g. after an import)
        function _syncTypeToggleCheckboxes() {
            _typeToggles = _deriveTypeToggles();
            Object.keys(_typeToggleCbs).forEach(key => {
                _typeToggleCbs[key].checked = !!_typeToggles[key];
                if (_typeToggles[key]) delete _typeToggleSnapshot[key];
            });
            try { gmSet(TYPE_TOGGLE_KEY, JSON.stringify(_typeToggles)); } catch (_) {}
        }

        const typeToggleRow = document.createElement('div');
        typeToggleRow.style.cssText = `display:flex;gap:12px;align-items:center;padding:5px 8px;background:rgba(0,0,0,0.25);border-radius:7px;margin-bottom:6px;flex-shrink:0;flex-wrap:wrap;`;

        const typeToggleDefs = [
            { key: 'svg',      label: 'SVG',    color: '#88ccff' },
            { key: 'webgl',    label: 'GLSL',   color: '#c0a0ff' },
            { key: 'canvas2d', label: 'Canvas', color: '#80e8a0' },
            { key: 'audio',    label: 'Audio',  color: '#ffb060' },
        ];

        // Stores which filter ids were enabled before a type was globally disabled
        const _typeToggleSnapshot = {};

        function _applyTypeToggles() {
            typeToggleDefs.forEach(({ key }) => {
                const on = !!_typeToggles[key];
                if (!on) {
                    // Snapshot currently-enabled ids for this type, then disable them
                    _typeToggleSnapshot[key] = customSvgCodes
                        .filter(e => (e.type || 'svg') === key && e.enabled)
                        .map(e => e.id);
                    customSvgCodes.forEach(e => { if ((e.type || 'svg') === key) e.enabled = false; });
                } else {
                    // Re-enable only the ids that were enabled before disabling
                    const snap = _typeToggleSnapshot[key];
                    if (snap && snap.length) {
                        customSvgCodes.forEach(e => {
                            if ((e.type || 'svg') === key) e.enabled = snap.includes(e.id);
                        });
                        delete _typeToggleSnapshot[key];
                    }
                    // If no snapshot (e.g. first toggle-on after fresh load), leave .enabled untouched
                }
            });
            saveCustomSvgCodes();
            regenerateSvgImmediately();
            updateCustomWebglOverlays();
            updateCustomCanvas2DOverlays();
            updateCustomAudioOverlays();
            renderList();
        }

        typeToggleDefs.forEach(({ key, label, color }) => {
            const wrap = document.createElement('label');
            wrap.style.cssText = `display:flex;align-items:center;gap:5px;cursor:pointer;user-select:none;font-size:11px;font-weight:900;color:${color};`;

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = !!_typeToggles[key];
            cb.style.cssText = `width:14px;height:14px;accent-color:${color};cursor:pointer;`;
            _typeToggleCbs[key] = cb;
            stopEventsOn(cb);
            cb.addEventListener('change', () => {
                _typeToggles[key] = cb.checked;
                try { gmSet(TYPE_TOGGLE_KEY, JSON.stringify(_typeToggles)); } catch (_) {}
                _applyTypeToggles();
            });

            const lbl = document.createElement('span');
            lbl.textContent = label;

            wrap.appendChild(cb);
            wrap.appendChild(lbl);
            typeToggleRow.appendChild(wrap);
        });

        modal.appendChild(typeToggleRow);

        // List area
        const listWrap = document.createElement('div');
        listWrap.style.cssText = `overflow-y:auto;max-height:220px;background:rgba(0,0,0,0.3);border-radius:8px;padding:6px;margin-bottom:12px;display:flex;flex-direction:column;gap:6px;flex-shrink:0;`;
        modal.appendChild(listWrap);

        let dragSrcIndex = null;

        function renderList() {
            const scrollTop = listWrap.scrollTop;
            while (listWrap.firstChild) listWrap.removeChild(listWrap.firstChild);

            const filtered = [];
            customSvgCodes.forEach((entry, i) => {
                if (_activeTypeFilter && entry.type !== _activeTypeFilter) return;
                if (_searchText) {
                    const haystack = [
                        entry.label || '',
                        Array.isArray(entry.tags) ? entry.tags.join(' ') : '',
                        entry.category || '',
                        entry.description || '',
                    ].join(' ').toLowerCase();
                    if (!haystack.includes(_searchText)) return;
                }
                filtered.push(i);
            });

            if (!customSvgCodes.length) {
                const empty = document.createElement('div');
                empty.textContent = 'No entries yet. Add one below.';
                empty.style.cssText = `color:#888;font-size:12px;padding:10px;text-align:center;`;
                listWrap.appendChild(empty);
                return;
            }
            if (!filtered.length) {
                const empty = document.createElement('div');
                empty.textContent = 'No filters match your search.';
                empty.style.cssText = `color:#888;font-size:12px;padding:10px;text-align:center;`;
                listWrap.appendChild(empty);
                return;
            }

            const domainBlocked = isCurrentDomainGlslBlacklisted();
            filtered.forEach(i => {
                const entry = customSvgCodes[i];
                const isGlslBlocked = domainBlocked && entry.type === 'webgl';
                const row = document.createElement('div');
                row.draggable = !isGlslBlocked;
                row.dataset.idx = String(i);
                row.style.cssText = `display:flex;align-items:center;gap:8px;padding:7px 10px;background:rgba(255,255,255,0.05);border-radius:8px;border:1px solid ${isGlslBlocked ? 'rgba(255,80,80,0.25)' : 'rgba(255,255,255,0.1)'};cursor:default;transition:opacity 0.15s,border-color 0.15s;${isGlslBlocked ? 'opacity:0.5;' : ''}`;
                if (isGlslBlocked) {
                    row.title = '🚫 GLSL filters are disabled on ' + (location.hostname || 'this site') + ' due to DRM restrictions. Remove this domain from the blacklist to enable.';
                }

                // Drag handle
                const handle = document.createElement('div');
                handle.textContent = '⠿';
                handle.title = 'Drag to reorder';
                handle.style.cssText = `font-size:14px;color:#666;cursor:grab;flex-shrink:0;line-height:1;padding:0 2px;`;

                // Drag events
                row.addEventListener('dragstart', (e) => {
                    dragSrcIndex = i;
                    e.dataTransfer.effectAllowed = 'move';
                    setTimeout(() => { row.style.opacity = '0.4'; }, 0);
                });
                row.addEventListener('dragend', () => {
                    row.style.opacity = '1';
                    listWrap.querySelectorAll('[data-idx]').forEach(r => {
                        r.style.borderColor = 'rgba(255,255,255,0.1)';
                        r.style.borderStyle = 'solid';
                    });
                });
                row.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragSrcIndex !== i) row.style.borderColor = '#4a9eff';
                });
                row.addEventListener('dragleave', () => {
                    row.style.borderColor = 'rgba(255,255,255,0.1)';
                });
                row.addEventListener('drop', (e) => {
                    e.preventDefault();
                    row.style.borderColor = 'rgba(255,255,255,0.1)';
                    if (dragSrcIndex === null || dragSrcIndex === i) return;
                    const moved = customSvgCodes.splice(dragSrcIndex, 1)[0];
                    customSvgCodes.splice(i, 0, moved);
                    dragSrcIndex = null;
                    saveCustomSvgCodes();
                    regenerateSvgImmediately();
                    renderList();
                });

                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.checked = !!entry.enabled;
                chk.style.cssText = `width:16px;height:16px;accent-color:#4a9eff;cursor:${isGlslBlocked ? 'not-allowed' : 'pointer'};flex-shrink:0;`;
                if (isGlslBlocked) { chk.disabled = true; chk.title = '🚫 Disabled on this site (DRM blacklist)'; }
                stopEventsOn(chk);
                chk.addEventListener('change', () => {
                    if (isGlslBlocked) { chk.checked = !!entry.enabled; return; }
                    customSvgCodes[i].enabled = chk.checked;
                    saveCustomSvgCodes();
                    regenerateSvgImmediately();
                });

                const lbl = document.createElement('div');
                lbl.style.cssText = `flex:1;font-size:12px;font-weight:700;color:#d0e8ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:flex;align-items:center;gap:5px;`;
                const lblText = document.createElement('span');
                lblText.textContent = entry.label || 'Untitled';
                lblText.style.cssText = `overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`;
                const typeBadge = document.createElement('span');
                typeBadge.textContent = entry.type === 'webgl' ? 'GLSL' : entry.type === 'canvas2d' ? '2D' : entry.type === 'audio' ? '🎙' : 'SVG';
                typeBadge.style.cssText = `flex-shrink:0;font-size:9px;font-weight:900;padding:1px 5px;border-radius:4px;${entry.type === 'webgl' ? 'background:rgba(120,80,255,0.3);color:#c0a0ff;border:1px solid rgba(120,80,255,0.5);' : entry.type === 'canvas2d' ? 'background:rgba(80,200,120,0.25);color:#80e8a0;border:1px solid rgba(80,200,120,0.5);' : entry.type === 'audio' ? 'background:rgba(255,180,50,0.25);color:#ffc850;border:1px solid rgba(255,180,50,0.5);' : 'background:rgba(74,158,255,0.15);color:#7ab8ff;border:1px solid rgba(74,158,255,0.35);'}`;
                lbl.appendChild(lblText);
                lbl.appendChild(typeBadge);

                // Hotkey badge in label
                if (entry.hotkey) {
                    const hkBadge = document.createElement('span');
                    hkBadge.textContent = entry.hotkey.toUpperCase();
                    hkBadge.title = 'Hotkey: ' + entry.hotkey.toUpperCase();
                    hkBadge.style.cssText = `flex-shrink:0;font-size:9px;font-weight:900;padding:1px 5px;border-radius:4px;background:rgba(255,200,80,0.15);color:#ffc850;border:1px solid rgba(255,200,80,0.4);font-family:monospace;`;
                    lbl.appendChild(hkBadge);
                }

                // Tag badges (up to 3, display-only)
                if (Array.isArray(entry.tags) && entry.tags.length) {
                    entry.tags.slice(0, 3).forEach(tag => {
                        const tb = document.createElement('span');
                        tb.textContent = tag;
                        tb.style.cssText = `flex-shrink:0;font-size:9px;font-weight:700;padding:1px 5px;border-radius:4px;background:rgba(255,200,80,0.1);color:#c8a040;border:1px solid rgba(255,200,80,0.25);max-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`;
                        lbl.appendChild(tb);
                    });
                }

                // Hotkey button
                const hkBtn = document.createElement('button');
                hkBtn.textContent = '⌨';
                hkBtn.title = entry.hotkey ? `Hotkey: ${entry.hotkey.toUpperCase()} (click to change/clear)` : 'Set hotkey';
                hkBtn.style.cssText = `padding:3px 8px;background:${entry.hotkey ? 'rgba(255,200,80,0.18)' : 'rgba(255,255,255,0.07)'};color:${entry.hotkey ? '#ffc850' : '#888'};border:1px solid ${entry.hotkey ? 'rgba(255,200,80,0.4)' : 'rgba(255,255,255,0.15)'};border-radius:5px;font-size:12px;cursor:pointer;`;
                stopEventsOn(hkBtn);
                hkBtn.addEventListener('click', () => {
                    // If already has hotkey, offer clear or re-assign
                    const existing2 = customSvgCodes[i].hotkey;

                    // Create inline capture overlay on the button
                    const popup = document.createElement('div');
                    popup.style.cssText = `position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);`;
                    const box = document.createElement('div');
                    box.style.cssText = `background:rgba(18,18,22,0.98);border:2px solid #ffc850;border-radius:12px;padding:20px 28px;display:flex;flex-direction:column;align-items:center;gap:12px;font-family:system-ui,sans-serif;color:#eaeaea;min-width:240px;`;
                    const title2 = document.createElement('div');
                    title2.textContent = '⌨ Set Hotkey';
                    title2.style.cssText = `font-size:14px;font-weight:900;color:#ffc850;`;
                    const sub = document.createElement('div');
                    sub.textContent = `Filter: ${entry.label || 'Untitled'}`;
                    sub.style.cssText = `font-size:11px;color:#888;`;
                    const hint = document.createElement('div');
                    hint.textContent = 'Press any key to assign…';
                    hint.style.cssText = `font-size:13px;color:#ccc;text-align:center;`;
                    const clearBtn2 = document.createElement('button');
                    clearBtn2.textContent = existing2 ? `Clear (${existing2.toUpperCase()})` : 'Cancel';
                    clearBtn2.style.cssText = `padding:6px 16px;background:rgba(255,80,80,0.15);color:#ff8080;border:1px solid rgba(255,80,80,0.4);border-radius:7px;font-size:12px;cursor:pointer;`;
                    box.appendChild(title2); box.appendChild(sub); box.appendChild(hint); box.appendChild(clearBtn2);
                    popup.appendChild(box);
                    document.body.appendChild(popup);

                    const onKey2 = (e2) => {
                        e2.preventDefault(); e2.stopPropagation();
                        const key = e2.key;
                        // Ignore modifier-only keys
                        if (['Control','Alt','Shift','Meta','CapsLock','Tab','Escape'].includes(key)) {
                            if (key === 'Escape') { cleanup(); }
                            return;
                        }
                        customSvgCodes[i].hotkey = key.toLowerCase();
                        saveCustomSvgCodes();
                        cleanup();
                        renderList();
                    };
                    const cleanup = () => {
                        document.removeEventListener('keydown', onKey2, true);
                        popup.remove();
                    };
                    clearBtn2.addEventListener('click', () => {
                        customSvgCodes[i].hotkey = '';
                        saveCustomSvgCodes();
                        cleanup();
                        renderList();
                    });
                    popup.addEventListener('click', (e2) => { if (e2.target === popup) cleanup(); });
                    document.addEventListener('keydown', onKey2, true);
                });

                const editBtn = document.createElement('button');
                editBtn.textContent = '✏';
                editBtn.title = 'Edit';
                editBtn.style.cssText = `padding:3px 8px;background:rgba(100,180,255,0.18);color:#a0d4ff;border:1px solid rgba(100,180,255,0.4);border-radius:5px;font-size:12px;cursor:pointer;`;
                stopEventsOn(editBtn);
                editBtn.addEventListener('click', () => renderEditArea(i));

                const delBtn = document.createElement('button');
                delBtn.textContent = '🗑';
                delBtn.title = 'Delete';
                delBtn.style.cssText = `padding:3px 8px;background:rgba(255,80,80,0.15);color:#ff8080;border:1px solid rgba(255,80,80,0.4);border-radius:5px;font-size:12px;cursor:pointer;`;
                stopEventsOn(delBtn);
                delBtn.addEventListener('click', () => {
                    customSvgCodes.splice(i, 1);
                    saveCustomSvgCodes();
                    regenerateSvgImmediately();
                    renderList();
                    renderEditArea();
                });

                row.appendChild(handle); row.appendChild(chk); row.appendChild(lbl); row.appendChild(hkBtn); row.appendChild(editBtn); row.appendChild(delBtn);
                listWrap.appendChild(row);
            });
            listWrap.scrollTop = scrollTop;
        }

        // Allow dropping onto the list container itself (drop at end)
        listWrap.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
        listWrap.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragSrcIndex === null) return;
            // Only fires if dropped on listWrap background (not a row) → move to end
            const moved = customSvgCodes.splice(dragSrcIndex, 1)[0];
            customSvgCodes.push(moved);
            dragSrcIndex = null;
            saveCustomSvgCodes();
            regenerateSvgImmediately();
            renderList();
        });

        // Edit / Add form
        const editArea = document.createElement('div');
        editArea.style.cssText = `display:flex;flex-direction:column;gap:8px;flex:1 1 auto;min-height:0;max-height:calc(85vh - 330px);overflow-y:auto;overflow-x:hidden;padding-right:4px;scrollbar-width:thin;`;
        modal.appendChild(editArea);

        function renderEditArea(idx) {
            const editing = (idx !== undefined && idx >= 0);
            while (editArea.firstChild) editArea.removeChild(editArea.firstChild);

            const currentType = editing ? (customSvgCodes[idx].type || 'svg') : 'svg';

            const formTitle = document.createElement('div');
            formTitle.textContent = editing ? `✏ Edit: ${customSvgCodes[idx].label}` : '➕ Add new Custom Filter';
            formTitle.style.cssText = `font-size:12px;font-weight:900;color:#4a9eff;`;
            editArea.appendChild(formTitle);

            // Row: Label + Type Dropdown
            const topRow = document.createElement('div');
            topRow.style.cssText = `display:flex;gap:8px;align-items:center;`;

            const labelInput = document.createElement('input');
            labelInput.type = 'text';
            labelInput.placeholder = 'Label (e.g. "Sobel Sketch")';
            labelInput.value = editing ? (customSvgCodes[idx].label || '') : '';
            labelInput.style.cssText = `flex:1;background:rgba(0,0,0,0.5);border:1px solid rgba(255,255,255,0.2);border-radius:7px;padding:7px 10px;color:#fff;font-size:12px;outline:none;box-sizing:border-box;`;
            stopEventsOn(labelInput);

            const typeSelect = document.createElement('select');
            typeSelect.style.cssText = `background:rgba(0,0,0,0.7);border:1px solid rgba(100,180,255,0.5);border-radius:7px;padding:6px 10px;color:#a0d4ff;font-size:12px;font-weight:700;outline:none;cursor:pointer;flex-shrink:0;`;
            stopEventsOn(typeSelect);
            [['svg', '⬡ SVG'], ['webgl', '⬡ WebGL/GLSL'], ['canvas2d', '⬡ Canvas 2D'], ['audio', '🎙 Audio/Speech']].forEach(([val, lbl]) => {
                const opt = document.createElement('option');
                opt.value = val; opt.textContent = lbl;
                if (val === currentType) opt.selected = true;
                typeSelect.appendChild(opt);
            });

            topRow.appendChild(labelInput);
            topRow.appendChild(typeSelect);
            editArea.appendChild(topRow);

            // Blend Mode row (between Name/Type and Code)
            const blendRow = document.createElement('div');
            blendRow.style.cssText = `display:flex;gap:8px;align-items:center;`;

            const blendLabel = document.createElement('span');
            blendLabel.textContent = 'Blend Mode:';
            blendLabel.style.cssText = `font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;`;

            const blendSelect = document.createElement('select');
            blendSelect.style.cssText = `flex:1;background:rgba(0,0,0,0.7);border:1px solid rgba(255,255,255,0.2);border-radius:7px;padding:5px 8px;color:#d0e8ff;font-size:12px;outline:none;cursor:pointer;`;
            stopEventsOn(blendSelect);
            const blendModes = [
                ['normal',      'Normal'],
                // Darken group
                ['darken',      'Darken'],
                ['multiply',    'Multiply'],
                ['color-burn',  'Color Burn'],
                // Lighten group
                ['lighten',     'Lighten'],
                ['screen',      'Screen'],
                ['color-dodge', 'Color Dodge'],
                // Contrast group
                ['overlay',     'Overlay'],
                ['soft-light',  'Soft Light'],
                ['hard-light',  'Hard Light'],
                // Inversion group
                ['difference',  'Difference'],
                ['exclusion',   'Exclusion'],
                // Component group
                ['hue',         'Hue'],
                ['saturation',  'Saturation'],
                ['color',       'Color'],
                ['luminosity',  'Luminosity'],
            ];
            const currentBlend = editing ? (customSvgCodes[idx].blendMode || 'normal') : 'normal';
            blendModes.forEach(([val, lbl]) => {
                const opt = document.createElement('option');
                opt.value = val; opt.textContent = lbl;
                if (val === currentBlend) opt.selected = true;
                blendSelect.appendChild(opt);
            });

            const blendNote = document.createElement('span');
            blendNote.style.cssText = `font-size:10px;color:#666;white-space:nowrap;flex-shrink:0;`;
            const _updateBlendNote = (type) => {
                blendNote.textContent = '';
                blendSelect.disabled = false;
                blendSelect.style.opacity = '1';
            };
            _updateBlendNote(currentType);
            typeSelect.addEventListener('change', () => _updateBlendNote(typeSelect.value));

            blendRow.appendChild(blendLabel);
            blendRow.appendChild(blendSelect);
            blendRow.appendChild(blendNote);
            editArea.appendChild(blendRow);

            // Tags + Category row
            const metaRow = document.createElement('div');
            metaRow.style.cssText = `display:flex;gap:8px;align-items:center;`;

            const tagsInput = document.createElement('input');
            tagsInput.type = 'text';
            tagsInput.placeholder = 'Tags (comma-separated, e.g. sharpen, edge, color)';
            tagsInput.value = editing ? ((customSvgCodes[idx].tags || []).join(', ')) : '';
            tagsInput.style.cssText = `flex:1;background:rgba(0,0,0,0.5);border:1px solid rgba(255,200,80,0.25);border-radius:7px;padding:6px 10px;color:#ffd;font-size:11px;outline:none;box-sizing:border-box;`;
            tagsInput.title = 'Tags help you filter and search filters quickly';

            const categoryInput = document.createElement('input');
            categoryInput.type = 'text';
            categoryInput.placeholder = 'Category';
            categoryInput.value = editing ? (customSvgCodes[idx].category || '') : '';
            categoryInput.style.cssText = `width:110px;flex-shrink:0;background:rgba(0,0,0,0.5);border:1px solid rgba(180,180,255,0.25);border-radius:7px;padding:6px 10px;color:#ccccff;font-size:11px;outline:none;box-sizing:border-box;`;

            metaRow.appendChild(tagsInput);
            metaRow.appendChild(categoryInput);
            editArea.appendChild(metaRow);

            const svgPlaceholder = 'SVG Filter-Primitive Code, e.g.:\n<feConvolveMatrix kernelMatrix="0 -1 0 -1 5 -1 0 -1 0"/>';
            const glslPlaceholder = `GLSL Fragment Shader (WebGL2 / GLSL300).\nAvailable uniforms:\n  uniform sampler2D u_video;  // video frame\n  uniform vec2 u_res;          // canvas resolution (px)\n  in vec2 v_uv;                // UV coords 0..1\n  out vec4 fragColor;\n\n// Option A — full shader:\nvoid main(){\n    fragColor = texture(u_video, v_uv);\n}\n\n// Option B — helper function only (main is auto-generated):\nvec3 myEffect(sampler2D tex, vec2 uv, vec2 res) {\n    return texture(tex, uv).rgb;\n}`;
            const canvas2dPlaceholder = `// Canvas 2D effect\n// Available variables: ctx, canvas, video, width, height, frame (ms), u_mouse ({x,y}), u_zoom\n\n// Example: watch timer (bottom right)\nif (!canvas._watchStart) canvas._watchStart = Date.now();\nconst elapsed = Math.floor((Date.now() - canvas._watchStart) / 1000);\nconst h = Math.floor(elapsed / 3600);\nconst m = Math.floor((elapsed % 3600) / 60);\nconst s = elapsed % 60;\nconst pad = n => String(n).padStart(2, '0');\nconst label = h > 0 ? \`\${pad(h)}:\${pad(m)}:\${pad(s)}\` : \`\${pad(m)}:\${pad(s)}\`;\nconst fs = Math.round(height * 0.038);\nctx.font = \`900 \${fs}px monospace\`;\nconst text = '👁 ' + label;\nconst tw = ctx.measureText(text).width;\nconst px = width - tw - fs * 0.6;\nconst py = height - fs * 0.6;\nctx.fillStyle = 'rgba(0,0,0,0.55)';\nconst rp = fs * 0.3;\nctx.beginPath();\nctx.roundRect(px - rp, py - fs - rp, tw + rp*2, fs + rp*2, rp);\nctx.fill();\nctx.fillStyle = '#fff';\nctx.fillText(text, px, py);`;
            const audioPlaceholder = `// Audio/Speech overlay — Web Speech API, kein API Key nötig\n// Variablen: ctx, canvas, video, width, height, frame, u_mouse, u_zoom\n// @param FONT_SIZE 0.022 0.01 0.06 "Font Size"\n// @paramselect LANG "de-DE" "Language" de-DE:Deutsch,en-US:English,fr-FR:Français\n\nif (!window._gvfSpeech) window._gvfSpeech = { rec:null, lines:[], interim:'', running:false, error:null };\nconst sp = window._gvfSpeech;\nconst SR = window.SpeechRecognition || window.webkitSpeechRecognition;\nif (!sp.running && SR && sp.error !== 'Mic blocked') {\n    const r = new SR(); r.lang=LANG; r.continuous=true; r.interimResults=true;\n    r.onresult = e => { let s=''; for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal){sp.lines.push(e.results[i][0].transcript.trim());if(sp.lines.length>3)sp.lines.shift();sp.interim='';}else s+=e.results[i][0].transcript;} sp.interim=s; };\n    r.onerror = e => { if(e.error==='not-allowed'){sp.error='Mic blocked';sp.running=false;}else sp.error=e.error; };\n    r.onend = () => { sp.running=false; setTimeout(()=>{if(sp.error!=='Mic blocked')sp.running&&r.start();},100); };\n    r.start(); sp.rec=r; sp.running=true; sp.error=null;\n}\nconst fs = Math.round(height * FONT_SIZE);\nconst lines = [...sp.lines, sp.interim].filter(Boolean);\nif (!lines.length) return;\nctx.font = \`600 \${fs}px sans-serif\`;\nconst maxW = Math.max(...lines.map(l=>ctx.measureText(l).width));\nconst pad=fs*0.5, lh=fs*1.4, bx=width/2-maxW/2-pad, by=height*0.85-lines.length*lh;\nctx.fillStyle='rgba(0,0,0,0.7)'; ctx.beginPath(); ctx.roundRect(bx,by,maxW+pad*2,lines.length*lh+pad,8); ctx.fill();\nlines.forEach((l,i)=>{ctx.fillStyle=i===lines.length-1&&sp.interim?'rgba(255,255,180,0.9)':'#fff';ctx.fillText(l,bx+pad,by+pad+fs+i*lh);});`;
            const getPlaceholder = t => t === 'webgl' ? glslPlaceholder : t === 'canvas2d' ? canvas2dPlaceholder : t === 'audio' ? audioPlaceholder : svgPlaceholder;

            const codeInput = document.createElement('textarea');
            codeInput.placeholder = getPlaceholder(currentType);
            codeInput.value = editing ? (customSvgCodes[idx].code || '') : '';
            codeInput.style.cssText = `width:100%;height:120px;background:rgba(0,0,0,0.5);border:1px solid rgba(255,255,255,0.2);border-radius:7px;padding:8px 10px;color:#d0ffb0;font-size:11px;font-family:monospace;outline:none;resize:vertical;box-sizing:border-box;`;
            stopEventsOn(codeInput);
            editArea.appendChild(codeInput);

            typeSelect.addEventListener('change', () => {
                codeInput.placeholder = getPlaceholder(typeSelect.value);
                rebuildUniformSliders();
            });

            // Live uniform slider preview — shown below blend mode, updates on code change
            const uniformPreview = document.createElement('div');
            uniformPreview.style.cssText = `display:flex;flex-direction:column;gap:4px;max-height:260px;overflow-y:auto;overflow-x:hidden;padding-right:4px;border:1px solid rgba(160,112,255,0.12);border-radius:8px;padding-top:4px;padding-bottom:4px;scrollbar-width:thin;`;
            editArea.appendChild(uniformPreview);

            // Temp uniforms store for edit-form sliders (uses existing entry.uniforms/params if editing)
            const editUniforms = (() => {
                if (!editing) return {};
                const entry = customSvgCodes[idx];
                if (entry.type === 'canvas2d' || entry.type === 'audio') {
                    // Merge annotation defaults + saved params
                    const pdefs = parseParamDefs(entry.code || '');
                    const merged = {};
                    pdefs.forEach(d => { merged[d.name] = d.def; });
                    Object.assign(merged, entry.params || {});
                    return merged;
                }
                return { ...(entry.uniforms || {}) };
            })();
            // For new (non-editing) entries: hold a reference to a live preview entry
            let _previewEntry = null;

            function _getOrCreatePreviewEntry() {
                if (editing) return customSvgCodes[idx] || null;
                // Find existing preview entry by sentinel id
                if (_previewEntry && customSvgCodes.includes(_previewEntry)) return _previewEntry;
                // Create a temporary invisible entry for live preview
                _previewEntry = {
                    id: '__preview__',
                    label: labelInput.value.trim() || 'Preview',
                    code: codeInput.value,
                    type: typeSelect.value,
                    enabled: true,
                    uniforms: { ...editUniforms }
                };
                customSvgCodes.push(_previewEntry);
                return _previewEntry;
            }

            // Clean up preview entry when edit form closes or saves
            function _removePreviewEntry() {
                if (_previewEntry) {
                    const i = customSvgCodes.indexOf(_previewEntry);
                    if (i !== -1) customSvgCodes.splice(i, 1);
                    _previewEntry = null;
                }
            }

            function rebuildUniformSliders() {
                while (uniformPreview.firstChild) uniformPreview.removeChild(uniformPreview.firstChild);
                if (typeSelect.value !== 'webgl' && typeSelect.value !== 'canvas2d' && typeSelect.value !== 'audio') return;
                const isCanvas2d = typeSelect.value === 'canvas2d' || typeSelect.value === 'audio';
                const udefs = isCanvas2d ? parseParamDefs(codeInput.value) : parseUniformDefs(codeInput.value);
                if (!udefs.length) return;
                const header = document.createElement('div');
                header.textContent = isCanvas2d ? 'Parameters' : 'Shader Parameters';
                header.style.cssText = `font-size:10px;color:${isCanvas2d ? '#80e8a0' : '#a070ff'};font-weight:900;margin-top:2px;`;
                uniformPreview.appendChild(header);
                let currentSliderGroup = '';
                const splitSliderGroupLabel = (label) => {
                    const raw = String(label || '').trim();
                    const parts = raw.split('/').map(p => p.trim()).filter(Boolean);
                    if (parts.length >= 2) return { group: parts[0], label: parts.slice(1).join(' / ') };
                    return { group: '', label: raw };
                };
                const addSliderGroupHeader = (groupName) => {
                    if (!groupName || groupName === currentSliderGroup) return;
                    currentSliderGroup = groupName;
                    const gh = document.createElement('div');
                    gh.textContent = groupName;
                    gh.style.cssText = `margin-top:8px;margin-bottom:2px;padding:3px 6px;border-radius:6px;background:rgba(160,112,255,0.12);border:1px solid rgba(160,112,255,0.22);font-size:10px;color:${isCanvas2d ? '#80e8a0' : '#b78cff'};font-weight:900;text-transform:uppercase;letter-spacing:.04em;`;
                    uniformPreview.appendChild(gh);
                };

                udefs.forEach(d => {
                    if (editUniforms[d.name] === undefined) editUniforms[d.name] = d.def;
                    const glabel = splitSliderGroupLabel(d.label);
                    addSliderGroupHeader(glabel.group);
                    const row2 = document.createElement('div');
                    row2.style.cssText = `display:flex;align-items:center;gap:8px;${glabel.group ? 'padding-left:8px;' : ''}`;
                    const lbl2 = document.createElement('span');
                    lbl2.textContent = glabel.label || d.name;
                    lbl2.title = d.label || d.name;
                    lbl2.style.cssText = `font-size:10px;color:${isCanvas2d ? '#80e8a0' : '#c0a0ff'};min-width:110px;flex-shrink:0;`;
                    row2.appendChild(lbl2);

                    const onChanged = (val, persist) => {
                        editUniforms[d.name] = val;
                        const target = _getOrCreatePreviewEntry();
                        if (target) {
                            if (isCanvas2d) {
                                if (!target.params) target.params = {};
                                target.params[d.name] = val;
                                target.code = codeInput.value;
                                target.type = typeSelect.value;
                                // Recompile with updated params before any save/reload
                                if (typeSelect.value === 'audio') {
                                    CustomAudioOverlayManager.recompile(target.id);
                                    updateCustomAudioOverlays();
                                } else {
                                    CustomCanvas2DOverlayManager.recompile(target.id);
                                    updateCustomCanvas2DOverlays();
                                }
                                // Save after recompile — loadCustomSvgCodes will reload but
                                // update() will re-detect paramSig change and recompile again
                                if (persist && editing) saveCustomSvgCodes();
                            } else {
                                if (!target.uniforms) target.uniforms = {};
                                target.uniforms[d.name] = val;
                                target.code = codeInput.value;
                                target.type = typeSelect.value;
                                updateCustomWebglOverlays();
                                if (persist && editing) saveCustomSvgCodes();
                            }
                        }
                    };

                    const isBoolToggle = (d.kind !== 'select') &&
                        Number(d.min) === 0 && Number(d.max) === 1 &&
                        (Number(d.def) === 0 || Number(d.def) === 1) &&
                        /(?:^|[_\s\-/])(enable|enabled|toggle|debug|use|active)(?:$|[_\s\-/])/i.test((d.name || '') + ' ' + (d.label || ''));

                    if (d.kind === 'select') {
                        // Dropdown control
                        const sel2 = document.createElement('select');
                        sel2.style.cssText = `flex:1;background:rgba(0,0,0,0.7);border:1px solid rgba(120,80,255,0.4);border-radius:6px;padding:3px 6px;color:#d0e8ff;font-size:11px;outline:none;cursor:pointer;`;
                        stopEventsOn(sel2);
                        d.options.forEach(opt => {
                            const o = document.createElement('option');
                            o.value = opt.value;
                            o.textContent = opt.label;
                            if (opt.value === editUniforms[d.name]) o.selected = true;
                            sel2.appendChild(o);
                        });
                        sel2.addEventListener('change', () => {
                            const raw = sel2.value;
                            const parsed = parseFloat(raw);
                            onChanged(isNaN(parsed) ? raw : parsed, true);
                        });
                        row2.appendChild(sel2);
                    } else if (isBoolToggle) {
                        // Checkbox control for float-based boolean uniforms (0.0 / 1.0).
                        const boolWrap = document.createElement('label');
                        boolWrap.style.cssText = `display:flex;align-items:center;gap:7px;flex:1;color:#d0e8ff;font-size:11px;cursor:pointer;user-select:none;`;
                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.checked = Number(editUniforms[d.name]) >= 0.5;
                        cb.style.cssText = `width:15px;height:15px;accent-color:#a070ff;cursor:pointer;`;
                        const stateText = document.createElement('span');
                        stateText.textContent = cb.checked ? 'On' : 'Off';
                        stateText.style.cssText = `font-size:10px;color:#fff;font-family:monospace;min-width:24px;`;
                        stopEventsOn(cb);
                        stopEventsOn(boolWrap);
                        cb.addEventListener('change', () => {
                            const v = cb.checked ? 1.0 : 0.0;
                            stateText.textContent = cb.checked ? 'On' : 'Off';
                            onChanged(v, true);
                        });
                        boolWrap.appendChild(cb);
                        boolWrap.appendChild(stateText);
                        row2.appendChild(boolWrap);
                    } else {
                        // Slider control
                        const val2 = document.createElement('span');
                        val2.textContent = Number(editUniforms[d.name]).toFixed(2);
                        val2.style.cssText = `font-size:10px;color:#fff;font-family:monospace;min-width:34px;text-align:right;flex-shrink:0;`;
                        const sl = document.createElement('input');
                        sl.type = 'range'; sl.min = d.min; sl.max = d.max;
                        sl.step = (d.max - d.min) / 200;
                        sl.value = editUniforms[d.name];
                        sl.style.cssText = `flex:1;accent-color:#a070ff;cursor:pointer;`;
                        stopEventsOn(sl);
                        // 'input' = live render, no save
                        sl.addEventListener('input', () => {
                            val2.textContent = Number(parseFloat(sl.value)).toFixed(2);
                            onChanged(parseFloat(sl.value), false);
                        });
                        // 'change' = fired on mouseup → persist
                        sl.addEventListener('change', () => {
                            onChanged(parseFloat(sl.value), true);
                        });
                        row2.appendChild(sl);
                        row2.appendChild(val2);
                    }

                    uniformPreview.appendChild(row2);
                });
            }

            // Rebuild sliders when code changes (debounced)
            let _rebuildTimer = null;
            codeInput.addEventListener('input', () => {
                clearTimeout(_rebuildTimer);
                _rebuildTimer = setTimeout(rebuildUniformSliders, 400);
            });
            rebuildUniformSliders();

            const errMsg = document.createElement('div');
            errMsg.style.cssText = `font-size:11px;color:#ff7070;min-height:14px;`;
            editArea.appendChild(errMsg);

            const btnRow = document.createElement('div');
            btnRow.style.cssText = `display:flex;gap:8px;justify-content:flex-end;`;

            if (editing) {
                const cancelBtn = document.createElement('button');
                cancelBtn.textContent = 'Cancel';
                cancelBtn.style.cssText = `padding:7px 14px;background:rgba(255,255,255,0.1);color:#ccc;border:1px solid rgba(255,255,255,0.2);border-radius:7px;font-size:12px;cursor:pointer;`;
                stopEventsOn(cancelBtn);
                cancelBtn.addEventListener('click', () => { _removePreviewEntry(); renderEditArea(); });
                btnRow.appendChild(cancelBtn);
            }

            const saveBtn = document.createElement('button');
            saveBtn.textContent = editing ? '💾 Save' : '➕ Add';
            saveBtn.style.cssText = `padding:7px 16px;background:#2a6fdb;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:900;cursor:pointer;`;
            stopEventsOn(saveBtn);
            saveBtn.addEventListener('click', () => {
                const label = labelInput.value.trim() || 'Untitled';
                const code = codeInput.value.trim();
                const type = typeSelect.value;
                if (!code) { errMsg.textContent = 'Code must not be empty.'; return; }

                if (type === 'svg') {
                    const parsed = parseCustomSvgCode(code);
                    if (!parsed) { errMsg.textContent = '❌ Invalid SVG code — parse error.'; return; }
                } else if (type === 'canvas2d' || type === 'audio') {
                    try {
                        // Build params from editUniforms merged with annotation defaults
                        const pdefs = parseParamDefs(code);
                        const mergedParams = {};
                        pdefs.forEach(d => { mergedParams[d.name] = d.def; });
                        Object.assign(mergedParams, editUniforms);
                        const tempEntry = { code, params: mergedParams };
                        const prefix = buildParamPrefix(tempEntry);
                        const mgr = type === 'audio' ? CustomAudioOverlayManager : CustomCanvas2DOverlayManager;
                        const testFn = mgr._compileUserFn
                            ? mgr._compileUserFn(prefix + code)
                            : new Function(...GVF_USER_FN_ARGS, gvfPrepareUserCode(prefix + code));
                        if (!testFn) throw new Error('Compilation failed');
                    } catch (e) {
                        errMsg.textContent = '❌ ' + (type === 'audio' ? 'Audio' : 'Canvas 2D') + ' error: ' + e.message; return;
                    }
                } else {
                    // WebGL: try-compile for immediate feedback
                    errMsg.textContent = '⏳ Validating shader…';
                    const glslErr = validateGlslCode(code);
                    if (glslErr) { errMsg.textContent = '❌ GLSL error: ' + glslErr.split('\n').slice(0,3).join(' | '); return; }
                }

                errMsg.textContent = '';
                const blendMode = blendSelect.value || 'normal';

                // For canvas2d/audio: always merge annotation defaults + editUniforms so params are never empty
                const finalParams = (() => {
                    if (type !== 'canvas2d' && type !== 'audio') return null;
                    const pdefs = parseParamDefs(code);
                    const merged = {};
                    pdefs.forEach(d => { merged[d.name] = d.def; });
                    Object.assign(merged, editUniforms);
                    return merged;
                })();

                if (editing) {
                    customSvgCodes[idx].label = label;
                    customSvgCodes[idx].code = code;
                    customSvgCodes[idx].type = type;
                    customSvgCodes[idx].blendMode = blendMode;
                    customSvgCodes[idx].tags = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
                    customSvgCodes[idx].category = categoryInput.value.trim();
                    if (type === 'webgl') customSvgCodes[idx].uniforms = { ...editUniforms };
                    if (type === 'canvas2d' || type === 'audio') customSvgCodes[idx].params = finalParams;
                } else {
                    _removePreviewEntry();
                    const newEntry = { id: 'csvg_' + Date.now(), label, code, type, blendMode, enabled: true };
                    newEntry.tags = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
                    newEntry.category = categoryInput.value.trim();
                    if (type === 'webgl' && Object.keys(editUniforms).length) newEntry.uniforms = { ...editUniforms };
                    if (type === 'canvas2d' || type === 'audio') newEntry.params = finalParams;
                    customSvgCodes.push(newEntry);
                }
                saveCustomSvgCodes();
                regenerateSvgImmediately();
                updateCustomWebglOverlays();
                updateCustomCanvas2DOverlays();
                updateCustomAudioOverlays();
                renderList();
                renderEditArea();
            });
            btnRow.appendChild(saveBtn);
            editArea.appendChild(btnRow);
        }

        // ── Blacklist Manager Panel ────────────────────────────────────────────
        const blPanel = document.createElement('div');
        blPanel.style.cssText = `display:none;flex-direction:column;gap:8px;margin-top:8px;padding:12px;background:rgba(255,80,80,0.07);border:1px solid rgba(255,80,80,0.3);border-radius:10px;flex-shrink:0;`;
        modal.appendChild(blPanel);

        function renderBlacklistPanel() {
            while (blPanel.firstChild) blPanel.removeChild(blPanel.firstChild);

            const blTitle = document.createElement('div');
            blTitle.textContent = '🚫 GLSL Domain Blacklist';
            blTitle.style.cssText = `font-size:12px;font-weight:900;color:#ff9090;`;
            blPanel.appendChild(blTitle);

            const blDesc = document.createElement('div');
            blDesc.textContent = 'GLSL filters are silently disabled on these domains (e.g. DRM-protected sites). One hostname per line. Subdomains are matched automatically.';
            blDesc.style.cssText = `font-size:10px;color:#888;line-height:1.4;`;
            blPanel.appendChild(blDesc);

            const blTextarea = document.createElement('textarea');
            blTextarea.value = _glslBlacklist.join('\n');
            blTextarea.placeholder = 'e.g.\nwww.netflix.com\ndisney.plus.com';
            blTextarea.spellcheck = false;
            blTextarea.style.cssText = `width:100%;min-height:80px;background:rgba(0,0,0,0.5);border:1px solid rgba(255,80,80,0.35);border-radius:7px;padding:8px 10px;color:#fff;font-size:11px;font-family:monospace;outline:none;resize:vertical;box-sizing:border-box;`;
            stopEventsOn(blTextarea);
            blPanel.appendChild(blTextarea);

            // Add current site button
            const blRow = document.createElement('div');
            blRow.style.cssText = `display:flex;gap:8px;align-items:center;`;

            const addCurrentBtn = document.createElement('button');
            const currentHost = (location.hostname || '').toLowerCase();
            const alreadyListed = _glslBlacklist.includes(currentHost);
            addCurrentBtn.textContent = alreadyListed ? `✓ ${currentHost} already listed` : `➕ Add current site (${currentHost})`;
            addCurrentBtn.disabled = alreadyListed;
            addCurrentBtn.style.cssText = `flex:1;padding:6px 10px;background:${alreadyListed ? 'rgba(80,200,80,0.1)' : 'rgba(255,80,80,0.15)'};color:${alreadyListed ? '#80e080' : '#ff9090'};border:1px solid ${alreadyListed ? 'rgba(80,200,80,0.3)' : 'rgba(255,80,80,0.4)'};border-radius:7px;font-size:11px;font-weight:700;cursor:${alreadyListed ? 'default' : 'pointer'};`;
            stopEventsOn(addCurrentBtn);
            addCurrentBtn.addEventListener('click', () => {
                if (!alreadyListed && currentHost) {
                    const lines = blTextarea.value.split('\n').map(s => s.trim().toLowerCase()).filter(Boolean);
                    if (!lines.includes(currentHost)) lines.push(currentHost);
                    blTextarea.value = lines.join('\n');
                }
            });

            const saveBlBtn = document.createElement('button');
            saveBlBtn.textContent = '💾 Save';
            saveBlBtn.style.cssText = `padding:6px 14px;background:rgba(100,180,255,0.18);color:#a0d4ff;border:1px solid rgba(100,180,255,0.4);border-radius:7px;font-size:11px;font-weight:700;cursor:pointer;`;
            stopEventsOn(saveBlBtn);
            saveBlBtn.addEventListener('click', () => {
                _glslBlacklist = blTextarea.value.split('\n').map(s => s.trim().toLowerCase()).filter(Boolean);
                saveGlslBlacklist();
                blacklistBanner.style.display = isCurrentDomainGlslBlacklisted() ? 'flex' : 'none';
                renderList();
                renderBlacklistPanel();
                updateCustomWebglOverlays();
                saveBlBtn.textContent = '✓ Saved!';
                setTimeout(() => { saveBlBtn.textContent = '💾 Save'; }, 1500);
            });

            blRow.appendChild(addCurrentBtn);
            blRow.appendChild(saveBlBtn);
            blPanel.appendChild(blRow);
        }

        renderBlacklistPanel();

        // ── Blacklist toggle button in header ─────────────────────────────────
        const blToggleBtn = document.createElement('button');
        blToggleBtn.textContent = '🚫';
        blToggleBtn.title = 'Manage GLSL domain blacklist';
        blToggleBtn.style.cssText = `padding:4px 10px;background:${isCurrentDomainGlslBlacklisted() ? 'rgba(255,80,80,0.25)' : 'rgba(255,255,255,0.07)'};color:${isCurrentDomainGlslBlacklisted() ? '#ff9090' : '#888'};border:1px solid ${isCurrentDomainGlslBlacklisted() ? 'rgba(255,80,80,0.5)' : 'rgba(255,255,255,0.15)'};border-radius:6px;font-size:14px;cursor:pointer;`;
        blToggleBtn.addEventListener('click', () => {
            const open = blPanel.style.display === 'none' || blPanel.style.display === '';
            blPanel.style.display = open ? 'flex' : 'none';
            blToggleBtn.style.background = open ? 'rgba(255,80,80,0.25)' : (isCurrentDomainGlslBlacklisted() ? 'rgba(255,80,80,0.25)' : 'rgba(255,255,255,0.07)');
        });
        hbtns.insertBefore(blToggleBtn, libBtn);

        renderList();
        renderEditArea();
        makeFloatingManagerDraggable(modal, hdr, 'gvf_custom_svg_modal_pos');
        // Expose renderList so the sync handler can refresh the modal live
        modal._gvfRenderList = renderList;
        const _fsEl = getFsEl();
        (_fsEl || document.body || document.documentElement).appendChild(modal);
        // restore the saved position (after appending: clamping needs the real size)
        applyManagerPosition(modal, 'gvf_custom_svg_modal_pos');
    }

    // -------------------------
    // Bulk-update guard
    // -------------------------
    let _inSync = false;
    let _suspendSync = false;

    // Debug/Load settings from storage
    logs = !!gmGet(K.LOGS, true);
    debug = !!gmGet(K.DEBUG, false); // Default false

    // -------------------------
    // User Profile Management
    // -------------------------
    let userProfiles = [];
    let activeUserProfile = null;
    let _lastProfileStorageRev = 0;
    let _lastProfileStorageActiveId = '';
    let _applyingRemoteProfileSync = false;
    let _isApplyingUserProfileSettings = false;
    let _isSwitchingUserProfile = false;
    let _suppressValueSyncUntil = 0;

    function suppressValueSync(ms = 250) {
        const until = Date.now() + Math.max(0, Number(ms) || 0);
        if (until > _suppressValueSyncUntil) _suppressValueSyncUntil = until;
    }

    function isValueSyncSuppressed() {
        return Date.now() < _suppressValueSyncUntil;
    }

    // -------------------------
    // LUT Profile Management
    // -------------------------
    let lutProfiles = [];
    let lutGroups = [];

    // Active LUT selection is stored as a composite key so duplicate names are allowed across groups.
    // Key format: "<group>||<name>" (group may be empty for ungrouped, e.g. "||Warm").
    let activeLutProfileKey = String(gmGet(K.LUT_ACTIVE_PROFILE, 'none') || 'none');
    let activeLutMatrix4x5 = null; // Array[20] or null

    function _lutNormGroup(g) {
        const s = (g === undefined || g === null) ? '' : String(g);
        return s.trim();
    }
    function _lutNormName(n) { return String(n || '').trim(); }
    function lutMakeKey(name, group) {
        const nm = _lutNormName(name);
        const gr = _lutNormGroup(group);
        if (!nm) return 'none';
        return `${gr}||${nm}`;
    }
    function lutParseKey(key) {
        const k = String(key || '').trim();
        if (!k || k === 'none') return { group: '', name: 'none', key: 'none' };
        const i = k.indexOf('||');
        if (i >= 0) {
            const g = k.slice(0, i);
            const n = k.slice(i + 2);
            return { group: _lutNormGroup(g), name: _lutNormName(n), key: `${_lutNormGroup(g)}||${_lutNormName(n)}` };
        }
        // Back-compat: old storage used only the name.
        return { group: '', name: _lutNormName(k), key: `||${_lutNormName(k)}` };
    }
    function lutKeyFromProfile(p) {
        const n = _lutNormName(p && p.name);
        const g = _lutNormGroup(p && p.group);
        return lutMakeKey(n, g);
    }

    let lutSelectEl = null;
    let refreshLutDropdownFn = null;

    // Default user profile
    const DEFAULT_USER_PROFILE = {
        id: 'default',
        name: 'Default',
        createdAt: Date.now(),
        settings: {
            enabled: true,
            darkMoody: true,
            tealOrange: false,
            vibrantSat: false,
            sl: 1.0,
            sr: 0.5,
            bl: 1.2,
            wl: 0.2,
            dn: 0.0,
            edge: 0.1,
            hdr: 0.0,
            profile: 'user',
            renderMode: 'svg',
            lutProfile: 'none',
            autoOn: true,
            autoStrength: 0.65,
            autoLockWB: true,
            u_contrast: 0,
            u_black: 0,
            u_white: 0,
            u_highlights: 0,
            u_shadows: 0,
            u_sat: 0,
            u_vib: 0,
            u_sharp: 0,
            u_gamma: 0,
            u_grain: 0,
            u_hue: 0,
            u_r_gain: 128,
            u_g_gain: 128,
            u_b_gain: 128,
            cbFilter: 'none'
        }
    };

    // Firefox-specific default profile
    const DEFAULT_USER_PROFILE_FIREFOX = {
        id: 'default',
        name: 'Default',
        createdAt: Date.now(),
        settings: {
            enabled: true,
            darkMoody: true,
            tealOrange: false,
            vibrantSat: false,
            sl: 1.3,
            sr: -1.1,
            bl: 0.3,
            wl: 0.2,
            dn: 0.0,
            edge: 0.0,
            hdr: 0.0,
            profile: 'off',
            renderMode: 'svg',
            lutProfile: 'none',
            autoOn: true,
            autoStrength: 0.65,
            autoLockWB: true,
            u_contrast: 0,
            u_black: 0,
            u_white: 0,
            u_highlights: 0,
            u_shadows: 0,
            u_sat: 0,
            u_vib: 0,
            u_sharp: 0,
            u_gamma: 0,
            u_grain: 0,
            u_hue: 0,
            u_r_gain: 128,
            u_g_gain: 128,
            u_b_gain: 128,
            cbFilter: 'none'
        }
    };

    // =====================================================================
    // Effect settings
    // ---------------------------------------------------------------------
    // Factors are multipliers: 1.00 = unchanged, > 1 = more, < 1 = less.
    // "svg..." values apply in SVG render mode, "gpu..." values in GPU mode
    // (WebGL pipeline and CSS fallback). Values without prefix apply to both.
    // =====================================================================

    // -------------------------
    // Base Tone Chain (Ctrl+Alt+B)
    // -------------------------
    const GVF_BASE_SETTINGS = {
        brightness: 1.02,
        contrast: 1.05,
        saturation: 1.15
    };

    // -------------------------
    // Dark & Moody (Ctrl+Alt+D)
    // -------------------------
    const GVF_MOODY_SETTINGS = {
        // GPU mode
        gpuBrightness: 0.96,
        gpuSaturation: 0.92,
        // SVG mode: per-channel gamma curve (out = amplitude * in^exponent + offset)
        svgAmplitude: { r: 0.96, g: 0.96, b: 0.97 },
        svgExponent:  { r: 1.14, g: 1.13, b: 1.11 },
        svgOffset: -0.015,
        svgSaturation: 0.90
    };

    // -------------------------
    // Teal & Orange (Ctrl+Alt+O)
    // -------------------------
    const GVF_TEAL_SETTINGS = {
        // GPU mode
        gpuHueShift: -5, // degrees
        gpuSepia: 0.15, // 0..1 (CSS fallback only)
        gpuSaturation: 1.10, // CSS fallback only
        // SVG mode: 3x3 RGB matrices (rows = output R, G, B)
        svgTealMatrix: [
            [0.96, 0.02, 0.00],
            [0.02, 1.02, 0.02],
            [0.00, 0.04, 1.06]
        ],
        svgOrangeMatrix: [
            [1.10, 0.02, 0.00],
            [0.02, 1.00, 0.00],
            [0.00, 0.00, 0.90]
        ],
        svgSaturation: 1.08
    };

    // -------------------------
    // Vibrant & Saturated (Ctrl+Alt+V)
    // -------------------------
    const GVF_VIBRANT_SETTINGS = {
        saturation: 1.35
    };

    // -------------------------
    // HDR (Ctrl+Alt+P) - s = current HDR strength, slider range -1.0 .. 2.0
    // -------------------------
    const GVF_HDR_SETTINGS = {
        // Toggle behaviour
        useLastValue: true, // re-enable with the last used strength
        defaultValue: 0.3, // strength when no last value exists / useLastValue = false
        // GPU mode
        gpuMaxSingleVideo: 0.65, // strength cap with one visible video
        gpuMaxMultiVideo: 0.42, // strength cap with two or more visible videos
        gpuContrastPerStep: 0.15, // CSS fallback: contrast = 1 + s * value
        gpuSaturationPerStep: 0.10, // CSS fallback: saturate = 1 + s * value
        // SVG mode
        svgClarityBase: 0.55, // local contrast = base + s * perStep
        svgClarityPerStep: 0.55,
        svgSlopeBase: 1.10, // tone slope = base + s * perStep
        svgSlopePerStep: 0.18,
        svgSaturationBase: 1.10, // saturation = base + s * perStep
        svgSaturationPerStep: 0.30
    };

    // =====================================================================
    // Grading HUD settings (Ctrl+Alt+G)
    // ---------------------------------------------------------------------
    // The grading sliders run from -10 to +10. "perStep" = change per slider step.
    // "svg..." values apply in SVG mode and the GPU CSS fallback,
    // "webgl..." values in the WebGL pipeline.
    // =====================================================================

    // -------------------------
    // Contrast - S-curve around a pivot tone, black, white and the pivot stay fixed
    // u = in^k (k moves the pivot to 0.5), u' = u - amount * sin(2*pi*u) / (2*pi), out = u'^(1/k)
    // -------------------------
    const GVF_CONTRAST_SETTINGS = {
        higherIsMore: true, // true: higher value = more contrast, false: less
        perStep: 0.04,      // slope at the pivot = 1 + slider * perStep (+10 -> 1.40)
        min: 0.60,          // lowest slope (flattest)
        max: 1.60,          // highest slope (steepest), keep below 1.95
        pivot: 0.5          // tone that stays fixed (0.2 .. 0.8), lower = pivot in darker tones
    };

    // -------------------------
    // Black Level - levels black point
    // > 0: input black point moves up (dark tones become pure black)
    // < 0: output black is lifted (black becomes dark grey)
    // -------------------------
    const GVF_BLACK_SETTINGS = {
        higherIsDarker: true, // true: higher value = deeper blacks, false: lifted blacks
        perStep: 0.012,       // black point shift per slider step (+10 -> 0.12)
        maxOffset: 0.12,      // limit in both directions
        softness: 0.05        // smooth toe at the black point instead of a hard cut (0 = hard, e.g. 0.05)
    };

    // -------------------------
    // White Level - levels white point
    // > 0: input white point moves down (bright tones become pure white)
    // < 0: output white is lowered (white becomes light grey)
    // -------------------------
    const GVF_WHITE_SETTINGS = {
        higherIsBrighter: true, // true: higher value = brighter whites, false: lowered whites
        perStep: 0.012,         // white point shift per slider step (+10 -> 0.12)
        maxOffset: 0.12,        // limit in both directions
        softness: 0.05          // smooth shoulder at the white point instead of a hard cut (0 = hard, e.g. 0.05)
    };

    // -------------------------
    // Highlights - tone curve for bright tones only, black and white stay fixed
    // t = (in - threshold) / (1 - threshold), curve: out = in + amount * t^power * (1 - t),
    // normalized so the peak shift = amount; tones below the threshold stay untouched
    // -------------------------
    const GVF_HIGHLIGHTS_SETTINGS = {
        higherIsBrighter: true, // true: higher value = brighter highlights, false: darker
        perStep: 0.010,         // peak shift per slider step (+10 -> 0.10)
        power: 3,               // curve focus: higher = only the brightest tones (peak at power/(power+1) of the range)
        threshold: 0.0,         // tones below this stay untouched (0 = whole range, e.g. 0.5 = only above 50%)
        maxDarken: 0.40         // largest allowed darkening at the peak
    };

    // -------------------------
    // Shadows - tone curve for dark tones only, black and white stay fixed
    // t = in / threshold, curve: out = in + amount * t * (1 - t)^power,
    // normalized so the peak shift = amount; tones above the threshold stay untouched
    // -------------------------
    const GVF_SHADOWS_SETTINGS = {
        higherIsDarker: true,  // true: higher value = darker shadows, false: brighter
        perStep: 0.010,        // peak shift per slider step (+10 -> 0.10)
        power: 3,              // curve focus: higher = only the darkest tones (peak at 1/(power+1) of the range)
        threshold: 1.0,        // tones above this stay untouched (1 = whole range, e.g. 0.5 = only below 50%)
        maxBrighten: 0.40      // largest allowed brightening at the peak
    };

    // -------------------------
    // Saturation - saturation curve, grey and fully saturated colors stay fixed
    // gain = 1 + amount * (1 - s)^power, s = current pixel saturation (0..1)
    // -> muted colors get the full boost, vivid colors less, no clipping
    // -------------------------
    const GVF_SATURATION_SETTINGS = {
        higherIsMore: true,     // true: higher value = more saturation, false: less
        perStep: 0.05,          // amount = slider * perStep (+10 -> +0.50 boost for muted colors)
        min: 0.40,              // lowest gain (most desaturated)
        max: 1.80,              // highest gain for muted colors, keep at or below 2.0
        power: 1,               // protection of vivid colors: 0 = none (all colors equal, may clip), higher = more
        desaturateEvenly: true  // true: values < 0 desaturate all colors equally, false: use the curve as well
    };

    // -------------------------
    // Vibrance - saturation curve focused on muted colors, vivid colors stay almost unchanged
    // gain = 1 + amount * (1 - s)^power * (1 - skinProtect * skin), s = pixel saturation (0..1)
    // skin = clamp((r - g) * 8) * clamp((g - b) * 8) -> high for skin-like tones (r > g > b)
    // (applies in both directions: < 0 mutes mainly the already muted colors)
    // -------------------------
    const GVF_VIBRANCE_SETTINGS = {
        higherIsMore: true, // true: higher value = more vibrance, false: less
        perStep: 0.05,      // amount = slider * perStep (+10 -> +0.50 for grey-ish colors)
        min: 0.50,          // lowest gain for muted colors
        max: 1.50,          // highest gain for muted colors, keep at or below 2.0
        power: 3,           // curve focus: higher = only the most muted colors
        skinProtect: 0.6    // 0 = off, 1 = skin tones get no vibrance change (e.g. 0.6)
    };

    // -------------------------
    // Gamma - midtone curve, black and white stay fixed
    // curve: out = min(in^(1/g), in * maxShadowSlope)
    // g > 1 brightens midtones, g < 1 darkens them; the slope limit keeps the
    // deepest shadows from being lifted too hard (less visible noise in blacks)
    // -------------------------
    const GVF_GAMMA_SETTINGS = {
        higherIsBrighter: true, // true: higher value = brighter midtones, false: darker
        perStep: 0.025,         // g = 1 + slider * perStep (+10 -> 1.25)
        min: 0.60,              // lower limit for g (darkest midtones)
        max: 1.60,              // upper limit for g (brightest midtones)
        maxShadowSlope: 2.0     // max lift factor near black when brightening (>= 1), 0 = off
    };

    // -------------------------
    // Sharpen - detail curve on luma: > 0 sharpens, < 0 softens
    // detail d = luma - blurred luma, change = maxChange * y / sqrt(1 + y^2),
    // y = amount * d * gate(d) / maxChange, gate = smoothstep(0, 2 * noiseThreshold, |d|)
    // -> noise below the threshold stays untouched, normal edges get the full boost,
    //    strong edges are softly limited (no halos), color channels are not sharpened separately
    // -------------------------
    const GVF_SHARPEN_SETTINGS = {
        higherIsSharper: true, // true: higher value = sharper, false: reversed (higher = softer)
        maxAmount: 1.5,        // edge boost at +10 (both modes)
        lightHalo: 0.6,        // strength of the brightening side of edges (bright halos), 0..1
        darkHalo: 1.0,         // strength of the darkening side of edges (dark halos), 0..1
        skinProtect: 0.5,      // 0 = off, 1 = no sharpening on skin tones (same skin detection as Vibrance)
        noiseThreshold: 0.01,  // details smaller than this are not sharpened (noise, compression), 0 = off
        maxChange: 0.15,       // soft limit of the brightness change per pixel (prevents halos)
        // SVG mode / GPU CSS fallback
        svgRadius: 1.0,        // blur radius used to find details (px)
        svgMaxSoften: 1.2,     // blur radius at -10 (px)
        // WebGL
        webglPerStep: 0.1      // shader sharpen amount per slider step (+10 -> 1.0 x maxAmount)
    };

    // -------------------------
    // Grain (Banding) - fine noise that hides color banding, weighted by brightness
    // L' = L^k (k moves 'peak' to 0.5), weight = (4 * L' * (1 - L'))^power, L = pixel luma
    // -> strongest at 'peak', fades out towards black and white (black and white stay clean)
    // -------------------------
    const GVF_GRAIN_SETTINGS = {
        higherIsMore: true,  // true: higher value = more grain, false: lower value = more grain
        perStep: 0.01,       // grain amount per slider step (+10 -> 0.10, at the peak)
        power: 1,            // brightness curve focus: higher = grain only around the peak, 0 = even
        peak: 0.35,          // brightness with the strongest grain (0.2 .. 0.8), lower = more grain in shadows
        colorAmount: 0.3,    // 0 = grey grain, 1 = full color grain (film-like)
        svgStrength: 1.5,    // SVG mode / GPU CSS fallback: noise strength = amount * svgStrength
        svgFrequency: 0.9    // SVG mode / GPU CSS fallback: noise fineness (higher = finer)
    };

    // -------------------------
    // Hue Correction - true hue rotation in the YCbCr chroma plane (BT.709)
    // brightness (luma) stays exactly the same, grey stays grey, chroma strength is kept
    // -------------------------
    // skinProtect: out = mix(rotated, original, skinProtect * skin),
    // skin = clamp((r - g) * 8) * clamp((g - b) * 8) (same skin detection as Vibrance)
    const GVF_HUE_SETTINGS = {
        reverse: false,   // true: reverse the rotation direction of the slider
        perStep: 3.0,     // degrees per slider step
        maxDegrees: 30,   // limit in both directions
        skinProtect: 0.7  // 0 = off, 1 = skin tones keep their hue (e.g. 0.7)
    };

    // =====================================================================
    // Expert settings - user overrides for the Grading HUD GVF_*_SETTINGS blocks above
    // (the effect blocks Base / Moody / Teal / Vibrant / HDR are edited in the code only)
    // Edited in IO HUD (Ctrl+Alt+I) -> Expert. Only changed values are stored,
    // the defaults above stay untouched and can always be restored.
    // =====================================================================
    const GVF_EXPERT_KEY = 'gvf_expert_settings';
    const GVF_EXPERT_TARGETS = {
        GVF_CONTRAST_SETTINGS, GVF_BLACK_SETTINGS, GVF_WHITE_SETTINGS, GVF_HIGHLIGHTS_SETTINGS,
        GVF_SHADOWS_SETTINGS, GVF_SATURATION_SETTINGS, GVF_VIBRANCE_SETTINGS, GVF_GAMMA_SETTINGS,
        GVF_SHARPEN_SETTINGS, GVF_GRAIN_SETTINGS, GVF_HUE_SETTINGS
    };
    const GVF_EXPERT_DEFAULTS = JSON.parse(JSON.stringify(GVF_EXPERT_TARGETS));

    // Copies values from src into target, only for keys that exist in def and with the same type
    function expertMerge(target, src, def) {
        if (!src || typeof src !== 'object' || !target || !def) return;
        Object.keys(def).forEach(k => {
            if (!(k in src)) return;
            const d = def[k], v = src[k];
            if (typeof d === 'number') {
                const n = Number(v);
                if (Number.isFinite(n)) target[k] = n;
            } else if (typeof d === 'boolean') {
                if (typeof v === 'boolean') target[k] = v;
            } else if (Array.isArray(d)) {
                if (!Array.isArray(v) || v.length !== d.length) return;
                d.forEach((row, i) => {
                    if (!Array.isArray(row) || !Array.isArray(v[i]) || v[i].length !== row.length) return;
                    row.forEach((_, j) => {
                        const n = Number(v[i][j]);
                        if (Number.isFinite(n)) target[k][i][j] = n;
                    });
                });
            } else if (d && typeof d === 'object') {
                expertMerge(target[k], v, d);
            }
        });
    }

    function expertIsChanged(name, key) {
        const cur = GVF_EXPERT_TARGETS[name], def = GVF_EXPERT_DEFAULTS[name];
        if (!cur || !def) return false;
        if (key) return JSON.stringify(cur[key]) !== JSON.stringify(def[key]);
        return Object.keys(def).some(k => JSON.stringify(cur[k]) !== JSON.stringify(def[k]));
    }

    function loadExpertSettings() {
        const raw = gmGet(GVF_EXPERT_KEY, '');
        let obj = null;
        try { obj = typeof raw === 'string' ? (raw ? JSON.parse(raw) : null) : raw; } catch (_) { obj = null; }
        if (!obj || typeof obj !== 'object') return;
        Object.keys(GVF_EXPERT_TARGETS).forEach(name => {
            expertMerge(GVF_EXPERT_TARGETS[name], obj[name], GVF_EXPERT_DEFAULTS[name]);
        });
    }

    // All values that differ from the defaults, as { GVF_..._SETTINGS: { key: value } }
    function expertSettingsDiff() {
        const out = {};
        Object.keys(GVF_EXPERT_TARGETS).forEach(name => {
            const cur = GVF_EXPERT_TARGETS[name], def = GVF_EXPERT_DEFAULTS[name];
            const diff = {};
            Object.keys(def).forEach(k => {
                if (JSON.stringify(cur[k]) !== JSON.stringify(def[k])) diff[k] = JSON.parse(JSON.stringify(cur[k]));
            });
            if (Object.keys(diff).length) out[name] = diff;
        });
        return out;
    }

    function saveExpertSettings() {
        gmSet(GVF_EXPERT_KEY, JSON.stringify(expertSettingsDiff()));
    }

    // Export format for files / clipboard
    function exportExpertSettings() {
        return {
            type: 'gvf-expert-settings',
            version: 1,
            script: (typeof GM_info !== 'undefined' && GM_info.script) ? GM_info.script.version : '',
            exported: new Date().toISOString(),
            settings: expertSettingsDiff()
        };
    }

    // Replaces all expert settings with the given export (or a plain { GVF_..._SETTINGS: {...} } object).
    // Returns the number of imported blocks, or -1 if the data is not an expert settings export.
    function importExpertSettings(obj) {
        if (!obj || typeof obj !== 'object') return -1;
        if (obj.type && obj.type !== 'gvf-expert-settings') return -1;
        const data = (obj.settings && typeof obj.settings === 'object') ? obj.settings : obj;
        const names = Object.keys(data).filter(n => n in GVF_EXPERT_TARGETS);
        const isExport = obj.type === 'gvf-expert-settings';
        if (!names.length && !isExport) return -1;
        resetExpertSettings();
        names.forEach(n => expertMerge(GVF_EXPERT_TARGETS[n], data[n], GVF_EXPERT_DEFAULTS[n]));
        saveExpertSettings();
        return names.length;
    }

    // Restores the defaults of one block (name) or of all blocks (no name)
    function resetExpertSettings(name, key) {
        const names = name ? [name] : Object.keys(GVF_EXPERT_TARGETS);
        names.forEach(n => {
            const def = GVF_EXPERT_DEFAULTS[n];
            if (key) expertMerge(GVF_EXPERT_TARGETS[n], { [key]: def[key] }, def);
            else expertMerge(GVF_EXPERT_TARGETS[n], def, def);
        });
    }

    loadExpertSettings();

    // Profile Management Functions
    function getDefaultUserProfilesFallback() {
        const isFirefoxBrowser = isFirefox();
        const defaultProfile = isFirefoxBrowser ? DEFAULT_USER_PROFILE_FIREFOX : DEFAULT_USER_PROFILE;
        return [JSON.parse(JSON.stringify(defaultProfile))];
    }

    function getDefaultUserProfileSettingsSnapshot() {
        const isFirefoxBrowser = isFirefox();
        const defaults = isFirefoxBrowser ? DEFAULT_USER_PROFILE_FIREFOX.settings : DEFAULT_USER_PROFILE.settings;
        return JSON.parse(JSON.stringify(defaults || {}));
    }

    const PROFILE_UI_ONLY_KEYS = ['iconsShown', 'gradingHudShown', 'ioHudShown', 'scopesHudShown'];

    function stripUiOnlySettings(settingsObj) {
        const src = (settingsObj && typeof settingsObj === 'object') ? JSON.parse(JSON.stringify(settingsObj)) : {};
        for (const key of PROFILE_UI_ONLY_KEYS) {
            if (Object.prototype.hasOwnProperty.call(src, key)) delete src[key];
        }
        return src;
    }

    function settingsEqualNormalized(a, b) {
        try {
            return JSON.stringify(stripUiOnlySettings(a)) === JSON.stringify(stripUiOnlySettings(b));
        } catch (_) {
            return false;
        }
    }

    function buildImportedUserProfileSettings(settingsObj) {
        const defaults = stripUiOnlySettings(getDefaultUserProfileSettingsSnapshot());
        const src = stripUiOnlySettings(settingsObj);
        return {
            ...defaults,
            ...src
        };
    }

    function normalizeUserProfilesForStorage(list) {
        const src = Array.isArray(list) ? list : [];
        const out = [];
        const seen = new Set();
        for (const raw of src) {
            if (!raw || typeof raw !== 'object') continue;
            const id = String(raw.id || '').trim();
            const name = String(raw.name || '').trim();
            if (!id || !name || seen.has(id)) continue;
            seen.add(id);
            out.push({
                id,
                name,
                createdAt: Number(raw.createdAt || Date.now()),
                updatedAt: Number(raw.updatedAt || raw.createdAt || Date.now()),
                settings: buildImportedUserProfileSettings(raw.settings && typeof raw.settings === 'object' ? raw.settings : {})
            });
        }
        return out;
    }

    function readUserProfilesFromLocalStorage() {
        try {
            const raw = localStorage.getItem(K.USER_PROFILES);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            const normalized = normalizeUserProfilesForStorage(parsed);
            return normalized.length ? normalized : null;
        } catch (_) {
            return null;
        }
    }

    function writeUserProfilesToLocalStorage(profiles, activeId, rev) {
        try { localStorage.setItem(K.USER_PROFILES, JSON.stringify(profiles)); } catch (_) { }
        try { localStorage.setItem(K.ACTIVE_USER_PROFILE, String(activeId || 'default')); } catch (_) { }
        try { localStorage.setItem(K.USER_PROFILES_REV, String(Number(rev || Date.now()) || Date.now())); } catch (_) { }
    }

    function readUserProfilesRevFromLocalStorage() {
        try {
            const raw = localStorage.getItem(K.USER_PROFILES_REV);
            const n = Number(raw);
            return Number.isFinite(n) && n > 0 ? n : 0;
        } catch (_) {
            return 0;
        }
    }

    function readUserProfilesRevFromGM() {
        try {
            const n = Number(gmGet(K.USER_PROFILES_REV, 0));
            return Number.isFinite(n) && n > 0 ? n : 0;
        } catch (_) {
            return 0;
        }
    }

    function resolveStoredActiveUserProfileId(profiles, preferLocal = false) {
        const list = Array.isArray(profiles) ? profiles : [];
        const hasId = (id) => !!id && list.some(p => p && p.id === id);

        let lsId = '';
        let gmId = '';
        try { lsId = String(localStorage.getItem(K.ACTIVE_USER_PROFILE) || '').trim(); } catch (_) { }
        try { gmId = String(gmGet(K.ACTIVE_USER_PROFILE, '') || '').trim(); } catch (_) { }

        if (preferLocal && hasId(lsId)) return lsId;
        if (hasId(gmId)) return gmId;
        if (hasId(lsId)) return lsId;
        if (hasId(_lastProfileStorageActiveId)) return String(_lastProfileStorageActiveId || '').trim();

        const first = list[0] && list[0].id ? String(list[0].id).trim() : '';
        return first || 'default';
    }

    function loadUserProfiles() {
        try {
            const storedGm = gmGet(K.USER_PROFILES, null);
            const normalizedGm = normalizeUserProfilesForStorage(storedGm);
            const storedLs = readUserProfilesFromLocalStorage();

            const gmRev = readUserProfilesRevFromGM();
            const lsRev = readUserProfilesRevFromLocalStorage();
            const useLs = (!!storedLs && storedLs.length && lsRev >= gmRev);
            const useGm = (!!normalizedGm.length && !useLs);

            let needsPersist = false;

            if (useLs) {
                userProfiles = storedLs;
            } else if (useGm) {
                userProfiles = normalizedGm;
            } else if (storedLs && storedLs.length) {
                userProfiles = storedLs;
            } else {
                userProfiles = getDefaultUserProfilesFallback();
                needsPersist = true;
            }

            const activeId = resolveStoredActiveUserProfileId(userProfiles, useLs || (!!storedLs && storedLs.length && lsRev >= gmRev));
            activeUserProfile = userProfiles.find(p => p.id === activeId) || userProfiles[0] || null;
            if (!activeUserProfile && userProfiles.length) activeUserProfile = userProfiles[0];
            if (!activeUserProfile) {
                userProfiles = getDefaultUserProfilesFallback();
                activeUserProfile = userProfiles[0] || null;
                needsPersist = true;
            }

            _lastProfileStorageRev = Math.max(gmRev, lsRev, 0);
            _lastProfileStorageActiveId = String(activeUserProfile && activeUserProfile.id ? activeUserProfile.id : 'default');

            if (needsPersist || !normalizedGm.length || !storedLs || !storedLs.length) {
                saveUserProfiles();
            } else {
                writeUserProfilesToLocalStorage(JSON.parse(JSON.stringify(userProfiles)), _lastProfileStorageActiveId, _lastProfileStorageRev || Date.now());
            }

            // Migrate legacy 'enabled' key to 'baseOtp' in all profile settings, fix key order
            let migrated = false;
            for (const p of userProfiles) {
                if (p.settings && ('enabled' in p.settings || (Object.keys(p.settings)[0] !== 'baseOtp' && 'baseOtp' in p.settings))) {
                    const baseOtpVal = 'enabled' in p.settings ? p.settings.enabled : p.settings.baseOtp;
                    const { enabled: _e, baseOtp: _b, ...rest } = p.settings;
                    p.settings = { baseOtp: baseOtpVal, ...rest };
                    migrated = true;
                }
            }
            // One-time migration: BL direction was flipped, old default -1.2 in saved profiles becomes 1.2
            if (!gmGet(K.MIG_BL_FLIP_PROF, false)) {
                for (const p of userProfiles) {
                    if (p.settings && Math.abs(Number(p.settings.bl) + 1.2) < 0.005) {
                        p.settings.bl = 1.2;
                        migrated = true;
                    }
                }
                gmSet(K.MIG_BL_FLIP_PROF, true);
            }
            if (migrated) saveUserProfiles();

            log('User profiles loaded:', userProfiles.length, 'Active:', activeUserProfile?.name, 'Source:', useLs ? 'localStorage' : (useGm ? 'GM' : 'fallback'));
        } catch (e) {
            logW('Error loading user profiles:', e);
            userProfiles = getDefaultUserProfilesFallback();
            activeUserProfile = userProfiles[0] || null;
            saveUserProfiles();
        }
    }

    function persistActiveUserProfileSelection(profileId, revMaybe) {
        const nextActiveId = String(profileId || 'default').trim() || 'default';
        const rev = Number(revMaybe);
        const nextRev = Number.isFinite(rev) && rev > 0 ? rev : Date.now();

        _lastProfileStorageRev = nextRev;
        _lastProfileStorageActiveId = nextActiveId;

        try { gmSet(K.ACTIVE_USER_PROFILE, nextActiveId); } catch (_) { }
        try { gmSet(K.USER_PROFILES_REV, nextRev); } catch (_) { }

        try { localStorage.setItem(K.ACTIVE_USER_PROFILE, nextActiveId); } catch (_) { }
        try { localStorage.setItem(K.USER_PROFILES_REV, String(nextRev)); } catch (_) { }

        return nextRev;
    }

    function saveUserProfiles(revMaybe) {
        try {
            suppressValueSync(300);
            userProfiles = normalizeUserProfilesForStorage(userProfiles);
            if (!userProfiles.length) {
                userProfiles = getDefaultUserProfilesFallback();
            }

            if (activeUserProfile) {
                const freshActive = userProfiles.find(p => p.id === activeUserProfile.id);
                activeUserProfile = freshActive || userProfiles[0] || null;
            } else {
                activeUserProfile = userProfiles[0] || null;
            }

            const snapshot = JSON.parse(JSON.stringify(userProfiles));
            // Purge baseOtp/enabled from profile storage — these are global GM keys, not per-profile
            for (const p of snapshot) {
                if (p.settings) {
                    delete p.settings.enabled;
                    delete p.settings.baseOtp;
                }
            }
            const rev = persistActiveUserProfileSelection(activeUserProfile ? activeUserProfile.id : 'default', revMaybe);
            gmSet(K.USER_PROFILES, snapshot);
            gmSet(K.USER_PROFILES_REV, rev);
            writeUserProfilesToLocalStorage(snapshot, activeUserProfile ? activeUserProfile.id : 'default', rev);
        } catch (e) {
            logW('Error saving user profiles:', e);
            try {
                const snapshot = JSON.parse(JSON.stringify(normalizeUserProfilesForStorage(userProfiles)));
                const rev = persistActiveUserProfileSelection(activeUserProfile ? activeUserProfile.id : 'default', revMaybe);
                try { gmSet(K.USER_PROFILES, snapshot); } catch (_) { }
                try { gmSet(K.USER_PROFILES_REV, rev); } catch (_) { }
                writeUserProfilesToLocalStorage(snapshot, activeUserProfile ? activeUserProfile.id : 'default', rev);
            } catch (_) { }
        }
    }

    // Set by the LUT menu builder; module-level import code calls it through setActiveLutInfo().
    let _gvfActiveLutInfoUpdater = null;
    function setActiveLutInfo() {
        if (typeof _gvfActiveLutInfoUpdater === 'function') _gvfActiveLutInfoUpdater();
    }

    function setActiveProfileInfo(el, profileName) {
        if (!el) return;
        while (el.firstChild) el.removeChild(el.firstChild);

        const name = profileName || 'Default';
        el.append('🔵 Active profile: ');

        const strong = document.createElement('strong');
        strong.textContent = name;
        el.appendChild(strong);
    }

    function refreshUserProfileManagerUi() {
        try { updateProfileList(); } catch (_) { }
        try {
            const activeInfo = document.getElementById('gvf-active-profile-info');
            if (activeInfo) {
                setActiveProfileInfo(activeInfo, activeUserProfile?.name);
            }
        } catch (_) { }
    }


    let _remoteProfilePullTimer = null;

    // LUT Profiles (Storage + Apply)
    // -------------------------
    function normalizeLutProfilesForStorage(input) {
        const list = Array.isArray(input) ? input : [];
        const out = [];
        const seen = new Set();
        for (const raw of list) {
            if (!raw || typeof raw !== 'object') continue;
            const name = String(raw.name || '').trim();
            if (!name) continue;
            const group = (raw.group === undefined || raw.group === null) ? undefined : String(raw.group).trim();
            const key = `${_lutNormGroup(group)}||${_lutNormName(name)}`;
            if (seen.has(key)) continue;
            const m = Array.isArray(raw.matrix4x5) ? raw.matrix4x5.map(v => Number(v)) : [];
            if (m.length !== 20 || m.some(v => !Number.isFinite(v))) continue;
            seen.add(key);
            out.push({
                name,
                group: group || undefined,
                favorite: raw.favorite === true ? true : undefined,
                createdAt: Number(raw.createdAt || Date.now()),
                updatedAt: Number(raw.updatedAt || raw.createdAt || Date.now()),
                matrix4x5: m
            });
        }
        return out;
    }

    function readLutProfilesFromLocalStorage() {
        try {
            const raw = localStorage.getItem(K.LUT_PROFILES);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            const normalized = normalizeLutProfilesForStorage(parsed);
            return normalized.length ? normalized : null;
        } catch (_) {
            return null;
        }
    }

    function writeLutProfilesToLocalStorage(profiles, activeKey, rev) {
        try { localStorage.setItem(K.LUT_PROFILES, JSON.stringify(profiles)); } catch (_) { }
        try { localStorage.setItem(K.LUT_ACTIVE_PROFILE, String(activeKey || 'none')); } catch (_) { }
        try { localStorage.setItem(K.LUT_PROFILES_REV, String(Number(rev || Date.now()) || Date.now())); } catch (_) { }
    }

    function readLutProfilesRevFromLocalStorage() {
        try {
            const raw = localStorage.getItem(K.LUT_PROFILES_REV);
            const n = Number(raw);
            return Number.isFinite(n) && n > 0 ? n : 0;
        } catch (_) {
            return 0;
        }
    }

    function readLutProfilesRevFromGM() {
        try {
            const n = Number(gmGet(K.LUT_PROFILES_REV, 0));
            return Number.isFinite(n) && n > 0 ? n : 0;
        } catch (_) {
            return 0;
        }
    }

    function loadLutProfiles() {
        try {
            const storedGm = normalizeLutProfilesForStorage(gmGet(K.LUT_PROFILES, null));
            const storedLs = readLutProfilesFromLocalStorage();
            const gmRev = readLutProfilesRevFromGM();
            const lsRev = readLutProfilesRevFromLocalStorage();
            const useLs = (!!storedLs && storedLs.length && lsRev > gmRev);
            const useGm = (!!storedGm.length && !useLs);

            if (useLs) lutProfiles = storedLs;
            else if (useGm) lutProfiles = storedGm;
            else lutProfiles = storedLs || storedGm || [];
        } catch (e) {
            lutProfiles = [];
            logW('Error loading LUT profiles:', e);
        }

        // Load and normalize LUT group list (supports empty groups)
        loadLutGroups();
        try {
            const set = new Set(Array.isArray(lutGroups) ? lutGroups.map(g => String(g || '').trim()).filter(Boolean) : []);
            for (const p of (Array.isArray(lutProfiles) ? lutProfiles : [])) {
                const g = (p && p.group) ? String(p.group).trim() : '';
                if (g) set.add(g);
            }
            lutGroups = Array.from(set).sort((a, b) => a.localeCompare(b));
            saveLutGroups();
        } catch (_) { }

        let storedActiveLs = '';
        try { storedActiveLs = String(localStorage.getItem(K.LUT_ACTIVE_PROFILE) || '').trim(); } catch (_) { }
        let storedActiveGm = String(gmGet(K.LUT_ACTIVE_PROFILE, 'none') || 'none');
        activeLutProfileKey = (storedActiveLs && readLutProfilesRevFromLocalStorage() > readLutProfilesRevFromGM()) ? storedActiveLs : storedActiveGm;
        if (!activeLutProfileKey) activeLutProfileKey = 'none';

        const want = lutParseKey(activeLutProfileKey);
        let p = null;

        if (want.key !== 'none') {
            p = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => lutKeyFromProfile(x) === want.key) || null;
            if (!p && want.name && want.name !== 'none') {
                p = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => _lutNormName(x && x.name) === want.name) || null;
                if (p) activeLutProfileKey = lutKeyFromProfile(p);
            }
        }

        activeLutMatrix4x5 = (p && Array.isArray(p.matrix4x5) && p.matrix4x5.length === 20) ? p.matrix4x5 : null;
        saveLutProfiles();
        log('LUT profiles loaded:', lutProfiles.length, 'Active:', activeLutProfileKey);
    }

    function saveLutProfiles() {
        try {
            lutProfiles = normalizeLutProfilesForStorage(lutProfiles);
            const snapshot = JSON.parse(JSON.stringify(lutProfiles));
            const rev = Date.now();
            gmSet(K.LUT_PROFILES, snapshot);
            gmSet(K.LUT_ACTIVE_PROFILE, activeLutProfileKey || 'none');
            gmSet(K.LUT_PROFILES_REV, rev);
            writeLutProfilesToLocalStorage(snapshot, activeLutProfileKey || 'none', rev);
        } catch (e) {
            logW('Error saving LUT profiles:', e);
            try {
                const snapshot = JSON.parse(JSON.stringify(normalizeLutProfilesForStorage(lutProfiles)));
                const rev = Date.now();
                try { gmSet(K.LUT_PROFILES, snapshot); } catch (_) { }
                try { gmSet(K.LUT_ACTIVE_PROFILE, activeLutProfileKey || 'none'); } catch (_) { }
                try { gmSet(K.LUT_PROFILES_REV, rev); } catch (_) { }
                writeLutProfilesToLocalStorage(snapshot, activeLutProfileKey || 'none', rev);
            } catch (_) { }
        }
    }


    function loadLutGroups() {
        try {
            const stored = gmGet(K.LUT_GROUPS, null);
            if (stored && Array.isArray(stored)) {
                lutGroups = stored.map(v => String(v || '').trim()).filter(Boolean);
            } else {
                lutGroups = [];
            }
        } catch (e) {
            lutGroups = [];
            logW('Error loading LUT groups:', e);
        }
        // normalize / unique
        try {
            const set = new Set();
            for (const g of lutGroups) { if (g) set.add(String(g).trim()); }
            lutGroups = Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
        } catch (_) { }
    }

    function saveLutGroups() {
        try {
            const set = new Set();
            for (const g of (Array.isArray(lutGroups) ? lutGroups : [])) {
                const gg = String(g || '').trim();
                if (gg) set.add(gg);
            }
            lutGroups = Array.from(set).sort((a, b) => a.localeCompare(b));
            gmSet(K.LUT_GROUPS, lutGroups);
        } catch (e) {
            logW('Error saving LUT groups:', e);
        }
    }

    function setActiveLutProfile(keyOrName, groupMaybe, opts = {}) {
        const inVal = String(keyOrName || 'none').trim() || 'none';
        const key = (inVal.includes('||') || inVal === 'none') ? inVal : lutMakeKey(inVal, groupMaybe);
        activeLutProfileKey = key;

        const want = lutParseKey(activeLutProfileKey);
        let p = null;
        if (want.key !== 'none') {
            p = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => lutKeyFromProfile(x) === want.key) || null;
            if (!p && want.name && want.name !== 'none') {
                // fallback: first match by name (legacy)
                p = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => _lutNormName(x && x.name) === want.name) || null;
                if (p) activeLutProfileKey = lutKeyFromProfile(p);
            }
        }

        activeLutMatrix4x5 = (p && Array.isArray(p.matrix4x5) && p.matrix4x5.length === 20) ? p.matrix4x5 : null;
        saveLutProfiles();

        log('Active LUT profile set:', activeLutProfileKey);

        // Sync LUT dropdown immediately
        try {
            if (lutSelectEl) lutSelectEl.value = String(activeLutProfileKey || 'none');
            if (typeof refreshLutDropdownFn === 'function') refreshLutDropdownFn();
        } catch (_) { }

        const skipProfileSave = !!(opts && opts.skipProfileSave);
        const skipVisualApply = !!(opts && opts.skipVisualApply);

        if (!skipProfileSave && !_isApplyingUserProfileSettings && !_applyingRemoteProfileSync) {
            updateCurrentProfileSettings();
        }

        if (!skipVisualApply) {
            if (isFilterBlockedByDrm()) {
                showToggleNotification('LUT unavailable', false, 'Not supported in Edge — Widevine L1 + Hardware-Compositing');
                return;
            }
            if (renderMode === 'gpu') {
                applyGpuFilter();
            } else {
                ensureSvgFilter(true);
                applyFilter({ skipSvgIfPossible: false });
            }
            scheduleOverlayUpdate();
        }
    }


    function upsertLutProfile(profile) {
        const name = String(profile && profile.name ? profile.name : '').trim();
        if (!name) throw new Error('Profile name is empty.');

        const groupRaw = (profile && Object.prototype.hasOwnProperty.call(profile, 'group')) ? profile.group : undefined;
        let group = (groupRaw === undefined || groupRaw === null) ? undefined : String(groupRaw).trim();
        if (group === '') group = undefined;

        const idx = lutProfiles.findIndex(p => {
            const pn = _lutNormName(p && p.name);
            const pg = _lutNormGroup(p && p.group);
            const ng = _lutNormGroup(group);
            return (pn === name) && (pg === ng);
        });
        const now = Date.now();

        const prev = (idx >= 0) ? lutProfiles[idx] : null;
        const prevGroup = prev && prev.group ? String(prev.group).trim() : undefined;
        if (group === undefined) group = prevGroup;

        const next = {
            name,
            group: group || undefined,
            createdAt: (idx >= 0 && lutProfiles[idx].createdAt) ? lutProfiles[idx].createdAt : now,
            updatedAt: now,
            matrix4x5: profile.matrix4x5
        };

        if (idx >= 0) lutProfiles[idx] = next;
        else lutProfiles.push(next);

        if (next.group) {
            const g = String(next.group).trim();
            if (g) {
                if (!Array.isArray(lutGroups)) lutGroups = [];
                if (!lutGroups.some(x => String(x).trim() === g)) {
                    lutGroups.push(g);
                    saveLutGroups();
                }
            }
        }

        saveLutProfiles();
        return next;
    }

    function deleteLutProfile(keyOrName, groupMaybe) {
        const inVal = String(keyOrName || '').trim();
        if (!inVal) return;

        const key = (inVal.includes('||')) ? inVal : lutMakeKey(inVal, groupMaybe);
        const want = lutParseKey(key);
        if (want.key === 'none') return;

        lutProfiles = (Array.isArray(lutProfiles) ? lutProfiles : []).filter(p => lutKeyFromProfile(p) !== want.key);

        if (String(activeLutProfileKey) === want.key) {
            activeLutProfileKey = 'none';
            activeLutMatrix4x5 = null;
        }

        saveLutProfiles();
        log('Deleted LUT profile:', want.key);
    }

    // -------------------------
    // JSZip Loader (CDN) - DOM method only
    // -------------------------
    let _jszipPromise = null;

    function getJSZipCtor() {
        try {
            if (typeof JSZip !== 'undefined' && JSZip) return JSZip;
        } catch (_) {}
        try {
            if (typeof unsafeWindow !== 'undefined' && unsafeWindow.JSZip) return unsafeWindow.JSZip;
        } catch (_) {}
        try {
            if (typeof window !== 'undefined' && window.JSZip) return window.JSZip;
        } catch (_) {}
        try {
            if (typeof globalThis !== 'undefined' && globalThis.JSZip) return globalThis.JSZip;
        } catch (_) {}
        return null;
    }

    function ensureJsZipLoaded() {
        const existingCtor = getJSZipCtor();
        if (existingCtor) return Promise.resolve(existingCtor);
        if (_jszipPromise) return _jszipPromise;

        _jszipPromise = new Promise((resolve, reject) => {
            // Normally JSZip comes from @require; this loader is only a fallback (e.g. when the
            // page defines an AMD `define` and the UMD bundle registers there instead).
            const JSZIP_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';

            const resolveIfReady = () => {
                const ctor = getJSZipCtor();
                if (ctor) {
                    resolve(ctor);
                    return true;
                }
                return false;
            };

            if (resolveIfReady()) return;

            const existing = document.querySelector('script[data-gvf-jszip="1"]');
            if (existing) {
                existing.addEventListener('load', () => {
                    if (!resolveIfReady()) reject(new Error('JSZip loaded but no JSZip constructor was found.'));
                }, { once: true });
                existing.addEventListener('error', () => reject(new Error('Failed to load JSZip from CDN.')), { once: true });
                return;
            }

            const finishAfterLoad = () => {
                setTimeout(() => {
                    if (!resolveIfReady()) reject(new Error('JSZip loaded but no JSZip constructor was found.'));
                }, 0);
            };

            const injectText = (code) => {
                try {
                    if (!code || !String(code).trim()) throw new Error('empty JSZip source');
                    const text = String(code) + '\n//# sourceURL=' + JSZIP_URL;
                    if (typeof GM_addElement === 'function') {
                        const el = GM_addElement('script', { textContent: text });
                        try { el && el.setAttribute && el.setAttribute('data-gvf-jszip', '1'); } catch (_) {}
                        finishAfterLoad();
                        return true;
                    }
                    const el = document.createElement('script');
                    el.type = 'text/javascript';
                    el.setAttribute('data-gvf-jszip', '1');
                    el.textContent = text;
                    (document.head || document.documentElement).appendChild(el);
                    finishAfterLoad();
                    return true;
                } catch (e) {
                    logW('[GVF JSZip] text injection failed:', e && e.message ? e.message : e);
                    return false;
                }
            };

            const fetchAndInjectText = () => {
                if (typeof GM_xmlhttpRequest !== 'function') return false;
                try {
                    GM_xmlhttpRequest({
                        method: 'GET',
                        url: JSZIP_URL,
                        onload: (res) => {
                            if (res && res.status >= 200 && res.status < 300 && res.responseText) {
                                if (!injectText(res.responseText)) reject(new Error('Failed to inject JSZip source.'));
                            } else {
                                reject(new Error('Failed to download JSZip from CDN.'));
                            }
                        },
                        onerror: () => reject(new Error('Failed to download JSZip from CDN.')),
                        ontimeout: () => reject(new Error('Timed out downloading JSZip from CDN.')),
                    });
                    return true;
                } catch (e) {
                    logW('[GVF JSZip] GM_xmlhttpRequest failed:', e && e.message ? e.message : e);
                    return false;
                }
            };

            // 1) Tampermonkey-safe script injection. This avoids page Trusted Types blocking script.src.
            try {
                if (typeof GM_addElement === 'function') {
                    const el = GM_addElement('script', {
                        src: JSZIP_URL,
                        async: false,
                        'data-gvf-jszip': '1'
                    });
                    if (el) {
                        el.onload = finishAfterLoad;
                        el.onerror = () => {
                            if (!fetchAndInjectText()) reject(new Error('Failed to load JSZip from CDN.'));
                        };
                        return;
                    }
                }
            } catch (e) {
                logW('[GVF JSZip] GM_addElement src blocked, trying text injection:', e && e.message ? e.message : e);
            }

            // 2) CSP/Trusted-Types safe fallback: download via userscript API, inject as textContent.
            if (fetchAndInjectText()) return;

            // 3) Last fallback for pages without Trusted Types restrictions.
            try {
                const s = document.createElement('script');
                s.dataset.gvfJszip = '1';
                s.setAttribute('data-gvf-jszip', '1');
                s.async = true;

                // Trusted Types may throw here. Keep this as final fallback only.
                s.src = JSZIP_URL;

                s.onload = finishAfterLoad;
                s.onerror = () => reject(new Error('Failed to load JSZip from CDN.'));
                (document.head || document.documentElement).appendChild(s);
            } catch (e) {
                reject(new Error('Failed to load JSZip because this page requires TrustedScriptURL assignment.'));
            }
        });

        return _jszipPromise;
    }

    // -------------------------
    // PNG -> 4x5 Matrix (Least Squares)
    // Supports tiled 2D LUT layouts (e.g. 512x512 => LUT_SIZE=64, tiles 8x8).
    // -------------------------
    function detectTiledLutLayout(w, h) {
        const candidates = [16, 32, 64, 128];
        for (const lutSize of candidates) {
            if ((w % lutSize) !== 0 || (h % lutSize) !== 0) continue;
            const tilesX = w / lutSize;
            const tilesY = h / lutSize;
            if (tilesX * tilesY !== lutSize) continue;
            return { lutSize, tilesX, tilesY };
        }
        return null;
    }

    function imgDataGetRGBA(imgData, x, y) {
        const i = (y * imgData.width + x) * 4;
        return [
            imgData.data[i] / 255,
            imgData.data[i + 1] / 255,
            imgData.data[i + 2] / 255,
            imgData.data[i + 3] / 255
        ];
    }

    function lutSampleTiled(imgData, r, g, b, layout, flipY) {
        const { lutSize, tilesX } = layout;
        r = clamp(r, 0, 1); g = clamp(g, 0, 1); b = clamp(b, 0, 1);

        const lerp = (a, c, t) => a + (c - a) * t;

        const bf = b * (lutSize - 1);
        const b0 = Math.floor(bf);
        const b1 = Math.min(b0 + 1, lutSize - 1);
        const bt = bf - b0;

        const sampleSlice = (bslice) => {
            const tileX = bslice % tilesX;
            const tileY = Math.floor(bslice / tilesX);

            const xf = r * (lutSize - 1);
            const yf = g * (lutSize - 1);
            const x0 = Math.floor(xf), x1 = Math.min(x0 + 1, lutSize - 1);
            const y0 = Math.floor(yf), y1 = Math.min(y0 + 1, lutSize - 1);
            const tx = xf - x0, ty = yf - y0;

            const px = (ix, iy) => {
                let x = tileX * lutSize + ix;
                let y = tileY * lutSize + iy;
                if (flipY) y = (imgData.height - 1) - y;
                return imgDataGetRGBA(imgData, x, y);
            };

            const c00 = px(x0, y0), c10 = px(x1, y0), c01 = px(x0, y1), c11 = px(x1, y1);

            const out = [0,0,0];
            for (let i = 0; i < 3; i++) {
                const c0 = lerp(c00[i], c10[i], tx);
                const c1 = lerp(c01[i], c11[i], tx);
                out[i] = lerp(c0, c1, ty);
            }
            return out;
        };

        const c0 = sampleSlice(b0);
        const c1 = sampleSlice(b1);
        return [lerp(c0[0], c1[0], bt), lerp(c0[1], c1[1], bt), lerp(c0[2], c1[2], bt)];
    }

    function invert4x4(A) {
        const M = A.map(r => r.slice());
        const I = [
            [1,0,0,0],
            [0,1,0,0],
            [0,0,1,0],
            [0,0,0,1],
        ];

        for (let col = 0; col < 4; col++) {
            let piv = col;
            let pivVal = Math.abs(M[piv][col]);
            for (let r = col + 1; r < 4; r++) {
                const v = Math.abs(M[r][col]);
                if (v > pivVal) { pivVal = v; piv = r; }
            }
            if (pivVal < 1e-12) throw new Error('Matrix inversion failed (singular).');

            if (piv !== col) {
                [M[col], M[piv]] = [M[piv], M[col]];
                [I[col], I[piv]] = [I[piv], I[col]];
            }

            const pivot = M[col][col];
            for (let j = 0; j < 4; j++) { M[col][j] /= pivot; I[col][j] /= pivot; }

            for (let r = 0; r < 4; r++) {
                if (r === col) continue;
                const f = M[r][col];
                for (let j = 0; j < 4; j++) {
                    M[r][j] -= f * M[col][j];
                    I[r][j] -= f * I[col][j];
                }
            }
        }
        return I;
    }

    function fitAffineRGB(X, Y) {
        return fitAffineRGBWeighted(X, Y, null);
    }

    function fitAffineRGBWeighted(X, Y, W) {
        const XtX = [
            [0,0,0,0],
            [0,0,0,0],
            [0,0,0,0],
            [0,0,0,0],
        ];
        const XtY = [
            [0,0,0],
            [0,0,0],
            [0,0,0],
            [0,0,0],
        ];

        for (let i = 0; i < X.length; i++) {
            const x = X[i];
            const y = Y[i];
            const w = W ? Math.max(0, Number(W[i]) || 0) : 1.0;
            if (w <= 0) continue;
            for (let a = 0; a < 4; a++) {
                for (let b = 0; b < 4; b++) XtX[a][b] += w * x[a] * x[b];
                XtY[a][0] += w * x[a] * y[0];
                XtY[a][1] += w * x[a] * y[1];
                XtY[a][2] += w * x[a] * y[2];
            }
        }

        const inv = invert4x4(XtX);

        const M = [
            [0,0,0],
            [0,0,0],
            [0,0,0],
            [0,0,0],
        ];
        for (let i = 0; i < 4; i++) {
            for (let k = 0; k < 3; k++) {
                let sum = 0;
                for (let j = 0; j < 4; j++) sum += inv[i][j] * XtY[j][k];
                M[i][k] = sum;
            }
        }
        return M;
    }

    function buildMatrix4x5FromAffine(M4x3) {
        return [
            M4x3[0][0], M4x3[1][0], M4x3[2][0], 0.0, M4x3[3][0],
            M4x3[0][1], M4x3[1][1], M4x3[2][1], 0.0, M4x3[3][1],
            M4x3[0][2], M4x3[1][2], M4x3[2][2], 0.0, M4x3[3][2],
            0.0,       0.0,       0.0,       1.0, 0.0
        ];
    }

    function _lutSrgbToLinear(v) { return (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }
    function _lutLinearToSrgb(v) { return (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1/2.4) - 0.055); }

    function buildSamplesGrid(samplesPerAxis, linearizeIn) {
        const X = [];
        for (let bi = 0; bi < samplesPerAxis; bi++) {
            for (let gi = 0; gi < samplesPerAxis; gi++) {
                for (let ri = 0; ri < samplesPerAxis; ri++) {
                    let r = ri / (samplesPerAxis - 1);
                    let g = gi / (samplesPerAxis - 1);
                    let b = bi / (samplesPerAxis - 1);
                    if (linearizeIn) {
                        r = _lutSrgbToLinear(r);
                        g = _lutSrgbToLinear(g);
                        b = _lutSrgbToLinear(b);
                    }
                    X.push([r, g, b, 1.0]);
                }
            }
        }
        return X;
    }

    async function pngFileToMatrix4x5(file, opts = {}) {
        const flipY = !!opts.flipY;
        const linearizeIn = !!opts.linearizeIn;
        const delinearizeOut = !!opts.delinearizeOut;
        const samplesPerAxis = clamp(Number(opts.samplesPerAxis || 11), 5, 25);

        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.decoding = 'async';
            img.src = url;
            await new Promise((resolve, reject) => {
                img.onload = () => resolve();
                img.onerror = () => reject(new Error('Failed to load LUT PNG.'));
            });

            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;

            const layout = detectTiledLutLayout(w, h);
            if (!layout) throw new Error(`Unsupported LUT layout for ${w}x${h}. Expected tiled layout (e.g. 512x512 => LUT_SIZE=64 tiles 8x8).`);

            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) throw new Error('Canvas 2D context unavailable.');

            ctx.drawImage(img, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);

            const X = buildSamplesGrid(samplesPerAxis, linearizeIn);
            const Y = [];

            for (let i = 0; i < X.length; i++) {
                const x = X[i];
                const rgb = lutSampleTiled(imgData, x[0], x[1], x[2], layout, flipY);
                let out = rgb;
                if (delinearizeOut) out = [_lutLinearToSrgb(out[0]), _lutLinearToSrgb(out[1]), _lutLinearToSrgb(out[2])];
                Y.push(out);
            }

            const M4x3 = fitAffineRGB(X, Y);
            const m4x5 = buildMatrix4x5FromAffine(M4x3);

            return { matrix4x5: m4x5, layout, width: w, height: h };
        } finally {
            URL.revokeObjectURL(url);
        }
    }



    // -------------------------
    // CUBE 3D LUT (.cube) -> 4x5 matrix (row-major)
    // -------------------------

    function parseCubeText(text) {
        const lines = String(text || '').split(/\r?\n/);
        let size = 0;
        let domainMin = [0, 0, 0];
        let domainMax = [1, 1, 1];
        const data = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line || line.startsWith('#')) continue;

            const parts = line.split(/\s+/);
            if (parts[0] === 'TITLE') continue;

            if (parts[0] === 'LUT_3D_SIZE') {
                size = parseInt(parts[1], 10) || 0;
                continue;
            }
            if (parts[0] === 'DOMAIN_MIN' && parts.length >= 4) {
                domainMin = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
                continue;
            }
            if (parts[0] === 'DOMAIN_MAX' && parts.length >= 4) {
                domainMax = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
                continue;
            }

            // data line: r g b
            if (parts.length >= 3) {
                const r = Number(parts[0]), g = Number(parts[1]), b = Number(parts[2]);
                if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) data.push([r, g, b]);
            }
        }

        if (!size || data.length !== size * size * size) {
            throw new Error('Invalid .cube file: missing LUT_3D_SIZE or wrong data length.');
        }

        return { size, domainMin, domainMax, data };
    }

    function cubeSampleTrilinear(lut, r, g, b) {
        const size = lut.size;
        const data = lut.data;
        const dmin = lut.domainMin;
        const dmax = lut.domainMax;

        const scale = (v, mn, mx) => (v - mn) / (mx - mn);

        let rr = scale(r, dmin[0], dmax[0]);
        let gg = scale(g, dmin[1], dmax[1]);
        let bb = scale(b, dmin[2], dmax[2]);

        rr = clamp(rr, 0, 1);
        gg = clamp(gg, 0, 1);
        bb = clamp(bb, 0, 1);

        const rf = rr * (size - 1);
        const gf = gg * (size - 1);
        const bf = bb * (size - 1);

        const r0 = Math.floor(rf), r1 = Math.min(r0 + 1, size - 1);
        const g0 = Math.floor(gf), g1 = Math.min(g0 + 1, size - 1);
        const b0 = Math.floor(bf), b1 = Math.min(b0 + 1, size - 1);

        const tr = rf - r0;
        const tg = gf - g0;
        const tb = bf - b0;

        // .cube standard ordering: R fastest, then G, then B (same as: idx = r + size*g + size*size*b)
        const idx = (ri, gi, bi) => ri + size * gi + size * size * bi;

        const c000 = data[idx(r0, g0, b0)];
        const c100 = data[idx(r1, g0, b0)];
        const c010 = data[idx(r0, g1, b0)];
        const c110 = data[idx(r1, g1, b0)];
        const c001 = data[idx(r0, g0, b1)];
        const c101 = data[idx(r1, g0, b1)];
        const c011 = data[idx(r0, g1, b1)];
        const c111 = data[idx(r1, g1, b1)];

        const lerp = (a, c, t) => a + (c - a) * t;

        const out = [0, 0, 0];
        for (let i = 0; i < 3; i++) {
            const x00 = lerp(c000[i], c100[i], tr);
            const x10 = lerp(c010[i], c110[i], tr);
            const x01 = lerp(c001[i], c101[i], tr);
            const x11 = lerp(c011[i], c111[i], tr);
            const y0 = lerp(x00, x10, tg);
            const y1 = lerp(x01, x11, tg);
            out[i] = lerp(y0, y1, tb);
        }
        return out;
    }

    function cubeTextToMatrix4x5(text, samplesPerAxis = 11, opts = {}) {
        const linearizeIn = !!opts.linearizeIn;
        const delinearizeOut = !!opts.delinearizeOut;

        const lut = parseCubeText(text);
        const X = buildSamplesGrid(clamp(Number(samplesPerAxis || 11), 5, 25), linearizeIn);
        const Y = [];

        for (let i = 0; i < X.length; i++) {
            const x = X[i];
            let out = cubeSampleTrilinear(lut, x[0], x[1], x[2]);
            if (delinearizeOut) out = [_lutLinearToSrgb(out[0]), _lutLinearToSrgb(out[1]), _lutLinearToSrgb(out[2])];
            Y.push(out);
        }

        const M4x3 = fitAffineRGB(X, Y);
        return buildMatrix4x5FromAffine(M4x3);
    }

    async function cubeFileToMatrix4x5(file, opts = {}) {
        const samplesPerAxis = clamp(Number(opts.samplesPerAxis || 11), 5, 25);
        const linearizeIn = !!opts.linearizeIn;
        const delinearizeOut = !!opts.delinearizeOut;

        const text = await file.text();
        const m4x5 = cubeTextToMatrix4x5(text, samplesPerAxis, { linearizeIn, delinearizeOut });
        return { matrix4x5: m4x5, size: (parseCubeText(text).size || 0) };
    }

    // -------------------------
    // Magic Bullet Looks (.MBLook / MBL2) -> 4x5 matrix (row-major)
    // -------------------------
    // MBLook stores the baked look as an embedded RGB 3D LUT. Current MBL2 files
    // use a little-endian Float32 RGB table inside a `lutc` block. We locate the
    // LUT descriptor instead of depending on preset/tool names, so looks created
    // with different Magic Bullet tools can still be imported.

    function _mblookAsciiAt(u8, offset, text) {
        if (!u8 || offset < 0 || offset + text.length > u8.length) return false;
        for (let i = 0; i < text.length; i++) {
            if (u8[offset + i] !== text.charCodeAt(i)) return false;
        }
        return true;
    }

    function _mblookReadName(u8) {
        // MBL2 tail commonly contains: name + BE length metadata + UTF-8 preset name.
        // Name extraction is cosmetic only; import never depends on it.
        try {
            const dec = new TextDecoder('utf-8', { fatal: false });
            for (let i = Math.max(0, u8.length - 2048); i <= u8.length - 12; i++) {
                if (!_mblookAsciiAt(u8, i, 'name')) continue;
                const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
                const blockLen = dv.getUint32(i + 4, false);
                const strLen = dv.getUint32(i + 8, false);
                if (blockLen < 4 || strLen < 1 || strLen > 512 || i + 12 + strLen > u8.length) continue;
                const raw = u8.slice(i + 12, i + 12 + strLen);
                const name = dec.decode(raw).replace(/\0+$/g, '').trim();
                if (name) return name;
            }
        } catch (_) { }
        return '';
    }

    function _mblookReadCstaGrade(u8) {
        // Magic Bullet Looks keeps the editable grade/tool state separately from the
        // generic embedded `lutc` table. In current MBL2 files the Colorista/custom
        // grade block is tagged `csta`. The first 9 BE Float64 values after its header
        // are three RGB triplets (shadow / mid / highlight style controls).
        // Collapse those controls to one RGB gain triplet for the 4x5 approximation.
        try {
            const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
            let best = null;
            for (let i = 0; i <= u8.length - 120; i++) {
                if (!_mblookAsciiAt(u8, i, 'csta')) continue;
                if (dv.getUint32(i + 4, false) !== 4) continue;

                // Known csta layout used by the supplied Magic Bullet Looks files:
                // +8  uint32 version/tool id
                // +12..+35 metadata / doubles
                // +36  nine BE Float64 RGB control values
                const vals = [];
                let ok = true;
                for (let k = 0; k < 9; k++) {
                    const v = dv.getFloat64(i + 36 + k * 8, false);
                    if (!Number.isFinite(v) || v < 0.05 || v > 4.0) { ok = false; break; }
                    vals.push(v);
                }
                if (!ok) continue;

                const groups = [vals.slice(0,3), vals.slice(3,6), vals.slice(6,9)];
                // Midtones dominate normal footage; shadows/highlights still contribute.
                const weights = [0.20, 0.55, 0.25];
                const rawGain = [0,0,0];
                for (let c = 0; c < 3; c++) {
                    for (let g = 0; g < 3; g++) rawGain[c] += groups[g][c] * weights[g];
                }

                // Remove overall exposure so only the intended colour cast is added.
                const mean = (rawGain[0] + rawGain[1] + rawGain[2]) / 3 || 1;
                let gain = rawGain.map(v => v / mean);

                // A single 4x5 matrix otherwise under-represents the visible tint from
                // the original multi-zone grade. Expand chroma around neutral while
                // keeping exposure centred. This is intentionally bounded.
                const CAST_STRENGTH = 1.85;
                gain = gain.map(v => clamp(1 + (v - 1) * CAST_STRENGTH, 0.45, 1.75));

                const spread = Math.max(...gain) - Math.min(...gain);
                if (!best || spread > best.spread) best = { values: vals, rawGain, gain, spread };
            }
            return best;
        } catch (_) { return null; }
    }

    function _mblookReadToolState(u8) {
        // MBL2 presets are not uniform: some place `tool` records directly after #tls,
        // others insert `cust`, labels or other metadata between #tls and the first tool.
        // Scan the full #tls section for structurally valid tool records instead of
        // assuming a contiguous sequence. This makes old/default Magic Bullet packs work.
        try {
            const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
            let tls = -1;
            for (let i = 0; i <= u8.length - 12; i++) {
                if (_mblookAsciiAt(u8, i, '#tls')) { tls = i; break; }
            }
            if (tls < 0) return null;

            const headerLen = dv.getUint32(tls + 4, false);
            const declaredCount = dv.getUint32(tls + 8, false);
            if (headerLen !== 4 || declaredCount > 512) return null;

            // Tool section normally ends at the trailing name/meta area. If no name tag
            // is found, scan to EOF. Validate every candidate before accepting it.
            let scanEnd = u8.length;
            for (let i = tls + 12; i <= u8.length - 12; i++) {
                if (_mblookAsciiAt(u8, i, 'name')) { scanEnd = i; break; }
            }

            const tools = [];
            let off = tls + 12;
            while (off + 20 <= scanEnd) {
                if (!_mblookAsciiAt(u8, off, 'tool')) { off++; continue; }

                const blockLen = dv.getUint32(off + 4, false);
                if (blockLen < 12 || blockLen > (scanEnd - off - 8)) { off += 4; continue; }

                const idBytes = [u8[off+8], u8[off+9], u8[off+10], u8[off+11]];
                if (!idBytes.every(c => c >= 32 && c <= 126)) { off += 4; continue; }
                const id = String.fromCharCode(...idBytes);
                const version = dv.getUint32(off + 12, false);
                const count = dv.getUint32(off + 16, false);
                if (count > 1024 || 12 + count * 8 > blockLen) { off += 4; continue; }

                const values = [];
                let ok = true;
                for (let k = 0; k < count; k++) {
                    const v = dv.getFloat64(off + 20 + k * 8, false);
                    if (!Number.isFinite(v)) { ok = false; break; }
                    values.push(v);
                }
                if (ok) tools.push({ id, version, values });

                // Jump over a validated record. This still allows metadata between tools.
                off += 8 + blockLen;
            }

            return tools.length ? { tools, count: tools.length, declaredCount } : null;
        } catch (_) { return null; }
    }

    function _mblookMatrixIdentity() {
        return [
            1,0,0,0,0,
            0,1,0,0,0,
            0,0,1,0,0,
            0,0,0,1,0
        ];
    }

    function _mblookMatrixMultiply(a, b) {
        const out = new Array(20).fill(0);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                let s = 0;
                for (let k = 0; k < 4; k++) s += a[r*5+k] * b[k*5+c];
                out[r*5+c] = s;
            }
            let o = a[r*5+4];
            for (let k = 0; k < 4; k++) o += a[r*5+k] * b[k*5+4];
            out[r*5+4] = o;
        }
        return out;
    }

    function _mblookGainMatrix(g) {
        const r = clamp(Number(g[0]) || 1, 0.25, 2.5);
        const gg = clamp(Number(g[1]) || 1, 0.25, 2.5);
        const b = clamp(Number(g[2]) || 1, 0.25, 2.5);
        return [
            r,0,0,0,0,
            0,gg,0,0,0,
            0,0,b,0,0,
            0,0,0,1,0
        ];
    }

    function _mblookExposureMatrix(stops) {
        const s = clamp(Number(stops) || 0, -8, 8);
        const k = Math.pow(2, s);
        return [
            k,0,0,0,0,
            0,k,0,0,0,
            0,0,k,0,0,
            0,0,0,1,0
        ];
    }

    function _mblookSaturationMatrix(s) {
        s = Number(s);
        if (!Number.isFinite(s)) s = 1;
        s = clamp(s, 0, 3);
        const lr = 0.2126, lg = 0.7152, lb = 0.0722;
        return [
            lr*(1-s)+s, lg*(1-s),   lb*(1-s),   0,0,
            lr*(1-s),   lg*(1-s)+s, lb*(1-s),   0,0,
            lr*(1-s),   lg*(1-s),   lb*(1-s)+s, 0,0,
            0,0,0,1,0
        ];
    }


    function _mblookHueRotateMatrix(deg) {
        // SVG/CSS hue-rotation approximation. Useful for legacy HSL tools when their
        // per-hue edits have to be collapsed to one affine 4x5 matrix.
        const a = (Number(deg) || 0) * Math.PI / 180;
        const c = Math.cos(a), sn = Math.sin(a);
        return [
            0.213 + c*0.787 - sn*0.213, 0.715 - c*0.715 - sn*0.715, 0.072 - c*0.072 + sn*0.928, 0,0,
            0.213 - c*0.213 + sn*0.143, 0.715 + c*0.285 + sn*0.140, 0.072 - c*0.072 - sn*0.283, 0,0,
            0.213 - c*0.213 - sn*0.787, 0.715 - c*0.715 + sn*0.715, 0.072 + c*0.928 + sn*0.072, 0,0,
            0,0,0,1,0
        ];
    }

    function _mblookBrightnessMatrix(delta) {
        const d = clamp(Number(delta) || 0, -1, 1);
        return [
            1,0,0,0,d,
            0,1,0,0,d,
            0,0,1,0,d,
            0,0,0,1,0
        ];
    }

    function _mblookNormalizeWheel(rgb) {
        const v = [Number(rgb[0]), Number(rgb[1]), Number(rgb[2])];
        if (!v.every(Number.isFinite)) return [1,1,1];
        const mean = (v[0] + v[1] + v[2]) / 3;
        if (Math.abs(mean) < 1e-8) return [1,1,1];
        // Magic Bullet wheel RGB values are centered around a neutral gray. Remove
        // luminance and preserve only chromatic direction before converting to gains.
        return v.map(x => clamp(1 + ((x / mean) - 1) * 1.65, 0.35, 2.0));
    }

    function _mblook4WayMatrix(v) {
        // `4way` (Magic Bullet 4-Way Color Corrector) stores four wheel records:
        // amount + RGB, repeated four times. A 4x5 matrix cannot reproduce the original
        // shadow/midtone/highlight masks, so combine the wheels using tonal weights and
        // retain the dominant chromatic direction instead of dropping the tool entirely.
        const vals = Array.isArray(v) ? v : [];
        if (vals.length < 18) return _mblookMatrixIdentity();
        const wheels = [
            { amount: Number(vals[2]),  rgb: vals.slice(3,6),   weight: 0.28 },
            { amount: Number(vals[6]),  rgb: vals.slice(7,10),  weight: 0.34 },
            { amount: Number(vals[10]), rgb: vals.slice(11,14), weight: 0.28 },
            { amount: Number(vals[14]), rgb: vals.slice(15,18), weight: 0.10 }
        ];
        let logGain = [0,0,0], total = 0;
        for (const w of wheels) {
            const amount = clamp((Number.isFinite(w.amount) ? w.amount : 100) / 100, 0, 2);
            const g = _mblookNormalizeWheel(w.rgb);
            const ww = w.weight * amount;
            total += ww;
            for (let c = 0; c < 3; c++) logGain[c] += Math.log(Math.max(1e-5, g[c])) * ww;
        }
        if (total <= 0) return _mblookMatrixIdentity();
        let gain = logGain.map(x => Math.exp(x / total));
        const mean = (gain[0] + gain[1] + gain[2]) / 3 || 1;
        gain = gain.map(x => clamp(x / mean, 0.45, 1.75));
        return _mblookGainMatrix(gain);
    }

    function _mblookRhslMatrix(v) {
        // `rhsl` = ranged HSL. 27 values are three 9-sector banks (Hue/Saturation/Lightness).
        // Sector-selective HSL is non-linear; derive a perceptual global approximation for 4x5.
        const vals = Array.isArray(v) ? v.map(Number) : [];
        if (vals.length < 27) return _mblookMatrixIdentity();
        const bank = (start) => vals.slice(start, start + 9).filter(Number.isFinite);
        const h = bank(0), sat = bank(9), lum = bank(18);
        const robust = (a) => {
            const nz = a.filter(x => Math.abs(x) > 1e-7);
            if (!nz.length) return 0;
            // Keep stronger sector edits visible without letting one extreme value fully dominate.
            const meanAll = a.reduce((q,x)=>q+x,0) / a.length;
            const meanNz = nz.reduce((q,x)=>q+x,0) / nz.length;
            return meanAll * 0.45 + meanNz * 0.55;
        };
        const hueDeg = clamp(robust(h) * 0.35, -45, 45);
        const satScale = clamp(1 + robust(sat) / 160, 0.25, 2.0);
        const lightDelta = clamp(robust(lum) / 500, -0.20, 0.20);
        let m = _mblookMatrixIdentity();
        if (Math.abs(hueDeg) > 1e-6) m = _mblookMatrixMultiply(_mblookHueRotateMatrix(hueDeg), m);
        if (Math.abs(satScale - 1) > 1e-6) m = _mblookMatrixMultiply(_mblookSaturationMatrix(satScale), m);
        if (Math.abs(lightDelta) > 1e-6) m = _mblookMatrixMultiply(_mblookBrightnessMatrix(lightDelta), m);
        return m;
    }

    function _mblookLogColorMatrix(v) {
        // `logc` carries a normalized color control plus strength/enable values. Preserve
        // its visible color bias as a bounded gain. This is intentionally conservative.
        const vals = Array.isArray(v) ? v.map(Number) : [];
        if (vals.length < 3) return _mblookMatrixIdentity();
        const rgb = [vals[0], vals[1], vals[2]];
        if (!rgb.every(Number.isFinite)) return _mblookMatrixIdentity();
        const mean = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1;
        const strength = vals.length > 4 && Number.isFinite(vals[4]) ? clamp(vals[4], 0, 1) : 1;
        const gain = rgb.map(x => clamp(1 + ((x / mean) - 1) * 0.38 * strength, 0.65, 1.45));
        return _mblookGainMatrix(gain);
    }

    function _mblookContrastMatrix(amount, pivot = 0.18) {
        const c = clamp(Number(amount) || 1, 0.25, 2.5);
        const p = clamp(Number(pivot) || 0.18, 0, 1);
        const o = p * (1 - c);
        return [
            c,0,0,0,o,
            0,c,0,0,o,
            0,0,c,0,o,
            0,0,0,1,0
        ];
    }

    function _mblookFilmPrintMatrix(v) {
        // Legacy `filp` = Film Print. Parameter order observed in MBL2 presets:
        // stock, temperature, tint, exposure, contrast, saturation, skin tone,
        // vintage/modern, grain, strength. Grain is spatial and cannot be put in 4x5.
        const vals = Array.isArray(v) ? v : [];
        const stock = clamp(Math.round(Number(vals[0]) || 0), 0, 3);
        const temperature = clamp(Number(vals[1]) || 0, -100, 100);
        const tint = clamp(Number(vals[2]) || 0, -100, 100);
        const exposure = clamp(Number(vals[3]) || 0, -8, 8);
        const contrastCtl = clamp(Number(vals[4]) || 0, -100, 100);
        const saturationCtl = clamp(Number(vals[5]) || 0, -100, 200);
        const vintage = clamp(Number(vals[7]) || 0, -100, 100);
        const strength = clamp((vals[9] == null ? 100 : Number(vals[9])) / 100, 0, 1);

        // 4x5 affine approximations of the four print-stock families.
        const stockDefs = [
            { c: 1.14, sat: 1.08, gain: [1.035, 1.000, 0.970], off: [-0.015, -0.017, 0.003] },
            { c: 1.09, sat: 1.05, gain: [1.025, 1.000, 0.978], off: [-0.010, -0.012, 0.003] },
            { c: 1.11, sat: 1.06, gain: [0.990, 1.015, 1.025], off: [-0.008, -0.006, 0.008] },
            { c: 1.08, sat: 1.04, gain: [0.995, 1.010, 1.018], off: [-0.006, -0.005, 0.006] }
        ];
        const d = stockDefs[stock] || stockDefs[0];

        let fm = _mblookMatrixIdentity();
        fm = _mblookMatrixMultiply(_mblookContrastMatrix(d.c * (1 + contrastCtl / 250)), fm);
        fm = _mblookMatrixMultiply(_mblookSaturationMatrix(d.sat * (1 + saturationCtl / 100)), fm);

        const tempK = temperature / 100;
        const tintK = tint / 100;
        const gain = [
            d.gain[0] * (1 + 0.12*tempK + 0.07*tintK),
            d.gain[1] * (1 - 0.10*tintK),
            d.gain[2] * (1 - 0.12*tempK + 0.07*tintK)
        ];
        const gm = _mblookGainMatrix(gain);
        gm[4]  = d.off[0];
        gm[9]  = d.off[1];
        gm[14] = d.off[2];
        fm = _mblookMatrixMultiply(gm, fm);

        if (Math.abs(exposure) > 1e-9) fm = _mblookMatrixMultiply(_mblookExposureMatrix(exposure), fm);

        if (vintage < 0) {
            fm = _mblookMatrixMultiply(_mblookSaturationMatrix(1 + vintage * 0.0045), fm);
        } else if (vintage > 0) {
            const k = vintage / 100;
            const modern = [
                1 + 0.05*k, 0, 0, 0, 0.006*k,
                0, 1, 0, 0, 0,
                0, 0, 1 + 0.05*k, 0, -0.006*k,
                0,0,0,1,0
            ];
            fm = _mblookMatrixMultiply(modern, fm);
        }

        if (strength >= 0.999) return fm;
        const id = _mblookMatrixIdentity();
        return fm.map((x, i) => id[i] + (x - id[i]) * strength);
    }

    function _mblookColorTripletsToGain(vals, start, strength) {
        if (!Array.isArray(vals) || vals.length < start + 9) return [1,1,1];
        const avg = [0,0,0];
        for (let zone = 0; zone < 3; zone++) {
            for (let c = 0; c < 3; c++) avg[c] += Number(vals[start + zone*3 + c]) || 1;
        }
        for (let c = 0; c < 3; c++) avg[c] /= 3;
        const mean = (avg[0] + avg[1] + avg[2]) / 3 || 1;
        return avg.map(v => clamp(1 + ((v / mean) - 1) * strength, 0.45, 1.75));
    }


    function _mblookCstaMatrix(grade) {
        if (!grade || !Array.isArray(grade.gain) || grade.gain.length !== 3) return _mblookMatrixIdentity();
        return _mblookGainMatrix(grade.gain);
    }

    function _mblookColorFilterMatrix(rgb, amount = 1) {
        const c = (Array.isArray(rgb) ? rgb : [1,1,1]).map(v => clamp(Number(v) || 0, 0.001, 4));
        const mean = (c[0] + c[1] + c[2]) / 3 || 1;
        const a = clamp(Number(amount) || 0, 0, 1);
        const gain = c.map(v => clamp(1 + ((v / mean) - 1) * a, 0.35, 2.25));
        return _mblookGainMatrix(gain);
    }

    function _mblookDuotoneMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 9) return _mblookMatrixIdentity();
        // Observed default-preset layout: light RGB, light amount, dark RGB,
        // dark amount, overall blend. A linear luma mapping is exactly representable
        // by a 4x5 matrix and keeps the intended two-colour character.
        const hi = [a[0], a[1], a[2]].map(x => clamp(Number.isFinite(x) ? x : 1, 0, 2));
        const lo = [a[4], a[5], a[6]].map(x => clamp(Number.isFinite(x) ? x : 0, 0, 2));
        const blend = clamp((Number.isFinite(a[8]) ? a[8] : 100) / 100, 0, 1);
        const lr = 0.2126, lg = 0.7152, lb = 0.0722;
        const id = _mblookMatrixIdentity();
        const out = new Array(20).fill(0);
        for (let row = 0; row < 3; row++) {
            const d = hi[row] - lo[row];
            out[row*5+0] = (1-blend) * id[row*5+0] + blend * d * lr;
            out[row*5+1] = (1-blend) * id[row*5+1] + blend * d * lg;
            out[row*5+2] = (1-blend) * id[row*5+2] + blend * d * lb;
            out[row*5+3] = 0;
            out[row*5+4] = blend * lo[row];
        }
        out[15]=0; out[16]=0; out[17]=0; out[18]=1; out[19]=0;
        return out;
    }

    function _mblookFilnMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 9) return _mblookMatrixIdentity();
        // Film Negative presets expose stock + exposure/contrast/saturation/temperature-like
        // controls. This is necessarily an affine approximation of the original film curve.
        const stock = clamp(Math.round(a[0] || 0), 0, 32);
        const exposure = clamp(a[1] || 0, -6, 6) * 0.20;
        const contrast = clamp(1 + (a[4] || 0) / 180, 0.55, 1.65);
        const sat = clamp((a[5] || 100) / 100, 0, 1.8);
        const temp = clamp((a[6] || 0) / 100, -1, 1);
        const strength = clamp((a[8] == null ? 100 : a[8]) / 100, 0, 1);
        const stockBias = ((stock % 5) - 2) * 0.006;

        let m = _mblookMatrixIdentity();
        m = _mblookMatrixMultiply(_mblookExposureMatrix(exposure), m);
        m = _mblookMatrixMultiply(_mblookContrastMatrix(contrast, 0.22), m);
        m = _mblookMatrixMultiply(_mblookSaturationMatrix(sat), m);
        m = _mblookMatrixMultiply(_mblookGainMatrix([
            1 + 0.10*temp + stockBias,
            1,
            1 - 0.10*temp - stockBias
        ]), m);
        if (strength >= 0.999) return m;
        const id = _mblookMatrixIdentity();
        return m.map((x,i) => id[i] + (x-id[i])*strength);
    }

    function _mblookMojoMatrix(v, modern = false) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 3) return _mblookMatrixIdentity();
        const amount = clamp((a[0] || 0) / 100, 0, 1.5);
        const warm = clamp((a[1] || 0) / 100, -1.5, 1.5);
        const tint = clamp((a[2] || 0) / 100, -1.5, 1.5);
        const satCtl = a.length > 5 ? clamp((a[5] || 50) / 50, 0.25, 2.0) : 1;
        const strength = a.length > 10 ? clamp((a[10] || 100) / 100, 0, 1) : Math.min(1, amount || 1);
        let m = _mblookMatrixIdentity();
        m = _mblookMatrixMultiply(_mblookSaturationMatrix(clamp(1 + (satCtl-1)*0.35 + amount*0.12, 0.5, 1.6)), m);
        m = _mblookMatrixMultiply(_mblookGainMatrix([
            1 + warm*0.10*strength + tint*0.035*strength,
            1 - tint*0.07*strength,
            1 - warm*0.10*strength + tint*0.035*strength
        ]), m);
        if (modern) m = _mblookMatrixMultiply(_mblookContrastMatrix(1 + amount*0.10, 0.22), m);
        return m;
    }

    function _mblookPopMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        const amount = clamp((a[0] || 0) / 100, 0, 2);
        const sat = a.length > 1 ? clamp((a[1] || 100) / 100, 0.25, 2.5) : 1;
        let m = _mblookMatrixIdentity();
        m = _mblookMatrixMultiply(_mblookContrastMatrix(1 + amount*0.18, 0.28), m);
        m = _mblookMatrixMultiply(_mblookSaturationMatrix(1 + (sat-1)*0.55 + amount*0.08), m);
        return m;
    }

    function _mblookBleachBypassMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        const amount = clamp((a[0] == null ? 100 : a[0]) / 100, 0, 1);
        let m = _mblookMatrixIdentity();
        m = _mblookMatrixMultiply(_mblookSaturationMatrix(1 - 0.72*amount), m);
        m = _mblookMatrixMultiply(_mblookContrastMatrix(1 + 0.32*amount, 0.30), m);
        return m;
    }

    function _mblookContrastToolMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        const raw = Number.isFinite(a[0]) ? a[0] : 0;
        const pivot = Number.isFinite(a[1]) ? a[1] : 0.18;
        return _mblookContrastMatrix(clamp(1 + raw, 0.25, 2.5), pivot);
    }

    function _mblookHusaMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        let m = _mblookMatrixIdentity();
        if (Number.isFinite(a[0]) && Math.abs(a[0]) > 1e-6) m = _mblookMatrixMultiply(_mblookHueRotateMatrix(a[0]), m);
        if (Number.isFinite(a[1])) m = _mblookMatrixMultiply(_mblookSaturationMatrix(clamp(a[1]/100, 0, 2.5)), m);
        return m;
    }

    function _mblookCconMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        let m = _mblookMatrixIdentity();
        if (Number.isFinite(a[1])) m = _mblookMatrixMultiply(_mblookContrastMatrix(clamp(1 + a[1]*0.35, 0.5, 1.8), Number.isFinite(a[0]) ? a[0] : 0.18), m);
        if (a.length >= 5) m = _mblookMatrixMultiply(_mblookColorFilterMatrix([a[2],a[3],a[4]], 0.75), m);
        return m;
    }

    function _mblookWmclMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        const warm = clamp(a[0] || 0, -1.5, 1.5);
        const tint = clamp(a[1] || 0, -1.5, 1.5);
        const cool = clamp(a[2] || 0, -1.5, 1.5);
        return _mblookGainMatrix([
            clamp(1 + warm*0.12 - cool*0.04 + tint*0.03, 0.65, 1.45),
            clamp(1 - tint*0.08, 0.65, 1.45),
            clamp(1 - warm*0.12 + cool*0.10 + tint*0.03, 0.65, 1.45)
        ]);
    }

    function _mblookHazeMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 11) return _mblookMatrixIdentity();
        const amount = clamp((a[0] || 0) / 100, 0, 1);
        return _mblookColorFilterMatrix([a[8],a[9],a[10]], amount * 0.35);
    }

    function _mblookDiffusionMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 9) return _mblookMatrixIdentity();
        const amount = clamp((a[0] || 0) / 100, 0, 1);
        return _mblookColorFilterMatrix([a[6],a[7],a[8]], amount * 0.20);
    }

    function _mblookGenericFilterMatrix(v) {
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 4) return _mblookMatrixIdentity();
        return _mblookColorFilterMatrix([a[0],a[1],a[2]], clamp(a[3],0,1));
    }

    function _mblookCstaToolMatrix(v) {
        // Colorista (`csta`) is one of the most common editable tools in MBLook files.
        // Its values are stored directly in the tool record, so this must be driven by
        // the current numbers rather than by a preset name. This is important for files
        // that were opened in Magic Bullet Looks, changed slightly, and saved again.
        const a = Array.isArray(v) ? v.map(Number) : [];
        if (a.length < 12) return _mblookMatrixIdentity();

        let m = _mblookMatrixIdentity();

        // Three RGB triplets at 3..11 carry the main tonal colour bias. Collapse the
        // three zones into one chromatic gain while removing global exposure.
        const gain = _mblookColorTripletsToGain(a, 3, 2.25);
        m = _mblookMatrixMultiply(_mblookGainMatrix(gain), m);

        // Value 12 is the master saturation in the supplied v4 Colorista blocks.
        if (Number.isFinite(a[12])) {
            const sat = clamp(a[12] / 100, 0, 2.5);
            m = _mblookMatrixMultiply(_mblookSaturationMatrix(sat), m);
        }

        // v4 Colorista blocks expose a 27-value ranged-HSL bank after the primary
        // controls. Preserve small user edits there as a global 4x5 approximation.
        if (a.length >= 40) {
            const hsl = a.slice(13, 40);
            m = _mblookMatrixMultiply(_mblookRhslMatrix(hsl), m);
        }

        return m;
    }

    function _mblookToolStateToMatrix4x5(toolState, opts = {}) {
        // Approximate the color-capable parts of legacy editable MBLook presets.
        // Spatial effects (grain, vignette, diffusion, sharpening) cannot be represented
        // by one SVG 4x5 color matrix and are deliberately ignored rather than rejected.
        const tools = (toolState && Array.isArray(toolState.tools)) ? toolState.tools : [];
        const lookName = String(opts.lookName || '').trim().toLowerCase();

        // Never special-case a preset by its name here. MBLook files are editable;
        // the same preset name can contain different values after the user changes it.
        // Always derive the matrix from the actual tool payload so small edits are kept.

        let m = _mblookMatrixIdentity();

        for (const tool of tools) {
            const id = String(tool.id || '');
            const v = tool.values || [];

            if (id === 'csta') {
                m = _mblookMatrixMultiply(_mblookCstaToolMatrix(v), m);
                continue;
            }

            if (id === 'expo') {
                m = _mblookMatrixMultiply(_mblookExposureMatrix(v[0]), m);
                continue;
            }

            if (id === '4way') {
                m = _mblookMatrixMultiply(_mblook4WayMatrix(v), m);
                continue;
            }

            if (id === 'rhsl') {
                m = _mblookMatrixMultiply(_mblookRhslMatrix(v), m);
                continue;
            }

            if (id === 'logc') {
                m = _mblookMatrixMultiply(_mblookLogColorMatrix(v), m);
                continue;
            }

            if (id === 'filp') {
                m = _mblookMatrixMultiply(_mblookFilmPrintMatrix(v), m);
                continue;
            }


            if (id === 'filn') {
                m = _mblookMatrixMultiply(_mblookFilnMatrix(v), m);
                continue;
            }

            if (id === 'cont') {
                m = _mblookMatrixMultiply(_mblookContrastToolMatrix(v), m);
                continue;
            }

            if (id === 'husa') {
                m = _mblookMatrixMultiply(_mblookHusaMatrix(v), m);
                continue;
            }

            if (id === 'duto') {
                m = _mblookMatrixMultiply(_mblookDuotoneMatrix(v), m);
                continue;
            }

            if (id === 'mjo2') {
                m = _mblookMatrixMultiply(_mblookMojoMatrix(v, true), m);
                continue;
            }

            if (id === 'mojo') {
                m = _mblookMatrixMultiply(_mblookMojoMatrix(v, false), m);
                continue;
            }

            if (id === 'popt' || id === 'pop2') {
                m = _mblookMatrixMultiply(_mblookPopMatrix(v), m);
                continue;
            }

            if (id === 'blby') {
                m = _mblookMatrixMultiply(_mblookBleachBypassMatrix(v), m);
                continue;
            }

            if (id === 'ccon') {
                m = _mblookMatrixMultiply(_mblookCconMatrix(v), m);
                continue;
            }

            if (id === 'wmcl') {
                m = _mblookMatrixMultiply(_mblookWmclMatrix(v), m);
                continue;
            }

            if (id === 'haze') {
                m = _mblookMatrixMultiply(_mblookHazeMatrix(v), m);
                continue;
            }

            if (id === 'diff') {
                m = _mblookMatrixMultiply(_mblookDiffusionMatrix(v), m);
                continue;
            }

            if (id === 'fltr') {
                m = _mblookMatrixMultiply(_mblookGenericFilterMatrix(v), m);
                continue;
            }

            if (id === 'mono' || id === '$mono') {
                let wr = Math.max(0, Number(v[0]) || 0.2126);
                let wg = Math.max(0, Number(v[1]) || 0.7152);
                let wb = Math.max(0, Number(v[2]) || 0.0722);
                const sum = wr + wg + wb || 1;
                wr /= sum; wg /= sum; wb /= sum;
                const mono = [
                    wr,wg,wb,0,0,
                    wr,wg,wb,0,0,
                    wr,wg,wb,0,0,
                    0,0,0,1,0
                ];
                m = _mblookMatrixMultiply(mono, m);
                continue;
            }

            if (id === 'satu' || id === '4satu') {
                const s = clamp((Number(v[0]) || 100) / 100, 0, 2.5);
                m = _mblookMatrixMultiply(_mblookSaturationMatrix(s), m);
                continue;
            }

            if (id === 'lgg2' || id === 'llgg2') {
                // Lift/Gamma/Gain carries three RGB triplets at indices 3..11.
                // Preserve chromatic direction, while removing global exposure.
                const gain = _mblookColorTripletsToGain(v, 3, 3.0);
                m = _mblookMatrixMultiply(_mblookGainMatrix(gain), m);
                continue;
            }

            if (id === '3wcc' || id === '|3wcc') {
                // 3-Way Color Corrector: shadow/mid/highlight RGB triplets at 4..12.
                const gain = _mblookColorTripletsToGain(v, 4, 2.2);
                m = _mblookMatrixMultiply(_mblookGainMatrix(gain), m);
                continue;
            }
        }
        return m;
    }

    function parseMbLookArrayBuffer(arrayBuffer) {
        const u8 = new Uint8Array(arrayBuffer || new ArrayBuffer(0));
        if (u8.length < 64 || !_mblookAsciiAt(u8, 0, 'MBL2')) {
            throw new Error('Invalid MBLook file: MBL2 header not found.');
        }

        const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
        const candidates = [];

        // Known baked-LUT descriptor layout relative to the nested `lutc` tag:
        // +0  'lutc'
        // +4  BE uint32 property length (=4)
        // +8  BE uint32 LUT type/version
        // +12 BE/opaque double parameter
        // +20 BE/opaque double parameter
        // +28 BE uint32 LUT edge size (commonly 32)
        // +32 LE float parameter (commonly gamma 2.2)
        // +36 little-endian Float32 RGB LUT data
        for (let i = 0; i <= u8.length - 40; i++) {
            if (!_mblookAsciiAt(u8, i, 'lutc')) continue;

            const propLen = dv.getUint32(i + 4, false);
            const lutType = dv.getUint32(i + 8, false);
            const size = dv.getUint32(i + 28, false);
            if (propLen !== 4 || size < 2 || size > 128) continue;

            const valueCount = size * size * size * 3;
            const dataOffset = i + 36;
            const byteCount = valueCount * 4;
            if (dataOffset + byteCount > u8.length) continue;

            // Validate sparse samples before accepting a candidate. This prevents a random
            // `lutc` string in metadata from being mistaken for the actual 3D table.
            let valid = true;
            const checkCount = Math.min(64, valueCount);
            for (let k = 0; k < checkCount; k++) {
                const idx = Math.floor((k / Math.max(1, checkCount - 1)) * (valueCount - 1));
                const v = dv.getFloat32(dataOffset + idx * 4, true);
                if (!Number.isFinite(v) || v < -0.25 || v > 2.0) { valid = false; break; }
            }
            if (!valid) continue;

            const data = new Float32Array(valueCount);
            for (let k = 0; k < valueCount; k++) data[k] = dv.getFloat32(dataOffset + k * 4, true);
            candidates.push({ size, data, dataOffset, lutType });
        }

        const toolState = _mblookReadToolState(u8);
        if (!candidates.length) {
            // Legacy/preset MBLook: valid MBL2 with editable `tool` blocks but without a
            // baked 3D `lutc`. These files are common in older Magic Bullet Looks packs.
            if (toolState && toolState.tools && toolState.tools.length) {
                return {
                    size: 0,
                    data: null,
                    dataOffset: -1,
                    lutType: 0,
                    name: _mblookReadName(u8),
                    cstaGrade: _mblookReadCstaGrade(u8),
                    toolState,
                    sourceType: 'tools'
                };
            }
            throw new Error('Unsupported MBLook file: no embedded RGB 3D LUT or editable tool stack was found.');
        }

        // Prefer the largest valid table if a file contains more than one `lutc` record.
        candidates.sort((a, b) => (b.size - a.size) || (b.data.length - a.data.length));
        const best = candidates[0];
        return { ...best, name: _mblookReadName(u8), cstaGrade: _mblookReadCstaGrade(u8), toolState, sourceType: 'lut' };
    }

    function mbLookSampleTrilinear(lut, r, g, b) {
        const size = lut.size;
        const data = lut.data;
        const rr = clamp(Number(r), 0, 1) * (size - 1);
        const gg = clamp(Number(g), 0, 1) * (size - 1);
        const bb = clamp(Number(b), 0, 1) * (size - 1);

        const r0 = Math.floor(rr), r1 = Math.min(r0 + 1, size - 1);
        const g0 = Math.floor(gg), g1 = Math.min(g0 + 1, size - 1);
        const b0 = Math.floor(bb), b1 = Math.min(b0 + 1, size - 1);
        const tr = rr - r0, tg = gg - g0, tb = bb - b0;

        // MBL2's baked LUT uses B fastest, then G, then R.
        const idx = (ri, gi, bi) => (bi + size * gi + size * size * ri) * 3;
        const read = (ri, gi, bi) => {
            const j = idx(ri, gi, bi);
            return [data[j], data[j + 1], data[j + 2]];
        };
        const c000 = read(r0, g0, b0), c100 = read(r1, g0, b0);
        const c010 = read(r0, g1, b0), c110 = read(r1, g1, b0);
        const c001 = read(r0, g0, b1), c101 = read(r1, g0, b1);
        const c011 = read(r0, g1, b1), c111 = read(r1, g1, b1);
        const lerp = (a, z, t) => a + (z - a) * t;

        const out = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
            const x00 = lerp(c000[c], c100[c], tr);
            const x10 = lerp(c010[c], c110[c], tr);
            const x01 = lerp(c001[c], c101[c], tr);
            const x11 = lerp(c011[c], c111[c], tr);
            out[c] = lerp(lerp(x00, x10, tg), lerp(x01, x11, tg), tb);
        }
        return out;
    }

    function mbLookToMatrix4x5(lut, samplesPerAxis = 11, opts = {}) {
        if (lut && (!lut.data || !lut.size) && lut.toolState) {
            let tm = _mblookToolStateToMatrix4x5(lut.toolState, { lookName: lut.name || '' });
            // Tool-stack MBLooks often keep the main Colorista/custom grade in `csta`.
            // The old path ignored it completely whenever no baked LUT was present.
            if (lut.cstaGrade) tm = _mblookMatrixMultiply(_mblookCstaMatrix(lut.cstaGrade), tm);
            return tm;
        }
        const linearizeIn = !!opts.linearizeIn;
        const delinearizeOut = !!opts.delinearizeOut;

        const X = [];
        const Y = [];
        const W = [];
        const pushSample = (r, g, b, w) => {
            const rr = linearizeIn ? _lutSrgbToLinear(clamp(r, 0, 1)) : clamp(r, 0, 1);
            const gg = linearizeIn ? _lutSrgbToLinear(clamp(g, 0, 1)) : clamp(g, 0, 1);
            const bb = linearizeIn ? _lutSrgbToLinear(clamp(b, 0, 1)) : clamp(b, 0, 1);
            let out = mbLookSampleTrilinear(lut, rr, gg, bb);
            if (delinearizeOut) out = [_lutLinearToSrgb(out[0]), _lutLinearToSrgb(out[1]), _lutLinearToSrgb(out[2])];
            X.push([rr, gg, bb, 1.0]);
            Y.push(out);
            W.push(Math.max(0.0001, Number(w) || 1));
        };

        // Perceptual weighted affine fit.
        // Plain global least-squares tends to wash out warm MBLook shadow tints when a
        // strongly non-linear 3D LUT is collapsed to a single 4x5 color matrix.
        // Bias the fit toward shadow neutrals and common footage mid-tones so looks such
        // as "red" / warm grades retain their visible cast after the approximation.
        const coarseN = clamp(Math.round(Number(samplesPerAxis || 11) * 0.65), 5, 9);
        for (let bi = 0; bi < coarseN; bi++) {
            for (let gi = 0; gi < coarseN; gi++) {
                for (let ri = 0; ri < coarseN; ri++) {
                    pushSample(
                        ri / (coarseN - 1),
                        gi / (coarseN - 1),
                        bi / (coarseN - 1),
                        0.1
                    );
                }
            }
        }

        // Heavily weight the neutral axis, especially in shadows/midtones.
        for (let i = 0; i <= 80; i++) {
            const t = i / 80;
            let w = 400;
            if (t < 0.45) w *= 1.5;
            if (t < 0.20) w *= 1.25;
            pushSample(t, t, t, w);
        }

        // Gentle weight on typical skin / warm mid-tone region.
        for (let ri = 0; ri <= 4; ri++) {
            for (let gi = 0; gi <= 4; gi++) {
                for (let bi = 0; bi <= 3; bi++) {
                    pushSample(
                        0.20 + (0.60 * ri / 4),
                        0.15 + (0.55 * gi / 4),
                        0.08 + (0.42 * bi / 3),
                        6.0
                    );
                }
            }
        }

        // Keep black / white / primary / secondary anchors in the system.
        [
            [0,0,0], [1,1,1],
            [1,0,0], [0,1,0], [0,0,1],
            [1,1,0], [1,0,1], [0,1,1]
        ].forEach(rgb => pushSample(rgb[0], rgb[1], rgb[2], 1.0));

        const M4x3 = fitAffineRGBWeighted(X, Y, W);

        // IMPORTANT: the embedded `lutc` table in MBL2 is not the complete editable
        // Magic Bullet look. The actual custom/Colorista tint is stored in `csta`.
        // Fold its RGB grade into the affine result so strong red/magenta looks remain
        // visibly strong after conversion to SVG feColorMatrix.
        let out4x5 = buildMatrix4x5FromAffine(M4x3);

        const grade = lut && lut.cstaGrade;
        if (grade) out4x5 = _mblookMatrixMultiply(_mblookCstaMatrix(grade), out4x5);

        // The embedded MBL2 LUT is frequently only a base table. Exposure, film print,
        // 4-way, ranged HSL and other editable tools live in the separate tool stack.
        // Compose their affine-compatible contribution as well instead of silently losing it.
        if (lut && lut.toolState && Array.isArray(lut.toolState.tools) && lut.toolState.tools.length) {
            const tm = _mblookToolStateToMatrix4x5(lut.toolState, { lookName: lut.name || '' });
            out4x5 = _mblookMatrixMultiply(tm, out4x5);
        }

        return out4x5;
    }

    async function mbLookFileToMatrix4x5(file, opts = {}) {
        const buf = await file.arrayBuffer();
        const lut = parseMbLookArrayBuffer(buf);
        const matrix4x5 = mbLookToMatrix4x5(lut, opts.samplesPerAxis || 11, opts);
        return { matrix4x5, size: lut.size, embeddedName: lut.name || '', lutType: lut.lutType, cstaGrade: lut.cstaGrade || null, sourceType: lut.sourceType || 'lut', toolCount: lut.toolState ? lut.toolState.count : 0 };
    }

    function matrixCopyNoBrackets(m20) {
        const arr = Array.isArray(m20) ? m20 : [];
        return arr.map(v => {
            const n = Number(v);
            if (!Number.isFinite(n)) return '0';
            // stable precision for copy/paste
            let s = n.toFixed(10);
            s = s.replace(/0+$/,'').replace(/\.$/,'');
            return s;
        }).join(', ');
    }

    function createNewUserProfile(name) {
        const now = Date.now();
        const newProfile = {
            id: 'profile_' + now + '_' + Math.random().toString(36).slice(2, 11),
            name: String(name || 'New profile').trim() || 'New profile',
            createdAt: now,
            updatedAt: now,
            settings: { ...getCurrentSettings() }
        };
        userProfiles = normalizeUserProfilesForStorage([...(Array.isArray(userProfiles) ? userProfiles : []), newProfile]);
        activeUserProfile = userProfiles.find(p => p.id === newProfile.id) || newProfile;
        saveUserProfiles();
        return activeUserProfile || newProfile;
    }

    function deleteUserProfile(profileId) {
        if (profileId === 'default') {
            log('Cannot delete standard profile');
            return false;
        }

        const index = userProfiles.findIndex(p => p.id === profileId);
        if (index !== -1) {
            userProfiles.splice(index, 1);

            // If active profile has been deleted, switch to default
            if (activeUserProfile && activeUserProfile.id === profileId) {
                switchToUserProfile('default');
            }

            saveUserProfiles();
            return true;
        }
        return false;
    }

    function switchToUserProfile(profileId) {
        const profile = userProfiles.find(p => p.id === profileId);
        if (!profile) {
            logW('Profile not found:', profileId);
            return false;
        }

        if (activeUserProfile && activeUserProfile.id === profile.id) {
            refreshUserProfileManagerUi();
            return true;
        }

        if (_autoSaveProfileTimer) {
            clearTimeout(_autoSaveProfileTimer);
            _autoSaveProfileTimer = null;
        }

        _isSwitchingUserProfile = true;
        try {
            activeUserProfile = profile;
            persistActiveUserProfileSelection(profile.id || 'default');
            try { localStorage.setItem(K.ACTIVE_USER_PROFILE, String(profile.id || 'default')); } catch (_) { }
            try { gmSet(K.ACTIVE_USER_PROFILE, String(profile.id || 'default')); } catch (_) { }
            applyUserProfileSettings(profile.settings || {});
        } finally {
            _isSwitchingUserProfile = false;
        }

        log('Switched to profile:', profile.name);

        showProfileNotification(profile.name);
        refreshUserProfileManagerUi();

        return true;
    }

    // Cycle to next profile (for Shift+Q)
    function cycleToNextProfile() {
        if (!userProfiles || userProfiles.length === 0) return;

        const currentIndex = userProfiles.findIndex(p => p.id === activeUserProfile?.id);
        if (currentIndex === -1) return;

        const nextIndex = (currentIndex + 1) % userProfiles.length;
        const nextProfile = userProfiles[nextIndex];

        switchToUserProfile(nextProfile.id);
    }

    // -------------------------
    // Profile Import / Export (ZIP per-profile JSON)
    // -------------------------
    function sanitizeProfileFilename(name) {
        const base = String(name || 'profile').trim() || 'profile';
        // Keep it Windows-safe and URL-safe
        const safe = base
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 80);
        return safe || 'profile';
    }

    function _u16le(v) { return [v & 255, (v >>> 8) & 255]; }
    function _u32le(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }

    // CRC32 (for ZIP)
    const _CRC32_TABLE = (() => {
        const t = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            t[i] = c >>> 0;
        }
        return t;
    })();

    function crc32(u8) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < u8.length; i++) c = _CRC32_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function makeZipBlob(fileEntries) {
        // Minimal ZIP writer (store-only, no compression).
        // fileEntries: [{name: "x.json", data: Uint8Array}]
        const parts = [];
        const cdParts = [];
        let offset = 0;

        const enc = new TextEncoder();

        for (const f of fileEntries) {
            const nameBytes = enc.encode(String(f.name || 'file.bin'));
            const dataBytes = (f.data instanceof Uint8Array) ? f.data : new Uint8Array(f.data || []);
            const c = crc32(dataBytes);
            const size = dataBytes.length >>> 0;

            // Local file header
            const local = [];
            local.push(..._u32le(0x04034b50)); // sig
            local.push(..._u16le(20));         // ver
            local.push(..._u16le(0));          // flags
            local.push(..._u16le(0));          // method=store
            local.push(..._u16le(0));          // mod time
            local.push(..._u16le(0));          // mod date
            local.push(..._u32le(c));          // crc
            local.push(..._u32le(size));       // comp size
            local.push(..._u32le(size));       // uncomp size
            local.push(..._u16le(nameBytes.length)); // name len
            local.push(..._u16le(0));          // extra len

            const localHdr = new Uint8Array(local);
            parts.push(localHdr, nameBytes, dataBytes);

            // Central directory header
            const cd = [];
            cd.push(..._u32le(0x02014b50)); // sig
            cd.push(..._u16le(20));         // ver made
            cd.push(..._u16le(20));         // ver needed
            cd.push(..._u16le(0));          // flags
            cd.push(..._u16le(0));          // method
            cd.push(..._u16le(0));          // mod time
            cd.push(..._u16le(0));          // mod date
            cd.push(..._u32le(c));          // crc
            cd.push(..._u32le(size));       // comp size
            cd.push(..._u32le(size));       // uncomp size
            cd.push(..._u16le(nameBytes.length)); // name len
            cd.push(..._u16le(0));          // extra len
            cd.push(..._u16le(0));          // comment len
            cd.push(..._u16le(0));          // disk start
            cd.push(..._u16le(0));          // int attrs
            cd.push(..._u32le(0));          // ext attrs
            cd.push(..._u32le(offset));     // local hdr offset

            const cdHdr = new Uint8Array(cd);
            cdParts.push(cdHdr, nameBytes);

            offset += localHdr.length + nameBytes.length + dataBytes.length;
        }

        const cdStart = offset;
        for (const part of cdParts) {
            parts.push(part);
            offset += part.length;
        }
        const cdSize = offset - cdStart;

        // EOCD
        const eocd = [];
        eocd.push(..._u32le(0x06054b50)); // sig
        eocd.push(..._u16le(0)); // disk
        eocd.push(..._u16le(0)); // cd start disk
        eocd.push(..._u16le(fileEntries.length)); // entries this disk
        eocd.push(..._u16le(fileEntries.length)); // entries total
        eocd.push(..._u32le(cdSize)); // cd size
        eocd.push(..._u32le(cdStart)); // cd offset
        eocd.push(..._u16le(0)); // comment len

        parts.push(new Uint8Array(eocd));

        return new Blob(parts, { type: 'application/zip' });
    }

    function _zipName(prefix) {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${prefix}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.zip`;
    }

    function exportAllUserProfilesAsZip() {
        // Always persist latest current settings into active profile before export
        try { updateCurrentProfileSettings(); } catch (_) { }

        const enc = new TextEncoder();
        const entries = [];

        (userProfiles || []).forEach((p) => {
            try {
                const fileBase = sanitizeProfileFilename(p && p.name);
                const fileName = `${fileBase}.json`;
                const jsonStr = JSON.stringify(p, null, 2);
                entries.push({ name: fileName, data: enc.encode(jsonStr) });
            } catch (_) { }
        });


        if (!entries.length) return null;
        return makeZipBlob(entries);
    }


    function exportAllLutProfilesAsZip() {
        const enc = new TextEncoder();
        const entries = [];

        (lutProfiles || []).forEach((p) => {
            try {
                const name = String(p && p.name || '').trim();
                if (!name) return;

                const fileBase = sanitizeProfileFilename(name);
                const grp = (p && p.group) ? String(p.group).trim() : '';
                const grpBase = grp ? sanitizeProfileFilename(grp) : '';
                const fileName = grpBase ? `${grpBase}__${fileBase}.json` : `${fileBase}.json`;

                const payload = {
                    schema: 'gvf-lut-profile',
                    ver: 1,
                    name,
                    group: (p && p.group) ? String(p.group) : undefined,
                    createdAt: (p && p.createdAt) || Date.now(),
                    updatedAt: (p && p.updatedAt) || Date.now(),
                    matrix4x5: (p && p.matrix4x5) || null
                };

                const jsonStr = JSON.stringify(payload, null, 2);
                entries.push({ name: fileName, data: enc.encode(jsonStr) });
            } catch (_) { }
        });

        // Export group list as separate file to support empty groups
        try {
            const set = new Set();
            for (const g0 of (Array.isArray(lutGroups) ? lutGroups : [])) {
                const g = String(g0 || '').trim();
                if (g) set.add(g);
            }
            for (const p of (Array.isArray(lutProfiles) ? lutProfiles : [])) {
                const g = (p && p.group) ? String(p.group).trim() : '';
                if (g) set.add(g);
            }
            const groupsOut = Array.from(set).sort((a, b) => a.localeCompare(b));
            if (groupsOut.length) {
                const payload = { schema: 'gvf-lut-groups', ver: 1, groups: groupsOut, exportedAt: Date.now() };
                entries.push({ name: '_lut_groups.json', data: enc.encode(JSON.stringify(payload, null, 2)) });
            }
        } catch (_) { }

        if (!entries.length) return null;
        return makeZipBlob(entries);
    }

function downloadBlob(blob, filename) {
        try {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (_) { }
    }

    async function importProfilesFromZipOrJsonFile(file, statusEl) {
        const name = String(file && file.name || '').toLowerCase();
        const isZip = name.endsWith('.zip') || (file && file.type === 'application/zip');

        const setStatus = (t) => { if (statusEl) statusEl.textContent = t; };

        try {
            const buf = await file.arrayBuffer();
            if (!buf || !buf.byteLength) { setStatus('Import failed (empty file).'); return false; }

            if (!isZip) {
                // Single JSON profile
                const raw = new TextDecoder().decode(new Uint8Array(buf));
                const obj = JSON.parse(String(raw || '').trim());

                const ok = importSingleUserProfileObject(obj, setStatus);
                if (ok) {
                    saveUserProfiles();
                    updateProfileList();
                    const activeInfo = document.getElementById('gvf-active-profile-info');
                    if (activeInfo) setActiveProfileInfo(activeInfo, activeUserProfile?.name);
                }
                return ok;
            }

            // ZIP (store-only or deflate if DecompressionStream supports it)
            const files = await unzipToFiles(new Uint8Array(buf), setStatus);
            if (!files || !files.length) { setStatus('Import failed (no files in zip).'); return false; }

            let imported = 0;
            for (const f of files) {
                if (!f || !f.name || !f.data) continue;
                if (!String(f.name).toLowerCase().endsWith('.json')) continue;
                try {
                    const raw = new TextDecoder().decode(f.data);
                    const obj = JSON.parse(String(raw || '').trim());
                    if (importSingleUserProfileObject(obj, setStatus)) imported++;
                } catch (_) { }
            }

            if (imported > 0) {
                saveUserProfiles();
                updateProfileList();
                const activeInfo = document.getElementById('gvf-active-profile-info');
                if (activeInfo) setActiveProfileInfo(activeInfo, activeUserProfile?.name);
                setStatus(`Imported ${imported} profile(s) from ZIP.`);
                return true;
            }

            setStatus('Import failed (no valid profile JSON found).');
            return false;
        } catch (e) {
            logW('Profile import error:', e);
            setStatus('Import failed (invalid file).');
            return false;
        }
    }


    // -------------------------
    // LUT Profile Packages from GitHub repository
    // -------------------------
    const LUT_REPO_OWNER = 'nextscript';
    const LUT_REPO_NAME = 'Ultimate-Video-Enhancer';
    const LUT_REPO_BRANCH = 'main';

    function lutRepoRawUrl(fileName) {
        return 'https://raw.githubusercontent.com/' + LUT_REPO_OWNER + '/' + LUT_REPO_NAME + '/' + LUT_REPO_BRANCH + '/' + fileName;
    }

    // GitHub requests go through GM_xmlhttpRequest (hosts are whitelisted via @connect):
    // not subject to the page's CSP/CORS and no third-party CORS proxy sees the data.
    function gvfGmRequest(url, responseType) {
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('GM_xmlhttpRequest unavailable.')); return; }
            try {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    responseType: responseType || 'text',
                    timeout: 30000,
                    headers: { 'Accept': responseType === 'json' ? 'application/vnd.github+json' : '*/*' },
                    onload: (res) => resolve(res),
                    onerror: () => reject(new Error('Network error: ' + url)),
                    ontimeout: () => reject(new Error('Timed out: ' + url)),
                });
            } catch (e) { reject(e); }
        });
    }

    async function fetchRepoFileAsBlob(fileName) {
        const rawUrl = lutRepoRawUrl(fileName);
        let res;
        try { res = await gvfGmRequest(rawUrl, 'arraybuffer'); }
        catch (e) { throw new Error('GitHub is not reachable (' + (e && e.message || e) + ').'); }
        if (!res || res.status < 200 || res.status >= 300 || !res.response) {
            throw new Error('GitHub download failed (HTTP ' + (res && res.status) + ').');
        }
        return new Blob([res.response], { type: 'application/zip' });
    }

    async function listRepoLutZipFiles() {
        const api = 'https://api.github.com/repos/' + LUT_REPO_OWNER + '/' + LUT_REPO_NAME + '/contents';
        const r = await gvfGmRequest(api, 'text');
        if (!r) throw new Error('GitHub API unreachable.');
        if (r.status < 200 || r.status >= 300) throw new Error('GitHub API HTTP ' + r.status);
        const data = JSON.parse(r.responseText || 'null');
        if (!Array.isArray(data)) throw new Error('Unexpected GitHub API response.');
        const names = [];
        for (const entry of data) {
            const n = entry && String(entry.name || '');
            if (entry && entry.type === 'file' && /^LUTsProfiles_v[^/]*\.zip$/i.test(n)) {
                names.push(n);
            }
        }
        return names;
    }

    function compareLutZipVersionsDesc(a, b) {
        const parse = (n) => {
            const m = String(n).match(/^LUTsProfiles_v(\d+(?:\.\d+)*)\.zip$/i);
            return m ? m[1].split('.').map(Number) : null;
        };
        const va = parse(a);
        const vb = parse(b);
        if (va && vb) {
            for (let i = 0; i < Math.max(va.length, vb.length); i++) {
                const x = va[i] || 0;
                const y = vb[i] || 0;
                if (x !== y) return y - x;
            }
            return 0;
        }
        if (va) return -1;
        if (vb) return 1;
        return String(b).localeCompare(String(a));
    }
    async function importLutProfilesFromZipOrJsonFile(file, options) {
        const merge = !!(options && options.merge);
        const name = String(file && file.name || '').toLowerCase();
        const isZip = name.endsWith('.zip') || (file && file.type === 'application/zip');

        try {
            const buf = await file.arrayBuffer();
            if (!buf || !buf.byteLength) return { ok: false, msg: 'Import failed (empty file).' };

            if (!isZip) {
                // Single JSON LUT profile
                const raw = new TextDecoder().decode(new Uint8Array(buf));
                const obj = JSON.parse(String(raw || '').trim());
                let ok = false;
                if (obj && obj.schema === 'gvf-lut-groups' && Array.isArray(obj.groups)) {
                    if (!Array.isArray(lutGroups)) lutGroups = [];
                    for (const g0 of obj.groups) {
                        const g = String(g0 || '').trim();
                        if (g && !lutGroups.some(x => String(x).trim() === g)) lutGroups.push(g);
                    }
                    saveLutGroups();
                    ok = true;
                } else {
                    ok = importSingleLutProfileObject(obj);
                }
                if (ok) {
                    saveLutProfiles();
                    try { updateLutProfileList(); } catch (_) { }
                    try { setActiveLutInfo(); } catch (_) { }
                    try { setActiveLutProfile(activeLutProfileKey); } catch (_) { }
                }
                return ok ? { ok: true, msg: (obj && obj.schema === 'gvf-lut-groups') ? 'Imported LUT groups.' : 'Imported 1 LUT profile.' } : { ok: false, msg: 'Import failed (invalid LUT JSON).' };
            }

            // ZIP
            const files = await unzipToFiles(new Uint8Array(buf), null);
            if (!files || !files.length) return { ok: false, msg: 'Import failed (no files in zip).' };

            // In replace mode: clear all existing LUT profiles and groups before importing.
            // In merge mode: keep existing profiles (same-name profiles are upserted below).
            if (!merge) {
                lutProfiles = [];
                lutGroups = [];
                activeLutProfileKey = 'none';
                activeLutMatrix4x5 = null;
            }

            let imported = 0;
            for (const f of files) {
                if (!f || !f.name || !f.data) continue;
                if (!String(f.name).toLowerCase().endsWith('.json')) continue;
                try {
                    const raw = new TextDecoder().decode(f.data);
                    const obj = JSON.parse(String(raw || '').trim());
                    if (obj && obj.schema === 'gvf-lut-groups' && Array.isArray(obj.groups)) {
                        // Merge group list
                        if (!Array.isArray(lutGroups)) lutGroups = [];
                        for (const g0 of obj.groups) {
                            const g = String(g0 || '').trim();
                            if (g && !lutGroups.some(x => String(x).trim() === g)) lutGroups.push(g);
                        }
                        saveLutGroups();
                    } else {
                        if (importSingleLutProfileObject(obj)) imported++;
                    }
                } catch (_) { }
            }

            if (imported > 0) {
                saveLutProfiles();
                try { updateLutProfileList(); } catch (_) { }
                try { setActiveLutInfo(); } catch (_) { }
                return { ok: true, msg: merge ? `Imported ${imported} LUT profile(s) from ZIP (merged – existing profiles preserved).` : `Imported ${imported} LUT profile(s) from ZIP.` };
            }

            return { ok: false, msg: 'Import failed (no valid LUT JSON found).' };
        } catch (e) {
            logW('LUT import error:', e);
            return { ok: false, msg: 'Import failed (invalid file).' };
        }
    }

    function importSingleLutProfileObject(obj) {
        if (!obj || typeof obj !== 'object') return false;

        // Accept {schema:'gvf-lut-profile', name, matrix4x5, group?} or {name, matrix4x5, group?}
        const name = String(obj.name || '').trim();
        const m = obj.matrix4x5;
        const groupRaw = (Object.prototype.hasOwnProperty.call(obj, 'group')) ? obj.group : undefined;
        let group = (groupRaw === undefined || groupRaw === null) ? undefined : String(groupRaw).trim();
        if (group === '') group = undefined;

        if (!name) return false;
        if (!Array.isArray(m) || m.length !== 20) return false;

        // Normalize to numbers
        const mat = m.map(v => Number(v));
        if (mat.some(v => !isFinite(v))) return false;

        // Overwrite on duplicate name (upsert behavior)
        upsertLutProfile({ name, group, matrix4x5: mat });
        return true;
    }

    function importSingleUserProfileObject(obj, setStatus) {
        if (!obj || typeof obj !== 'object') return false;

        const isProfileObj = (obj && typeof obj.name === 'string' && obj.settings && typeof obj.settings === 'object');
        const settingsObj = isProfileObj ? obj.settings : obj;

        if (!settingsObj || typeof settingsObj !== 'object' || (!('renderMode' in settingsObj) && !('profile' in settingsObj))) {
            return false;
        }

        const profileName = sanitizeProfileFilename(isProfileObj ? obj.name : ('Imported ' + new Date().toLocaleString()));
        const norm = (s) => sanitizeProfileFilename(String(s || '')).toLowerCase();
        const targetNorm = norm(profileName);

        let existingIdx = -1;
        for (let i = 0; i < (userProfiles || []).length; i++) {
            const p = userProfiles[i];
            if (norm(p && p.name) === targetNorm) { existingIdx = i; break; }
        }

        const now = Date.now();
        const baseSettings = buildImportedUserProfileSettings(settingsObj);
        let nextProfile = null;

        if (existingIdx >= 0) {
            const prev = userProfiles[existingIdx];
            const preservedId = prev && prev.id ? String(prev.id) : ((isProfileObj && obj.id) ? String(obj.id) : ('profile_' + now + '_' + Math.random().toString(36).slice(2, 11)));
            const preservedCreatedAt = (prev && Number(prev.createdAt)) ? Number(prev.createdAt) : ((isProfileObj && Number(obj.createdAt)) ? Number(obj.createdAt) : now);
            nextProfile = {
                id: preservedId,
                name: profileName,
                createdAt: preservedCreatedAt,
                updatedAt: now,
                settings: baseSettings
            };
            userProfiles.splice(existingIdx, 1, nextProfile);
        } else {
            nextProfile = {
                id: (isProfileObj && obj.id) ? String(obj.id) : ('profile_' + now + '_' + Math.random().toString(36).slice(2, 11)),
                name: profileName,
                createdAt: (isProfileObj && Number(obj.createdAt)) ? Number(obj.createdAt) : now,
                updatedAt: now,
                settings: baseSettings
            };
            userProfiles = normalizeUserProfilesForStorage([...(Array.isArray(userProfiles) ? userProfiles : []), nextProfile]);
            nextProfile = userProfiles.find(p => p.id === nextProfile.id) || nextProfile;
        }

        if (activeUserProfile && nextProfile && activeUserProfile.id === nextProfile.id) {
            activeUserProfile = nextProfile;
            try { applyUserProfileSettings(nextProfile.settings); } catch (_) { }
        }

        if (typeof setStatus === 'function') {
            setStatus(`${existingIdx >= 0 ? 'Replaced' : 'Imported'}: ${profileName}`);
        }

        log(existingIdx >= 0 ? 'Profile replaced:' : 'Profile imported:', profileName);
        return true;
    }

    // Minimal ZIP reader (supports STORE, and DEFLATE when DecompressionStream is available).
    async function unzipToFiles(zipU8, setStatus) {
        const dv = new DataView(zipU8.buffer, zipU8.byteOffset, zipU8.byteLength);
        const u16 = (o) => dv.getUint16(o, true);
        const u32 = (o) => dv.getUint32(o, true);

        // Find EOCD by scanning from end (max comment 64k)
        let eocd = -1;
        for (let i = zipU8.length - 22; i >= Math.max(0, zipU8.length - 22 - 65535); i--) {
            if (u32(i) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) return [];

        const cdSize = u32(eocd + 12);
        const cdOff = u32(eocd + 16);

        let ptr = cdOff;
        const files = [];
        const dec = new TextDecoder();

        const canInflate = (typeof DecompressionStream !== 'undefined');

        while (ptr < cdOff + cdSize) {
            if (u32(ptr) !== 0x02014b50) break;

            const method = u16(ptr + 10);
            const cSize = u32(ptr + 20);
            const uSize = u32(ptr + 24);
            const nLen = u16(ptr + 28);
            const xLen = u16(ptr + 30);
            const cLen = u16(ptr + 32);
            const lho = u32(ptr + 42);

            const name = dec.decode(zipU8.subarray(ptr + 46, ptr + 46 + nLen));

            // Local header
            if (u32(lho) !== 0x04034b50) { ptr += 46 + nLen + xLen + cLen; continue; }
            const lnLen = u16(lho + 26);
            const lxLen = u16(lho + 28);
            const dataOff = lho + 30 + lnLen + lxLen;

            const comp = zipU8.subarray(dataOff, dataOff + cSize);

            let out;
            if (method === 0) {
                out = comp;
            } else if (method === 8 && canInflate) {
                // deflate (raw)
                try {
                    const ds = new DecompressionStream('deflate-raw');
                    const stream = new Blob([comp]).stream().pipeThrough(ds);
                    const ab = await new Response(stream).arrayBuffer();
                    out = new Uint8Array(ab);
                } catch (e) {
                    if (typeof setStatus === 'function') setStatus('Import failed (ZIP deflate unsupported).');
                    out = null;
                }
            } else {
                if (typeof setStatus === 'function') setStatus('Import failed (ZIP compression not supported).');
                out = null;
            }

            if (out && (uSize === 0 || out.length === uSize)) {
                files.push({ name, data: out });
            }

            ptr += 46 + nLen + xLen + cLen;
        }

        return files;
    }

    // Profile notification system
    let notificationTimeout = null;

    function createNotificationElement() {
        let notif = document.getElementById(NOTIFICATION_ID);
        if (notif) return notif;

        try { ensureHudTheme(); } catch (_) { }

        // Modern toast card: icon tile + title/detail + time bar (styles: .gvf-toast in the HUD theme)
        notif = document.createElement('div');
        notif.id = NOTIFICATION_ID;
        notif.className = 'gvf-toast';

        const icon = document.createElement('span');
        icon.className = 'gvf-toast-icon';
        icon.textContent = '🎬';

        const text = document.createElement('span');
        text.id = 'gvf-notification-text';
        text.className = 'gvf-toast-text';
        text.textContent = 'Profile: Default';

        const bar = document.createElement('span');
        bar.className = 'gvf-toast-bar';

        notif.appendChild(icon);
        notif.appendChild(text);
        notif.appendChild(bar);
        document.body.appendChild(notif);

        return notif;
    }

    function clearNotificationTextNode(node) {
        if (!node) return;
        while (node.firstChild) node.removeChild(node.firstChild);
    }



    const TOAST_DURATION_MS = 3000;
    // Status from the detail color the callers already pass (green = on, red = off, else info)
    function toastKind(color) {
        const c = String(color || '').trim().toLowerCase();
        if (c === '#4cff6a' || c === '#50d890' || c === '#00ff00') return 'on';
        if (c === '#ff4c4c' || c === '#ff6060' || c === '#ff0000' || c === '#ff6666') return 'off';
        return 'info';
    }

    function showScreenNotification(message, options = null) {
        const notif = createNotificationElement();
        const textEl = document.getElementById('gvf-notification-text');
        const iconEl = notif.querySelector('.gvf-toast-icon');
        const barEl = notif.querySelector('.gvf-toast-bar');

        let kind = 'info';
        let accent = '#3b82f6';
        if (textEl) {
            clearNotificationTextNode(textEl);

            if (options && typeof options === 'object') {
                const titleLine = document.createElement('div');
                titleLine.className = 'gvf-toast-title';
                titleLine.textContent = String(options.title || message || '').trim() || 'Saved';
                textEl.appendChild(titleLine);

                const detail = String(options.detail || '').trim();
                if (detail) {
                    const detailLine = document.createElement('div');
                    detailLine.className = 'gvf-toast-detail';
                    detailLine.textContent = detail;
                    textEl.appendChild(detailLine);
                }
                kind = toastKind(options.detailColor);
                if (kind === 'on') accent = '#22c55e';
                else if (kind === 'off') accent = '#ef4444';
                else if (options.detailColor) accent = String(options.detailColor);
            } else {
                const titleLine = document.createElement('div');
                titleLine.className = 'gvf-toast-title';
                titleLine.textContent = String(message || '').trim() || 'Saved';
                textEl.appendChild(titleLine);
            }
        }

        notif.style.setProperty('--gvf-toast-accent', accent);
        notif.dataset.kind = kind;
        if (iconEl) iconEl.textContent = kind === 'on' ? '✓' : (kind === 'off' ? '✕' : '🎬');

        if (notificationTimeout) {
            clearTimeout(notificationTimeout);
        }

        // (re)start the slide-in and the time bar
        notif.classList.remove('is-in');
        notif.style.display = 'flex';
        void notif.offsetWidth;
        notif.classList.add('is-in');
        if (barEl) {
            barEl.style.animation = 'none';
            void barEl.offsetWidth;
            barEl.style.animation = `gvf-toast-time ${TOAST_DURATION_MS}ms linear forwards`;
        }

        notificationTimeout = setTimeout(() => {
            notif.classList.remove('is-in');
            notificationTimeout = setTimeout(() => {
                notif.style.display = 'none';
                notificationTimeout = null;
            }, 220);
        }, TOAST_DURATION_MS);
    }

    function showProfileNotification(profileName) {
        showScreenNotification(`Profile: ${profileName}`);
    }

    function showToggleNotification(label, isEnabled, detail = '') {
        showScreenNotification('', {
            title: String(label || 'Toggle').trim() || 'Toggle',
            detail: detail || ((isEnabled ? 'Enabled' : 'Disabled')),
            detailColor: isEnabled ? '#4cff6a' : '#ff4c4c'
        });
    }

    function showValueNotification(label, valueText, color = '#88ccff') {
        showScreenNotification('', {
            title: String(label || 'Value').trim() || 'Value',
            detail: String(valueText || '').trim(),
            detailColor: color
        });
    }

    function showProfileCycleNotification(profileName) {
        showScreenNotification('', {
            title: 'Profile Cycle',
            detail: String(profileName || 'Default').trim() || 'Default',
            detailColor: '#88ccff'
        });
    }


    let _autoSaveProfileTimer = null;
    let _autoSaveProfileReason = '';

    function writeCurrentSettingsIntoActiveProfile(saveToStorage = false) {
        if (!activeUserProfile) return null;

        const currentSettings = stripUiOnlySettings(getCurrentSettings());
        const prevSettings = stripUiOnlySettings(activeUserProfile && activeUserProfile.settings ? activeUserProfile.settings : {});
        const changed = !settingsEqualNormalized(prevSettings, currentSettings);

        const nextProfile = {
            ...activeUserProfile,
            settings: JSON.parse(JSON.stringify(currentSettings)),
            updatedAt: changed ? Date.now() : Number(activeUserProfile && activeUserProfile.updatedAt ? activeUserProfile.updatedAt : Date.now())
        };

        const idx = Array.isArray(userProfiles)
            ? userProfiles.findIndex(p => p && p.id === nextProfile.id)
            : -1;

        if (idx >= 0) {
            userProfiles[idx] = nextProfile;
            activeUserProfile = userProfiles[idx];
        } else {
            userProfiles = normalizeUserProfilesForStorage([...(Array.isArray(userProfiles) ? userProfiles : []), nextProfile]);
            activeUserProfile = userProfiles.find(p => p.id === nextProfile.id) || nextProfile;
        }

        if (saveToStorage && changed) {
            saveUserProfiles();
        }

        return changed ? activeUserProfile : null;
    }

    function updateCurrentProfileSettings(force = false) {
        void force;
        if (!activeUserProfile || _isSwitchingUserProfile) return false;

        const changed = !!writeCurrentSettingsIntoActiveProfile(true);
        return changed;
    }


    function getCurrentSettings() {
        return {
            notify: notify,
            darkMoody: darkMoody,
            tealOrange: tealOrange,
            vibrantSat: vibrantSat,
            sl: sl,
            sr: sr,
            bl: bl,
            wl: wl,
            dn: dn,
            edge: edge,
            hdr: hdr,
            profile: profile,
            renderMode: renderMode,
            lutProfile: activeLutProfileKey,
            autoOn: autoOn,
            autoStrength: autoStrength,
            autoLockWB: autoLockWB,
            u_contrast: u_contrast,
            u_black: u_black,
            u_white: u_white,
            u_highlights: u_highlights,
            u_shadows: u_shadows,
            u_sat: u_sat,
            u_vib: u_vib,
            u_sharp: u_sharp,
            u_gamma: u_gamma,
            u_grain: u_grain,
            u_hue: u_hue,
            u_r_gain: u_r_gain,
            u_g_gain: u_g_gain,
            u_b_gain: u_b_gain,
            debug: debug,
            logs: logs,
            cbFilter: cbFilter
        };
    }

    function applyUserProfileSettings(settings) {
        _suspendSync = true;
        _inSync = true;
        _isApplyingUserProfileSettings = true;
        suppressValueSync(700);

        try {
            // baseOtp is stored globally in GM, not per-profile — GM value takes precedence
            notify = settings.notify ?? notify;
            darkMoody = settings.darkMoody ?? darkMoody;
            tealOrange = settings.tealOrange ?? tealOrange;
            vibrantSat = settings.vibrantSat ?? vibrantSat;

            sl = settings.sl ?? sl;
            sr = settings.sr ?? sr;
            bl = settings.bl ?? bl;
            wl = settings.wl ?? wl;
            dn = settings.dn ?? dn;
            edge = settings.edge ?? edge;

            hdr = settings.hdr ?? hdr;
            profile = settings.profile ?? profile;
            renderMode = settings.renderMode ?? renderMode;

            // Restore LUT profile for this user profile (if present)
            if (Object.prototype.hasOwnProperty.call(settings, 'lutProfile')) {
                const lpRaw = String(settings.lutProfile || 'none').trim() || 'none';
                try { setActiveLutProfile(lpRaw, undefined, { skipProfileSave: true, skipVisualApply: true }); } catch (_) { }
            }

            autoOn = settings.autoOn ?? autoOn;
            autoStrength = settings.autoStrength ?? autoStrength;
            autoLockWB = settings.autoLockWB ?? autoLockWB;

            u_contrast = settings.u_contrast ?? u_contrast;
            u_black = settings.u_black ?? u_black;
            u_white = settings.u_white ?? u_white;
            u_highlights = settings.u_highlights ?? u_highlights;
            u_shadows = settings.u_shadows ?? u_shadows;
            u_sat = settings.u_sat ?? u_sat;
            u_vib = settings.u_vib ?? u_vib;
            u_sharp = settings.u_sharp ?? u_sharp;
            u_gamma = settings.u_gamma ?? u_gamma;
            u_grain = settings.u_grain ?? u_grain;
            u_hue = settings.u_hue ?? u_hue;

            u_r_gain = settings.u_r_gain ?? u_r_gain;
            u_g_gain = settings.u_g_gain ?? u_g_gain;
            u_b_gain = settings.u_b_gain ?? u_b_gain;

            cbFilter = settings.cbFilter ?? cbFilter;

            // Save in GM
            gmSet(K.enabled, enabled);
            gmSet(K.NOTIFY, notify);
            gmSet(K.moody, darkMoody);
            gmSet(K.teal, tealOrange);
            gmSet(K.vib, vibrantSat);
            gmSet(K.icons, iconsShown);

            gmSet(K.SL, sl);
            gmSet(K.SR, sr);
            gmSet(K.BL, bl);
            gmSet(K.WL, wl);
            gmSet(K.DN, dn);
            gmSet(K.EDGE, edge);

            gmSet(K.HDR, hdr);
            if (hdr !== 0) gmSet(K.HDR_LAST, hdr);

            gmSet(K.PROF, profile);
            gmSet(K.RENDER_MODE, renderMode);
            gmSet(K.NOTIFY, notify);

            gmSet(K.AUTO_ON, autoOn);
            gmSet(K.AUTO_STRENGTH, autoStrength);
            gmSet(K.AUTO_LOCK_WB, autoLockWB);

            gmSet(K.U_CONTRAST, u_contrast);
            gmSet(K.U_BLACK, u_black);
            gmSet(K.U_WHITE, u_white);
            gmSet(K.U_HIGHLIGHTS, u_highlights);
            gmSet(K.U_SHADOWS, u_shadows);
            gmSet(K.U_SAT, u_sat);
            gmSet(K.U_VIB, u_vib);
            gmSet(K.U_SHARP, u_sharp);
            gmSet(K.U_GAMMA, u_gamma);
            gmSet(K.U_GRAIN, u_grain);
            gmSet(K.U_HUE, u_hue);

            gmSet(K.U_R_GAIN, u_r_gain);
            gmSet(K.U_G_GAIN, u_g_gain);
            gmSet(K.U_B_GAIN, u_b_gain);

            gmSet(K.LOGS, logs);
            gmSet(K.DEBUG, debug);
            gmSet(K.CB_FILTER, cbFilter);

            // Apply filter
            if (renderMode === 'gpu') {
                applyGpuFilter();
            } else {
                regenerateSvgImmediately();
            }

            setAutoOn(autoOn, { silent: true });
            scheduleOverlayUpdate();

            log('Profile settings applied');
        } finally {
            _isApplyingUserProfileSettings = false;
            _inSync = false;
            _suspendSync = false;
        }
    }

    // -------------------------
    // INSTANT SVG REGENERATION
    // -------------------------
    let _svgNeedsRegeneration = false;

    function regenerateSvgImmediately() {
        if (_svgNeedsRegeneration) return;
        _svgNeedsRegeneration = true;
        try {
            ensureSvgFilter(true);
            applyFilter({ skipSvgIfPossible: false });
        } finally {
            _svgNeedsRegeneration = false;
        }
        CustomWebglOverlayManager.forceRender();
        CustomCanvas2DOverlayManager.forceRender();
        updateCustomWebglOverlays();
        updateCustomCanvas2DOverlays();
        updateCustomAudioOverlays();
    }

    /**
     * Renders a video frame onto destCanvas with the given profile settings applied,
     * WITHOUT touching live global variables or the live SVG filter in the DOM.
     * Uses a temporary hidden SVG filter that is inserted and immediately removed.
     * @param {HTMLCanvasElement} destCanvas  - target canvas (should be 1280x720)
     * @param {HTMLCanvasElement} srcCanvas   - pre-captured raw frame canvas
     * @param {object} settings               - profile.settings object
     */
    function renderFrameWithSettings(destCanvas, srcCanvas, settings) {
        if (!destCanvas || !srcCanvas) return;
        const s = settings || {};
        const LW = destCanvas.width, LH = destCanvas.height;

        // --- Build temporary SVG filter from settings without changing globals ---
        const tmpSvgId  = 'gvf-preview-tmp-svg-' + Math.random().toString(36).slice(2);
        const tmpFiltId = 'gvf-preview-tmp-filt';

        // Compute all the values locally from settings (mirrors ensureSvgFilter logic)
        const _clamp  = (n,a,b) => Math.min(b, Math.max(a, n));
        const _round  = (n,s) => Math.round(n/s)*s;
        const _snap0  = (n,e) => Math.abs(n) <= e ? 0 : n;
        const _normSL = () => _snap0(_round(_clamp(Number(s.sl)||0,-2,2),0.01),0.005);
        const _normSR = () => _snap0(_round(_clamp(Number(s.sr)||0,-2,2),0.01),0.005);
        const _normBL = () => _snap0(_round(_clamp(Number(s.bl)||0,-2,2),0.01),0.005);
        const _normWL = () => _snap0(_round(_clamp(Number(s.wl)||0,-2,2),0.01),0.005);
        const _normDN = () => _snap0(_round(_clamp(Number(s.dn)||0,-1.5,1.5),0.01),0.005);
        const _normHDR= () => _snap0(_round(_clamp(Number(s.hdr)||0,-1,2),0.01),0.005);
        const _normED = () => _snap0(_round(_clamp(Number(s.edge)||0,0,1),0.01),0.005);
        const _normU  = (v) => _round(_clamp(Number(v)||0,-10,10),0.1);
        const _normRGB= (v) => _clamp(Math.round(Number(v)||128),0,255);

        const SL  = Number(_normSL().toFixed(1));
        const SR  = Number(_normSR().toFixed(1));
        const R   = Number(Math.max(0.1, Math.abs(_normSR())).toFixed(1));
        const A   = Number(Math.max(0, _normSL()).toFixed(3));
        const BS  = Number(Math.max(0, -_normSL()).toFixed(3));
        const BL  = Number(_normBL().toFixed(1));
        const WL  = Number(_normWL().toFixed(1));
        const DN  = Number(_normDN().toFixed(1));
        const HDR = Number(_normHDR().toFixed(2));
        const EDGE= Number(_normED().toFixed(2));
        const P   = String(s.profile || 'off');
        const CB  = String(s.cbFilter || 'none');
        const _bOff = -_clamp(BL,-2,2)*0.04;
        const _wAdj = _clamp(WL,-2,2)*0.06;

        const moody = !!s.darkMoody, teal = !!s.tealOrange, vib = !!s.vibrantSat;

        // Pick combo filter id
        const comboSuffix = (moody?'m':'')+(teal?'t':'')+(vib?'v':'');
        const tmpComboId = tmpFiltId + (comboSuffix ? '_' + comboSuffix : '');

        // Build temp SVG with the needed combo filter
        const tmpSvg = document.createElementNS(svgNS, 'svg');
        tmpSvg.id = tmpSvgId;
        tmpSvg.setAttribute('width','0'); tmpSvg.setAttribute('height','0');
        tmpSvg.style.cssText = 'position:absolute;left:-99999px;top:-99999px;pointer-events:none;';

        try {
            buildFilter(tmpSvg, tmpComboId, { moody, teal, vib }, R, A, BS, _bOff, _wAdj, DN, EDGE, HDR, P);
        } catch(_) {}

        (document.body || document.documentElement).appendChild(tmpSvg);

        // Build CSS filter string
        const baseTone = (s.baseOtp !== false) ? baseToneCssString() : '';
        let profTone = '';
        if (P==='film')    profTone = ' brightness(1.01) contrast(1.08) saturate(1.08)';
        if (P==='anime')   profTone = ' brightness(1.03) contrast(1.10) saturate(1.16)';
        if (P==='gaming')  profTone = ' brightness(1.01) contrast(1.12) saturate(1.06)';
        if (P==='eyecare') profTone = ' brightness(1.05) contrast(0.96) saturate(0.88) hue-rotate(-12deg)';
        let userTone = '';
        if (P==='user') {
            // All grading values are part of the SVG filter (buildFilter), nothing left for CSS
            userTone = '';
        }

        const filterStr = `url("#${tmpComboId}")${baseTone}${profTone}${userTone}`;

        // Render srcCanvas → destCanvas with filter
        try {
            const ctx = destCanvas.getContext('2d', { alpha: false });
            if (ctx) {
                ctx.save();
                ctx.filter = filterStr;
                ctx.drawImage(srcCanvas, 0, 0, LW, LH);
                ctx.restore();
            }
        } catch(_) {} finally {
            // Always remove temp SVG immediately
            try { tmpSvg.remove(); } catch(_) {}
        }
    }


    /**
     * Determines the currently active filter string for screenshots/recordings
     */
    function getCurrentFilterString() {
        try {
            // First, try to extract the current CSS filter from the style element.
            const style = document.getElementById(STYLE_ID);
            if (style && style.textContent) {
                const match = style.textContent.match(/filter:\s*([^!;]+)/);
                if (match && match[1]) {
                    return match[1].trim();
                }
            }

            // Fallback: Create the filter string based on the current settings
            if (renderMode === 'gpu') {
                return getGpuFilterString();
            } else {
                // For SVG mode: Return the URL filter
                const comboId = pickComboId();
                return `url("#${comboId}")${getBaseToneString()}${getProfileToneString()}${getUserToneString()}`;
            }
        } catch (e) {
            logW('Error determining the filter string:', e);
            return 'none';
        }
    }

    function getBaseToneString() {
        return enabled ? baseToneCssString() : '';
    }

    function getProfileToneString() {
        if (profile === 'film') return ' brightness(1.01) contrast(1.08) saturate(1.08)';
        if (profile === 'anime') return ' brightness(1.03) contrast(1.10) saturate(1.16)';
        if (profile === 'gaming') return ' brightness(1.01) contrast(1.12) saturate(1.06)';
        if (profile === 'eyecare') return ' brightness(1.05) contrast(0.96) saturate(0.88) hue-rotate(-12deg)';
        return '';
    }

    function getUserToneString() {
        if (profile !== 'user') return '';

        // All grading values are part of the SVG filter (buildFilter), nothing left for CSS
        return '';
    }


    // -------------------------
    // Screenshot / Recording helpers
    // -------------------------

    /**
     * Draws all active GLSL (WebGL-type) Custom Filter Code canvases onto a 2D ctx.
     * Must be called AFTER ctx.drawImage(video, ...) so the overlay composites on top.
     * Uses 'source-over' (default) to respect each shader's alpha output.
     */
    function bakeWebglOverlaysOntoCanvas(ctx, w, h) {
        try {
            // data-gvf-custom-webgl-chain = new single-canvas ping-pong chain (multi-GLSL)
            // data-gvf-custom-webgl       = legacy per-instance canvases (kept for safety)
            document.querySelectorAll('[data-gvf-custom-webgl-chain], [data-gvf-custom-webgl]').forEach(webglCanvas => {
                try {
                    if (webglCanvas.style.display === 'none') return;
                    ctx.save();
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.drawImage(webglCanvas, 0, 0, w, h);
                    ctx.restore();
                } catch (_) { }
            });
        } catch (_) { }
    }

    function bakeCanvas2DOverlaysOntoCanvas(ctx, w, h) {
        try {
            document.querySelectorAll('[data-gvf-custom-canvas2d]').forEach(c2dCanvas => {
                try {
                    if (c2dCanvas.style.display === 'none') return;
                    ctx.save();
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.drawImage(c2dCanvas, 0, 0, w, h);
                    ctx.restore();
                } catch (_) { }
            });
        } catch (_) { }
    }

    function dlBlob(blob, filename) {
        try {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (_) { }
    }

    function tsName(prefix, ext) {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${prefix}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.${ext}`;
    }

    function getActiveVideoForCapture() {
        try {
            const v = (typeof choosePrimaryVideo === 'function') ? choosePrimaryVideo() : null;
            if (v) return v;
        } catch (_) { }
        return document.querySelector('video');
    }

    function getAppliedCssFilterString(video) {
        try {
            const cs = window.getComputedStyle(video);
            let f = String(cs.filter || '').trim();
            if (!f || f === 'none') return '';
            f = f.replace(/url\([^)]+\)/g, '').replace(/\s+/g, ' ').trim();
            if (!f || f === 'none') return '';
            return f;
        } catch (_) {
            return '';
        }
    }

    function canBakeToCanvas(video) {
        try {
            const w = Math.max(2, video.videoWidth || 0);
            const h = Math.max(2, video.videoHeight || 0);
            if (!w || !h) return { ok: false, reason: 'Video not ready.' };

            const c = document.createElement('canvas');
            c.width = 2; c.height = 2;
            const ctx = c.getContext('2d');
            ctx.drawImage(video, 0, 0, 2, 2);
            ctx.getImageData(0, 0, 1, 1);
            return { ok: true, reason: '' };
        } catch (_) {
            return { ok: false, reason: 'Blocked (DRM/cross-origin).' };
        }
    }

    // -------------------------
    // Firefox audio tap
    // -------------------------
    const AUDIO_TAPS = new WeakMap();

    function ensureAudioTap(video) {
        try {
            if (!video) return null;

            const existing = AUDIO_TAPS.get(video);
            if (existing && existing.dest && existing.dest.stream) {
                const tracks = existing.dest.stream.getAudioTracks ? existing.dest.stream.getAudioTracks() : [];
                if (tracks && tracks.length) return { tracks, note: 'webaudio' };
            }

            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;

            const ctx = new AC({ latencyHint: 'interactive' });
            const src = ctx.createMediaElementSource(video);
            const gain = ctx.createGain();
            gain.gain.value = 1.0;

            const dest = ctx.createMediaStreamDestination();

            src.connect(gain);
            gain.connect(ctx.destination);
            gain.connect(dest);

            const tap = { ctx, src, gain, dest };
            AUDIO_TAPS.set(video, tap);

            const tracks = dest.stream.getAudioTracks ? dest.stream.getAudioTracks() : [];
            if (!tracks || !tracks.length) return null;

            tracks.forEach(t => { try { t.__gvfNoStop = true; } catch (_) { } });
            return { tracks, note: 'webaudio' };
        } catch (_) {
            return null;
        }
    }

    async function resumeAudioContextsFor(video) {
        try {
            const tap = AUDIO_TAPS.get(video);
            if (tap && tap.ctx && tap.ctx.state === 'suspended') {
                await tap.ctx.resume();
            }
        } catch (_) { }
    }

    // ---------- Canvas pipeline for recording ----------
    const REC_PIPE = {
        active: false,
        v: null,
        canvas: null,
        ctx: null,
        raf: 0,
        stream: null,
        lastDraw: 0,
        fps: 60,
        audioTracks: [],
        stopFn: null
    };

    function stopCanvasRecorderPipeline() {
        try { if (REC_PIPE.raf) cancelAnimationFrame(REC_PIPE.raf); } catch (_) { }
        REC_PIPE.raf = 0;

        try {
            REC_PIPE.audioTracks.forEach(t => {
                try { if (t && !t.__gvfNoStop) t.stop(); } catch (_) { }
            });
        } catch (_) { }
        REC_PIPE.audioTracks = [];

        try {
            if (REC_PIPE.stream) {
                REC_PIPE.stream.getTracks().forEach(t => {
                    try { if (t && !t.__gvfNoStop) t.stop(); } catch (_) { }
                });
            }
        } catch (_) { }

        REC_PIPE.active = false;
        REC_PIPE.v = null;
        REC_PIPE.stream = null;
        REC_PIPE.canvas = null;
        REC_PIPE.ctx = null;
        REC_PIPE.lastDraw = 0;
        REC_PIPE.stopFn = null;
    }

    function startCanvasRecorderPipeline(video, statusEl) {
        const w = Math.max(2, video.videoWidth || 0);
        const h = Math.max(2, video.videoHeight || 0);
        if (!w || !h) return null;

        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;

        const ctx = c.getContext('2d', { alpha: false, desynchronized: true });
        if (!ctx) return null;

        ctx.imageSmoothingEnabled = true;
        try { ctx.imageSmoothingQuality = 'high'; } catch (_) { }

        // FIX: Use the correct filter string for recording
        const filterString = getCurrentFilterString();
        log('Using filter for recording:', filterString);

        const draw = (t) => {
            if (!REC_PIPE.active) return;

            const dt = t - (REC_PIPE.lastDraw || 0);
            const minDt = 1000 / Math.max(10, REC_PIPE.fps);
            if (dt < (minDt * 0.55)) {
                REC_PIPE.raf = requestAnimationFrame(draw);
                return;
            }
            REC_PIPE.lastDraw = t;

            try {
                ctx.save();
                ctx.filter = filterString || 'none';
                ctx.drawImage(video, 0, 0, w, h);
                ctx.restore();
                // Composite active GLSL (WebGL-type) Custom Filter Code overlays onto recording frame
                bakeWebglOverlaysOntoCanvas(ctx, w, h);
                // Composite active Canvas 2D overlays onto recording frame
                bakeCanvas2DOverlaysOntoCanvas(ctx, w, h);
                // Before/After slider active → bake the unfiltered left half + divider
                bakeBeforeAfterOntoCanvas(ctx, video, w, h);
            } catch (e) {
                if (statusEl) statusEl.textContent = 'Recording stopped: blocked (DRM/cross-origin).';
                // FIX: Evaluate REC.stopRequested
                REC.stopRequested = true;
                if (REC.mr && REC.mr.state === 'recording') {
                    try { REC.mr.stop(); } catch (_) { }
                }
                return;
            }

            REC_PIPE.raf = requestAnimationFrame(draw);
        };

        let stream = null;
        try { stream = c.captureStream(REC_PIPE.fps); } catch (_) { return null; }

        let audioTracks = [];
        let audioNote = '';
        try {
            if (isFirefox()) {
                const tap = ensureAudioTap(video);
                if (tap && tap.tracks && tap.tracks.length) {
                    audioTracks = tap.tracks.slice();
                    audioNote = 'Audio: WebAudio tap';
                }
            }
            if (!audioTracks.length) {
                const vs = (video.captureStream && video.captureStream()) || (video.mozCaptureStream && video.mozCaptureStream());
                if (vs) {
                    const at = vs.getAudioTracks ? vs.getAudioTracks() : [];
                    if (at && at.length) {
                        audioTracks = at.slice();
                        audioNote = 'Audio: captureStream';
                    }
                }
            }
        } catch (_) { }

        try {
            (audioTracks || []).forEach(at => {
                try {
                    stream.addTrack(at);
                    REC_PIPE.audioTracks.push(at);
                } catch (_) { }
            });
        } catch (_) { }

        REC_PIPE.active = true;
        REC_PIPE.v = video;
        REC_PIPE.canvas = c;
        REC_PIPE.ctx = ctx;
        REC_PIPE.stream = stream;
        REC_PIPE.lastDraw = 0;

        REC_PIPE.raf = requestAnimationFrame(draw);

        if (statusEl && audioTracks.length && audioNote) {
            if (statusEl.textContent && statusEl.textContent.startsWith('Tip:')) {
                statusEl.textContent = audioNote;
            }
        }

        return stream;
    }

    // ---------- Robust recorder ----------
    const REC = {
        active: false,
        stopRequested: false,
        mr: null,
        chunks: [],
        v: null,
        mime: '',
        ext: 'webm',
        startTime: 0,
        timerInterval: null,
        currentVideo: null  // Track current video for HUD positioning
    };

    function pickRecorderMime(hasAudio) {
        const mp4Audio = [
            'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
            'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
            'video/mp4'
        ];
        const webmAudio = [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        const mp4NoAudio = [
            'video/mp4;codecs=avc1.4D401F',
            'video/mp4;codecs=avc1.4D401F',
            'video/mp4'
        ];
        const webmNoAudio = [
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        const cands = hasAudio ? [...mp4Audio, ...webmAudio] : [...mp4NoAudio, ...webmNoAudio];
        for (const m of cands) {
            try { if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m; } catch (_) { }
        }
        return '';
    }

    function getExtFromMime(mime) {
        const m = String(mime || '').toLowerCase();
        if (m.includes('video/mp4')) return 'mp4';
        return 'webm';
    }

    function safeBlobTypeFromRecorder(mr, fallback) {
        try {
            const mt = (mr && mr.mimeType) ? String(mr.mimeType) : '';
            if (mt) return mt;
        } catch (_) { }
        return fallback || 'video/webm';
    }

    // Recording HUD functions
    function createRecordingHUD() {
        let hud = document.getElementById(RECORDING_HUD_ID);
        if (hud) return hud;

        hud = document.createElement('div');
        hud.id = RECORDING_HUD_ID;
        hud.style.cssText = `
            position: absolute;
            top: 10px;
            left: 10px;
            background: rgba(0, 0, 0, 0.8);
            color: #ff4444;
            padding: 6px 12px;
            border-radius: 20px;
            font-family: monospace;
            font-size: 14px;
            font-weight: bold;
            z-index: 2147483647;
            display: none;
            align-items: center;
            gap: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.5);
            border: 1px solid rgba(255, 68, 68, 0.6);
            backdrop-filter: blur(4px);
            pointer-events: none;
            transform: translateZ(0);
            letter-spacing: 0.5px;
        `;

        const redDot = document.createElement('span');
        redDot.style.cssText = `
            width: 12px;
            height: 12px;
            background: #ff4444;
            border-radius: 50%;
            display: inline-block;
            animation: gvf-record-pulse 1.2s ease-in-out infinite;
            box-shadow: 0 0 10px rgba(255, 68, 68, 0.8);
        `;

        const timeDisplay = document.createElement('span');
        timeDisplay.id = 'gvf-record-time';
        timeDisplay.textContent = '00:00';
        timeDisplay.style.cssText = `
            text-shadow: 0 0 5px rgba(255, 68, 68, 0.5);
        `;

        hud.appendChild(redDot);
        hud.appendChild(timeDisplay);

        // Add animation style if not already present
        if (!document.getElementById('gvf-record-style')) {
            const style = document.createElement('style');
            style.id = 'gvf-record-style';
            style.textContent = `
                @keyframes gvf-record-pulse {
                    0% { opacity: 1; transform: scale(1); }
                    50% { opacity: 0.6; transform: scale(1.2); }
                    100% { opacity: 1; transform: scale(1); }
                }
            `;
            document.head.appendChild(style);
        }

        return hud;
    }

    function positionRecordingHUD(video) {
        const hud = document.getElementById(RECORDING_HUD_ID);
        if (!hud || !video) return;

        // Keep HUD in document.body so it shares the same stacking context as
        // the fixed GLSL overlay canvases (z-index:2147483645). That guarantees
        // our z-index:2147483647 actually wins and the timer stays visible.
        if (hud.parentNode !== document.body) {
            document.body.appendChild(hud);
        }

        const r = gvfCachedRect(video);
        hud.style.position = 'fixed';
        hud.style.top = (r.top + 10) + 'px';
        hud.style.left = (r.left + 10) + 'px';
        hud.style.right = 'auto';
        hud.style.bottom = 'auto';
        hud.style.transform = 'none';
    }

    function updateRecordingTimer() {
        if (!REC.active) return;

        const hud = document.getElementById(RECORDING_HUD_ID);
        if (!hud) return;

        const timeDisplay = document.getElementById('gvf-record-time');
        if (!timeDisplay) return;

        const elapsed = Math.floor((Date.now() - REC.startTime) / 1000);
        const minutes = Math.floor(elapsed / 60);
        const seconds = elapsed % 60;
        timeDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;


        if (REC.currentVideo && REC.currentVideo.parentNode) {
            positionRecordingHUD(REC.currentVideo);
        }
    }

    function startRecordingTimer(video) {
        REC.startTime = Date.now();
        REC.currentVideo = video;


        const hud = createRecordingHUD();

        document.body.appendChild(hud);
        positionRecordingHUD(video);

        hud.style.display = 'flex';

        if (REC.timerInterval) clearInterval(REC.timerInterval);
        REC.timerInterval = setInterval(updateRecordingTimer, 100);

        log('Recording HUD started');
    }

    function stopRecordingTimer() {
        if (REC.timerInterval) {
            clearInterval(REC.timerInterval);
            REC.timerInterval = null;
        }

        const hud = document.getElementById(RECORDING_HUD_ID);
        if (hud) {
            hud.style.display = 'none';

            if (hud.parentNode) {
                hud.parentNode.removeChild(hud);
            }
        }
        REC.currentVideo = null;
        log('Recording HUD stopped');
    }

    // Draws the unfiltered video into the left part of an already filtered capture frame,
    // matching the on-screen Before/After slider position. Returns true if baked.
    function bakeBeforeAfterOntoCanvas(ctx, video, w, h) {
        if (!BeforeAfterSlider.isActive() || BeforeAfterSlider.getVideo() !== video) return false;
        const sx = Math.round(BeforeAfterSlider.getContentPos() * w);
        ctx.save();
        ctx.filter = 'none';
        if (sx > 0) {
            ctx.beginPath();
            ctx.rect(0, 0, sx, h);
            ctx.clip();
            ctx.drawImage(video, 0, 0, w, h);
        }
        ctx.restore();

        ctx.save();
        ctx.filter = 'none';
        const lw = Math.max(2, Math.round(w / 640));
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = lw * 2;
        ctx.fillStyle = '#fff';
        ctx.fillRect(sx - lw / 2, 0, lw, h);
        ctx.shadowBlur = 0;

        const fs = Math.max(12, Math.round(h * 0.03));
        const pad = Math.round(fs * 0.5), m = Math.round(fs * 0.7);
        ctx.font = `600 ${fs}px system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        const label = (text, x, alignRight) => {
            const tw = ctx.measureText(text).width;
            const bx = alignRight ? x - tw - pad * 2 : x;
            ctx.fillStyle = 'rgba(0,0,0,0.65)';
            ctx.fillRect(bx, m, tw + pad * 2, fs + pad);
            ctx.fillStyle = '#fff';
            ctx.fillText(text, bx + pad, m + (fs + pad) / 2);
        };
        label('BEFORE', m, false);
        label('AFTER', w - m, true);
        ctx.restore();
        return true;
    }

    async function takeVideoScreenshot(statusEl) {
        const v = getActiveVideoForCapture();
        if (!v) { if (statusEl) statusEl.textContent = 'No video found.'; return; }

        const w = Math.max(2, v.videoWidth || 0);
        const h = Math.max(2, v.videoHeight || 0);
        if (!w || !h) { if (statusEl) statusEl.textContent = 'Video not ready.'; return; }

        const chk = canBakeToCanvas(v);
        if (!chk.ok) { if (statusEl) statusEl.textContent = `Screenshot blocked: ${chk.reason}`; return; }

        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { alpha: false, desynchronized: true });
        if (!ctx) { if (statusEl) statusEl.textContent = 'Canvas unavailable.'; return; }

        ctx.imageSmoothingEnabled = true;
        try { ctx.imageSmoothingQuality = 'high'; } catch (_) { }

        // FIX: Use the correct filter string for screenshots
        const filterString = getCurrentFilterString();
        log('Using filter for screenshot:', filterString);

        try {
            ctx.save();
            ctx.filter = filterString || 'none';
            ctx.drawImage(v, 0, 0, w, h);
            ctx.restore();
            ctx.getImageData(0, 0, 1, 1);
        } catch (_) {
            if (statusEl) statusEl.textContent = 'Screenshot blocked (cross-origin/DRM).';
            return;
        }

        // Composite active GLSL (WebGL-type) Custom Filter Code overlays onto screenshot
        bakeWebglOverlaysOntoCanvas(ctx, w, h);
        // Composite active Canvas 2D overlays onto screenshot
        bakeCanvas2DOverlaysOntoCanvas(ctx, w, h);
        // Before/After slider active → bake the unfiltered left half + divider
        const isCompare = bakeBeforeAfterOntoCanvas(ctx, v, w, h);

        c.toBlob((blob) => {
            if (!blob) { if (statusEl) statusEl.textContent = 'Screenshot failed.'; return; }
            const name = tsName(isCompare ? 'gvf_compare' : 'gvf_screenshot', 'png');
            dlBlob(blob, name);
            if (statusEl) statusEl.textContent = `Screenshot saved: ${name}`;
        }, 'image/png');
    }

    async function toggleVideoRecord(statusEl, btnEl) {
        if (REC.active) {
            try {
                REC.stopRequested = true;

                if (btnEl) {
                    btnEl.textContent = 'Stopping...';
                    btnEl.disabled = true;
                    btnEl.style.opacity = '0.6';
                    btnEl.style.cursor = 'not-allowed';
                }
                if (statusEl) statusEl.textContent = 'Finalizing recording...';

                if (REC.mr && REC.mr.state === 'recording') {
                    try { REC.mr.requestData(); } catch (_) { }
                    setTimeout(() => {
                        try { REC.mr.stop(); } catch (_) { }
                    }, 700);
                } else {
                    try { REC.mr && REC.mr.stop(); } catch (_) { }
                }

                stopRecordingTimer();
            } catch (_) { }
            return;
        }

        const v = getActiveVideoForCapture();
        if (!v) { if (statusEl) statusEl.textContent = 'No video found.'; return; }

        const chk = canBakeToCanvas(v);
        if (!chk.ok) {
            if (statusEl) statusEl.textContent = `Recording disabled: ${chk.reason}`;
            if (btnEl) {
                btnEl.disabled = true;
                btnEl.textContent = 'DRM blocked';
                btnEl.style.opacity = '0.55';
                btnEl.style.cursor = 'not-allowed';
            }
            return;
        }

        if (!window.MediaRecorder) {
            if (statusEl) statusEl.textContent = 'MediaRecorder not supported.';
            return;
        }

        try { if (isFirefox()) await resumeAudioContextsFor(v); } catch (_) { }

        const filteredStream = startCanvasRecorderPipeline(v, statusEl);
        if (!filteredStream) {
            if (statusEl) statusEl.textContent = 'Recording not supported (canvas capture failed).';
            return;
        }

        const hasAudio = (() => {
            try { return filteredStream.getAudioTracks && filteredStream.getAudioTracks().length > 0; } catch (_) { }
            return false;
        })();

        const mime = pickRecorderMime(hasAudio);
        if (!mime) {
            stopCanvasRecorderPipeline();
            if (statusEl) statusEl.textContent = 'No supported recording format (mp4/webm).';
            return;
        }

        const ext = getExtFromMime(mime);

        REC.active = true;
        REC.stopRequested = false;
        REC.v = v;
        REC.mime = mime;
        REC.ext = ext;
        REC.chunks = [];
        REC.compare = BeforeAfterSlider.isActive();

        if (btnEl) {
            btnEl.disabled = false;
            btnEl.textContent = 'Stop Record';
            btnEl.style.opacity = '1';
            btnEl.style.cursor = 'pointer';
        }

        if (statusEl) {
            if (hasAudio) statusEl.textContent = `Recording... (${ext.toUpperCase()})`;
            else statusEl.textContent = `Recording... (${ext.toUpperCase()} (no audio)) — site may block audio capture.`;
        }

        startRecordingTimer(v);

        let mr;
        try {
            const opts = {
                mimeType: mime,
                videoBitsPerSecond: 6_000_000,
                audioBitsPerSecond: 96_000
            };
            mr = new MediaRecorder(filteredStream, opts);
        } catch (_) {
            stopCanvasRecorderPipeline();
            REC.active = false;
            stopRecordingTimer();
            if (btnEl) btnEl.textContent = 'Record';
            if (statusEl) statusEl.textContent = 'Recorder init failed.';
            return;
        }

        REC.mr = mr;

        mr.ondataavailable = (ev) => {
            if (ev && ev.data && ev.data.size > 0) REC.chunks.push(ev.data);
        };

        mr.onerror = () => {
            try { mr.stop(); } catch (_) { }
        };

        mr.onstop = () => {
            setTimeout(() => {
                try {
                    const type = safeBlobTypeFromRecorder(mr, (REC.ext === 'mp4' ? 'video/mp4' : 'video/webm'));
                    const blob = new Blob(REC.chunks, { type });

                    if (!blob || blob.size < 50_000) {
                        if (statusEl) statusEl.textContent = 'Save failed (empty/too small). DRM/cross-origin or tab slept.';
                    } else {
                        const name = tsName(REC.compare ? 'gvf_compare_record' : 'gvf_record', REC.ext);
                        dlBlob(blob, name);

                        if (statusEl) {
                            const note = (REC.ext === 'webm')
                                ? 'Saved (WebM). If Windows player refuses: open with VLC.'
                                : 'Saved (MP4).';
                            statusEl.textContent = `Saved: ${name} — ${note}`;
                        }
                    }
                } catch (e) {
                    if (statusEl) statusEl.textContent = 'Save failed.';
                }

                stopCanvasRecorderPipeline();

                REC.active = false;
                REC.mr = null;
                REC.chunks = [];
                REC.v = null;
                REC.mime = '';
                REC.ext = 'webm';
                REC.stopRequested = false;

                if (btnEl) {
                    btnEl.disabled = false;
                    btnEl.style.opacity = '1';
                    btnEl.style.cursor = 'pointer';
                    btnEl.textContent = 'Record';
                }
            }, 250);
        };

        try { mr.start(); } catch (_) {
            stopCanvasRecorderPipeline();
            stopRecordingTimer();
            if (statusEl) statusEl.textContent = 'Recorder start failed.';
            try { mr.stop(); } catch (__) { }
        }
    }

    // -------------------------
    // DEBUG / LOGGING
    // -------------------------
    const LOG = {
        on: !!logs,
        tag: '[GVF]',
        lastTickMs: 0,
        tickEveryMs: 1000,
        lastToneMs: 0,
        toneEveryMs: 800
    };

    function log(...a) { if (!LOG.on) return; try { console.log(LOG.tag, ...a); } catch (_) { } }
    function logW(...a) { if (!LOG.on) return; try { console.warn(LOG.tag, ...a); } catch (_) { } }
    function logToggle(name, state, extra) { log(`${name}:`, state ? 'ON' : 'OFF', extra || ''); }

    // Debug Toggle Function
    function toggleDebug() {
        debug = !debug;
        logs = debug; // Sync logs with debug
        gmSet(K.DEBUG, debug);
        gmSet(K.LOGS, logs);

        LOG.on = logs;

        logToggle('Debug Mode', debug);
        logToggle('Console Logs', logs);

        // Update Auto-Dot immediately
        setAutoDotState(autoOn ? (debug ? 'idle' : 'off') : 'off');
        scheduleOverlayUpdate();

        // Short confirmation in console
        if (debug) {
            console.log('%c[GVF] Debug Mode ACTIVATED - Visual debug dots visible', 'color: #00ff00; font-weight: bold');
        } else {
            console.log('%c[GVF] Debug Mode DEACTIVATED - Visual debug dots hidden', 'color: #ff6666; font-weight: bold');
        }
    }

    // -------------------------
    // Global state
    // -------------------------
    let enabled = !!gmGet(K.enabled, true);
    let darkMoody = !!gmGet(K.moody, true);
    let tealOrange = !!gmGet(K.teal, false);
    let vibrantSat = !!gmGet(K.vib, false);
    let iconsShown = !!gmGet(K.icons, false);

    const isFirefoxBrowser = isFirefox();

    // Browser-specific defaults (Firefox renders the SVG chain differently).
    const _GVF_TONE_DEFAULTS = isFirefoxBrowser
        ? { SL: 1.3, SR: -1.1, BL: 0.3, WL: 0.2, DN: 0.6, PROF: 'off' }
        : { SL: 1.0, SR: 0.5, BL: 1.2, WL: 0.2, DN: -0.6, PROF: 'user' };
    let sl = Number(gmGet(K.SL, _GVF_TONE_DEFAULTS.SL));
    let sr = Number(gmGet(K.SR, _GVF_TONE_DEFAULTS.SR));
    let bl = Number(gmGet(K.BL, _GVF_TONE_DEFAULTS.BL));
    let wl = Number(gmGet(K.WL, _GVF_TONE_DEFAULTS.WL));
    let dn = Number(gmGet(K.DN, _GVF_TONE_DEFAULTS.DN));
    let profile = String(gmGet(K.PROF, _GVF_TONE_DEFAULTS.PROF)).toLowerCase();

    // One-time migration: BL direction was flipped (higher = deeper blacks), old default -1.2 becomes 1.2
    if (!gmGet(K.MIG_BL_FLIP, false)) {
        if (Math.abs(Number(bl) + 1.2) < 0.005) { bl = 1.2; gmSet(K.BL, bl); }
        gmSet(K.MIG_BL_FLIP, true);
    }

    let hdr =Number(gmGet(K.HDR, 0.0));
    let edge = Number(gmGet(K.EDGE, 0.0));

    if (!['off', 'film', 'anime', 'gaming', 'eyecare', 'user'].includes(profile)) profile = 'off';

    let renderMode = String(gmGet(K.RENDER_MODE, 'svg')).toLowerCase();
    if (!['svg', 'gpu'].includes(renderMode)) renderMode = 'svg';

    let gradingHudShown = !!gmGet(K.G_HUD, false);
    let ioHudShown = !!gmGet(K.I_HUD, false);
    let scopesHudShown = !!gmGet(K.S_HUD, false);

    // GLSL render loop mode: 'light' = 30fps, 'normal' = 60fps, 'turbo' = up to 120fps (still source-frame limited)
    let glslMode = String(gmGet(K.GLSL_MODE, 'normal'));
    if (!['light', 'normal', 'turbo'].includes(glslMode)) glslMode = 'normal';

    let u_contrast = Number(gmGet(K.U_CONTRAST, 0.0));
    let u_black = Number(gmGet(K.U_BLACK, 0.0));
    let u_white = Number(gmGet(K.U_WHITE, 0.0));
    let u_highlights = Number(gmGet(K.U_HIGHLIGHTS, 0.0));
    let u_shadows = Number(gmGet(K.U_SHADOWS, 0.0));
    let u_sat = Number(gmGet(K.U_SAT, 0.0));
    let u_vib = Number(gmGet(K.U_VIB, 0.0));
    let u_sharp = Number(gmGet(K.U_SHARP, 0.0));
    let u_gamma = Number(gmGet(K.U_GAMMA, 0.0));
    let u_grain = Number(gmGet(K.U_GRAIN, 0.0));
    let u_hue = Number(gmGet(K.U_HUE, 0.0));

    let u_r_gain = Number(gmGet(K.U_R_GAIN, 128));
    let u_g_gain = Number(gmGet(K.U_G_GAIN, 128));
    let u_b_gain = Number(gmGet(K.U_B_GAIN, 128));

    let autoOn = !!gmGet(K.AUTO_ON, true);
    let notify = !!gmGet(K.NOTIFY, true);
    let autoStrength = Number(gmGet(K.AUTO_STRENGTH, 0.65));
    autoStrength = clamp(autoStrength, 0, 1);
    let autoLockWB = !!gmGet(K.AUTO_LOCK_WB, true);

    // Color blindness filter
    let cbFilter = String(gmGet(K.CB_FILTER, 'none')).toLowerCase();
    if (!['none', 'protanopia', 'deuteranopia', 'tritanomaly'].includes(cbFilter)) cbFilter = 'none';

    // Initialize Profile Management
    loadUserProfiles();
    loadLutProfiles();

    const HK = { base: 'b', moody: 'd', teal: 'o', vib: 'v', icons: 'h' };

    function normSL() { return snap0(roundTo(clamp(Number(sl) || 0, -2, 2), 0.01), 0.005); }
    function normSR() { return snap0(roundTo(clamp(Number(sr) || 0, -2, 2), 0.01), 0.005); }
    function normBL() { return snap0(roundTo(clamp(Number(bl) || 0, -2, 2), 0.01), 0.005); }
    function normWL() { return snap0(roundTo(clamp(Number(wl) || 0, -2, 2), 0.01), 0.005); }
    function normDN() { return snap0(roundTo(clamp(Number(dn) || 0, -1.5, 1.5), 0.01), 0.005); }
    function normHDR() { return snap0(roundTo(clamp(Number(hdr) || 0, -1.0, 2.0), 0.01), 0.005); }
    function normEDGE() { return snap0(roundTo(clamp(Number(edge) || 0, 0, 1.0), 0.01), 0.005); }
    function normU(v) { return roundTo(clamp(Number(v) || 0, -10, 10), 0.1); }
    // Gamma slider -> gamma value. Curve is out = in^(1/g): black and white stay fixed,
    // g > 1 brightens midtones, g < 1 darkens them.
    function userGammaValue(v) {
        const gs = GVF_GAMMA_SETTINGS;
        const d = gs.higherIsBrighter === false ? -normU(v) : normU(v);
        return clamp(1.0 + (d * gs.perStep), gs.min, gs.max);
    }
    function gammaShadowSlope() {
        const sl = Number(GVF_GAMMA_SETTINGS.maxShadowSlope) || 0;
        return sl > 0 ? Math.max(1, sl) : 0;
    }
    function gammaCurve(x, g) {
        if (Math.abs(g - 1.0) < 0.0005) return x;
        let y = Math.pow(Math.max(0, x), 1.0 / g);
        const sl = gammaShadowSlope();
        if (sl > 0) y = Math.min(y, x * sl);
        return clamp(y, 0, 1);
    }
    // Grading sliders -> filter values (see GVF_*_SETTINGS)
    function userFactor(v, cfg) { return clamp(1.0 + (normU(v) * cfg.perStep), cfg.min, cfg.max); }
    function userOffset(v, cfg) { return clamp(normU(v) * cfg.perStep, -cfg.maxOffset, cfg.maxOffset); }
    // Contrast curve amount: midtone slope - 1, limited so the curve never inverts
    function userContrastAmount(v) {
        const d = GVF_CONTRAST_SETTINGS.higherIsMore === false ? -normU(v) : normU(v);
        return clamp(userFactor(d, GVF_CONTRAST_SETTINGS) - 1.0, -0.95, 0.95);
    }
    function contrastPivot() { return clamp(Number(GVF_CONTRAST_SETTINGS.pivot) || 0.5, 0.2, 0.8); }
    // exponent that moves the pivot to 0.5 (pivot^k = 0.5)
    function contrastPivotExp() { return Math.log(0.5) / Math.log(contrastPivot()); }
    function contrastCurve(x, amount) {
        const k = contrastPivotExp();
        const u = Math.pow(clamp(x, 0, 1), k);
        const v = clamp(u - amount * Math.sin(2 * Math.PI * u) / (2 * Math.PI), 0, 1);
        return Math.pow(v, 1 / k);
    }
    // Saturation curve amount (gain - 1), see GVF_SATURATION_SETTINGS
    function userSaturationAmount(v) {
        const d = GVF_SATURATION_SETTINGS.higherIsMore === false ? -normU(v) : normU(v);
        return clamp(userFactor(d, GVF_SATURATION_SETTINGS) - 1.0, -1.0, 1.0);
    }
    function saturationPower() { return Math.max(0, Number(GVF_SATURATION_SETTINGS.power) || 0); }
    // true when this amount is applied as uniform saturate (no per-pixel curve needed)
    function saturationIsUniform(a) {
        return saturationPower() === 0 || (a < 0 && GVF_SATURATION_SETTINGS.desaturateEvenly !== false);
    }
    // Vibrance curve amount (gain - 1 for grey-ish colors), see GVF_VIBRANCE_SETTINGS
    function userVibranceAmount(v) {
        const d = GVF_VIBRANCE_SETTINGS.higherIsMore === false ? -normU(v) : normU(v);
        return clamp(userFactor(d, GVF_VIBRANCE_SETTINGS) - 1.0, -1.0, 1.0);
    }
    function vibranceSkinProtect() { return clamp(Number(GVF_VIBRANCE_SETTINGS.skinProtect) || 0, 0, 1); }
    function vibrancePower() { return Math.max(0.5, Number(GVF_VIBRANCE_SETTINGS.power) || 3); }
    function userBlackOffset(v) {
        const o = userOffset(v, GVF_BLACK_SETTINGS);
        return GVF_BLACK_SETTINGS.higherIsDarker === false ? -o : o;
    }
    function userWhiteOffset(v) {
        const o = userOffset(v, GVF_WHITE_SETTINGS);
        return GVF_WHITE_SETTINGS.higherIsBrighter === false ? -o : o;
    }
    // Highlights curve: peak value of in^p * (1 - in) is used to normalize the shift
    function highlightsPower() { return Math.max(1, Number(GVF_HIGHLIGHTS_SETTINGS.power) || 3); }
    function highlightsThreshold() { return clamp(Number(GVF_HIGHLIGHTS_SETTINGS.threshold) || 0, 0, 0.9); }
    function highlightsCurvePeak() {
        const p = highlightsPower();
        return Math.pow(p / (p + 1), p) / (p + 1);
    }
    // Signed peak shift; limited so the curve never inverts (in either direction)
    function userHighlightsAmount(v) {
        const hs = GVF_HIGHLIGHTS_SETTINGS;
        const d = hs.higherIsBrighter ? normU(v) : -normU(v);
        const p = highlightsPower(), range = 1 - highlightsThreshold(), peak = highlightsCurvePeak();
        // steepest rise of t^p * (1 - t), limits darkening
        let maxRise = 0;
        for (let i = 1; i < 200; i++) {
            const t = i / 200;
            maxRise = Math.max(maxRise, p * Math.pow(t, p - 1) - (p + 1) * Math.pow(t, p));
        }
        const darkCap = Math.min(Math.max(0, Number(hs.maxDarken) || 0), 0.95 * peak * range / Math.max(maxRise, 0.0001));
        return clamp(d * hs.perStep, -darkCap, peak * range * 0.95);
    }
    function highlightsCurve(x, amount) {
        const th = highlightsThreshold();
        if (x <= th) return clamp(x, 0, 1);
        const t = (x - th) / (1 - th);
        return clamp(x + (amount / highlightsCurvePeak()) * Math.pow(t, highlightsPower()) * (1 - t), 0, 1);
    }
    // Hue rotation as RGB 3x3 matrix (rows), rotation of (Cb, Cr) around the luma axis
    function hueRotationMatrix(deg) {
        const t = deg * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t);
        const lr = 0.2126, lg = 0.7152, lb = 0.0722, kb = 1.8556, kr = 1.5748;
        const rot = (c) => {
            const y = lr * c[0] + lg * c[1] + lb * c[2];
            const cb = (c[2] - y) / kb, cr = (c[0] - y) / kr;
            const cb2 = cs * cb - sn * cr, cr2 = sn * cb + cs * cr;
            const r = y + kr * cr2, b = y + kb * cb2;
            return [r, (y - lr * r - lb * b) / lg, b];
        };
        const cr = rot([1, 0, 0]), cg = rot([0, 1, 0]), cbl = rot([0, 0, 1]);
        return [
            [cr[0], cg[0], cbl[0]],
            [cr[1], cg[1], cbl[1]],
            [cr[2], cg[2], cbl[2]]
        ];
    }
    function userHueDegrees(v) {
        const hs = GVF_HUE_SETTINGS;
        const d = hs.reverse === true ? -normU(v) : normU(v);
        return clamp(d * hs.perStep, -hs.maxDegrees, hs.maxDegrees);
    }
    function hueSkinProtect() { return clamp(Number(GVF_HUE_SETTINGS.skinProtect) || 0, 0, 1); }
    function userGrainAmount(v) {
        const gs = GVF_GRAIN_SETTINGS;
        const d = gs.higherIsMore ? normU(v) : -normU(v);
        return Math.max(0, d * gs.perStep);
    }
    function grainPower() { return Math.max(0, Number(GVF_GRAIN_SETTINGS.power) || 0); }
    function grainPeak() { return clamp(Number(GVF_GRAIN_SETTINGS.peak) || 0.5, 0.2, 0.8); }
    // exponent that moves the peak to 0.5 (peak^k = 0.5)
    function grainPeakExp() { return Math.log(0.5) / Math.log(grainPeak()); }
    function grainColorAmount() { return clamp(Number(GVF_GRAIN_SETTINGS.colorAmount) || 0, 0, 1); }
    // Grain weight by luma (0..1): strongest at the peak, 0 at black and white
    function grainWeight(l) {
        const p = grainPower();
        if (p === 0) return 1;
        const lk = Math.pow(clamp(l, 0, 1), grainPeakExp());
        return Math.pow(clamp(4 * lk * (1 - lk), 0, 1), p);
    }
    // Black/White Level -> levels mapping (input black/white point, output black/white)
    function userLevels() {
        const b = userBlackOffset(u_black);
        const w = userWhiteOffset(u_white);
        return {
            inBlack: Math.max(0, b),
            inWhite: 1 - Math.max(0, w),
            outBlack: Math.max(0, -b),
            outWhite: 1 + Math.min(0, w)
        };
    }
    function userLevelsActive() { return normU(u_black) !== 0 || normU(u_white) !== 0; }
    function levelsSoftness(cfg) { return clamp(Number(cfg.softness) || 0, 0, 0.5); }
    // Smooth toe: 0 below -k, (t + k)^2 / (4k) between, t above k (C1-continuous)
    function softToe(t, k) {
        if (k <= 0) return Math.max(0, t);
        if (t <= -k) return 0;
        if (t >= k) return t;
        return (t + k) * (t + k) / (4 * k);
    }
    function levelsCurve(x, L) {
        let t = (x - L.inBlack) / Math.max(L.inWhite - L.inBlack, 0.0001);
        if (L.inBlack > 0.0001) t = softToe(t, levelsSoftness(GVF_BLACK_SETTINGS));
        if (L.inWhite < 0.9999) t = 1 - softToe(1 - t, levelsSoftness(GVF_WHITE_SETTINGS));
        t = clamp(t, 0, 1);
        return L.outBlack + (L.outWhite - L.outBlack) * t;
    }
    // Shadows curve: mirror of the highlights curve, peak of in * (1 - in)^p normalizes the shift
    function shadowsCurvePower() { return Math.max(1, Number(GVF_SHADOWS_SETTINGS.power) || 3); }
    function shadowsCurvePeak() {
        const p = shadowsCurvePower();
        return Math.pow(p / (p + 1), p) / (p + 1);
    }
    function shadowsThreshold() { return clamp(Number(GVF_SHADOWS_SETTINGS.threshold) || 1, 0.1, 1); }
    // Signed peak shift; limited so the curve never inverts (in either direction)
    function userShadowsAmount(v) {
        const ss = GVF_SHADOWS_SETTINGS;
        const d = ss.higherIsDarker ? -normU(v) : normU(v);
        const p = shadowsCurvePower(), range = shadowsThreshold(), peak = shadowsCurvePeak();
        // steepest fall of t * (1 - t)^p, limits brightening
        let maxFall = 0;
        for (let i = 1; i < 200; i++) {
            const t = i / 200;
            maxFall = Math.max(maxFall, -(Math.pow(1 - t, p) - p * t * Math.pow(1 - t, p - 1)));
        }
        const brightCap = Math.min(Math.max(0, Number(ss.maxBrighten) || 0), 0.95 * peak * range / Math.max(maxFall, 0.0001));
        return clamp(d * ss.perStep, -peak * range * 0.95, brightCap);
    }
    function shadowsCurve(x, amount) {
        const th = shadowsThreshold();
        if (x >= th) return clamp(x, 0, 1);
        const t = Math.max(0, x) / th;
        return clamp(x + (amount / shadowsCurvePeak()) * t * Math.pow(1 - t, shadowsCurvePower()), 0, 1);
    }
    function glslFloat(x) { return Number(x).toFixed(4); }
    function userSharpenValue(v) { return GVF_SHARPEN_SETTINGS.higherIsSharper === false ? -uDelta(v) : uDelta(v); }
    function sharpenLightHalo() { return clamp(Number(GVF_SHARPEN_SETTINGS.lightHalo ?? 1), 0, 1); }
    function sharpenDarkHalo() { return clamp(Number(GVF_SHARPEN_SETTINGS.darkHalo ?? 1), 0, 1); }
    function sharpenSkinProtect() { return clamp(Number(GVF_SHARPEN_SETTINGS.skinProtect) || 0, 0, 1); }
    // Sharpen detail curve: detail d -> brightness change (see GVF_SHARPEN_SETTINGS)
    function sharpenCurve(d, amount) {
        const ss = GVF_SHARPEN_SETTINGS;
        const m = Math.max(0.001, Number(ss.maxChange) || 0.15);
        const t = Math.max(0, Number(ss.noiseThreshold) || 0);
        const ad = Math.abs(d);
        let gate = 1;
        if (t > 0) { const k = clamp(ad / (2 * t), 0, 1); gate = k * k * (3 - 2 * k); }
        const y = amount * d * gate / m;
        return m * y / Math.sqrt(1 + y * y);
    }
    function uDelta(v) { return normU(v); }
    function normRGB(v) { return clamp(Math.round(Number(v) || 128), 0, 255); }
    function rgbGainToFactor(v) { return (normRGB(v) / 128); }

    function getSharpenA() { return Math.max(0, normSL()) * 1.0; }
    function getBlurSigma() { return Math.max(0, -normSL()) * 1.0; }
    function getRadius() { return Math.max(0.1, Math.abs(normSR())); }
    function blackToOffset(v) { return -clamp(v, -2, 2) * 0.04; } // higher = deeper blacks
    function whiteToHiAdj(v) { return clamp(v, -2, 2) * 0.06; }
    function dnToDenoiseMix(v) { return clamp(v, 0, 1.5) * 0.5; }
    function dnToDenoiseSigma(v) { return clamp(v, 0, 1.5) * 0.8; }
    function dnToGrainAlpha(v) { return clamp(-v, 0, 1.5) * (0.20 / 1.5); }

    const PROF = {
        off: { name: 'Off', color: 'transparent' },
        film: { name: 'Movie', color: '#00b050' },
        anime: { name: 'Anime', color: '#1e6fff' },
        gaming: { name: 'Gaming', color: '#ff2a2a' },
        eyecare: { name: 'EyeCare', color: '#ffaa33' },
        user: { name: 'User', color: '#bfbfbf' }
    };

    const PROFILE_VIDEO_OUTLINE = false;

    // -------------------------
    // Color blindness filter matrices
    // -------------------------
    function getColorBlindnessMatrix(type, strength = 1.0) {

    const k = Math.max(0, Math.min(1, strength));

    // Helper: lerp a matrix towards identity by strength (so k=0 => no change)
    const I = matIdentity4x5();
    const mix = (M) => M.map((v, i) => I[i] + (v - I[i]) * k);

    if (type === 'protanopia') {

        const M = [
            0.9715365562, 0.0000451198, 0.0000221655, 0, 0.0054466531,
            0.4906507166, 0.4721896523, 0.0000465477, 0, 0.0045839181,
            0.4515750655, -0.3950199862, 0.7845041177, 0, 0.0772238079,
            0, 0, 0, 1, 0
        ];
        return mix(M);
    }

    if (type === 'deuteranopia') {

        const M = [
            1.1313510788, -0.2442083804, 0.0000487006, 0, 0.0570148323,
            0.0001729681, 0.9711718674, 0.0000761152, 0, 0.0057285327,
            -0.1474623881, 0.1563820548, 0.9401548784, 0, 0.0166599033,
            0, 0, 0, 1, 0
        ];
        return mix(M);
    }

    if (type === 'tritanomaly' || type === 'tritanopia') {

        const M = [
            0.92, -0.06, 0.00, 0, 0,
            0.04, 1.05, 0.00, 0, 0,
            0.00, -0.02, 1.02, 0, 0,
            0, 0, 0, 1, 0
        ];
        return mix(M);
    }


    return matIdentity4x5();
    }

    // -------------------------
    // 5x5 Color Matrix utils
    // -------------------------
    const LUMA = { r: 0.2126, g: 0.7152, b: 0.0722 };

    function matIdentity4x5() {
        return [
            1, 0, 0, 0, 0,
            0, 1, 0, 0, 0,
            0, 0, 1, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    function matMul4x5(a, b) {
        const out = new Array(20);
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                let s = 0;
                for (let k = 0; k < 4; k++) s += a[row * 5 + k] * b[k * 5 + col];
                out[row * 5 + col] = s;
            }
            let o = a[row * 5 + 4];
            for (let k = 0; k < 4; k++) o += a[row * 5 + k] * b[k * 5 + 4];
            out[row * 5 + 4] = o;
        }
        return out;
    }

    function matSaturation(s) {
        const ir = (1 - s) * LUMA.r;
        const ig = (1 - s) * LUMA.g;
        const ib = (1 - s) * LUMA.b;
        return [
            ir + s, ig, ib, 0, 0,
            ir, ig + s, ib, 0, 0,
            ir, ig, ib + s, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    function matHueRotate(deg) {
        const rad = (deg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const lr = LUMA.r, lg = LUMA.g, lb = LUMA.b;

        const a00 = lr + cosA * (1 - lr) + sinA * (-lr);
        const a01 = lg + cosA * (-lg) + sinA * (-lg);
        const a02 = lb + cosA * (-lb) + sinA * (1 - lb);
        const a10 = lr + cosA * (-lr) + sinA * (0.143);
        const a11 = lg + cosA * (1 - lg) + sinA * (0.140);
        const a12 = lb + cosA * (-lb) + sinA * (-0.283);
        const a20 = lr + cosA * (-lr) + sinA * (-(1 - lr));
        const a21 = lg + cosA * (-lg) + sinA * (lg);
        const a22 = lb + cosA * (1 - lb) + sinA * (lb);

        return [
            a00, a01, a02, 0, 0,
            a10, a11, a12, 0, 0,
            a20, a21, a22, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    function matRGBGain(rGain, gGain, bGain) {
        return [
            rGain, 0, 0, 0, 0,
            0, gGain, 0, 0, 0,
            0, 0, bGain, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    function matToSvgValues(m) {
        return m.map(x => (Math.abs(x) < 1e-10 ? '0' : Number(x).toFixed(6))).join(' ');
    }

    // Exact matrices of feColorMatrix type="saturate" / type="hueRotate" and the CSS filter
    // functions saturate() / hue-rotate() (Filter Effects spec, 0.213 / 0.715 / 0.072 weights).
    function matSaturateSpec(s) {
        return [
            0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0,
            0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0,
            0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0,
            0, 0, 0, 1, 0
        ];
    }
    function matHueRotateSpec(deg) {
        const rad = (deg * Math.PI) / 180;
        const c = Math.cos(rad), s = Math.sin(rad);
        return [
            0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0,
            0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0, 0,
            0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0, 0,
            0, 0, 0, 1, 0
        ];
    }
    // CSS brightness(b) then contrast(c)
    function matCssBrightness(b) {
        return [b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];
    }
    function matCssContrast(c) {
        const o = 0.5 - 0.5 * c;
        return [c, 0, 0, 0, o, 0, c, 0, 0, o, 0, 0, c, 0, o, 0, 0, 0, 1, 0];
    }

    // Matrix of a feColorMatrix element, or null if it cannot be expressed as one
    function feColorMatrixToMat(node) {
        const type = (node.getAttribute('type') || 'matrix').trim();
        const raw = (node.getAttribute('values') || '').trim();
        if (type === 'matrix') {
            if (!raw) return matIdentity4x5();
            const v = raw.split(/[\s,]+/).map(Number);
            return (v.length === 20 && v.every(Number.isFinite)) ? v : null;
        }
        if (type === 'saturate') {
            const s = raw ? Number(raw) : 1;
            return Number.isFinite(s) ? matSaturateSpec(s) : null;
        }
        if (type === 'hueRotate') {
            const d = raw ? Number(raw) : 0;
            return Number.isFinite(d) ? matHueRotateSpec(d) : null;
        }
        return null;
    }

    // Performance: merge directly chained feColorMatrix primitives into one, so the browser runs
    // one full-frame pass instead of several. Only merges when the intermediate result is used by
    // nothing else. The live auto matrix (data-gvf-auto) is never merged, it is updated in place.
    function mergeChainedColorMatrices(filter) {
        const nodes = Array.from(filter.children);
        const refs = {};
        nodes.forEach(n => ['in', 'in2'].forEach(a => {
            const v = n.getAttribute(a);
            if (v) refs[v] = (refs[v] || 0) + 1;
        }));
        const mergeable = (n) => n && n.localName === 'feColorMatrix'
            && !n.hasAttribute('data-gvf-auto')
            && !n.hasAttribute('x') && !n.hasAttribute('y') && !n.hasAttribute('width') && !n.hasAttribute('height');

        for (let i = 1; i < nodes.length; i++) {
            const a = nodes[i - 1], b = nodes[i];
            if (!mergeable(a) || !mergeable(b)) continue;
            const ar = a.getAttribute('result');
            if (!ar || b.getAttribute('in') !== ar || refs[ar] !== 1) continue;
            if (a.getAttribute('color-interpolation-filters') !== b.getAttribute('color-interpolation-filters')) continue;
            const ma = feColorMatrixToMat(a), mb = feColorMatrixToMat(b);
            if (!ma || !mb) continue;

            b.setAttribute('type', 'matrix');
            b.setAttribute('values', matToSvgValues(matMul4x5(mb, ma)));
            const ain = a.getAttribute('in');
            if (ain) b.setAttribute('in', ain); else b.removeAttribute('in');
            a.remove();
            nodes[i - 1] = null;
        }
    }

    let autoMatrixStr = matToSvgValues(matIdentity4x5());
    let _autoLastMatrixStr = autoMatrixStr;
    let _autoLastToneStr = '';

    // Auto Scene Match tone curve, same formula as the WebGL shader:
    // lift raises shadows and midtones, con is an S-curve. Black and white stay fixed.
    function autoToneCurve(x, lift, con) {
        const y = x + lift * 9.4815 * x * Math.pow(1 - x, 3);
        return y - con * Math.sin(2 * Math.PI * y) / (2 * Math.PI);
    }

    function autoToneTable() {
        const lift = autoOn ? AUTO.cur.lift : 0;
        const con = autoOn ? AUTO.cur.con : 0;
        const out = [];
        for (let i = 0; i <= 32; i++) out.push(clamp(autoToneCurve(i / 32, lift, con), 0, 1).toFixed(4));
        return out.join(' ');
    }

    function appendAutoToneCurve(filter, inName, result) {
        const fe = document.createElementNS(svgNS, 'feComponentTransfer');
        if (inName) fe.setAttribute('in', inName);
        fe.setAttribute('result', result);
        fe.setAttribute('color-interpolation-filters', 'sRGB');
        const table = autoToneTable();
        ['feFuncR', 'feFuncG', 'feFuncB'].forEach(tag => {
            const fn = document.createElementNS(svgNS, tag);
            fn.setAttribute('type', 'table');
            fn.setAttribute('data-gvf-auto-tone', '1');
            fn.setAttribute('tableValues', table);
            fe.appendChild(fn);
        });
        filter.appendChild(fe);
        return result;
    }

    function updateAutoToneInSvg() {
        try {
            const table = autoToneTable();
            _autoLastToneStr = table;
            document.querySelectorAll('[data-gvf-auto-tone="1"]').forEach(n => {
                if (n.getAttribute('tableValues') !== table) n.setAttribute('tableValues', table);
            });
        } catch (_) { }
    }

    function updateAutoMatrixInSvg(valuesStr) {
        updateAutoToneInSvg();
        try {
            const svg = document.getElementById(SVG_ID);
            if (!svg) return;
            const nodes = svg.querySelectorAll('feColorMatrix[data-gvf-auto="1"]');
            if (!nodes || !nodes.length) return;
            nodes.forEach(n => {
                try {
                    if (n) {
                        n.setAttribute('values', valuesStr);
                    }
                } catch (_) { }
            });
        } catch (_) { }
    }












    function branchlessMotionDetect(curr, prev) {
        let diff = 0;
        for (let i = 0; i < curr.length; i++) {
            diff += Math.abs(curr[i] - prev[i]);
        }
        return diff / curr.length;
    }


    // ===================== REAL WEBGL2 CANVAS PIPELINE =====================
    let webglPipeline = null;
    // Max. Neuinitialisierungen nach Kontextverlust je Sitzung (konfigurierbarer Startwert).
    let GVF_MAX_CONTEXT_RESTORES = 3;

    class WebGL2Pipeline {
        constructor() {
            this.canvas = null;
            this.gl = null;
            this.program = null;
            this.videoTexture = null;
            this.video = null;
            this.active = false;
            this.rafId = null;
            this._loopKind = null;  // 'vfc' | 'raf' — welche Abbruch-API zu this.rafId passt

            // Kontextverlust-Behandlung (webglcontextlost / webglcontextrestored)
            this._ctxLost = false;
            this._ctxGen = 0;               // je Videositzung hochzählen; späte Ereignisse einer alten Sitzung verwerfen
            this._ctxGenAtLost = -1;
            this._restoreAttempts = 0;
            this._maxRestoreAttempts = GVF_MAX_CONTEXT_RESTORES;
            this._boundCtxLost = null;      // Handler-Referenzen für den Abbau
            this._boundCtxRestored = null;
            this._wasContextFallback = false;

            // Uniform locations
            this.uResolution = null;
            this.uVideoTex = null;
            this.uParams = null;
            this.uParams2 = null;
            this.uRGBGain = null;
            this.uHueRotate = null;
            this.uProfileMatrix = null;
            this.uAutoMatrix = null;
            this.uAutoTone = null;
            this.uAvgLum = null;
            this.uLutActive = null;

            // Attribute locations
            this.aPosition = null;
            this.aTexCoord = null;

            // Buffers
            this.vertexBuffer = null;
            this.texCoordBuffer = null;

            // Original video parent and styles
            this.originalParent = null;
            this.originalNextSibling = null;
            this.originalStyle = null;
            this.originalParentPosition = null;
            this.wrapper = null;
            this.firstFrameDrawn = false;

            // Parameter cache
            this.params = {
                contrast: 1.0,
                saturation: 1.0,
                brightness: 1.0,
                sharpen: 0.0,
                gamma: 1.0,
                grain: 0.0,
                hdr: 0.0,
                rGain: 1.0,
                gGain: 1.0,
                bGain: 1.0,
                hue: 0.0,
                cosHue: 1.0,
                sinHue: 0.0,
                vibrance: 0.0,
                black: 0.0,
                white: 1.0
            };

            // HDR startup smoothing / GPU protection
            this.hdrWarmupUntil = 0;
            this.hdrWarmupDurationMs = 2200;
            this.hdrStartDelayUntil = 0;
            this.hdrStartDelayMs = 650;
            this._boundWarmupHandler = null;
            this._boundVisibilityHandler = null;

            // Pre-allocated matrix buffers — reused every frame to avoid GC pressure
            this._profMatrix = new Float32Array(16);
            this._autoMatrix = new Float32Array(16);
            this._lastAutoMatrixStr = null;  // cache key for autoMatrix parsing
            this._lastLutKey = null;         // profile identity
            this._lastLutMatrixRef = null;   // matrix object identity; same profile name may be re-imported with changed values
        }

        markHdrWarmup(durationMs) {
            const now = nowMs();
            const ms = Math.max(700, Number(durationMs) || this.hdrWarmupDurationMs || 2200);
            this.hdrStartDelayUntil = now + Math.max(250, this.hdrStartDelayMs || 650);
            this.hdrWarmupUntil = this.hdrStartDelayUntil + ms;
        }

        getHdrWarmupFactor() {
            const hdrTarget = Math.max(0, Number(normHDR()) || 0);
            if (hdrTarget <= 0.0001) return 1.0;

            const now = nowMs();
            if (this.hdrStartDelayUntil > now) return 0.0;

            const left = this.hdrWarmupUntil - now;
            if (left <= 0) return 1.0;

            const dur = Math.max(700, this.hdrWarmupDurationMs || 2200);
            const progress = clamp(1 - (left / dur), 0, 1);

            // Very soft HDR ramp to avoid start spikes and sustained GPU overload.
            return clamp(progress * progress * 0.9, 0.0, 0.9);
        }

        bindHdrWarmupEvents(video) {
            if (!video) return;
            if (this._boundWarmupHandler) return;

            const warm = () => {
                if ((Number(normHDR()) || 0) > 0.0001) {
                    this.markHdrWarmup();
                }
            };

            this._boundWarmupHandler = warm;
            ['play', 'playing', 'seeking', 'seeked', 'loadeddata', 'canplay'].forEach((evt) => {
                try { video.addEventListener(evt, warm, true); } catch (_) { }
            });

            this._boundVisibilityHandler = () => {
                if (!document.hidden && video && !video.paused && (Number(normHDR()) || 0) > 0.0001) {
                    this.markHdrWarmup(900);
                }
            };
            try { document.addEventListener('visibilitychange', this._boundVisibilityHandler, true); } catch (_) { }
        }

        unbindHdrWarmupEvents(video) {
            if (video && this._boundWarmupHandler) {
                ['play', 'playing', 'seeking', 'seeked', 'loadeddata', 'canplay'].forEach((evt) => {
                    try { video.removeEventListener(evt, this._boundWarmupHandler, true); } catch (_) { }
                });
            }
            if (this._boundVisibilityHandler) {
                try { document.removeEventListener('visibilitychange', this._boundVisibilityHandler, true); } catch (_) { }
            }
            this._boundWarmupHandler = null;
            this._boundVisibilityHandler = null;
        }

        // ── WebGL-Kontextverlust ──────────────────────────────────────────────
        bindContextLossHandlers() {
            if (!this.canvas || this._boundCtxLost) return;
            this._boundCtxLost = (e) => {
                // preventDefault erlaubt dem Browser die Wiederherstellung
                try { e.preventDefault(); } catch (_) { }
                this._onContextLost();
            };
            this._boundCtxRestored = () => { this._onContextRestored(); };
            this.canvas.addEventListener('webglcontextlost', this._boundCtxLost);
            this.canvas.addEventListener('webglcontextrestored', this._boundCtxRestored);
        }

        unbindContextLossHandlers() {
            if (this.canvas && this._boundCtxLost) {
                try { this.canvas.removeEventListener('webglcontextlost', this._boundCtxLost); } catch (_) { }
            }
            if (this.canvas && this._boundCtxRestored) {
                try { this.canvas.removeEventListener('webglcontextrestored', this._boundCtxRestored); } catch (_) { }
            }
            this._boundCtxLost = null;
            this._boundCtxRestored = null;
        }

        _onContextLost() {
            this._ctxLost = true;
            this._ctxGenAtLost = this._ctxGen;
            this._wasContextFallback = true;
            this.stopRenderLoop();          // Schleife stoppen, keine weiteren GL-Aufrufe
            this.firstFrameDrawn = false;
            // Defektes Overlay ausblenden -> das Originalvideo darunter wird sichtbar.
            if (this.canvas) this.canvas.style.opacity = '0';
            // Vorübergehender Ersatzpfad: active=false, damit applyGpuFilter() den
            // CSS/SVG-Zweig fährt. renderMode (Nutzer-Präferenz) bleibt unangetastet.
            this.active = false;
            try { applyFilter({ skipSvgIfPossible: false }); } catch (_) { }
            try { showToggleNotification('WebGL context lost', false, 'SVG fallback — waiting for context restore'); } catch (_) { }
            log('WebGL context lost — SVG fallback active');
        }

        _rebuildGlResources() {
            const gl = this.gl;
            if (!gl) throw new Error('no GL context');
            // Nach einer Wiederherstellung sind alle GL-Objekte leer; die Löschaufrufe
            // sind No-ops, halten aber den Zustand konsistent.
            if (this.program) { try { gl.deleteProgram(this.program); } catch (_) { } this.program = null; }
            if (this.videoTexture) { try { gl.deleteTexture(this.videoTexture); } catch (_) { } this.videoTexture = null; }
            if (this.vertexBuffer) { try { gl.deleteBuffer(this.vertexBuffer); } catch (_) { } this.vertexBuffer = null; }
            if (this.texCoordBuffer) { try { gl.deleteBuffer(this.texCoordBuffer); } catch (_) { } this.texCoordBuffer = null; }
            if (!this.setupShaders()) throw new Error('shader rebuild failed');
            this.setupBuffers();
            this.videoTexture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.bindTexture(gl.TEXTURE_2D, null);
        }

        _onContextRestored() {
            if (!this._ctxLost) return;
            if (this._ctxGenAtLost !== this._ctxGen) {
                // Spätes Ereignis einer alten Videositzung — nicht mehr reaktivieren.
                this._ctxLost = false;
                this._ctxGenAtLost = -1;
                return;
            }
            this._restoreAttempts++;
            let ok = false;
            try {
                if (!this.video) throw new Error('no video attached');
                this._rebuildGlResources();
                this.markParamsDirty();
                this.firstFrameDrawn = false;
                // Aktuelle Maße übernehmen (Auflösungswechsel während des Ausfalls).
                this.canvas.width = this.video.videoWidth || this.canvas.width || 640;
                this.canvas.height = this.video.videoHeight || this.canvas.height || 360;
                this.canvas.style.opacity = '0';
                this.active = true;
                this._ctxLost = false;
                this._ctxGenAtLost = -1;
                this.startRenderLoop();
                this.render(); // zeigt ein Bild, sobald bereit; sonst läuft die Schleife weiter
                ok = true;
                log('WebGL context restored after', this._restoreAttempts, 'attempt(s)');
            } catch (e) {
                ok = false;
                logW('[GVF WebGL] context restore failed:', e);
            }
            if (!ok || this._restoreAttempts > this._maxRestoreAttempts) {
                // Obergrenze erreicht oder Restore fehlgeschlagen: Ersatzpfad bleibt aktiv
                // (Originalvideo sichtbar, CSS/SVG-Filter weiter angewendet).
                this._ctxLost = false;
                this._ctxGenAtLost = -1;
                try { showToggleNotification('WebGL context lost', false, 'SVG fallback active'); } catch (_) { }
                logW('[GVF WebGL] context restore gave up after', this._restoreAttempts, 'attempt(s) — SVG fallback stays');
            }
        }

        init() {
            try {
                // Create visible canvas that will replace the video
                this.canvas = document.createElement('canvas');
                this.canvas.id = WEBGL_CANVAS_ID;
                this.canvas.style.position = 'absolute';
                this.canvas.style.inset = '0';
                this.canvas.style.width = '100%';
                this.canvas.style.height = '100%';
                this.canvas.style.objectFit = 'contain';
                this.canvas.style.transform = 'none';
                this.canvas.style.display = 'block';
                this.canvas.style.pointerEvents = 'none';
                this.canvas.style.zIndex = '2147483646';
                this.canvas.style.opacity = '0';

                // Try WebGL2 first, fallback to WebGL1
                let gl = this.canvas.getContext('webgl2', {
                    alpha: false,
                    antialias: false,
                    preserveDrawingBuffer: false,
                    powerPreference: 'high-performance'
                });

                if (!gl) {
                    gl = this.canvas.getContext('webgl', {
                        alpha: false,
                        antialias: false,
                        preserveDrawingBuffer: false
                    }) || this.canvas.getContext('experimental-webgl', {
                        alpha: false,
                        antialias: false,
                        preserveDrawingBuffer: false
                    });
                }

                                this._isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);

if (!gl) {
                    logW('WebGL not available');
                    return false;
                }

                this.gl = gl;

                if (!this.setupShaders()) {
                    return false;
                }

                this.setupBuffers();
                this.bindContextLossHandlers();
                this.active = true;
                log('WebGL2 Canvas Pipeline initialized successfully');
                return true;
            } catch (e) {
                logW('WebGL init error:', e);
                return false;
            }
        }

        getVertexShader() {
            const src100 = `#version 100
                attribute vec2 aPosition;
                attribute vec2 aTexCoord;
                varying vec2 vTexCoord;
                void main() {
                    gl_Position = vec4(aPosition, 0.0, 1.0);
                    vTexCoord = aTexCoord;
                }
            `;
            if (!this._isWebGL2) return src100;

            // WebGL2: upgrade GLSL100 -> GLSL300 ES
            return src100
                .replace('#version 100', '#version 300 es')
                .replace(/\battribute\b/g, 'in')
                .replace(/\bvarying\b/g, 'out')
                .replace(/\btexture2D\b/g, 'texture');
        }

        getFragmentShader() {
            const src100 = `#version 100
                precision highp float;
                varying vec2 vTexCoord;
                uniform sampler2D uVideoTex;
                uniform vec2 uResolution;

                uniform vec4 uParams;      // x:contrast, y:saturation, z:brightness, w:sharpen
                uniform vec4 uParams2;      // x:gamma, y:grain, z:vibrance curve amount, w:hdr
                uniform vec4 uRGBGain;      // x:rGain, y:gGain, z:bGain, w:highlights amount
                uniform vec2 uHueRotate;    // x:cosHue, y:sinHue
                uniform mat4 uProfileMatrix;
                uniform mat4 uAutoMatrix;
                uniform vec2 uAutoTone;    // x:shadow/midtone lift, y:S-curve amount
                uniform float uLutActive;
                uniform float uEdge;
                uniform float uShadows;    // shadows curve amount
                uniform vec4 uLevels;      // x:inBlack, y:inWhite, z:outBlack, w:outWhite
                uniform float uContrastCurve; // contrast S-curve amount
                uniform float uSatCurve;   // saturation curve amount
                uniform float uGrainCurve; // grading grain amount (luma-weighted)
                uniform float uAvgLum;   // per-frame mean luminance [0..1]

                const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

                float sampleLuma(vec2 uv) {
                    return dot(texture2D(uVideoTex, uv).rgb, LUMA);
                }

                float clampFast(float x, float minVal, float maxVal) {
                    return min(max(x, minVal), maxVal);
                }



                // --- HDR helpers (linear-light + ACES tonemapping) ---
                vec3 srgbToLinear(vec3 c) {
                    c = clamp(c, 0.0, 1.0);
                    vec3 low = c / 12.92;
                    vec3 high = pow((c + 0.055) / 1.055, vec3(2.4));
                    vec3 t = step(vec3(0.04045), c);
                    return mix(low, high, t);
                }

                vec3 linearToSrgb(vec3 c) {
                    c = max(c, vec3(0.0));
                    vec3 low = c * 12.92;
                    vec3 high = 1.055 * pow(c, vec3(1.0/2.4)) - 0.055;
                    vec3 t = step(vec3(0.0031308), c);
                    return clamp(mix(low, high, t), 0.0, 1.0);
                }

                vec3 RRTAndODTFit(vec3 v) {
                    vec3 a = v * (v + 0.0245786) - 0.000090537;
                    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
                    return a / b;
                }

                vec3 tonemapACES(vec3 color) {
                    const mat3 ACESInputMat = mat3(
                      0.59719, 0.07600, 0.02840,
                      0.35458, 0.90834, 0.13383,
                      0.04823, 0.01566, 0.83777
                    );
                    const mat3 ACESOutputMat = mat3(
                        1.60475, -0.10208, -0.00327,
                        -0.53108, 1.10813, -0.07276,
                        -0.07367, -0.00605, 1.07602
                    );
                    color = ACESInputMat * color;
                    color = RRTAndODTFit(color);
                    color = ACESOutputMat * color;
                    return clamp(color, 0.0, 1.0);
                }
                // True hue rotation: rotate (Cb, Cr) around the luma axis (BT.709), luma stays the same
                vec3 applyHueRotate(vec3 color, float cosHue, float sinHue) {
                    float y = dot(color, LUMA);
                    float cb = (color.b - y) / 1.8556;
                    float cr = (color.r - y) / 1.5748;
                    float cb2 = cosHue * cb - sinHue * cr;
                    float cr2 = sinHue * cb + cosHue * cr;
                    float r = y + 1.5748 * cr2;
                    float b = y + 1.8556 * cb2;
                    return vec3(r, (y - LUMA.r * r - LUMA.b * b) / LUMA.g, b);
                }

                vec3 applyColorMatrix(vec3 color, mat4 m) {
                    return vec3(
                        m[0][0]*color.r + m[1][0]*color.g + m[2][0]*color.b + m[3][0],
                        m[0][1]*color.r + m[1][1]*color.g + m[2][1]*color.b + m[3][1],
                        m[0][2]*color.r + m[1][2]*color.g + m[2][2]*color.b + m[3][2]
                    );
                }

                void main() {
                    vec4 texColor = texture2D(uVideoTex, vTexCoord);
                    vec3 color = texColor.rgb;
                    // RGB Gain
                    color.r *= uRGBGain.x;
                    color.g *= uRGBGain.y;
                    color.b *= uRGBGain.z;

                    // Decode to perceptual space (approx sRGB gamma) so ops match CSS filter behavior
                    color = pow(max(color, vec3(0.0001)), vec3(1.0 / 2.2));

                    // Hue Rotate (perceptual space, same as SVG mode)
                    ${hueSkinProtect() > 0
                        ? `{ float hsk = ${glslFloat(hueSkinProtect())} * clamp((color.r - color.g) * 8.0, 0.0, 1.0) * clamp((color.g - color.b) * 8.0, 0.0, 1.0);
                    color = mix(applyHueRotate(color, uHueRotate.x, uHueRotate.y), color, hsk); } // skin protect`
                        : 'color = applyHueRotate(color, uHueRotate.x, uHueRotate.y);'}

                    // Vibrance curve (user control): muted colors boosted most, vivid colors almost unchanged
                    if (abs(uParams2.z) > 0.0001) {
                        float lv = dot(color, LUMA);
                        float mv = (color.r + color.g + color.b) / 3.0;
                        float sv = clamp((abs(color.r - mv) + abs(color.g - mv) + abs(color.b - mv)) * 0.75, 0.0, 1.0);
                        float vg = 1.0 + uParams2.z * pow(max(1.0 - sv, 0.0001), ${glslFloat(vibrancePower())})
                            ${vibranceSkinProtect() > 0 ? `* (1.0 - ${glslFloat(vibranceSkinProtect())} * clamp((color.r - color.g) * 8.0, 0.0, 1.0) * clamp((color.g - color.b) * 8.0, 0.0, 1.0))` : ''};
                        color = lv + (color - lv) * vg;
                    }

                    // Saturation (recalc luma after vibrance to avoid double-shift)
                    float luma2 = dot(color, LUMA);
                    color = luma2 + uParams.y * (color - luma2);

                    // Saturation curve (user control): grey and fully saturated colors stay fixed
                    if (abs(uSatCurve) > 0.0001) {
                        float ls = dot(color, LUMA);
                        float mn = (color.r + color.g + color.b) / 3.0;
                        float sm = clamp((abs(color.r - mn) + abs(color.g - mn) + abs(color.b - mn)) * 0.75, 0.0, 1.0);
                        float sw = ${saturationPower() === 0 ? '1.0' : `pow(max(1.0 - sm, 0.0001), ${glslFloat(saturationPower())})`};
                        float sg = ${GVF_SATURATION_SETTINGS.desaturateEvenly !== false ? 'uSatCurve > 0.0 ? 1.0 + uSatCurve * sw : 1.0 + uSatCurve' : '1.0 + uSatCurve * sw'};
                        color = ls + (color - ls) * sg;
                    }

                    // Contrast & Brightness
                    color = (color - 0.5) * uParams.x + 0.5;
                    color *= uParams.z;

                    // Black/White Level (user control): levels black and white point
                    if (uLevels.x > 0.0001 || uLevels.y < 0.9999 || uLevels.z > 0.0001 || uLevels.w < 0.9999) {
                        vec3 lt = (color - uLevels.x) / max(uLevels.y - uLevels.x, 0.0001);
                        ${levelsSoftness(GVF_BLACK_SETTINGS) > 0 ? `if (uLevels.x > 0.0001) { float kb = ${glslFloat(levelsSoftness(GVF_BLACK_SETTINGS))}; vec3 tb = clamp(lt + kb, 0.0, 2.0 * kb); lt = mix(tb * tb / (4.0 * kb), lt, step(vec3(kb), lt)); } // soft black toe` : '// soft black toe off'}
                        ${levelsSoftness(GVF_WHITE_SETTINGS) > 0 ? `if (uLevels.y < 0.9999) { float kw = ${glslFloat(levelsSoftness(GVF_WHITE_SETTINGS))}; vec3 uw = 1.0 - lt; vec3 tw = clamp(uw + kw, 0.0, 2.0 * kw); lt = 1.0 - mix(tw * tw / (4.0 * kw), uw, step(vec3(kw), uw)); } // soft white shoulder` : '// soft white shoulder off'}
                        lt = clamp(lt, 0.0, 1.0);
                        color = uLevels.z + (uLevels.w - uLevels.z) * lt;
                    }

                    // Contrast (user control): S-curve around the pivot, black, white and pivot stay fixed
                    if (abs(uContrastCurve) > 0.0001) {
                        vec3 cc = clamp(color, 0.0, 1.0);
                        ${Math.abs(contrastPivotExp() - 1) > 0.0001 ? `cc = pow(max(cc, vec3(0.0)), vec3(${glslFloat(contrastPivotExp())})); // pivot -> 0.5` : '// pivot = 0.5'}
                        cc = clamp(cc - uContrastCurve * sin(6.2831853 * cc) * 0.1591549, 0.0, 1.0);
                        ${Math.abs(contrastPivotExp() - 1) > 0.0001 ? `cc = pow(max(cc, vec3(0.0)), vec3(${glslFloat(1 / contrastPivotExp())})); // back from 0.5 to pivot` : '// pivot = 0.5'}
                        color = cc;
                    }

                    // Shadows (user control): dark tones only, black and white stay fixed
                    if (abs(uShadows) > 0.0001) {
                        vec3 sc = clamp(clamp(color, 0.0, 1.0) / ${glslFloat(shadowsThreshold())}, 0.0, 1.0);
                        color += uShadows * ${glslFloat(1 / shadowsCurvePeak())} * sc * pow(max(1.0 - sc, vec3(0.0001)), vec3(${glslFloat(shadowsCurvePower())}));
                    }

                    // Highlights (user control): bright tones only, black and white stay fixed
                    if (abs(uRGBGain.w) > 0.0001) {
                        vec3 hc = clamp((clamp(color, 0.0, 1.0) - ${glslFloat(highlightsThreshold())}) / ${glslFloat(1 - highlightsThreshold())}, 0.0, 1.0);
                        color += uRGBGain.w * ${glslFloat(1 / highlightsCurvePeak())} * pow(max(hc, vec3(0.0001)), vec3(${glslFloat(highlightsPower())})) * (1.0 - hc);
                    }

                    // Gamma (user control): midtone curve, black and white stay fixed
                    float gInv = 1.0 / clampFast(uParams2.x, 0.5, 2.0);
                    vec3 gIn = max(color, vec3(0.0));
                    color = pow(max(gIn, vec3(0.0001)), vec3(gInv));
                    ${gammaShadowSlope() > 0 ? `color = min(color, gIn * ${glslFloat(gammaShadowSlope())}); // shadow slope limit` : '// shadow slope limit off'}

                    // Re-encode to linear
                    color = pow(max(color, vec3(0.0001)), vec3(2.2));

                    // HDR (WebGL HDR-like: linear-light + exposure lift + ACES tonemapping)
                    float hdr = clampFast(uParams2.w, 0.0, 1.0);
                    if (hdr > 0.0001) {
                        // Keep the low-end response soft, but make exposure changes visibly affect the image.
                        vec3 lin = srgbToLinear(color);
                        float sceneLuma = dot(lin, LUMA);
                        float hdrCurve = pow(hdr, 1.85);
                        float exposureStops = hdrCurve * 1.10;
                        float exposure = pow(2.0, exposureStops);
                        float shadowMask = 1.0 - clampFast(sceneLuma * 2.25, 0.0, 1.0);
                        float shadowLift = 1.0 + hdrCurve * 0.85 * shadowMask;
                        lin *= exposure * shadowLift;
                        lin = tonemapACES(lin);
                        color = linearToSrgb(lin);
                        float postLift = 1.0 + hdrCurve * 0.14;
                        color = clamp(color * postLift, 0.0, 1.0);
                    }
                    // Grain
                    float noise = fract(sin(vTexCoord.x * 12.9898 + vTexCoord.y * 78.233) * 43758.5453);
                    color += vec3((noise - 0.5) * uParams2.y);

                    // Grain curve (user control): strongest at the peak brightness, black and white stay clean
                    if (uGrainCurve > 0.0001) {
                        float glum = clamp(dot(color, LUMA), 0.0, 1.0);
                        ${Math.abs(grainPeakExp() - 1) > 0.0001 ? `glum = pow(glum, ${glslFloat(grainPeakExp())}); // peak -> 0.5` : '// peak = 0.5'}
                        float gw = ${grainPower() === 0 ? '1.0' : `pow(clamp(4.0 * glum * (1.0 - glum), 0.0, 1.0), ${glslFloat(grainPower())})`};
                        vec3 gn = vec3(noise);
                        ${grainColorAmount() > 0 ? `gn = mix(gn, vec3(noise,
                            fract(sin(dot(vTexCoord, vec2(39.3468, 11.1351))) * 24634.6345),
                            fract(sin(dot(vTexCoord, vec2(73.1562, 52.2351))) * 14375.8453)), ${glslFloat(grainColorAmount())}); // color grain` : '// grey grain'}
                        color += (gn - 0.5) * uGrainCurve * gw;
                    }

                    // Bilateral Denoise + CAS Sharpening (built-in, always active in GPU mode)
                    {
                        const float SIGMA_S = 1.2;
                        const float SIGMA_R = 0.12;
                        const float CAS_STR = 0.8;
                        vec2 bpx = vec2(1.0 / max(uResolution.x, 1.0), 1.0 / max(uResolution.y, 1.0));
                        vec3 bsum = vec3(0.0);
                        float bwSum = 0.0;
                        for (int bdx = -1; bdx <= 1; bdx++) {
                            for (int bdy = -1; bdy <= 1; bdy++) {
                                vec3 bn = texture2D(uVideoTex, vTexCoord + vec2(float(bdx), float(bdy)) * bpx).rgb;
                                float bsw = exp(-float(bdx*bdx + bdy*bdy) / (2.0 * SIGMA_S * SIGMA_S));
                                float bcd = length(bn - color);
                                float bcw = exp(-(bcd * bcd) / (2.0 * SIGMA_R * SIGMA_R));
                                float bw  = bsw * bcw;
                                bsum  += bn * bw;
                                bwSum += bw;
                            }
                        }
                        vec3 denoised = bsum / bwSum;
                        vec3 cn = texture2D(uVideoTex, vTexCoord + vec2( 0,-1) * bpx).rgb;
                        vec3 cs = texture2D(uVideoTex, vTexCoord + vec2( 0, 1) * bpx).rgb;
                        vec3 ce = texture2D(uVideoTex, vTexCoord + vec2( 1, 0) * bpx).rgb;
                        vec3 cw2= texture2D(uVideoTex, vTexCoord + vec2(-1, 0) * bpx).rgb;
                        vec3 minRGB = min(denoised, min(min(cn, cs), min(ce, cw2)));
                        vec3 maxRGB = max(denoised, max(max(cn, cs), max(ce, cw2)));
                        vec3 rcp    = -1.0 / (sqrt(minRGB / (maxRGB + 1e-4)) + 1.0);
                        vec3 amp    = clamp(min(minRGB, 2.0 - maxRGB) * rcp, -0.125, 0.0) * CAS_STR;
                        float rcpW  = 1.0 / (1.0 + 4.0 * amp.x);
                        color = clamp((denoised + (cn + cs + ce + cw2) * amp) * rcpW, 0.0, 1.0);
                    }

                    // Luma detail curve (SL slider + grading Sharpen): > 0 sharpens edges, < 0 softens
                    if (abs(uParams.w) > 0.0001) {
                        vec2 spx = vec2(1.0 / max(uResolution.x, 1.0), 1.0 / max(uResolution.y, 1.0));
                        float lc = sampleLuma(vTexCoord);
                        float lavg = (sampleLuma(vTexCoord + vec2( 0.0, -1.0) * spx)
                                    + sampleLuma(vTexCoord + vec2( 0.0,  1.0) * spx)
                                    + sampleLuma(vTexCoord + vec2(-1.0,  0.0) * spx)
                                    + sampleLuma(vTexCoord + vec2( 1.0,  0.0) * spx)) * 0.25;
                        // Detail curve (see GVF_SHARPEN_SETTINGS): noise gate + soft limit
                        float sd = lc - lavg;
                        float sgate = ${(Number(GVF_SHARPEN_SETTINGS.noiseThreshold) || 0) > 0 ? `smoothstep(0.0, ${glslFloat(2 * GVF_SHARPEN_SETTINGS.noiseThreshold)}, abs(sd))` : '1.0'};
                        float sy = sd * sgate * uParams.w * ${glslFloat(GVF_SHARPEN_SETTINGS.maxAmount)} / ${glslFloat(Math.max(0.001, Number(GVF_SHARPEN_SETTINGS.maxChange) || 0.15))};
                        float lumaDelta = ${glslFloat(Math.max(0.001, Number(GVF_SHARPEN_SETTINGS.maxChange) || 0.15))} * sy / sqrt(1.0 + sy * sy);
                        lumaDelta *= lumaDelta > 0.0 ? ${glslFloat(sharpenLightHalo())} : ${glslFloat(sharpenDarkHalo())}; // halo balance
                        ${sharpenSkinProtect() > 0 ? `lumaDelta *= 1.0 - ${glslFloat(sharpenSkinProtect())} * clamp((color.r - color.g) * 8.0, 0.0, 1.0) * clamp((color.g - color.b) * 8.0, 0.0, 1.0); // skin protect` : '// skin protect off'}
                        color = clamp(color + vec3(lumaDelta), 0.0, 1.0);
                    }

                    // Real edge detection: Sobel on source luma, then darken only true edges.
                    // Use a non-linear strength curve so tiny slider values stay subtle and controllable.
                    if (uEdge > 0.0001) {
                        float edgeStrength = pow(clamp(uEdge, 0.0, 1.0), 2.2);
                        vec2 px = vec2(1.0 / max(uResolution.x, 1.0), 1.0 / max(uResolution.y, 1.0));
                        float tl = sampleLuma(vTexCoord + px * vec2(-1.0, -1.0));
                        float  t = sampleLuma(vTexCoord + px * vec2( 0.0, -1.0));
                        float tr = sampleLuma(vTexCoord + px * vec2( 1.0, -1.0));
                        float  l = sampleLuma(vTexCoord + px * vec2(-1.0,  0.0));
                        float  r = sampleLuma(vTexCoord + px * vec2( 1.0,  0.0));
                        float bl = sampleLuma(vTexCoord + px * vec2(-1.0,  1.0));
                        float  b = sampleLuma(vTexCoord + px * vec2( 0.0,  1.0));
                        float br = sampleLuma(vTexCoord + px * vec2( 1.0,  1.0));

                        float gx = -tl + tr - 2.0*l + 2.0*r - bl + br;
                        float gy = -tl - 2.0*t - tr + bl + 2.0*b + br;
                        float edgeMag = length(vec2(gx, gy));
                        float edgeMask = smoothstep(0.18, 0.60, edgeMag) * edgeStrength;
                        float darken = 1.0 - edgeMask * 0.92;
                        color *= darken;
                    }

                    // Bilateral Denoise + CAS Sharpening
                    {
                        const float SIGMA_S = 1.2;
                        const float SIGMA_R = 0.12;
                        const float CAS_STR = 0.8;
                        vec2 bpx = vec2(1.0 / max(uResolution.x, 1.0), 1.0 / max(uResolution.y, 1.0));
                        vec3 bsum = vec3(0.0);
                        float bwSum = 0.0;
                        for (int bdx = -1; bdx <= 1; bdx++) {
                            for (int bdy = -1; bdy <= 1; bdy++) {
                                vec3 bn = texture2D(uVideoTex, vTexCoord + vec2(float(bdx), float(bdy)) * bpx).rgb;
                                float bsw = exp(-float(bdx*bdx + bdy*bdy) / (2.0 * SIGMA_S * SIGMA_S));
                                float bcd = length(bn - color);
                                float bcw = exp(-(bcd * bcd) / (2.0 * SIGMA_R * SIGMA_R));
                                bsum  += bn * (bsw * bcw);
                                bwSum += bsw * bcw;
                            }
                        }
                        vec3 denoised = bsum / bwSum;
                        vec3 cn  = texture2D(uVideoTex, vTexCoord + vec2( 0,-1) * bpx).rgb;
                        vec3 cs  = texture2D(uVideoTex, vTexCoord + vec2( 0, 1) * bpx).rgb;
                        vec3 ce  = texture2D(uVideoTex, vTexCoord + vec2( 1, 0) * bpx).rgb;
                        vec3 cw2 = texture2D(uVideoTex, vTexCoord + vec2(-1, 0) * bpx).rgb;
                        vec3 minRGB = min(denoised, min(min(cn, cs), min(ce, cw2)));
                        vec3 maxRGB = max(denoised, max(max(cn, cs), max(ce, cw2)));
                        vec3 rcp2   = -1.0 / (sqrt(minRGB / (maxRGB + 1e-4)) + 1.0);
                        vec3 amp    = clamp(min(minRGB, 2.0 - maxRGB) * rcp2, -0.125, 0.0) * CAS_STR;
                        float rcpW  = 1.0 / (1.0 + 4.0 * amp.x);
                        color = clamp((denoised + (cn + cs + ce + cw2) * amp) * rcpW, 0.0, 1.0);
                    }

                    // Auto Matrix (scene match): after the denoise passes, because those rebuild the
                    // color from the source texture and would discard it
                    color = applyColorMatrix(color, uAutoMatrix);
                    // Auto tone curve (see autoToneCurve): black and white stay fixed
                    if (uAutoTone.x > 0.0001 || uAutoTone.y > 0.0001) {
                        vec3 at = clamp(color, 0.0, 1.0);
                        vec3 ai = 1.0 - at;
                        at += uAutoTone.x * 9.4815 * at * ai * ai * ai;
                        color = at - uAutoTone.y * sin(6.2831853 * at) * 0.1591549;
                    }

                    // LUT — applied last in sRGB space so desaturation/grading is fully respected
                    if (uLutActive > 0.5) {
                        color = clamp(applyColorMatrix(color, uProfileMatrix), 0.0, 1.0);
                    }

                    gl_FragColor = vec4(clampFast(color.r, 0.0, 1.0),
                                        clampFast(color.g, 0.0, 1.0),
                                        clampFast(color.b, 0.0, 1.0),
                                        texColor.a);
                }
            `;
            if (!this._isWebGL2) return src100;

            // WebGL2: upgrade GLSL100 -> GLSL300 ES
            // - varying -> in
            // - gl_FragColor / gl_FragData[0] -> outColor
            // - texture2D -> texture
            let s = src100
                .replace('#version 100', '#version 300 es')
                .replace(/\bvarying\b/g, 'in')
                .replace(/\btexture2D\b/g, 'texture')
                .replace(/\bgl_FragData\s*\[\s*0\s*\]/g, 'outColor')
                .replace(/\bgl_FragColor\b/g, 'outColor');

            // Ensure fragment output + sampler precision exist
            if (!/precision\s+highp\s+sampler2D\s*;/.test(s)) {
                s = s.replace(/precision\s+highp\s+float\s*;\s*/m, (m) => m + '\n                precision highp sampler2D;\n');
            }
            if (!/\bout\s+vec4\s+outColor\s*;/.test(s)) {
                s = s.replace(/precision\s+highp\s+sampler2D\s*;\s*/m, (m) => m + '\n                out vec4 outColor;\n');
            }
            return s;
        }

        setupShaders() {
            const gl = this.gl;

            const vertexShader = gl.createShader(gl.VERTEX_SHADER);
            gl.shaderSource(vertexShader, this.getVertexShader());
            gl.compileShader(vertexShader);

            if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
                logW('Vertex shader compile error:', gl.getShaderInfoLog(vertexShader));
                return false;
            }

            const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
            gl.shaderSource(fragmentShader, this.getFragmentShader());
            gl.compileShader(fragmentShader);

            if (!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
                logW('Fragment shader compile error:', gl.getShaderInfoLog(fragmentShader));
                return false;
            }

            this.program = gl.createProgram();
            gl.attachShader(this.program, vertexShader);
            gl.attachShader(this.program, fragmentShader);
            gl.linkProgram(this.program);

            if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
                logW('Program link error:', gl.getProgramInfoLog(this.program));
                return false;
            }

            gl.useProgram(this.program);

            this.uResolution = gl.getUniformLocation(this.program, 'uResolution');
            this.uVideoTex = gl.getUniformLocation(this.program, 'uVideoTex');
            this.uParams = gl.getUniformLocation(this.program, 'uParams');
            this.uParams2 = gl.getUniformLocation(this.program, 'uParams2');
            this.uRGBGain = gl.getUniformLocation(this.program, 'uRGBGain');
            this.uHueRotate = gl.getUniformLocation(this.program, 'uHueRotate');
            this.uProfileMatrix = gl.getUniformLocation(this.program, 'uProfileMatrix');
            this.uAutoMatrix = gl.getUniformLocation(this.program, 'uAutoMatrix');
            this.uAutoTone = gl.getUniformLocation(this.program, 'uAutoTone');
            this.uEdge = gl.getUniformLocation(this.program, 'uEdge');
            this.uShadows = gl.getUniformLocation(this.program, 'uShadows');
            this.uLevels = gl.getUniformLocation(this.program, 'uLevels');
            this.uContrastCurve = gl.getUniformLocation(this.program, 'uContrastCurve');
            this.uSatCurve = gl.getUniformLocation(this.program, 'uSatCurve');
            this.uGrainCurve = gl.getUniformLocation(this.program, 'uGrainCurve');
            this.uAvgLum = gl.getUniformLocation(this.program, 'uAvgLum');
            this.uLutActive = gl.getUniformLocation(this.program, 'uLutActive');

            this.aPosition = gl.getAttribLocation(this.program, 'aPosition');
            this.aTexCoord = gl.getAttribLocation(this.program, 'aTexCoord');

            gl.uniform1i(this.uVideoTex, 0);

            return true;
        }

        setupBuffers() {
            const gl = this.gl;

            const vertices = new Float32Array([
                -1.0, -1.0,
                 1.0, -1.0,
                -1.0,  1.0,
                 1.0,  1.0
            ]);

            this.vertexBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

            // Use standard top-left texture coordinates and flip exactly once on upload.
            // The previous mixed approach caused the GPU image to look wrong again.
            const texCoords = new Float32Array([
                0.0, 0.0,
                1.0, 0.0,
                0.0, 1.0,
                1.0, 1.0
            ]);

            this.texCoordBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);
        }

        attachToVideo(video) {
            if (!this.active && !this.init()) {
                return false;
            }

            if (this.video && this.video !== video) {
                this.shutdown();
                if (!this.init()) return false;
            }

            this.video = video;
            // Je Videositzung eine eigene Generation, damit verspätete Kontext-
            // ereignisse keine alte Videositzung reaktivieren.
            if (this._prevCtxVideo && this._prevCtxVideo !== video) this._ctxGen++;
            this._prevCtxVideo = video;
            this.firstFrameDrawn = false;
            this.bindHdrWarmupEvents(video);
            this.markHdrWarmup();

            this.originalParent = video.parentNode;
            this.originalNextSibling = video.nextSibling;
            this.originalStyle = video.style.cssText;

            if (!this.originalParent) return false;

            const parentStyle = window.getComputedStyle(this.originalParent);
            this.originalParentPosition = this.originalParent.style.position || '';
            if (parentStyle.position === 'static') {
                this.originalParent.style.position = 'relative';
            }

            if (!this.videoTexture) {
                const gl = this.gl;
                this.videoTexture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            }

            if (!this.wrapper || !this.wrapper.isConnected) {
                const wrapper = document.createElement('div');
                wrapper.setAttribute(WEBGL_WRAPPER_ATTR, '1');
                wrapper.style.position = 'absolute';
                wrapper.style.inset = '0';
                wrapper.style.pointerEvents = 'none';
                wrapper.style.zIndex = '2147483646';
                wrapper.style.overflow = 'hidden';
                this.wrapper = wrapper;
            }

            if (this.canvas.parentNode !== this.wrapper) {
                this.wrapper.appendChild(this.canvas);
            }
            if (this.wrapper.parentNode !== this.originalParent) {
                this.originalParent.appendChild(this.wrapper);
            }

            this.canvas.width = video.videoWidth || 640;
            this.canvas.height = video.videoHeight || 360;
            this.canvas.style.opacity = '0';
            video.style.opacity = video.style.opacity || '';
            video.style.pointerEvents = video.style.pointerEvents || '';
            this.startRenderLoop();
            this.render();
            return true;
        }

        updateParams() {
            let contrast = 1.0; // grading Contrast is applied as S-curve in the shader (uContrastCurve)
            let saturation = 1.0; // grading Saturation is applied as curve in the shader (uSatCurve)
            // Black/White Level are applied as levels in the shader (uLevels)
            let brightness = 1.0;

            let rGain = u_r_gain / 128.0;
            let gGain = u_g_gain / 128.0;
            let bGain = u_b_gain / 128.0;

            if (enabled) {
                contrast *= GVF_BASE_SETTINGS.contrast;
                saturation *= GVF_BASE_SETTINGS.saturation;
                brightness *= GVF_BASE_SETTINGS.brightness;
            }

            if (profile === 'film') {
                contrast *= 1.08;
                saturation *= 1.08;
            } else if (profile === 'anime') {
                contrast *= 1.10;
                saturation *= 1.16;
                brightness *= 1.03;
            } else if (profile === 'gaming') {
                contrast *= 1.12;
                saturation *= 1.06;
            } else if (profile === 'eyecare') {
                saturation *= 0.85;
                brightness *= 1.06;
            }

            if (darkMoody) {
                saturation *= GVF_MOODY_SETTINGS.gpuSaturation;
                brightness *= GVF_MOODY_SETTINGS.gpuBrightness;
            }

            if (vibrantSat) {
                saturation *= GVF_VIBRANT_SETTINGS.saturation;
            }

            let sharpen = Math.max(0, normSL() * 0.3) + userSharpenValue(u_sharp) * GVF_SHARPEN_SETTINGS.webglPerStep;
            let grain = Math.max(0, -normDN() * 0.2); // grading Grain uses its own curve (uGrainCurve)
            let gamma = userGammaValue(u_gamma); // real gamma curve in the shader (out = in^(1/g))
            let vibrance = userVibranceAmount(u_vib); // curve amount, applied in the shader
            let hdrVal = normHDR();
            let edgeVal = normEDGE();

            let hue = userHueDegrees(u_hue);
            if (tealOrange) {
                hue += GVF_TEAL_SETTINGS.gpuHueShift;
            }
            let hueRad = hue * Math.PI / 180;

            const hdrWarmupFactor = this.getHdrWarmupFactor();
            const activeVisibleVideos = this.getActiveRenderableVideoCount();
            let effectiveHdr = clamp(hdrVal, -1.0, 2.0);
            if (effectiveHdr > 0) {
                // Clamp HDR intensity in GPU mode so the shader does not run at the most expensive path.
                effectiveHdr = Math.min(effectiveHdr, activeVisibleVideos >= 2 ? GVF_HDR_SETTINGS.gpuMaxMultiVideo : GVF_HDR_SETTINGS.gpuMaxSingleVideo);
                effectiveHdr *= hdrWarmupFactor;
            }

            this.params = {
                contrast: clamp(contrast, 0.5, 2.0),
                saturation: clamp(saturation, 0.0, 3.0),
                brightness: clamp(brightness, 0.5, 2.0),
                sharpen: clamp(sharpen, -1.0, 2.0),
                gamma: clamp(gamma, 0.5, 2.0),
                grain: clamp(grain, 0.0, 0.5),
                vibrance: clamp(vibrance, -1.0, 1.0),
                hdr: effectiveHdr,
                edge: clamp(edgeVal, 0.0, 1.0),
                rGain: clamp(rGain, 0.0, 2.0),
                gGain: clamp(gGain, 0.0, 2.0),
                bGain: clamp(bGain, 0.0, 2.0),
                highlights: userHighlightsAmount(u_highlights),
                shadows: userShadowsAmount(u_shadows),
                levels: userLevels(),
                contrastCurve: userContrastAmount(u_contrast),
                satCurve: userSaturationAmount(u_sat),
                grainCurve: userGrainAmount(u_grain),
                hue: hue,
                cosHue: Math.cos(hueRad),
                sinHue: Math.sin(hueRad)
            };

            if (LOG.on && (performance.now() - LOG.lastTickMs) > 5000) {
                log('RGB Gain:', this.params.rGain.toFixed(2), this.params.gGain.toFixed(2), this.params.bGain.toFixed(2));
            }
        }

        getActiveRenderableVideoCount() {
            // Cache for 500ms — querySelectorAll every frame is expensive
            const now = performance.now();
            if (this._videoCountCache !== undefined && now - this._videoCountTs < 500) {
                return this._videoCountCache;
            }
            try {
                this._videoCountCache = Array.from(document.querySelectorAll('video')).filter(v => isVideoRenderable(v)).length;
            } catch (_) {
                this._videoCountCache = 1;
            }
            this._videoCountTs = now;
            return this._videoCountCache;
        }

        getRenderThrottleMs() {
            const hdrActive = normHDR() > 0.0001;
            const activeVisibleVideos = this.getActiveRenderableVideoCount();
            const hdrWarmupFactor = this.getHdrWarmupFactor();
            let throttle = RENDER_THROTTLE;

            if (activeVisibleVideos >= 2) throttle = Math.max(throttle, 60);

            if (hdrActive) {
                throttle = Math.max(throttle, 95);
                if (activeVisibleVideos >= 2) throttle = Math.max(throttle, 145);
                if (hdrWarmupFactor < 0.999) throttle = Math.max(throttle, activeVisibleVideos >= 2 ? 185 : 150);
                if (this.hdrStartDelayUntil > nowMs()) throttle = Math.max(throttle, activeVisibleVideos >= 2 ? 210 : 170);
            }

            return throttle;
        }

        getRenderScale(srcWidth, srcHeight) {
            const hdrActive = normHDR() > 0.0001;
            const activeVisibleVideos = this.getActiveRenderableVideoCount();
            const pixelCount = Math.max(1, (srcWidth || 0) * (srcHeight || 0));
            const hdrWarmupFactor = this.getHdrWarmupFactor();

            let scale = 1.0;

            if (hdrActive) scale = Math.min(scale, 0.56);
            if (pixelCount >= (2560 * 1440)) scale = Math.min(scale, hdrActive ? 0.38 : 0.82);
            else if (pixelCount >= (1920 * 1080)) scale = Math.min(scale, hdrActive ? 0.46 : 0.9);
            else if (pixelCount >= (1280 * 720)) scale = Math.min(scale, hdrActive ? 0.54 : 0.95);

            if (activeVisibleVideos >= 2) scale = Math.min(scale, hdrActive ? 0.34 : 0.8);

            if (hdrActive) {
                if (this.hdrStartDelayUntil > nowMs()) {
                    scale = Math.min(scale, activeVisibleVideos >= 2 ? 0.28 : 0.34);
                } else if (hdrWarmupFactor < 0.999) {
                    const startupScale = activeVisibleVideos >= 2 ? 0.30 : 0.36;
                    scale = Math.min(scale, startupScale + (0.14 * hdrWarmupFactor));
                }
            }

            return clamp(scale, 0.28, 1.0);
        }

        shouldRenderNow() {
            if (!this.active || !this.video) return false;
            if (document.hidden) return false;
            const v = this.video;
            if (v.paused) {
                // While paused: render at low rate (4fps) so settings changes are visible live
                // but GPU load stays minimal since the video frame doesn't change
                const now = performance.now();
                const PAUSED_INTERVAL = 250; // 4fps
                if ((now - (this._lastPausedRenderTime || 0)) < PAUSED_INTERVAL) return false;
                this._lastPausedRenderTime = now;
                return true;
            }
            this._lastPausedRenderTime = 0;
            if (!isVideoRenderable(v)) return false;
            return true;
        }

        markParamsDirty() {
            // Invalidate matrix caches so they rebuild on next render
            this._lastLutKey = undefined;
            this._lastLutMatrixRef = null;
            this._lastAutoMatrixStr = undefined;
            // Force immediate render on next tick when paused
            this._lastPausedRenderTime = 0;
        }

        render() {
            if (!this.active || !this.gl || !this.video || this._ctxLost) return;

            const gl = this.gl;
            const video = this.video;

            if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
                return;
            }

            try {
                const width = video.videoWidth;
                const height = video.videoHeight;
                const renderScale = this.getRenderScale(width, height);
                const targetWidth = Math.max(2, Math.round(width * renderScale));
                const targetHeight = Math.max(2, Math.round(height * renderScale));

                if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
                    this.canvas.width = targetWidth;
                    this.canvas.height = targetHeight;
                    gl.viewport(0, 0, targetWidth, targetHeight);
                    if (this.uResolution) {
                        gl.uniform2f(this.uResolution, targetWidth, targetHeight);
                    }
                }

                this.updateParams();

                gl.useProgram(this.program);

                gl.uniform4f(this.uParams,
                    this.params.contrast,
                    this.params.saturation,
                    this.params.brightness,
                    this.params.sharpen
                );

                gl.uniform4f(this.uParams2,
                    this.params.gamma,
                    this.params.grain,
                    this.params.vibrance,
                    this.params.hdr
                );

                gl.uniform4f(this.uRGBGain,
                    this.params.rGain,
                    this.params.gGain,
                    this.params.bGain,
                    this.params.highlights || 0.0
                );

                if (this.uEdge !== null) {
                    gl.uniform1f(this.uEdge, this.params.edge);
                }
                if (this.uShadows) {
                    gl.uniform1f(this.uShadows, this.params.shadows || 0.0);
                }
                if (this.uGrainCurve) {
                    gl.uniform1f(this.uGrainCurve, this.params.grainCurve || 0.0);
                }
                if (this.uSatCurve) {
                    gl.uniform1f(this.uSatCurve, this.params.satCurve || 0.0);
                }
                if (this.uContrastCurve) {
                    gl.uniform1f(this.uContrastCurve, this.params.contrastCurve || 0.0);
                }
                if (this.uLevels) {
                    const lv = this.params.levels || { inBlack: 0, inWhite: 1, outBlack: 0, outWhite: 1 };
                    gl.uniform4f(this.uLevels, lv.inBlack, lv.inWhite, lv.outBlack, lv.outWhite);
                }
                if (this.uAvgLum !== null) {
                    const fs = window.__gvfFrameStats;
                    gl.uniform1f(this.uAvgLum, fs ? (fs.avg_lum ?? 0.5) : 0.5);
                }

                gl.uniform2f(this.uHueRotate,
                    this.params.cosHue,
                    this.params.sinHue
                );

                // Profile matrix — reuse pre-allocated buffer, only rebuild when LUT key changes
                const _lut = (typeof activeLutMatrix4x5 !== 'undefined' && activeLutMatrix4x5 &&
                              Array.isArray(activeLutMatrix4x5) && activeLutMatrix4x5.length === 20 &&
                              activeLutProfileKey && activeLutProfileKey !== 'none')
                              ? activeLutMatrix4x5 : null;
                const _lutKey = _lut ? activeLutProfileKey : null;
                // Do not cache only by profile key/name. Re-importing an MBLook with the
                // same filename replaces the 4x5 array while keeping the same key. The old
                // code therefore kept uploading the previous matrix until the user switched
                // to another profile or restarted. Track the matrix object too so every
                // changed MBLook value becomes visible immediately.
                if (_lutKey !== this._lastLutKey || _lut !== this._lastLutMatrixRef) {
                    this._lastLutKey = _lutKey;
                    this._lastLutMatrixRef = _lut;
                    const m = this._profMatrix;
                    if (_lut) {
                        m[0]=_lut[0]; m[1]=_lut[5]; m[2]=_lut[10]; m[3]=0;
                        m[4]=_lut[1]; m[5]=_lut[6]; m[6]=_lut[11]; m[7]=0;
                        m[8]=_lut[2]; m[9]=_lut[7]; m[10]=_lut[12]; m[11]=0;
                        m[12]=_lut[4]; m[13]=_lut[9]; m[14]=_lut[14]; m[15]=1;
                    } else {
                        this._profMatrix.fill(0); m[0]=1; m[5]=1; m[10]=1; m[15]=1;
                    }
                }
                gl.uniformMatrix4fv(this.uProfileMatrix, false, this._profMatrix);

                // Tell shader whether a real LUT is active (0 = identity/skip, 1 = apply)
                if (this.uLutActive !== null) {
                    gl.uniform1f(this.uLutActive, _lut ? 1.0 : 0.0);
                }

                // Auto matrix — reuse pre-allocated buffer, only re-parse when string changes
                const _amStr = (typeof autoMatrixStr !== 'undefined' && autoOn) ? autoMatrixStr : null;
                if (_amStr !== this._lastAutoMatrixStr) {
                    this._lastAutoMatrixStr = _amStr;
                    const m = this._autoMatrix;
                    try {
                        const _am = _amStr ? _amStr.trim().split(/\s+/).map(Number) : null;
                        if (_am && _am.length === 20) {
                            m[0]=_am[0]; m[1]=_am[5]; m[2]=_am[10]; m[3]=0;
                            m[4]=_am[1]; m[5]=_am[6]; m[6]=_am[11]; m[7]=0;
                            m[8]=_am[2]; m[9]=_am[7]; m[10]=_am[12]; m[11]=0;
                            m[12]=_am[4]; m[13]=_am[9]; m[14]=_am[14]; m[15]=1;
                        } else {
                            this._autoMatrix.fill(0); m[0]=1; m[5]=1; m[10]=1; m[15]=1;
                        }
                    } catch (_) {
                        this._autoMatrix.fill(0); this._autoMatrix[0]=1; this._autoMatrix[5]=1; this._autoMatrix[10]=1; this._autoMatrix[15]=1;
                    }
                }
                gl.uniformMatrix4fv(this.uAutoMatrix, false, this._autoMatrix);
                gl.uniform2f(this.uAutoTone, autoOn ? AUTO.cur.lift : 0, autoOn ? AUTO.cur.con : 0);

                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
                // HTML5 video frames need a single Y-flip on upload in the GPU path.
                // Setting this to false here inverted the live image again.
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
                gl.clearColor(0.0, 0.0, 0.0, 0.0);
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

                gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
                gl.enableVertexAttribArray(this.aPosition);
                gl.vertexAttribPointer(this.aPosition, 2, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
                gl.enableVertexAttribArray(this.aTexCoord);
                gl.vertexAttribPointer(this.aTexCoord, 2, gl.FLOAT, false, 0, 0);

                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                if (!this.firstFrameDrawn) {
                    this.firstFrameDrawn = true;
                    this.canvas.style.opacity = '1';
                    // Erst nach einem erfolgreich gezeichneten Bild zurück auf den GPU-Pfad:
                    // CSS/SVG-Ersatzfilter (Kontextverlust-Fallback) wieder entfernen.
                    if (this._wasContextFallback) {
                        this._wasContextFallback = false;
                        try { applyGpuFilter(); } catch (_) { }
                    }
                }

            } catch (e) {
                logW('WebGL render error:', e);
            }
        }

        startRenderLoop() {
            this.stopRenderLoop();

            const canRVFC = this.video && typeof this.video.requestVideoFrameCallback === 'function';

            if (canRVFC) {
                this._loopKind = 'vfc';
                const onFrame = (now) => {
                    if (!this.active || !this.video) { this.rafId = null; return; }
                    const throttle = this.getRenderThrottleMs();
                    if (this.shouldRenderNow() && (now - lastRenderTime >= throttle)) {
                        lastRenderTime = now;
                        this.render();
                    }
                    this.rafId = this.video.requestVideoFrameCallback(onFrame);
                };
                this.rafId = this.video.requestVideoFrameCallback(onFrame);
                return;
            }

            this._loopKind = 'raf';
            const loop = (timestamp) => {
                if (!this.active || !this.video) { this.rafId = null; return; }
                const throttle = this.getRenderThrottleMs();
                if (this.shouldRenderNow() && (timestamp - lastRenderTime >= throttle)) {
                    lastRenderTime = timestamp;
                    this.render();
                }
                this.rafId = requestAnimationFrame(loop);
            };

            this.rafId = requestAnimationFrame(loop);
        }

        stopRenderLoop() {
            const id = this.rafId;
            this.rafId = null;
            // Fehlende ID explizit prüfen (rVFC-Handles können numerisch klein sein).
            if (id === null || id === undefined) return;
            try {
                // Nur die zur Anforderung passende Abbruch-API verwenden: rAF-Id und
                // rVFC-Id sind getrennte Nummernkreise.
                if (this._loopKind === 'vfc') {
                    if (this.video && typeof this.video.cancelVideoFrameCallback === 'function') {
                        try { this.video.cancelVideoFrameCallback(id); } catch (_) { }
                    }
                } else if (this._loopKind === 'raf') {
                    cancelAnimationFrame(id);
                } else {
                    // Unbekannter Typ (Altbestand): beide APIs probieren, wie bisher.
                    if (this.video && typeof this.video.cancelVideoFrameCallback === 'function') {
                        try { this.video.cancelVideoFrameCallback(id); } catch (_) { }
                    }
                    cancelAnimationFrame(id);
                }
            } catch (_) { }
            this._loopKind = null;
        }

        shutdown() {
            this.active = false;
            this.stopRenderLoop();
            this.unbindHdrWarmupEvents(this.video);
            this.unbindContextLossHandlers();

            if (this.video) {
                this.video.style.cssText = this.originalStyle || '';
            }
            if (this.originalParent) {
                this.originalParent.style.position = this.originalParentPosition || '';
            }
            if (this.canvas && this.canvas.parentNode) {
                this.canvas.parentNode.removeChild(this.canvas);
            }
            if (this.wrapper && this.wrapper.parentNode) {
                this.wrapper.parentNode.removeChild(this.wrapper);
            }

            if (this.gl && this.program) {
                const gl = this.gl;
                gl.deleteProgram(this.program);
                if (this.videoTexture) gl.deleteTexture(this.videoTexture);
                if (this.vertexBuffer) gl.deleteBuffer(this.vertexBuffer);
                if (this.texCoordBuffer) gl.deleteBuffer(this.texCoordBuffer);
            }

            this.canvas = null;
            this.gl = null;
            this.program = null;
            this.videoTexture = null;
            this.vertexBuffer = null;
            this.texCoordBuffer = null;
            this.wrapper = null;
            this.video = null;
            this.firstFrameDrawn = false;
            this._loopKind = null;
            this._ctxLost = false;
            this._ctxGenAtLost = -1;
            this._prevCtxVideo = null;
        }
    }

    // GPU Mode Manager
    function activateWebGLMode() {
        const video = getGpuPrimaryVideo();
        if (!video) return;
        if (!webglPipeline) {
            webglPipeline = new WebGL2Pipeline();
        }
        if (webglPipeline.video && webglPipeline.video !== video) {
            webglPipeline.shutdown();
            webglPipeline = new WebGL2Pipeline();
        }
        document.querySelectorAll('video').forEach(v => { delete v.__gvf_webgl_attached; });
        video.__gvf_webgl_attached = true;
        webglPipeline.attachToVideo(video);
    }

    function deactivateWebGLMode() {
        if (webglPipeline) {
            webglPipeline.shutdown();
            webglPipeline = null;
        }
        document.querySelectorAll('video').forEach(video => {
            delete video.__gvf_webgl_attached;
        });
    }

    // -------------------------
    // GPU PIPELINE MODE - Fallback
    // -------------------------
    function getGpuFilterString() {
        if (webglPipeline && webglPipeline.active) {
            return 'none';
        }

        const filters = [];

        if (enabled) {
            filters.push(`brightness(${GVF_BASE_SETTINGS.brightness})`);
            filters.push(`contrast(${GVF_BASE_SETTINGS.contrast})`);
            filters.push(`saturate(${GVF_BASE_SETTINGS.saturation})`);
        }

        const slVal = normSL();
        if (slVal > 0) {
            const sharpAmount = Math.min(2, slVal * 0.3);
            filters.push(`contrast(${1 + sharpAmount})`);
        } else if (slVal < 0) {
            const blurAmount = Math.abs(slVal) * 0.5;
            filters.push(`blur(${blurAmount.toFixed(1)}px)`);
        }

        const blVal = normBL();
        if (blVal !== 0) {
            const blackAdj = 1 - (blVal * 0.03);
            filters.push(`brightness(${blackAdj.toFixed(2)})`);
        }

        const wlVal = normWL();
        if (wlVal !== 0) {
            const whiteAdj = 1 + (wlVal * 0.04);
            filters.push(`contrast(${whiteAdj.toFixed(2)})`);
        }

        const hdrVal = normHDR();
        if (hdrVal > 0) {
            const hdrContrast = 1 + (hdrVal * GVF_HDR_SETTINGS.gpuContrastPerStep);
            const hdrSaturate = 1 + (hdrVal * GVF_HDR_SETTINGS.gpuSaturationPerStep);
            filters.push(`contrast(${hdrContrast.toFixed(2)})`);
            filters.push(`saturate(${hdrSaturate.toFixed(2)})`);
        } else if (hdrVal < 0) {
            const softContrast = 1 + (hdrVal * 0.1);
            filters.push(`contrast(${softContrast.toFixed(2)})`);
        }

        if (darkMoody) {
            filters.push(`brightness(${GVF_MOODY_SETTINGS.gpuBrightness})`);
            filters.push(`saturate(${GVF_MOODY_SETTINGS.gpuSaturation})`);
        }

        if (tealOrange) {
            filters.push(`sepia(${GVF_TEAL_SETTINGS.gpuSepia})`);
            filters.push(`hue-rotate(${GVF_TEAL_SETTINGS.gpuHueShift}deg)`);
            filters.push(`saturate(${GVF_TEAL_SETTINGS.gpuSaturation})`);
        }

        if (vibrantSat) {
            filters.push(`saturate(${GVF_VIBRANT_SETTINGS.saturation})`);
        }

        if (profile === 'film') {
            filters.push('brightness(1.01) contrast(1.08) saturate(1.08)');
        } else if (profile === 'anime') {
            filters.push('brightness(1.03) contrast(1.10) saturate(1.16)');
            // Soft CSS filters for GPU mode (avoid artifacts)
            filters.push('contrast(1.15) brightness(0.98)');
        } else if (profile === 'gaming') {
            filters.push('brightness(1.01) contrast(1.12) saturate(1.06)');
        } else if (profile === 'eyecare') {
            filters.push('brightness(1.06) contrast(0.94) saturate(0.85) hue-rotate(-18deg) sepia(0.25)');
        }

        if (profile === 'user') {
        }

        // Color blindness filter for GPU mode
        if (cbFilter !== 'none') {
            if (cbFilter === 'protanopia') {
                filters.push('contrast(1.05) saturate(0.9)');
            } else if (cbFilter === 'deuteranopia') {
                filters.push('contrast(1.05) saturate(0.9) hue-rotate(5deg)');
            } else if (cbFilter === 'tritanomaly') {
                filters.push('contrast(1.02) saturate(0.95) hue-rotate(-5deg)');
            }
        }

        if (autoOn && AUTO.cur) {
            if (AUTO.cur.br !== 1.0) filters.push(`brightness(${AUTO.cur.br.toFixed(2)})`);
            if (document.getElementById(GPU_AUTO_FILTER_ID)) filters.push(`url(#${GPU_AUTO_FILTER_ID})`);
        }

        const uniqueFilters = [...new Set(filters.filter(f => f && f.length > 0))];
        return uniqueFilters.length > 0 ? uniqueFilters.join(' ') : 'none';
    }

    // -------------------------
    // Auto Scene Match
    // -------------------------
    let _autoLastStyleStamp = 0;
    const AUTO_LEVELS = [2, 4, 6, 8, 10];
    const ADAPTIVE_FPS = {
        MIN: 2,
        MAX: 10,
        current: 2,
        lastAdjust: 0,
        history: [],
        historySize: 5
    };
    const AUTO = {
        baseFps: 2,
        boostMs: 800,
        minBoostIdx: 3,
        minBoostEarlyMs: 700,
        minBoostEarlyIdx: 4,
        minArea: 64 * 64,
        canvasW: 96,
        canvasH: 54,
        running: false,
        tBoostUntil: 0,
        tBoostStart: 0,
        lastSig: null,
        cur: { br: 1.0, lift: 0.0, con: 0.0, sat: 1.0, hue: 0.0 },
        tgt: { br: 1.0, lift: 0.0, con: 0.0, sat: 1.0, hue: 0.0 },

        scoreEma: 0,
        scoreAlpha: 0.16,

        lastLuma: null,
        motionEma: 0,
        motionAlpha: 0.20,
        motionThresh: 0.015,
        motionMinFrames: 8,
        motionFrames: 0,

        lastAppliedMs: 0,

        statsEma: null,
        // Transitions are time based (independent of the analyzer fps) and slow enough
        // that the change is not noticed while watching.
        statsTauMs: 5000,     // averaging of the scene analysis
        smoothTauMs: 12000,   // fade to new values (~2/3 after 12 s)
        protectTauMs: 2500,   // fade out of a gain that is too strong for the highlights
        lastSmoothMs: 0,
        settleUntilMs: 0,     // keep updating until then, even on still images
        lastStatsMs: 0,

        blink: false,

        drmBlocked: false,
        blockUntilMs: 0,
        lastGoodMatrixStr: autoMatrixStr,

        lastFrameTime: 0,
        frameIntervals: [],
        maxFrameIntervals: 10
    };

    function calculateAdaptiveFps(changeScore) {
        ADAPTIVE_FPS.history.push(changeScore);
        if (ADAPTIVE_FPS.history.length > ADAPTIVE_FPS.historySize) {
            ADAPTIVE_FPS.history.shift();
        }

        const avgChange = ADAPTIVE_FPS.history.reduce((a, b) => a + b, 0) / ADAPTIVE_FPS.history.length;

        const t1 = Math.min(avgChange, 0.1) / 0.1;
        const t2 = Math.max(0, Math.min(avgChange - 0.1, 0.2)) / 0.2;
        const t3 = Math.max(0, Math.min(avgChange - 0.3, 0.7)) / 0.7;

        const targetFps =
            (avgChange < 0.1 ? 2 + t1 * 2 : 0) +
            (avgChange >= 0.1 && avgChange < 0.3 ? 4 + t2 * 3 : 0) +
            (avgChange >= 0.3 ? 7 + t3 * 3 : 0);

        const clamped = Math.max(ADAPTIVE_FPS.MIN, Math.min(targetFps, ADAPTIVE_FPS.MAX));
        const rounded = Math.round(clamped * 2) / 2;

        const fpsDiff = rounded - ADAPTIVE_FPS.current;
        const step = Math.max(-1, Math.min(fpsDiff, 1));
        ADAPTIVE_FPS.current += step;

        return ADAPTIVE_FPS.current;
    }

    const overlaysAutoDot = new WeakMap();
    let autoDotMode = 'off';

    function mkAutoDotOverlay() {
        const d = document.createElement('div');
        d.className = 'gvf-auto-dot';
        d.style.cssText = `
      position: fixed;
      width: 8px;
      height: 8px;
      border-radius: 999px;
      z-index: 2147483647;
      pointer-events: none;
      opacity: 0.95;
      display: none;
      transform: translateZ(0);
      box-shadow: 0 0 0 1px rgba(0,0,0,0.75), 0 0 10px rgba(0,255,0,0.18);
      background: #0b3d17;
    `;
        (document.body || document.documentElement).appendChild(d);
        return d;
    }

    function setAutoDotState(mode) {
        if (!debug) return;
        autoDotMode = mode || 'off';
        scheduleOverlayUpdate();
    }

    function applyAutoDotStyle(dotEl) {
        if (!dotEl) return;

        if (!autoOn || autoDotMode === 'off' || !debug) {
            dotEl.style.display = 'none';
            return;
        }

        dotEl.style.display = 'block';

        const t = nowMs();
        const staleMs = 10000;
        const isStale = (AUTO.lastAppliedMs > 0) && ((t - AUTO.lastAppliedMs) >= staleMs);
        if (isStale) {
            dotEl.style.background = '#ff2a2a';
            dotEl.style.boxShadow = '0 0 0 1px rgba(0,0,0,0.80), 0 0 16px rgba(255,42,42,0.55)';
            return;
        }

        if (autoDotMode === 'idle') {
            dotEl.style.background = '#0b3d17';
            dotEl.style.boxShadow = '0 0 0 1px rgba(0,0,0,0.75), 0 0 10px rgba(0,255,0,0.12)';
            return;
        }

        if (autoDotMode === 'workBright') {
            dotEl.style.background = '#38ff64';
            dotEl.style.boxShadow = '0 0 0 1px rgba(0,0,0,0.75), 0 0 14px rgba(56,255,100,0.45)';
            return;
        }

        if (autoDotMode === 'workDark') {
            dotEl.style.background = '#0f7a2b';
            dotEl.style.boxShadow = '0 0 0 1px rgba(0,0,0,0.75), 0 0 12px rgba(56,255,100,0.22)';
            return;
        }
    }

    function isActuallyVisible(v) {
        try {
            const cs = window.getComputedStyle(v);
            if (!cs) return true;
            if (cs.display === 'none') return false;
            if (cs.visibility === 'hidden') return false;
            if (Number(cs.opacity || '1') <= 0) return false;
            return true;
        } catch (_) { return true; }
    }

    function getVideoRect(v) {
        try {
            const r = gvfCachedRect(v);
            if (r && r.width > 0 && r.height > 0) return r;
        } catch (_) { }
        const w = (v.offsetWidth || 0);
        const h = (v.offsetHeight || 0);
        return { top: 0, left: 0, right: w, bottom: h, width: w, height: h };
    }

    function isPlayableCandidate(v) {
        if (!v) return false;
        const hasDecoded = (v.videoWidth > 0 && v.videoHeight > 0);
        const hasTime = (Number.isFinite(v.currentTime) && v.currentTime > 0) || (Number.isFinite(v.duration) && v.duration > 0);
        const hasData = hasDecoded || hasTime || (v.readyState >= 1);
        if (!hasData) return false;
        if (v.ended) return false;
        if (!isActuallyVisible(v)) return false;
        const r = getVideoRect(v);
        if (!r || r.width < 80 || r.height < 60) return false;
        const area = r.width * r.height;
        if (area < AUTO.minArea) return false;
        return true;
    }

    function choosePrimaryVideo() {
        let best = null;
        let bestScore = 0;

        const vids = Array.from(document.querySelectorAll('video'));
        for (const v of vids) {
            try {
                if (!isPlayableCandidate(v)) continue;

                const r = getVideoRect(v);
                const area = r.width * r.height;

                const inView = !(r.bottom < 0 || r.right < 0 || r.top > _gvfVpH || r.left > _gvfVpW);
                const playing = (!v.paused && !v.seeking);

                const score = area * (inView ? 1.25 : 0.90) * (playing ? 1.20 : 1.00);
                if (score > bestScore) { best = v; bestScore = score; }
            } catch (_) { }
        }
        return best;
    }

    function computeFrameStats(imgData) {
        const d = imgData.data;

        let sumR = 0, sumG = 0, sumB = 0;
        let sumY = 0, sumY2 = 0;
        let sumCh = 0;
        let sumSatRel = 0, satRelCount = 0;
        let skinCount = 0;
        const peakHist = new Uint16Array(256);

        const stepPx = 2;
        const w = imgData.width;
        const h = imgData.height;
        const stride = w * 4;

        // Skip black bars that are part of the video (letterbox/pillarbox), otherwise the
        // scene looks darker and more contrasty than it is. Only equal bars on both sides count.
        const dark = (x, y) => {
            const i = (y * w + x) * 4;
            return d[i] <= 18 && d[i + 1] <= 18 && d[i + 2] <= 18;
        };
        const rowDark = (y) => { for (let x = 0; x < w; x += stepPx) if (!dark(x, y)) return false; return true; };
        const colDark = (x) => { for (let y = 0; y < h; y += stepPx) if (!dark(x, y)) return false; return true; };
        let barY = 0, barX = 0;
        while (barY < h * 0.3 && rowDark(barY) && rowDark(h - 1 - barY)) barY++;
        while (barX < w * 0.35 && colDark(barX) && colDark(w - 1 - barX)) barX++;
        if (barY >= h * 0.3) barY = 0;   // (almost) black frame, not bars
        if (barX >= w * 0.35) barX = 0;

        let count = 0;
        for (let y = barY; y < h - barY; y += stepPx) {
            let idx = y * stride;
            for (let x = barX; x < w - barX; x += stepPx) {
                const i = idx + x * 4;
                const r = d[i] / 255;
                const g = d[i + 1] / 255;
                const b = d[i + 2] / 255;

                const Y = LUMA.r * r + LUMA.g * g + LUMA.b * b;

                sumR += r; sumG += g; sumB += b;
                sumY += Y; sumY2 += Y * Y;

                const mx = Math.max(r, g, b);
                const mn = Math.min(r, g, b);
                sumCh += (mx - mn);
                peakHist[Math.max(d[i], d[i + 1], d[i + 2])]++;

                // Relative saturation (independent of brightness), so dark scenes
                // are not mistaken for pale ones and pushed into oversaturation.
                if (mx > 0.06) {
                    sumSatRel += (mx - mn) / mx;
                    satRelCount++;
                }

                // Rough skin-tone detection (orange hue band ~10-45 deg, moderate saturation)
                if (r > g && g >= b && r > 0.12) {
                    const span = r - b;
                    if (span > 0.04) {
                        const hRatio = (g - b) / span;
                        const sRel = span / r;
                        if (hRatio > 0.15 && hRatio < 0.80 && sRel > 0.12 && sRel < 0.70) skinCount++;
                    }
                }

                count++;
            }
        }

        const inv = 1 / Math.max(1, count);
        const mR = sumR * inv;
        const mG = sumG * inv;
        const mB = sumB * inv;
        const mY = sumY * inv;
        const vY = Math.max(0, (sumY2 * inv) - (mY * mY));
        const sdY = Math.sqrt(vY);
        const mCh = sumCh * inv;
        const mSat = satRelCount > 0 ? (sumSatRel / satRelCount) : 0.25;
        const skin = skinCount * inv;

        // Highlight level: 95th percentile of the brightest channel. Small overlays
        // (titles, logos) stay below 5% of the frame and do not affect it.
        let hi = 255;
        for (let above = peakHist[255]; hi > 0 && above < count * 0.05; above += peakHist[hi]) hi--;

        return { mR, mG, mB, mY, sdY, mCh, mSat, skin, hi: hi / 255 };
    }

    function computeMotionFromImage(imgData) {
        const d = imgData.data;
        const stepPx = 2;
        const w = imgData.width;
        const h = imgData.height;
        const stride = w * 4;

        const sw = Math.ceil(w / stepPx);
        const sh = Math.ceil(h / stepPx);
        const n = sw * sh;
        const cur = new Uint8Array(n);

        let k = 0;
        for (let y = 0; y < h; y += stepPx) {
            let idx = y * stride;
            for (let x = 0; x < w; x += stepPx) {
                const i = idx + x * 4;
                const r = d[i];
                const g = d[i + 1];
                const b = d[i + 2];
                const y8 = (r * 54 + g * 183 + b * 19) >> 8;
                cur[k++] = y8;
            }
        }

        const prev = AUTO.lastLuma;
        AUTO.lastLuma = cur;

        if (!prev || prev.length !== cur.length) return 1.0;

        return branchlessMotionDetect(cur, prev);
    }

    function detectCut(sig, lastSig) {
        if (!lastSig) return false;
        const dY = Math.abs(sig.mY - lastSig.mY);
        const dCh = Math.abs(sig.mCh - lastSig.mCh);
        const dRB = Math.abs((sig.mR - sig.mB) - (lastSig.mR - lastSig.mB));
        const dGB = Math.abs((sig.mG - sig.mB) - (lastSig.mG - lastSig.mB));

        const score = (dY * 1.1) + (dCh * 0.9) + (dRB * 0.7) + (dGB * 0.7);
        sig.__cutScore = score;
        return score > 0.14;
    }

    function wrapHueDeg(deg) {
        let d = deg;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        return d;
    }

    function approach(cur, tgt, a, dead=0.002) {
        const d = tgt - cur;
        if (Math.abs(d) < dead) return tgt;
        return cur + d * a;
    }

    // Share of the remaining distance to cover after dtMs for a given time constant
    function timeAlpha(dtMs, tauMs) {
        return 1 - Math.exp(-clamp(dtMs, 0, 1000) / tauMs);
    }

    function updateStatsAveraging(sig, dtMs) {
        const a = timeAlpha(dtMs, AUTO.statsTauMs);
        if (!AUTO.statsEma) {
            AUTO.settleUntilMs = nowMs() + AUTO.smoothTauMs * 4;
            AUTO.statsEma = { ...sig };
            return AUTO.statsEma;
        }
        const e = AUTO.statsEma;
        e.mR = e.mR * (1 - a) + sig.mR * a;
        e.mG = e.mG * (1 - a) + sig.mG * a;
        e.mB = e.mB * (1 - a) + sig.mB * a;
        e.mY = e.mY * (1 - a) + sig.mY * a;
        e.sdY = e.sdY * (1 - a) + sig.sdY * a;
        e.mCh = e.mCh * (1 - a) + sig.mCh * a;
        e.mSat = (e.mSat ?? sig.mSat) * (1 - a) + sig.mSat * a;
        e.skin = (e.skin ?? sig.skin) * (1 - a) + sig.skin * a;
        // Follow rising highlights quickly (protection), falling ones slowly (no pumping)
        const hiPrev = e.hi ?? sig.hi;
        const ah = sig.hi > hiPrev ? timeAlpha(dtMs, 1500) : a;
        e.hi = hiPrev * (1 - ah) + sig.hi * ah;
        e.__cutScore = sig.__cutScore;
        return e;
    }

    // Highlight protection: largest even brightness gain the scene can take without
    // blowing out bright areas. Scenes with highlights only get the tone curve.
    function getAutoMaxBrightness(hi) {
        const h = clamp(Number.isFinite(hi) ? hi : 1, 0, 1);
        return 1.0 + 0.22 * clamp((0.55 - h) / 0.30, 0, 1);
    }

    function updateAutoTargetsFromStats(sig) {
        const s = clamp(autoStrength, 0, 1);

        const targetY = 0.50;
        const errY = clamp(targetY - sig.mY, -0.22, 0.22);
        // A low average alone does not mean underexposed: only lift scenes without highlights
        const br = clamp(1.0 + errY * 0.85, 0.78, getAutoMaxBrightness(sig.hi));

        // Dark scenes: lift shadows and midtones with a curve, highlights stay where they are.
        // lift = maximum raise (reached at 25% brightness)
        const lift = clamp((0.62 - sig.mY) / 0.32, 0, 1) * 0.10;

        // Flat scenes get an S-curve. Less of it in dark scenes, so shadows are not crushed.
        const con = clamp((0.25 - sig.sdY) * 4.0, 0, 0.45) * clamp(sig.mY / 0.35, 0, 1);

        // Pale scenes get more saturation; saturation is never reduced (washed-out look).
        // Uses relative saturation so dark scenes don't get boosted, and backs off
        // when skin tones are present so faces stay natural.
        const targetSat = 0.30;
        const errSat = clamp(targetSat - (sig.mSat ?? 0.25), 0, 0.20);
        const skinDamp = 1.0 - clamp((sig.skin || 0) / 0.08, 0, 1) * 0.70;
        const sat = clamp(1.0 + errSat * 0.60 * skinDamp, 1.0, 1.15);

        let hue = 0.0;
        if (autoLockWB) {
            const rb = clamp(sig.mR - sig.mB, -0.18, 0.18);
            hue = clamp((-rb) * 28.0, -10.0, 10.0);
        }

        AUTO.tgt.br = clamp(1.0 + (br - 1.0) * s, 0.78, 1.22);
        AUTO.tgt.lift = lift * s;
        AUTO.tgt.con = con * s;
        AUTO.tgt.sat = clamp(1.0 + (sat - 1.0) * s, 1.0, 1.15);
        AUTO.tgt.hue = clamp(0.0 + (hue - 0.0) * s, -12.0, 12.0);
    }

    function updateAutoSmoothing(dtMs) {
        const a = timeAlpha(dtMs, AUTO.smoothTauMs);
        // Remove a gain that is too strong for the current highlights quickly
        const maxBr = getAutoMaxBrightness(AUTO.statsEma ? AUTO.statsEma.hi : 1);
        const aBr = AUTO.cur.br > maxBr ? timeAlpha(dtMs, AUTO.protectTauMs) : a;
        AUTO.cur.br   = approach(AUTO.cur.br,   AUTO.tgt.br,   aBr, 0.001);
        AUTO.cur.lift = approach(AUTO.cur.lift, AUTO.tgt.lift, a, 0.0005);
        AUTO.cur.con  = approach(AUTO.cur.con,  AUTO.tgt.con,  a, 0.002);
        AUTO.cur.sat = approach(AUTO.cur.sat, AUTO.tgt.sat, a, 0.001);
        AUTO.cur.hue = approach(AUTO.cur.hue, AUTO.tgt.hue, a, 0.06);
        AUTO.cur.hue = wrapHueDeg(AUTO.cur.hue);
    }

    function buildAutoMatrixValues() {
        if (!autoOn) return matIdentity4x5();

        const br = clamp(AUTO.cur.br, 0.78, 1.22);
        const sat = clamp(AUTO.cur.sat, 1.0, 1.15);
        const hue = clamp(AUTO.cur.hue, -12, 12);

        let m = matIdentity4x5();

        m = matMul4x5(matHueRotate(hue), m);
        m = matMul4x5(matSaturation(sat), m);
        m = matMul4x5(matCssBrightness(br), m);

        return m;
    }

    function setAutoMatrixAndApply() {
        const m = buildAutoMatrixValues();
        const valuesStr = matToSvgValues(m);

        const toneStr = autoToneTable();
        if (valuesStr === _autoLastMatrixStr && toneStr === _autoLastToneStr) return;
        autoMatrixStr = valuesStr;
        _autoLastMatrixStr = valuesStr;

        AUTO.lastGoodMatrixStr = _autoLastMatrixStr;
        AUTO.lastAppliedMs = nowMs();

        // Before the throttle: otherwise the last correction step could be skipped for good
        updateAutoMatrixInSvg(autoMatrixStr);
        if (webglPipeline && webglPipeline.active) webglPipeline.markParamsDirty();

        const t = nowMs();
        if ((t - _autoLastStyleStamp) < 300) return;
        _autoLastStyleStamp = t;

        if (LOG.on && (t - LOG.lastToneMs) >= LOG.toneEveryMs) {
            LOG.lastToneMs = t;
            log('AutoMatrix updated:', autoMatrixStr);
        }

        applyFilter({ skipSvgIfPossible: true });
    }

    function primeAutoOnVideoActivity() {
        try {
            const resetAuto = () => {
                if (!autoOn) return;
                AUTO.lastSig = null;
                AUTO.lastLuma = null;
                AUTO.motionEma = 0;
                AUTO.motionFrames = 0;
                AUTO.scoreEma = 0;
                AUTO.statsEma = null;
                AUTO.tBoostStart = nowMs();
                AUTO.tBoostUntil = AUTO.tBoostStart + AUTO.boostMs;
                AUTO.drmBlocked = false;
                AUTO.blockUntilMs = 0;
                AUTO.blink = false; // FIX: Reset blink
                ADAPTIVE_FPS.current = ADAPTIVE_FPS.MIN;
                ADAPTIVE_FPS.history = [];
            };

            document.addEventListener('play', resetAuto, true);
            document.addEventListener('playing', resetAuto, true);
            document.addEventListener('loadeddata', () => {
                if (!autoOn) return;
                AUTO.lastSig = null;
                AUTO.lastLuma = null;
                AUTO.motionEma = 0;
                AUTO.motionFrames = 0;
                AUTO.scoreEma = 0;
                AUTO.statsEma = null;
                AUTO.drmBlocked = false;
                AUTO.blockUntilMs = 0;
                AUTO.blink = false;
                ADAPTIVE_FPS.current = ADAPTIVE_FPS.MIN;
                ADAPTIVE_FPS.history = [];
            }, true);
        } catch (_) { }
    }


    function pickAutoFps(nowT, cutScore) {
        const a = clamp(AUTO.scoreAlpha, 0.05, 0.95);
        AUTO.scoreEma = (AUTO.scoreEma * (1 - a)) + (cutScore * a);

        const adaptiveFps = calculateAdaptiveFps(cutScore);

        if (nowT < AUTO.tBoostUntil) {
            const age = nowT - (AUTO.tBoostStart || nowT);
            const early = age >= 0 && age < AUTO.minBoostEarlyMs;
            const boostFps = early ? 10 : 8;
            return Math.max(adaptiveFps, boostFps);
        }

        return adaptiveFps;
    }

    function ensureAutoLoop() {
        if (AUTO.running) return;
        AUTO.running = true;

        const c = document.createElement('canvas');
        c.width = AUTO.canvasW;
        c.height = AUTO.canvasH;

        let ctx = null;
        try { ctx = c.getContext('2d', { willReadFrequently: true }); }
        catch (_) { try { ctx = c.getContext('2d'); } catch (__) { } }

        const scheduleNext = (fps) => {
            const ms = Math.max(80, Math.round(1000 / Math.max(1, fps)));
            setTimeout(loop, ms);
        };

        const loop = () => {
            if (!AUTO.running) return;

            if (!autoOn) {
                AUTO.lastSig = null;
                AUTO.lastLuma = null;
                AUTO.scoreEma = 0;
                AUTO.motionEma = 0;
                AUTO.motionFrames = 0;
                AUTO.statsEma = null;
                AUTO.drmBlocked = false;
                AUTO.blockUntilMs = 0;
                AUTO.lastAppliedMs = 0;
                AUTO.blink = false;
                setAutoDotState('off');
                scheduleNext(ADAPTIVE_FPS.MIN);
                return;
            }

            const tNow = nowMs();
            if (AUTO.drmBlocked && tNow < (AUTO.blockUntilMs || 0)) {
                setAutoDotState('idle');
                scheduleNext(ADAPTIVE_FPS.MIN);
                return;
            }

            const v = choosePrimaryVideo();
            if (!v || !ctx) {
                AUTO.lastSig = null;
                AUTO.lastLuma = null;
                AUTO.motionEma = 0;
                AUTO.motionFrames = 0;
                AUTO.statsEma = null;
                setAutoDotState('idle');

                const t = nowMs();
                if (LOG.on && (t - LOG.lastTickMs) >= LOG.tickEveryMs) {
                    LOG.lastTickMs = t;
                    log('Auto(A) running: no playable video found.');
                }
                scheduleNext(ADAPTIVE_FPS.MIN);
                return;
            }

            if (v.paused || v.seeking) {
                AUTO.motionFrames = 0;
                setAutoDotState('idle');
                scheduleNext(ADAPTIVE_FPS.MIN);
                return;
            }

            try {
                ctx.drawImage(v, 0, 0, AUTO.canvasW, AUTO.canvasH);
                const img = ctx.getImageData(0, 0, AUTO.canvasW, AUTO.canvasH);

                if (AUTO.drmBlocked) {
                    AUTO.drmBlocked = false;
                    AUTO.blockUntilMs = 0;
                }

                const motion = computeMotionFromImage(img);
                const ma = clamp(AUTO.motionAlpha, 0.05, 0.95);
                AUTO.motionEma = (AUTO.motionEma * (1 - ma)) + (motion * ma);

                const hasMotionNow = (AUTO.motionEma >= AUTO.motionThresh);
                AUTO.motionFrames = hasMotionNow ? (AUTO.motionFrames + 1) : 0;

                const sigRaw = computeFrameStats(img);
                const isCut = detectCut(sigRaw, AUTO.lastSig);
                AUTO.lastSig = sigRaw;

                // Black frame (fade): nothing to analyse, keep the current correction
                if (sigRaw.hi < 0.05) {
                    setAutoDotState('idle');
                    scheduleNext(ADAPTIVE_FPS.current);
                    return;
                }

                const tStats = nowMs();
                const dtMs = AUTO.lastSmoothMs ? tStats - AUTO.lastSmoothMs : 0;
                AUTO.lastSmoothMs = tStats;
                const sig = updateStatsAveraging(sigRaw, dtMs);

                if (isCut) {
                    AUTO.tBoostStart = nowMs();
                    AUTO.tBoostUntil = AUTO.tBoostStart + AUTO.boostMs;
                }

                const t = nowMs();
                const rawScore = clamp(sigRaw.__cutScore || 0, 0, 1);

                const hasMotion = (AUTO.motionFrames >= AUTO.motionMinFrames);
                // Also correct still images, otherwise an earlier boost would stay frozen on them
                const overLimit = AUTO.cur.br > getAutoMaxBrightness(sig.hi);
                const allowUpdate = isCut || hasMotion || overLimit || tStats < AUTO.settleUntilMs;

                let fps = ADAPTIVE_FPS.current;
                if (allowUpdate) {
                    fps = pickAutoFps(t, rawScore);
                }

                if (allowUpdate) {
                    updateAutoTargetsFromStats(sig);
                    updateAutoSmoothing(dtMs);
                    setAutoMatrixAndApply();

                    AUTO.blink = !AUTO.blink;
                    setAutoDotState(AUTO.blink ? 'workBright' : 'workDark');
                } else {
                    setAutoDotState('idle');
                }

                if (LOG.on && (t - LOG.lastTickMs) >= LOG.tickEveryMs) {
                    LOG.lastTickMs = t;
                    log(
                        `Auto(A) tick @${fps.toFixed(1)}fps`,
                        `adaptive=${ADAPTIVE_FPS.current.toFixed(1)}fps`,
                        `update=${allowUpdate ? 'YES' : 'NO'}`,
                        `motion=${motion.toFixed(4)} ema=${AUTO.motionEma.toFixed(4)} thr=${AUTO.motionThresh.toFixed(3)} frames=${AUTO.motionFrames}/${AUTO.motionMinFrames}`,
                        `raw=${rawScore.toFixed(3)} emaScore=${AUTO.scoreEma.toFixed(3)}`,
                        `avgY=${(sig.mY || 0).toFixed(3)} avgSd=${(sig.sdY || 0).toFixed(3)} avgCh=${(sig.mCh || 0).toFixed(3)} hi=${(sig.hi || 0).toFixed(3)} tgtBr=${AUTO.tgt.br.toFixed(3)} lift=${AUTO.tgt.lift.toFixed(3)} con=${AUTO.tgt.con.toFixed(3)} sat=${(sig.mSat || 0).toFixed(3)} skin=${(sig.skin || 0).toFixed(3)} tgtSat=${AUTO.tgt.sat.toFixed(3)}`
                    );
                }

                scheduleNext(fps);
            } catch (e) {
                AUTO.drmBlocked = true;

                const t = nowMs();
                const nextWait = (AUTO.blockUntilMs && (t - AUTO.blockUntilMs) < 2000) ? 5000 : 2000;
                AUTO.blockUntilMs = t + nextWait;

                AUTO.lastSig = null;
                AUTO.lastLuma = null;
                AUTO.motionEma = 0;
                AUTO.motionFrames = 0;
                AUTO.statsEma = null;
                AUTO.blink = false; // FIX: Reset blink

                const keep = AUTO.lastGoodMatrixStr || _autoLastMatrixStr || autoMatrixStr || matToSvgValues(matIdentity4x5());
                autoMatrixStr = keep;
                _autoLastMatrixStr = keep;
                updateAutoMatrixInSvg(keep);

                setAutoDotState('idle');

                if (LOG.on && (t - LOG.lastTickMs) >= LOG.tickEveryMs) {
                    LOG.lastTickMs = t;
                    logW('Auto(A) DRM/cross-origin: pixels blocked. Using last AutoMatrix (static) + backoff.', e && e.message ? e.message : e);
                }

                scheduleNext(ADAPTIVE_FPS.MIN);
            }
        };

        log(`Auto analyzer loop created with ADAPTIVE FPS (2-10fps). levels=${AUTO_LEVELS.join(',')} canvas=${AUTO.canvasW}x${AUTO.canvasH} motionThresh=${AUTO.motionThresh}`);
        scheduleNext(ADAPTIVE_FPS.MIN);
    }

    function setAutoOn(on, opts = {}) {
        const silent = !!opts.silent;
        const next = !!on;

        if (next === autoOn && AUTO.running) {
            if (!silent) {
                scheduleOverlayUpdate();
                setAutoDotState(next ? 'idle' : 'off');
            }
            return;
        }

        autoOn = next;
        if (!_inSync) gmSet(K.AUTO_ON, autoOn);

        logToggle('Auto Scene Match (Ctrl+Alt+A)', autoOn, `(strength=${autoStrength.toFixed(2)}, lockWB=${autoLockWB ? 'yes' : 'no'}, adaptive FPS 2-10)`);
        if (!silent) showToggleNotification('Auto-Scene-Match', autoOn);

        if (!autoOn) {
            AUTO.lastSig = null;
            AUTO.lastLuma = null;
            AUTO.motionEma = 0;
            AUTO.motionFrames = 0;
            AUTO.scoreEma = 0;
            AUTO.statsEma = null;
            AUTO.tBoostUntil = 0;
            AUTO.tBoostStart = 0;
            AUTO.tgt = { br: 1.0, lift: 0.0, con: 0.0, sat: 1.0, hue: 0.0 };
            AUTO.cur = { br: 1.0, lift: 0.0, con: 0.0, sat: 1.0, hue: 0.0 };
            AUTO.drmBlocked = false;
            AUTO.blockUntilMs = 0;
            AUTO.lastAppliedMs = 0;
            AUTO.blink = false;

            autoMatrixStr = matToSvgValues(matIdentity4x5());
            _autoLastMatrixStr = autoMatrixStr;
            AUTO.lastGoodMatrixStr = autoMatrixStr;
            updateAutoMatrixInSvg(autoMatrixStr);

            setAutoDotState('off');

            if (!silent) {
                applyFilter({ skipSvgIfPossible: true });
                scheduleOverlayUpdate();
            }
            return;
        }

        AUTO.lastAppliedMs = 0;
        ADAPTIVE_FPS.current = ADAPTIVE_FPS.MIN;
        ADAPTIVE_FPS.history = [];

        setAutoDotState('idle');
        ensureAutoLoop();

        if (!silent) {
            applyFilter({ skipSvgIfPossible: false });
            setAutoMatrixAndApply();
            scheduleOverlayUpdate();
        } else {
            autoMatrixStr = matToSvgValues(buildAutoMatrixValues());
            _autoLastMatrixStr = autoMatrixStr;
            AUTO.lastGoodMatrixStr = autoMatrixStr;
            updateAutoMatrixInSvg(autoMatrixStr);
        }
    }

    // -------------------------
    // Config Menu (User Profile Management)
    // -------------------------
    const WS_MODAL_ID = 'gvf-svg-detail-modal';
    function wsRendererStatus(message) {
        const status = document.querySelector(`#${WS_MODAL_ID} [data-status]`);
        if (status) status.textContent = message;
    }
    function wsRendererSummary() {
        if (!wsEnabled()) return 'Detail enhancement is off or SVG mode is not active.';
        const s = wsActive();
        return s.linearRgbEnabled ? 'SVG filter active · Linear EV' : 'SVG filter active.';
    }
    function wsRefreshRenderer() {
        if (renderMode === 'svg') regenerateSvgImmediately();
        scheduleOverlayUpdate();
        wsRendererStatus(wsRendererSummary());
    }
    function wsOpenModal() {
        const old = document.getElementById(WS_MODAL_ID);
        if (old) { if (typeof old._gvfClose === 'function') old._gvfClose(); else old.remove(); return; }
        const modal = document.createElement('div');
        modal.id = WS_MODAL_ID;
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-label', 'SVG Detail Enhancer settings');
        modal.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:900px;max-width:96vw;height:84vh;max-height:780px;z-index:2147483647;display:flex;flex-direction:column;overflow:hidden;background:rgba(20,20,20,.98);border:2px solid #8b5cf6;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.8),0 0 0 1px rgba(255,255,255,.1) inset;box-sizing:border-box;font:13px system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#eaeaea;user-select:none;pointer-events:auto';
        const modalStyle = document.createElement('style');
        modalStyle.textContent = `
            #${WS_MODAL_ID} *{box-sizing:border-box}
            #${WS_MODAL_ID} .ws-header{display:flex;align-items:center;gap:14px;padding:16px 20px;border-bottom:2px solid #8b5cf6;flex:none}
            #${WS_MODAL_ID} .ws-title{flex:1;min-width:0}
            #${WS_MODAL_ID} h2{font-size:19px;font-weight:900;letter-spacing:.2px;margin:0;color:#fff}
            #${WS_MODAL_ID} .ws-body{flex:1;min-height:0;overflow-y:auto;padding:18px 22px}
            #${WS_MODAL_ID} .ws-footer{flex:none;padding:12px 20px;border-top:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.2)}
            #${WS_MODAL_ID} h3{font-size:14px;margin:18px 0 9px;color:#c4b5fd}
            #${WS_MODAL_ID} .ws-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px 14px}
            #${WS_MODAL_ID} label{display:flex;flex-direction:column;gap:6px;min-width:0;padding:10px 12px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.04)}
            #${WS_MODAL_ID} label.ws-check{flex-direction:row;align-items:center}
            #${WS_MODAL_ID} input,#${WS_MODAL_ID} select,#${WS_MODAL_ID} button{font:inherit;color:#eee;background:#28242f;border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:8px 11px}
            #${WS_MODAL_ID} input[type=checkbox]{width:auto}
            #${WS_MODAL_ID} input[type=range]{width:100%;padding:0;accent-color:#8b5cf6}
            #${WS_MODAL_ID} .ws-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
            #${WS_MODAL_ID} [data-scope]{margin-bottom:12px}
            #${WS_MODAL_ID} button{cursor:pointer}
            #${WS_MODAL_ID} button:hover{background:rgba(139,92,246,.35);border-color:#8b5cf6}
            #${WS_MODAL_ID} [data-close]{width:36px;height:36px;flex:none;padding:0;display:grid;place-items:center;font-size:24px;line-height:1}
            #${WS_MODAL_ID} .ws-note{color:#a9a3c0;line-height:1.4;margin:0}
            #${WS_MODAL_ID} .ws-footer .ws-note{margin-top:9px}
        `;
        const part = (tag, className, content) => {
            const el = document.createElement(tag);
            if (className) el.className = className;
            if (content) el.textContent = content;
            return el;
        };
        const slot = (tag, className, name) => {
            const el = part(tag, className);
            el.dataset[name] = '';
            return el;
        };
        const header = slot('div', 'ws-header', 'dragHandle');
        const title = part('div', 'ws-title');
        title.append(part('h2', '', 'SVG Detail Enhancer'),
            part('p', 'ws-note', 'SVG picture controls · Changes are saved automatically.'));
        const closeButton = slot('button', '', 'close');
        closeButton.type = 'button';
        closeButton.title = 'Close';
        closeButton.setAttribute('aria-label', 'Close');
        closeButton.textContent = '×';
        header.append(title, closeButton);
        const body = part('div', 'ws-body');
        body.append(
            part('p', 'ws-note', 'The SVG filter enhances detail while the browser enlarges the video. Upscaling settings adjust the detail effect; they do not change the video resolution. Anime4K and FSRCNNX are approximations.'),
            slot('div', 'ws-actions', 'scope'), slot('div', 'ws-grid', 'preferences'),
            part('h3', '', 'Picture'), slot('div', 'ws-grid', 'picture'),
            part('h3', '', 'Linear RGB & Gamma Correction'), slot('div', 'ws-grid', 'linear'),
            slot('div', 'ws-actions', 'linearActions'),
            part('h3', '', 'Presets'), slot('div', 'ws-actions', 'presets'));
        const footer = part('div', 'ws-footer');
        footer.append(slot('div', 'ws-actions', 'actions'), slot('p', 'ws-note', 'status'));
        modal.append(modalStyle, header, body, footer);
        stopEventsOn(modal); stopClicksOn(modal);
        const q = sel => modal.querySelector(sel);
        const status = text => { q('[data-status]').textContent = text; };
        let scope = wsSite() ? 'site' : 'global';
        const current = () => scope === 'site' ? wsSite()?.settings || wsConfig.defaults : wsConfig.defaults;
        const save = () => { wsSave(); wsRefreshRenderer(); };
        const button = (parent, label, action) => {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
            b.addEventListener('click', action); parent.appendChild(b); return b;
        };
        const select = (parent, label, values, key, onChange) => {
            const wrap = document.createElement('label'); wrap.textContent = label;
            const el = document.createElement('select');
            values.forEach(([value, text]) => { const o = document.createElement('option'); o.value = String(value); o.textContent = text; el.appendChild(o); });
            el.value = String(current()[key]);
            el.addEventListener('change', () => { onChange ? onChange(el.value) : (current()[key] = el.value); save(); });
            wrap.appendChild(el); parent.appendChild(wrap);
        };
        const number = (parent, label, key, min, max, step) => {
            const wrap = document.createElement('label');
            const title = document.createElement('span');
            const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step;
            input.value = current()[key];
            const show = () => { title.textContent = `${label}: ${input.value}`; }; show();
            input.addEventListener('input', () => { current()[key] = Number(input.value); show(); save(); });
            wrap.append(title, input); parent.appendChild(wrap);
        };
        const check = (parent, label, key, target = current()) => {
            const wrap = document.createElement('label'); wrap.className = 'ws-check';
            const input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!target[key];
            input.addEventListener('change', () => { target[key] = input.checked; save(); });
            wrap.append(input, document.createTextNode(label)); parent.appendChild(wrap);
        };
        const render = () => {
            ['[data-scope]', '[data-preferences]', '[data-picture]', '[data-linear]', '[data-linear-actions]', '[data-presets]', '[data-actions]'].forEach(s => q(s).replaceChildren());
            const scopes = q('[data-scope]');
            button(scopes, scope === 'global' ? '✓ Global' : 'Global', () => { scope = 'global'; render(); });
            button(scopes, scope === 'site' ? '✓ This website' : 'This website', () => {
                if (!wsSite()) wsConfig.sites.push({ origin: wsOrigin(), subdomains: false, settings: wsNormalize(wsConfig.defaults) });
                scope = 'site'; save(); render();
            });
            if (scope === 'site') {
                const site = wsSite();
                check(q('[data-preferences]'), 'Include subdomains', 'subdomains', site);
                button(scopes, 'Remove website rule', () => { wsConfig.sites = wsConfig.sites.filter(x => x !== site); scope = 'global'; save(); render(); });
            }
            check(q('[data-preferences]'), 'Enabled', 'enabled');
            check(q('[data-preferences]'), 'Pause globally', 'paused', wsConfig.preferences);
            const pic = q('[data-picture]');
            select(pic, 'Algorithm', [['spatial','Spatial Detail'],['anime4k','Anime4K approximation'],['fsrcnnx','FSRCNNX approximation']], 'algorithm');
            select(pic, 'Upscaling', [['auto','Automatic'],['native','1× · Original'],['1.5','1.5× · More detail'],['2','2× · Maximum detail']], 'scale');
            number(pic, 'Strength', 'strength', 0, 1, .01);
            number(pic, 'Denoise', 'denoise', 0, 1, .01);
            number(pic, 'Deband', 'deband', 0, 1, .01);
            number(pic, 'Vibrance', 'vibrance', -1, 1, .01);
            number(pic, 'Contrast', 'contrast', -1, 1, .01);
            number(pic, 'Brightness', 'brightness', -1, 1, .01);
            const lin = q('[data-linear]');
            const linCheck = document.createElement('label'); linCheck.className = 'ws-check';
            const linInput = document.createElement('input'); linInput.type = 'checkbox'; linInput.checked = !!current().linearRgbEnabled;
            linInput.title = 'Enables linear-light EV exposure. Video smoothing and sharpening stay in sRGB to avoid dark-area blotches.';
            linInput.addEventListener('change', () => { current().linearRgbEnabled = linInput.checked; save(); render(); });
            linCheck.append(linInput, document.createTextNode('Linear RGB Exposure'));
            lin.appendChild(linCheck);
            const linNumber = (label, key, min, max, step, disabled, tip) => {
                const wrap = document.createElement('label');
                const title = document.createElement('span');
                const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step;
                input.value = current()[key]; input.disabled = !!disabled;
                input.title = tip || '';
                const show = () => { title.textContent = `${label}: ${input.value}`; }; show();
                input.addEventListener('input', () => { current()[key] = Number(input.value); show(); save(); });
                wrap.append(title, input); lin.appendChild(wrap);
            };
            linNumber('Linear Exposure (EV)', 'linearExposureEV', -2, 2, 0.05, !current().linearRgbEnabled, 'EV in linear RGB domain; positive values can clip highlights.');
            linNumber('Display Gamma', 'displayGamma', 0.5, 3, 0.05, false, '1.0 neutral; >1 brightens midtones, <1 darkens.');
            const linActions = q('[data-linear-actions]');
            button(linActions, 'Reset Linear & Gamma', () => {
                current().linearRgbEnabled = false; current().linearExposureEV = 0; current().displayGamma = 1; save(); render();
            });
            const presets = q('[data-presets]');
            [...WS_PRESETS, ...wsConfig.presets].forEach(p => button(presets, p.name, () => {
                Object.assign(current(), wsNormalize({ ...current(), ...p.settings, enabled: true })); save(); render(); status(`Preset “${p.name}” applied.`);
            }));
            const actions = q('[data-actions]');
            button(actions, 'Save preset', () => {
                const name = prompt('Name for the new preset:');
                if (!name?.trim()) return;
                const clean = name.trim().slice(0, 50);
                wsConfig.presets = wsConfig.presets.filter(x => x.name !== clean);
                if (wsConfig.presets.length >= 30) { status('Maximum of 30 custom presets.'); return; }
                wsConfig.presets.push({ name: clean, settings: wsNormalize(current()) }); save(); render();
            });
            button(actions, 'Reset', () => { Object.assign(current(), wsNormalize()); save(); render(); });
        };
        modal._gvfRefresh = render;
        const close = () => { modal.remove(); document.removeEventListener('keydown', onKey, true); };
        modal._gvfClose = close;
        q('[data-close]').addEventListener('click', close);
        const onKey = e => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', onKey, true);
        const fsEl = getFsEl();
        const host = (fsEl && fsEl.tagName !== 'VIDEO') ? fsEl : (document.body || document.documentElement);
        host.appendChild(modal);
        makeFloatingManagerDraggable(modal, q('[data-drag-handle]'), K.WS_MANAGER_POS);
        applyManagerPosition(modal, K.WS_MANAGER_POS);
        render();
        status(wsRendererSummary());
    }
    let configMenuVisible = false;

    function createConfigMenu() {
        // Remove existing menu, if any
        let existingMenu = document.getElementById(CONFIG_MENU_ID);
        if (existingMenu) {
            existingMenu.remove();
        }

        const menu = document.createElement('div');
        menu.id = CONFIG_MENU_ID;
        menu.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 820px;
            max-width: 98vw;
            max-height: 88vh;
            background: rgba(20, 20, 20, 0.98);
            backdrop-filter: blur(10px);
            border: 2px solid #2a6fdb;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255,255,255,0.1) inset;
            color: #eaeaea;
            font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
            z-index: 2147483647;
            display: none;
            flex-direction: column;
            padding: 20px;
            user-select: none;
            pointer-events: auto;
        `;
        stopEventsOn(menu);
        stopClicksOn(menu);

        // Header
        const header = document.createElement('div');
        header.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 20px;
            padding-bottom: 10px;
            border-bottom: 2px solid #2a6fdb;
        `;

        const title = document.createElement('div');
        title.style.cssText = `
            font-size: 20px;
            font-weight: 900;
            color: #fff;
            text-shadow: 0 0 10px #2a6fdb;
        `;
        title.textContent = '👤 User Profile Manager';

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            border: none;
            color: #fff;
            font-size: 20px;
            cursor: pointer;
            width: 36px;
            height: 36px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s;
            border: 1px solid rgba(255,255,255,0.2);
        `;
        closeBtn.addEventListener('mouseenter', () => {
            closeBtn.style.background = 'rgba(255, 68, 68, 0.3)';
            closeBtn.style.borderColor = '#ff4444';
        });
        closeBtn.addEventListener('mouseleave', () => {
            closeBtn.style.background = 'rgba(255, 255, 255, 0.1)';
            closeBtn.style.borderColor = 'rgba(255,255,255,0.2)';
        });
        closeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleConfigMenu();
        });

        header.appendChild(title);
        header.appendChild(closeBtn);
        menu.appendChild(header);

        makeFloatingManagerDraggable(menu, header, K.USER_PROFILE_MANAGER_POS);

        // Show active profile
        const activeInfo = document.createElement('div');
        activeInfo.id = 'gvf-active-profile-info';
        activeInfo.style.cssText = `
            background: rgba(42, 111, 219, 0.2);
            border: 1px solid #2a6fdb;
            border-radius: 8px;
            padding: 10px;
            margin-bottom: 15px;
            font-size: 13px;
            display: flex;
            align-items: center;
            gap: 8px;
        `;

        setActiveProfileInfo(activeInfo, activeUserProfile?.name);
        menu.appendChild(activeInfo);

        // Profile List Container
        const listContainer = document.createElement('div');
        listContainer.style.cssText = `
            flex: 1;
            overflow-y: auto;
            margin-bottom: 20px;
            max-height: 300px;
            background: rgba(0,0,0,0.3);
            border-radius: 8px;
            padding: 5px;
        `;

        const profileList = document.createElement('div');
        profileList.id = 'gvf-profile-list';
        profileList.style.cssText = `
            display: flex;
            flex-direction: column;
            gap: 8px;
        `;

        listContainer.appendChild(profileList);
        menu.appendChild(listContainer);

        // Input for new profile
        const inputContainer = document.createElement('div');
        inputContainer.style.cssText = `
            display: flex;
            gap: 8px;
            margin-bottom: 16px;
        `;

        const newProfileInput = document.createElement('input');
        newProfileInput.type = 'text';
        newProfileInput.placeholder = 'New profile name...';
        newProfileInput.id = 'gvf-new-profile-name';
        newProfileInput.style.cssText = `
            flex: 1;
            background: rgba(0, 0, 0, 0.5);
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 8px;
            padding: 10px 12px;
            color: #fff;
            font-size: 14px;
            outline: none;
            transition: border 0.2s;
        `;
        newProfileInput.addEventListener('focus', () => {
            newProfileInput.style.borderColor = '#2a6fdb';
        });
        newProfileInput.addEventListener('blur', () => {
            newProfileInput.style.borderColor = 'rgba(255, 255, 255, 0.2)';
        });

        const addBtn = document.createElement('button');
        addBtn.textContent = '+ Add';
        addBtn.style.cssText = `
            background: #2a6fdb;
            border: none;
            color: #fff;
            padding: 10px 16px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 900;
            cursor: pointer;
            transition: all 0.2s;
            border: 1px solid transparent;
        `;
        addBtn.addEventListener('mouseenter', () => {
            addBtn.style.background = '#3a7feb';
            addBtn.style.transform = 'scale(1.02)';
        });
        addBtn.addEventListener('mouseleave', () => {
            addBtn.style.background = '#2a6fdb';
            addBtn.style.transform = 'scale(1)';
        });
        addBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const name = newProfileInput.value.trim();
            if (name) {
                createNewUserProfile(name);
                updateProfileList();
                newProfileInput.value = '';

                // Update active info
                const activeInfo = document.getElementById('gvf-active-profile-info');
                if (activeInfo) {
                    setActiveProfileInfo(activeInfo, activeUserProfile?.name);
                }
            } else {
                alert('Please enter a name!');
            }
        });

        inputContainer.appendChild(newProfileInput);
        inputContainer.appendChild(addBtn);
        menu.appendChild(inputContainer);

        // Buttons
        const buttonContainer = document.createElement('div');
        buttonContainer.style.cssText = `
            display: flex;
            gap: 8px;
            justify-content: flex-end;
            margin-top: 10px;
        `;

        const saveCurrentBtn = document.createElement('button');
        saveCurrentBtn.textContent = '💾 Save current profile';
        saveCurrentBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #fff;
            padding: 10px 16px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 900;
            cursor: pointer;
            transition: all 0.2s;
            flex: 1;
        `;
        saveCurrentBtn.addEventListener('mouseenter', () => {
            saveCurrentBtn.style.background = 'rgba(255, 255, 255, 0.2)';
            saveCurrentBtn.style.borderColor = '#2a6fdb';
        });
        saveCurrentBtn.addEventListener('mouseleave', () => {
            saveCurrentBtn.style.background = 'rgba(255, 255, 255, 0.1)';
            saveCurrentBtn.style.borderColor = 'rgba(255,255,255,0.2)';
        });
        saveCurrentBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!activeUserProfile && Array.isArray(userProfiles) && userProfiles.length) {
                activeUserProfile = userProfiles[0];
            }
            updateCurrentProfileSettings(true);
            saveUserProfiles();
            updateProfileList();
            showScreenNotification('', {
                title: `Profile "${String(activeUserProfile?.name || 'Default')}" saved`,
                detail: 'User Profile Manager',
                detailColor: '#4cff6a'
            });

            // Brief feedback
            saveCurrentBtn.textContent = '✓ Saved!';
            setTimeout(() => {
                saveCurrentBtn.textContent = '💾 Save current profile';
            }, 1000);
        });


        buttonContainer.appendChild(saveCurrentBtn);

        // Import / Export (profiles as ZIP of per-profile JSON)
        const importExportRow = document.createElement('div');
        importExportRow.style.cssText = `
            display: flex;
            gap: 8px;
            justify-content: space-between;
            margin-top: 8px;
        `;

        const exportProfilesBtn = document.createElement('button');
        exportProfilesBtn.textContent = '📦 Export profiles (ZIP)';
        exportProfilesBtn.style.cssText = `
            background: rgba(42, 111, 219, 0.25);
            border: 1px solid rgba(42, 111, 219, 0.6);
            color: #fff;
            padding: 10px 12px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 900;
            cursor: pointer;
            transition: all 0.2s;
            flex: 1;
        `;

        const importProfilesBtn = document.createElement('button');
        importProfilesBtn.textContent = '📥 Import profiles (ZIP/JSON)';
        importProfilesBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #fff;
            padding: 10px 12px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 900;
            cursor: pointer;
            transition: all 0.2s;
            flex: 1;
        `;

        const profileFileInput = document.createElement('input');
        profileFileInput.type = 'file';
        profileFileInput.accept = '.zip,application/zip,.json,application/json';
        profileFileInput.style.display = 'none';
        stopEventsOn(profileFileInput);

        const setTmpStatus = (msg) => {
            // Reuse existing "activeInfo" line as a small status area without adding new UI noise.
            const el = document.getElementById('gvf-active-profile-info');
            if (!el) return;
            el.title = String(msg || '');
        };

        exportProfilesBtn.addEventListener('mouseenter', () => {
            exportProfilesBtn.style.background = 'rgba(42, 111, 219, 0.35)';
            exportProfilesBtn.style.borderColor = '#2a6fdb';
        });
        exportProfilesBtn.addEventListener('mouseleave', () => {
            exportProfilesBtn.style.background = 'rgba(42, 111, 219, 0.25)';
            exportProfilesBtn.style.borderColor = 'rgba(42, 111, 219, 0.6)';
        });

        importProfilesBtn.addEventListener('mouseenter', () => {
            importProfilesBtn.style.background = 'rgba(255, 255, 255, 0.14)';
            importProfilesBtn.style.borderColor = '#2a6fdb';
        });
        importProfilesBtn.addEventListener('mouseleave', () => {
            importProfilesBtn.style.background = 'rgba(255, 255, 255, 0.08)';
            importProfilesBtn.style.borderColor = 'rgba(255, 255, 255, 0.2)';
        });

        exportProfilesBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            try {
                const zipBlob = exportAllUserProfilesAsZip();
                if (!zipBlob) {
                    logW('No profiles to export.');
                    setTmpStatus('No profiles to export.');
                    return;
                }

                const zipName = _zipName('gvf_user_profiles');
                downloadBlob(zipBlob, zipName);

                log('Exported profiles ZIP:', zipName);
                setTmpStatus('Profiles exported as ZIP.');
            } catch (err) {
                logW('Profile export failed:', err);
                setTmpStatus('Profile export failed.');
            }
        });

        importProfilesBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            try { profileFileInput.value = ''; } catch (_) { }
            profileFileInput.click();
        });

        profileFileInput.addEventListener('change', async () => {
            const f = profileFileInput.files && profileFileInput.files[0];
            if (!f) return;
            setTmpStatus('Importing profiles...');
            const ok = await importProfilesFromZipOrJsonFile(f, null);
            setTmpStatus(ok ? 'Profiles imported.' : 'Profile import failed.');
            try { profileFileInput.value = ''; } catch (_) { }
        });

        importExportRow.appendChild(exportProfilesBtn);
        importExportRow.appendChild(importProfilesBtn);

        menu.appendChild(importExportRow);
        menu.appendChild(profileFileInput);
        menu.appendChild(buttonContainer);

        // Add to body (or fullscreen element if active)
        if (document.body) {
            const _fsEl = getFsEl();
            (_fsEl || document.body).appendChild(menu);
            applyManagerPosition(menu, K.USER_PROFILE_MANAGER_POS);
            log('Config menu created and added to the body');
        }

        return menu;
    }

    // -------------------------
    // Shared Slideshow Lightbox
    // entries: Array<{ bigCanvas, bigReady, label }>
    // startIndex: which entry to show first
    // accentColor: CSS color string for title glow
    // -------------------------
    function openSlideshow(entries, startIndex, accentColor) {
        if (!entries || !entries.length) return;
        accentColor = accentColor || '#4a9eff';
        let idx = Math.max(0, Math.min(startIndex || 0, entries.length - 1));

        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position:fixed;inset:0;z-index:2147483647;
            background:rgba(0,0,0,0.88);backdrop-filter:blur(8px);
            display:flex;flex-direction:column;align-items:center;justify-content:center;
            gap:12px;user-select:none;
        `;

        // Title
        const lbTitle = document.createElement('div');
        lbTitle.style.cssText = `color:#fff;font-size:17px;font-weight:900;
            text-shadow:0 0 14px ${accentColor};pointer-events:none;text-align:center;
            max-width:80vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`;

        // Counter  e.g. "3 / 7"
        const lbCounter = document.createElement('div');
        lbCounter.style.cssText = `color:#aaa;font-size:12px;font-weight:700;
            pointer-events:none;letter-spacing:0.05em;`;

        // Image area
        const imgWrap = document.createElement('div');
        imgWrap.style.cssText = `position:relative;display:flex;align-items:center;
            justify-content:center;max-width:90vw;max-height:65vh;`;

        // Canvas slot — we swap canvas references into this wrapper
        const canvasSlot = document.createElement('div');
        canvasSlot.style.cssText = `display:flex;align-items:center;justify-content:center;`;
        imgWrap.appendChild(canvasSlot);

        // Prev / Next nav buttons
        const mkNavBtn = (label) => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = label;
            b.style.cssText = `
                position:absolute;top:50%;transform:translateY(-50%);
                background:rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.25);
                color:#fff;font-size:22px;font-weight:900;
                width:44px;height:44px;border-radius:50%;
                cursor:pointer;display:flex;align-items:center;justify-content:center;
                transition:background 0.15s;z-index:2;
            `;
            b.addEventListener('mouseenter', () => { b.style.background = `rgba(0,0,0,0.82)`; });
            b.addEventListener('mouseleave', () => { b.style.background = `rgba(0,0,0,0.55)`; });
            b.addEventListener('click', (e) => { e.stopPropagation(); });
            return b;
        };
        const prevBtn = mkNavBtn('‹');
        prevBtn.style.left = '-54px';
        const nextBtn = mkNavBtn('›');
        nextBtn.style.right = '-54px';
        imgWrap.appendChild(prevBtn);
        imgWrap.appendChild(nextBtn);

        // Close button
        const lbClose = document.createElement('button');
        lbClose.type = 'button'; lbClose.textContent = '✕';
        lbClose.style.cssText = `
            position:absolute;top:16px;right:16px;
            background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.25);
            color:#fff;font-size:18px;font-weight:900;width:36px;height:36px;
            border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;
        `;
        lbClose.addEventListener('click', (ev) => { ev.stopPropagation(); overlay.remove(); });
        stopEventsOn(lbClose);

        // Dot indicators
        const dotsWrap = document.createElement('div');
        dotsWrap.style.cssText = `display:flex;gap:6px;align-items:center;`;
        const dots = entries.map((_, i) => {
            const d = document.createElement('div');
            d.style.cssText = `width:8px;height:8px;border-radius:50%;cursor:pointer;
                background:rgba(255,255,255,0.25);transition:background 0.2s,transform 0.2s;`;
            d.addEventListener('click', (e) => { e.stopPropagation(); goTo(i); });
            dotsWrap.appendChild(d);
            return d;
        });

        function renderEntry() {
            const entry = entries[idx];
            lbTitle.textContent = entry.label || '';
            lbCounter.textContent = `${idx + 1} / ${entries.length}`;
            prevBtn.style.visibility = entries.length > 1 ? 'visible' : 'hidden';
            nextBtn.style.visibility = entries.length > 1 ? 'visible' : 'hidden';

            // Update dots
            dots.forEach((d, i) => {
                d.style.background = i === idx ? accentColor : 'rgba(255,255,255,0.25)';
                d.style.transform = i === idx ? 'scale(1.3)' : 'scale(1)';
            });

            // Swap canvas content
            while (canvasSlot.firstChild) canvasSlot.removeChild(canvasSlot.firstChild);
            if (entry.bigReady && entry.bigCanvas) {
                entry.bigCanvas.style.cssText = 'display:block;width:auto;height:auto;max-width:90vw;max-height:65vh;border-radius:10px;';
                entry.bigCanvas.addEventListener('click', (e) => e.stopPropagation());
                canvasSlot.appendChild(entry.bigCanvas);
            } else {
                const msg = document.createElement('div');
                msg.textContent = 'Preview loading…';
                msg.style.cssText = 'color:#fff;opacity:0.7;font-size:14px;';
                canvasSlot.appendChild(msg);
                // Poll until ready
                const poll = setInterval(() => {
                    if (entries[idx] === entry && entry.bigReady && entry.bigCanvas) {
                        clearInterval(poll);
                        renderEntry();
                    }
                }, 150);
            }
        }

        function goTo(i) {
            idx = ((i % entries.length) + entries.length) % entries.length;
            renderEntry();
        }

        prevBtn.addEventListener('click', () => goTo(idx - 1));
        nextBtn.addEventListener('click', () => goTo(idx + 1));

        // Swipe support
        let touchStartX = 0;
        overlay.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
        overlay.addEventListener('touchend', (e) => {
            const dx = e.changedTouches[0].clientX - touchStartX;
            if (Math.abs(dx) > 40) goTo(dx < 0 ? idx + 1 : idx - 1);
        }, { passive: true });

        // Arrow key support
        const onKey = (e) => {
            if (e.key === 'ArrowLeft') { e.stopPropagation(); goTo(idx - 1); }
            if (e.key === 'ArrowRight') { e.stopPropagation(); goTo(idx + 1); }
            if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', onKey, true); }
        };
        document.addEventListener('keydown', onKey, true);
        overlay.addEventListener('click', () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); });

        overlay.appendChild(lbTitle);
        overlay.appendChild(lbCounter);
        overlay.appendChild(imgWrap);
        if (entries.length > 1) overlay.appendChild(dotsWrap);
        overlay.appendChild(lbClose);
        stopEventsOn(overlay);
        // Re-allow click-to-close on the overlay background
        overlay.addEventListener('click', () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); });
        (document.body || document.documentElement).appendChild(overlay);
        renderEntry();
    }

    function updateProfileList() {
        const list = document.getElementById('gvf-profile-list');
        if (!list) { logW('Profile list not found'); return; }

        while (list.firstChild) list.removeChild(list.firstChild);

        const LW = 1280, LH = 720, PW = 160, PH = 90;

        // Capture raw video frame ONCE — shared base for all profile previews
        let rawCanvas = null;
        (() => {
            try {
                const c = document.createElement('canvas');
                c.width = LW; c.height = LH;
                const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true });
                if (!ctx) return;
                let drew = false;
                let video = getHudPrimaryVideo();
                if (!video) { const all = Array.from(document.querySelectorAll('video')); video = all.find(v => v.readyState >= 2 && v.videoWidth > 0) || null; }
                if (video && video.readyState >= 2 && video.videoWidth > 0) {
                    try { ctx.drawImage(video, 0, 0, LW, LH); ctx.getImageData(0, 0, 1, 1); drew = true; } catch(_) {}
                }
                if (!drew) {
                    const grad = ctx.createLinearGradient(0, 0, LW, LH);
                    grad.addColorStop(0,'#1a3a5c'); grad.addColorStop(0.25,'#c85032');
                    grad.addColorStop(0.5,'#f0c040'); grad.addColorStop(0.75,'#3ab56a'); grad.addColorStop(1,'#8040c0');
                    ctx.fillStyle = grad; ctx.fillRect(0, 0, LW, LH);
                }
                rawCanvas = c;
            } catch(_) {}
        })();

        // Snapshot/restore helpers
        const snapshotGlobals = () => ({
            enabled, darkMoody, tealOrange, vibrantSat, notify,
            sl, sr, bl, wl, dn, edge, hdr, profile, renderMode,
            autoOn, autoStrength, autoLockWB,
            u_contrast, u_black, u_white, u_highlights, u_shadows,
            u_sat, u_vib, u_sharp, u_gamma, u_grain, u_hue,
            u_r_gain, u_g_gain, u_b_gain, cbFilter,
            activeLutProfileKey: String(activeLutProfileKey)
        });

        // Apply profile settings temporarily, render onto destCanvas, restore
        const renderProfilePreview = (profileSettings, destCanvas) => {
            if (!rawCanvas) return;
            try { renderFrameWithSettings(destCanvas, rawCanvas, profileSettings); } catch(_) {}
        };

        const renderQueue = [];
        const slideshowEntries = []; // filled per-profile for slideshow

        userProfiles.forEach(userProf => {
            const isActive = activeUserProfile && activeUserProfile.id === userProf.id;

            const item = document.createElement('div');
            item.style.cssText = `display:flex;align-items:center;gap:12px;padding:10px 12px;
                background:${isActive ? 'rgba(42,111,219,0.3)' : 'rgba(255,255,255,0.05)'};
                border:2px solid ${isActive ? '#2a6fdb' : 'rgba(255,255,255,0.1)'};
                border-radius:8px;margin:2px 0;`;

            // Thumbnail
            const previewWrap = document.createElement('div');
            previewWrap.style.cssText = `flex-shrink:0;border-radius:6px;overflow:hidden;
                border:1px solid rgba(42,111,219,0.45);width:${PW}px;height:${PH}px;background:#111;cursor:zoom-in;`;
            const thumbCanvas = document.createElement('canvas');
            thumbCanvas.width = PW; thumbCanvas.height = PH;
            thumbCanvas.style.cssText = `display:block;width:${PW}px;height:${PH}px;`;
            previewWrap.appendChild(thumbCanvas);

            // Big canvas for lightbox
            const bigCanvas = document.createElement('canvas');
            bigCanvas.width = LW; bigCanvas.height = LH;
            bigCanvas.style.cssText = 'display:block;width:auto;height:auto;max-width:90vw;max-height:65vh;border-radius:10px;';
            let bigReady = false;

            const entry = { bigCanvas, get bigReady() { return bigReady; }, label: '👤 ' + String(userProf.name) + (isActive ? '  · active' : '') };
            slideshowEntries.push(entry);
            renderQueue.push({ settings: userProf.settings || {}, bigCanvas, thumbCanvas, onDone: () => { bigReady = true; } });

            // Slideshow lightbox
            previewWrap.addEventListener('click', (e) => {
                e.stopPropagation();
                openSlideshow(slideshowEntries, slideshowEntries.indexOf(entry), '#2a6fdb');
            });
            stopEventsOn(previewWrap);

            // Info
            const info = document.createElement('div');
            info.style.cssText = `display:flex;flex-direction:column;gap:4px;flex:1;min-width:0;overflow:hidden;`;
            const nameSpan = document.createElement('span');
            nameSpan.style.cssText = `font-weight:${isActive ? '900' : '600'};color:${isActive ? '#fff' : '#ccc'};
                font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
            nameSpan.textContent = userProf.name + (isActive ? ' (active)' : '');
            const dateSpan = document.createElement('span');
            dateSpan.style.cssText = `font-size:11px;color:#888;`;
            dateSpan.textContent = 'Created: ' + new Date(userProf.createdAt).toLocaleDateString('en-US');
            info.appendChild(nameSpan); info.appendChild(dateSpan);

            // Actions
            const actions = document.createElement('div');
            actions.style.cssText = `display:flex;gap:8px;flex-shrink:0;`;

            const mkActionBtn = (text, bg, border, color) => {
                const b = document.createElement('button');
                b.type = 'button'; b.textContent = text;
                b.style.cssText = `background:${bg};border:1px solid ${border};color:${color};
                    padding:6px 12px;border-radius:6px;font-size:12px;font-weight:900;cursor:pointer;`;
                stopEventsOn(b); return b;
            };

            if (!isActive) {
                const activateBtn = mkActionBtn('Activate','rgba(42,111,219,0.3)','#2a6fdb','#fff');
                activateBtn.addEventListener('mouseenter', () => { activateBtn.style.background='rgba(42,111,219,0.5)'; });
                activateBtn.addEventListener('mouseleave', () => { activateBtn.style.background='rgba(42,111,219,0.3)'; });
                activateBtn.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    switchToUserProfile(userProf.id); updateProfileList();
                    const ai = document.getElementById('gvf-active-profile-info');
                    if (ai) setActiveProfileInfo(ai, activeUserProfile?.name);
                });
                actions.appendChild(activateBtn);
            }

            // Edit button — floating window, uses same rawCanvas
            const editBtn = mkActionBtn('Edit','rgba(255,255,255,0.08)','rgba(255,255,255,0.3)','#fff');
            editBtn.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                const existingEd = document.getElementById('gvf-userProf-edit-window');
                if (existingEd) existingEd.remove();

                const EW = 680;
                const win = document.createElement('div');
                win.id = 'gvf-userProf-edit-window';
                win.style.cssText = `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);
                    width:${EW}px;max-width:96vw;max-height:90vh;
                    background:rgba(18,18,18,0.98);backdrop-filter:blur(12px);
                    border:2px solid #2a6fdb;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,0.85);
                    color:#eaeaea;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;
                    z-index:2147483647;display:flex;flex-direction:column;padding:20px;gap:12px;
                    user-select:none;pointer-events:auto;overflow-y:auto;`;
                stopEventsOn(win);
                stopClicksOn(win);

                const edHeader = document.createElement('div');
                edHeader.style.cssText = `display:flex;justify-content:space-between;align-items:center;
                    padding-bottom:10px;border-bottom:2px solid #2a6fdb;flex-shrink:0;cursor:move;`;
                const edTitle = document.createElement('div');
                edTitle.textContent = '✏️ Edit — ' + String(userProf.name);
                edTitle.style.cssText = `font-size:17px;font-weight:900;color:#fff;text-shadow:0 0 10px rgba(42,111,219,0.6);`;
                const edClose = document.createElement('button');
                edClose.type = 'button'; edClose.textContent = '✕';
                edClose.style.cssText = `background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);
                    color:#fff;font-size:18px;font-weight:900;width:34px;height:34px;
                    border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;`;
                edClose.addEventListener('click', () => win.remove());
                stopEventsOn(edClose);
                edHeader.appendChild(edTitle); edHeader.appendChild(edClose);
                win.appendChild(edHeader);
                makeFloatingManagerDraggable(win, edHeader, null);

                // Preview canvas — rendered once on open, updated only on Apply Preview
                const epW = EW - 44, epH = Math.round(epW * 9/16);
                const previewC = document.createElement('canvas');
                previewC.width = LW; previewC.height = LH;
                previewC.style.cssText = `display:block;width:${epW}px;height:${epH}px;
                    border-radius:8px;border:1px solid rgba(42,111,219,0.4);flex-shrink:0;`;
                const previewLabel = document.createElement('div');
                previewLabel.style.cssText = `font-size:11px;color:#888;text-align:center;margin-top:-4px;`;
                previewLabel.textContent = 'Preview — click Apply Preview to update';
                win.appendChild(previewC); win.appendChild(previewLabel);

                // Render using rawCanvas (already captured, no new video grab, no global changes)
                const edRenderPreview = (settingsObj) => {
                    try {
                        if (rawCanvas) {
                            renderFrameWithSettings(previewC, rawCanvas, settingsObj);
                            previewLabel.textContent = 'Preview — filter applied ✓';
                        } else {
                            // gradient fallback
                            const offC = document.createElement('canvas'); offC.width=LW; offC.height=LH;
                            const oCtx = offC.getContext('2d',{alpha:false});
                            if (oCtx) {
                                const grad = oCtx.createLinearGradient(0,0,LW,LH);
                                grad.addColorStop(0,'#1a3a5c'); grad.addColorStop(0.5,'#f0c040'); grad.addColorStop(1,'#8040c0');
                                oCtx.fillStyle=grad; oCtx.fillRect(0,0,LW,LH);
                            }
                            renderFrameWithSettings(previewC, offC, settingsObj);
                            previewLabel.textContent = 'Preview — no video, gradient used';
                        }
                    } catch(err) { previewLabel.textContent = 'Preview error: ' + err.message; }
                };

                // Render once on open
                setTimeout(() => edRenderPreview(userProf.settings || {}), 0);

                const textarea = document.createElement('textarea');
                textarea.style.cssText = `width:100%;min-height:240px;resize:vertical;flex-shrink:0;
                    background:rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.18);
                    border-radius:8px;padding:10px 12px;color:#e8e8e8;
                    font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
                    line-height:1.4;outline:none;`;
                stopEventsOn(textarea);
                try {
                    // Normalize display: remove legacy 'enabled', ensure 'baseOtp' is first in settings
                    const dispProf = JSON.parse(JSON.stringify(userProf));
                    if (dispProf.settings && 'enabled' in dispProf.settings) {
                        const v = dispProf.settings.enabled;
                        const { enabled: _e, baseOtp: _b, ...rest } = dispProf.settings;
                        dispProf.settings = { baseOtp: ('baseOtp' in userProf.settings ? userProf.settings.baseOtp : v), ...rest };
                    }
                    textarea.value = JSON.stringify(dispProf, null, 2);
                } catch(_) { textarea.value = '{}'; }
                win.appendChild(textarea);

                const btnRow = document.createElement('div');
                btnRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-shrink:0;';
                const applyPreviewBtn = mkActionBtn('👁 Apply Preview','rgba(255,138,0,0.2)','#ff8a00','#ffd7a6');
                const saveJsonBtn    = mkActionBtn('💾 Save','rgba(42,111,219,0.35)','#2a6fdb','#fff');
                const cancelBtn      = mkActionBtn('Cancel','rgba(255,255,255,0.08)','rgba(255,255,255,0.2)','#ccc');
                const errMsg = document.createElement('div');
                errMsg.style.cssText = 'font-size:11px;color:#ff6b6b;flex:1;';

                const parseAndValidate = () => {
                    let parsed;
                    try {
                        parsed = JSON.parse(textarea.value);
                    } catch(e) {
                        throw new Error('JSON syntax error: ' + e.message);
                    }
                    if (!parsed || typeof parsed !== 'object') throw new Error('JSON must be an object');
                    parsed.id = userProf.id;
                    if (!parsed.name || typeof parsed.name !== 'string' || !parsed.name.trim()) {
                        parsed.name = userProf.name || 'Profile';
                    }
                    // If settings missing, fall back to original profile settings
                    if (!parsed.settings || typeof parsed.settings !== 'object') {
                        parsed.settings = userProf.settings || {};
                    }
                    try {
                        parsed.settings = buildImportedUserProfileSettings(parsed.settings);
                    } catch(e) {
                        throw new Error('Settings merge failed: ' + e.message);
                    }
                    return parsed;
                };

                applyPreviewBtn.addEventListener('click', (ev) => {
                    ev.preventDefault(); ev.stopPropagation();
                    try { errMsg.textContent = ''; edRenderPreview(parseAndValidate().settings); }
                    catch(err) { errMsg.textContent = 'JSON error: ' + err.message; }
                });
                saveJsonBtn.addEventListener('click', (ev) => {
                    ev.preventDefault(); ev.stopPropagation();
                    errMsg.textContent = '';
                    let parsed;
                    try { parsed = parseAndValidate(); } catch(err) { errMsg.textContent = 'Parse error: ' + err.message; return; }
                    try {
                        parsed.updatedAt = Date.now();
                        parsed.createdAt = userProf.createdAt || Date.now();
                        if (!parsed.name || !String(parsed.name).trim()) parsed.name = userProf.name || 'Profile';
                        // Search by id (string compare) — robust against array replacement
                        const profileId = String(userProf.id || '');
                        let idx = userProfiles.findIndex(p => p && String(p.id) === profileId);
                        if (idx < 0) {
                            // Fallback: search by name
                            idx = userProfiles.findIndex(p => p && String(p.name) === String(userProf.name));
                        }
                        if (idx >= 0) {
                            userProfiles[idx] = parsed;
                        } else {
                            // Profile not found — add it
                            userProfiles.push(parsed);
                        }
                        saveUserProfiles();
                        win.remove();
                        updateProfileList();
                        const ai = document.getElementById('gvf-active-profile-info');
                        if (ai) setActiveProfileInfo(ai, activeUserProfile?.name);
                    } catch(err) { errMsg.textContent = 'Save error: ' + err.message; }
                });
                cancelBtn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); win.remove(); });
                btnRow.appendChild(applyPreviewBtn); btnRow.appendChild(saveJsonBtn);
                btnRow.appendChild(cancelBtn); btnRow.appendChild(errMsg);
                win.appendChild(btnRow);
                (document.body || document.documentElement).appendChild(win);
            });
            actions.appendChild(editBtn);

            if (userProf.id !== 'default') {
                const deleteBtn = mkActionBtn('✕ Delete','rgba(255,68,68,0.2)','#ff4444','#ff8888');
                deleteBtn.addEventListener('mouseenter', () => { deleteBtn.style.background='rgba(255,68,68,0.4)'; deleteBtn.style.color='#fff'; });
                deleteBtn.addEventListener('mouseleave', () => { deleteBtn.style.background='rgba(255,68,68,0.2)'; deleteBtn.style.color='#ff8888'; });
                deleteBtn.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    if (confirm(`Really delete userProf "${userProf.name}"?`)) {
                        deleteUserProfile(userProf.id); updateProfileList();
                        const ai = document.getElementById('gvf-active-profile-info');
                        if (ai) setActiveProfileInfo(ai, activeUserProfile?.name);
                    }
                });
                actions.appendChild(deleteBtn);
            }

            item.appendChild(previewWrap); item.appendChild(info); item.appendChild(actions);
            list.appendChild(item);
        });

        // Render previews sequentially — one per setTimeout tick, no re-render after
        const processQueue = (i) => {
            if (i >= renderQueue.length) return;
            const { settings, bigCanvas, thumbCanvas, onDone } = renderQueue[i];
            setTimeout(() => {
                try {
                    renderProfilePreview(settings, bigCanvas);
                    onDone();
                    const tCtx = thumbCanvas.getContext('2d', { alpha: false });
                    if (tCtx) {
                        tCtx.imageSmoothingEnabled = true;
                        try { tCtx.imageSmoothingQuality = 'high'; } catch(_) {}
                        tCtx.drawImage(bigCanvas, 0, 0, PW, PH);
                    }
                } catch(_) {}
                processQueue(i + 1);
            }, 0);
        };
        processQueue(0);
    }

    function toggleConfigMenu() {
        log('toggleConfigMenu called, currently:', configMenuVisible);

        configMenuVisible = !configMenuVisible;
        const menu = document.getElementById(CONFIG_MENU_ID);

        if (!menu) {
            log('Menu does not exist, creating new one...');
            const newMenu = createConfigMenu();
            if (configMenuVisible) {
                setTimeout(() => {
                    updateProfileList();
                    newMenu.style.display = 'flex';
                }, 10);
            }
            return;
        }

        if (configMenuVisible) {
            log('Showing menu');
            updateProfileList();
            menu.style.display = 'flex';
        } else {
            log('Hiding menu');
            menu.style.display = 'none';
        }
    }

    // LUT Config Menu (LUT Profile Manager)
    // -------------------------
    let lutConfigMenuVisible = false;


    /**
     * Captures one shared raw ImageData at 320x180 from the current video frame
     * (or gradient fallback). Used as the base for all LUT previews this session.
     */
    function captureLutPreviewFrame() {
        const W = 1280, H = 720;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true });
        if (!ctx) return null;
        let drew = false;
        const video = getHudPrimaryVideo();
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
            try {
                ctx.drawImage(video, 0, 0, W, H);
                ctx.getImageData(0, 0, 1, 1);
                drew = true;
            } catch(_) {}
        }
        if (!drew) {
            const grad = ctx.createLinearGradient(0, 0, W, H);
            grad.addColorStop(0, '#1a3a5c'); grad.addColorStop(0.25, '#c85032');
            grad.addColorStop(0.5, '#f0c040'); grad.addColorStop(0.75, '#3ab56a');
            grad.addColorStop(1, '#8040c0');
            ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
        }
        try { return ctx.getImageData(0, 0, W, H); } catch(_) { return null; }
    }

    /**
     * Applies LUT to ImageData in async chunks to avoid blocking the main thread.
     * Calls onDone() when finished.
     */
    function applyLut4x5Async(imageData, matrix4x5, onDone) {
        const d = imageData.data;
        const m = matrix4x5.map(Number);
        const m0=m[0],m1=m[1],m2=m[2],m4=m[4]*255;
        const m5=m[5],m6=m[6],m7=m[7],m9=m[9]*255;
        const m10=m[10],m11=m[11],m12=m[12],m14=m[14]*255;
        const total = d.length;
        const CHUNK = 1280 * 60 * 4; // 60 rows per chunk
        let offset = 0;
        function processChunk() {
            const end = Math.min(offset + CHUNK, total);
            for (let i = offset; i < end; i += 4) {
                const r=d[i], g=d[i+1], b=d[i+2];
                d[i]   = m0*r+m1*g+m2*b+m4   < 0 ? 0 : m0*r+m1*g+m2*b+m4   > 255 ? 255 : m0*r+m1*g+m2*b+m4;
                d[i+1] = m5*r+m6*g+m7*b+m9   < 0 ? 0 : m5*r+m6*g+m7*b+m9   > 255 ? 255 : m5*r+m6*g+m7*b+m9;
                d[i+2] = m10*r+m11*g+m12*b+m14 < 0 ? 0 : m10*r+m11*g+m12*b+m14 > 255 ? 255 : m10*r+m11*g+m12*b+m14;
            }
            offset = end;
            if (offset < total) {
                setTimeout(processChunk, 0);
            } else {
                onDone(imageData);
            }
        }
        setTimeout(processChunk, 0);
    }

    // -------------------------
    // Colormind API Integration
    // -------------------------

    /**
     * Samples 5 pixels from a 320x180 canvas (spread across the frame)
     * and returns them as [[r,g,b], ...] suitable for the Colormind API input.
     */
    function sampleFramePixels(imageData, w, h) {
        const positions = [
            [Math.floor(w * 0.15), Math.floor(h * 0.15)],
            [Math.floor(w * 0.85), Math.floor(h * 0.15)],
            [Math.floor(w * 0.50), Math.floor(h * 0.50)],
            [Math.floor(w * 0.15), Math.floor(h * 0.85)],
            [Math.floor(w * 0.85), Math.floor(h * 0.85)],
        ];
        return positions.map(([px, py]) => {
            const idx = (py * w + px) * 4;
            return [imageData.data[idx], imageData.data[idx + 1], imageData.data[idx + 2]];
        });
    }

    /**
     * Fetches a harmonious 5-color palette from Colormind API.
     * inputColors: array of up to 5 [r,g,b] values (use "N" for slots to fill).
     * Returns Promise<[[r,g,b], ...]> with 5 entries.
     */
    function fetchColormindPalette(inputColors) {
        const input = (inputColors || []).map(c => (Array.isArray(c) ? c : 'N')).slice(0, 5);
        while (input.length < 5) input.push('N');
        const body = JSON.stringify({ model: 'default', input });
        const once = (url) => new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'POST',
                url,
                headers: { 'Content-Type': 'application/json' },
                data: body,
                onload: (resp) => {
                    try {
                        const data = JSON.parse(resp.responseText);
                        if (data && data.result) resolve(data.result);
                        else reject(new Error('No result in response'));
                    } catch (e) { reject(e); }
                },
                onerror: () => reject(new Error('GM_xmlhttpRequest failed')),
                ontimeout: () => reject(new Error('Request timed out')),
                timeout: 10000,
            });
        });
        // Prefer HTTPS; the public Colormind API historically only answered on plain HTTP,
        // so fall back to it (only non-sensitive palette data is sent).
        return once('https://colormind.io/api/').catch(() => once('http://colormind.io/api/'));
    }

    /**
     * Derives a 4x5 feColorMatrix (20 floats) from a 5-color Colormind palette.
     * Maps the palette's average tint/saturation bias onto the LUT channels.
     * The result is a subtle color-grade that shifts the video toward the palette mood.
     */
    function paletteToLutMatrix(palette) {
        // palette: [[r,g,b]x5] in 0-255
        //
        // Cross-channel 4x5 feColorMatrix — each row sums to 1, offset = 0.
        // Guarantees: black→black, white→white, any neutral (R=G=B)→unchanged.
        // Tint = off-diagonal channel redistribution based on palette chroma.
        //
        // Weighting: each palette color is weighted by its chroma magnitude
        // (sqrt of squared deviations from luminance) so that more saturated
        // palette entries dominate over near-neutral ones. A small floor (0.02)
        // ensures even low-saturation palettes contribute something.

        const norm = palette.map(([r, g, b]) => [r / 255, g / 255, b / 255]);

        let wSumR = 0, wSumG = 0, wSumB = 0, wTotal = 0;
        norm.forEach(([r, g, b]) => {
            const l = r * 0.299 + g * 0.587 + b * 0.114;
            const dr = r - l, dg = g - l, db = b - l;
            // Weight by chroma magnitude — saturated colors drive the grade more
            const w = Math.sqrt(dr * dr + dg * dg + db * db) + 0.02;
            wSumR += dr * w;
            wSumG += dg * w;
            wSumB += db * w;
            wTotal += w;
        });

        const dr = wSumR / wTotal;
        const dg = wSumG / wTotal;
        const db = wSumB / wTotal;

        // Tint strength — high enough to be visible even on subtle palettes
        const T = 0.70;

        // Cross-channel rows, each summing to 1, offset = 0
        const rr = 1.0 + dr * T * 2;  const rg = -dr * T;           const rb = -dr * T;
        const gr = -dg * T;            const gg = 1.0 + dg * T * 2;  const gb = -dg * T;
        const br = -db * T;            const bg = -db * T;            const bb = 1.0 + db * T * 2;

        // Row-major 4x5 feColorMatrix
        return [
            rr, rg, rb, 0, 0,
            gr, gg, gb, 0, 0,
            br, bg, bb, 0, 0,
             0,  0,  0, 1, 0,
        ];
    }



    function buildCubeFromColormindGlslEntry(entry) {
        if (!entry || !entry.uniforms) throw new Error('No Colormind Auto Grade uniforms found.');

        const u = entry.uniforms;
        const rr = Number(u.u_cm_rr ?? 1.0);
        const rg = Number(u.u_cm_rg ?? 0.0);
        const rb = Number(u.u_cm_rb ?? 0.0);
        const gr = Number(u.u_cm_gr ?? 0.0);
        const gg = Number(u.u_cm_gg ?? 1.0);
        const gb = Number(u.u_cm_gb ?? 0.0);
        const br = Number(u.u_cm_br ?? 0.0);
        const bg = Number(u.u_cm_bg ?? 0.0);
        const bb = Number(u.u_cm_bb ?? 1.0);
        const lift = Number(u.u_lift ?? 0.0);
        const gamma = Math.max(0.01, Number(u.u_gamma ?? 1.0));
        const sat = Number(u.u_sat ?? 1.0);
        const strength = (typeof _getStrength === 'function') ? Number(_getStrength() || 0) : 1.0;
        const size = 32;
        const lines = [];

        lines.push('TITLE "GVF Colormind Auto Grade"');
        lines.push('# Exported from GLSL uniforms used by Colormind Auto Grade');
        lines.push('# u_strength ' + strength.toFixed(6));
        lines.push('# u_cm_rr ' + rr.toFixed(9));
        lines.push('# u_cm_rg ' + rg.toFixed(9));
        lines.push('# u_cm_rb ' + rb.toFixed(9));
        lines.push('# u_cm_gr ' + gr.toFixed(9));
        lines.push('# u_cm_gg ' + gg.toFixed(9));
        lines.push('# u_cm_gb ' + gb.toFixed(9));
        lines.push('# u_cm_br ' + br.toFixed(9));
        lines.push('# u_cm_bg ' + bg.toFixed(9));
        lines.push('# u_cm_bb ' + bb.toFixed(9));
        lines.push('# u_lift ' + lift.toFixed(9));
        lines.push('# u_gamma ' + gamma.toFixed(9));
        lines.push('# u_sat ' + sat.toFixed(9));
        lines.push('LUT_3D_SIZE ' + size);
        lines.push('DOMAIN_MIN 0.0 0.0 0.0');
        lines.push('DOMAIN_MAX 1.0 1.0 1.0');

        const clamp01 = v => Math.min(1, Math.max(0, v));

        for (let b = 0; b < size; b++) {
            for (let g = 0; g < size; g++) {
                for (let r = 0; r < size; r++) {
                    let cr = r / (size - 1);
                    let cg = g / (size - 1);
                    let cb = b / (size - 1);

                    const mr = rr * cr + rg * cg + rb * cb;
                    const mg = gr * cr + gg * cg + gb * cb;
                    const mb = br * cr + bg * cg + bb * cb;

                    cr = cr + (mr - cr) * strength;
                    cg = cg + (mg - cg) * strength;
                    cb = cb + (mb - cb) * strength;

                    cr += lift;
                    cg += lift;
                    cb += lift;

                    cr = Math.pow(Math.max(cr, 0.0), 1.0 / gamma);
                    cg = Math.pow(Math.max(cg, 0.0), 1.0 / gamma);
                    cb = Math.pow(Math.max(cb, 0.0), 1.0 / gamma);

                    const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
                    cr = lum + (cr - lum) * sat;
                    cg = lum + (cg - lum) * sat;
                    cb = lum + (cb - lum) * sat;

                    lines.push(
                        clamp01(cr).toFixed(6) + ' ' +
                        clamp01(cg).toFixed(6) + ' ' +
                        clamp01(cb).toFixed(6)
                    );
                }
            }
        }

        return lines.join('\n');
    }

    function exportColormindGlslPaletteAsCubeZip(entry) {
        try {
            if (!entry) {
                alert('No Colormind GLSL palette entry found.');
                return;
            }
            if (!entry.uniforms) entry.uniforms = {};

            ensureJsZipLoaded().then(JSZipCtor => {
                const cube = buildCubeFromColormindGlslEntry(entry, 32);
                const zip = new JSZipCtor();

                // IMPORTANT: Palette export must contain ONLY the .cube file.
                zip.file('gvf_colormind_auto_grade.cube', cube);

                return zip.generateAsync({ type: 'blob' });
            }).then(blob => {
                const url = URL.createObjectURL(blob);
                const fileName = 'gvf_colormind_auto_grade_cube.zip';

                if (typeof GM_download === 'function') {
                    GM_download({
                        url,
                        name: fileName,
                        saveAs: true,
                        onload: () => setTimeout(() => URL.revokeObjectURL(url), 3000),
                        onerror: () => {
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = fileName;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            setTimeout(() => URL.revokeObjectURL(url), 3000);
                        }
                    });
                } else {
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 3000);
                }
            }).catch(err => {
                console.error('[GVF] Palette export failed:', err);
                alert('Export failed: ' + (err && err.message ? err.message : String(err)));
            });
        } catch (e) {
            console.error('[GVF] Palette export failed:', e);
            alert('Export failed: ' + (e && e.message ? e.message : String(e)));
        }
    }

    /**
     * Renders a Colormind palette as a horizontal strip of 5 color swatches
     * into a given container element.
     */
    function renderColormindSwatches(container, palette, onApply) {
        while (container.firstChild) container.removeChild(container.firstChild);

        const strip = document.createElement('div');
        strip.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;';

        palette.forEach(([r, g, b]) => {
            const sw = document.createElement('div');
            const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
            sw.title = hex;
            sw.style.cssText = `
                width:36px;height:36px;border-radius:8px;
                background:${hex};
                border:2px solid rgba(255,255,255,0.2);
                cursor:default;
                box-shadow:0 2px 8px rgba(0,0,0,0.5);
                flex-shrink:0;
            `;
            strip.appendChild(sw);
        });

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.textContent = '✚ Add to LUT';
        applyBtn.style.cssText = `
            cursor:pointer;padding:6px 12px;border-radius:8px;
            border:1px solid rgba(255,138,0,0.5);
            background:rgba(255,138,0,0.18);color:#ffcc88;
            font-weight:900;font-size:12px;flex-shrink:0;
        `;

        // Inline name-input row (hidden until applyBtn is clicked)
        const nameRow = document.createElement('div');
        nameRow.style.cssText = 'display:none;align-items:center;gap:6px;margin-top:6px;width:100%;';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.placeholder = 'LUT name\u2026';
        nameInput.value = 'Colormind ' + Math.floor(Math.random() * 90000 + 10000);
        nameInput.style.cssText = `
            flex:1;min-width:0;padding:5px 8px;border-radius:7px;font-size:12px;
            background:rgba(0,0,0,0.5);border:1px solid rgba(180,180,255,0.25);
            color:#ccccff;outline:none;box-sizing:border-box;
        `;

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.textContent = '\u2714 Save';
        confirmBtn.style.cssText = `
            cursor:pointer;padding:5px 10px;border-radius:7px;
            border:1px solid rgba(100,255,100,0.4);
            background:rgba(100,255,100,0.15);color:#aaffaa;
            font-weight:900;font-size:12px;flex-shrink:0;
        `;

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = '\u2716';
        cancelBtn.style.cssText = `
            cursor:pointer;padding:5px 8px;border-radius:7px;
            border:1px solid rgba(255,80,80,0.4);
            background:rgba(255,80,80,0.12);color:#ff9999;
            font-weight:900;font-size:12px;flex-shrink:0;
        `;

        nameRow.appendChild(nameInput);
        nameRow.appendChild(confirmBtn);
        nameRow.appendChild(cancelBtn);

        applyBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            applyBtn.style.display = 'none';
            nameRow.style.display = 'flex';
            nameInput.select();
        });

        confirmBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const label = nameInput.value.trim() || ('Colormind ' + Math.floor(Math.random() * 90000 + 10000));
            nameRow.style.display = 'none';
            applyBtn.style.display = '';
            onApply(palette, label);
        });

        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            nameRow.style.display = 'none';
            applyBtn.style.display = '';
        });

        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); confirmBtn.click(); }
            if (e.key === 'Escape') { e.preventDefault(); cancelBtn.click(); }
        });

        stopEventsOn(applyBtn);
        stopEventsOn(nameRow);
        strip.appendChild(applyBtn);

        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'display:flex;flex-direction:column;width:100%;';
        wrapper.appendChild(strip);
        wrapper.appendChild(nameRow);
        container.appendChild(wrapper);
    }

    function createLutConfigMenu() {
        let existingMenu = document.getElementById(LUT_CONFIG_MENU_ID);
        if (existingMenu) existingMenu.remove();

        const menu = document.createElement('div');
        menu.id = LUT_CONFIG_MENU_ID;
        menu.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 820px;
            max-width: 98vw;
            max-height: 88vh;
            background: rgba(20, 20, 20, 0.98);
            backdrop-filter: blur(10px);
            border: 2px solid #ff8a00;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255,255,255,0.1) inset;
            color: #eaeaea;
            font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
            z-index: 2147483647;
            display: none;
            flex-direction: column;
            padding: 20px;
            user-select: none;
            pointer-events: auto;
        `;
        stopEventsOn(menu);
        stopClicksOn(menu);

        const header = document.createElement('div');
        header.style.cssText = `
            display:flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
            padding-bottom: 10px;
            border-bottom: 2px solid #ff8a00;
        `;

        const title = document.createElement('div');
        title.textContent = '🎨 LUT Profile Manager';
        title.style.cssText = `
            font-size: 20px;
            font-weight: 900;
            color: #fff;
            text-shadow: 0 0 10px rgba(255,138,0,0.55);
        `;

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            border: none;
            color: #fff;
            font-size: 20px;
            cursor: pointer;
            width: 36px;
            height: 36px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s;
            border: 1px solid rgba(255,255,255,0.2);
        `;
        closeBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            toggleLutConfigMenu();
        });
        stopEventsOn(closeBtn);

        header.appendChild(title);
        header.appendChild(closeBtn);
        menu.appendChild(header);

        makeFloatingManagerDraggable(menu, header, K.LUT_PROFILE_MANAGER_POS);

        const activeInfo = document.createElement('div');
        activeInfo.id = 'gvf-active-lut-profile-info';
        activeInfo.style.cssText = `
            background: rgba(255, 138, 0, 0.18);
            border: 1px solid rgba(255, 138, 0, 0.65);
            border-radius: 8px;
            padding: 10px;
            margin-bottom: 12px;
            font-size: 13px;
            display:flex;
            align-items:center;
            gap:8px;
        `;

        const setActiveLutInfoLocal = () => {
            while (activeInfo.firstChild) activeInfo.removeChild(activeInfo.firstChild);
            activeInfo.append('🟠 Active LUT: ');
            const strong = document.createElement('strong');
            strong.textContent = (activeLutProfileKey && activeLutProfileKey !== 'none') ? lutParseKey(activeLutProfileKey).name : 'None';
            activeInfo.appendChild(strong);
        };
        _gvfActiveLutInfoUpdater = setActiveLutInfoLocal;
        setActiveLutInfo();
        menu.appendChild(activeInfo);

        // Group controls (for better overview)
        const groupCtlRow = document.createElement('div');
        groupCtlRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;';

        const groupLabel = document.createElement('div');
        groupLabel.textContent = 'Group';
        groupLabel.style.cssText = 'font-size:12px;font-weight:900;opacity:0.85;min-width:52px;';

        const groupFilter = document.createElement('select');
        groupFilter.id = 'gvf-lut-group-filter';
        groupFilter.style.cssText = `
            flex: 1;
            min-width: 160px;
            background: rgba(30,30,30,0.9);
            color: #eaeaea;
            border: 1px solid rgba(255,255,255,0.2);
            border-radius: 8px;
            padding: 6px 8px;
            font-size: 12px;
            font-weight: 900;
            cursor: pointer;
        `;
        stopEventsOn(groupFilter);

        const mkSmallBtn = (text, bg, fg) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.style.cssText = `
                cursor:pointer;
                padding: 8px 10px;border-radius: 10px;
                border: 1px solid rgba(255,255,255,0.14);
                background: ${bg};
                color: ${fg};
                font-weight: 900;
                font-size: 12px;
            `;
            stopEventsOn(b);
            return b;
        };

        const addGroupBtn = mkSmallBtn('Add Group', 'rgba(255, 255, 255, 0.10)', '#ffffff');
        const renameGroupBtn = mkSmallBtn('Rename', 'rgba(255, 255, 255, 0.10)', '#ffffff');
        const deleteGroupBtn = mkSmallBtn('Delete', 'rgba(255, 68, 68, 0.20)', '#ffd0d0');

        const getAllGroupNames = () => {
            const set = new Set();
            // explicit groups (supports empty groups)
            for (const g0 of (Array.isArray(lutGroups) ? lutGroups : [])) {
                const g = String(g0 || '').trim();
                if (g) set.add(g);
            }
            // groups referenced by profiles
            for (const p of (Array.isArray(lutProfiles) ? lutProfiles : [])) {
                const g = (p && p.group) ? String(p.group).trim() : '';
                if (g) set.add(g);
            }
            return Array.from(set).sort((a, b) => a.localeCompare(b));
        };

        const rebuildGroupFilter = () => {
            while (groupFilter.firstChild) groupFilter.removeChild(groupFilter.firstChild);

            const optAll = document.createElement('option');
            optAll.value = '__all__';
            optAll.textContent = 'All groups';
            groupFilter.appendChild(optAll);

            // My Favorites pseudo-group
            const optFav = document.createElement('option');
            optFav.value = '__favorites__';
            optFav.textContent = '⭐ My Favorites';
            groupFilter.appendChild(optFav);

            const names = getAllGroupNames();
            for (const g of names) {
                const o = document.createElement('option');
                o.value = g;
                o.textContent = g;
                groupFilter.appendChild(o);
            }

            const optUng = document.createElement('option');
            optUng.value = '__ungrouped__';
            optUng.textContent = 'Ungrouped';
            groupFilter.appendChild(optUng);

            // keep selection if still exists
            const cur = String(groupFilter.dataset.gvfValue || '__all__');
            const canKeep = Array.from(groupFilter.options).some(o => String(o.value) === cur);
            groupFilter.value = canKeep ? cur : '__all__';
            groupFilter.dataset.gvfValue = groupFilter.value;
        };

        // will be extended later (also updates the per-profile group selector)
        let _rebuildLutGroupUis = () => { rebuildGroupFilter(); };

        groupFilter.addEventListener('change', () => {
            groupFilter.dataset.gvfValue = String(groupFilter.value || '__all__');
            updateLutProfileList();
        });

        addGroupBtn.addEventListener('click', () => {
            const n = prompt('New group name:');
            if (!n) return;
            const g = String(n).trim();
            if (!g) return;

            if (!Array.isArray(lutGroups)) lutGroups = [];
            if (!lutGroups.some(x => String(x).trim() === g)) {
                lutGroups.push(g);
                saveLutGroups();
            }

            groupFilter.dataset.gvfValue = g;
            _rebuildLutGroupUis();
            groupFilter.value = g;
            updateLutProfileList();

            log('LUT group created:', g);
        });

        renameGroupBtn.addEventListener('click', () => {
            const cur = String(groupFilter.value || '__all__');
            if (cur === '__all__' || cur === '__ungrouped__') {
                alert('Select a concrete group first.');
                return;
            }
            const n = prompt(`Rename group "${cur}" to:`, cur);
            if (!n) return;
            const next = String(n).trim();
            if (!next || next === cur) return;

            for (const p of (Array.isArray(lutProfiles) ? lutProfiles : [])) {
                if (p && String(p.group || '').trim() === cur) p.group = next;
            }

            // rename in explicit group list
            if (!Array.isArray(lutGroups)) lutGroups = [];
            lutGroups = lutGroups.map(x => (String(x || '').trim() === cur ? next : String(x || '').trim())).filter(Boolean);
            saveLutGroups();

            saveLutProfiles();

            groupFilter.dataset.gvfValue = next;
            _rebuildLutGroupUis();
            groupFilter.value = next;

            try { if (typeof refreshLutDropdownFn === 'function') refreshLutDropdownFn(); } catch (_) { }

            updateLutProfileList();
            log('LUT group renamed:', cur, '->', next);
        });

        deleteGroupBtn.addEventListener('click', () => {
            const cur = String(groupFilter.value || '__all__');
            if (cur === '__all__') { alert('Select a concrete group first.'); return; }
            if (cur === '__ungrouped__') { alert('Ungrouped cannot be deleted.'); return; }

            const ok = confirm(`Delete group "${cur}"? (Profiles will become ungrouped)`);
            if (!ok) return;

            for (const p of (Array.isArray(lutProfiles) ? lutProfiles : [])) {
                if (p && String(p.group || '').trim() === cur) delete p.group;
            }

            // remove from explicit group list
            if (!Array.isArray(lutGroups)) lutGroups = [];
            lutGroups = lutGroups.filter(x => String(x || '').trim() !== cur);
            saveLutGroups();

            saveLutProfiles();

            groupFilter.dataset.gvfValue = '__all__';
            _rebuildLutGroupUis();
            groupFilter.value = '__all__';

            try { if (typeof refreshLutDropdownFn === 'function') refreshLutDropdownFn(); } catch (_) { }

            updateLutProfileList();
            log('LUT group deleted:', cur);
        });

        groupCtlRow.appendChild(groupLabel);
        groupCtlRow.appendChild(groupFilter);
        groupCtlRow.appendChild(addGroupBtn);
        groupCtlRow.appendChild(renameGroupBtn);
        groupCtlRow.appendChild(deleteGroupBtn);

        menu.appendChild(groupCtlRow);
        try { _rebuildLutGroupUis(); } catch (_) { }

        // --- Colormind API panel ---
        const colormindRow = document.createElement('div');
        colormindRow.style.cssText = `
            background:rgba(255,138,0,0.07);
            border:1px solid rgba(255,138,0,0.3);
            border-radius:10px;
            padding:10px 12px;
            margin-bottom:12px;
            display:flex;
            flex-direction:column;
            gap:8px;
        `;

        const cmTopRow = document.createElement('div');
        cmTopRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;';

        const cmLabel = document.createElement('div');
        cmLabel.textContent = '🌈 Colormind';
        cmLabel.style.cssText = 'font-size:13px;font-weight:900;color:#ffcc88;min-width:100px;';

        const cmGenBtn = document.createElement('button');
        cmGenBtn.type = 'button';
        cmGenBtn.textContent = '⚡ Generate from Frame';
        cmGenBtn.style.cssText = `
            cursor:pointer;padding:6px 12px;border-radius:8px;
            border:1px solid rgba(255,138,0,0.5);
            background:rgba(255,138,0,0.18);color:#ffcc88;
            font-weight:900;font-size:12px;
        `;
        stopEventsOn(cmGenBtn);

        const cmExportBtn = document.createElement('button');
        cmExportBtn.type = 'button';
        cmExportBtn.textContent = '📦 Export Palette';
        cmExportBtn.style.cssText = `
            cursor:pointer;padding:6px 12px;border-radius:8px;
            border:1px solid rgba(120,190,255,0.55);
            background:rgba(80,150,255,0.18);color:#b9ddff;
            font-weight:900;font-size:12px;
        `;
        stopEventsOn(cmExportBtn);

        const cmRandomBtn = document.createElement('button');
        cmRandomBtn.type = 'button';
        cmRandomBtn.textContent = '🎲 Random Palette';
        cmRandomBtn.style.cssText = `
            cursor:pointer;padding:6px 12px;border-radius:8px;
            border:1px solid rgba(255,255,255,0.15);
            background:rgba(255,255,255,0.07);color:#eaeaea;
            font-weight:900;font-size:12px;
        `;
        stopEventsOn(cmRandomBtn);

        const cmStatus = document.createElement('div');
        cmStatus.style.cssText = 'font-size:11px;color:#aaa;flex:1;text-align:right;';
        cmStatus.textContent = 'Generate a palette from the current video frame.';

        cmTopRow.appendChild(cmLabel);
        cmTopRow.appendChild(cmGenBtn);
        cmTopRow.appendChild(cmExportBtn);
        cmTopRow.appendChild(cmRandomBtn);
        cmTopRow.appendChild(cmStatus);

        const cmSwatchArea = document.createElement('div');
        cmSwatchArea.id = 'gvf-colormind-swatches';
        cmSwatchArea.style.cssText = 'min-height:0;';

        colormindRow.appendChild(cmTopRow);
        colormindRow.appendChild(cmSwatchArea);
        menu.appendChild(colormindRow);

        const cmDoFetch = (inputColors) => {
            cmStatus.textContent = '⏳ Fetching palette…';
            cmGenBtn.disabled = true;
            cmExportBtn.disabled = true;
            cmRandomBtn.disabled = true;
            fetchColormindPalette(inputColors)
                .then(palette => {
                    cmStatus.textContent = '✅ Palette ready';
                    cmGenBtn.disabled = false;
                    cmExportBtn.disabled = false;
                    cmRandomBtn.disabled = false;

                    // Immediately push palette matrix to GLSL shader entry (live preview)
                    try {
                        const _previewMatrix = paletteToLutMatrix(palette);
                        window.__gvfColormindMatrix4x5 = _previewMatrix;
                        const _cmLiveEntry = customSvgCodes.find(e =>
                            e && e.type === 'webgl' && e.label === 'Colormind Auto Grade'
                        );
                        if (_cmLiveEntry) {
                            if (!_cmLiveEntry.uniforms) _cmLiveEntry.uniforms = {};
                            _cmLiveEntry.colormindPalette = palette;
                            _cmLiveEntry.uniforms.u_cm_rr = _previewMatrix[0];
                            _cmLiveEntry.uniforms.u_cm_rg = _previewMatrix[1];
                            _cmLiveEntry.uniforms.u_cm_rb = _previewMatrix[2];
                            _cmLiveEntry.uniforms.u_cm_gr = _previewMatrix[5];
                            _cmLiveEntry.uniforms.u_cm_gg = _previewMatrix[6];
                            _cmLiveEntry.uniforms.u_cm_gb = _previewMatrix[7];
                            _cmLiveEntry.uniforms.u_cm_br = _previewMatrix[10];
                            _cmLiveEntry.uniforms.u_cm_bg = _previewMatrix[11];
                            _cmLiveEntry.uniforms.u_cm_bb = _previewMatrix[12];
                            updateCustomWebglOverlays();
                        }
                    } catch (_) {}

                    renderColormindSwatches(cmSwatchArea, palette, (pal, customName) => {
                        const matrix4x5 = paletteToLutMatrix(pal);
                        const hex = pal.map(([r, g, b]) =>
                            '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
                        );
                        const name = customName || ('Colormind ' + Math.floor(Math.random() * 90000 + 10000));
                        const now = Date.now();
                        const newProfile = {
                            name,
                            group: 'Colormind',
                            matrix4x5,
                            createdAt: now,
                            updatedAt: now,
                        };
                        lutProfiles.push(newProfile);
                        saveLutProfiles();
                        updateLutProfileList();
                        cmStatus.textContent = '✚ Added: ' + name;

                        // Push matrix into any active GLSL entry named "Colormind Auto Grade"
                        // so the shader receives the palette gains on the next frame without reload.
                        // matrix4x5 row-major: [rr,rg,rb,0,0, gr,gg,gb,0,0, br,bg,bb,0,0, ...]
                        window.__gvfColormindMatrix4x5 = matrix4x5;
                        try {
                            const _cmEntry = customSvgCodes.find(e =>
                                e && e.type === 'webgl' && e.label === 'Colormind Auto Grade'
                            );
                            if (_cmEntry) {
                                if (!_cmEntry.uniforms) _cmEntry.uniforms = {};
                                _cmEntry.colormindPalette = pal;
                                _cmEntry.uniforms.u_cm_rr = matrix4x5[0];
                                _cmEntry.uniforms.u_cm_rg = matrix4x5[1];
                                _cmEntry.uniforms.u_cm_rb = matrix4x5[2];
                                _cmEntry.uniforms.u_cm_gr = matrix4x5[5];
                                _cmEntry.uniforms.u_cm_gg = matrix4x5[6];
                                _cmEntry.uniforms.u_cm_gb = matrix4x5[7];
                                _cmEntry.uniforms.u_cm_br = matrix4x5[10];
                                _cmEntry.uniforms.u_cm_bg = matrix4x5[11];
                                _cmEntry.uniforms.u_cm_bb = matrix4x5[12];
                                updateCustomWebglOverlays();
                                log('[GVF Colormind] Matrix pushed to GLSL entry:', _cmEntry.label);
                            }
                        } catch (_) {}
                    });
                })
                .catch(err => {
                    cmStatus.textContent = '❌ Error: ' + (err && err.message ? err.message : 'Network failed');
                    cmGenBtn.disabled = false;
                    cmExportBtn.disabled = false;
                    cmRandomBtn.disabled = false;
                });
        };

        cmGenBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            let inputColors = null;
            try {
                const frameData = captureLutPreviewFrame();
                if (frameData) {
                    inputColors = sampleFramePixels(frameData, 1280, 720);
                }
            } catch (_) { }
            cmDoFetch(inputColors);
        });

        cmExportBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();

            const cmEntry = customSvgCodes.find(x =>
                x &&
                x.type === 'webgl' &&
                x.label === 'Colormind Auto Grade'
            );

            if (!cmEntry) {
                alert('Colormind Auto Grade GLSL entry not found.');
                return;
            }

            if (!cmEntry.uniforms) cmEntry.uniforms = {};

            // Fallback: if the UI has the current Colormind matrix but uniforms were not saved yet,
            // push that exact matrix into the GLSL entry before exporting.
            if (
                cmEntry.uniforms.u_cm_rr === undefined &&
                Array.isArray(window.__gvfColormindMatrix4x5)
            ) {
                const m = window.__gvfColormindMatrix4x5;
                cmEntry.uniforms.u_cm_rr = m[0];
                cmEntry.uniforms.u_cm_rg = m[1];
                cmEntry.uniforms.u_cm_rb = m[2];
                cmEntry.uniforms.u_cm_gr = m[5];
                cmEntry.uniforms.u_cm_gg = m[6];
                cmEntry.uniforms.u_cm_gb = m[7];
                cmEntry.uniforms.u_cm_br = m[10];
                cmEntry.uniforms.u_cm_bg = m[11];
                cmEntry.uniforms.u_cm_bb = m[12];
            }

            exportColormindGlslPaletteAsCubeZip(cmEntry);
        });

        cmRandomBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            cmDoFetch(null);
        });
        // --- end Colormind panel ---

        const ctlRow = document.createElement('div');
        ctlRow.style.cssText = `display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;`;

        const mkCtlBtn = (text) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.style.cssText = `
                cursor:pointer;
                padding: 8px 10px;border-radius: 10px;
                border: 1px solid rgba(255, 138, 0, 0.55);
                background: rgba(255, 138, 0, 0.18);
                color: #ffd7a6;
                font-weight: 900;
                font-size: 12px;
            `;
            stopEventsOn(b);
            return b;
        };

        const exportBtn = mkCtlBtn('Export ZIP');
        const importBtn = mkCtlBtn('Import ZIP');

        const importInput = document.createElement('input');
        importInput.type = 'file';
        importInput.accept = '.zip,.json,application/zip,application/json';
        importInput.style.display = 'none';

        importBtn.addEventListener('click', () => importInput.click());


exportBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            try {
                const zipBlob = exportAllLutProfilesAsZip();
                if (!zipBlob) {
                    logW('No LUT profiles to export.');
                    return;
                }

                const zipName = _zipName('gvf_lut_profiles');
                downloadBlob(zipBlob, zipName);

                log('Exported LUT profiles ZIP:', zipName);
            } catch (err) {
                logW('LUT export failed:', err);
                alert('LUT export failed. Check console for details.');
            }
        });
importInput.addEventListener('change', async () => {
            const file = importInput.files && importInput.files[0] ? importInput.files[0] : null;
            importInput.value = '';
            if (!file) return;

            try {
                const res = await importLutProfilesFromZipOrJsonFile(file);
                if (!res || !res.ok) {
                    logW('LUT import failed:', res && res.msg ? res.msg : 'unknown');
                    alert(res && res.msg ? res.msg : 'LUT import failed. Check console for details.');
                    return;
                }

                log(res.msg || 'LUT import ok.');
            } catch (e) {
                logW('LUT import failed:', e);
                alert('LUT import failed. Check console for details.');
            }
        });

        // ── GitHub LUT package dropdown (LUTsProfiles_v*.zip) ────────────────
        const repoPkgSelect = document.createElement('select');
        repoPkgSelect.id = 'gvf-lut-repo-pkg-select';
        repoPkgSelect.title = 'Download a LUT profile package (LUTsProfiles_v*.zip) from the GitHub repository';
        repoPkgSelect.style.cssText = `
            background: rgba(30,30,30,0.9);
            color: #eaeaea;
            border: 1px solid rgba(255,138,0,0.55);
            border-radius: 10px;
            padding: 8px 10px;
            font-weight: 900;
            font-size: 12px;
            cursor: pointer;
        `;
        stopEventsOn(repoPkgSelect);

        const rebuildRepoPkgSelect = (names) => {
            while (repoPkgSelect.firstChild) repoPkgSelect.removeChild(repoPkgSelect.firstChild);
            for (const n of names) {
                const o = document.createElement('option');
                o.value = n;
                o.textContent = String(n).replace(/\.zip$/i, '');
                repoPkgSelect.appendChild(o);
            }
            if (names.length > 0) repoPkgSelect.selectedIndex = 0;
        };

        const retryRepoPkgList = async () => {
            rebuildRepoPkgSelect([]);
            repoPkgSelect.disabled = true;
            try {
                const raw = await listRepoLutZipFiles();
                const names = raw.slice().sort(compareLutZipVersionsDesc);
                rebuildRepoPkgSelect(names);
                repoPkgSelect.disabled = false;
            } catch (err) {
                logW('GitHub LUT package list fetch failed:', err);
                while (repoPkgSelect.firstChild) repoPkgSelect.removeChild(repoPkgSelect.firstChild);
                const o = document.createElement('option');
                o.value = '';
                o.textContent = '⚠ GitHub unavailable – click to retry';
                o.addEventListener('click', () => { retryRepoPkgList(); });
                repoPkgSelect.appendChild(o);
                repoPkgSelect.disabled = false;
            }
        };

        // Load the available packages as soon as the LUT Profile Manager opens.
        retryRepoPkgList();

        const loadExamplesBtn = mkCtlBtn('⬇ Load Examples LUT');
        loadExamplesBtn.title = 'Download and import the selected LUT profile package from the GitHub repository';
        loadExamplesBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const fileName = String(repoPkgSelect.value || '');
            if (!fileName) {
                alert('Keine LUT-Paketversion verfügbar – bitte zuerst die GitHub-Liste neu laden.');
                return;
            }
            loadExamplesBtn.disabled = true;
            loadExamplesBtn.textContent = '⏳ Loading…';
            try {
                const blob = await fetchRepoFileAsBlob(fileName);
                const file = new File([blob], fileName, { type: 'application/zip' });
                const res = await importLutProfilesFromZipOrJsonFile(file, { merge: true });
                if (!res || !res.ok) {
                    alert(res && res.msg ? res.msg : 'LUT import failed. Check console for details.');
                } else {
                    log(res.msg || 'LUT package imported.');
                    try { showValueNotification('LUT Import', res.msg, '#4cff6a'); } catch (_) { }
                }
            } catch (err) {
                logW('Load Examples LUT failed:', err);
                alert('Load Examples LUT failed: ' + (err && err.message ? err.message : err));
            } finally {
                loadExamplesBtn.disabled = false;
                loadExamplesBtn.textContent = '⬇ Load Examples LUT';
            }
        });

        ctlRow.appendChild(exportBtn);
        ctlRow.appendChild(importBtn);
        ctlRow.appendChild(repoPkgSelect);
        ctlRow.appendChild(loadExamplesBtn);
        ctlRow.appendChild(importInput);
        menu.appendChild(ctlRow);

        // ── LUT Search bar ────────────────────────────────────────────────────
        let _lutSearchText = '';

        const lutSearchWrap = document.createElement('div');
        lutSearchWrap.style.cssText = `display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-shrink:0;`;

        const lutSearchInput = document.createElement('input');
        lutSearchInput.type = 'text';
        lutSearchInput.placeholder = '🔍 Search LUT profiles…';
        lutSearchInput.style.cssText = `flex:1;background:rgba(0,0,0,0.5);border:1px solid rgba(255,138,0,0.35);border-radius:8px;padding:6px 10px;color:#fff;font-size:13px;outline:none;box-sizing:border-box;`;
        lutSearchInput.addEventListener('input', () => {
            _lutSearchText = lutSearchInput.value.toLowerCase().trim();
            updateLutProfileListInner();
        });

        const lutSearchClear = document.createElement('button');
        lutSearchClear.type = 'button';
        lutSearchClear.textContent = '✕';
        lutSearchClear.title = 'Clear search';
        lutSearchClear.style.cssText = `padding:5px 10px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.15);border-radius:7px;color:#aaa;font-size:12px;cursor:pointer;flex-shrink:0;`;
        stopEventsOn(lutSearchClear);
        lutSearchClear.addEventListener('click', () => {
            lutSearchInput.value = '';
            _lutSearchText = '';
            updateLutProfileListInner();
        });

        lutSearchWrap.appendChild(lutSearchInput);
        lutSearchWrap.appendChild(lutSearchClear);
        menu.appendChild(lutSearchWrap);

        const listContainer = document.createElement('div');
        listContainer.style.cssText = `
            flex: 1;
            overflow-y: auto;
            margin-bottom: 14px;
            max-height: 320px;
            background: rgba(0,0,0,0.3);
            border-radius: 8px;
            padding: 6px;
        `;

        const lutList = document.createElement('div');
        lutList.id = 'gvf-lut-profile-list';
        lutList.style.cssText = `display:flex;flex-direction:column;gap:8px;`;

        listContainer.appendChild(lutList);
        menu.appendChild(listContainer);

        const form = document.createElement('div');
        form.style.cssText = `
            border-top: 1px solid rgba(255, 138, 0, 0.35);
            padding-top: 12px;
            display:flex;
            flex-direction: column;
            gap: 10px;
        `;

        const nameRow = document.createElement('div');
        nameRow.style.cssText = `display:flex;gap:8px;align-items:center;flex-wrap:wrap;`;

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.placeholder = 'Profile name...';
        nameInput.style.cssText = `
            flex: 1;
            min-width: 220px;
            background: rgba(0,0,0,0.5);
            border: 1px solid rgba(255,255,255,0.2);
            border-radius: 8px;
            padding: 10px 12px;
            color: #fff;
            font-size: 14px;
            outline: none;
        `;
        stopEventsOn(nameInput);


        const groupSelect = document.createElement('select');
        groupSelect.id = 'gvf-lut-group-select';
        groupSelect.title = 'Assign group';
        groupSelect.style.cssText = `
            width: 160px;
            background: rgba(30,30,30,0.9);
            color: #eaeaea;
            border: 1px solid rgba(255,255,255,0.2);
            border-radius: 8px;
            padding: 6px 8px;
            font-size: 12px;
            font-weight: 900;
            cursor: pointer;
        `;
        stopEventsOn(groupSelect);

        const rebuildGroupSelect = () => {
            while (groupSelect.firstChild) groupSelect.removeChild(groupSelect.firstChild);

            const optUng = document.createElement('option');
            optUng.value = '';
            optUng.textContent = 'Ungrouped';
            groupSelect.appendChild(optUng);

            const names = getAllGroupNames();
            for (const g of names) {
                const o = document.createElement('option');
                o.value = g;
                o.textContent = g;
                groupSelect.appendChild(o);
            }
        };

        rebuildGroupSelect();

        // extend group UI rebuilder to also refresh the selector
        _rebuildLutGroupUis = () => { rebuildGroupFilter(); rebuildGroupSelect(); };

const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/png,.cube,.mblook,text/plain,application/octet-stream';
        fileInput.style.cssText = `
            flex: 1;
            min-width: 220px;
            color: #eaeaea;
            font-size: 12px;
        `;
        stopEventsOn(fileInput);

        fileInput.addEventListener('change', async () => {
            try {
                const f = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
                if (!f) return;

                const lower = String(f.name || '').toLowerCase();
                if (lower.endsWith('.cube')) {
                    const N = 11;
                    const conv = await cubeFileToMatrix4x5(f, { samplesPerAxis: N, linearizeIn: false, delinearizeOut: false });
                    matrixArea.value = matrixCopyNoBrackets(conv.matrix4x5);
                    nameInput.value = f.name.replace(/\.[^.]+$/, '');
                    nameInput.dataset.gvfLutEditKey = '';
                    log('CUBE -> 4x5 matrix generated:', f.name, `size=${conv.size}`);
                } else if (lower.endsWith('.mblook')) {
                    const conv = await mbLookFileToMatrix4x5(f, { samplesPerAxis: 11, linearizeIn: false, delinearizeOut: false });
                    matrixArea.value = matrixCopyNoBrackets(conv.matrix4x5);
                    nameInput.value = f.name.replace(/\.[^.]+$/, '');
                    nameInput.dataset.gvfLutEditKey = '';
                    log('MBLook -> 4x5 matrix generated:', f.name, `size=${conv.size}`, conv.embeddedName ? `look=${conv.embeddedName}` : '');
                } else {
                    // PNG: keep current behavior (fill matrix area for convenience)
                    const conv = await pngFileToMatrix4x5(f, { samplesPerAxis: 11, flipY: false, linearizeIn: false, delinearizeOut: false });
                    matrixArea.value = matrixCopyNoBrackets(conv.matrix4x5);
                    nameInput.value = f.name.replace(/\.[^.]+$/, '');
                    nameInput.dataset.gvfLutEditKey = '';
                    log('PNG -> 4x5 matrix generated:', f.name, `(${conv.width}x${conv.height})`, `lutSize=${conv.layout.lutSize}`);
                }
            } catch (e) {
                logW('LUT file convert failed:', e);
            }
        });


        const matrixArea = document.createElement('textarea');
        matrixArea.placeholder = 'Or paste a 4x5 row-major matrix here (20 numbers) or JSON {matrix4x5:[...]}...';
        matrixArea.style.cssText = `
            width: 100%;
            min-height: 110px;
            resize: vertical;
            background: rgba(0,0,0,0.5);
            border: 1px solid rgba(255,255,255,0.2);
            border-radius: 8px;
            padding: 10px 12px;
            color: #fff;
            font-size: 12px;
            outline: none;
            line-height: 1.35;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        `;
        stopEventsOn(matrixArea);

        const helpRow = document.createElement('div');
        helpRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;';
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.textContent = 'Clear';
        clearBtn.style.cssText = `
            cursor:pointer;
            padding: 6px 10px;border-radius: 10px;
            border: 1px solid rgba(255,255,255,0.14);
            background: rgba(255,255,255,0.10);
            color: #fff;
            font-weight: 900;
            font-size: 12px;
        `;
        stopEventsOn(clearBtn);
        clearBtn.addEventListener('click', () => { matrixArea.value = ''; });

        const loadActiveBtn = document.createElement('button');
        loadActiveBtn.type = 'button';
        loadActiveBtn.textContent = 'Load Active';
        loadActiveBtn.style.cssText = `
            cursor:pointer;
            padding: 6px 10px;border-radius: 10px;
            border: 1px solid rgba(255,255,255,0.14);
            background: rgba(255, 138, 0, 0.18);
            color: #ffd7a6;
            font-weight: 900;
            font-size: 12px;
        `;
        stopEventsOn(loadActiveBtn);
        loadActiveBtn.addEventListener('click', () => {
            const activeName = (activeLutProfileKey && activeLutProfileKey !== 'none') ? lutParseKey(activeLutProfileKey).name : '';
            if (!activeName || activeName === 'none') { alert('No active LUT profile.'); return; }
            const p = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => String(x.name) === activeName);
            if (!p || !Array.isArray(p.matrix4x5) || p.matrix4x5.length !== 20) { alert('Active LUT profile has no valid matrix.'); return; }
            matrixArea.value = p.matrix4x5.join(' ');
            nameInput.value = activeName;
        });


        helpRow.appendChild(loadActiveBtn);
        helpRow.appendChild(clearBtn);


        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.textContent = 'Save / Replace';
        saveBtn.style.cssText = `
            background: #ff8a00;
            border: none;
            color: #111;
            padding: 10px 14px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 900;
            cursor: pointer;
        `;
        stopEventsOn(saveBtn);

        const hint = document.createElement('div');
        hint.textContent = 'Upload a PNG LUT, .cube or Magic Bullet .MBLook. Files are converted to a 4x5 matrix; same names will be overwritten.';
        hint.style.cssText = `font-size: 12px; color: rgba(255,255,255,0.75);`;

        saveBtn.addEventListener('click', async () => {
            const name = String(nameInput.value || '').trim();
            const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
            const raw = String(matrixArea.value || '').trim();

            if (!name) { alert('Please enter a profile name.'); return; }

            const parseMatrix4x5 = (input) => {
                const s = String(input || '').trim();
                if (!s) return null;

                // Try JSON first
                if (s[0] === '{' || s[0] === '[') {
                    try {
                        const obj = JSON.parse(s);
                        if (Array.isArray(obj) && obj.length === 20) return obj.map(Number);
                        if (obj && Array.isArray(obj.matrix4x5) && obj.matrix4x5.length === 20) return obj.matrix4x5.map(Number);
                        if (obj && Array.isArray(obj.matrix4x5) && obj.matrix4x5.length === 4 && obj.matrix4x5.every(r => Array.isArray(r) && r.length === 5)) {
                            return obj.matrix4x5.flat().map(Number);
                        }
                    } catch (_) { /* ignore */ }
                }

                // Parse numbers from text (commas/spaces/newlines)
                const nums = s.replace(/\[/g, ' ')
                              .replace(/\]/g, ' ')
                              .replace(/,/g, ' ')
                              .trim()
                              .split(/\s+/)
                              .filter(Boolean)
                              .map((v) => Number(v));

                if (nums.length !== 20 || nums.some((n) => !Number.isFinite(n))) return null;
                return nums;
            };

            try {
                // Priority: manual matrix textarea
                let matrix = parseMatrix4x5(raw);

                if (!matrix) {
                    // Fallback: PNG conversion
                    if (!file) { alert('Please select a PNG LUT, .cube, .MBLook file or paste a 4x5 matrix.'); return; }
                    const lower = String(file.name || '').toLowerCase();
                    if (lower.endsWith('.cube')) {
                        const conv = await cubeFileToMatrix4x5(file, { samplesPerAxis: 11, linearizeIn: false, delinearizeOut: false });
                        matrix = conv.matrix4x5;
                        log('CUBE -> 4x5 matrix generated:', name, `size=${conv.size}`);
                    } else if (lower.endsWith('.mblook')) {
                        const conv = await mbLookFileToMatrix4x5(file, { samplesPerAxis: 11, linearizeIn: false, delinearizeOut: false });
                        matrix = conv.matrix4x5;
                        log('MBLook -> 4x5 matrix generated:', name, `size=${conv.size}`, conv.embeddedName ? `look=${conv.embeddedName}` : '');
                    } else {
                        const conv = await pngFileToMatrix4x5(file, { samplesPerAxis: 11, flipY: false, linearizeIn: false, delinearizeOut: false });
                        matrix = conv.matrix4x5;
                        log('PNG -> 4x5 matrix generated:', name, `(${conv.width}x${conv.height})`, `lutSize=${conv.layout.lutSize}`, `tiles=${conv.layout.tilesX}x${conv.layout.tilesY}`);
                    }
                } else {
                    log('Manual 4x5 matrix saved:', name);
                }

                // Allow duplicate names across different groups, but enforce uniqueness within the same group.
                const newGroup = groupSelect.value ? String(groupSelect.value).trim() : '';
                const newKey = lutMakeKey(name, newGroup);

                const oldKey = String(nameInput.dataset.gvfLutEditKey || '').trim();
                if (oldKey) {
                    const old = lutParseKey(oldKey);
                    // If key changed (rename and/or move group), prevent collision in target group.
                    if (old.key !== newKey) {
                        const exists = (Array.isArray(lutProfiles) ? lutProfiles : []).some(p =>
                            lutKeyFromProfile(p) === newKey
                        );
                        if (exists) { alert('A profile with the same name already exists in this group.'); return; }
                        // Remove old entry first to avoid stale duplicates.
                        deleteLutProfile(old.key);
                    }
                }

                // Upsert into the target group
                upsertLutProfile({ name, group: (newGroup ? newGroup : undefined), matrix4x5: matrix });
                setActiveLutProfile(newKey);

                // Clear edit marker
                try { delete nameInput.dataset.gvfLutEditKey; } catch (_) { }

                nameInput.value = '';
                fileInput.value = '';
                matrixArea.value = '';

                try { _rebuildLutGroupUis(); } catch (_) { }
                try { if (typeof refreshLutDropdownFn === 'function') refreshLutDropdownFn(); } catch (_) { }

                updateLutProfileList();
                setActiveLutInfo();

            } catch (e) {
                logW('LUT save failed:', e);
                alert('LUT save failed. Check console for details.');
            }
        });
        nameRow.appendChild(nameInput);
        nameRow.appendChild(groupSelect);
        nameRow.appendChild(fileInput);
        nameRow.appendChild(saveBtn);

        form.appendChild(nameRow);
        form.appendChild(helpRow);
        form.appendChild(matrixArea);
        form.appendChild(hint);
        menu.appendChild(form);

        function updateLutProfileListInner() {
            const container = menu.querySelector('#gvf-lut-profile-list');
            if (!container) return;

            while (container.firstChild) container.removeChild(container.firstChild);

            try { _rebuildLutGroupUis(); } catch (_) { }

            const list = Array.isArray(lutProfiles) ? lutProfiles.slice() : [];
            list.sort((a, b) => String(a.name).localeCompare(String(b.name)));

            // Group filter
            const gf = String((groupFilter && (groupFilter.dataset.gvfValue || groupFilter.value)) || '__all__');
            let filtered = list;
            if (gf === '__favorites__') {
                filtered = list.filter(p => p && p.favorite === true);
            } else if (gf === '__ungrouped__') {
                filtered = list.filter(p => !(p && p.group && String(p.group).trim()));
            } else if (gf !== '__all__') {
                filtered = list.filter(p => (p && p.group && String(p.group).trim() === gf));
            }

            // Text search filter
            if (_lutSearchText) {
                filtered = filtered.filter(p => {
                    const name = String(p.name || '').toLowerCase();
                    const grp  = String(p.group || '').toLowerCase();
                    return name.includes(_lutSearchText) || grp.includes(_lutSearchText);
                });
            }

            if (filtered.length === 0) {
                const empty = document.createElement('div');
                empty.textContent = _lutSearchText ? 'No LUT profiles match your search.' : 'No LUT profiles yet.';
                empty.style.cssText = 'opacity:0.7;font-size:13px;padding:6px;';
                container.appendChild(empty);
                return;
            }

            // Capture ONE shared raw frame (320x180) for all profiles — fast, done once
            const sharedRaw = captureLutPreviewFrame(); // ImageData 320x180 or null

            const mkBtn = (text, bg, fg) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.style.cssText = `
                    cursor:pointer;
                    padding: 6px 10px;border-radius: 10px;
                    border: 1px solid rgba(255,255,255,0.14);
                    background: ${bg};
                    color: ${fg};
                    font-weight: 900;
                    font-size: 12px;
                `;
                stopEventsOn(b);
                return b;
            };

            const lutSlideshowEntries = []; // for slideshow across all rendered LUT profiles
            for (const p of filtered) {
                const row = document.createElement('div');
                row.style.cssText = `
                    display:flex;align-items:center;gap:12px;
                    padding: 10px 10px;border-radius: 10px;
                    background: rgba(0,0,0,0.35);
                    border: 1px solid rgba(255,255,255,0.12);
                `;

                const left = document.createElement('div');
                left.style.cssText = 'display:flex;flex-direction:column;gap:2px;flex:1;min-width:120px;overflow:hidden;';

                const nm = document.createElement('div');
                nm.textContent = String(p.name);
                nm.style.cssText = `font-weight:900;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;

                const meta = document.createElement('div');
                const isActive = (lutKeyFromProfile(p) === String(activeLutProfileKey));
                meta.textContent = isActive ? 'Active' : '';
                meta.style.cssText = isActive ? 'font-size:12px;color:#ffb35a;font-weight:900;' : 'font-size:12px;opacity:0.7;';

                left.appendChild(nm);
                left.appendChild(meta);

                const grp = (p && p.group && String(p.group).trim()) ? String(p.group).trim() : '';
                if (grp) {
                    const gEl = document.createElement('div');
                    gEl.textContent = 'Group: ' + grp;
                    gEl.style.cssText = 'font-size:12px;opacity:0.75;';
                    left.appendChild(gEl);
                }

                // --- LUT Preview Canvas (thumbnail 160x90, built once in background) ---
                const PW = 160, PH = 90;
                const previewWrap = document.createElement('div');
                previewWrap.style.cssText = `
                    flex-shrink:0;border-radius:8px;overflow:hidden;
                    border:1px solid rgba(255,138,0,0.35);
                    width:${PW}px;height:${PH}px;position:relative;
                    background:#111;cursor:zoom-in;
                `;
                const thumbCanvas = document.createElement('canvas');
                thumbCanvas.width = PW; thumbCanvas.height = PH;
                thumbCanvas.style.cssText = `display:block;width:${PW}px;height:${PH}px;`;
                previewWrap.appendChild(thumbCanvas);

                // Big canvas for lightbox (1280x720) — pre-rendered, never re-rendered
                const LW = 1280, LH = 720;
                const bigCanvas = document.createElement('canvas');
                bigCanvas.width = LW; bigCanvas.height = LH;
                bigCanvas.style.cssText = 'display:block;width:auto;height:auto;max-width:90vw;max-height:65vh;border-radius:10px;';
                let bigReady = false;

                const lutEntry = { bigCanvas, get bigReady() { return bigReady; }, label: '🎨 ' + String(p.name) + (grp ? '  ·  ' + grp : '') };
                lutSlideshowEntries.push(lutEntry);

                // Build both canvases in background — LUT applied async in chunks, no main-thread block
                setTimeout(() => {
                    try {
                    if (!sharedRaw) return; // sharedRaw is already 1280x720

                    const applyAndRender = (id) => {
                        try {
                            // Write LUT-processed frame into bigCanvas (1280x720)
                            const bCtx = bigCanvas.getContext('2d', { alpha: false });
                            if (bCtx) {
                                bCtx.putImageData(id, 0, 0);
                                bigReady = true;
                            }
                            // Scale down to thumbnail 160x90
                            const tCtx = thumbCanvas.getContext('2d', { alpha: false });
                            if (tCtx) {
                                tCtx.imageSmoothingEnabled = true;
                                try { tCtx.imageSmoothingQuality = 'high'; } catch(_) {}
                                tCtx.drawImage(bigCanvas, 0, 0, PW, PH);
                            }
                        } catch(_) {}
                    };

                    // Clone sharedRaw so each profile gets its own copy to mutate
                    const idCopy = new ImageData(
                        new Uint8ClampedArray(sharedRaw.data),
                        sharedRaw.width, sharedRaw.height
                    );

                    if (Array.isArray(p.matrix4x5) && p.matrix4x5.length === 20) {
                        applyLut4x5Async(idCopy, p.matrix4x5, applyAndRender);
                    } else {
                        applyAndRender(idCopy);
                    }

                    } catch(_) {}
                }, 0);

                // Slideshow lightbox
                previewWrap.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openSlideshow(lutSlideshowEntries, lutSlideshowEntries.indexOf(lutEntry), '#ff8a00');
                });
                stopEventsOn(previewWrap);
                // --- end LUT Preview Canvas ---

                const right = document.createElement('div');
                right.style.cssText = 'display:flex;gap:8px;align-items:center;';

                const useBtn = mkBtn('Use', 'rgba(255, 138, 0, 0.18)', '#ffd7a6');
                useBtn.addEventListener('click', () => {
                    setActiveLutProfile(lutKeyFromProfile(p));
                    setActiveLutInfo();
                    updateLutProfileListInner();
                });

                const editBtn = mkBtn('Edit', 'rgba(255, 255, 255, 0.10)', '#ffffff');
                editBtn.addEventListener('click', () => {
                    nameInput.value = String(p.name);
                    try { nameInput.dataset.gvfLutEditKey = lutKeyFromProfile(p); } catch (_) { }
                    fileInput.value = '';
                    try { groupSelect.value = (p && p.group) ? String(p.group).trim() : ''; } catch (_) { }
                    if (Array.isArray(p.matrix4x5) && p.matrix4x5.length === 20) {
                        matrixArea.value = p.matrix4x5.join(' ');
                    } else {
                        matrixArea.value = '';
                    }
                });

                const delBtn = mkBtn('Delete', 'rgba(255, 68, 68, 0.20)', '#ffd0d0');
                delBtn.addEventListener('click', () => {
                    deleteLutProfile(lutKeyFromProfile(p));
                    setActiveLutInfo();
                    updateLutProfileListInner();
                });

                // Star / Favorite button
                const isFav = p.favorite === true;
                const starBtn = document.createElement('button');
                starBtn.type = 'button';
                starBtn.title = isFav ? 'Remove from Favorites' : 'Add to Favorites';
                starBtn.textContent = isFav ? '⭐' : '☆';
                starBtn.style.cssText = `
                    cursor:pointer;padding:5px 8px;border-radius:8px;font-size:16px;line-height:1;
                    border:1px solid ${isFav ? 'rgba(255,210,0,0.6)' : 'rgba(255,255,255,0.14)'};
                    background:${isFav ? 'rgba(255,210,0,0.15)' : 'rgba(255,255,255,0.06)'};
                    color:${isFav ? '#ffd700' : '#aaa'};
                    transition:all 0.15s;
                `;
                stopEventsOn(starBtn);
                starBtn.addEventListener('click', () => {
                    const key = lutKeyFromProfile(p);
                    const idx = (Array.isArray(lutProfiles) ? lutProfiles : []).findIndex(x => lutKeyFromProfile(x) === key);
                    if (idx >= 0) {
                        lutProfiles[idx].favorite = !lutProfiles[idx].favorite;
                        saveLutProfiles();
                        updateLutProfileListInner();
                    }
                });

                right.appendChild(starBtn);
                right.appendChild(useBtn);
                right.appendChild(editBtn);
                right.appendChild(delBtn);

                row.appendChild(previewWrap);
                row.appendChild(left);
                row.appendChild(right);
                container.appendChild(row);
            }
        }

        menu._gvfUpdateLutProfileList = updateLutProfileListInner;
        menu._gvfSetActiveLutInfo = setActiveLutInfo;

        try { updateLutProfileListInner(); } catch(_) {}

        const _fsElLut = getFsEl();
        (_fsElLut || document.body || document.documentElement).appendChild(menu);
        applyManagerPosition(menu, K.LUT_PROFILE_MANAGER_POS);
        return menu;
    }

    function updateLutProfileList() {
        const menu = document.getElementById(LUT_CONFIG_MENU_ID);
        if (menu && typeof menu._gvfUpdateLutProfileList === 'function') menu._gvfUpdateLutProfileList();
    }

    function toggleLutConfigMenu() {
        lutConfigMenuVisible = !lutConfigMenuVisible;
        const menu = document.getElementById(LUT_CONFIG_MENU_ID);

        if (!menu) {
            const newMenu = createLutConfigMenu();
            if (lutConfigMenuVisible) {
                setTimeout(() => {
                    updateLutProfileList();
                    if (typeof newMenu._gvfSetActiveLutInfo === 'function') newMenu._gvfSetActiveLutInfo();
                    newMenu.style.display = 'flex';
                }, 10);
            }
            return;
        }

        if (lutConfigMenuVisible) {
            updateLutProfileList();
            if (typeof menu._gvfSetActiveLutInfo === 'function') menu._gvfSetActiveLutInfo();
            menu.style.display = 'flex';
        } else {
            menu.style.display = 'none';
        }
    }

        // -------------------------


    // -------------------------
    // Overlay infrastructure
    // -------------------------
    const overlaysMain = new WeakMap();
    const overlaysGrade = new WeakMap();
    const overlaysIO = new WeakMap();
    const overlaysScopes = new WeakMap();
    let rafScheduled = false;

    function getFsEl() {
        return document.fullscreenElement
            || document.webkitFullscreenElement
            || document.mozFullScreenElement
            || document.msFullscreenElement
            || null;
    }

    function stopEventsOn(el) {
        const stop = (e) => { e.stopPropagation(); };
        [
            'pointerdown', 'pointerup', 'pointermove',
            'mousedown', 'mouseup', 'mousemove',
            'touchstart', 'touchmove', 'touchend',
            'wheel'
        ].forEach(ev => el.addEventListener(ev, stop, { passive: true }));
    }

    // For the root of a HUD panel / window: clicks inside must not reach the page either.
    // Some players react to a bubbling click (e.g. "+" in Ctrl+Alt+G started Picture-in-Picture).
    // Bubble phase on the root only, so every handler inside still runs.
    function stopClicksOn(root) {
        const stop = (e) => { e.stopPropagation(); };
        ['click', 'dblclick', 'auxclick', 'contextmenu'].forEach(ev => root.addEventListener(ev, stop));
    }

    // -------------------------
    // HUD theme (Ctrl+Alt+H / G / I)
    // One stylesheet on top of the inline styles (!important where inline values are replaced).
    // No backdrop-filter on purpose: blurring the playing video behind the panel costs a pass per frame.
    // -------------------------
    const HUD_THEME_ID = 'gvf-hud-theme';
    function ensureHudTheme() {
        installHudCustomSelect();
        if (document.getElementById(HUD_THEME_ID)) return;
        const st = document.createElement('style');
        st.id = HUD_THEME_ID;
        st.textContent = `
.gvf-hud {
  --gvf-accent: #38bdf8; --gvf-accent-2: #7dd3fc; --gvf-accent-glow: rgba(56,189,248,0.45);
  box-sizing: border-box !important;
  color-scheme: dark;
  background: linear-gradient(180deg, rgba(30,31,40,0.95), rgba(15,16,22,0.95)) !important;
  border: 1px solid rgba(255,255,255,0.08) !important;
  border-radius: 16px !important;
  padding: 10px !important;
  gap: 2px !important;
  opacity: 1 !important;
  color: #e9e9f1;
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif !important;
  box-shadow: 0 14px 36px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.06) !important;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.18) transparent;
}
.gvf-hud::-webkit-scrollbar { width: 8px; }
.gvf-hud::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.16); border-radius: 8px; }
.gvf-hud.gvf-video-overlay-grade { --gvf-accent: #8b5cf6; --gvf-accent-2: #a78bfa; --gvf-accent-glow: rgba(139,92,246,0.45); }
.gvf-hud.gvf-video-overlay-io { --gvf-accent: #3b82f6; --gvf-accent-2: #60a5fa; --gvf-accent-glow: rgba(59,130,246,0.45); }

.gvf-hud .gvf-head {
  background: transparent !important; box-shadow: none !important; border-radius: 0 !important;
  padding: 2px 4px 9px !important; margin-bottom: 4px;
  border-bottom: 1px solid rgba(255,255,255,0.07);
}
.gvf-hud .gvf-title {
  display: flex; align-items: center; gap: 8px;
  font-size: 12px !important; font-weight: 700 !important; letter-spacing: 0.02em; color: #f5f5fa !important;
}
.gvf-hud .gvf-title::before {
  content: ''; width: 8px; height: 8px; border-radius: 50%;
  background: var(--gvf-accent); box-shadow: 0 0 8px var(--gvf-accent-glow);
}
.gvf-hud .gvf-tag {
  font-size: 10px !important; font-weight: 700 !important; letter-spacing: 0.06em;
  color: rgba(235,235,245,0.6) !important; opacity: 1 !important;
  padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.06);
}
.gvf-hud .gvf-sep { background: rgba(255,255,255,0.07) !important; margin: 6px 4px !important; }

.gvf-hud .gvf-row {
  background: transparent !important; box-shadow: none !important;
  padding: 4px 6px !important; border-radius: 10px !important; gap: 10px !important; margin-top: 0 !important;
  transition: background 0.15s ease;
}
.gvf-hud .gvf-row:hover { background: rgba(255,255,255,0.045) !important; }
.gvf-hud .gvf-lbl {
  font-size: 11px !important; font-weight: 600 !important; letter-spacing: 0.02em;
  color: var(--gvf-lbl-color, rgba(235,235,245,0.72)) !important; text-align: left !important;
}
.gvf-hud .gvf-val {
  box-sizing: border-box; width: auto !important; min-width: 46px;
  padding: 4px 6px; border-radius: 6px; background: rgba(255,255,255,0.06);
  font: 600 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
  font-variant-numeric: tabular-nums; text-align: right !important;
  color: var(--gvf-val-color, #f5f5fa) !important;
}

.gvf-hud input.gvf-range {
  -webkit-appearance: none; appearance: none;
  height: 18px !important; margin: 0; padding: 0; background: transparent !important; cursor: pointer;
}
.gvf-hud input.gvf-range:focus { outline: none; }
.gvf-hud input.gvf-range::-webkit-slider-runnable-track {
  height: 4px; border-radius: 4px;
  background: linear-gradient(to right,
    rgba(255,255,255,0.12) 0 var(--gvf-a, 0%),
    var(--gvf-accent) var(--gvf-a, 0%) var(--gvf-b, 0%),
    rgba(255,255,255,0.12) var(--gvf-b, 0%) 100%);
}
.gvf-hud input.gvf-range::-moz-range-track {
  height: 4px; border-radius: 4px;
  background: linear-gradient(to right,
    rgba(255,255,255,0.12) 0 var(--gvf-a, 0%),
    var(--gvf-accent) var(--gvf-a, 0%) var(--gvf-b, 0%),
    rgba(255,255,255,0.12) var(--gvf-b, 0%) 100%);
}
.gvf-hud input.gvf-range::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none;
  width: 14px; height: 14px; margin-top: -5px; border: none; border-radius: 50%; background: #fff;
  box-shadow: 0 0 0 2px var(--gvf-accent), 0 2px 6px rgba(0,0,0,0.5);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.gvf-hud input.gvf-range::-moz-range-thumb {
  width: 14px; height: 14px; border: none; border-radius: 50%; background: #fff;
  box-shadow: 0 0 0 2px var(--gvf-accent), 0 2px 6px rgba(0,0,0,0.5);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.gvf-hud input.gvf-range:hover::-webkit-slider-thumb { transform: scale(1.15); box-shadow: 0 0 0 2px var(--gvf-accent), 0 0 10px var(--gvf-accent-glow); }
.gvf-hud input.gvf-range:hover::-moz-range-thumb { transform: scale(1.15); box-shadow: 0 0 0 2px var(--gvf-accent), 0 0 10px var(--gvf-accent-glow); }
.gvf-hud input.gvf-range:active::-webkit-slider-thumb { transform: scale(1.25); }
.gvf-hud input.gvf-range:active::-moz-range-thumb { transform: scale(1.25); }

.gvf-hud .gvf-top { padding: 0 2px 8px !important; margin-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.07); }
.gvf-hud .gvf-chip {
  width: 26px !important; height: 26px !important; border-radius: 8px !important;
  font-size: 11px !important; font-weight: 700 !important; text-shadow: none !important;
  background: rgba(255,255,255,0.05) !important; color: rgba(255,255,255,0.38) !important;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08) !important;
  transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.gvf-hud .gvf-chip.is-on {
  background: linear-gradient(180deg, var(--gvf-accent-2), var(--gvf-accent)) !important;
  color: #04121c !important;
  box-shadow: 0 0 12px var(--gvf-accent-glow), inset 0 1px 0 rgba(255,255,255,0.35) !important;
}
.gvf-hud .gvf-pill {
  border-radius: 999px !important; padding: 4px 10px !important;
  font-size: 10px !important; font-weight: 700 !important; letter-spacing: 0.05em;
  background: rgba(255,255,255,0.06) !important;
}

.gvf-hud .gvf-select {
  color-scheme: dark; /* native dropdown popup (Windows/Chrome) in dark instead of white */
  background: #24252e !important; color: #ececf3 !important;
  border: 1px solid rgba(255,255,255,0.1) !important; border-radius: 8px !important;
  padding: 5px 8px !important; font-size: 11px !important; font-weight: 600 !important;
  outline: none; transition: border-color 0.15s ease;
}
.gvf-hud .gvf-select:hover, .gvf-hud .gvf-select:focus { border-color: var(--gvf-accent) !important; }
.gvf-hud .gvf-select option, .gvf-hud .gvf-select optgroup {
  background: #1b1c24 !important; background-color: #1b1c24 !important; color: #ececf3 !important;
}
.gvf-hud .gvf-select optgroup { color: #9a9aab !important; font-weight: 700; }
.gvf-hud .gvf-select option:checked { background: #3a3550 !important; color: #fff !important; }
/* Scopes HUD (Ctrl+Alt+S) */
.gvf-hud.gvf-video-overlay-scopes {
  --gvf-accent: #10b981; --gvf-accent-2: #34d399; --gvf-accent-glow: rgba(16,185,129,0.45);
  padding: 10px !important;
}
.gvf-hud.gvf-video-overlay-scopes .gvf-head { backdrop-filter: none !important; padding-bottom: 8px !important; }
.gvf-hud .gvf-live { display: inline-flex; align-items: center; gap: 5px; color: #6ee7b7 !important; }
.gvf-hud .gvf-live::before {
  content: ''; width: 6px; height: 6px; border-radius: 50%; background: #34d399;
  box-shadow: 0 0 6px rgba(52,211,153,0.8); animation: gvf-live-pulse 1.6s ease-in-out infinite;
}
@keyframes gvf-live-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.gvf-hud .gvf-scope-content {
  background: transparent !important; box-shadow: none !important; backdrop-filter: none !important;
  padding: 2px !important; gap: 10px !important;
}
.gvf-hud .gvf-scope-title {
  font-size: 10px !important; font-weight: 700 !important; letter-spacing: 0.08em !important;
  color: rgba(235,235,245,0.55) !important; margin-bottom: 3px;
}
.gvf-hud .gvf-scope-box {
  background: rgba(0,0,0,0.35) !important; border-radius: 8px !important;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.06);
}
.gvf-hud .gvf-scope-luma { padding: 2px 4px !important; gap: 2px !important; } /* bars grow up to 36px in a 40px box */
.gvf-hud .gvf-scope-luma > div { background: linear-gradient(180deg, #6ee7b7, #059669) !important; border-radius: 2px 2px 1px 1px !important; }
.gvf-hud .gvf-scope-rgb { padding: 6px !important; gap: 6px !important; }
.gvf-hud .gvf-scope-red, .gvf-hud .gvf-scope-green, .gvf-hud .gvf-scope-blue { gap: 2px !important; }
.gvf-hud .gvf-scope-red > div { background: linear-gradient(180deg, #fca5a5, #ef4444) !important; border-radius: 2px 2px 1px 1px !important; }
.gvf-hud .gvf-scope-green > div { background: linear-gradient(180deg, #86efac, #22c55e) !important; border-radius: 2px 2px 1px 1px !important; }
.gvf-hud .gvf-scope-blue > div { background: linear-gradient(180deg, #93c5fd, #3b82f6) !important; border-radius: 2px 2px 1px 1px !important; }
.gvf-hud .gvf-scope-ch { font-size: 9px !important; font-weight: 700 !important; margin-bottom: 2px; }
.gvf-hud .gvf-scope-sat-track { height: 6px !important; background: rgba(255,255,255,0.08) !important; border-radius: 6px !important; }
.gvf-hud .gvf-scope-sat-fill { background: linear-gradient(90deg, #fde047, #f59e0b, #f97316) !important; border-radius: 6px !important; }
.gvf-hud .gvf-scope-box .gvf-val { min-width: 40px; }
.gvf-hud .gvf-scope-stats { gap: 6px !important; margin-top: 0 !important; }
.gvf-hud .gvf-scope-stat {
  background: rgba(255,255,255,0.06) !important; border-radius: 6px !important; padding: 4px 2px !important;
  font: 600 10px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
  font-variant-numeric: tabular-nums; color: rgba(235,235,245,0.8) !important;
}
/* ---------- Windows / modals (Config, LUT manager, Custom SVG, Expert, Profile edit) ---------- */
#gvf-config-menu, #gvf-userProf-edit-window { --gvf-accent: #3b82f6; --gvf-accent-glow: rgba(59,130,246,0.35); }
#gvf-lut-config-menu { --gvf-accent: #f59e0b; --gvf-accent-glow: rgba(245,158,11,0.35); }
#gvf-custom-svg-modal { --gvf-accent: #38bdf8; --gvf-accent-glow: rgba(56,189,248,0.35); }
#gvf-expert-modal { --gvf-accent: #8b5cf6; --gvf-accent-glow: rgba(139,92,246,0.35); }
#gvf-config-menu,
#gvf-lut-config-menu,
#gvf-custom-svg-modal,
#gvf-expert-modal,
#gvf-userProf-edit-window {
  color-scheme: dark;
  background: linear-gradient(180deg, rgba(30,31,40,0.985), rgba(16,17,23,0.985)) !important;
  border: 1px solid rgba(255,255,255,0.09) !important;
  border-radius: 18px !important;
  box-shadow: 0 28px 70px rgba(0,0,0,0.6), inset 0 3px 0 var(--gvf-accent), inset 0 1px 0 rgba(255,255,255,0.06) !important;
  backdrop-filter: none !important;
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif !important;
  color: #e9e9f1 !important;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.18) transparent;
}
#gvf-config-menu *,
#gvf-lut-config-menu *,
#gvf-custom-svg-modal *,
#gvf-expert-modal *,
#gvf-userProf-edit-window * {
  text-shadow: none !important;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.18) transparent;
}
#gvf-config-menu ::-webkit-scrollbar,
#gvf-lut-config-menu ::-webkit-scrollbar,
#gvf-custom-svg-modal ::-webkit-scrollbar,
#gvf-expert-modal ::-webkit-scrollbar,
#gvf-userProf-edit-window ::-webkit-scrollbar,
#gvf-config-menu::-webkit-scrollbar,
#gvf-lut-config-menu::-webkit-scrollbar,
#gvf-custom-svg-modal::-webkit-scrollbar,
#gvf-expert-modal::-webkit-scrollbar,
#gvf-userProf-edit-window::-webkit-scrollbar { width: 8px; height: 8px; }
#gvf-config-menu ::-webkit-scrollbar-thumb,
#gvf-lut-config-menu ::-webkit-scrollbar-thumb,
#gvf-custom-svg-modal ::-webkit-scrollbar-thumb,
#gvf-expert-modal ::-webkit-scrollbar-thumb,
#gvf-userProf-edit-window ::-webkit-scrollbar-thumb,
#gvf-config-menu::-webkit-scrollbar-thumb,
#gvf-lut-config-menu::-webkit-scrollbar-thumb,
#gvf-custom-svg-modal::-webkit-scrollbar-thumb,
#gvf-expert-modal::-webkit-scrollbar-thumb,
#gvf-userProf-edit-window::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.16); border-radius: 8px; }
#gvf-config-menu ::-webkit-scrollbar-track,
#gvf-lut-config-menu ::-webkit-scrollbar-track,
#gvf-custom-svg-modal ::-webkit-scrollbar-track,
#gvf-expert-modal ::-webkit-scrollbar-track,
#gvf-userProf-edit-window ::-webkit-scrollbar-track { background: transparent; }

/* header line: thin and neutral instead of the thick colored line */
#gvf-config-menu > div:first-child,
#gvf-lut-config-menu > div:first-child,
#gvf-custom-svg-modal > div:first-child,
#gvf-expert-modal > div:first-child,
#gvf-userProf-edit-window > div:first-child {
  border-bottom-width: 1px !important; border-bottom-color: rgba(255,255,255,0.08) !important;
}

/* calmer typography: the very heavy 900 weight becomes semi-bold */
#gvf-config-menu [style*="font-weight:900"],
#gvf-lut-config-menu [style*="font-weight:900"],
#gvf-custom-svg-modal [style*="font-weight:900"],
#gvf-expert-modal [style*="font-weight:900"],
#gvf-userProf-edit-window [style*="font-weight:900"],
#gvf-config-menu [style*="font-weight: 900"],
#gvf-lut-config-menu [style*="font-weight: 900"],
#gvf-custom-svg-modal [style*="font-weight: 900"],
#gvf-expert-modal [style*="font-weight: 900"],
#gvf-userProf-edit-window [style*="font-weight: 900"] { font-weight: 650 !important; }
#gvf-config-menu [style*="font-weight:800"],
#gvf-lut-config-menu [style*="font-weight:800"],
#gvf-custom-svg-modal [style*="font-weight:800"],
#gvf-expert-modal [style*="font-weight:800"],
#gvf-userProf-edit-window [style*="font-weight:800"],
#gvf-config-menu [style*="font-weight: 800"],
#gvf-lut-config-menu [style*="font-weight: 800"],
#gvf-custom-svg-modal [style*="font-weight: 800"],
#gvf-expert-modal [style*="font-weight: 800"],
#gvf-userProf-edit-window [style*="font-weight: 800"] { font-weight: 600 !important; }

/* buttons: same colors as before, modern shape + motion */
#gvf-config-menu button,
#gvf-lut-config-menu button,
#gvf-custom-svg-modal button,
#gvf-expert-modal button,
#gvf-userProf-edit-window button {
  border-radius: 9px !important; border-width: 1px !important; font-family: inherit !important;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, transform 0.1s ease !important;
}
#gvf-config-menu button:not(:disabled):hover,
#gvf-lut-config-menu button:not(:disabled):hover,
#gvf-custom-svg-modal button:not(:disabled):hover,
#gvf-expert-modal button:not(:disabled):hover,
#gvf-userProf-edit-window button:not(:disabled):hover { transform: translateY(-1px); }
#gvf-config-menu button:not(:disabled):active,
#gvf-lut-config-menu button:not(:disabled):active,
#gvf-custom-svg-modal button:not(:disabled):active,
#gvf-expert-modal button:not(:disabled):active,
#gvf-userProf-edit-window button:not(:disabled):active { transform: translateY(0) scale(0.97); }
#gvf-config-menu button:focus-visible,
#gvf-lut-config-menu button:focus-visible,
#gvf-custom-svg-modal button:focus-visible,
#gvf-expert-modal button:focus-visible,
#gvf-userProf-edit-window button:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--gvf-accent-glow) !important; }

/* text fields, number fields, search, textareas, dropdowns */
#gvf-config-menu input:not([type]),
#gvf-lut-config-menu input:not([type]),
#gvf-custom-svg-modal input:not([type]),
#gvf-expert-modal input:not([type]),
#gvf-userProf-edit-window input:not([type]),
#gvf-config-menu input[type="text"],
#gvf-lut-config-menu input[type="text"],
#gvf-custom-svg-modal input[type="text"],
#gvf-expert-modal input[type="text"],
#gvf-userProf-edit-window input[type="text"],
#gvf-config-menu input[type="search"],
#gvf-lut-config-menu input[type="search"],
#gvf-custom-svg-modal input[type="search"],
#gvf-expert-modal input[type="search"],
#gvf-userProf-edit-window input[type="search"],
#gvf-config-menu input[type="number"],
#gvf-lut-config-menu input[type="number"],
#gvf-custom-svg-modal input[type="number"],
#gvf-expert-modal input[type="number"],
#gvf-userProf-edit-window input[type="number"],
#gvf-config-menu input[type="url"],
#gvf-lut-config-menu input[type="url"],
#gvf-custom-svg-modal input[type="url"],
#gvf-expert-modal input[type="url"],
#gvf-userProf-edit-window input[type="url"],
#gvf-config-menu textarea,
#gvf-lut-config-menu textarea,
#gvf-custom-svg-modal textarea,
#gvf-expert-modal textarea,
#gvf-userProf-edit-window textarea,
#gvf-config-menu select,
#gvf-lut-config-menu select,
#gvf-custom-svg-modal select,
#gvf-expert-modal select,
#gvf-userProf-edit-window select {
  background-color: rgba(0,0,0,0.3) !important;
  border: 1px solid rgba(255,255,255,0.1) !important;
  border-radius: 9px !important;
  color: #ececf3 !important;
  outline: none !important;
  transition: border-color 0.15s ease, box-shadow 0.15s ease !important;
}
#gvf-config-menu input:focus,
#gvf-lut-config-menu input:focus,
#gvf-custom-svg-modal input:focus,
#gvf-expert-modal input:focus,
#gvf-userProf-edit-window input:focus,
#gvf-config-menu textarea:focus,
#gvf-lut-config-menu textarea:focus,
#gvf-custom-svg-modal textarea:focus,
#gvf-expert-modal textarea:focus,
#gvf-userProf-edit-window textarea:focus,
#gvf-config-menu select:focus,
#gvf-lut-config-menu select:focus,
#gvf-custom-svg-modal select:focus,
#gvf-expert-modal select:focus,
#gvf-userProf-edit-window select:focus {
  border-color: var(--gvf-accent) !important;
  box-shadow: 0 0 0 3px var(--gvf-accent-glow) !important;
}
#gvf-config-menu input::placeholder,
#gvf-lut-config-menu input::placeholder,
#gvf-custom-svg-modal input::placeholder,
#gvf-expert-modal input::placeholder,
#gvf-userProf-edit-window input::placeholder,
#gvf-config-menu textarea::placeholder,
#gvf-lut-config-menu textarea::placeholder,
#gvf-custom-svg-modal textarea::placeholder,
#gvf-expert-modal textarea::placeholder,
#gvf-userProf-edit-window textarea::placeholder { color: rgba(235,235,245,0.38) !important; }
#gvf-config-menu input[type="range"],
#gvf-lut-config-menu input[type="range"],
#gvf-custom-svg-modal input[type="range"],
#gvf-expert-modal input[type="range"],
#gvf-userProf-edit-window input[type="range"],
#gvf-config-menu input[type="checkbox"],
#gvf-lut-config-menu input[type="checkbox"],
#gvf-custom-svg-modal input[type="checkbox"],
#gvf-expert-modal input[type="checkbox"],
#gvf-userProf-edit-window input[type="checkbox"],
#gvf-config-menu input[type="radio"],
#gvf-lut-config-menu input[type="radio"],
#gvf-custom-svg-modal input[type="radio"],
#gvf-expert-modal input[type="radio"],
#gvf-userProf-edit-window input[type="radio"] { accent-color: var(--gvf-accent) !important; }

/* ---------- Notifications (toast) ---------- */
#gvf-profile-notification.gvf-toast {
  position: fixed; top: 20px; left: 20px; z-index: 2147483647;
  display: none; align-items: center; gap: 12px;
  min-width: 220px; max-width: min(420px, calc(100vw - 40px));
  padding: 10px 16px 12px 10px; box-sizing: border-box; overflow: hidden;
  background: linear-gradient(180deg, rgba(30,31,40,0.96), rgba(16,17,23,0.96));
  border: 1px solid rgba(255,255,255,0.09); border-radius: 14px;
  box-shadow: 0 14px 36px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.06);
  color: #f5f5fa; pointer-events: none;
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  opacity: 0; transform: translateY(-8px) scale(0.98);
  transition: opacity 0.2s ease, transform 0.2s ease;
}
#gvf-profile-notification.gvf-toast.is-in { opacity: 1; transform: translateY(0) scale(1); }
#gvf-profile-notification .gvf-toast-icon {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  font-size: 15px; font-weight: 800; line-height: 1;
  color: var(--gvf-toast-accent, #3b82f6);
  background: color-mix(in srgb, var(--gvf-toast-accent, #3b82f6) 18%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gvf-toast-accent, #3b82f6) 35%, transparent);
}
#gvf-profile-notification[data-kind="info"] .gvf-toast-icon { font-size: 16px; }
#gvf-profile-notification .gvf-toast-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
#gvf-profile-notification .gvf-toast-title {
  font-size: 13px; font-weight: 650; letter-spacing: 0.01em; color: #f5f5fa;
  line-height: 1.3; overflow-wrap: anywhere;
}
#gvf-profile-notification .gvf-toast-detail {
  font-size: 12px; font-weight: 500; color: var(--gvf-toast-accent, rgba(235,235,245,0.7));
  line-height: 1.35; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
}
#gvf-profile-notification[data-kind="info"] .gvf-toast-detail { color: rgba(235,235,245,0.72); }
#gvf-profile-notification .gvf-toast-bar {
  position: absolute; left: 0; bottom: 0; height: 2px; width: 100%;
  background: var(--gvf-toast-accent, #3b82f6); opacity: 0.85; transform-origin: left center;
}
@keyframes gvf-toast-time { from { transform: scaleX(1); } to { transform: scaleX(0); } }

/* own dropdown list for HUD selects (replaces the native popup) */
.gvf-hud-popup {
  position: fixed; z-index: 2147483647; box-sizing: border-box;
  display: flex; flex-direction: column; gap: 6px; padding: 6px;
  background: #1b1c24; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px;
  box-shadow: 0 16px 40px rgba(0,0,0,0.6);
  color: #e9e9f1; color-scheme: dark; user-select: none;
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
}
.gvf-hud-popup .gvf-pop-search {
  box-sizing: border-box; width: 100%; padding: 7px 10px; border-radius: 8px; outline: none;
  border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.06);
  color: #ececf3; font-family: inherit; font-size: 12px; font-weight: 500;
}
.gvf-hud-popup .gvf-pop-search:focus { border-color: var(--gvf-accent, #8b5cf6); }
.gvf-hud-popup .gvf-pop-list {
  overflow-y: auto; min-height: 0; flex: 1 1 auto;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.18) transparent;
}
.gvf-hud-popup .gvf-pop-list::-webkit-scrollbar { width: 8px; }
.gvf-hud-popup .gvf-pop-list::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.16); border-radius: 8px; }
.gvf-hud-popup .gvf-pop-group {
  padding: 8px 10px 4px; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  color: rgba(235,235,245,0.45);
}
.gvf-hud-popup .gvf-pop-item {
  padding: 6px 10px; border-radius: 7px; cursor: pointer;
  font-size: 12px; font-weight: 500; color: #e9e9f1;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  transition: background 0.12s ease;
}
.gvf-hud-popup .gvf-pop-item.in-group { padding-left: 18px; }
.gvf-hud-popup .gvf-pop-item:hover { background: rgba(255,255,255,0.07); }
.gvf-hud-popup .gvf-pop-item.is-sel {
  background: rgba(255,255,255,0.1); color: #fff;
  box-shadow: inset 3px 0 0 var(--gvf-accent, #8b5cf6);
}
.gvf-hud-popup .gvf-pop-item.is-disabled { opacity: 0.4; cursor: default; }
/* every dropdown of the script (HUDs + Config / LUT / Custom SVG / Expert windows): dark native popup */
.gvf-hud select, [id^="gvf-"] select { color-scheme: dark; }
.gvf-hud select option, .gvf-hud select optgroup,
[id^="gvf-"] select option, [id^="gvf-"] select optgroup {
  background-color: #1b1c24 !important; color: #ececf3 !important;
}
.gvf-hud .gvf-row .gvf-select { flex: 1 1 auto; min-width: 0; width: auto !important; }
.gvf-hud .gvf-row input.gvf-range { flex: 1 1 auto; min-width: 80px; }
.gvf-hud .gvf-row .gvf-lbl, .gvf-hud .gvf-row .gvf-val, .gvf-hud .gvf-row .gvf-icon-btn { flex: 0 0 auto; }
.gvf-hud .gvf-icon-btn { width: 28px !important; height: 26px !important; border-radius: 8px !important; }

.gvf-hud .gvf-box { background: transparent !important; box-shadow: none !important; padding: 2px !important; }
.gvf-hud .gvf-io-text {
  box-sizing: border-box !important;
  background: rgba(0,0,0,0.35) !important; color: #dfe7f1 !important;
  border: 1px solid rgba(255,255,255,0.08) !important; border-radius: 12px !important;
  padding: 10px !important; transition: border-color 0.15s ease;
}
.gvf-hud .gvf-io-text:focus { border-color: var(--gvf-accent) !important; }
.gvf-hud .gvf-btn {
  border-radius: 9px !important; padding: 6px 11px !important; border-width: 1px !important;
  font-size: 11px !important; font-weight: 600 !important; letter-spacing: 0.01em;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease !important;
}
.gvf-hud .gvf-btn:not(:disabled):hover { transform: translateY(-1px); }
.gvf-hud .gvf-btn:not(:disabled):active { transform: translateY(0) scale(0.97); }
.gvf-hud .gvf-status { font-size: 11px !important; font-weight: 500 !important; color: rgba(235,235,245,0.62) !important; padding: 0 2px; }
`;
        (document.head || document.documentElement).appendChild(st);
    }

    // HUD dropdowns: Chrome's native <select> popup is drawn wrongly on Windows for long lists with
    // optgroups (blank area at the bottom). The HUD selects open this own list instead. The <select>
    // stays the source of truth: picking an entry sets its value and fires the normal 'change' event,
    // so all existing change handlers keep working. Keyboard on the focused select still works natively.
    let _hudPopup = null;
    let _hudPopupCheckRaf = 0;
    function closeHudSelectPopup() {
        if (!_hudPopup) return;
        try { _hudPopup.el.remove(); } catch (_) { }
        try {
            _hudPopup.sel.removeEventListener('change', _hudPopup.onSelChange);
            _hudPopup.sel.removeEventListener('input', _hudPopup.onSelChange);
        } catch (_) { }
        _hudPopup = null;
    }
    // Close only if the select really moved / vanished. Many pages scroll something on their own all
    // the time (chat, carousels, players) or fire resize without a size change; that must not close it.
    function checkHudSelectPopupAnchor() {
        _hudPopupCheckRaf = 0;
        if (!_hudPopup) return;
        const sel = _hudPopup.sel;
        if (!sel.isConnected || !sel.getClientRects().length) { closeHudSelectPopup(); return; }
        const r = sel.getBoundingClientRect();
        const a = _hudPopup.anchor;
        if (Math.abs(r.left - a.left) > 4 || Math.abs(r.top - a.top) > 4
            || window.innerWidth !== a.vw || window.innerHeight !== a.vh) {
            closeHudSelectPopup();
        }
    }
    function scheduleHudSelectPopupCheck() {
        if (_hudPopup && !_hudPopupCheckRaf) _hudPopupCheckRaf = requestAnimationFrame(checkHudSelectPopupAnchor);
    }
    function openHudSelectPopup(sel, hud) {
        closeHudSelectPopup();

        const pop = document.createElement('div');
        pop.className = 'gvf-hud-popup';
        stopClicksOn(pop);
        const accent = getComputedStyle(hud).getPropertyValue('--gvf-accent').trim();
        if (accent) pop.style.setProperty('--gvf-accent', accent);
        stopEventsOn(pop);

        const entries = []; // { kind: 'group' | 'item', el, text, value }
        const list = document.createElement('div');
        list.className = 'gvf-pop-list';

        const addItem = (opt, inGroup) => {
            const it = document.createElement('div');
            it.className = 'gvf-pop-item' + (inGroup ? ' in-group' : '') + (opt.value === sel.value ? ' is-sel' : '');
            it.textContent = opt.textContent;
            it.title = opt.textContent;
            if (opt.disabled) it.classList.add('is-disabled');
            it.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (opt.disabled) return;
                closeHudSelectPopup();
                if (sel.value !== opt.value) {
                    sel.value = opt.value;
                    sel.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
            list.appendChild(it);
            const en = { kind: 'item', el: it, text: String(opt.textContent || '').toLowerCase(), value: opt.value };
            entries.push(en);
            return en;
        };

        Array.from(sel.children).forEach(ch => {
            if (ch.tagName === 'OPTGROUP') {
                const g = document.createElement('div');
                g.className = 'gvf-pop-group';
                g.textContent = ch.label;
                list.appendChild(g);
                const grp = { kind: 'group', el: g, text: String(ch.label || '').toLowerCase(), items: [] };
                entries.push(grp);
                Array.from(ch.children).forEach(o => { if (o.tagName === 'OPTION') grp.items.push(addItem(o, true)); });
            } else if (ch.tagName === 'OPTION') {
                addItem(ch, false);
            }
        });

        // Search field for long lists (e.g. LUT)
        const itemCount = entries.filter(e => e.kind === 'item').length;
        let search = null;
        if (itemCount > 12) {
            search = document.createElement('input');
            search.type = 'text';
            search.className = 'gvf-pop-search';
            search.placeholder = 'Search…';
            search.spellcheck = false;
            search.addEventListener('input', () => {
                const q = search.value.trim().toLowerCase();
                entries.forEach(en => {
                    if (en.kind === 'item') en.el.style.display = (!q || en.text.includes(q)) ? '' : 'none';
                });
                entries.forEach(en => {
                    if (en.kind !== 'group') return;
                    const groupHit = !!q && en.text.includes(q);
                    if (groupHit) en.items.forEach(i => { i.el.style.display = ''; });
                    const anyVisible = en.items.some(i => i.el.style.display !== 'none');
                    en.el.style.display = anyVisible ? '' : 'none';
                });
            });
            search.addEventListener('keydown', (e) => {
                e.stopPropagation(); // no site / script hotkeys while typing
                if (e.key === 'Escape') { closeHudSelectPopup(); try { sel.focus(); } catch (_) { } }
                if (e.key === 'Enter') {
                    const first = entries.find(en => en.kind === 'item' && en.el.style.display !== 'none' && !en.el.classList.contains('is-disabled'));
                    if (first) first.el.click();
                }
            });
            pop.appendChild(search);
        }
        pop.appendChild(list);

        // Same container as the HUD (stays visible in fullscreen)
        (hud.parentNode || document.body || document.documentElement).appendChild(pop);

        // Position: below the select if there is room, otherwise above; never off screen
        const r = sel.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight, margin = 8;
        const width = Math.min(Math.max(r.width, 240), 340, vw - margin * 2);
        const below = vh - r.bottom - margin, above = r.top - margin;
        const openBelow = below >= 220 || below >= above;
        const maxH = Math.max(120, Math.min(380, (openBelow ? below : above) - 6));
        pop.style.width = width + 'px';
        pop.style.maxHeight = maxH + 'px';
        pop.style.left = Math.round(Math.min(Math.max(margin, r.right - width), vw - width - margin)) + 'px';
        if (openBelow) pop.style.top = Math.round(r.bottom + 6) + 'px';
        else pop.style.bottom = Math.round(vh - r.top + 6) + 'px';

        const selItem = list.querySelector('.gvf-pop-item.is-sel');
        if (selItem) list.scrollTop = Math.max(0, selItem.offsetTop - list.clientHeight / 2 + selItem.offsetHeight / 2);
        // No auto-focus on the search field: the select keeps focus, so profiles / entries can be
        // picked right away (click or arrow keys) and the hotkeys keep working. Click into it to search.

        // Arrow keys on the focused select change its value natively: keep the highlight in sync
        const onSelChange = () => {
            let cur = null;
            entries.forEach(en => {
                if (en.kind !== 'item') return;
                const on = en.value === sel.value;
                en.el.classList.toggle('is-sel', on);
                if (on) cur = en.el;
            });
            if (cur && cur.style.display !== 'none') {
                const top = cur.offsetTop, bottom = top + cur.offsetHeight;
                if (top < list.scrollTop) list.scrollTop = top;
                else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
            }
        };
        sel.addEventListener('change', onSelChange);
        sel.addEventListener('input', onSelChange);

        _hudPopup = { el: pop, sel, onSelChange, anchor: { left: r.left, top: r.top, vw, vh } };
    }
    // HUD panels + script windows whose <select>s use the own dropdown list
    const HUD_SELECT_SCOPE = '.gvf-hud, #gvf-config-menu, #gvf-lut-config-menu, #gvf-custom-svg-modal, #gvf-expert-modal, #gvf-userProf-edit-window';
    function installHudCustomSelect() {
        if (window.__gvfHudCustomSelect) return;
        window.__gvfHudCustomSelect = true;
        // capture phase: runs before the page and before stopEventsOn() on the select
        document.addEventListener('mousedown', (e) => {
            const t = e.target;
            if (_hudPopup && t && _hudPopup.el.contains(t)) return; // click inside the list
            if (t && t.tagName === 'SELECT' && t.closest && !t.disabled) {
                const hud = t.closest(HUD_SELECT_SCOPE);
                if (hud) {
                    e.preventDefault(); // no native popup
                    if (_hudPopup && _hudPopup.sel === t) { closeHudSelectPopup(); return; }
                    try { t.focus({ preventScroll: true }); } catch (_) { }
                    openHudSelectPopup(t, hud);
                    return;
                }
            }
            closeHudSelectPopup();
        }, true);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeHudSelectPopup(); }, true);
        document.addEventListener('scroll', (e) => {
            // scrolling inside the list is fine; anything else only closes it if the select moved
            if (_hudPopup && !(e.target && e.target.nodeType === 1 && _hudPopup.el.contains(e.target))) scheduleHudSelectPopupCheck();
        }, true);
        window.addEventListener('resize', scheduleHudSelectPopupCheck);
        document.addEventListener('fullscreenchange', closeHudSelectPopup);
    }

    // Filled part of a themed slider: from the zero point (or min) to the current value
    function paintRange(rng) {
        if (!rng) return;
        const min = Number(rng.min), max = Number(rng.max), v = Number(rng.value);
        if (!(max > min) || !Number.isFinite(v)) return;
        const pct = (x) => ((clamp(x, min, max) - min) / (max - min)) * 100;
        const pz = pct(0), pv = pct(v);
        rng.style.setProperty('--gvf-a', Math.min(pz, pv).toFixed(2) + '%');
        rng.style.setProperty('--gvf-b', Math.max(pz, pv).toFixed(2) + '%');
    }

    // Overlay sliders (Ctrl+Alt+H / Ctrl+Alt+G): coalesce input events while dragging.
    // While dragging: value + label update instantly, only a light preview render runs (max once per frame,
    // SVG mode builds only the active combo filter). Storing (GM values + user profile, which also wakes the
    // sync listeners of other tabs/iframes) and the full filter rebuild run once when the drag ends.
    const _sliderPendingGm = new Map();
    let _sliderPreviewRaf = 0;
    let _sliderPersistTimer = null;
    let _sliderApplyOverlay = false;
    function renderSliderPreview() {
        _sliderPreviewRaf = 0;
        if (renderMode === 'gpu') {
            applyGpuFilter();
            return;
        }
        _svgActiveComboOnly = true;
        try {
            regenerateSvgImmediately();
        } finally {
            _svgActiveComboOnly = false;
        }
    }
    function flushSliderApply() {
        if (_sliderPreviewRaf) cancelAnimationFrame(_sliderPreviewRaf);
        _sliderPreviewRaf = 0;
        if (_sliderPersistTimer) clearTimeout(_sliderPersistTimer);
        _sliderPersistTimer = null;
        if (!_sliderPendingGm.size) return;
        _sliderPendingGm.forEach((v, k) => gmSet(k, v));
        _sliderPendingGm.clear();

        // Save current settings in active profile
        updateCurrentProfileSettings();

        if (renderMode === 'gpu') {
            applyGpuFilter();
        } else {
            regenerateSvgImmediately();
        }
        if (_sliderApplyOverlay) {
            _sliderApplyOverlay = false;
            scheduleOverlayUpdate();
        }
    }
    function scheduleSliderApply(gmKey, value, withOverlay = false) {
        _sliderPendingGm.set(gmKey, value);
        if (withOverlay) _sliderApplyOverlay = true;
        if (!_sliderPreviewRaf) _sliderPreviewRaf = requestAnimationFrame(renderSliderPreview);
        // fallback in case no 'change' event arrives (e.g. touch cancelled)
        if (_sliderPersistTimer) clearTimeout(_sliderPersistTimer);
        _sliderPersistTimer = setTimeout(flushSliderApply, 600);
    }
    function bindSliderFlush(rng) {
        // store + full rebuild immediately when the drag ends
        rng.addEventListener('change', flushSliderApply);
    }


    function readManagerPosition(key) {
        try {
            const raw = gmGet(key, null);
            if (raw && typeof raw === 'object') {
                const x = Number(raw.x);
                const y = Number(raw.y);
                if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
            }
        } catch (_) { }
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            const x = Number(parsed && parsed.x);
            const y = Number(parsed && parsed.y);
            if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
        } catch (_) { }
        return null;
    }

    function writeManagerPosition(key, pos) {
        if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) return;
        const safe = { x: Math.round(Number(pos.x)), y: Math.round(Number(pos.y)) };
        try { gmSet(key, safe); } catch (_) { }
        try { localStorage.setItem(key, JSON.stringify(safe)); } catch (_) { }
    }

    function clampManagerPosition(menu, x, y) {
        const rect = (menu && typeof menu.getBoundingClientRect === 'function') ? menu.getBoundingClientRect() : null;
        const width = rect && rect.width ? rect.width : (menu ? menu.offsetWidth : 0);
        const height = rect && rect.height ? rect.height : (menu ? menu.offsetHeight : 0);
        const vw = Math.max(document.documentElement ? document.documentElement.clientWidth : 0, window.innerWidth || 0);
        const vh = Math.max(document.documentElement ? document.documentElement.clientHeight : 0, window.innerHeight || 0);
        const margin = 12;
        const maxX = Math.max(margin, vw - width - margin);
        const maxY = Math.max(margin, vh - height - margin);
        return {
            x: clamp(Number(x) || margin, margin, maxX),
            y: clamp(Number(y) || margin, margin, maxY)
        };
    }

    function applyManagerPosition(menu, storageKey) {
        if (!menu) return;
        const stored = readManagerPosition(storageKey);
        const pos = stored
            ? clampManagerPosition(menu, stored.x, stored.y)
            : clampManagerPosition(menu, (window.innerWidth - menu.offsetWidth) / 2, (window.innerHeight - menu.offsetHeight) / 2);
        menu.style.left = pos.x + 'px';
        menu.style.top = pos.y + 'px';
        menu.style.transform = 'none';
    }

    function makeFloatingManagerDraggable(menu, header, storageKey) {
        if (!menu || !header || !storageKey) return;
        header.style.cursor = 'move';
        header.style.touchAction = 'none';

        let dragState = null;

        const finishDrag = () => {
            if (!dragState) return;
            const pos = clampManagerPosition(menu, parseFloat(menu.style.left), parseFloat(menu.style.top));
            menu.style.left = pos.x + 'px';
            menu.style.top = pos.y + 'px';
            menu.style.transform = 'none';
            writeManagerPosition(storageKey, pos);
            dragState = null;
        };

        const onPointerMove = (e) => {
            if (!dragState) return;
            const clientX = Number(e && e.clientX);
            const clientY = Number(e && e.clientY);
            if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
            const pos = clampManagerPosition(menu, clientX - dragState.offsetX, clientY - dragState.offsetY);
            menu.style.left = pos.x + 'px';
            menu.style.top = pos.y + 'px';
            menu.style.transform = 'none';
        };

        const onPointerUp = () => finishDrag();

        header.addEventListener('pointerdown', (e) => {
            if (!e || e.button !== 0) return;
            const target = e.target;
            if (target && typeof target.closest === 'function' && target.closest('button, input, select, textarea, a, label')) return;
            const rect = menu.getBoundingClientRect();
            dragState = {
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top
            };
            menu.style.transform = 'none';
            menu.style.left = rect.left + 'px';
            menu.style.top = rect.top + 'px';
            try { header.setPointerCapture(e.pointerId); } catch (_) { }
            e.preventDefault();
            e.stopPropagation();
        });

        header.addEventListener('pointermove', onPointerMove);
        header.addEventListener('pointerup', onPointerUp);
        header.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('resize', () => {
            const pos = clampManagerPosition(menu, parseFloat(menu.style.left), parseFloat(menu.style.top));
            menu.style.left = pos.x + 'px';
            menu.style.top = pos.y + 'px';
            menu.style.transform = 'none';
            writeManagerPosition(storageKey, pos);
        });
    }

    function mkMainOverlay() {
        const overlay = document.createElement('div');
        ensureHudTheme();
        overlay.className = 'gvf-video-overlay-main gvf-hud';
        stopClicksOn(overlay);
        overlay.style.cssText = `
      position: fixed;
      display: none;
      flex-direction: column;
      gap: 6px;
      margin-top: 15px;
      z-index: 2147483647;
      pointer-events: auto;
      opacity: 0.92;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      transform: translateZ(0);
      user-select: none;
    `;

        const top = document.createElement('div');
        top.className = 'gvf-top';
        top.style.cssText = `display:flex;align-items:center;justify-content: space-between;gap: 8px;`;

        const row = document.createElement('div');
        row.style.cssText = `display:flex; gap:6px; align-items:center;`;

        const profBadge = document.createElement('div');
        profBadge.className = 'gvf-prof-badge gvf-pill';
        profBadge.style.cssText = `
      padding: 4px 8px;border-radius: 10px;font-size: 11px;font-weight: 900;
      background: rgba(0,0,0,0.92);color: #eaeaea;
      box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;white-space: nowrap;
    `;

        const renderBadge = document.createElement('div');
        renderBadge.className = 'gvf-render-badge gvf-pill';
        renderBadge.style.cssText = `
      padding: 2px 6px;border-radius: 8px;font-size: 9px;font-weight: 900;
      background: rgba(0,0,0,0.92);color: #ffaa00;
      box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
      margin-left: 4px;
    `;
        renderBadge.textContent = renderMode === 'gpu' ? 'GPU' : 'SVG';

        const chipTitles = {
            base: 'Base tone (Ctrl+Alt+B)', moody: 'Dark & Moody (Ctrl+Alt+D)', teal: 'Teal & Orange (Ctrl+Alt+O)',
            vib: 'Vibrant (Ctrl+Alt+V)', hdr: 'HDR (Ctrl+Alt+P)', auto: 'Auto scene match (Ctrl+Alt+A)'
        };
        const mkBtn = (key, label) => {
            const el = document.createElement('div');
            el.className = 'gvf-chip';
            el.dataset.key = key;
            el.textContent = label;
            if (chipTitles[key]) el.title = chipTitles[key];
            el.style.cssText = `
        width: 24px;height: 24px;border-radius: 6px;background: #000;color: #666;
        display:flex;align-items:center;justify-content:center;
        font-size: 11px;font-weight: 800;
        box-shadow: 0 0 0 1px rgba(255,255,255,0.18) inset;
        text-shadow: 0 1px 1px rgba(0,0,0,0.6);
      `;
            return el;
        };

        row.appendChild(mkBtn('base', 'B'));
        row.appendChild(mkBtn('moody', 'D'));
        row.appendChild(mkBtn('teal', 'O'));
        row.appendChild(mkBtn('vib', 'V'));
        row.appendChild(mkBtn('hdr', 'P'));
        row.appendChild(mkBtn('auto', 'A'));
        top.appendChild(row);

        const badgeRow = document.createElement('div');

        badgeRow.style.cssText = `display:flex;align-items:center;gap:4px;`;
        badgeRow.appendChild(profBadge);
        badgeRow.appendChild(renderBadge);
        top.appendChild(badgeRow);

        overlay.appendChild(top);

        const sliderTitles = {
            SL: 'Sharpen (+) / Soften (-)', SR: 'Sharpen radius', BL: 'Black level', WL: 'White level',
            DN: 'Denoise (+) / Grain (-)', HDR: 'HDR'
        };
        const mkSliderRow = (name, labelText, min, max, step, getVal, setVal, gmKey, snapZero, fmt = v => Number(v).toFixed(1)) => {
            const wrap = document.createElement('div');
            wrap.className = 'gvf-row';
            wrap.style.cssText = `
        display:flex;align-items:center;gap:8px;padding: 6px 8px;border-radius: 10px;
        background: rgba(0,0,0,0.92);box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
      `;
            if (sliderTitles[name]) wrap.title = sliderTitles[name];

            const lbl = document.createElement('div');
            lbl.className = 'gvf-lbl';
            lbl.textContent = labelText;
            lbl.style.cssText = `min-width: 36px;text-align:center;font-size: 11px;font-weight: 900;color:#cfcfcf;`;

            const rng = document.createElement('input');
            rng.className = 'gvf-range';
            rng.type = 'range';
            rng.min = String(min);
            rng.max = String(max);
            rng.step = String(step);
            rng.value = String(getVal());
            rng.dataset.gvfRange = name;
            rng.style.cssText = `width: 210px; height: 18px; accent-color: #fff;`;
            paintRange(rng);

            const val = document.createElement('div');
            val.className = 'gvf-val';
            val.dataset.gvfVal = name;
            val.textContent = fmt(getVal());
            val.style.cssText = `width: 52px;text-align:right;font-size: 11px;font-weight: 900;color:#e6e6e6;`;

            stopEventsOn(rng);

            rng.addEventListener('input', () => {
                let v = clamp(parseFloat(rng.value), min, max);
                if (snapZero) v = snap0(v, Math.max(0.005, Number(step) / 2));
                v = roundTo(v, step);

                setVal(v);
                rng.value = String(getVal());
                paintRange(rng);
                val.textContent = fmt(getVal());

                if (gmKey === K.HDR && getVal() !== 0) _sliderPendingGm.set(K.HDR_LAST, getVal());
                scheduleSliderApply(gmKey, getVal());
            });
            bindSliderFlush(rng);

            wrap.appendChild(lbl);
            wrap.appendChild(rng);
            wrap.appendChild(val);
            return wrap;
        };

        overlay.appendChild(mkSliderRow('SL', 'SL', -2, 2, 0.01, () => normSL(), (v) => { sl = v; }, K.SL, true, v => Number(v).toFixed(2)));
        overlay.appendChild(mkSliderRow('SR', 'SR', -2, 2, 0.01, () => normSR(), (v) => { sr = v; }, K.SR, true, v => Number(v).toFixed(2)));
        overlay.appendChild(mkSliderRow('BL', 'BL', -2, 2, 0.01, () => normBL(), (v) => { bl = v; }, K.BL, true, v => Number(v).toFixed(2)));
        overlay.appendChild(mkSliderRow('WL', 'WL', -2, 2, 0.01, () => normWL(), (v) => { wl = v; }, K.WL, true, v => Number(v).toFixed(2)));
        {
            const dnRow = mkSliderRow('DN', 'DN', -1.5, 1.5, 0.01, () => normDN(), (v) => { dn = v; }, K.DN, true, v => Number(v).toFixed(2));
            if (isFirefox()) {
                const rng = dnRow.querySelector('input[type="range"]');
                if (rng) {
                    rng.disabled = true;
                    rng.title = 'DN (Depth/Denoise) is not supported in Firefox.';
                    rng.style.opacity = '0.35';
                    rng.style.cursor = 'not-allowed';
                }
                dnRow.title = 'DN (Depth/Denoise) is not supported in Firefox.';
                dnRow.style.opacity = '0.45';
            }
            overlay.appendChild(dnRow);
        }
        overlay.appendChild(mkSliderRow('HDR', 'HDR', -1.0, 2.0, 0.01, () => normHDR(), (v) => { hdr = v; }, K.HDR, true, v => Number(v).toFixed(2)));

        (document.body || document.documentElement).appendChild(overlay);
        return overlay;
    }

    function mkGradingOverlay() {
        const overlay = document.createElement('div');
        ensureHudTheme();
        overlay.className = 'gvf-video-overlay-grade gvf-hud';
        stopClicksOn(overlay);
        overlay.style.cssText = `
      position: fixed;display: none;flex-direction: column;gap: 6px;z-index: 2147483647;
      pointer-events: auto;opacity: 0.92;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      transform: translateZ(0);user-select: none;
      width: 340px;
      max-height: 90vh;
      overflow-y: auto;
    `;

        const head = document.createElement('div');
        head.className = 'gvf-head';
        head.style.cssText = `
      display:flex;justify-content: space-between;align-items:center;
      padding: 6px 8px;border-radius: 10px;background: rgba(0,0,0,0.92);
      box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
    `;

        const title = document.createElement('div');
        title.className = 'gvf-title';
        title.textContent = 'Grading & RGB Gain';
        title.style.cssText = `font-size:11px; font-weight:900; color:#eaeaea;`;
        head.appendChild(title);

        const headTag = document.createElement('div');
        headTag.className = 'gvf-tag';
        headTag.textContent = 'CTRL+ALT+G';
        head.appendChild(headTag);
        overlay.appendChild(head);

        const mkRow = (name, labelText, keyGet, keySet, gmKey) => {
            const wrap = document.createElement('div');
            wrap.className = 'gvf-row';
            wrap.style.cssText = `
        display:flex;align-items:center;gap:8px;padding: 6px 8px;border-radius: 10px;
        background: rgba(0,0,0,0.92);box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
      `;

            const lbl = document.createElement('div');
            lbl.className = 'gvf-lbl';
            lbl.textContent = labelText;
            lbl.style.cssText = `
        min-width: 100px;text-align:left;font-size: 11px;font-weight: 900;
        color:#cfcfcf;padding-left: 2px;
      `;

            const rng = document.createElement('input');
            rng.className = 'gvf-range';
            rng.type = 'range';
            rng.min = '-10';
            rng.max = '10';
            rng.step = '0.1';
            rng.value = String(keyGet());
            rng.dataset.gvfRange = name;
            rng.style.cssText = `width: 120px; height: 18px; accent-color: #fff;`;
            paintRange(rng);

            const val = document.createElement('div');
            val.className = 'gvf-val';
            val.dataset.gvfVal = name;
            val.textContent = Number(keyGet()).toFixed(1);
            val.style.cssText = `width: 54px;text-align:right;font-size: 11px;font-weight: 900;color:#e6e6e6;`;

            stopEventsOn(rng);

            rng.addEventListener('input', () => {
                const v = normU(parseFloat(rng.value));
                keySet(v);
                rng.value = String(keyGet());
                paintRange(rng);
                val.textContent = Number(keyGet()).toFixed(1);
                scheduleSliderApply(gmKey, keyGet(), true);
            });
            bindSliderFlush(rng);

            wrap.appendChild(lbl);
            wrap.appendChild(rng);
            wrap.appendChild(val);
            return wrap;
        };

        const mkRGBRow = (name, labelText, keyGet, keySet, gmKey, color) => {
            const wrap = document.createElement('div');
            wrap.className = 'gvf-row';
            wrap.style.cssText = `
        display:flex;align-items:center;gap:8px;padding: 6px 8px;border-radius: 10px;
        background: rgba(0,0,0,0.92);box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
      `;

            const lbl = document.createElement('div');
            lbl.className = 'gvf-lbl';
            lbl.textContent = labelText;
            lbl.style.cssText = `
        min-width: 100px;text-align:left;font-size: 11px;font-weight: 900;
        color:${color};padding-left: 2px;
      `;
            lbl.style.setProperty('--gvf-lbl-color', color);

            const rng = document.createElement('input');
            rng.className = 'gvf-range';
            rng.type = 'range';
            rng.min = '0';
            rng.max = '255';
            rng.step = '1';
            rng.value = String(keyGet());
            rng.dataset.gvfRange = name;
            rng.style.cssText = `width: 120px; height: 18px; accent-color: ${color};`;
            rng.style.setProperty('--gvf-accent', color);
            rng.style.setProperty('--gvf-accent-glow', color + '73');
            paintRange(rng);

            const val = document.createElement('div');
            val.className = 'gvf-val';
            val.dataset.gvfVal = name;
            val.textContent = String(Math.round(keyGet()));
            val.style.cssText = `width: 54px;text-align:right;font-size: 11px;font-weight: 900;color:${color};`;
            val.style.setProperty('--gvf-val-color', color);

            stopEventsOn(rng);

            rng.addEventListener('input', () => {
                const v = normRGB(parseFloat(rng.value));
                keySet(v);
                rng.value = String(keyGet());
                paintRange(rng);
                val.textContent = String(Math.round(keyGet()));
                scheduleSliderApply(gmKey, keyGet(), true);
            });
            bindSliderFlush(rng);

            wrap.appendChild(lbl);
            wrap.appendChild(rng);
            wrap.appendChild(val);
            return wrap;
        };

        overlay.appendChild(mkRow('U_CONTRAST', 'Contrast', () => normU(u_contrast), (v) => { u_contrast = v; }, K.U_CONTRAST));
        overlay.appendChild(mkRow('U_BLACK', 'Black Level', () => normU(u_black), (v) => { u_black = v; }, K.U_BLACK));
        overlay.appendChild(mkRow('U_WHITE', 'White Level', () => normU(u_white), (v) => { u_white = v; }, K.U_WHITE));
        overlay.appendChild(mkRow('U_HIGHLIGHTS', 'Highlights', () => normU(u_highlights), (v) => { u_highlights = v; }, K.U_HIGHLIGHTS));
        overlay.appendChild(mkRow('U_SHADOWS', 'Shadows', () => normU(u_shadows), (v) => { u_shadows = v; }, K.U_SHADOWS));
        overlay.appendChild(mkRow('U_SAT', 'Saturation', () => normU(u_sat), (v) => { u_sat = v; }, K.U_SAT));
        overlay.appendChild(mkRow('U_VIB', 'Vibrance', () => normU(u_vib), (v) => { u_vib = v; }, K.U_VIB));
        overlay.appendChild(mkRow('U_SHARP', 'Sharpen', () => normU(u_sharp), (v) => { u_sharp = v; }, K.U_SHARP));
        overlay.appendChild(mkRow('U_GAMMA', 'Gamma', () => normU(u_gamma), (v) => { u_gamma = v; }, K.U_GAMMA));
        overlay.appendChild(mkRow('U_GRAIN', 'Grain (Banding)', () => normU(u_grain), (v) => { u_grain = v; }, K.U_GRAIN));
        overlay.appendChild(mkRow('U_HUE', 'Hue Correction', () => normU(u_hue), (v) => { u_hue = v; }, K.U_HUE));

        const sep = document.createElement('div');
        sep.className = 'gvf-sep';
        sep.style.cssText = `height:1px;background:rgba(255,255,255,0.14);margin:8px 0;`;
        overlay.appendChild(sep);

        overlay.appendChild(mkRGBRow('U_R_GAIN', 'R Gain (0-255)', () => normRGB(u_r_gain), (v) => { u_r_gain = v; }, K.U_R_GAIN, '#ff6b6b'));
        overlay.appendChild(mkRGBRow('U_G_GAIN', 'G Gain (0-255)', () => normRGB(u_g_gain), (v) => { u_g_gain = v; }, K.U_G_GAIN, '#6bff6b'));
        overlay.appendChild(mkRGBRow('U_B_GAIN', 'B Gain (0-255)', () => normRGB(u_b_gain), (v) => { u_b_gain = v; }, K.U_B_GAIN, '#6b6bff'));

        // Add color blindness filter dropdown
        const cbSep = document.createElement('div');
        cbSep.className = 'gvf-sep';
        cbSep.style.cssText = `height:1px;background:rgba(255,255,255,0.14);margin:8px 0;`;
        overlay.appendChild(cbSep);

        const cbSection = document.createElement('div');
        cbSection.className = 'gvf-row';
        cbSection.style.cssText = `
      display:flex;align-items:center;gap:8px;padding: 6px 8px;border-radius: 10px;
      background: rgba(0,0,0,0.92);box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
      margin-top: 4px;
    `;

        const cbLabel = document.createElement('div');
        cbLabel.className = 'gvf-lbl';
        cbLabel.textContent = 'Color Blind';
        cbLabel.style.cssText = `
      min-width: 100px;text-align:left;font-size: 11px;font-weight: 900;
      color:#cfcfcf;padding-left: 2px;
    `;

        const cbSelect = document.createElement('select');
        cbSelect.className = 'gvf-select';
        cbSelect.dataset.gvfSelect = 'cb_filter';
        cbSelect.style.cssText = `
      width: 120px;background: rgba(30,30,30,0.9);color: #eaeaea;
      border: 1px solid rgba(255,255,255,0.2);border-radius: 6px;
      padding: 4px;font-size: 11px;font-weight: 900;cursor: pointer;
    `;

        const options = [
            { value: 'none', text: 'None' },
            { value: 'protanopia', text: 'Protanopia (Red-Green)' },
            { value: 'deuteranopia', text: 'Deuteranopia (Green-Red)' },
            { value: 'tritanomaly', text: 'Tritanomaly (Blue-Yellow)' }
        ];

        options.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if (opt.value === cbFilter) {
                option.selected = true;
            }
            cbSelect.appendChild(option);
        });

        stopEventsOn(cbSelect);

        cbSelect.addEventListener('change', () => {
            const newVal = cbSelect.value;
            if (newVal === cbFilter) return;

            cbFilter = newVal;
            gmSet(K.CB_FILTER, cbFilter);
            log('Color blindness filter:', cbFilter);

            // Save current settings in active profile
            updateCurrentProfileSettings();

            if (renderMode === 'gpu') {
                applyGpuFilter();
            } else {
                regenerateSvgImmediately();
            }
            scheduleOverlayUpdate();
        });

        const cbHint = document.createElement('div');

        cbSection.appendChild(cbLabel);
        cbSection.appendChild(cbSelect);
        cbSection.appendChild(cbHint);
        overlay.appendChild(cbSection);

        // Add LUT dropdown + manager button (below Color Blind)
            const lutSection = document.createElement('div');
            lutSection.className = 'gvf-row';
            lutSection.style.cssText = `
          display:flex;align-items:center;gap:8px;padding: 6px 8px;border-radius: 10px;
          background: rgba(0,0,0,0.92);box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
          margin-top: 6px;
        `;

            const lutLabel = document.createElement('div');
            lutLabel.className = 'gvf-lbl';
            lutLabel.textContent = 'LUT';
            lutLabel.style.cssText = `
          min-width: 100px;text-align:left;font-size: 11px;font-weight: 900;
          color:#cfcfcf;padding-left: 2px;
        `;

            const lutSelect = document.createElement('select');
            lutSelect.className = 'gvf-select';
            lutSelect.dataset.gvfSelect = 'lut_profile';
            lutSelect.style.cssText = `
          width: 180px;background: rgba(30,30,30,0.9);color: #eaeaea;
          border: 1px solid rgba(255,255,255,0.2);border-radius: 6px;
          padding: 4px;font-size: 11px;font-weight: 900;cursor: pointer;
        `;

            const lutPlus = document.createElement('button');
            lutPlus.type = 'button';
            lutPlus.textContent = '+';
            lutPlus.title = 'Open LUT Profile Manager';
            lutPlus.className = 'gvf-icon-btn';
            lutPlus.style.cssText = `
          width: 28px;height: 24px;display:flex;align-items:center;justify-content:center;
          border-radius: 6px;cursor:pointer;
          background: rgba(255, 138, 0, 0.22);
          color: #ffd7a6;
          border: 1px solid rgba(255, 138, 0, 0.55);
          font-weight: 900;
        `;

            stopEventsOn(lutSelect);
            stopEventsOn(lutPlus);


            // Expose for immediate sync/apply
            lutSelectEl = lutSelect;
            const refreshLutDropdown = () => {
                while (lutSelect.firstChild) lutSelect.removeChild(lutSelect.firstChild);

                const optNone = document.createElement('option');
                optNone.value = 'none';
                optNone.textContent = 'None';
                lutSelect.appendChild(optNone);

                const list = Array.isArray(lutProfiles) ? lutProfiles.slice() : [];
                const normGroup = (g) => {
                    const s = String(g || '').trim();
                    return s ? s : '';
                };

                // group -> profiles
                const groups = new Map();
                for (const p of list) {
                    const g = normGroup(p && p.group);
                    if (!groups.has(g)) groups.set(g, []);
                    groups.get(g).push(p);
                }

                // sort groups + members
                const groupNames = Array.from(groups.keys()).sort((a, b) => {
                    if (a === '' && b !== '') return 1; // ungrouped last
                    if (b === '' && a !== '') return -1;
                    return a.localeCompare(b);
                });

                for (const g of groupNames) {
                    const arr = groups.get(g) || [];
                    arr.sort((a, b) => String(a.name).localeCompare(String(b.name)));

                    if (g) {
                        const og = document.createElement('optgroup');
                        og.label = g;
                        for (const p of arr) {
                            const o = document.createElement('option');
                            o.value = lutKeyFromProfile(p);
                            o.textContent = String(p.name);
                            og.appendChild(o);
                        }
                        lutSelect.appendChild(og);
                    } else {
                        // Ungrouped
                        for (const p of arr) {
                            const o = document.createElement('option');
                            o.value = lutKeyFromProfile(p);
                            o.textContent = String(p.name);
                            lutSelect.appendChild(o);
                        }
                    }
                }

                lutSelect.value = String(activeLutProfileKey || 'none');
            };


            refreshLutDropdownFn = refreshLutDropdown;
            refreshLutDropdown();

            lutSelect.addEventListener('change', () => {
                const v = String(lutSelect.value || 'none');
                if (v === String(activeLutProfileKey || 'none')) return;
                setActiveLutProfile(v);
            });

            lutPlus.addEventListener('click', () => {
                toggleLutConfigMenu();
                refreshLutDropdown();
            });

            lutSection.appendChild(lutLabel);
            lutSection.appendChild(lutSelect);
            lutSection.appendChild(lutPlus);
            overlay.appendChild(lutSection);

        // ---- Custom SVG Codes ----
        const svgCodesSep = document.createElement('div');
        svgCodesSep.style.cssText = `height:1px;background:rgba(255,255,255,0.14);margin:8px 0;`;
        overlay.appendChild(svgCodesSep);

        const svgCodesRow = document.createElement('div');
        svgCodesRow.style.cssText = `display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:rgba(0,0,0,0.92);box-shadow:0 0 0 1px rgba(255,255,255,0.14) inset;margin-top:4px;`;

        const svgCodesLabel = document.createElement('div');
        svgCodesLabel.textContent = 'SVG/WebGL Codes';
        svgCodesLabel.style.cssText = `min-width:100px;text-align:left;font-size:11px;font-weight:900;color:#cfcfcf;padding-left:2px;`;

        const svgCodesBtn = document.createElement('button');
        svgCodesBtn.textContent = '⬡ Manage';
        svgCodesBtn.style.cssText = `width:96px;padding:4px 12px;background:rgba(100,180,255,0.18);color:#a0d4ff;border:1px solid rgba(100,180,255,0.45);border-radius:6px;font-size:11px;font-weight:900;cursor:pointer;transition:background 0.15s;`;
        svgCodesBtn.addEventListener('mouseenter', () => { svgCodesBtn.style.background = 'rgba(100,180,255,0.32)'; });
        svgCodesBtn.addEventListener('mouseleave', () => { svgCodesBtn.style.background = 'rgba(100,180,255,0.18)'; });
        if (isFirefox()) {
            svgCodesBtn.disabled = true;
            svgCodesBtn.title = 'Custom Filter Codes are not supported in Firefox (WebGL2 limitations).';
            svgCodesBtn.style.opacity = '0.4';
            svgCodesBtn.style.cursor = 'not-allowed';
        } else {
            svgCodesBtn.addEventListener('click', () => openCustomSvgModal());
        }

        const svgCodesCount = document.createElement('div');
        svgCodesCount.id = 'gvf-svg-codes-count';
        svgCodesCount.style.cssText = `font-size:10px;font-weight:900;color:#6ca8ff;opacity:0.85;`;
        const activeCount = customSvgCodes.filter(e => e.enabled).length;
        svgCodesCount.textContent = customSvgCodes.length ? `${activeCount}/${customSvgCodes.length} active` : '';

        svgCodesRow.appendChild(svgCodesLabel);
        svgCodesRow.appendChild(svgCodesBtn);
        svgCodesRow.appendChild(svgCodesCount);
        overlay.appendChild(svgCodesRow);

        const svgUpscaleRow = document.createElement('div');
        svgUpscaleRow.style.cssText = svgCodesRow.style.cssText;
        const svgUpscaleLabel = document.createElement('div');
        svgUpscaleLabel.textContent = 'SVG Detail Enhancer';
        svgUpscaleLabel.style.cssText = svgCodesLabel.style.cssText;
        const svgUpscaleBtn = document.createElement('button');
        svgUpscaleBtn.textContent = '⬡ Settings';
        svgUpscaleBtn.title = 'Open SVG Detail Enhancer settings';
        svgUpscaleBtn.style.cssText = 'width:96px;padding:4px 12px;background:rgba(139,92,246,0.18);color:#c4b5fd;border:1px solid rgba(139,92,246,0.5);border-radius:6px;font-size:11px;font-weight:900;cursor:pointer;transition:background 0.15s;';
        svgUpscaleBtn.addEventListener('mouseenter', () => { svgUpscaleBtn.style.background = 'rgba(139,92,246,0.32)'; });
        svgUpscaleBtn.addEventListener('mouseleave', () => { svgUpscaleBtn.style.background = 'rgba(139,92,246,0.18)'; });
        svgUpscaleBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); wsOpenModal(); });
        svgUpscaleRow.append(svgUpscaleLabel, svgUpscaleBtn);
        overlay.appendChild(svgUpscaleRow);



        (document.body || document.documentElement).appendChild(overlay);
        return overlay;
    }

    // -------------------------
    // Expert Settings modal (IO HUD -> Expert)
    // Edits the GVF_*_SETTINGS blocks live, see GVF_EXPERT_TARGETS / saveExpertSettings
    // -------------------------
    const EXPERT_MODAL_ID = 'gvf-expert-modal';

    // UI description of every setting: type num | bool | rgb | mat3
    const GVF_EXPERT_UI = [
        {
            section: 'Grading HUD', name: 'GVF_CONTRAST_SETTINGS', title: 'Contrast', hotkey: 'Ctrl+Alt+G',
            desc: 'S-curve around a pivot tone. Black, white and the pivot stay fixed, nothing is clipped.',
            fields: [
                { k: 'higherIsMore', label: 'Higher = more contrast', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.005, max: 0.09, step: 0.005, desc: 'How much each slider step changes the contrast.' },
                { k: 'min', label: 'Lowest contrast', type: 'num', min: 0.1, max: 1, step: 0.01, desc: 'Limit for the flattest curve (slider at the low end).' },
                { k: 'max', label: 'Highest contrast', type: 'num', min: 1, max: 1.95, step: 0.01, desc: 'Limit for the steepest curve (slider at the high end).' },
                { k: 'pivot', label: 'Pivot tone', type: 'num', min: 0.2, max: 0.8, step: 0.01, desc: 'Tone that stays fixed. Lower = contrast turns around darker tones (good for dark videos).' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_BLACK_SETTINGS', title: 'Black Level', hotkey: 'Ctrl+Alt+G',
            desc: 'Black point like in a levels tool: deepen or lift the blacks.',
            fields: [
                { k: 'higherIsDarker', label: 'Higher = deeper blacks', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Shift per step', type: 'num', min: 0.002, max: 0.03, step: 0.001, desc: 'How far each slider step moves the black point.' },
                { k: 'maxOffset', label: 'Max shift', type: 'num', min: 0.02, max: 0.3, step: 0.01, desc: 'Limit of the black point shift in both directions.' },
                { k: 'softness', label: 'Softness', type: 'num', min: 0, max: 0.2, step: 0.01, desc: 'Smooth transition into black instead of a hard cut. 0 = hard.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_WHITE_SETTINGS', title: 'White Level', hotkey: 'Ctrl+Alt+G',
            desc: 'White point like in a levels tool: brighten or lower the whites.',
            fields: [
                { k: 'higherIsBrighter', label: 'Higher = brighter whites', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Shift per step', type: 'num', min: 0.002, max: 0.03, step: 0.001, desc: 'How far each slider step moves the white point.' },
                { k: 'maxOffset', label: 'Max shift', type: 'num', min: 0.02, max: 0.3, step: 0.01, desc: 'Limit of the white point shift in both directions.' },
                { k: 'softness', label: 'Softness', type: 'num', min: 0, max: 0.2, step: 0.01, desc: 'Smooth transition into white instead of a hard cut. 0 = hard.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_HIGHLIGHTS_SETTINGS', title: 'Highlights', hotkey: 'Ctrl+Alt+G',
            desc: 'Tone curve for bright tones only. Black and white stay fixed.',
            fields: [
                { k: 'higherIsBrighter', label: 'Higher = brighter highlights', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.002, max: 0.03, step: 0.001, desc: 'How much each slider step brightens or darkens the highlights.' },
                { k: 'power', label: 'Focus', type: 'num', min: 1, max: 8, step: 0.5, desc: 'Higher = only the very brightest tones are affected.' },
                { k: 'threshold', label: 'Start tone', type: 'num', min: 0, max: 0.9, step: 0.01, desc: 'Tones below this stay completely untouched. 0 = whole range.' },
                { k: 'maxDarken', label: 'Max darkening', type: 'num', min: 0, max: 0.6, step: 0.01, desc: 'Strongest allowed darkening of the highlights.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_SHADOWS_SETTINGS', title: 'Shadows', hotkey: 'Ctrl+Alt+G',
            desc: 'Tone curve for dark tones only. Black and white stay fixed.',
            fields: [
                { k: 'higherIsDarker', label: 'Higher = darker shadows', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.002, max: 0.03, step: 0.001, desc: 'How much each slider step darkens or lifts the shadows.' },
                { k: 'power', label: 'Focus', type: 'num', min: 1, max: 8, step: 0.5, desc: 'Higher = only the very darkest tones are affected.' },
                { k: 'threshold', label: 'End tone', type: 'num', min: 0.1, max: 1, step: 0.01, desc: 'Tones above this stay completely untouched. 1 = whole range.' },
                { k: 'maxBrighten', label: 'Max lifting', type: 'num', min: 0, max: 0.6, step: 0.01, desc: 'Strongest allowed lifting of the shadows.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_SATURATION_SETTINGS', title: 'Saturation', hotkey: 'Ctrl+Alt+G',
            desc: 'Saturation curve: muted colors get the full boost, vivid colors less, so nothing clips.',
            fields: [
                { k: 'higherIsMore', label: 'Higher = more color', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.01, max: 0.1, step: 0.005, desc: 'How much each slider step changes the color strength.' },
                { k: 'min', label: 'Lowest saturation', type: 'num', min: 0, max: 1, step: 0.01, desc: 'Limit when reducing color. 0 = can go fully grey.' },
                { k: 'max', label: 'Highest saturation', type: 'num', min: 1, max: 2, step: 0.01, desc: 'Limit of the boost for muted colors.' },
                { k: 'power', label: 'Vivid color protection', type: 'num', min: 0, max: 4, step: 0.1, desc: '0 = all colors boosted equally (may clip). Higher = vivid colors are protected more.' },
                { k: 'desaturateEvenly', label: 'Desaturate evenly', type: 'bool', desc: 'On: lowering removes color from all colors equally. Off: vivid colors keep more color.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_VIBRANCE_SETTINGS', title: 'Vibrance', hotkey: 'Ctrl+Alt+G',
            desc: 'Boosts mainly the muted colors, vivid colors and skin tones stay natural.',
            fields: [
                { k: 'higherIsMore', label: 'Higher = more vibrance', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.01, max: 0.1, step: 0.005, desc: 'How much each slider step changes the muted colors.' },
                { k: 'min', label: 'Lowest vibrance', type: 'num', min: 0, max: 1, step: 0.01, desc: 'Limit when reducing vibrance.' },
                { k: 'max', label: 'Highest vibrance', type: 'num', min: 1, max: 2, step: 0.01, desc: 'Limit of the boost for muted colors.' },
                { k: 'power', label: 'Focus on muted colors', type: 'num', min: 0.5, max: 6, step: 0.1, desc: 'Higher = only the most muted colors are boosted.' },
                { k: 'skinProtect', label: 'Skin protection', type: 'num', min: 0, max: 1, step: 0.05, desc: '0 = off, 1 = skin tones are not changed at all.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_GAMMA_SETTINGS', title: 'Gamma', hotkey: 'Ctrl+Alt+G',
            desc: 'Brightens or darkens the midtones. Black and white stay fixed.',
            fields: [
                { k: 'higherIsBrighter', label: 'Higher = brighter midtones', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Strength per step', type: 'num', min: 0.005, max: 0.08, step: 0.005, desc: 'How much each slider step changes the midtones.' },
                { k: 'min', label: 'Darkest midtones', type: 'num', min: 0.3, max: 1, step: 0.01, desc: 'Lower limit of the gamma value.' },
                { k: 'max', label: 'Brightest midtones', type: 'num', min: 1, max: 3, step: 0.01, desc: 'Upper limit of the gamma value.' },
                { k: 'maxShadowSlope', label: 'Shadow noise protection', type: 'num', min: 0, max: 6, step: 0.1, desc: 'Limits how hard near-black tones are lifted (less visible noise). 0 = off.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_SHARPEN_SETTINGS', title: 'Sharpen', hotkey: 'Ctrl+Alt+G',
            desc: 'Detail curve on brightness: real details get sharper, noise and halos are kept low.',
            fields: [
                { k: 'higherIsSharper', label: 'Higher = sharper', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'maxAmount', label: 'Strength at +10', type: 'num', min: 0.2, max: 4, step: 0.1, desc: 'Edge boost at the highest slider value.' },
                { k: 'lightHalo', label: 'Bright halos', type: 'num', min: 0, max: 1, step: 0.05, desc: 'Strength of the brightening side of edges. Lower = fewer bright halos.' },
                { k: 'darkHalo', label: 'Dark halos', type: 'num', min: 0, max: 1, step: 0.05, desc: 'Strength of the darkening side of edges. Lower = fewer dark outlines.' },
                { k: 'skinProtect', label: 'Skin protection', type: 'num', min: 0, max: 1, step: 0.05, desc: 'Less sharpening on skin (pores, blemishes). 0 = off.' },
                { k: 'noiseThreshold', label: 'Noise threshold', type: 'num', min: 0, max: 0.05, step: 0.001, desc: 'Details smaller than this are not sharpened (noise, compression). 0 = off.' },
                { k: 'maxChange', label: 'Max change', type: 'num', min: 0.02, max: 0.4, step: 0.01, desc: 'Soft limit of the brightness change per pixel (prevents halos).' },
                { k: 'svgRadius', label: 'Detail radius (SVG)', type: 'num', min: 0.3, max: 3, step: 0.1, desc: 'SVG mode: size of the details that are sharpened, in pixels.' },
                { k: 'svgMaxSoften', label: 'Soften radius (SVG)', type: 'num', min: 0.2, max: 4, step: 0.1, desc: 'SVG mode: blur radius at -10, in pixels.' },
                { k: 'webglPerStep', label: 'Strength per step (WebGL)', type: 'num', min: 0.02, max: 0.3, step: 0.01, desc: 'WebGL: sharpening per slider step.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_GRAIN_SETTINGS', title: 'Grain (Banding)', hotkey: 'Ctrl+Alt+G',
            desc: 'Fine noise that hides color banding. Black and white stay clean.',
            fields: [
                { k: 'higherIsMore', label: 'Higher = more grain', type: 'bool', desc: 'Slider direction. Off reverses the slider.' },
                { k: 'perStep', label: 'Amount per step', type: 'num', min: 0.002, max: 0.04, step: 0.001, desc: 'How much grain each slider step adds.' },
                { k: 'power', label: 'Focus', type: 'num', min: 0, max: 4, step: 0.1, desc: 'Higher = grain only around the peak tone. 0 = even on all tones.' },
                { k: 'peak', label: 'Peak tone', type: 'num', min: 0.2, max: 0.8, step: 0.01, desc: 'Brightness with the strongest grain. Lower = more grain in the shadows.' },
                { k: 'colorAmount', label: 'Color grain', type: 'num', min: 0, max: 1, step: 0.05, desc: '0 = grey grain, 1 = full color grain like film.' },
                { k: 'svgStrength', label: 'Strength (SVG)', type: 'num', min: 0.2, max: 4, step: 0.1, desc: 'SVG mode: grain strength, to match the WebGL look.' },
                { k: 'svgFrequency', label: 'Fineness (SVG)', type: 'num', min: 0.2, max: 2, step: 0.05, desc: 'SVG mode: grain size. Higher = finer grain.' }
            ]
        },
        {
            section: 'Grading HUD', name: 'GVF_HUE_SETTINGS', title: 'Hue Correction', hotkey: 'Ctrl+Alt+G',
            desc: 'Rotates all hues while brightness stays exactly the same. Useful against color casts.',
            fields: [
                { k: 'reverse', label: 'Reverse direction', type: 'bool', desc: 'On: the slider rotates the hue the other way.' },
                { k: 'perStep', label: 'Degrees per step', type: 'num', min: 0.5, max: 10, step: 0.5, desc: 'Hue rotation per slider step.' },
                { k: 'maxDegrees', label: 'Max rotation', type: 'num', min: 5, max: 180, step: 1, desc: 'Limit of the rotation in both directions, in degrees.' },
                { k: 'skinProtect', label: 'Skin protection', type: 'num', min: 0, max: 1, step: 0.05, desc: 'Skin tones keep their hue. 0 = off, 1 = full protection.' }
            ]
        }
    ];

    let expertApplyTimer = null;
    let expertShaderTimer = null;

    // Saves the expert values and re-renders the active mode (WebGL shader rebuild is debounced)
    function applyExpertChanges() {
        saveExpertSettings();
        if (expertApplyTimer) clearTimeout(expertApplyTimer);
        expertApplyTimer = setTimeout(() => {
            expertApplyTimer = null;
            try {
                if (renderMode === 'gpu') {
                    if (expertShaderTimer) clearTimeout(expertShaderTimer);
                    expertShaderTimer = setTimeout(() => {
                        expertShaderTimer = null;
                        try {
                            // shader text contains the settings -> rebuild the pipeline
                            if (webglPipeline) { deactivateWebGLMode(); activateWebGLMode(); }
                            applyGpuFilter();
                        } catch (err) { logW('Expert: GPU refresh failed', err); }
                    }, 250);
                } else {
                    regenerateSvgImmediately();
                }
            } catch (err) { logW('Expert: refresh failed', err); }
        }, 120);
    }

    // Open / close like the other managers: built once, then only shown / hidden
    let expertModalVisible = false;

    function updateExpertButtonState() {
        document.querySelectorAll('.gvf-expert-btn').forEach(b => {
            b.style.background = expertModalVisible ? 'rgba(139, 92, 246, 0.6)' : 'rgba(139, 92, 246, 0.35)';
        });
    }

    function toggleExpertModal() {
        expertModalVisible = !expertModalVisible;
        let menu = document.getElementById(EXPERT_MODAL_ID);
        if (!menu) menu = createExpertModal();

        if (expertModalVisible) {
            // In fullscreen only the fullscreen element is rendered -> mount the window there
            const fsEl = getFsEl();
            const host = (fsEl && fsEl.tagName !== 'VIDEO') ? fsEl : (document.body || document.documentElement);
            if (menu.parentNode !== host) host.appendChild(menu);
            if (typeof menu._gvfRefresh === 'function') menu._gvfRefresh();
            menu.style.display = 'flex';
            applyManagerPosition(menu, K.EXPERT_MANAGER_POS);
        } else {
            // a focused slider / input inside the hidden window would keep swallowing all hotkeys
            // (the keydown handler ignores events from inputs) -> release the focus
            const active = document.activeElement;
            if (active && menu.contains(active) && typeof active.blur === 'function') active.blur();
            menu.style.display = 'none';
        }
        updateExpertButtonState();
    }

    function createExpertModal() {
        const old = document.getElementById(EXPERT_MODAL_ID);
        if (old) old.remove();

        const ACC = '#8b5cf6';
        const ACC_SOFT = 'rgba(139,92,246,0.18)';
        const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif';

        const el = (tag, css, text) => {
            const n = document.createElement(tag);
            if (css) n.style.cssText = css;
            if (text != null) n.textContent = text;
            return n;
        };
        // no innerHTML: sites with Trusted Types (e.g. YouTube, strict in Edge) throw on any innerHTML write
        const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
        const decimals = (step) => (String(step).split('.')[1] || '').length;
        const fmt = (v, step) => Number(v).toFixed(decimals(step));

        // ---- frame: floating window like the other managers (no backdrop, draggable by the header) ----
        const dlg = el('div', `
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            width: 980px; max-width: 96vw; height: 84vh; max-height: 780px;
            display: flex; flex-direction: column; overflow: hidden;
            background: rgba(20, 20, 20, 0.98);
            border: 2px solid ${ACC}; border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255,255,255,0.1) inset;
            color: #eaeaea; font-family: ${FONT}; z-index: 2147483647;
            user-select: none; pointer-events: auto;
        `);
        dlg.id = EXPERT_MODAL_ID;
        stopEventsOn(dlg);
        stopClicksOn(dlg);

        // ---- header (drag handle) ----
        const header = el('div', `
            display: flex; align-items: center; gap: 14px; padding: 16px 20px;
            border-bottom: 2px solid ${ACC};
        `);
        const titleBox = el('div', 'flex: 1; min-width: 0;');
        titleBox.appendChild(el('div', 'font-size: 19px; font-weight: 900; color: #fff; letter-spacing: 0.2px;', '🧪 Expert Settings'));
        titleBox.appendChild(el('div', 'font-size: 12px; color: #a9a3c0; margin-top: 3px;',
            'Fine-tune every curve of the Grading HUD (Ctrl+Alt+G). Changes apply instantly and are saved automatically.'));
        const search = el('input', `
            width: 220px; padding: 8px 12px; border-radius: 10px; outline: none;
            border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06);
            color: #fff; font-size: 12px; font-family: ${FONT};
        `);
        search.type = 'search';
        search.placeholder = '🔍  Search settings…';
        search.addEventListener('focus', () => { search.style.borderColor = ACC; });
        search.addEventListener('blur', () => { search.style.borderColor = 'rgba(255,255,255,0.14)'; });
        // same close button as the User Profile / LUT managers
        const closeBtn = el('button', `
            background: rgba(255, 255, 255, 0.1); color: #fff; font-size: 20px; cursor: pointer;
            width: 36px; height: 36px; flex-shrink: 0; border-radius: 8px; padding: 0; line-height: 1;
            display: flex; align-items: center; justify-content: center;
            transition: all 0.2s; border: 1px solid rgba(255,255,255,0.2); font-family: ${FONT};
        `, '✕');
        closeBtn.type = 'button';
        closeBtn.title = 'Close';
        closeBtn.addEventListener('mouseenter', () => {
            closeBtn.style.background = 'rgba(255, 68, 68, 0.3)';
            closeBtn.style.borderColor = '#ff4444';
        });
        closeBtn.addEventListener('mouseleave', () => {
            closeBtn.style.background = 'rgba(255, 255, 255, 0.1)';
            closeBtn.style.borderColor = 'rgba(255,255,255,0.2)';
        });
        header.appendChild(titleBox);
        header.appendChild(search);
        header.appendChild(closeBtn);
        dlg.appendChild(header);

        // ---- body: nav + content ----
        const body = el('div', 'flex: 1; display: flex; min-height: 0;');
        const nav = el('div', `
            width: 230px; flex-shrink: 0; overflow-y: auto; padding: 12px 10px;
            border-right: 1px solid rgba(255,255,255,0.08); background: rgba(0,0,0,0.18);
        `);
        const content = el('div', 'flex: 1; overflow-y: auto; padding: 18px 22px;');
        body.appendChild(nav);
        body.appendChild(content);
        dlg.appendChild(body);

        // ---- footer ----
        const footer = el('div', `
            display: flex; align-items: center; gap: 10px; padding: 12px 20px;
            border-top: 1px solid rgba(255,255,255,0.08); background: rgba(0,0,0,0.2);
        `);
        const status = el('div', 'flex: 1; font-size: 12px; color: #a9a3c0;', 'Values marked with a purple dot differ from the defaults.');
        const mkFooterBtn = (text, bg, border) => {
            const b = el('button', `
                padding: 8px 16px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 900;
                color: #fff; background: ${bg}; border: 1px solid ${border}; font-family: ${FONT};
                transition: filter 0.15s ease;
            `, text);
            b.type = 'button';
            b.addEventListener('mouseenter', () => { b.style.filter = 'brightness(1.25)'; });
            b.addEventListener('mouseleave', () => { b.style.filter = ''; });
            return b;
        };
        const resetAllBtn = mkFooterBtn('↺ Reset all', 'rgba(255,80,80,0.16)', 'rgba(255,80,80,0.5)');
        footer.appendChild(status);
        footer.appendChild(resetAllBtn);
        dlg.appendChild(footer);

        let statusTimer = null;
        const flash = (text, color = '#4cff6a') => {
            status.textContent = text;
            status.style.color = color;
            if (statusTimer) clearTimeout(statusTimer);
            statusTimer = setTimeout(() => {
                status.textContent = 'Values marked with a purple dot differ from the defaults.';
                status.style.color = '#a9a3c0';
            }, 2200);
        };

        let current = GVF_EXPERT_UI[0].name;

        const changed = () => {
            applyExpertChanges();
            renderNav();
            flash('✓ Saved and applied');
        };

        // ---- controls ----
        const mkSlider = (value, f, onChange) => {
            const wrap = el('div', 'display: flex; align-items: center; gap: 10px;');
            const range = el('input', `flex: 1; accent-color: ${ACC}; cursor: pointer;`);
            range.type = 'range';
            range.min = String(f.min); range.max = String(f.max); range.step = String(f.step);
            range.value = String(value);
            const num = el('input', `
                width: 78px; padding: 5px 8px; border-radius: 8px; outline: none; text-align: right;
                border: 1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.35);
                color: #fff; font-size: 12px; font-family: ui-monospace, Consolas, monospace;
            `);
            num.type = 'number';
            num.step = String(f.step);
            num.value = fmt(value, f.step);
            range.addEventListener('input', () => {
                const v = Number(range.value);
                num.value = fmt(v, f.step);
                onChange(v);
            });
            num.addEventListener('change', () => {
                let v = Number(num.value);
                if (!Number.isFinite(v)) v = Number(range.value);
                v = clamp(v, f.min, f.max);
                num.value = fmt(v, f.step);
                range.value = String(v);
                onChange(v);
            });
            wrap.appendChild(range);
            wrap.appendChild(num);
            return wrap;
        };

        const mkToggle = (value, onChange) => {
            const b = el('button', '');
            b.type = 'button';
            const paint = (on) => {
                b.style.cssText = `
                    position: relative; width: 46px; height: 24px; border-radius: 12px; cursor: pointer;
                    border: 1px solid ${on ? ACC : 'rgba(255,255,255,0.2)'};
                    background: ${on ? ACC : 'rgba(255,255,255,0.1)'}; transition: all 0.15s ease;
                `;
                clear(b);
                b.appendChild(el('span', `
                    position: absolute; top: 2px; left: ${on ? '24px' : '2px'};
                    width: 18px; height: 18px; border-radius: 50%; background: #fff;
                    transition: left 0.15s ease;
                `));
                b.setAttribute('aria-checked', on ? 'true' : 'false');
            };
            b.setAttribute('role', 'switch');
            let state = !!value;
            paint(state);
            b.addEventListener('click', () => { state = !state; paint(state); onChange(state); });
            const wrap = el('div', 'display: flex; align-items: center; gap: 10px;');
            const lbl = el('span', 'font-size: 12px; font-weight: 800; color: #cfc9e6;', state ? 'On' : 'Off');
            b.addEventListener('click', () => { lbl.textContent = state ? 'On' : 'Off'; });
            wrap.appendChild(b);
            wrap.appendChild(lbl);
            return wrap;
        };

        const mkMatrix = (mat, f, onChange) => {
            const grid = el('div', 'display: grid; grid-template-columns: 52px repeat(3, 1fr); gap: 6px; align-items: center; max-width: 360px;');
            ['', 'in R', 'in G', 'in B'].forEach(h => grid.appendChild(el('div', 'font-size: 10px; font-weight: 800; color: #8d87a6; text-align: center;', h)));
            ['out R', 'out G', 'out B'].forEach((rowName, i) => {
                grid.appendChild(el('div', 'font-size: 10px; font-weight: 800; color: #8d87a6;', rowName));
                for (let j = 0; j < 3; j++) {
                    const n = el('input', `
                        width: 100%; box-sizing: border-box; padding: 5px 6px; border-radius: 8px; outline: none; text-align: right;
                        border: 1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.35);
                        color: #fff; font-size: 12px; font-family: ui-monospace, Consolas, monospace;
                    `);
                    n.type = 'number';
                    n.step = String(f.step);
                    n.value = fmt(mat[i][j], f.step);
                    n.addEventListener('change', () => {
                        let v = Number(n.value);
                        if (!Number.isFinite(v)) v = mat[i][j];
                        v = clamp(v, f.min, f.max);
                        n.value = fmt(v, f.step);
                        mat[i][j] = v;
                        onChange();
                    });
                    grid.appendChild(n);
                }
            });
            return grid;
        };

        // ---- field card ----
        const mkField = (group, f) => {
            const obj = GVF_EXPERT_TARGETS[group.name];
            const card = el('div', `
                padding: 12px 14px; border-radius: 12px; margin-bottom: 10px;
                background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.07);
            `);
            const top = el('div', 'display: flex; align-items: center; gap: 8px; margin-bottom: 3px;');
            const dot = el('span', `width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: ${ACC};`);
            const label = el('div', 'font-size: 13px; font-weight: 800; color: #fff;', f.label);
            const key = el('div', 'font-size: 10px; color: #6f6a86; font-family: ui-monospace, Consolas, monospace;', f.k);
            const spacer = el('div', 'flex: 1;');
            const resetBtn = el('button', `
                padding: 3px 9px; border-radius: 8px; cursor: pointer; font-size: 11px; font-weight: 800;
                border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06); color: #cfc9e6;
                font-family: ${FONT};
            `, '↺ Default');
            resetBtn.type = 'button';
            resetBtn.title = 'Restore the default value';
            top.appendChild(dot);
            top.appendChild(label);
            top.appendChild(key);
            top.appendChild(spacer);
            top.appendChild(resetBtn);
            card.appendChild(top);
            card.appendChild(el('div', 'font-size: 12px; color: #a9a3c0; margin: 0 0 10px 16px; line-height: 1.4;', f.desc));

            const markState = () => {
                const isChanged = expertIsChanged(group.name, f.k);
                dot.style.visibility = isChanged ? 'visible' : 'hidden';
                resetBtn.style.visibility = isChanged ? 'visible' : 'hidden';
                card.style.borderColor = isChanged ? 'rgba(139,92,246,0.45)' : 'rgba(255,255,255,0.07)';
            };

            const ctrlBox = el('div', 'margin-left: 16px;');
            const buildControl = () => {
                clear(ctrlBox);
                if (f.type === 'bool') {
                    ctrlBox.appendChild(mkToggle(obj[f.k], (v) => { obj[f.k] = v; markState(); changed(); }));
                } else if (f.type === 'rgb') {
                    ['r', 'g', 'b'].forEach(ch => {
                        const row = el('div', 'display: flex; align-items: center; gap: 10px; margin-bottom: 4px;');
                        row.appendChild(el('div', `width: 14px; font-size: 11px; font-weight: 900; color: ${ch === 'r' ? '#ff7a7a' : ch === 'g' ? '#7aff9a' : '#7ab0ff'};`, ch.toUpperCase()));
                        const s = mkSlider(obj[f.k][ch], f, (v) => { obj[f.k][ch] = v; markState(); changed(); });
                        s.style.flex = '1';
                        row.appendChild(s);
                        ctrlBox.appendChild(row);
                    });
                } else if (f.type === 'mat3') {
                    ctrlBox.appendChild(mkMatrix(obj[f.k], f, () => { markState(); changed(); }));
                } else {
                    ctrlBox.appendChild(mkSlider(obj[f.k], f, (v) => { obj[f.k] = v; markState(); changed(); }));
                }
            };
            buildControl();
            card.appendChild(ctrlBox);

            resetBtn.addEventListener('click', () => {
                resetExpertSettings(group.name, f.k);
                buildControl();
                markState();
                changed();
            });
            markState();
            return card;
        };

        // ---- group view ----
        const renderGroupHeader = (group, withReset) => {
            const head = el('div', 'display: flex; align-items: flex-start; gap: 12px; margin: 4px 0 14px;');
            const box = el('div', 'flex: 1;');
            const tRow = el('div', 'display: flex; align-items: center; gap: 10px;');
            tRow.appendChild(el('div', 'font-size: 17px; font-weight: 900; color: #fff;', group.title));
            tRow.appendChild(el('span', `
                font-size: 10px; font-weight: 900; color: #d9ccff; padding: 3px 8px; border-radius: 999px;
                background: ${ACC_SOFT}; border: 1px solid rgba(139,92,246,0.45);
            `, group.hotkey));
            box.appendChild(tRow);
            box.appendChild(el('div', 'font-size: 12px; color: #a9a3c0; margin-top: 5px; line-height: 1.4;', group.desc));
            head.appendChild(box);
            if (withReset) {
                const rb = el('button', `
                    padding: 6px 12px; border-radius: 10px; cursor: pointer; font-size: 11px; font-weight: 900;
                    border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.06); color: #eaeaea;
                    font-family: ${FONT}; flex-shrink: 0;
                `, '↺ Reset section');
                rb.type = 'button';
                rb.addEventListener('click', () => {
                    resetExpertSettings(group.name);
                    changed();
                    renderContent();
                    flash(`✓ ${group.title} reset to defaults`);
                });
                head.appendChild(rb);
            }
            return head;
        };

        // ---- Import / Export view ----
        const IO_ITEM = { section: 'Tools', name: '__io__', title: '⇅ Import / Export' };

        const mkActionBtn = (text, primary) => {
            const b = el('button', `
                padding: 8px 14px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 900;
                font-family: ${FONT}; color: #fff;
                background: ${primary ? ACC : 'rgba(255,255,255,0.07)'};
                border: 1px solid ${primary ? ACC : 'rgba(255,255,255,0.16)'};
                transition: filter 0.15s ease;
            `, text);
            b.type = 'button';
            b.addEventListener('mouseenter', () => { b.style.filter = 'brightness(1.25)'; });
            b.addEventListener('mouseleave', () => { b.style.filter = ''; });
            return b;
        };
        const mkCard = (title, desc) => {
            const card = el('div', `
                padding: 14px 16px; border-radius: 12px; margin-bottom: 14px;
                background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.07);
            `);
            card.appendChild(el('div', 'font-size: 14px; font-weight: 900; color: #fff; margin-bottom: 4px;', title));
            card.appendChild(el('div', 'font-size: 12px; color: #a9a3c0; margin-bottom: 12px; line-height: 1.4;', desc));
            return card;
        };
        const mkJsonArea = (readOnly) => {
            const ta = el('textarea', `
                width: 100%; box-sizing: border-box; height: 150px; resize: vertical; margin-top: 10px;
                padding: 10px; border-radius: 10px; outline: none;
                border: 1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.35); color: #eaeaea;
                font-family: ui-monospace, Consolas, monospace; font-size: 11px; line-height: 1.35;
                user-select: text;
            `);
            ta.spellcheck = false;
            ta.readOnly = !!readOnly;
            stopEventsOn(ta);
            return ta;
        };
        const countValues = (diff) => Object.values(diff).reduce((n, o) => n + Object.keys(o).length, 0);

        const renderIO = () => {
            const head = el('div', 'margin: 4px 0 14px;');
            head.appendChild(el('div', 'font-size: 17px; font-weight: 900; color: #fff;', 'Import / Export'));
            head.appendChild(el('div', 'font-size: 12px; color: #a9a3c0; margin-top: 5px; line-height: 1.4;',
                'Save your expert settings to a file or share them, and load them again on another browser or PC.'));
            content.appendChild(head);

            // export
            const data = exportExpertSettings();
            const n = countValues(data.settings);
            const exp = mkCard('Export',
                n ? `Contains the ${n} value${n === 1 ? '' : 's'} that differ from the defaults. Everything else stays at default when imported.`
                  : 'All expert settings are at their defaults, so the export is empty.');
            const expRow = el('div', 'display: flex; gap: 8px; flex-wrap: wrap;');
            const btnFile = mkActionBtn('⬇ Export .json', true);
            const btnCopy = mkActionBtn('📋 Copy to clipboard', false);
            expRow.appendChild(btnFile);
            expRow.appendChild(btnCopy);
            exp.appendChild(expRow);
            const expArea = mkJsonArea(true);
            expArea.value = JSON.stringify(data, null, 2);
            exp.appendChild(expArea);
            content.appendChild(exp);

            btnFile.addEventListener('click', () => {
                try {
                    const blob = new Blob([JSON.stringify(exportExpertSettings(), null, 2)], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    const d = new Date();
                    const pad = (x) => String(x).padStart(2, '0');
                    a.href = url;
                    a.download = `gvf-expert-settings_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}.json`;
                    (document.body || document.documentElement).appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    flash('✓ Exported to .json file');
                } catch (_) { flash('Export failed', '#ff6b6b'); }
            });
            btnCopy.addEventListener('click', async () => {
                const text = JSON.stringify(exportExpertSettings(), null, 2);
                let ok = false;
                try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { }
                if (!ok) {
                    try { expArea.focus(); expArea.select(); ok = document.execCommand('copy'); } catch (_) { }
                }
                flash(ok ? '✓ Copied to clipboard' : 'Copy failed - select the text and copy it manually', ok ? '#4cff6a' : '#ff6b6b');
            });

            // import
            const imp = mkCard('Import',
                'Load a .json file or paste exported JSON. Importing replaces all current expert settings.');
            const impRow = el('div', 'display: flex; gap: 8px; flex-wrap: wrap;');
            const btnLoad = mkActionBtn('⬆ Import .json', true);
            const btnApply = mkActionBtn('Apply pasted JSON', false);
            impRow.appendChild(btnLoad);
            impRow.appendChild(btnApply);
            imp.appendChild(impRow);
            const impArea = mkJsonArea(false);
            impArea.placeholder = 'Paste exported expert settings JSON here…';
            imp.appendChild(impArea);
            const fileInput = el('input', 'display: none;');
            fileInput.type = 'file';
            fileInput.accept = 'application/json,.json';
            stopEventsOn(fileInput);
            imp.appendChild(fileInput);
            content.appendChild(imp);

            const doImport = (raw) => {
                let obj = null;
                try { obj = JSON.parse(String(raw || '').trim()); } catch (_) {
                    flash('Import failed: invalid JSON', '#ff6b6b');
                    return;
                }
                const blocks = importExpertSettings(obj);
                if (blocks < 0) { flash('Import failed: this is not an expert settings export', '#ff6b6b'); return; }
                applyExpertChanges();
                renderNav();
                clear(content);
                renderIO();
                const nv = countValues(expertSettingsDiff());
                flash(`✓ Imported ${nv} changed value${nv === 1 ? '' : 's'} and applied`);
            };
            btnApply.addEventListener('click', () => {
                if (!impArea.value.trim()) { flash('Paste JSON first', '#ffcc66'); return; }
                doImport(impArea.value);
            });
            btnLoad.addEventListener('click', () => {
                try { fileInput.value = ''; } catch (_) { }
                fileInput.click();
            });
            fileInput.addEventListener('change', () => {
                const f = fileInput.files && fileInput.files[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => doImport(reader.result);
                reader.onerror = () => flash('Import failed: file could not be read', '#ff6b6b');
                reader.readAsText(f);
            });
        };

        const renderContent = () => {
            clear(content);
            const q = search.value.trim().toLowerCase();
            if (q) {
                let hits = 0;
                GVF_EXPERT_UI.forEach(group => {
                    const fields = group.fields.filter(f =>
                        (group.title + ' ' + f.label + ' ' + f.desc + ' ' + f.k).toLowerCase().includes(q));
                    if (!fields.length) return;
                    hits += fields.length;
                    content.appendChild(renderGroupHeader(group, false));
                    fields.forEach(f => content.appendChild(mkField(group, f)));
                });
                if (!hits) content.appendChild(el('div', 'padding: 40px; text-align: center; color: #8d87a6; font-size: 13px;', 'No settings match your search.'));
                return;
            }
            if (current === IO_ITEM.name) { renderIO(); return; }
            const group = GVF_EXPERT_UI.find(g => g.name === current) || GVF_EXPERT_UI[0];
            content.appendChild(renderGroupHeader(group, true));
            group.fields.forEach(f => content.appendChild(mkField(group, f)));
        };

        // ---- navigation ----
        const renderNav = () => {
            clear(nav);
            let lastSection = '';
            [...GVF_EXPERT_UI, IO_ITEM].forEach(group => {
                if (group.section !== lastSection) {
                    lastSection = group.section;
                    nav.appendChild(el('div', `
                        font-size: 10px; font-weight: 900; letter-spacing: 1.2px; color: #7c7696;
                        text-transform: uppercase; margin: ${nav.childNodes.length ? '14px' : '2px'} 8px 6px;
                    `, group.section));
                }
                const active = !search.value.trim() && group.name === current;
                const item = el('button', `
                    display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
                    padding: 8px 10px; margin-bottom: 2px; border-radius: 9px; cursor: pointer;
                    font-size: 12.5px; font-weight: ${active ? '900' : '700'}; font-family: ${FONT};
                    color: ${active ? '#fff' : '#cfc9e6'};
                    background: ${active ? ACC_SOFT : 'transparent'};
                    border: 1px solid ${active ? 'rgba(139,92,246,0.5)' : 'transparent'};
                `);
                item.type = 'button';
                item.appendChild(el('span', 'flex: 1;', group.title));
                if (expertIsChanged(group.name)) {
                    const d = el('span', `width: 7px; height: 7px; border-radius: 50%; background: ${ACC};`);
                    d.title = 'Contains changed values';
                    item.appendChild(d);
                }
                item.addEventListener('mouseenter', () => { if (!active) item.style.background = 'rgba(255,255,255,0.05)'; });
                item.addEventListener('mouseleave', () => { if (!active) item.style.background = 'transparent'; });
                item.addEventListener('click', () => {
                    current = group.name;
                    search.value = '';
                    renderNav();
                    renderContent();
                    content.scrollTop = 0;
                });
                nav.appendChild(item);
            });
        };

        // ---- actions ----
        // closes only via the X button (no Esc, no click outside)
        closeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (expertModalVisible) toggleExpertModal();
        });
        search.addEventListener('input', () => { renderNav(); renderContent(); });

        // two-step confirm, no browser dialog
        let resetArmed = false, resetTimer = null;
        resetAllBtn.addEventListener('click', () => {
            if (!resetArmed) {
                resetArmed = true;
                resetAllBtn.textContent = 'Click again to reset ALL';
                resetAllBtn.style.background = 'rgba(255,80,80,0.45)';
                resetTimer = setTimeout(() => {
                    resetArmed = false;
                    resetAllBtn.textContent = '↺ Reset all';
                    resetAllBtn.style.background = 'rgba(255,80,80,0.16)';
                }, 3000);
                return;
            }
            if (resetTimer) clearTimeout(resetTimer);
            resetArmed = false;
            resetAllBtn.textContent = '↺ Reset all';
            resetAllBtn.style.background = 'rgba(255,80,80,0.16)';
            resetExpertSettings();
            changed();
            renderContent();
            flash('✓ All expert settings reset to defaults', '#ffcc66');
        });

        // re-read all values when the window is shown again (values may have changed meanwhile)
        dlg._gvfRefresh = () => { renderNav(); renderContent(); };
        renderNav();
        renderContent();

        // built hidden; toggleExpertModal shows it and mounts it in fullscreen if needed
        // (reparentGvfModals moves it along when fullscreen is entered or left later)
        dlg.style.display = 'none';
        (document.body || document.documentElement).appendChild(dlg);
        makeFloatingManagerDraggable(dlg, header, K.EXPERT_MANAGER_POS);
        return dlg;
    }

    function mkIOOverlay() {
        const overlay = document.createElement('div');
        ensureHudTheme();
        overlay.className = 'gvf-video-overlay-io gvf-hud';
        stopClicksOn(overlay);
        overlay.style.cssText = `
      position: fixed;display: none;flex-direction: column;gap: 6px;z-index: 2147483647;
      pointer-events: auto;opacity: 0.95;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      transform: translateZ(0);user-select: none;
      width: 420px;
    `;

        const head = document.createElement('div');
        head.className = 'gvf-head';
        head.style.cssText = `
      display:flex;justify-content: space-between;align-items:center;
      padding: 6px 8px;border-radius: 10px;background: rgba(0,0,0,0.92);
      box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
    `;

        const title = document.createElement('div');
        title.className = 'gvf-title';
        title.textContent = 'Settings · Export / Import';
        title.style.cssText = `font-size:11px; font-weight:900; color:#eaeaea;`;

        const hint = document.createElement('div');
        hint.className = 'gvf-tag';
        hint.textContent = 'CTRL+ALT+I';
        hint.style.cssText = `font-size:10px;font-weight:900;color:#cfcfcf;opacity:0.9;`;

        head.appendChild(title);
        head.appendChild(hint);
        overlay.appendChild(head);

        const box = document.createElement('div');
        box.className = 'gvf-box';
        box.style.cssText = `
      padding: 8px;border-radius: 10px;background: rgba(0,0,0,0.92);
      box-shadow: 0 0 0 1px rgba(255,255,255,0.14) inset;
    `;

        const ta = document.createElement('textarea');
        ta.className = 'gvf-io-text';
        ta.spellcheck = false;
        ta.wrap = 'off';
        ta.style.cssText = `
      width: 100%;height: 220px;resize: vertical;
      background: rgba(10,10,10,0.98);color:#eaeaea;
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 10px;padding: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px; line-height: 1.25;
      outline: none;
    `;
        stopEventsOn(ta);

        const setDirty = (on) => { if (on) ta.dataset.dirty = '1'; else delete ta.dataset.dirty; };
        let ioJsonAutoSaveTimer = null;
        let lastIoJsonApplied = '';

        ta.addEventListener('input', () => {
            setDirty(true);
            status.textContent = 'JSON changed. Waiting for valid JSON...';

            if (ioJsonAutoSaveTimer) {
                clearTimeout(ioJsonAutoSaveTimer);
                ioJsonAutoSaveTimer = null;
            }

            ioJsonAutoSaveTimer = setTimeout(() => {
                const raw = String(ta.value || '').trim();
                if (!raw) return;

                let obj = null;
                try {
                    obj = JSON.parse(raw);
                } catch (_) {
                    status.textContent = 'JSON invalid. Auto-save skipped.';
                    return;
                }

                if (raw === lastIoJsonApplied) return;

                const previousWsConfig = JSON.stringify(wsConfig);
                const ok = importSettings(obj);
                if (!ok) {
                    status.textContent = 'Invalid JSON structure.';
                    return;
                }

                const changed = updateCurrentProfileSettings();
                try { updateProfileList(); } catch (_) { }

                lastIoJsonApplied = JSON.stringify(exportSettings(), null, 2);
                ta.value = lastIoJsonApplied;
                setDirty(false);

                const wsChanged = previousWsConfig !== JSON.stringify(wsConfig);
                status.textContent = changed ? 'Auto-saved + applied to active profile.' :
                    wsChanged ? 'Detail Enhancer settings saved + applied.' : 'No settings change detected.';
                if (changed) {
                    showScreenNotification('', {
                        title: `Profile "${String(activeUserProfile?.name || 'Default')}" auto-saved`,
                        detail: 'IO HUD JSON applied to active profile',
                        detailColor: '#4cff6a'
                    });
                }
            }, 450);
        });

        const row = document.createElement('div');
        row.style.cssText = `display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;`;

        const mkBtn = (text) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gvf-btn';
            b.textContent = text;
            b.style.cssText = `
        cursor:pointer;
        padding: 6px 10px;border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.14);
        background: rgba(255,255,255,0.08);
        color:#eaeaea;font-size: 11px;font-weight: 900;
        transition: all 0.2s ease;
      `;

            // hover effect
            b.addEventListener('mouseenter', () => {
                b.style.background = 'rgba(255,255,255,0.15)';
            });
            b.addEventListener('mouseleave', () => {
                b.style.background = 'rgba(255,255,255,0.08)';
            });

            stopEventsOn(b);
            return b;
        };

        const status = document.createElement('div');
        status.className = 'gvf-io-status gvf-status';
        status.style.cssText = `margin-top:8px;font-size:11px;font-weight:900;color:#cfcfcf;opacity:0.95;`;
        status.textContent = 'Tip: paste JSON here → Save';

        const btnRefresh = mkBtn('Refresh');
        const btnSave = mkBtn('Save');
        const btnSelect = mkBtn('Select All');
        const btnReset = mkBtn('Reset to defaults');
        const btnExportFile = mkBtn('Export .json');
        const btnImportFile = mkBtn('Import .json');
        const btnShot = mkBtn('Screenshot');
        const btnRec = mkBtn('Record');

        if (isFirefox()) {
            const ffMsg = 'Not supported in Firefox.';
            btnShot.disabled = true;
            btnShot.title = ffMsg;
            btnShot.style.opacity = '0.4';
            btnShot.style.cursor = 'not-allowed';
            btnRec.disabled = true;
            btnRec.title = ffMsg;
            btnRec.style.opacity = '0.4';
            btnRec.style.cursor = 'not-allowed';
        }

        // CONFIG BUTTON - Improved version
        const btnConfig = mkBtn('⚙️ Config');
        btnConfig.style.background = 'rgba(42, 111, 219, 0.4)';
        btnConfig.style.border = '2px solid #2a6fdb';
        btnConfig.style.color = '#fff';
        btnConfig.style.fontWeight = 'bold';
        btnConfig.style.padding = '6px 12px';

        // Important: Direct event listener with console.log for testing
        btnConfig.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            log('Config button clicked!');
            toggleConfigMenu();
        });

        // EXPERT BUTTON - opens / closes the Expert Settings window (Grading HUD GVF_*_SETTINGS)
        const btnExpert = mkBtn('🧪 Expert');
        btnExpert.classList.add('gvf-expert-btn');
        btnExpert.title = 'Fine-tune all Grading HUD settings';
        btnExpert.style.background = expertModalVisible ? 'rgba(139, 92, 246, 0.6)' : 'rgba(139, 92, 246, 0.35)';
        btnExpert.style.border = '2px solid #8b5cf6';
        btnExpert.style.color = '#fff';
        btnExpert.style.padding = '6px 12px';
        btnExpert.addEventListener('mouseenter', () => { btnExpert.style.background = 'rgba(139, 92, 246, 0.7)'; });
        btnExpert.addEventListener('mouseleave', () => { updateExpertButtonState(); });
        btnExpert.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleExpertModal();
        });

        // Debug Button
        const btnDebug = mkBtn(debug ? '🐞 Debug: ON' : '🐞 Debug: OFF');
        btnDebug.style.background = debug ? 'rgba(0,255,0,0.2)' : 'rgba(255,0,0,0.2)';
        btnDebug.style.border = debug ? '1px solid #00ff00' : '1px solid #ff0000';
        btnDebug.style.color = debug ? '#00ff00' : '#ff6666';

        btnDebug.addEventListener('click', () => {
            toggleDebug();
            btnDebug.textContent = debug ? '🐞 Debug: ON' : '🐞 Debug: OFF';
            btnDebug.style.background = debug ? 'rgba(0,255,0,0.2)' : 'rgba(255,0,0,0.2)';
            btnDebug.style.border = debug ? '1px solid #00ff00' : '1px solid #ff0000';
            btnDebug.style.color = debug ? '#00ff00' : '#ff6666';
            status.textContent = debug ? 'Debug mode activated' : 'Debug mode deactivated';
        });

        overlay.__btnRec = btnRec;
        overlay.__status = status;

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'application/json,.json';
        fileInput.style.display = 'none';
        stopEventsOn(fileInput);

        function downloadJsonToPC(obj) {
            const jsonStr = JSON.stringify(obj, null, 2);
            const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;

            const d = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            const name = `gvf-settings_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.json`;
            a.download = name;

            document.body.appendChild(a);
            a.click();
            a.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        btnExportFile.addEventListener('click', () => {
            try { downloadJsonToPC(exportSettings()); status.textContent = 'Exported to .json file.'; }
            catch (_) { status.textContent = 'Export failed.'; }
        });

        btnImportFile.addEventListener('click', () => {
            try { fileInput.value = ''; } catch (_) { }
            fileInput.click();
        });

        fileInput.addEventListener('change', () => {
            const f = fileInput.files && fileInput.files[0];
            if (!f) return;

            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const raw = String(reader.result || '').trim();
                    const obj = JSON.parse(raw);
                    const ok = importSettings(obj);
                    if (!ok) { status.textContent = 'Invalid JSON structure.'; return; }

                    setDirty(false);
                    ta.value = JSON.stringify(exportSettings(), null, 2);
                    lastIoJsonApplied = ta.value;
                    status.textContent = 'Imported + applied.';
                } catch (_) {
                    status.textContent = 'Import failed (invalid JSON).';
                } finally {
                    try { fileInput.value = ''; } catch (_) { }
                }
            };
            reader.onerror = () => {
                status.textContent = 'Import failed (read error).';
                try { fileInput.value = ''; } catch (_) { }
            };
            reader.readAsText(f);
        });

        btnRefresh.addEventListener('click', () => {
            setDirty(false);
            ta.value = JSON.stringify(exportSettings(), null, 2);
            lastIoJsonApplied = ta.value;
            status.textContent = 'Exported current settings.';
        });

        btnSelect.addEventListener('click', () => { ta.focus(); ta.select(); status.textContent = 'Selected.'; });

        btnSave.addEventListener('click', () => {
            const raw = String(ta.value || '').trim();
            if (!raw) { status.textContent = 'Empty JSON.'; return; }
            try {
                const obj = JSON.parse(raw);
                const previousWsConfig = JSON.stringify(wsConfig);
                const ok = importSettings(obj);
                if (!ok) { status.textContent = 'Invalid JSON structure.'; return; }

                const changed = updateCurrentProfileSettings(true);
                try { updateProfileList(); } catch (_) { }

                setDirty(false);
                ta.value = JSON.stringify(exportSettings(), null, 2);
                lastIoJsonApplied = ta.value;
                const wsChanged = previousWsConfig !== JSON.stringify(wsConfig);
                status.textContent = changed ? 'Saved + applied.' :
                    wsChanged ? 'Detail Enhancer settings saved + applied.' : 'No settings change detected.';
                if (changed || wsChanged) {
                    showScreenNotification('', {
                        title: changed ? `Profile "${String(activeUserProfile?.name || 'Default')}" saved` : 'Detail Enhancer settings saved',
                        detail: 'IO HUD JSON saved + applied',
                        detailColor: '#4cff6a'
                    });
                }
            } catch (_) {
                status.textContent = 'JSON parse error.';
            }
        });

        // Reset to defaults
        btnReset.addEventListener('click', () => {

            const firefoxDetected = isFirefox();

            let defaults;

            if (firefoxDetected) {

                defaults = {
                    baseOtp: true, notify: true, darkMoody: true, tealOrange: false, vibrantSat: false,
                    sl: 1.6, sr: 1.0, bl: -1.4, wl: 0.9, dn: 0.0,
                    edge: 0.0,
                    hdr: 0.0, profile: 'off',
                    renderMode: 'svg',
            lutProfile: 'none',
                    autoOn: true,
                    autoStrength: 0.65,
                    autoLockWB: true,
                    user: {
                        contrast: 0, black: 0, white: 0, highlights: 0, shadows: 0, saturation: 0, vibrance: 0, sharpen: 0, gamma: 0, grain: 0, hue: 0,
                        r_gain: 128, g_gain: 128, b_gain: 128
                    },
                    debug: false,
                    logs: true,
                    cbFilter: 'none'
                };
            } else {

                defaults = {
                    baseOtp: true, notify: true, darkMoody: true, tealOrange: false, vibrantSat: false,
                    sl: 1.6, sr: 1.0, bl: -1.4, wl: 0.9, dn: 0.0,
                    edge: 0.0,
                    hdr: 0.0, profile: 'user',
                    renderMode: 'svg',
            lutProfile: 'none',
                    autoOn: true,
                    autoStrength: 0.65,
                    autoLockWB: true,
                    user: {
                        contrast: 0, black: 0, white: 0, highlights: 0, shadows: 0, saturation: 0, vibrance: 0, sharpen: 0, gamma: 0, grain: 0, hue: 0,
                        r_gain: 128, g_gain: 128, b_gain: 128
                    },
                    debug: false,
                    logs: true,
                    cbFilter: 'none'
                };
            }

            importSettings(defaults);
            try { updateProfileList(); } catch (_) { }
            setDirty(true);
            ta.value = JSON.stringify(exportSettings(), null, 2);
            lastIoJsonApplied = '';
            status.textContent = 'Reset applied. Waiting for auto-save or Save.';
            showScreenNotification('', {
                title: `Profile "${String(activeUserProfile?.name || 'Default')}" reset`,
                detail: 'Defaults restored',
                detailColor: '#ffcc66'
            });

            // Update Debug button
            btnDebug.textContent = '🐞 Debug: OFF';
            btnDebug.style.background = 'rgba(255,0,0,0.2)';
            btnDebug.style.border = '1px solid #ff0000';
            btnDebug.style.color = '#ff6666';
        });

        btnShot.addEventListener('click', async () => { await takeVideoScreenshot(status); });

        btnRec.addEventListener('click', async () => {
            if (btnRec.disabled) return;
            await toggleVideoRecord(status, btnRec);
        });

        // Load Example button
        const btnLoadExample = mkBtn('⬇ Load Example');
        btnLoadExample.style.background = 'rgba(76, 255, 106, 0.12)';
        btnLoadExample.style.border = '1px solid rgba(76, 255, 106, 0.4)';
        btnLoadExample.style.color = '#fff';
        btnLoadExample.addEventListener('mouseenter', () => {
            btnLoadExample.style.background = 'rgba(76, 255, 106, 0.22)';
            btnLoadExample.style.borderColor = '#4cff6a';
        });
        btnLoadExample.addEventListener('mouseleave', () => {
            btnLoadExample.style.background = 'rgba(76, 255, 106, 0.12)';
            btnLoadExample.style.borderColor = 'rgba(76, 255, 106, 0.4)';
        });
        btnLoadExample.addEventListener('click', async () => {
            btnLoadExample.disabled = true;
            btnLoadExample.textContent = '⏳ Loading…';
            status.textContent = 'Fetching example profile…';
            try {
                const rawUrl = isFirefox()
                    ? 'https://raw.githubusercontent.com/nextscript/Ultimate-Video-Enhancer/refs/heads/main/firefox_fix.json'
                    : 'https://raw.githubusercontent.com/nextscript/Ultimate-Video-Enhancer/main/My_Profile.json';
                const text = await new Promise((resolve, reject) => {
                    GM_xmlhttpRequest({
                        method: 'GET',
                        url: rawUrl,
                        anonymous: true,
                        redirect: 'follow',
                        onload: (r) => r.status >= 200 && r.status < 300 ? resolve(r.responseText) : reject(new Error('HTTP ' + r.status)),
                        onerror: () => reject(new Error('Network error')),
                        ontimeout: () => reject(new Error('Timeout')),
                        timeout: 15000
                    });
                });
                const obj = JSON.parse(text.trim());
                const ok = importSettings(obj);
                if (!ok) { status.textContent = 'Load Example: invalid JSON structure.'; return; }
                updateCurrentProfileSettings(true);
                try { updateProfileList(); } catch (_) { }
                setDirty(false);
                ta.value = JSON.stringify(exportSettings(), null, 2);
                lastIoJsonApplied = ta.value;
                status.textContent = 'Example profile loaded + applied.';
                try { showValueNotification('Profile Import', 'Example profile loaded.', '#4cff6a'); } catch (_) { }
                log('Example profile loaded from GitHub.');
            } catch (err) {
                logW('Load Example failed:', err);
                status.textContent = 'Load Example failed: ' + (err && err.message ? err.message : err);
            } finally {
                btnLoadExample.disabled = false;
                btnLoadExample.textContent = '⬇ Load Example';
            }
        });

        // Add buttons in the correct order
        row.appendChild(btnRefresh);
        row.appendChild(btnSave);
        row.appendChild(btnSelect);
        row.appendChild(btnExportFile);
        row.appendChild(btnImportFile);
        row.appendChild(btnReset);
        row.appendChild(btnLoadExample);
        row.appendChild(btnShot);
        row.appendChild(btnRec);
        row.appendChild(btnConfig);  // Config Button
        row.appendChild(btnExpert);  // Expert Settings Button
        row.appendChild(btnDebug);

        box.appendChild(ta);
        box.appendChild(row);
        box.appendChild(status);
        box.appendChild(fileInput);

        // GLSL render mode selector
        const glslModeRow = document.createElement('div');
        glslModeRow.style.cssText = `display:flex;align-items:center;gap:8px;margin-top:8px;`;
        const glslModeLabel = document.createElement('span');
        glslModeLabel.className = 'gvf-lbl';
        glslModeLabel.textContent = 'GLSL Mode';
        glslModeLabel.style.cssText = `font-size:11px;font-weight:900;color:#cfcfcf;`;
        const glslModeSel = document.createElement('select');
        glslModeSel.className = 'gvf-glsl-mode-sel gvf-select';
        glslModeSel.style.cssText = `font-size:11px;font-weight:900;background:rgba(10,10,10,0.98);color:#eaeaea;border:1px solid rgba(255,255,255,0.14);border-radius:6px;padding:3px 6px;cursor:pointer;`;
        [['light', '30 FPS'], ['normal', '60 FPS'], ['turbo', '120 FPS']].forEach(([val, lbl]) => {
            const o = document.createElement('option'); o.value = val; o.textContent = lbl; glslModeSel.appendChild(o);
        });
        glslModeSel.value = glslMode;
        stopEventsOn(glslModeSel);
        glslModeSel.addEventListener('change', () => {
            glslMode = glslModeSel.value;
            gmSet(K.GLSL_MODE, glslMode);
            const fpsLabel = glslMode === 'light' ? '30 FPS' : (glslMode === 'turbo' ? '120 FPS' : '60 FPS');
            status.textContent = `GLSL mode set to ${fpsLabel}.`;
            try { CustomWebglOverlayManager.forceRender(); } catch (_) {}
        });
        glslModeRow.appendChild(glslModeLabel);
        glslModeRow.appendChild(glslModeSel);
        box.appendChild(glslModeRow);

        overlay.appendChild(box);

        // Append directly to the body
        if (document.body) {
            document.body.appendChild(overlay);
            log('IO overlay created and added to the body');
        } else {
            logW('Body not yet available');
        }

        return overlay;
    }

    function mkScopesOverlay() {
        const overlay = document.createElement('div');
        ensureHudTheme();
        overlay.className = 'gvf-video-overlay-scopes gvf-hud';
        stopClicksOn(overlay);
        overlay.style.cssText = `
      position: fixed;
      display: none;
      flex-direction: column;
      gap: 6px;
      z-index: 2147483647;
      pointer-events: none;
      opacity: 0.95;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      transform: translateZ(0);
      user-select: none;
      width: 280px;
    `;

        const head = document.createElement('div');
        head.className = 'gvf-head';
        head.style.cssText = `
      display:flex;justify-content: space-between;align-items:center;
      padding: 4px 8px;border-radius: 8px;background: rgba(0,0,0,0.85);
      box-shadow: 0 0 0 1px rgba(255,255,255,0.2) inset;
      backdrop-filter: blur(2px);
    `;

        const title = document.createElement('div');
        title.className = 'gvf-title';
        title.textContent = 'Scopes';
        title.style.cssText = `font-size:10px; font-weight:900; color:#eaeaea;`;

        const hint = document.createElement('div');
        hint.className = 'gvf-tag gvf-live';
        hint.textContent = 'LIVE';
        hint.style.cssText = `font-size:9px;font-weight:900;color:#aaa;`;

        head.appendChild(title);
        head.appendChild(hint);
        overlay.appendChild(head);

        const content = document.createElement('div');
        content.className = 'gvf-scope-content';
        content.style.cssText = `
      padding: 8px;border-radius: 8px;background: rgba(0,0,0,0.85);
      box-shadow: 0 0 0 1px rgba(255,255,255,0.2) inset;
      backdrop-filter: blur(2px);
      display: flex;
      flex-direction: column;
      gap: 10px;
    `;

        const lumaSection = document.createElement('div');
        lumaSection.style.cssText = `display:flex;flex-direction:column;gap:2px;`;

        const lumaTitle = document.createElement('div');
        lumaTitle.style.cssText = `font-size:9px;font-weight:900;color:#cfcfcf;text-transform:uppercase;letter-spacing:0.5px;`;
        lumaTitle.className = 'gvf-scope-title';
        lumaTitle.textContent = 'Luma';
        lumaSection.appendChild(lumaTitle);

        const lumaBars = document.createElement('div');
        lumaBars.style.cssText = `
      display:flex;align-items:flex-end;height:40px;gap:1px;
      background:rgba(20,20,20,0.6);border-radius:4px;padding:2px;
    `;
        lumaBars.className = 'gvf-scope-luma gvf-scope-box';
        for (let i = 0; i < 16; i++) {
            const bar = document.createElement('div');
            bar.style.cssText = `
        flex:1;height:2px;background:#4CAF50;border-radius:1px;
        transition:height 0.1s ease;
      `;
            bar.dataset.index = i;
            lumaBars.appendChild(bar);
        }
        lumaSection.appendChild(lumaBars);

        const rgbSection = document.createElement('div');
        rgbSection.style.cssText = `display:flex;flex-direction:column;gap:2px;`;

        const rgbTitle = document.createElement('div');
        rgbTitle.style.cssText = `font-size:9px;font-weight:900;color:#cfcfcf;text-transform:uppercase;letter-spacing:0.5px;`;
        rgbTitle.className = 'gvf-scope-title';
        rgbTitle.textContent = 'RGB';
        rgbSection.appendChild(rgbTitle);

        const rgbGrid = document.createElement('div');
        rgbGrid.className = 'gvf-scope-box gvf-scope-rgb';
        rgbGrid.style.cssText = `
      display:grid;grid-template-columns:1fr 1fr 1fr;gap:2px;
      background:rgba(20,20,20,0.6);border-radius:4px;padding:4px;
    `;

        const redCol = document.createElement('div');
        redCol.style.cssText = `display:flex;flex-direction:column;gap:1px;`;
        const redLabel = document.createElement('div');
        redLabel.classList.add('gvf-scope-ch');
        redLabel.style.cssText = `font-size:8px;font-weight:900;color:#ff6b6b;text-align:center;`;
        redLabel.textContent = 'R';
        redCol.appendChild(redLabel);
        const redBars = document.createElement('div');
        redBars.style.cssText = `display:flex;align-items:flex-end;height:32px;gap:1px;`;
        redBars.className = 'gvf-scope-red';
        for (let i = 0; i < 16; i++) {
            const bar = document.createElement('div');
            bar.style.cssText = `flex:1;height:2px;background:#ff5252;border-radius:1px;transition:height 0.1s ease;`;
            bar.dataset.index = i;
            redBars.appendChild(bar);
        }
        redCol.appendChild(redBars);
        rgbGrid.appendChild(redCol);

        const greenCol = document.createElement('div');
        greenCol.style.cssText = `display:flex;flex-direction:column;gap:1px;`;
        const greenLabel = document.createElement('div');
        greenLabel.classList.add('gvf-scope-ch');
        greenLabel.style.cssText = `font-size:8px;font-weight:900;color:#6bff6b;text-align:center;`;
        greenLabel.textContent = 'G';
        greenCol.appendChild(greenLabel);
        const greenBars = document.createElement('div');
        greenBars.style.cssText = `display:flex;align-items:flex-end;height:32px;gap:1px;`;
        greenBars.className = 'gvf-scope-green';
        for (let i = 0; i < 16; i++) {
            const bar = document.createElement('div');
            bar.style.cssText = `flex:1;height:2px;background:#52ff52;border-radius:1px;transition:height 0.1s ease;`;
            bar.dataset.index = i;
            greenBars.appendChild(bar);
        }
        greenCol.appendChild(greenBars);
        rgbGrid.appendChild(greenCol);

        const blueCol = document.createElement('div');
        blueCol.style.cssText = `display:flex;flex-direction:column;gap:1px;`;
        const blueLabel = document.createElement('div');
        blueLabel.classList.add('gvf-scope-ch');
        blueLabel.style.cssText = `font-size:8px;font-weight:900;color:#6b6bff;text-align:center;`;
        blueLabel.textContent = 'B';
        blueCol.appendChild(blueLabel);
        const blueBars = document.createElement('div');
        blueBars.style.cssText = `display:flex;align-items:flex-end;height:32px;gap:1px;`;
        blueBars.className = 'gvf-scope-blue';
        for (let i = 0; i < 16; i++) {
            const bar = document.createElement('div');
            bar.style.cssText = `flex:1;height:2px;background:#5252ff;border-radius:1px;transition:height 0.1s ease;`;
            bar.dataset.index = i;
            blueBars.appendChild(bar);
        }
        blueCol.appendChild(blueBars);
        rgbGrid.appendChild(blueCol);

        rgbSection.appendChild(rgbGrid);

        const satSection = document.createElement('div');
        satSection.style.cssText = `display:flex;flex-direction:column;gap:2px;`;

        const satTitle = document.createElement('div');
        satTitle.style.cssText = `font-size:9px;font-weight:900;color:#cfcfcf;text-transform:uppercase;letter-spacing:0.5px;`;
        satTitle.className = 'gvf-scope-title';
        satTitle.textContent = 'Saturation';
        satSection.appendChild(satTitle);

        const satMeter = document.createElement('div');
        satMeter.className = 'gvf-scope-box';
        satMeter.style.cssText = `
      display:flex;align-items:center;gap:6px;
      background:rgba(20,20,20,0.6);border-radius:4px;padding:4px;
    `;

        const satBarBg = document.createElement('div');
        satBarBg.className = 'gvf-scope-sat-track';
        satBarBg.style.cssText = `flex:1;height:8px;background:#333;border-radius:4px;overflow:hidden;`;

        const satBarFill = document.createElement('div');
        satBarFill.style.cssText = `height:100%;width:0%;background:linear-gradient(90deg,#ffd700,#ff8c00);border-radius:4px;transition:width 0.1s ease;`;
        satBarFill.className = 'gvf-scope-sat-fill';

        const satValue = document.createElement('div');
        satValue.style.cssText = `font-size:9px;font-weight:900;color:#eaeaea;min-width:36px;text-align:right;`;
        satValue.className = 'gvf-scope-sat-value gvf-val';
        satValue.textContent = '0.00';

        satBarBg.appendChild(satBarFill);
        satMeter.appendChild(satBarBg);
        satMeter.appendChild(satValue);
        satSection.appendChild(satMeter);

        const avgSection = document.createElement('div');
        avgSection.className = 'gvf-scope-stats';
        avgSection.style.cssText = `
      display:grid;grid-template-columns:1fr 1fr 1fr;gap:2px;margin-top:2px;
      font-size:8px;font-weight:900;color:#aaa;
    `;

        const avgY = document.createElement('div');
        avgY.className = 'gvf-scope-avg-y gvf-scope-stat';
        avgY.style.cssText = `text-align:center;background:rgba(30,30,30,0.6);border-radius:4px;padding:2px;`;
        avgY.textContent = 'Y: 0.00';

        const avgRGB = document.createElement('div');
        avgRGB.className = 'gvf-scope-avg-rgb gvf-scope-stat';
        avgRGB.style.cssText = `text-align:center;background:rgba(30,30,30,0.6);border-radius:4px;padding:2px;`;
        avgRGB.textContent = 'RGB: 0.00';

        const avgSat = document.createElement('div');
        avgSat.className = 'gvf-scope-avg-sat gvf-scope-stat';
        avgSat.style.cssText = `text-align:center;background:rgba(30,30,30,0.6);border-radius:4px;padding:2px;`;
        avgSat.textContent = 'Sat: 0.00';

        avgSection.appendChild(avgY);
        avgSection.appendChild(avgRGB);
        avgSection.appendChild(avgSat);

        content.appendChild(lumaSection);
        content.appendChild(rgbSection);
        content.appendChild(satSection);
        content.appendChild(avgSection);

        overlay.appendChild(content);
        (document.body || document.documentElement).appendChild(overlay);
        return overlay;
    }

    const SCOPES = {
        running: false,
        canvas: document.createElement('canvas'),
        ctx: null,
        lastUpdate: 0,
        updateInterval: 100,
        lastVideo: null
    };

    SCOPES.canvas.width = 160;
    SCOPES.canvas.height = 90;
    try {
        SCOPES.ctx = SCOPES.canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    } catch (_) {
        try {
            SCOPES.ctx = SCOPES.canvas.getContext('2d', { alpha: false });
        } catch (__) {
            SCOPES.ctx = SCOPES.canvas.getContext('2d');
        }
    }

    function updateScopesData() {
        if (!scopesHudShown) return;

        const v = choosePrimaryVideo();
        if (!v || !SCOPES.ctx) return;

        if (v.paused || v.seeking || v.ended || v.readyState < 2) {
            return;
        }

        const now = nowMs();
        if (now - SCOPES.lastUpdate < SCOPES.updateInterval) return;

        try {
            const w = Math.max(2, v.videoWidth || 0);
            const h = Math.max(2, v.videoHeight || 0);
            if (!w || !h) return;

            const cssFilter = getAppliedCssFilterString(v);

            SCOPES.ctx.save();
            if (cssFilter) {
                SCOPES.ctx.filter = cssFilter;
            }
            SCOPES.ctx.drawImage(v, 0, 0, 160, 90);
            SCOPES.ctx.restore();

            let imgData;
            try {
                imgData = SCOPES.ctx.getImageData(0, 0, 160, 90);
            } catch (e) {
                SCOPES.lastUpdate = now;
                return;
            }

            const d = imgData.data;

            const lumaHist = new Array(16).fill(0);
            const redHist = new Array(16).fill(0);
            const greenHist = new Array(16).fill(0);
            const blueHist = new Array(16).fill(0);

            let sumR = 0, sumG = 0, sumB = 0, sumSat = 0;
            let count = 0;

            for (let y = 0; y < 90; y += 2) {
                for (let x = 0; x < 160; x += 2) {
                    const i = (y * 160 + x) * 4;
                    const r = d[i];
                    const g = d[i + 1];
                    const b = d[i + 2];

                    const yVal = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
                    const lumaBucket = Math.floor(yVal / 16);
                    if (lumaBucket >= 0 && lumaBucket < 16) lumaHist[lumaBucket]++;

                    const rBucket = Math.floor(r / 16);
                    const gBucket = Math.floor(g / 16);
                    const bBucket = Math.floor(b / 16);
                    if (rBucket >= 0 && rBucket < 16) redHist[rBucket]++;
                    if (gBucket >= 0 && gBucket < 16) greenHist[gBucket]++;
                    if (bBucket >= 0 && bBucket < 16) blueHist[bBucket]++;

                    const max = Math.max(r, g, b);
                    const min = Math.min(r, g, b);
                    const sat = max - min;

                    sumR += r;
                    sumG += g;
                    sumB += b;
                    sumSat += sat;
                    count++;
                }
            }

            if (count === 0) return;

            const maxLuma = Math.max(...lumaHist, 1);
            const maxRed = Math.max(...redHist, 1);
            const maxGreen = Math.max(...greenHist, 1);
            const maxBlue = Math.max(...blueHist, 1);

            document.querySelectorAll('.gvf-scope-luma [data-index]').forEach(bar => {
                const idx = parseInt(bar.dataset.index);
                const val = lumaHist[idx] || 0;
                const pct = (val / maxLuma) * 36;
                bar.style.height = Math.max(2, pct) + 'px';
            });

            document.querySelectorAll('.gvf-scope-red [data-index]').forEach(bar => {
                const idx = parseInt(bar.dataset.index);
                const val = redHist[idx] || 0;
                const pct = (val / maxRed) * 28;
                bar.style.height = Math.max(2, pct) + 'px';
            });

            document.querySelectorAll('.gvf-scope-green [data-index]').forEach(bar => {
                const idx = parseInt(bar.dataset.index);
                const val = greenHist[idx] || 0;
                const pct = (val / maxGreen) * 28;
                bar.style.height = Math.max(2, pct) + 'px';
            });

            document.querySelectorAll('.gvf-scope-blue [data-index]').forEach(bar => {
                const idx = parseInt(bar.dataset.index);
                const val = blueHist[idx] || 0;
                const pct = (val / maxBlue) * 28;
                bar.style.height = Math.max(2, pct) + 'px';
            });

            const avgSat = sumSat / count / 255;
            const satPct = Math.min(100, avgSat * 200);
            const satFill = document.querySelector('.gvf-scope-sat-fill');
            const satValue = document.querySelector('.gvf-scope-sat-value');
            if (satFill) satFill.style.width = satPct + '%';
            if (satValue) satValue.textContent = avgSat.toFixed(2);

            const avgY = (0.299 * (sumR / count) + 0.587 * (sumG / count) + 0.114 * (sumB / count)) / 255;
            const avgR = (sumR / count) / 255;
            const avgG = (sumG / count) / 255;
            const avgB = (sumB / count) / 255;
            const avgRGB = (avgR + avgG + avgB) / 3;

            const avgYEl = document.querySelector('.gvf-scope-avg-y');
            const avgRGBEl = document.querySelector('.gvf-scope-avg-rgb');
            const avgSatEl = document.querySelector('.gvf-scope-avg-sat');

            if (avgYEl) avgYEl.textContent = `Y: ${avgY.toFixed(2)}`;
            if (avgRGBEl) avgRGBEl.textContent = `RGB: ${avgRGB.toFixed(2)}`;
            if (avgSatEl) avgSatEl.textContent = `Sat: ${avgSat.toFixed(2)}`;

            SCOPES.lastUpdate = now;

        } catch (e) {
            if (debug) console.log('[GVF] Scopes update failed:', e);
            SCOPES.lastUpdate = now;
        }
    }

    function startScopesLoop() {
        if (SCOPES.running) return;
        SCOPES.running = true;

        const loop = () => {
            if (!SCOPES.running) return;

            if (scopesHudShown) {
                try {
                    updateScopesData();
                } catch (e) {
                    if (debug) console.log('[GVF] Scopes loop error:', e);
                }
            }

            setTimeout(loop, SCOPES.updateInterval);
        };

        setTimeout(loop, 100);
    }

    function exportSettings() {
        return {
            schema: 'gvf-settings',
            ver: '1.10',
            baseOtp: !!enabled,
            notify: !!notify,
            darkMoody: !!darkMoody,
            tealOrange: !!tealOrange,
            vibrantSat: !!vibrantSat,

            sl: nFix(normSL(), 1),
            sr: nFix(normSR(), 1),
            bl: nFix(normBL(), 1),
            wl: nFix(normWL(), 1),
            ...(isFirefox() ? {} : { dn: nFix(normDN(), 1) }),
            ...(isFirefox() ? {} : { edge: nFix(normEDGE(), 2) }),

            hdr: nFix(normHDR(), 2),
            profile: String(profile),
            lutProfile: String((typeof activeLutProfileKey==='string' && activeLutProfileKey.trim()) ? activeLutProfileKey.trim() : 'none'),
            renderMode: String(renderMode),

            autoOn: !!autoOn,
            autoStrength: nFix(autoStrength, 2),
            autoLockWB: !!autoLockWB,

            adaptiveFps: {
                min: ADAPTIVE_FPS.MIN,
                max: ADAPTIVE_FPS.MAX,
                current: ADAPTIVE_FPS.current
            },

            user: {
                contrast: nFix(normU(u_contrast), 1),
                black: nFix(normU(u_black), 1),
                white: nFix(normU(u_white), 1),
                highlights: nFix(normU(u_highlights), 1),
                shadows: nFix(normU(u_shadows), 1),
                saturation: nFix(normU(u_sat), 1),
                vibrance: nFix(normU(u_vib), 1),
                sharpen: nFix(normU(u_sharp), 1),
                gamma: nFix(normU(u_gamma), 1),
                grain: nFix(normU(u_grain), 1),
                hue: nFix(normU(u_hue), 1),

                r_gain: Math.round(normRGB(u_r_gain)),
                g_gain: Math.round(normRGB(u_g_gain)),
                b_gain: Math.round(normRGB(u_b_gain))
            },
            debug: !!debug,
            logs: !!logs,
            cbFilter: String(cbFilter),
            svgDetailEnhancer: { version: 2, ...wsConfig }
        };
    }

    function importSettings(obj) {
        if (!obj || typeof obj !== 'object') return false;
        if ('svgDetailEnhancer' in obj && (!obj.svgDetailEnhancer ||
            typeof obj.svgDetailEnhancer !== 'object' || Array.isArray(obj.svgDetailEnhancer))) return false;

        _suspendSync = true;
        _inSync = true;

        try {
            const u = (obj.user && typeof obj.user === 'object') ? obj.user : {};

            if ('baseOtp' in obj) enabled = !!obj.baseOtp;
            if ('notify' in obj) {
                notify = !!obj.notify;
                gmSet(K.NOTIFY, notify);
            }
            if ('darkMoody' in obj) darkMoody = !!obj.darkMoody;
            if ('tealOrange' in obj) tealOrange = !!obj.tealOrange;
            if ('vibrantSat' in obj) vibrantSat = !!obj.vibrantSat;

            if ('sl' in obj) sl = clamp(Number(obj.sl), -2, 2);
            if ('sr' in obj) sr = clamp(Number(obj.sr), -2, 2);
            if ('bl' in obj) bl = clamp(Number(obj.bl), -2, 2);
            if ('wl' in obj) wl = clamp(Number(obj.wl), -2, 2);
            if ('dn' in obj) dn = clamp(Number(obj.dn), -1.5, 1.5);
            if ('edge' in obj) edge = clamp(Number(obj.edge), 0, 1);

            if ('hdr' in obj) hdr = clamp(Number(obj.hdr), -1, 2);

            if ('profile' in obj) {
                const p = String(obj.profile).toLowerCase();
                profile = (['off', 'film', 'anime', 'gaming', 'eyecare', 'user'].includes(p) ? p : 'off');
            }

            if ('renderMode' in obj) {
                const r = String(obj.renderMode).toLowerCase();
                renderMode = (r === 'gpu' ? 'gpu' : 'svg');
            }

            if ('autoOn' in obj) autoOn = !!obj.autoOn;
            if ('autoStrength' in obj) autoStrength = clamp(Number(obj.autoStrength), 0, 1);
            if ('autoLockWB' in obj) autoLockWB = !!obj.autoLockWB;

            if ('debug' in obj) {
                debug = !!obj.debug;
                gmSet(K.DEBUG, debug);
            }
            if ('logs' in obj) {
                logs = !!obj.logs;
                gmSet(K.LOGS, logs);
                LOG.on = logs;
            }

            if ('cbFilter' in obj) {
                const cb = String(obj.cbFilter).toLowerCase();
                cbFilter = (['none', 'protanopia', 'deuteranopia', 'tritanomaly'].includes(cb) ? cb : 'none');
                gmSet(K.CB_FILTER, cbFilter);
            }


// LUT profile selection (persist/restore via IO HUD config)
if ('lutProfile' in obj) {
    const raw = String(obj.lutProfile || 'none').trim() || 'none';

    // Accept either a key ("group||name") or legacy name-only value.
    const want = lutParseKey(raw);
    let key = (raw.includes('||') || raw === 'none') ? raw : want.key;

    // If legacy name-only was stored, pick the first matching profile (any group).
    if (!raw.includes('||') && raw !== 'none') {
        const p0 = (Array.isArray(lutProfiles) ? lutProfiles : []).find(x => _lutNormName(x && x.name) === want.name) || null;
        if (p0) key = lutKeyFromProfile(p0);
    }

    setActiveLutProfile(key);

    try {
        if (lutSelectEl) lutSelectEl.value = String(activeLutProfileKey || 'none');
        if (typeof refreshLutDropdownFn === 'function') refreshLutDropdownFn();
    } catch (_) { }

    log('Imported LUT profile selection:', activeLutProfileKey);
}            if ('contrast' in u) u_contrast = normU(u.contrast);
            if ('black' in u) u_black = normU(u.black);
            if ('white' in u) u_white = normU(u.white);
            if ('highlights' in u) u_highlights = normU(u.highlights);
            if ('shadows' in u) u_shadows = normU(u.shadows);
            if ('saturation' in u) u_sat = normU(u.saturation);
            if ('vibrance' in u) u_vib = normU(u.vibrance);
            if ('sharpen' in u) u_sharp = normU(u.sharpen);
            if ('gamma' in u) u_gamma = normU(u.gamma);
            if ('grain' in u) u_grain = normU(u.grain);
            if ('hue' in u) u_hue = normU(u.hue);

            if ('r_gain' in u) u_r_gain = normRGB(u.r_gain);
            if ('g_gain' in u) u_g_gain = normRGB(u.g_gain);
            if ('b_gain' in u) u_b_gain = normRGB(u.b_gain);

            enabled = !!enabled; darkMoody = !!darkMoody; tealOrange = !!tealOrange; vibrantSat = !!vibrantSat; iconsShown = !!iconsShown;

            sl = normSL(); sr = normSR(); bl = normBL(); wl = normWL(); dn = normDN(); hdr = normHDR();

            u_contrast = normU(u_contrast);
            u_black = normU(u_black);
            u_white = normU(u_white);
            u_highlights = normU(u_highlights);
            u_shadows = normU(u_shadows);
            u_sat = normU(u_sat);
            u_vib = normU(u_vib);
            u_sharp = normU(u_sharp);
            u_gamma = normU(u_gamma);
            u_grain = normU(u_grain);
            u_hue = normU(u_hue);

            u_r_gain = normRGB(u_r_gain);
            u_g_gain = normRGB(u_g_gain);
            u_b_gain = normRGB(u_b_gain);

            gmSet(K.enabled, enabled);
            gmSet(K.moody, darkMoody);
            gmSet(K.teal, tealOrange);
            gmSet(K.vib, vibrantSat);
            gmSet(K.icons, iconsShown);

            gmSet(K.SL, sl);
            gmSet(K.SR, sr);
            gmSet(K.BL, bl);
            gmSet(K.WL, wl);
            gmSet(K.DN, dn);
            gmSet(K.EDGE, edge);

            gmSet(K.HDR, hdr);
            if (hdr !== 0) gmSet(K.HDR_LAST, hdr);

            gmSet(K.PROF, profile);
            gmSet(K.RENDER_MODE, renderMode);
            gmSet(K.NOTIFY, notify);
            gmSet(K.G_HUD, gradingHudShown);
            gmSet(K.I_HUD, ioHudShown);
            gmSet(K.S_HUD, scopesHudShown);

            gmSet(K.U_CONTRAST, u_contrast);
            gmSet(K.U_BLACK, u_black);
            gmSet(K.U_WHITE, u_white);
            gmSet(K.U_HIGHLIGHTS, u_highlights);
            gmSet(K.U_SHADOWS, u_shadows);
            gmSet(K.U_SAT, u_sat);
            gmSet(K.U_VIB, u_vib);
            gmSet(K.U_SHARP, u_sharp);
            gmSet(K.U_GAMMA, u_gamma);
            gmSet(K.U_GRAIN, u_grain);
            gmSet(K.U_HUE, u_hue);

            gmSet(K.U_R_GAIN, u_r_gain);
            gmSet(K.U_G_GAIN, u_g_gain);
            gmSet(K.U_B_GAIN, u_b_gain);

            gmSet(K.AUTO_ON, autoOn);
            gmSet(K.AUTO_STRENGTH, autoStrength);
            gmSet(K.AUTO_LOCK_WB, autoLockWB);

            setAutoOn(autoOn, { silent: true });

            if (renderMode === 'gpu') {
                applyGpuFilter();
            } else {
                regenerateSvgImmediately();
            }
            if ('svgDetailEnhancer' in obj) {
                const nextWsConfig = wsNormalizeConfig(obj.svgDetailEnhancer);
                if (JSON.stringify(nextWsConfig) !== JSON.stringify(wsConfig)) {
                    wsConfig = nextWsConfig;
                    wsSave();
                    wsRefreshRenderer();
                    document.getElementById(WS_MODAL_ID)?._gvfRefresh?.();
                }
            }
            scheduleOverlayUpdate();

            return true;
        } catch (_) {
            return false;
        } finally {
            _inSync = false;
            _suspendSync = false;
        }
    }

    function toggleRenderMode() {
        if (isFilterBlockedByDrm() && renderMode === 'svg') {
            showToggleNotification('GPU Mode blocked', false, 'DRM site — SVG only on Edge');
            return;
        }
        renderMode = renderMode === 'svg' ? 'gpu' : 'svg';
        gmSet(K.RENDER_MODE, renderMode);
        logToggle('Render Mode (Ctrl+Alt+X)', renderMode === 'gpu', `Mode: ${renderMode === 'gpu' ? 'WebGL2 Canvas Pipeline' : 'SVG'}`);

        // Save current settings in active profile
        updateCurrentProfileSettings();

        if (renderMode === 'gpu') {
            deactivateSVGMode();
            activateWebGLMode();
            applyGpuFilter();
        } else {
            deactivateWebGLMode();
            regenerateSvgImmediately();
        }

        scheduleOverlayUpdate();
    }

    function deactivateSVGMode() {
        const style = document.getElementById(STYLE_ID);
        if (style) style.remove();
        const svg = document.getElementById(SVG_ID);
        if (svg) svg.remove();
    }

    function ensureGpuSvgHost() {
        let svg = document.getElementById(GPU_SVG_ID);
        if (svg) return svg;

        svg = document.createElementNS(svgNS, 'svg');
        svg.id = GPU_SVG_ID;
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.position = 'absolute';
        svg.style.left = '-9999px';
        svg.style.top = '-9999px';

        const defs = document.createElementNS(svgNS, 'defs');
        svg.appendChild(defs);

        (document.body || document.documentElement).appendChild(svg);
        return svg;
    }

    // Auto Scene Match tone curve for the CSS path of GPU mode
    function syncGpuAutoFilter() {
        const old = document.getElementById(GPU_AUTO_FILTER_ID);
        if (!autoOn) {
            if (old) old.remove();
            return;
        }
        if (old) {
            updateAutoToneInSvg();
            return;
        }
        const svg = ensureGpuSvgHost();
        if (!svg) return;
        const f = document.createElementNS(svgNS, 'filter');
        f.setAttribute('id', GPU_AUTO_FILTER_ID);
        appendAutoToneCurve(f, '', 'a_tone');
        (svg.querySelector('defs') || svg).appendChild(f);
    }

    function upsertGpuGainFilter() {
        const svg = ensureGpuSvgHost();
        if (!svg) return;

        const defs = svg.querySelector('defs') || svg;

        let f = defs.querySelector(`#${GPU_GAIN_FILTER_ID}`);
        if (!f) {
            f = document.createElementNS(svgNS, 'filter');
            f.setAttribute('id', GPU_GAIN_FILTER_ID);
            defs.appendChild(f);
        } else {
            while (f.firstChild) f.removeChild(f.firstChild);
        }

        const r = rgbGainToFactor(u_r_gain);
        const g = rgbGainToFactor(u_g_gain);
        const b = rgbGainToFactor(u_b_gain);

        const fe = document.createElementNS(svgNS, 'feColorMatrix');
        fe.setAttribute('type', 'matrix');
        fe.setAttribute('result', 'g_rgb');
        fe.setAttribute('values', [
            r, 0, 0, 0, 0,
            0, g, 0, 0, 0,
            0, 0, b, 0, 0,
            0, 0, 0, 1, 0
        ].join(' '));
        f.appendChild(fe);

        // Sharpen + Grain (grading HUD)
        let gLast = appendUserGrain(f, appendUserSharpen(f, 'g_rgb', 'g_usharp'), 'g_ugrain');

        // Black/White Level + Contrast + Shadows + Highlights + Gamma (tone curve)
        gLast = appendUserToneCurve(f, gLast, 'g_utone');

        // Vibrance + Saturation curves
        gLast = appendUserVibrance(f, gLast, 'g_uvib');
        gLast = appendUserSaturation(f, gLast, 'g_usat');

        // Hue Correction
        gLast = appendUserHue(f, gLast, 'g_uhue');
    }

    function gpuProfileMatrixActive() {
        return (profile === 'film' || profile === 'anime' || profile === 'gaming' || profile === 'eyecare');
    }

    function upsertGpuProfileFilter() {
        const svg = ensureGpuSvgHost();
        if (!svg) return;

        const defs = svg.querySelector('defs') || svg;

        let f = defs.querySelector(`#${GPU_PROFILE_FILTER_ID}`);
        if (!f) {
            f = document.createElementNS(svgNS, 'filter');
            f.setAttribute('id', GPU_PROFILE_FILTER_ID);
            f.setAttribute('color-interpolation-filters', 'sRGB');
            defs.appendChild(f);
        } else {
            const lastP = f.getAttribute('data-prof');
            if (lastP === profile) return;
            while (f.firstChild) f.removeChild(f.firstChild);
        }

        f.setAttribute('data-prof', profile);

        const profMat = mkProfileMatrixCT(profile);
        if (profMat) f.appendChild(profMat);

        if (profile === 'eyecare') {
            const sat = document.createElementNS(svgNS, 'feColorMatrix');
            sat.setAttribute('type', 'saturate');
            sat.setAttribute('values', '0.82');
            f.appendChild(sat);

            const sepia = document.createElementNS(svgNS, 'feColorMatrix');
            sepia.setAttribute('type', 'matrix');
            sepia.setAttribute('values', [
                0.85, 0.15, 0.00, 0, 0,
                0.10, 0.80, 0.10, 0, 0,
                0.05, 0.05, 0.70, 0, 0,
                0, 0, 0, 1, 0
            ].join(' '));
            f.appendChild(sepia);

            const hue = document.createElementNS(svgNS, 'feColorMatrix');
            hue.setAttribute('type', 'hueRotate');
            hue.setAttribute('values', '-22');
            f.appendChild(hue);
        }

        if (profile === 'anime') {

            const blur = document.createElementNS(svgNS, 'feGaussianBlur');
            blur.setAttribute('stdDeviation', '0.8');
            blur.setAttribute('in', 'SourceGraphic');
            blur.setAttribute('result', 'denoised');
            f.appendChild(blur);


            const sobel = document.createElementNS(svgNS, 'feConvolveMatrix');
            sobel.setAttribute('order', '3');
            sobel.setAttribute('kernelMatrix',
                '-1 -2 -1 ' +
                ' 0  0  0 ' +
                ' 1  2  1'
            );
            sobel.setAttribute('divisor', '1');
            sobel.setAttribute('in', 'denoised');
            sobel.setAttribute('result', 'edges');
            f.appendChild(sobel);

            const componentTransfer = document.createElementNS(svgNS, 'feComponentTransfer');
            componentTransfer.setAttribute('in', 'edges');
            componentTransfer.setAttribute('result', 'darkEdges');

            const funcR = document.createElementNS(svgNS, 'feFuncR');
            funcR.setAttribute('type', 'linear');
            funcR.setAttribute('slope', '2.2');
            funcR.setAttribute('intercept', '-0.3');
            componentTransfer.appendChild(funcR);

            const funcG = funcR.cloneNode();
            const funcB = funcR.cloneNode();
            componentTransfer.appendChild(funcG);
            componentTransfer.appendChild(funcB);
            f.appendChild(componentTransfer);

            const threshold = document.createElementNS(svgNS, 'feComponentTransfer');
            threshold.setAttribute('in', 'darkEdges');
            threshold.setAttribute('result', 'thresholdEdges');

            const tFuncR = document.createElementNS(svgNS, 'feFuncR');
            tFuncR.setAttribute('type', 'linear');
            tFuncR.setAttribute('slope', '3');
            tFuncR.setAttribute('intercept', '-0.4');
            threshold.appendChild(tFuncR);

            const tFuncG = tFuncR.cloneNode();
            const tFuncB = tFuncR.cloneNode();
            threshold.appendChild(tFuncG);
            threshold.appendChild(tFuncB);
            f.appendChild(threshold);

            const blend = document.createElementNS(svgNS, 'feComposite');
            blend.setAttribute('operator', 'arithmetic');
            blend.setAttribute('k1', '0');
            blend.setAttribute('k2', '1');
            blend.setAttribute('k3', '0.3');
            blend.setAttribute('k4', '0');
            blend.setAttribute('in', 'SourceGraphic');
            blend.setAttribute('in2', 'thresholdEdges');
            blend.setAttribute('result', 'final');
            f.appendChild(blend);
        }
    }

    function removeGpuProfileFilter() {
        const svg = document.getElementById(GPU_SVG_ID);
        if (!svg) return;
        const f = svg.querySelector(`#${GPU_PROFILE_FILTER_ID}`);
        if (f && f.parentNode) f.parentNode.removeChild(f);
    }

    function upsertGpuLutFilter() {
        if (!activeLutMatrix4x5 || !Array.isArray(activeLutMatrix4x5) || activeLutMatrix4x5.length !== 20 || activeLutProfileKey === 'none') return;
        const svg = ensureGpuSvgHost();
        if (!svg) return;
        const defs = svg.querySelector('defs') || svg;
        let f = defs.querySelector(`#${GPU_LUT_FILTER_ID}`);
        const sig = matToSvgValues(activeLutMatrix4x5);
        if (f && f.getAttribute('data-sig') === sig) return; // unchanged
        if (!f) {
            f = document.createElementNS(svgNS, 'filter');
            f.setAttribute('id', GPU_LUT_FILTER_ID);
            f.setAttribute('color-interpolation-filters', 'sRGB');
            defs.appendChild(f);
        } else {
            while (f.firstChild) f.removeChild(f.firstChild);
        }
        f.setAttribute('data-sig', sig);
        const cm = document.createElementNS(svgNS, 'feColorMatrix');
        cm.setAttribute('type', 'matrix');
        cm.setAttribute('values', sig);
        f.appendChild(cm);
    }

    function removeGpuLutFilter() {
        const svg = document.getElementById(GPU_SVG_ID);
        if (!svg) return;
        const f = svg.querySelector(`#${GPU_LUT_FILTER_ID}`);
        if (f && f.parentNode) f.parentNode.removeChild(f);
    }

    function removeGpuGainFilter() {
        const svg = document.getElementById(GPU_SVG_ID);
        if (!svg) return;
        const f = svg.querySelector(`#${GPU_GAIN_FILTER_ID}`);
        if (f && f.parentNode) f.parentNode.removeChild(f);
    }

    function gpuGainActive() {
        if (profile !== 'user') return false;
        return (u_r_gain !== 128) || (u_g_gain !== 128) || (u_b_gain !== 128) || normU(u_gamma) !== 0 || normU(u_sharp) !== 0 || userGrainAmount(u_grain) > 0 || userHighlightsAmount(u_highlights) !== 0 || userShadowsAmount(u_shadows) !== 0 || userLevelsActive() || userContrastAmount(u_contrast) !== 0 || userSaturationAmount(u_sat) !== 0 || userVibranceAmount(u_vib) !== 0 || userHueDegrees(u_hue) !== 0;
    }

    function applyGpuFilter() {
        if (isFilterBlockedByDrm()) {
            const s = document.getElementById(STYLE_ID);
            if (s) s.remove();
            scheduleOverlayUpdate();
            return;
        }
        if (renderMode === 'gpu' && webglPipeline && webglPipeline.active) {
            let style = document.getElementById(STYLE_ID);
            if (style) style.remove();
            // Mark params dirty so paused video gets one re-render with new settings
            webglPipeline.markParamsDirty();
            scheduleOverlayUpdate();
            return;
        }

        let style = document.getElementById(STYLE_ID);

        const nothingOn =
            !enabled && !darkMoody && !tealOrange && !vibrantSat && normEDGE() === 0 && normHDR() === 0 && (profile === 'off') && !autoOn && cbFilter === 'none'
            && (!activeLutMatrix4x5 || String(activeLutProfileKey || 'none') === 'none');

        if (nothingOn) {
            if (style) style.remove();
            removeGpuGainFilter();
            scheduleOverlayUpdate();
            return;
        }

        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            document.head.appendChild(style);
        }

        syncGpuAutoFilter();
        let gpuFilterString = getGpuFilterString();

        if (gpuProfileMatrixActive()) {
            upsertGpuProfileFilter();
            const urlP = `url(#${GPU_PROFILE_FILTER_ID})`;
            gpuFilterString = gpuFilterString ? (gpuFilterString + ' ' + urlP) : urlP;
        } else {
            removeGpuProfileFilter();
        }

        if (gpuGainActive()) {
            upsertGpuGainFilter();
            const url = `url(#${GPU_GAIN_FILTER_ID})`;
            gpuFilterString = gpuFilterString ? (gpuFilterString + ' ' + url) : url;
        } else {
            removeGpuGainFilter();
        }

        // LUT filter — inject as SVG feColorMatrix on GPU fallback path
        if (activeLutMatrix4x5 && Array.isArray(activeLutMatrix4x5) && activeLutMatrix4x5.length === 20 && activeLutProfileKey !== 'none') {
            upsertGpuLutFilter();
            const urlLut = `url(#${GPU_LUT_FILTER_ID})`;
            gpuFilterString = gpuFilterString ? (gpuFilterString + ' ' + urlLut) : urlLut;
        } else {
            removeGpuLutFilter();
        }

        const outlineCss = (PROFILE_VIDEO_OUTLINE && profile !== 'off')
            ? `outline: 2px solid ${(PROF[profile] || PROF.off).color} !important; outline-offset: -2px;`
            : `outline: none !important;`;

        const finalFilter = (gpuFilterString && String(gpuFilterString).trim()) ? String(gpuFilterString).trim() : 'none';

        style.textContent = `
      video {
        will-change: filter;
        transform: translateZ(0);
        filter: ${finalFilter} !important;
        ${outlineCss}
      }
    `;

        // Force GLSL/Canvas2D/WebGL overlays to re-render once even if video is paused
        CustomWebglOverlayManager.forceRender();
        CustomCanvas2DOverlayManager.forceRender();
        if (webglPipeline && webglPipeline.active) webglPipeline.markParamsDirty();
        scheduleOverlayUpdate();
    }

    function updateMainOverlayState(overlay) {
        if (!iconsShown) { overlay.style.display = 'none'; return; }
        overlay.style.display = 'flex';

        const state = {
            base: enabled,
            moody: darkMoody,
            teal: tealOrange,
            vib: vibrantSat,
            hdr: (normHDR() !== 0),
            auto: autoOn,
            mode: true
        };

        overlay.querySelectorAll('[data-key]').forEach(el => {
            const key = el.dataset.key;
            let on = !!state[key];

            if (key === 'mode') {
                el.textContent = renderMode === 'gpu' ? 'C' : 'S';
                on = true;
                el.style.color = renderMode === 'gpu' ? '#ffaa00' : '#88ccff';
                el.style.background = 'rgba(255,255,255,0.15)';
            } else {
                el.style.color = on ? '#fff' : '#666';
                el.style.background = on ? 'rgba(255,255,255,0.22)' : '#000';
            }
            el.style.boxShadow = '0 0 0 1px rgba(255,255,255,0.18) inset';
            el.classList.toggle('is-on', on);
        });

        const badge = overlay.querySelector('.gvf-prof-badge');
        if (badge) {
            const p = PROF[profile] || PROF.off;
            const c = p.color;
            badge.textContent = `${p.name} (C)`;

            if (c && c !== 'transparent') {
                badge.style.background = 'rgba(0,0,0,0.92)';
                badge.style.border = `1px solid ${c}`;
                badge.style.boxShadow = `0 0 0 1px rgba(255,255,255,0.14) inset, 0 0 0 2px ${c}, 0 0 18px ${c}55`;
            } else {
                badge.style.background = 'rgba(0,0,0,0.92)';
                badge.style.border = '1px solid rgba(255,255,255,0.10)';
                badge.style.boxShadow = '0 0 0 1px rgba(255,255,255,0.14) inset';
            }
        }

        const renderBadge = overlay.querySelector('.gvf-render-badge');
        if (renderBadge) {
            renderBadge.textContent = renderMode === 'gpu' ? 'GPU' : 'SVG';
            renderBadge.style.color = renderMode === 'gpu' ? '#ffaa00' : '#88ccff';
        }

        const setPair = (name, v) => {
            const r = overlay.querySelector(`[data-gvf-range="${cssEscape(name)}"]`);
            const t = overlay.querySelector(`[data-gvf-val="${cssEscape(name)}"]`);
            if (r) { r.value = String(v); paintRange(r); }
            if (t) t.textContent = Number(v).toFixed(2);
        };

        setPair('SL', normSL());
        setPair('SR', normSR());
        setPair('BL', normBL());
        setPair('WL', normWL());
        setPair('DN', normDN());
        setPair('HDR', normHDR());
    }

    function updateGradingOverlayState(overlay) {
        if (!gradingHudShown) { overlay.style.display = 'none'; return; }
        overlay.style.display = 'flex';

        const setPair = (name, v) => {
            const r = overlay.querySelector(`[data-gvf-range="${cssEscape(name)}"]`);
            const t = overlay.querySelector(`[data-gvf-val="${cssEscape(name)}"]`);
            if (r) { r.value = String(v); paintRange(r); }
            if (t) t.textContent = Number(v).toFixed(1);
        };

        setPair('U_CONTRAST', normU(u_contrast));
        setPair('U_BLACK', normU(u_black));
        setPair('U_WHITE', normU(u_white));
        setPair('U_HIGHLIGHTS', normU(u_highlights));
        setPair('U_SHADOWS', normU(u_shadows));
        setPair('U_SAT', normU(u_sat));
        setPair('U_VIB', normU(u_vib));
        setPair('U_SHARP', normU(u_sharp));
        setPair('U_GAMMA', normU(u_gamma));
        setPair('U_GRAIN', normU(u_grain));
        setPair('U_HUE', normU(u_hue));

        const setRGBPair = (name, v) => {
            const r = overlay.querySelector(`[data-gvf-range="${cssEscape(name)}"]`);
            const t = overlay.querySelector(`[data-gvf-val="${cssEscape(name)}"]`);
            if (r) { r.value = String(v); paintRange(r); }
            if (t) t.textContent = String(Math.round(v));
        };

        setRGBPair('U_R_GAIN', normRGB(u_r_gain));
        setRGBPair('U_G_GAIN', normRGB(u_g_gain));
        setRGBPair('U_B_GAIN', normRGB(u_b_gain));

        // Update color blindness dropdown
        const cbSelect = overlay.querySelector('[data-gvf-select="cb_filter"]');
        if (cbSelect) {
            cbSelect.value = cbFilter;
        }
    }

    function updateIOOverlayState(overlay) {
        if (!ioHudShown) { overlay.style.display = 'none'; return; }
        overlay.style.display = 'flex';

        try {
            const btnRec = overlay.__btnRec;
            const status = overlay.__status;
            if (btnRec && !REC.active) {
                const v = getActiveVideoForCapture();
                if (!v) {
                    btnRec.disabled = true;
                    btnRec.textContent = 'No video';
                    btnRec.style.opacity = '0.55';
                    btnRec.style.cursor = 'not-allowed';
                } else {
                    const chk = canBakeToCanvas(v);
                    if (!chk.ok) {
                        btnRec.disabled = true;
                        btnRec.textContent = 'DRM blocked';
                        btnRec.style.opacity = '0.55';
                        btnRec.style.cursor = 'not-allowed';
                        if (status && status.textContent === 'Tip: paste JSON here → Save') {
                            status.textContent = `Recording disabled: ${chk.reason}`;
                        }
                    } else {
                        if (isFirefox()) {
                            btnRec.disabled = true;
                            btnRec.textContent = 'Record';
                            btnRec.title = 'Not supported in Firefox.';
                            btnRec.style.opacity = '0.4';
                            btnRec.style.cursor = 'not-allowed';
                        } else {
                            btnRec.disabled = false;
                            btnRec.textContent = 'Record';
                            btnRec.style.opacity = '1';
                            btnRec.style.cursor = 'pointer';
                        }

                        if (isFirefox()) {
                            const tap = ensureAudioTap(v);
                            if (tap && tap.tracks && tap.tracks.length && status && !status.textContent.startsWith('Recording disabled')) {
                                if (status.textContent === 'Tip: paste JSON here → Save') {
                                    status.textContent = 'Firefox: recording uses WebAudio tap (should keep audio + no auto-mute).';
                                }
                            }
                        }
                    }
                }
            }

            // Update Debug button
            const btnDebug = Array.from(overlay.querySelectorAll('button')).find(b => b.textContent.startsWith('🐞') || b.textContent.startsWith('Debug'));
            if (btnDebug) {
                btnDebug.textContent = debug ? '🐞 Debug: ON' : '🐞 Debug: OFF';
                btnDebug.style.background = debug ? 'rgba(0,255,0,0.2)' : 'rgba(255,0,0,0.2)';
                btnDebug.style.border = debug ? '1px solid #00ff00' : '1px solid #ff0000';
                btnDebug.style.color = debug ? '#00ff00' : '#ff6666';
            }

            // Config Button Status
            const btnConfig = Array.from(overlay.querySelectorAll('button')).find(b => b.textContent.includes('Config'));
            if (btnConfig) {
                if (configMenuVisible) {
                    btnConfig.style.background = 'rgba(42, 111, 219, 0.6)';
                } else {
                    btnConfig.style.background = 'rgba(42, 111, 219, 0.4)';
                }
            }
            // Sync GLSL mode dropdown
            const glslModeSelEl = overlay.querySelector('.gvf-glsl-mode-sel');
            if (glslModeSelEl) glslModeSelEl.value = glslMode;
        } catch (_) { }

        const ta = overlay.querySelector('.gvf-io-text');
        if (!ta) return;
        if (ta.dataset.dirty) return;

        ta.value = JSON.stringify(exportSettings(), null, 2);
    }

    function updateScopesOverlayState(overlay) {
        if (!scopesHudShown) { overlay.style.display = 'none'; return; }
        overlay.style.display = 'flex';
    }

    const fsWraps2 = new WeakMap();

    function ensureFsWrapper(video) {
        if (fsWraps2.has(video)) return fsWraps2.get(video);
        if (!video || !video.parentNode) return null;

        const parent = video.parentNode;

        const wrap = document.createElement('div');
        wrap.className = 'gvf-fs-wrap';
        wrap.style.cssText = `
      position: relative;display: inline-block;width: 100%;height: 100%;
      max-width: 100%;background: black;
    `;

        const ph = document.createComment('gvf-video-placeholder');
        parent.insertBefore(ph, video);
        parent.insertBefore(wrap, video);
        wrap.appendChild(video);

        wrap.__gvfPlaceholder = ph;
        fsWraps2.set(video, wrap);
        return wrap;
    }

    function restoreFromFsWrapper(video) {
        const wrap = fsWraps2.get(video);
        if (!wrap) return;
        const ph = wrap.__gvfPlaceholder;
        if (ph && ph.parentNode) {
            ph.parentNode.insertBefore(video, ph);
            ph.parentNode.removeChild(ph);
        }
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        fsWraps2.delete(video);
    }

    function patchFullscreenRequest(video) {
        if (!video || video.__gvfFsPatched) return;
        video.__gvfFsPatched = true;

        if (typeof video.webkitEnterFullscreen === 'function') return;

        const origReq = video.requestFullscreen || video.webkitRequestFullscreen || video.msRequestFullscreen;
        if (!origReq) return;

        const callWrapFs = async () => {
            const wrap = ensureFsWrapper(video);
            if (!wrap) return origReq.call(video);
            const req = wrap.requestFullscreen || wrap.webkitRequestFullscreen || wrap.msRequestFullscreen;
            if (req) return req.call(wrap);
            return origReq.call(video);
        };

        if (video.requestFullscreen) {
            const _orig = video.requestFullscreen.bind(video);
            video.requestFullscreen = function () { return callWrapFs() || _orig(); };
        }
        if (video.webkitRequestFullscreen) {
            const _orig = video.webkitRequestFullscreen.bind(video);
            video.webkitRequestFullscreen = function () { return callWrapFs() || _orig(); };
        }
        if (video.msRequestFullscreen) {
            const _orig = video.msRequestFullscreen.bind(video);
            video.msRequestFullscreen = function () { return callWrapFs() || _orig(); };
        }
    }

    function getOverlayContainer(video) {
        const fsEl = getFsEl();
        const wrap = fsWraps2.get(video);

        if (fsEl && wrap && fsEl === wrap) return wrap;

        if (fsEl && (fsEl === video || (fsEl.contains && fsEl.contains(video)))) {
            if (fsEl.tagName && fsEl.tagName.toLowerCase() === 'video') return document.body || document.documentElement;
            return fsEl;
        }
        return document.body || document.documentElement;
    }

    function positionOverlayAt(video, overlay, dx, dy) {
        const fsEl = getFsEl();
        const container = getOverlayContainer(video);

        if (overlay.parentNode !== container) container.appendChild(overlay);

        const isWrapFs = fsEl && container === fsEl && fsEl.classList && fsEl.classList.contains('gvf-fs-wrap');
        overlay.style.position = isWrapFs ? 'absolute' : 'fixed';

        const r = gvfCachedRect(video);
        if (!r || r.width < 40 || r.height < 40) { overlay.style.display = 'none'; return; }

        if (!fsEl) {
            if (r.bottom < 0 || r.right < 0 || r.top > _gvfVpH || r.left > _gvfVpW) {
                overlay.style.display = 'none';
                return;
            }
        }

        if (overlay.classList.contains('gvf-video-overlay-scopes')) {
            if (isWrapFs) {
                const cr = gvfCachedRect(container);
                overlay.style.top = `${Math.round((r.top - cr.top) + dy)}px`;
                overlay.style.left = `${Math.round((r.left - cr.left) + dx)}px`;
                overlay.style.transform = 'none';
            } else {
                overlay.style.top = `${Math.round(r.top + dy)}px`;
                overlay.style.left = `${Math.round(r.left + dx)}px`;
                overlay.style.transform = 'none';
            }
        } else {
            if (isWrapFs) {
                const cr = gvfCachedRect(container);
                overlay.style.top = `${Math.round((r.top - cr.top) + dy)}px`;
                overlay.style.left = `${Math.round((r.left - cr.left) + r.width - dx)}px`;
                overlay.style.transform = 'translateX(-100%) translateZ(0)';
            } else {
                overlay.style.top = `${Math.round(r.top + dy)}px`;
                overlay.style.left = `${Math.round(r.left + r.width - dx)}px`;
                overlay.style.transform = 'translateX(-100%) translateZ(0)';
            }
        }

        // Grading / IO HUD start far below the video top: keep the whole panel on screen
        // (cap the height to the space left below it, the rest scrolls inside the panel)
        if (overlay.classList.contains('gvf-video-overlay-grade') || overlay.classList.contains('gvf-video-overlay-io')) {
            const limitH = isWrapFs ? gvfCachedRect(container).height : _gvfVpH;
            const topPx = parseFloat(overlay.style.top) || 0;
            const maxH = `${Math.max(160, Math.round(limitH - topPx - 12))}px`;
            if (overlay.style.maxHeight !== maxH) overlay.style.maxHeight = maxH;
            if (overlay.style.overflowY !== 'auto') overlay.style.overflowY = 'auto';
        }
    }

    function ensureOverlays() {
        document.querySelectorAll('video').forEach(v => {
            patchFullscreenRequest(v);

            if (!overlaysMain.has(v)) overlaysMain.set(v, mkMainOverlay());
            if (!overlaysGrade.has(v)) overlaysGrade.set(v, mkGradingOverlay());
            if (!overlaysIO.has(v)) overlaysIO.set(v, mkIOOverlay());
            if (!overlaysScopes.has(v)) overlaysScopes.set(v, mkScopesOverlay());
            if (debug && !overlaysAutoDot.has(v)) overlaysAutoDot.set(v, mkAutoDotOverlay());
        });
    }

    function updateAllOverlays() {
        ensureOverlays();
        updateCustomWebglOverlays();
        updateCustomCanvas2DOverlays();
        updateCustomAudioOverlays();

        const primary = choosePrimaryVideo();
        const hudPrimary = getHudPrimaryVideo();

        document.querySelectorAll('video').forEach(v => {
            const oMain = overlaysMain.get(v);
            const oGr = overlaysGrade.get(v);
            const oIO = overlaysIO.get(v);
            const oScopes = overlaysScopes.get(v);
            const oDot = overlaysAutoDot.get(v);
            const visible = isVideoRenderable(v);
            const hudVisible = isHudVideoVisible(v);

            if (oMain) {
                updateMainOverlayState(oMain);
                if (iconsShown && hudVisible && hudPrimary === v) positionOverlayAt(v, oMain, 10, 10);
                else oMain.style.display = 'none';
            }
            if (oGr) {
                if (gradingHudShown && hudVisible && hudPrimary === v) {
                    updateGradingOverlayState(oGr);
                    positionOverlayAt(v, oGr, 10, 10 + 280);
                } else {
                    oGr.style.display = 'none';
                }
            }
            if (oIO) {
                if (ioHudShown && hudVisible && hudPrimary === v) {
                    updateIOOverlayState(oIO);
                    positionOverlayAt(v, oIO, 10, 10 + 560);
                } else {
                    oIO.style.display = 'none';
                }
            }
            if (oScopes) {
                if (scopesHudShown && hudVisible && hudPrimary === v) {
                    updateScopesOverlayState(oScopes);
                    positionOverlayAt(v, oScopes, 10, 10);
                } else {
                    oScopes.style.display = 'none';
                }
            }

            if (oDot) {
                applyAutoDotStyle(oDot);

                if (!debug || !autoOn || !primary || v !== primary || !visible) {
                    oDot.style.display = 'none';
                } else {
                    positionOverlayAt(v, oDot, 10, 10);
                    oDot.style.display = 'block';
                }
            }
        });
    }

    function scheduleOverlayUpdate() {
        if (rafScheduled) return;
        rafScheduled = true;
        // After the frame is painted (layout clean) instead of inside rAF (before layout): the
        // getComputedStyle()/rect reads in updateAllOverlays() no longer force a reflow while the
        // page is busy with hover effects. Runs ~4x/s via timeupdate, so this matters.
        gvfAfterNextPaint(() => {
            rafScheduled = false;
            updateAllOverlays();
        });
    }

    // Moves GVF modals/panels into the fullscreen element so they remain visible.
    // Called on fullscreenchange; also called when a panel is opened while in FS.
    function reparentGvfModals() {
        const fsEl = getFsEl();
        // a <video> cannot render child elements -> fall back to body in that case
        const target = (fsEl && fsEl.tagName !== 'VIDEO') ? fsEl : (document.body || document.documentElement);
        const IDS = [CONFIG_MENU_ID, LUT_CONFIG_MENU_ID, 'gvf-custom-svg-modal', EXPERT_MODAL_ID, WS_MODAL_ID];
        IDS.forEach(id => {
            const el = document.getElementById(id);
            if (el && el.parentNode !== target) {
                target.appendChild(el);
            }
        });
    }

    function onFsChange() {
        const fsEl = getFsEl();
        if (!fsEl) {
            document.querySelectorAll('video').forEach(v => {
                if (fsWraps2.has(v)) restoreFromFsWrapper(v);
            });
        }
        CustomWebglOverlayManager.reparentAll();
        CustomCanvas2DOverlayManager.reparentAll();
        CustomAudioOverlayManager.reparentAll();
        reparentGvfModals();
        scheduleOverlayUpdate();
    }

    // -------------------------
    // Before/After compare slider (Ctrl+Alt+U)
    // Draws the unfiltered video onto a canvas above the filtered output and
    // clips it to the left of a draggable divider: left = Before, right = After.
    // -------------------------
    const BeforeAfterSlider = (() => {
        const ROOT_ID = 'gvf-before-after-slider';
        const KNOB_ID = 'gvf-before-after-knob';
        // root: canvas + line + labels, placed next to the <video> so the site's
        // player controls (volume, mute, seekbar …) keep painting on top of it.
        // knob: only the small drag handle lives in a top-level fixed layer, so it
        // stays grabbable even when the player puts a click-catcher over the video.
        let root = null, canvas = null, ctx = null, line = null, knob = null;
        let video = null, pos = 0.5, raf = 0, dragging = false;
        let lastTime = -1, lastW = 0, lastH = 0, lastRect = null;
        // Frame-gekoppelte Planung: höchstens ein offener requestVideoFrameCallback je
        // Vergleich, eine Position-Refresh-Spur (Scroll/Resize) und ein Forced-Update-Flag
        // für Seek-/Größenänderungen in der Pause.
        let vfcId = 0, vfcPending = false, posRaf = 0, sizeDirty = true, forcedUpdate = false;
        let lastPresented = -1;
        let ro = null, boundV = null, vEvents = null, visHandler = null, fsHandler = null, scrollHandler = null;

        function mkLabel(text, side) {
            const l = document.createElement('div');
            l.textContent = text;
            l.style.cssText = `position:absolute;top:10px;${side}:10px;padding:3px 8px;border-radius:4px;` +
                'background:rgba(0,0,0,0.65);color:#fff;font:600 12px/1.4 system-ui,sans-serif;' +
                'pointer-events:none;letter-spacing:0.5px;';
            return l;
        }

        function build() {
            root = document.createElement('div');
            root.id = ROOT_ID;
            root.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:auto;' +
                'pointer-events:none;overflow:hidden;margin:0;padding:0;border:0;transform:none;';

            canvas = document.createElement('canvas');
            canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;filter:none !important;';
            ctx = canvas.getContext('2d', { alpha: true });

            line = document.createElement('div');
            line.style.cssText = 'position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;' +
                'box-shadow:0 0 4px rgba(0,0,0,0.8);pointer-events:none;';

            root.appendChild(canvas);
            root.appendChild(mkLabel('BEFORE', 'left'));
            root.appendChild(mkLabel('AFTER', 'right'));
            root.appendChild(line);

            knob = document.createElement('div');
            knob.id = KNOB_ID;
            knob.textContent = '◀▶';
            knob.style.cssText = 'position:fixed;left:0;top:0;width:36px;height:36px;margin:-18px 0 0 -18px;' +
                'border-radius:50%;background:#fff;color:#222;display:flex;align-items:center;justify-content:center;' +
                'font:bold 10px/1 system-ui,sans-serif;box-shadow:0 0 6px rgba(0,0,0,0.7);user-select:none;' +
                'cursor:ew-resize;pointer-events:auto;touch-action:none;z-index:2147483647;';

            const onMove = (e) => {
                if (!dragging || !lastRect || lastRect.width <= 0) return;
                pos = clamp((e.clientX - lastRect.left) / lastRect.width, 0, 1);
                applyPos();
                e.preventDefault();
                e.stopPropagation();
            };
            knob.addEventListener('pointerdown', (e) => {
                dragging = true;
                try { knob.setPointerCapture(e.pointerId); } catch (_) { }
                e.preventDefault();
                e.stopPropagation();
            });
            knob.addEventListener('pointermove', onMove);
            const end = (e) => {
                dragging = false;
                try { knob.releasePointerCapture(e.pointerId); } catch (_) { }
                e.stopPropagation();
            };
            knob.addEventListener('pointerup', end);
            knob.addEventListener('pointercancel', end);
            ['click', 'dblclick', 'mousedown', 'mouseup'].forEach(ev =>
                knob.addEventListener(ev, (e) => e.stopPropagation()));
        }

        function applyPos() {
            // Native <video controls> are painted inside the video box → leave the bottom strip uncovered
            const bottom = (video && video.controls) ? 48 : 0;
            canvas.style.clipPath = `inset(0 ${(100 - pos * 100).toFixed(3)}% ${bottom}px 0)`;
            line.style.left = `${(pos * 100).toFixed(3)}%`;
            if (lastRect) {
                knob.style.left = `${lastRect.left + pos * lastRect.width}px`;
                knob.style.top = `${lastRect.top + lastRect.height / 2}px`;
            }
        }

        function isGvfNode(n) {
            if (!n || n.nodeType !== 1) return n && n.nodeType !== 1; // skip text/comments
            if (n.id && n.id.startsWith('gvf')) return true;
            for (const a of n.attributes) if (a.name.startsWith('data-gvf')) return true;
            return false;
        }

        // Insert root right after the video (and GVF's own overlay canvases), NOT at the
        // end of the parent with a huge z-index: players that keep their controls as
        // siblings of the <video> (e.g. .video-wrap > video + .video-controls) must stay on top.
        function attach() {
            const parent = video.parentElement || document.body;
            const gpuWrap = parent.querySelector(`:scope > [${WEBGL_WRAPPER_ATTR}]`);
            if (gpuWrap) {
                // GPU pipeline active: sit inside its wrapper, above the rendered canvas
                if (root.parentNode !== gpuWrap || root.nextSibling) gpuWrap.appendChild(root);
                root.style.zIndex = 'auto';
            } else {
                let ok = root.parentNode === parent;
                if (ok) {
                    let n = video.nextSibling;
                    while (n && n !== root && isGvfNode(n)) n = n.nextSibling;
                    ok = n === root;
                }
                if (!ok) {
                    let ref = video.nextSibling;
                    while (ref && ref !== root && isGvfNode(ref)) ref = ref.nextSibling;
                    if (ref !== root) parent.insertBefore(root, ref);
                }
                // Same stacking level as the video → painted above it (DOM order), below controls
                const vz = getComputedStyle(video).zIndex;
                root.style.zIndex = (vz && vz !== 'auto') ? vz : 'auto';
            }
            const top = getFsEl() || document.body || document.documentElement;
            if (knob.parentNode !== top) top.appendChild(knob);
        }

        // Position root over the video, relative to root's containing block
        function place(rect) {
            const op = root.offsetParent;
            let ox = -window.scrollX, oy = -window.scrollY;
            if (op && !((op === document.body || op === document.documentElement) && getComputedStyle(op).position === 'static')) {
                const r = op.getBoundingClientRect();
                ox = r.left + op.clientLeft - op.scrollLeft;
                oy = r.top + op.clientTop - op.scrollTop;
            }
            root.style.left = `${rect.left - ox}px`;
            root.style.top = `${rect.top - oy}px`;
            root.style.width = `${rect.width}px`;
            root.style.height = `${rect.height}px`;
        }

        function draw(force) {
            if (!root || !video) return;
            // Position aus dem vorhandenen Cache (GvfRectCache) — kein Layout-Read pro Frame.
            const rect = gvfCachedRect(video) || video.getBoundingClientRect();
            if (!rect) return;
            lastRect = rect;
            place(rect);
            applyPos();

            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const cw = Math.max(1, Math.round(rect.width * dpr));
            const ch = Math.max(1, Math.round(rect.height * dpr));
            const sizeChanged = cw !== lastW || ch !== lastH;
            if (sizeChanged) { canvas.width = cw; canvas.height = ch; lastW = cw; lastH = ch; }

            const t = video.currentTime;
            forcedUpdate = forcedUpdate || sizeDirty;
            // Pixelkopie nur bei neuem Videobild, Größenwechsel oder erzwungenem Update:
            // Trennlinien-Ziehen und reine Positionsupdates enden hier, ohne den
            // Canvas anzufassen. Höstens eine Kopie je Videoframe-Callback.
            if (!force && !forcedUpdate && !sizeChanged && t === lastTime && video.paused) return;
            lastTime = t;
            forcedUpdate = false;
            sizeDirty = false;

            const vw = video.videoWidth, vh = video.videoHeight;
            if (!ctx) return;
            ctx.clearRect(0, 0, cw, ch);
            if (!vw || !vh) return;
            // Emulate object-fit: contain (default for <video>)
            const fit = (getComputedStyle(video).objectFit || 'contain');
            let s = Math.min(cw / vw, ch / vh);
            if (fit === 'cover') s = Math.max(cw / vw, ch / vh);
            let dw = vw * s, dh = vh * s;
            if (fit === 'fill') { dw = cw; dh = ch; }
            try { ctx.drawImage(video, (cw - dw) / 2, (ch - dh) / 2, dw, dh); } catch (_) { }
        }

        function ensureVideoBound() {
            if (video && video.isConnected) {
                if (boundV !== video) bindVideoEvents(video);
                return true;
            }
            // Quellenwechsel: alte Listener/Callback abmelden, am neuen Video neu starten.
            const nv = getActiveVideoForCapture();
            if (!nv) { stop(); return false; }
            unbindVideoEvents();
            video = nv;
            lastTime = -1; lastW = 0; lastH = 0; lastPresented = -1;
            bindVideoEvents(nv);
            attach();
            return true;
        }

        function scheduleFrames() {
            if (!root || !video) return;
            if (typeof video.requestVideoFrameCallback === 'function') {
                // Genau ein offener Callback je Vergleich (Verzögerung: kein Doppel-Arm).
                if (!vfcPending) {
                    vfcPending = true;
                    try { vfcId = video.requestVideoFrameCallback(onVideoFrame); }
                    catch (_) { vfcPending = false; }
                }
            } else if (!raf) {
                raf = requestAnimationFrame(fallbackLoop);
            }
        }

        function onVideoFrame() {
            vfcPending = false;
            vfcId = 0;
            if (!root) return;
            if (!ensureVideoBound()) return;
            if (document.hidden) return; // visibilitychange-Handler rüstet beim Zurückkehren neu aus
            draw(false);
            scheduleFrames();
        }

        // Fallback ohne requestVideoFrameCallback (wie die GLSL-Schleife):_presented-
        // Framezähler als Näherung plus Zeitprüfung; erzwungene Updates laufen über das
        // forcedUpdate-Flag und funktionieren daher auch bei Pause/Seek.
        function fallbackLoop(ts) {
            raf = 0;
            if (!root) return;
            if (!ensureVideoBound()) return;
            let presented = -1;
            try {
                const q = (typeof video.getVideoPlaybackQuality === 'function') ? video.getVideoPlaybackQuality() : null;
                if (q && Number.isFinite(q.totalVideoFrames)) presented = q.totalVideoFrames;
            } catch (_) { }
            const frameChanged = presented !== lastPresented;
            if (presented >= 0) lastPresented = presented;
            if (!document.hidden && (frameChanged || forcedUpdate)) draw(frameChanged);
            // Weiterlaufen solange abgespielt oder ein erzwungenes/Größen-Update ansteht.
            if (!video.paused || forcedUpdate || sizeDirty) raf = requestAnimationFrame(fallbackLoop);
        }

        // Einmaliges Zeichnen (Seek/Größenwechsel in der Pause), unabhängig vom Framezähler.
        function oneShot() {
            if (raf || posRaf) return; // laufende Schleife/Positions-Refresh nimmt es auf
            raf = requestAnimationFrame(() => { raf = 0; draw(false); });
        }

        function refreshPos() {
            posRaf = 0;
            if (!root || !video) return;
            const rect = gvfCachedRect(video);
            if (!rect) return;
            // Scrollen/Verschieben: nur Ausschnitt und Griffposition, keine Pixelkopie.
            lastRect = rect;
            place(rect);
            applyPos();
        }
        function schedulePosRefresh() {
            if (!root || posRaf) return;
            posRaf = requestAnimationFrame(refreshPos);
        }

        function cancelPendingVfc() {
            if (vfcPending && video && typeof video.cancelVideoFrameCallback === 'function' && vfcId) {
                try { video.cancelVideoFrameCallback(vfcId); } catch (_) { }
            }
            vfcPending = false;
            vfcId = 0;
        }

        // Quelle leert/wechselt: veraltete Rückrufe verwerfen, Zustand zurücksetzen.
        function resetFrameState() {
            cancelPendingVfc();
            lastTime = -1; lastW = 0; lastH = 0; lastPresented = -1;
            sizeDirty = true;
            scheduleFrames();
        }

        function bindVideoEvents(v) {
            unbindVideoEvents();
            boundV = v;
            vEvents = {
                play: () => scheduleFrames(),
                playing: () => scheduleFrames(),
                seeked: () => { forcedUpdate = true; oneShot(); },
                emptied: resetFrameState,
                loadstart: resetFrameState,
                error: resetFrameState
            };
            Object.keys(vEvents).forEach(ev => v.addEventListener(ev, vEvents[ev], { passive: true }));

            // Größenänderung/Vollbild/neues Seitenverhältnis: Maße nachziehen, auch in Pause.
            if (typeof ResizeObserver !== 'undefined') {
                ro = new ResizeObserver(() => {
                    sizeDirty = true;
                    schedulePosRefresh();
                    if (video && video.paused) oneShot();
                });
                try { ro.observe(v); } catch (_) { }
            }
            scrollHandler = () => schedulePosRefresh();
            window.addEventListener('scroll', scrollHandler, { passive: true, capture: true });
            fsHandler = () => { attach(); schedulePosRefresh(); scheduleFrames(); };
            document.addEventListener('fullscreenchange', fsHandler, { passive: true });
            // Versteckter Tab: Callbacks am ursprünglichen Video abmelden, beim Fortsetzen
            // genau einmal neu starten.
            visHandler = () => {
                if (document.hidden) {
                    cancelPendingVfc();
                    if (raf) { cancelAnimationFrame(raf); raf = 0; }
                } else {
                    schedulePosRefresh();
                    scheduleFrames();
                }
            };
            document.addEventListener('visibilitychange', visHandler, { passive: true });
        }

        function unbindVideoEvents() {
            if (boundV && vEvents) {
                Object.keys(vEvents).forEach(ev => {
                    try { boundV.removeEventListener(ev, vEvents[ev]); } catch (_) { }
                });
            }
            vEvents = null;
            boundV = null;
            if (ro) { try { ro.disconnect(); } catch (_) { } ro = null; }
            if (scrollHandler) { try { window.removeEventListener('scroll', scrollHandler, { passive: true, capture: true }); } catch (_) { } scrollHandler = null; }
            if (fsHandler) { try { document.removeEventListener('fullscreenchange', fsHandler); } catch (_) { } fsHandler = null; }
            if (visHandler) { try { document.removeEventListener('visibilitychange', visHandler); } catch (_) { } visHandler = null; }
        }

        function start() {
            video = getActiveVideoForCapture();
            if (!video) { showToggleNotification('Before/After Slider', false, 'No video found'); return false; }
            if (!root) build();
            pos = 0.5;
            lastTime = -1; lastW = 0; lastH = 0; lastRect = null;
            lastPresented = -1; sizeDirty = true; forcedUpdate = false;
            boundV = null;
            attach();
            ensureVideoBound(); // bindet Medien-/Resize-/Scroll-/Visibility-Listener
            draw(true);
            scheduleFrames();
            return true;
        }

        function stop() {
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            if (posRaf) cancelAnimationFrame(posRaf);
            posRaf = 0;
            cancelPendingVfc();
            unbindVideoEvents();
            dragging = false;
            video = null;
            boundV = null;
            lastRect = null;
            if (root) { try { root.remove(); } catch (_) { } }
            if (knob) { try { knob.remove(); } catch (_) { } }
            root = null; canvas = null; ctx = null; line = null; knob = null;
        }

        // Divider position relative to the visible video content (letterbox excluded)
        function getContentPos() {
            if (!video) return pos;
            const r = gvfCachedRect(video) || video.getBoundingClientRect();
            const vw = video.videoWidth, vh = video.videoHeight;
            if (!r.width || !vw || !vh) return pos;
            const fit = (getComputedStyle(video).objectFit || 'contain');
            if (fit === 'fill') return pos;
            const s = fit === 'cover' ? Math.max(r.width / vw, r.height / vh) : Math.min(r.width / vw, r.height / vh);
            const dw = vw * s;
            return clamp((pos * r.width - (r.width - dw) / 2) / dw, 0, 1);
        }

        return {
            isActive: () => !!root && !!root.parentNode,
            getVideo: () => video,
            getContentPos,
            toggle() {
                if (this.isActive()) {
                    stop();
                    showToggleNotification('Before/After Slider', false);
                    return;
                }
                if (start()) {
                    const note = isFilterBlockedByDrm() ? 'Filter unavailable on this video' : 'Drag the divider — left: original';
                    showToggleNotification('Before/After Slider', true, note);
                }
            },
            stop
        };
    })();

    document.addEventListener('visibilitychange', scheduleOverlayUpdate, { passive: true });
    window.addEventListener('focus', scheduleOverlayUpdate, { passive: true });
    window.addEventListener('blur', () => setTimeout(scheduleOverlayUpdate, 100), { passive: true });

    function mkGamma(ch, amp, exp, off) {
        const f = document.createElementNS(svgNS, ch);
        f.setAttribute('type', 'gamma');
        f.setAttribute('amplitude', String(amp));
        f.setAttribute('exponent', String(exp));
        f.setAttribute('offset', String(off));
        return f;
    }

    // (1.17.8) Dark & Moody curve as a table instead of type="gamma".
    // The gamma curve mapped white to ~0.945 and does not clamp its input, so
    // near-white areas that earlier stages had pushed past 1.0 (and that showed as
    // clean white) were pulled back down unevenly. The video's compression blocks
    // then appeared as dark/grey fragments in bright backgrounds. The table clamps
    // its input to 0..1, keeps white at 1.0 and eases the darkening out towards
    // the highlights, so shadows and mids keep the moody look.
    function mkMoodyTable(ch, amp, exp, off) {
        const N = 64;
        const vals = [];
        for (let i = 0; i <= N; i++) {
            const x = i / N;
            const moody = clamp(amp * Math.pow(x, exp) + off, 0, 1);
            const t = clamp((x - 0.6) / 0.4, 0, 1);
            const w = t * t * (3 - 2 * t); // smoothstep 0.6..1.0
            vals.push((moody * (1 - w) + x * w).toFixed(4));
        }
        const f = document.createElementNS(svgNS, ch);
        f.setAttribute('type', 'table');
        f.setAttribute('tableValues', vals.join(' '));
        return f;
    }

    function mkOffsetCT(inId, outId, offset) {
        const ct = document.createElementNS(svgNS, 'feComponentTransfer');
        ct.setAttribute('in', inId);
        ct.setAttribute('result', outId);
        ct.appendChild(mkGamma('feFuncR', 1.0, 1.0, offset));
        ct.appendChild(mkGamma('feFuncG', 1.0, 1.0, offset));
        ct.appendChild(mkGamma('feFuncB', 1.0, 1.0, offset));
        return ct;
    }

    function mkHighlightsTableCT(inId, outId, hiAdj) {
        const knee = 0.78;
        const steps = 17;
        const vals = [];
        for (let i = 0; i < steps; i++) {
            const x = i / (steps - 1);
            let y = x;
            if (x > knee) {
                const t = (x - knee) / (1 - knee);
                y = x + hiAdj * t;
            }
            y = clamp(y, 0, 1);
            vals.push(y.toFixed(4));
        }

        const ct = document.createElementNS(svgNS, 'feComponentTransfer');
        ct.setAttribute('in', inId);
        ct.setAttribute('result', outId);

        const mkTable = (tag) => {
            const f = document.createElementNS(svgNS, tag);
            f.setAttribute('type', 'table');
            f.setAttribute('tableValues', vals.join(' '));
            return f;
        };

        ct.appendChild(mkTable('feFuncR'));
        ct.appendChild(mkTable('feFuncG'));
        ct.appendChild(mkTable('feFuncB'));
        return ct;
    }

    function mkDenoiseBlend(inId, outId, sigma, mix) {
        const blur = document.createElementNS(svgNS, 'feGaussianBlur');
        blur.setAttribute('in', inId);
        blur.setAttribute('stdDeviation', String(sigma));
        blur.setAttribute('result', outId + '_b');

        const comp = document.createElementNS(svgNS, 'feComposite');
        comp.setAttribute('in', inId);
        comp.setAttribute('in2', outId + '_b');
        comp.setAttribute('operator', 'arithmetic');
        comp.setAttribute('k1', '0');
        comp.setAttribute('k2', String(1 - mix));
        comp.setAttribute('k3', String(mix));
        comp.setAttribute('k4', '0');
        comp.setAttribute('result', outId);

        return [blur, comp];
    }

    function mkGrain(inId, outId, alpha) {
        const turb = document.createElementNS(svgNS, 'feTurbulence');
        turb.setAttribute('type', 'fractalNoise');
        turb.setAttribute('baseFrequency', '0.9');
        turb.setAttribute('numOctaves', '2');
        turb.setAttribute('seed', '2');
        turb.setAttribute('result', outId + '_n');

        const noiseCM = document.createElementNS(svgNS, 'feColorMatrix');
        noiseCM.setAttribute('in', outId + '_n');
        noiseCM.setAttribute('type', 'matrix');
        noiseCM.setAttribute('values',
            '0.33 0.33 0.33 0 0 ' +
            '0.33 0.33 0.33 0 0 ' +
            '0.33 0.33 0.33 0 0 ' +
            '0    0    0    1 0'
        );
        noiseCM.setAttribute('result', outId + '_nm');

        const comp = document.createElementNS(svgNS, 'feComposite');
        comp.setAttribute('in', inId);
        comp.setAttribute('in2', outId + '_nm');
        comp.setAttribute('operator', 'arithmetic');
        comp.setAttribute('k1', '0');
        comp.setAttribute('k2', '1');
        comp.setAttribute('k3', String(alpha));
        comp.setAttribute('k4', '0');
        comp.setAttribute('result', outId);

        return [turb, noiseCM, comp];
    }

    function mkClarityHighpass(inId, outId, sigma, amount) {
        const blur = document.createElementNS(svgNS, 'feGaussianBlur');
        blur.setAttribute('in', inId);
        blur.setAttribute('stdDeviation', String(sigma));
        blur.setAttribute('result', outId + '_b');

        const comp = document.createElementNS(svgNS, 'feComposite');
        comp.setAttribute('in', inId);
        comp.setAttribute('in2', outId + '_b');
        comp.setAttribute('operator', 'arithmetic');
        comp.setAttribute('k1', '0');
        comp.setAttribute('k2', String(1 + amount));
        comp.setAttribute('k3', String(-amount));
        comp.setAttribute('k4', '0');
        comp.setAttribute('result', outId);

        return [blur, comp];
    }

    function mkBlend(inA, inB, outId, mixB) {
        const comp = document.createElementNS(svgNS, 'feComposite');
        comp.setAttribute('in', inA);
        comp.setAttribute('in2', inB);
        comp.setAttribute('operator', 'arithmetic');
        comp.setAttribute('k1', '0');
        comp.setAttribute('k2', String(1 - mixB));
        comp.setAttribute('k3', String(mixB));
        comp.setAttribute('k4', '0');
        comp.setAttribute('result', outId);
        return comp;
    }

    function mkLinearCT(inId, outId, slope, intercept) {
        const ct = document.createElementNS(svgNS, 'feComponentTransfer');
        ct.setAttribute('in', inId);
        ct.setAttribute('result', outId);

        const mkLin = (tag) => {
            const f = document.createElementNS(svgNS, tag);
            f.setAttribute('type', 'linear');
            f.setAttribute('slope', String(slope));
            f.setAttribute('intercept', String(intercept));
            return f;
        };

        ct.appendChild(mkLin('feFuncR'));
        ct.appendChild(mkLin('feFuncG'));
        ct.appendChild(mkLin('feFuncB'));
        return ct;
    }

    function mkSCurveTableCT(inId, outId, strength) {
        const s = clamp(strength, 0, 2);

        const steps = 33;
        const vals = [];
        const toe = 0.20 + s * 0.06;
        const shoulder = 0.78 - s * 0.05;
        const shoulderGain = 0.16 + s * 0.10;

        for (let i = 0; i < steps; i++) {
            const x = i / (steps - 1);
            let y = x;

            if (x < toe) {
                const t = x / toe;
                const ss = t * t * (3 - 2 * t);
                y = x + (toe - x) * (0.10 + s * 0.10) * (1 - ss);
            }

            if (x > shoulder) {
                const t = (x - shoulder) / (1 - shoulder);
                const ss = t * t * (3 - 2 * t);
                y = x - shoulderGain * ss * t;
            }

            y = clamp(y, 0, 1);
            vals.push(y.toFixed(4));
        }

        const ct = document.createElementNS(svgNS, 'feComponentTransfer');
        ct.setAttribute('in', inId);
        ct.setAttribute('result', outId);

        const mkTable = (tag) => {
            const f = document.createElementNS(svgNS, tag);
            f.setAttribute('type', 'table');
            f.setAttribute('tableValues', vals.join(' '));
            return f;
        };

        ct.appendChild(mkTable('feFuncR'));
        ct.appendChild(mkTable('feFuncG'));
        ct.appendChild(mkTable('feFuncB'));
        return ct;
    }

    function mkProfileMatrixCT(prof) {
        const cm = document.createElementNS(svgNS, 'feColorMatrix');
        cm.setAttribute('type', 'matrix');

        let values = null;

        if (prof === 'film') {
            values =
                '1.06 0.02 0.00 0 -0.03 ' +
                '0.01 1.03 0.01 0 -0.02 ' +
                '0.00 0.03 1.05 0 -0.03 ' +
                '0    0    0    1  0';
        } else if (prof === 'anime') {
            values =
                '1.06 0.01 0.00 0 -0.012 ' +
                '0.00 1.07 0.01 0 -0.012 ' +
                '0.01 0.03 1.10 0 -0.016 ' +
                '0    0    0    1  0';
        } else if (prof === 'gaming') {
            values =
                '1.04 0.00 0.00 0 -0.010 ' +
                '0.00 1.04 0.00 0 -0.010 ' +
                '0.00 0.00 1.04 0 -0.010 ' +
                '0    0    0    1  0';
        } else if (prof === 'eyecare') {
            values =
                '1.08 0.00 0.00 0 0.00 ' +
                '0.15 1.05 0.00 0 0.00 ' +
                '0.25 0.00 0.50 0 0.00 ' +
                '0    0    0    1  0';
        } else {
            return null;
        }

        cm.setAttribute('values', values);
        return cm;
    }

    function userToneCss() {
        if (profile !== 'user') return '';

        // All grading values are part of the SVG filter (buildFilter), nothing left for CSS
        return '';
    }

    // Grading HUD Sharpen (-10..10) as SVG primitives.
    // > 0: luma detail curve (see GVF_SHARPEN_SETTINGS), < 0: soft blur. Returns the new result name.
    function appendUserSharpen(filter, inName, prefix) {
        const v = userSharpenValue(u_sharp);
        if (Math.abs(v) < 0.05) return inName;
        const blur = document.createElementNS(svgNS, 'feGaussianBlur');
        blur.setAttribute('in', inName);
        if (v > 0) {
            const a = (v / 10) * GVF_SHARPEN_SETTINGS.maxAmount;
            const mk = (tag, attrs) => {
                const el = document.createElementNS(svgNS, tag);
                Object.keys(attrs).forEach(k => el.setAttribute(k, attrs[k]));
                filter.appendChild(el);
                return el;
            };
            blur.setAttribute('stdDeviation', String(GVF_SHARPEN_SETTINGS.svgRadius));
            blur.setAttribute('result', prefix + '_blur');
            filter.appendChild(blur);
            // inverted blur (1 - blur), so the next step keeps alpha at 1
            const inv = mk('feComponentTransfer', { in: prefix + '_blur', result: prefix + '_inv' });
            ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
                const fn = document.createElementNS(svgNS, ch);
                fn.setAttribute('type', 'linear');
                fn.setAttribute('slope', '-1');
                fn.setAttribute('intercept', '1');
                inv.appendChild(fn);
            });
            // detail per channel: 0.5 * in + 0.5 * (1 - blur) = 0.5 + d/2 (alpha = 0.5 + 0.5 = 1)
            mk('feComposite', { in: inName, in2: prefix + '_inv', operator: 'arithmetic',
                k1: '0', k2: '0.5', k3: '0.5', k4: '0', result: prefix + '_d' });
            // luma detail in all channels (no color fringes)
            mk('feColorMatrix', { in: prefix + '_d', type: 'matrix', result: prefix + '_dl', values:
                '0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0' });
            // detail curve as two lookup tables, so "no change" is stored exactly (0 / 1, not 0.5):
            // _cp = brightening part, _cn = 1 - darkening part
            const N = 512;
            const lh = sharpenLightHalo(), dh = sharpenDarkHalo(), sk = sharpenSkinProtect();
            const tPos = [], tNeg = [], tNegInv = [];
            for (let i = 0; i <= N; i++) {
                const c = sharpenCurve((i / N - 0.5) * 2, a);
                tPos.push((Math.max(0, c) * lh).toFixed(4));
                tNeg.push((Math.max(0, -c) * dh).toFixed(4));
                tNegInv.push((1 - Math.max(0, -c) * dh).toFixed(4));
            }
            const mkTable = (result, values) => {
                const ct = mk('feComponentTransfer', { in: prefix + '_dl', result });
                ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
                    const fn = document.createElementNS(svgNS, ch);
                    fn.setAttribute('type', 'table');
                    fn.setAttribute('tableValues', values.join(' '));
                    ct.appendChild(fn);
                });
            };
            let cpName = prefix + '_cp';
            if (sk <= 0) {
                mkTable(prefix + '_cp', tPos);
                mkTable(prefix + '_cn', tNegInv);
            } else {
                // skin weight sp = 1 - skinProtect * clamp((r - g) * 8) * clamp((g - b) * 8)
                mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k1', values:
                    '8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 0 1 0' });
                mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k2', values:
                    '0 8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 1 0' });
                mk('feComposite', { in: prefix + '_k1', in2: prefix + '_k2', operator: 'arithmetic',
                    k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_sk' });
                const mkLinear = (from, result, slope, intercept) => {
                    const ct = mk('feComponentTransfer', { in: from, result });
                    ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
                        const fn = document.createElementNS(svgNS, ch);
                        fn.setAttribute('type', 'linear');
                        fn.setAttribute('slope', String(slope));
                        fn.setAttribute('intercept', String(intercept));
                        ct.appendChild(fn);
                    });
                };
                mkLinear(prefix + '_sk', prefix + '_sp', -sk, 1);
                // brightening * sp, darkening * sp, then 1 - darkening (all steps keep alpha at 1)
                mkTable(prefix + '_cp0', tPos);
                mk('feComposite', { in: prefix + '_cp0', in2: prefix + '_sp', operator: 'arithmetic',
                    k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_cp' });
                mkTable(prefix + '_cn0', tNeg);
                mk('feComposite', { in: prefix + '_cn0', in2: prefix + '_sp', operator: 'arithmetic',
                    k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_cn1' });
                mkLinear(prefix + '_cn1', prefix + '_cn', -1, 1);
            }
            // out = in + brightening (alpha = 1 + 1 -> 1)
            mk('feComposite', { in: inName, in2: cpName, operator: 'arithmetic',
                k1: '0', k2: '1', k3: '1', k4: '0', result: prefix + '_up' });
            // out = up - darkening = up + (1 - darkening) - 1 (alpha = 1 + 1 - 1 = 1)
            mk('feComposite', { in: prefix + '_up', in2: prefix + '_cn', operator: 'arithmetic',
                k1: '0', k2: '1', k3: '1', k4: '-1', result: prefix });
        } else {
            blur.setAttribute('stdDeviation', String((-v / 10) * GVF_SHARPEN_SETTINGS.svgMaxSoften));
            blur.setAttribute('result', prefix);
            filter.appendChild(blur);
        }
        return prefix;
    }

    // Grading HUD Grain as SVG primitives (zero-mean noise, keeps overall brightness).
    function appendUserGrain(filter, inName, prefix) {
        const amt = userGrainAmount(u_grain);
        if (amt <= 0) return inName;
        const alpha = amt * GVF_GRAIN_SETTINGS.svgStrength;
        const parts = mkGrain(inName, prefix, alpha);
        parts[0].setAttribute('baseFrequency', String(GVF_GRAIN_SETTINGS.svgFrequency));
        // grey <-> color noise mix; alpha row '0 0 0 0 1' makes the noise opaque
        // (turbulence alpha is noise as well and would otherwise darken / thin out the result)
        const cA = grainColorAmount();
        const dg = (1 / 3 + 2 * cA / 3).toFixed(4), od = (1 / 3 - cA / 3).toFixed(4);
        parts[1].setAttribute('values',
            `${dg} ${od} ${od} 0 0 ${od} ${dg} ${od} 0 0 ${od} ${od} ${dg} 0 0 0 0 0 0 1`);
        // noise only (turbulence + mix), the plain add step of mkGrain is replaced below
        filter.appendChild(parts[0]);
        filter.appendChild(parts[1]);
        const mk = (tag, attrs) => {
            const el = document.createElementNS(svgNS, tag);
            Object.keys(attrs).forEach(k => el.setAttribute(k, attrs[k]));
            filter.appendChild(el);
            return el;
        };
        // weight map W = grainWeight(luma)
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_l', values:
            '0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0' });
        const N = 32;
        const table = [];
        for (let i = 0; i <= N; i++) table.push(grainWeight(i / N).toFixed(4));
        const ct = mk('feComponentTransfer', { in: prefix + '_l', result: prefix + '_w' });
        ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
            const fn = document.createElementNS(svgNS, ch);
            fn.setAttribute('type', 'table');
            fn.setAttribute('tableValues', table.join(' '));
            ct.appendChild(fn);
        });
        // R = 0.5 + (noise - 0.5) * W
        mk('feComposite', { in: prefix + '_nm', in2: prefix + '_w', operator: 'arithmetic',
            k1: '1', k2: '0', k3: '-0.5', k4: '0.5', result: prefix + '_r' });
        // out = in + alpha * (noise - 0.5) * W (zero-mean, keeps overall brightness)
        mk('feComposite', { in: inName, in2: prefix + '_r', operator: 'arithmetic',
            k1: '0', k2: '1', k3: String(alpha), k4: String(-alpha * 0.5), result: prefix });
        return prefix;
    }

    // Grading HUD Hue Correction as SVG color matrix (luma-preserving YCbCr rotation).
    function appendUserHue(filter, inName, prefix) {
        const deg = userHueDegrees(u_hue);
        if (Math.abs(deg) < 0.05) return inName;
        const k = hueSkinProtect();
        const mk = (tag, attrs) => {
            const el = document.createElementNS(svgNS, tag);
            Object.keys(attrs).forEach(a => el.setAttribute(a, attrs[a]));
            filter.appendChild(el);
            return el;
        };
        const rotName = k > 0 ? prefix + '_rot' : prefix;
        mk('feColorMatrix', { in: inName, type: 'matrix', result: rotName,
            values: rgb3x3ToSvgValues(hueRotationMatrix(deg).map(r => r.map(v => Number(v.toFixed(5))))) });
        if (k <= 0) return prefix;
        // skin mask m = k * clamp((r - g) * 8) * clamp((g - b) * 8) on the original colors
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k1', values:
            '8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 0 1 0' });
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k2', values:
            '0 8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 1 0' });
        mk('feComposite', { in: prefix + '_k1', in2: prefix + '_k2', operator: 'arithmetic',
            k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_sk' }); // k1 = 1 keeps alpha at 1
        // m = k * skin and 1 - m (component transfer leaves alpha untouched)
        const mkLinear = (result, slope, intercept) => {
            const ct = mk('feComponentTransfer', { in: prefix + '_sk', result });
            ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
                const fn = document.createElementNS(svgNS, ch);
                fn.setAttribute('type', 'linear');
                fn.setAttribute('slope', String(slope));
                fn.setAttribute('intercept', String(intercept));
                ct.appendChild(fn);
            });
        };
        mkLinear(prefix + '_m', k, 0);
        mkLinear(prefix + '_im', -k, 1);
        // out = original * m + rotated * (1 - m)  (every step keeps alpha at 1)
        mk('feComposite', { in: inName, in2: prefix + '_m', operator: 'arithmetic',
            k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_a' });
        mk('feComposite', { in: rotName, in2: prefix + '_im', operator: 'arithmetic',
            k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_b' });
        mk('feComposite', { in: prefix + '_a', in2: prefix + '_b', operator: 'arithmetic',
            k1: '0', k2: '1', k3: '1', k4: '0', result: prefix });
        return prefix;
    }

    // Grading HUD Saturation curve: gain = 1 + a * (1 - s)^power (see GVF_SATURATION_SETTINGS).
    function appendUserSaturation(filter, inName, prefix) {
        const a = userSaturationAmount(u_sat);
        if (Math.abs(a) < 0.0005) return inName;
        if (saturationIsUniform(a)) {
            const el = document.createElementNS(svgNS, 'feColorMatrix');
            el.setAttribute('in', inName);
            el.setAttribute('type', 'saturate');
            el.setAttribute('values', String(1 + a));
            el.setAttribute('result', prefix);
            filter.appendChild(el);
            return prefix;
        }
        const p = saturationPower();
        return appendSatCurve(filter, inName, prefix, sv => 1 + a * Math.pow(1 - sv, p));
    }

    // Grading HUD Vibrance curve: gain = 1 + a * (1 - s)^power * (1 - skinProtect * skin) (both directions).
    function appendUserVibrance(filter, inName, prefix) {
        const a = userVibranceAmount(u_vib);
        if (Math.abs(a) < 0.0005) return inName;
        const p = vibrancePower();
        const k = vibranceSkinProtect();
        return appendSatCurve(filter, inName, prefix, sv => 1 + a * Math.pow(1 - sv, p),
            k > 0 ? { amount: a, weightOf: sv => Math.pow(1 - sv, p), strength: k } : null);
    }

    // Saturation-dependent gain as SVG primitives:
    // out = L + (c - L) * gainOf(s), s = 0.75 * sum|c - mean| (pixel saturation 0..1), gain 0..2.
    // skin (optional): { amount, weightOf, strength } -> gain = 1 + amount * weightOf(s) * (1 - strength * skinMask)
    function appendSatCurve(filter, inName, prefix, gainOf, skin = null) {
        const mk = (tag, attrs) => {
            const el = document.createElementNS(svgNS, tag);
            Object.keys(attrs).forEach(k => el.setAttribute(k, attrs[k]));
            filter.appendChild(el);
            return el;
        };
        const lr = 0.2126, lg = 0.7152, lb = 0.0722;
        // luma (grey)
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_l', values:
            `${lr} ${lg} ${lb} 0 0 ${lr} ${lg} ${lb} 0 0 ${lr} ${lg} ${lb} 0 0 0 0 0 1 0` });
        // chroma vector D = c - L, stored as 0.5 + D/2
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_d', values:
            `${(1 - lr) / 2} ${-lg / 2} ${-lb / 2} 0 0.5 ` +
            `${-lr / 2} ${(1 - lg) / 2} ${-lb / 2} 0 0.5 ` +
            `${-lr / 2} ${-lg / 2} ${(1 - lb) / 2} 0 0.5 0 0 0 1 0` });
        // saturation measure s: |c - mean| per channel, summed
        mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_m', values:
            '0.3333 -0.1667 -0.1667 0 0.5 -0.1667 0.3333 -0.1667 0 0.5 -0.1667 -0.1667 0.3333 0 0.5 0 0 0 1 0' });
        const abs = mk('feComponentTransfer', { in: prefix + '_m', result: prefix + '_a' });
        ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
            const fn = document.createElementNS(svgNS, ch);
            fn.setAttribute('type', 'table');
            fn.setAttribute('tableValues', '1 0 1');
            abs.appendChild(fn);
        });
        mk('feColorMatrix', { in: prefix + '_a', type: 'matrix', result: prefix + '_s', values:
            '0.75 0.75 0.75 0 0 0.75 0.75 0.75 0 0 0.75 0.75 0.75 0 0 0 0 0 1 0' });
        const N = 32;
        const mkFuncs = (ct, type, attrs) => ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
            const fn = document.createElementNS(svgNS, ch);
            fn.setAttribute('type', type);
            Object.keys(attrs).forEach(k => fn.setAttribute(k, attrs[k]));
            ct.appendChild(fn);
        });
        if (!skin) {
            // gain map G = gainOf(s) / 2
            const gTable = [];
            for (let i = 0; i <= N; i++) gTable.push(clamp(gainOf(i / N) / 2, 0, 1).toFixed(4));
            mkFuncs(mk('feComponentTransfer', { in: prefix + '_s', result: prefix + '_g' }), 'table', { tableValues: gTable.join(' ') });
        } else {
            // weight map W = weightOf(s)
            const wTable = [];
            for (let i = 0; i <= N; i++) wTable.push(clamp(skin.weightOf(i / N), 0, 1).toFixed(4));
            mkFuncs(mk('feComponentTransfer', { in: prefix + '_s', result: prefix + '_wt' }), 'table', { tableValues: wTable.join(' ') });
            // skin mask = clamp((r - g) * 8) * clamp((g - b) * 8), all channels (alpha stays 1)
            mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k1', values:
                '8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 0 1 0' });
            mk('feColorMatrix', { in: inName, type: 'matrix', result: prefix + '_k2', values:
                '0 8 -8 0 0 0 8 -8 0 0 0 8 -8 0 0 0 0 0 1 0' });
            mk('feComposite', { in: prefix + '_k1', in2: prefix + '_k2', operator: 'arithmetic',
                k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_sk' });
            // 1 - strength * skin
            mkFuncs(mk('feComponentTransfer', { in: prefix + '_sk', result: prefix + '_sp' }), 'linear',
                { slope: String(-skin.strength), intercept: '1' });
            // protected weight = W * (1 - strength * skin)
            mk('feComposite', { in: prefix + '_wt', in2: prefix + '_sp', operator: 'arithmetic',
                k1: '1', k2: '0', k3: '0', k4: '0', result: prefix + '_w2' });
            // gain map G = (1 + amount * weight) / 2
            mkFuncs(mk('feComponentTransfer', { in: prefix + '_w2', result: prefix + '_g' }), 'linear',
                { slope: String(skin.amount / 2), intercept: '0.5' });
        }
        // R = 0.5 + D * gain / 2
        mk('feComposite', { in: prefix + '_d', in2: prefix + '_g', operator: 'arithmetic',
            k1: '2', k2: '0', k3: '-1', k4: '0.5', result: prefix + '_r' });
        // out = L + D * gain
        mk('feComposite', { in: prefix + '_l', in2: prefix + '_r', operator: 'arithmetic',
            k1: '0', k2: '1', k3: '2', k4: '-1', result: prefix });
        return prefix;
    }

    // Grading HUD Black/White Level + Contrast + Shadows + Highlights + Gamma as one SVG tone curve (lookup table).
    function appendUserToneCurve(filter, inName, prefix) {
        const shAmt = userShadowsAmount(u_shadows);
        const hiAmt = userHighlightsAmount(u_highlights);
        const ctAmt = userContrastAmount(u_contrast);
        const gam = userGammaValue(u_gamma);
        const lvOn = userLevelsActive();
        if (!lvOn && Math.abs(ctAmt) < 0.0005 && Math.abs(shAmt) < 0.0005 && Math.abs(hiAmt) < 0.0005
            && Math.abs(gam - 1.0) < 0.0005) return inName;
        const L = userLevels();
        const N = 256;
        const table = [];
        for (let i = 0; i <= N; i++) {
            const x = lvOn ? levelsCurve(i / N, L) : i / N;
            table.push(gammaCurve(highlightsCurve(shadowsCurve(contrastCurve(x, ctAmt), shAmt), hiAmt), gam).toFixed(4));
        }
        const ct = document.createElementNS(svgNS, 'feComponentTransfer');
        ct.setAttribute('in', inName);
        ct.setAttribute('result', prefix);
        ['feFuncR', 'feFuncG', 'feFuncB'].forEach(ch => {
            const fn = document.createElementNS(svgNS, ch);
            fn.setAttribute('type', 'table');
            fn.setAttribute('tableValues', table.join(' '));
            ct.appendChild(fn);
        });
        filter.appendChild(ct);
        return prefix;
    }

    function rgb3x3ToSvgValues(m) {
        return m.map(row => `${row[0]} ${row[1]} ${row[2]} 0 0`).join(' ') + ' 0 0 0 1 0';
    }

    function appendSvgDetailFilter(filter, inName) {
        if (!wsEnabled()) return inName;
        const s = wsActive();
        const linear = !!s.linearRgbEnabled;
        const add = (tag, attrs) => {
            const node = document.createElementNS(svgNS, tag);
            Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
            filter.appendChild(node);
            return node;
        };
        let last = inName;
        const scaleDetail = s.scale === '2' ? 0.45 : s.scale === '1.5' ? 0.22 : s.scale === 'auto' ? 0.12 : 0;
        const algorithmFactor = s.algorithm === 'anime4k' ? 1.25 : s.algorithm === 'fsrcnnx' ? 1.5 : 0.9;
        const detailAmount = s.strength * algorithmFactor + scaleDetail;
        if (s.denoise > 0 || s.deband > 0 || detailAmount > 0) {
            const radius = 0.4 + s.denoise * 1.4 + s.deband * 0.6 + scaleDetail * 0.9;
            const smoothingEnabled = s.denoise > 0 || s.deband > 0;
            // Keep spatial operations in the filter's sRGB space. Browser SVG
            // linearRGB conversion on video produces blotches in dark areas.
            add('feGaussianBlur', { in: last, stdDeviation: radius.toFixed(2), result: 'r_ws_blur',
                'color-interpolation-filters': 'sRGB' });
            if (smoothingEnabled) {
                const smoothing = Math.min(0.65, s.denoise * 0.42 + s.deband * 0.18);
                add('feComposite', { in: last, in2: 'r_ws_blur', operator: 'arithmetic',
                    k1: 0, k2: (1 - smoothing).toFixed(3), k3: smoothing.toFixed(3), k4: 0, result: 'r_ws_smooth', 'color-interpolation-filters': 'sRGB' });
                last = 'r_ws_smooth';
            }
            if (detailAmount > 0) {
                add('feComposite', { in: last, in2: 'r_ws_blur', operator: 'arithmetic',
                    k1: 0, k2: (1 + detailAmount).toFixed(3), k3: (-detailAmount).toFixed(3), k4: 0,
                    result: 'r_ws_detail', 'color-interpolation-filters': 'sRGB' });
                last = 'r_ws_detail';
            }
        }
        if (s.vibrance !== 0) {
            add('feColorMatrix', { in: last, type: 'saturate', values: (1 + s.vibrance * 0.65).toFixed(3), result: 'r_ws_vibrance' });
            last = 'r_ws_vibrance';
        }
        if (s.contrast !== 0 || s.brightness !== 0) {
            const slope = 1 + s.contrast * 0.5;
            const offset = (1 - slope) * 0.5 + s.brightness * 0.15;
            const color = add('feComponentTransfer', { in: last, result: 'r_ws_color' });
            ['feFuncR', 'feFuncG', 'feFuncB'].forEach(tag => {
                const channel = document.createElementNS(svgNS, tag);
                channel.setAttribute('type', 'linear');
                channel.setAttribute('slope', slope.toFixed(3));
                channel.setAttribute('intercept', offset.toFixed(3));
                color.appendChild(channel);
            });
            last = 'r_ws_color';
        }
        // Apply EV in linear-light math without asking the browser to switch
        // SVG filter color spaces for video frames. Alpha stays unchanged.
        if (linear && Math.abs(s.linearExposureEV) > 0.0001) {
            const gain = Math.pow(2, s.linearExposureEV);
            const srgbToLinear = x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
            const linearToSrgb = x => x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
            const table = [];
            for (let i = 0; i <= 1024; i++) {
                const value = linearToSrgb(Math.min(1, srgbToLinear(i / 1024) * gain));
                table.push(value.toFixed(6));
            }
            const tableValues = table.join(' ');
            const exp = add('feComponentTransfer', { in: last, result: 'r_ws_exposure', 'color-interpolation-filters': 'sRGB' });
            ['feFuncR', 'feFuncG', 'feFuncB'].forEach(tag => {
                const channel = document.createElementNS(svgNS, tag);
                channel.setAttribute('type', 'table');
                channel.setAttribute('tableValues', tableValues);
                exp.appendChild(channel);
            });
            const alpha = document.createElementNS(svgNS, 'feFuncA');
            alpha.setAttribute('type', 'identity');
            exp.appendChild(alpha);
            last = 'r_ws_exposure';
        }
        // Creative display gamma on sRGB-encoded channel values.
        if (Math.abs(s.displayGamma - 1) > 0.0001) {
            const gam = add('feComponentTransfer', { in: last, result: 'r_ws_gamma', 'color-interpolation-filters': 'sRGB' });
            ['feFuncR', 'feFuncG', 'feFuncB'].forEach(tag => {
                const channel = document.createElementNS(svgNS, tag);
                channel.setAttribute('type', 'gamma');
                channel.setAttribute('amplitude', '1');
                channel.setAttribute('exponent', (1 / s.displayGamma).toFixed(5));
                channel.setAttribute('offset', '0');
                gam.appendChild(channel);
            });
            const alpha = document.createElementNS(svgNS, 'feFuncA');
            alpha.setAttribute('type', 'identity');
            gam.appendChild(alpha);
            last = 'r_ws_gamma';
        }
        return last;
    }

    function buildFilter(svg, id, opts, radius, sharpenA, blurSigma, blackOffset, whiteAdj, dnVal, edgeVal, hdrVal, prof, toneMat = null) {
        const { moody, teal, vib } = opts;

        const filter = document.createElementNS(svgNS, 'filter');
        filter.setAttribute('id', id);
        filter.setAttribute('color-interpolation-filters', 'sRGB');

        let last = 'SourceGraphic';

        if (blurSigma > 0) {
            const b = document.createElementNS(svgNS, 'feGaussianBlur');
            b.setAttribute('in', last);
            b.setAttribute('stdDeviation', String(radius));
            b.setAttribute('result', 'r_blur');
            filter.appendChild(b);
            last = 'r_blur';
        } else {
            const blur = document.createElementNS(svgNS, 'feGaussianBlur');
            blur.setAttribute('in', 'SourceGraphic');
            blur.setAttribute('stdDeviation', String(radius));
            blur.setAttribute('result', 'blur');
            filter.appendChild(blur);

            const comp = document.createElementNS(svgNS, 'feComposite');
            comp.setAttribute('in', 'SourceGraphic');
            comp.setAttribute('in2', 'blur');
            comp.setAttribute('operator', 'arithmetic');
            comp.setAttribute('k1', '0');
            comp.setAttribute('k2', String(1 + sharpenA));
            comp.setAttribute('k3', String(-sharpenA));
            comp.setAttribute('k4', '0');
            comp.setAttribute('result', 'r0');
            filter.appendChild(comp);

            last = 'r0';
        }

        if (blackOffset !== 0) {
            filter.appendChild(mkOffsetCT(last, 'r_bl', blackOffset));
            last = 'r_bl';
        }

        if (whiteAdj !== 0) {
            filter.appendChild(mkHighlightsTableCT(last, 'r_wl', whiteAdj));
            last = 'r_wl';
        }

        if (dnVal > 0) {
            const mix = dnToDenoiseMix(dnVal);
            const sig = dnToDenoiseSigma(dnVal);
            const [b, c] = mkDenoiseBlend(last, 'r_dn', sig, mix);
            filter.appendChild(b);
            filter.appendChild(c);
            last = 'r_dn';
        } else if (dnVal < 0) {
            const alpha = dnToGrainAlpha(dnVal);
            const parts = mkGrain(last, 'r_gr', alpha);
            parts.forEach(p => filter.appendChild(p));
            last = 'r_gr';
        }

        if (hdrVal !== 0) {
            if (hdrVal > 0) {
                const s = clamp(hdrVal, 0, 2);

                const clarityAmt = GVF_HDR_SETTINGS.svgClarityBase + s * GVF_HDR_SETTINGS.svgClarityPerStep;
                const claritySigma = clamp(1.3 + radius * 0.75, 1.3, 3.6);
                const [b, c] = mkClarityHighpass(last, 'r_hdr_cl', claritySigma, clarityAmt);
                filter.appendChild(b);
                filter.appendChild(c);

                filter.appendChild(mkBlend(last, 'r_hdr_cl', 'r_hdr_clb', clamp(0.65 + s * 0.12, 0.65, 0.89)));
                last = 'r_hdr_clb';

                filter.appendChild(mkSCurveTableCT(last, 'r_hdr_tm', s));
                last = 'r_hdr_tm';

                const slope = GVF_HDR_SETTINGS.svgSlopeBase + s * GVF_HDR_SETTINGS.svgSlopePerStep;
                const intercept = -0.015 + s * 0.006;
                filter.appendChild(mkLinearCT(last, 'r_hdr_lin', slope, intercept));
                last = 'r_hdr_lin';

                const sat = document.createElementNS(svgNS, 'feColorMatrix');
                sat.setAttribute('type', 'saturate');
                sat.setAttribute('values', String(GVF_HDR_SETTINGS.svgSaturationBase + s * GVF_HDR_SETTINGS.svgSaturationPerStep));
                sat.setAttribute('in', last);
                sat.setAttribute('result', 'r_hdr_sat');
                filter.appendChild(sat);
                last = 'r_hdr_sat';
            } else {
                const s = clamp(-hdrVal, 0, 1);

                const mix = clamp(s * 0.55, 0, 0.55);
                const sig = clamp(0.9 + s * 1.8, 0.9, 2.7);
                const [b, c] = mkDenoiseBlend(last, 'r_hdr_soft', sig, mix);
                filter.appendChild(b);
                filter.appendChild(c);
                last = 'r_hdr_soft';

                const sat = document.createElementNS(svgNS, 'feColorMatrix');
                sat.setAttribute('type', 'saturate');
                sat.setAttribute('values', String(1.0 - s * 0.18));
                sat.setAttribute('in', last);
                sat.setAttribute('result', 'r_hdr_soft2');
                filter.appendChild(sat);
                last = 'r_hdr_soft2';
            }
        }

        // Apply color blindness filter if enabled
        if (cbFilter !== 'none') {
            const cbMatrix = getColorBlindnessMatrix(cbFilter);
            const cbCM = document.createElementNS(svgNS, 'feColorMatrix');
            cbCM.setAttribute('type', 'matrix');
            cbCM.setAttribute('in', last);
            cbCM.setAttribute('result', 'r_cb');
            cbCM.setAttribute('values', matToSvgValues(cbMatrix));
            filter.appendChild(cbCM);
            last = 'r_cb';
        }

        // Apply LUT matrix if a LUT profile is active (approximation)
        if (activeLutMatrix4x5 && Array.isArray(activeLutMatrix4x5) && activeLutMatrix4x5.length === 20 && activeLutProfileKey !== 'none') {
            const lutCM = document.createElementNS(svgNS, 'feColorMatrix');
            lutCM.setAttribute('type', 'matrix');
            lutCM.setAttribute('in', last);
            lutCM.setAttribute('result', 'r_lut');
            lutCM.setAttribute('values', matToSvgValues(activeLutMatrix4x5));
            filter.appendChild(lutCM);
            last = 'r_lut';
        }


        if (profile === 'user') {
            const rGain = rgbGainToFactor(u_r_gain);
            const gGain = rgbGainToFactor(u_g_gain);
            const bGain = rgbGainToFactor(u_b_gain);

            if (Math.abs(rGain - 1.0) > 0.01 || Math.abs(gGain - 1.0) > 0.01 || Math.abs(bGain - 1.0) > 0.01) {

                const rgbMatrix = matRGBGain(rGain, gGain, bGain);
                const rgbCM = document.createElementNS(svgNS, 'feColorMatrix');
                rgbCM.setAttribute('type', 'matrix');
                rgbCM.setAttribute('in', last);
                rgbCM.setAttribute('result', 'r_rgb');
                rgbCM.setAttribute('values', matToSvgValues(rgbMatrix));
                filter.appendChild(rgbCM);
                last = 'r_rgb';
            }

            // Sharpen (grading HUD)
            last = appendUserSharpen(filter, last, 'r_usharp');

            // Grain (grading HUD)
            last = appendUserGrain(filter, last, 'r_ugrain');

            // Black/White Level + Contrast + Shadows + Highlights + Gamma (tone curve)
            last = appendUserToneCurve(filter, last, 'r_utone');

            // Vibrance + Saturation curves
            last = appendUserVibrance(filter, last, 'r_uvib');
            last = appendUserSaturation(filter, last, 'r_usat');

            // Hue Correction
            last = appendUserHue(filter, last, 'r_uhue');
        }

        if (moody) {
            const ct = document.createElementNS(svgNS, 'feComponentTransfer');
            ct.setAttribute('in', last);
            ct.setAttribute('result', 'r1');
            const ms = GVF_MOODY_SETTINGS;
            ct.appendChild(mkMoodyTable('feFuncR', ms.svgAmplitude.r, ms.svgExponent.r, ms.svgOffset));
            ct.appendChild(mkMoodyTable('feFuncG', ms.svgAmplitude.g, ms.svgExponent.g, ms.svgOffset));
            ct.appendChild(mkMoodyTable('feFuncB', ms.svgAmplitude.b, ms.svgExponent.b, ms.svgOffset));
            filter.appendChild(ct);

            const sat = document.createElementNS(svgNS, 'feColorMatrix');
            sat.setAttribute('type', 'saturate');
            sat.setAttribute('values', String(ms.svgSaturation));
            sat.setAttribute('in', 'r1');
            sat.setAttribute('result', 'r2');
            filter.appendChild(sat);

            last = 'r2';
        }

        if (teal) {
            const cool = document.createElementNS(svgNS, 'feColorMatrix');
            cool.setAttribute('type', 'matrix');
            cool.setAttribute('values', rgb3x3ToSvgValues(GVF_TEAL_SETTINGS.svgTealMatrix));
            cool.setAttribute('in', last);
            cool.setAttribute('result', 'r3');
            filter.appendChild(cool);

            const warm = document.createElementNS(svgNS, 'feColorMatrix');
            warm.setAttribute('type', 'matrix');
            warm.setAttribute('values', rgb3x3ToSvgValues(GVF_TEAL_SETTINGS.svgOrangeMatrix));
            warm.setAttribute('in', 'r3');
            warm.setAttribute('result', 'r4');
            filter.appendChild(warm);

            const pop = document.createElementNS(svgNS, 'feColorMatrix');
            pop.setAttribute('type', 'saturate');
            pop.setAttribute('values', String(GVF_TEAL_SETTINGS.svgSaturation));
            pop.setAttribute('in', 'r4');
            pop.setAttribute('result', 'r4b');
            filter.appendChild(pop);

            last = 'r4b';
        }

        if (vib) {
            const vSat = document.createElementNS(svgNS, 'feColorMatrix');
            vSat.setAttribute('type', 'saturate');
            vSat.setAttribute('values', String(GVF_VIBRANT_SETTINGS.saturation));
            vSat.setAttribute('in', last);
            vSat.setAttribute('result', 'r5');
            filter.appendChild(vSat);
            last = 'r5';
        }

        if (prof && (prof === 'film' || prof === 'anime' || prof === 'gaming' || prof === 'eyecare')) {
            const pm = mkProfileMatrixCT(prof);
            if (pm) {
                pm.setAttribute('in', last);
                pm.setAttribute('result', 'r_prof');
                filter.appendChild(pm);
                last = 'r_prof';

                const sat = document.createElementNS(svgNS, 'feColorMatrix');
                sat.setAttribute('type', 'saturate');
                sat.setAttribute('in', last);
                sat.setAttribute('result', 'r_prof_sat');
                if (prof === 'film') sat.setAttribute('values', '1.08');
                if (prof === 'anime') sat.setAttribute('values', '1.18');
                if (prof === 'gaming') sat.setAttribute('values', '1.06');
                if (prof === 'eyecare') sat.setAttribute('values', '0.90');
                filter.appendChild(sat);
                last = 'r_prof_sat';
            }
        }

        if (prof === 'anime') {

            const blur = document.createElementNS(svgNS, 'feGaussianBlur');
            blur.setAttribute('stdDeviation', '0.8');
            blur.setAttribute('in', last);
            blur.setAttribute('result', 'anime_denoised');
            filter.appendChild(blur);

            const sobel = document.createElementNS(svgNS, 'feConvolveMatrix');
            sobel.setAttribute('order', '3');
            sobel.setAttribute('kernelMatrix',
                '-1 -2 -1 ' +
                ' 0  0  0 ' +
                ' 1  2  1'
            );
            sobel.setAttribute('divisor', '1');
            sobel.setAttribute('in', 'anime_denoised');
            sobel.setAttribute('result', 'anime_edges');
            filter.appendChild(sobel);

            const componentTransfer = document.createElementNS(svgNS, 'feComponentTransfer');
            componentTransfer.setAttribute('in', 'anime_edges');
            componentTransfer.setAttribute('result', 'anime_darkEdges');

            const funcR = document.createElementNS(svgNS, 'feFuncR');
            funcR.setAttribute('type', 'linear');
            funcR.setAttribute('slope', '2.2');
            funcR.setAttribute('intercept', '-0.3');
            componentTransfer.appendChild(funcR);

            const funcG = funcR.cloneNode();
            const funcB = funcR.cloneNode();
            componentTransfer.appendChild(funcG);
            componentTransfer.appendChild(funcB);
            filter.appendChild(componentTransfer);

            const threshold = document.createElementNS(svgNS, 'feComponentTransfer');
            threshold.setAttribute('in', 'anime_darkEdges');
            threshold.setAttribute('result', 'anime_threshold');

            const tFuncR = document.createElementNS(svgNS, 'feFuncR');
            tFuncR.setAttribute('type', 'linear');
            tFuncR.setAttribute('slope', '3');
            tFuncR.setAttribute('intercept', '-0.4');
            threshold.appendChild(tFuncR);

            const tFuncG = tFuncR.cloneNode();
            const tFuncB = tFuncR.cloneNode();
            threshold.appendChild(tFuncG);
            threshold.appendChild(tFuncB);
            filter.appendChild(threshold);

            const blend = document.createElementNS(svgNS, 'feComposite');
            blend.setAttribute('operator', 'arithmetic');
            blend.setAttribute('k1', '0');
            blend.setAttribute('k2', '1');
            blend.setAttribute('k3', '0.3');
            blend.setAttribute('k4', '0');
            blend.setAttribute('in', last);
            blend.setAttribute('in2', 'anime_threshold');
            blend.setAttribute('result', 'r_anime_lines');
            filter.appendChild(blend);

            last = 'r_anime_lines';
        }


        if (edgeVal > 0.0001) {
            const edgeStrength = Math.pow(clamp(edgeVal, 0.0, 1.0), 2.2);
            const edgeSigma = 0.30 + edgeStrength * 0.70;
            const preBlur = document.createElementNS(svgNS, 'feGaussianBlur');
            preBlur.setAttribute('stdDeviation', String(edgeSigma));
            preBlur.setAttribute('in', last);
            preBlur.setAttribute('result', 'r_edge_pre');
            filter.appendChild(preBlur);

            const sobelX = document.createElementNS(svgNS, 'feConvolveMatrix');
            sobelX.setAttribute('order', '3');
            sobelX.setAttribute('kernelMatrix', '-1 0 1 -2 0 2 -1 0 1');
            sobelX.setAttribute('divisor', '1');
            sobelX.setAttribute('bias', '0');
            sobelX.setAttribute('preserveAlpha', 'true');
            sobelX.setAttribute('in', 'r_edge_pre');
            sobelX.setAttribute('result', 'r_edge_sx');
            filter.appendChild(sobelX);

            const sobelY = document.createElementNS(svgNS, 'feConvolveMatrix');
            sobelY.setAttribute('order', '3');
            sobelY.setAttribute('kernelMatrix', '-1 -2 -1 0 0 0 1 2 1');
            sobelY.setAttribute('divisor', '1');
            sobelY.setAttribute('bias', '0');
            sobelY.setAttribute('preserveAlpha', 'true');
            sobelY.setAttribute('in', 'r_edge_pre');
            sobelY.setAttribute('result', 'r_edge_sy');
            filter.appendChild(sobelY);

            const edgeMix = document.createElementNS(svgNS, 'feBlend');
            edgeMix.setAttribute('mode', 'lighten');
            edgeMix.setAttribute('in', 'r_edge_sx');
            edgeMix.setAttribute('in2', 'r_edge_sy');
            edgeMix.setAttribute('result', 'r_edge_mix');
            filter.appendChild(edgeMix);

            const edgeMask = document.createElementNS(svgNS, 'feComponentTransfer');
            edgeMask.setAttribute('in', 'r_edge_mix');
            edgeMask.setAttribute('result', 'r_edge_mask');

            const edgeSlope = -(0.35 + edgeStrength * 3.65);
            const edgeIntercept = 1.0;
            const feR = document.createElementNS(svgNS, 'feFuncR');
            feR.setAttribute('type', 'linear');
            feR.setAttribute('slope', String(edgeSlope));
            feR.setAttribute('intercept', String(edgeIntercept));
            edgeMask.appendChild(feR);

            const feG = document.createElementNS(svgNS, 'feFuncG');
            feG.setAttribute('type', 'linear');
            feG.setAttribute('slope', String(edgeSlope));
            feG.setAttribute('intercept', String(edgeIntercept));
            edgeMask.appendChild(feG);

            const feB = document.createElementNS(svgNS, 'feFuncB');
            feB.setAttribute('type', 'linear');
            feB.setAttribute('slope', String(edgeSlope));
            feB.setAttribute('intercept', String(edgeIntercept));
            edgeMask.appendChild(feB);

            const feA = document.createElementNS(svgNS, 'feFuncA');
            feA.setAttribute('type', 'identity');
            edgeMask.appendChild(feA);
            filter.appendChild(edgeMask);

            const edgeComposite = document.createElementNS(svgNS, 'feBlend');
            edgeComposite.setAttribute('mode', 'multiply');
            edgeComposite.setAttribute('in', last);
            edgeComposite.setAttribute('in2', 'r_edge_mask');
            edgeComposite.setAttribute('result', 'r_edge_final');
            filter.appendChild(edgeComposite);
            last = 'r_edge_final';
        }

        const autoCM = document.createElementNS(svgNS, 'feColorMatrix');
        autoCM.setAttribute('type', 'matrix');
        autoCM.setAttribute('in', last);
        autoCM.setAttribute('result', 'r_auto');
        autoCM.setAttribute('data-gvf-auto', '1');
        autoCM.setAttribute('values', autoMatrixStr || matToSvgValues(matIdentity4x5()));
        filter.appendChild(autoCM);
        last = appendAutoToneCurve(filter, 'r_auto', 'r_auto_tone');

        // Inject enabled SVG-type custom filter codes into filter pipeline (WebGL entries handled separately)
        if (Array.isArray(customSvgCodes)) {
            customSvgCodes.filter(e => e && e.enabled && e.type !== 'webgl' && e.type !== 'canvas2d' && e.type !== 'audio').forEach((entry, idx) => {
                const nodes = parseCustomSvgCode(entry.code);
                if (!nodes || !nodes.length) return;
                const beforeEffect = last;
                nodes.forEach((node, ni) => {
                    const imported = document.importNode(node, true);
                    const resultId = 'r_cust_' + idx + '_' + ni;
                    if (!imported.getAttribute('in')) imported.setAttribute('in', last);
                    imported.setAttribute('result', resultId);
                    filter.appendChild(imported);
                    last = resultId;
                });
                // Apply feBlend if a non-normal blend mode is set
                const bm = entry.blendMode || 'normal';
                // SVG feBlend only supports these modes; Photoshop-only modes (*) fall back to normal
                const svgSupportedBlendModes = new Set(['normal','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity']);
                const svgBm = svgSupportedBlendModes.has(bm) ? bm : 'normal';
                if (svgBm !== 'normal') {
                    const blendNode = document.createElementNS(svgNS, 'feBlend');
                    blendNode.setAttribute('mode', svgBm);
                    blendNode.setAttribute('in', beforeEffect);
                    blendNode.setAttribute('in2', last);
                    const blendResult = 'r_cust_blend_' + idx;
                    blendNode.setAttribute('result', blendResult);
                    filter.appendChild(blendNode);
                    last = blendResult;
                }
            });
        }

        // Base tone + profile tone as one matrix inside the filter (replaces the CSS filter functions
        // behind url(), saves extra full-frame passes). Only passed by ensureSvgFilter, see svgToneInFilter().
        if (toneMat) {
            const toneCM = document.createElementNS(svgNS, 'feColorMatrix');
            toneCM.setAttribute('type', 'matrix');
            toneCM.setAttribute('in', last);
            toneCM.setAttribute('result', 'r_tone');
            toneCM.setAttribute('values', matToSvgValues(toneMat));
            filter.appendChild(toneCM);
            last = 'r_tone';
        }

        last = appendSvgDetailFilter(filter, last);

        // The last primitive is the filter output, no extra feMerge copy pass needed
        mergeChainedColorMatrices(filter);

        svg.appendChild(filter);
    }

    var _svgActiveComboOnly = false; // set by renderSliderPreview() while a HUD slider is dragged

    // ── Inkrementelle SVG-Filter-Aktualisierung (Performance-Stand 13.12) ─────────────
    // Statt bei jedem erzwungenen Aufruf pauschal zu entfernen + neu aufzubauen, baut
    // jetzt jeder Aufruf in ein losgelöstes Probe-SVG und führt in den lebenden Baum zusammen:
    //   · gleiche Signatur               -> Early-Return, keine DOM-Arbeit (auch bei force)
    //   · gleiche Struktur, andere Werte -> reiner Attribut-Abgleich (Node-Identität bleibt)
    //   · Strukturwechsel                -> nur der betroffene Filter wird getauscht
    // Der lebende Filter wird erst nach erfolgreichem Aufbau des neuen ersetzt; schlägt der
    // Aufbau fehl, bleibt die letzte funktionierende Version stehen (data-params unverändert).
    const SVG_COMBOS = [
        ['gvf_s', { moody: false, teal: false, vib: false }],
        ['gvf_sm', { moody: true, teal: false, vib: false }],
        ['gvf_st', { moody: false, teal: true, vib: false }],
        ['gvf_sv', { moody: false, teal: false, vib: true }],
        ['gvf_smt', { moody: true, teal: true, vib: false }],
        ['gvf_smv', { moody: true, teal: false, vib: true }],
        ['gvf_stv', { moody: false, teal: true, vib: true }],
        ['gvf_smtv', { moody: true, teal: true, vib: true }]
    ];
    function svgComboOpts(id) {
        const c = SVG_COMBOS.find(x => x[0] === id);
        return c ? c[1] : { moody: false, teal: false, vib: false };
    }

    // Struktur-Fingerabdruck: Tag, strukturrelevante Attribute und (rekursiv) Kinder.
    // Zwei Filter mit gleichem Fingerabdruck unterscheiden sich nur in Werten
    // (stdDeviation, k2/k3, Matrix-/Table-Values, …) -> Attribut-Abgleich genügt.
    function svgFilterStructSig(node) {
        let sig = node.tagName + '|' +
            (node.getAttribute('result') || '') + '|' +
            (node.getAttribute('in') || '') + '|' +
            (node.getAttribute('in2') || '') + '|' +
            (node.getAttribute('operator') || '') + '|' +
            (node.getAttribute('type') || '') + '|' +
            node.children.length;
        for (let i = 0; i < node.children.length; i++) sig += ';' + svgFilterStructSig(node.children[i]);
        return sig;
    }

    function patchSvgNodeAttrs(oldNode, newNode) {
        const keep = new Set();
        const na = newNode.attributes;
        for (let i = 0; i < na.length; i++) {
            keep.add(na[i].name);
            if (oldNode.getAttribute(na[i].name) !== na[i].value) oldNode.setAttribute(na[i].name, na[i].value);
        }
        const oa = oldNode.attributes;
        for (let i = oa.length - 1; i >= 0; i--) {
            if (!keep.has(oa[i].name)) oldNode.removeAttribute(oa[i].name);
        }
    }

    // Ein einzelnes Filter-Element im Platz morphen (gleicher Struktur-Fingerabdruck).
    // Nur abweichende Attribute werden geschrieben; Node-Identität bleibt erhalten.
    function patchSvgFilterNode(oldFilter, newFilter) {
        patchSvgNodeAttrs(oldFilter, newFilter);
        const oc = oldFilter.children, nc = newFilter.children;
        const n = Math.min(oc.length, nc.length);
        for (let i = 0; i < n; i++) patchSvgFilterNode(oc[i], nc[i]);
        for (let i = n; i < nc.length; i++) oldFilter.appendChild(nc[i]); // adopt from detached probe
        for (let i = oc.length - 1; i >= nc.length; i--) oldFilter.removeChild(oc[i]);
    }

    // Probe-SVG-Filter in das lebende SVG führen: gleicher Fingerabdruck -> Attribut-
    // Abgleich, sonst Austausch des frisch gebauten Filters. Filter, die in der Probe
    // fehlen (activeOnly-Vorschau), bleiben unangetastet.
    function syncSvgFiltersIntoLive(liveSvg, probeSvg) {
        const live = new Map();
        for (let n = liveSvg.firstElementChild; n; n = n.nextElementSibling) {
            if (n.tagName === 'filter' && n.getAttribute('id')) live.set(n.getAttribute('id'), n);
        }
        // Snapshot zuerst: replaceChild/appendChild holt einen Probe-Filter aus
        // probeSvg heraus und würde die nextElementSibling-Iteration zerreißen.
        const probeFilters = [];
        for (let n = probeSvg.firstElementChild; n; n = n.nextElementSibling) {
            if (n.tagName === 'filter') probeFilters.push(n);
        }
        for (const n of probeFilters) {
            const id = n.getAttribute('id');
            const oldF = live.get(id);
            if (!oldF) { liveSvg.appendChild(n); continue; }
            if (svgFilterStructSig(oldF) === svgFilterStructSig(n)) patchSvgFilterNode(oldF, n);
            else liveSvg.replaceChild(n, oldF);
        }
    }

    function mkSvgRoot() {
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.position = 'absolute';
        svg.style.left = '-9999px';
        svg.style.top = '-9999px';
        return svg;
    }

    function ensureSvgFilter(force = false) {
        const SL = Number(normSL().toFixed(1));
        const SR = Number(normSR().toFixed(1));
        const R = Number(getRadius().toFixed(1));
        const A = Number(getSharpenA().toFixed(3));
        const BS = Number(getBlurSigma().toFixed(3));
        const BL = Number(normBL().toFixed(1));
        const WL = Number(normWL().toFixed(1));
        const DN = Number(normDN().toFixed(1));
        const HDR = Number(normHDR().toFixed(2));
        const EDGE = Number(normEDGE().toFixed(2));
        const P = (profile || 'off');
        const CB = cbFilter;

        // LUT: Key allein genügt nicht — ein Import mit gleichem Namen kann neue Werte
        // tragen. Inhalt-Hash der 4x5-Matrix in die Signatur aufnehmen.
        const LUTN = String(activeLutProfileKey || 'none');
        let lutHash = 'none';
        if (activeLutMatrix4x5 && Array.isArray(activeLutMatrix4x5) && activeLutMatrix4x5.length === 20) {
            lutHash = activeLutMatrix4x5.map(v => Number(v).toFixed(4)).join(',');
        }
        const uSig = [
            normU(u_contrast), normU(u_black), normU(u_white), normU(u_highlights), normU(u_shadows),
            normU(u_sat), normU(u_vib), normU(u_sharp), normU(u_gamma), normU(u_grain), normU(u_hue),
            normRGB(u_r_gain), normRGB(u_g_gain), normRGB(u_b_gain)
        ].map(x => Number(x).toFixed(1)).join(',');

        const customSig = customSvgCodes.filter(e => e && e.enabled && e.type !== 'webgl' && e.type !== 'canvas2d' && e.type !== 'audio').map(e => e.id + ':' + e.code).join('||');
        const toneMat = svgToneInFilter() ? svgToneMatrix() : null;
        const toneSig = toneMat ? matToSvgValues(toneMat) : 'none';
        const wsSig = wsEnabled() ? JSON.stringify(wsActive()) : 'off';
        const fullWant = `${SL}|${SR}|${R}|${A}|${BS}|${BL}|${WL}|${DN}|${EDGE}|${HDR}|${P}|U:${uSig}|CB:${CB}|LUT:${LUTN}:${lutHash}|CSVG:${customSig}|TONE:${toneSig}|WS:${wsSig}`;
        // slider preview: only the active combo filter (full set is rebuilt when the drag ends)
        const activeOnly = _svgActiveComboOnly;
        const activeId = activeOnly ? pickComboId() : '';
        const want = activeOnly ? `${fullWant}|ONLY:${activeId}` : fullWant;

        const blackOffset = blackToOffset(BL);
        const whiteAdj = whiteToHiAdj(WL);
        const buildInto = (svg, id) => buildFilter(svg, id, svgComboOpts(id), R, A, BS, blackOffset, whiteAdj, DN, EDGE, HDR, P, toneMat);

        const existing = document.getElementById(SVG_ID);
        if (existing) {
            const has = existing.getAttribute('data-params') || '';
            // Identische Eingaben -> der Baum passt bereits; kein Aufbau, auch nicht bei force.
            // data-count fängt ab, wenn die Host-Seite einzelne Filterknoten entfernt hat.
            const countOk = existing.childElementCount === Number(existing.getAttribute('data-count'));
            if (countOk && (has === want || (activeOnly && has === fullWant))) {
                updateAutoMatrixInSvg(autoMatrixStr);
                return;
            }
            if (activeOnly && !activeId) {
                updateAutoMatrixInSvg(autoMatrixStr);
                return;
            }

            // Nur die benötigten Kombinationen außerhalb des aktiven DOM bauen …
            const probe = mkSvgRoot();
            try {
                if (activeOnly) buildInto(probe, activeId);
                else SVG_COMBOS.forEach(([id]) => buildInto(probe, id));
            } catch (e) {
                // Aufbau fehlgeschlagen -> letzte funktionierende Version behalten,
                // data-params bleibt stehen (neuer Stand gilt als ungültig).
                logW('[GVF SVG] incremental rebuild failed, keeping previous filter:', e);
                updateAutoMatrixInSvg(autoMatrixStr);
                return;
            }
            // … und in den lebenden Baum führen: Attribut-Abgleich erhält die Node-Identität,
            // Strukturwechsel tauschen nur den betroffenen Filter.
            try {
                syncSvgFiltersIntoLive(existing, probe);
            } catch (e) {
                logW('[GVF SVG] filter merge failed, keeping previous filter:', e);
                updateAutoMatrixInSvg(autoMatrixStr);
                return;
            }
            existing.setAttribute('data-params', want);
            existing.setAttribute('data-count', String(existing.childElementCount));
            if (window.__gvfCounters) window.__gvfSvgRebuilds = (window.__gvfSvgRebuilds || 0) + 1;
            updateAutoMatrixInSvg(autoMatrixStr);
            return;
        }

        // Kein lebendes SVG (Initialaufbau oder von der Host-Seite entfernt): detachiert
        // bauen und bei Erfolg anhängen. ID + data-params stehen vor dem Anhängen.
        const svg = mkSvgRoot();
        svg.id = SVG_ID;
        svg.setAttribute('data-params', want);
        SVG_COMBOS.forEach(([id]) => {
            if (activeOnly && id !== activeId) return;
            buildInto(svg, id);
        });
        (document.body || document.documentElement).appendChild(svg);
        svg.setAttribute('data-count', String(svg.childElementCount));
        if (window.__gvfCounters) window.__gvfSvgRebuilds = (window.__gvfSvgRebuilds || 0) + 1;

        updateAutoMatrixInSvg(autoMatrixStr);
    }

    function pickComboId() {
        const m = !!darkMoody;
        const t = !!tealOrange;
        const v = !!vibrantSat;

        if (m && t && v) return 'gvf_smtv';
        if (m && t && !v) return 'gvf_smt';
        if (m && !t && v) return 'gvf_smv';
        if (!m && t && v) return 'gvf_stv';
        if (m && !t && !v) return 'gvf_sm';
        if (!m && t && !v) return 'gvf_st';
        if (!m && !t && v) return 'gvf_sv';
        return 'gvf_s';
    }

    const PROFILE_TONE = {
        film: { brightness: 1.01, contrast: 1.08, saturate: 1.08 },
        anime: { brightness: 1.03, contrast: 1.10, saturate: 1.16 },
        gaming: { brightness: 1.01, contrast: 1.12, saturate: 1.06 },
        eyecare: { brightness: 1.05, contrast: 0.96, saturate: 0.88, hue: -12 }
    };

    function profileToneCss() {
        const t = PROFILE_TONE[profile];
        if (!t) return '';
        return ` brightness(${t.brightness.toFixed(2)}) contrast(${t.contrast.toFixed(2)}) saturate(${t.saturate.toFixed(2)})`
            + (t.hue ? ` hue-rotate(${t.hue}deg)` : '');
    }

    // Firefox keeps base/profile tone as CSS filter functions (fast path there);
    // other browsers get them as one matrix inside the SVG filter (fewer full-frame passes).
    function svgToneInFilter() { return !isFirefox(); }

    // Same result as the CSS chain url(#filter) brightness() contrast() saturate() [profile ...] as one matrix
    function svgToneMatrix() {
        const ops = [];
        if (enabled) {
            const b = GVF_BASE_SETTINGS;
            ops.push(matCssBrightness(b.brightness), matCssContrast(b.contrast), matSaturateSpec(b.saturation));
        }
        const t = PROFILE_TONE[profile];
        if (t) {
            ops.push(matCssBrightness(t.brightness), matCssContrast(t.contrast), matSaturateSpec(t.saturate));
            if (t.hue) ops.push(matHueRotateSpec(t.hue));
        }
        if (!ops.length) return null;
        return ops.reduce((m, op) => matMul4x5(op, m), matIdentity4x5());
    }

    function applyFilter(opts = {}) {
        if (renderMode === 'gpu') {
            applyGpuFilter();
            return;
        }

        let style = document.getElementById(STYLE_ID);

        const nothingOn =
            !enabled && !darkMoody && !tealOrange && !vibrantSat && normEDGE() === 0 && normHDR() === 0 && (profile === 'off') && !autoOn && cbFilter === 'none' && !wsEnabled();

        if (nothingOn) {
            if (style) style.remove();
            scheduleOverlayUpdate();
            return;
        }

        const skipSvgIfPossible = !!opts.skipSvgIfPossible;
        const svgExists = !!document.getElementById(SVG_ID);

        if (!skipSvgIfPossible || !svgExists) {
            ensureSvgFilter(true);
        }

        if (isFilterBlockedByDrm()) {
            if (style) style.remove();
            scheduleOverlayUpdate();
            return;
        }

        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            document.head.appendChild(style);
        }

        const toneInSvg = svgToneInFilter();
        const baseTone = (enabled && !toneInSvg) ? baseToneCssString() : '';
        const profTone = toneInSvg ? '' : profileToneCss();
        const userTone = userToneCss();

        const outlineCss = (PROFILE_VIDEO_OUTLINE && profile !== 'off')
            ? `outline: 2px solid ${(PROF[profile] || PROF.off).color} !important; outline-offset: -2px;`
            : `outline: none !important;`;

        style.textContent = `
      video {
        will-change: filter;
        transform: translateZ(0);
        filter: url("#${pickComboId()}")${baseTone}${profTone}${userTone} !important;
        ${outlineCss}
      }
    `;

        scheduleOverlayUpdate();
    }

    // (1.17.5) Removed getSelfCode/injectIntoIframe/watchIframes: the userscript manager
    // already injects GVF into frames (no @noframes); the page-context copy had no GM APIs,
    // ran twice and was blocked by CSP/Trusted Types on many sites.

    let _globalSyncApplyTimer = null;
    function scheduleGlobalSyncApply(delay = 50) {
        if (_globalSyncApplyTimer) clearTimeout(_globalSyncApplyTimer);
        _globalSyncApplyTimer = setTimeout(() => {
            _globalSyncApplyTimer = null;
            try {
                setAutoOn(autoOn);
                if (renderMode === 'gpu') {
                    applyGpuFilter();
                } else {
                    regenerateSvgImmediately();
                }
                scheduleOverlayUpdate();
            } catch (e) {
                logW('Global sync apply failed:', e);
            }
        }, Math.max(0, Number(delay) || 0));
    }

    function listenGlobalSync() {
        const profileAutoSaveKeys = new Set([
            K.enabled,
            K.moody,
            K.teal,
            K.vib,
            K.SL,
            K.SR,
            K.BL,
            K.WL,
            K.DN,
            K.HDR,
            K.PROF,
            K.RENDER_MODE,
            K.AUTO_ON,
            K.AUTO_STRENGTH,
            K.AUTO_LOCK_WB,
            K.U_CONTRAST,
            K.U_BLACK,
            K.U_WHITE,
            K.U_HIGHLIGHTS,
            K.U_SHADOWS,
            K.U_SAT,
            K.U_VIB,
            K.U_SHARP,
            K.U_GAMMA,
            K.U_GRAIN,
            K.U_HUE,
            K.U_R_GAIN,
            K.U_G_GAIN,
            K.U_B_GAIN,
            K.CB_FILTER,
            K.LUT_ACTIVE_PROFILE
        ]);

        const sync = (changedKey) => {
            if (_isSwitchingUserProfile) return;
            if (isValueSyncSuppressed()) return;
            if (!_applyingRemoteProfileSync && (changedKey === K.USER_PROFILES || changedKey === K.USER_PROFILES_REV || changedKey === K.ACTIVE_USER_PROFILE)) {
                // Manual save only: ignore automatic user-profile sync events to prevent profile reverts.
                return;
            }
            if (_suspendSync) return;

            _inSync = true;
            try {
                enabled = !!gmGet(K.enabled, enabled);
                darkMoody = !!gmGet(K.moody, darkMoody);
                tealOrange = !!gmGet(K.teal, tealOrange);
                vibrantSat = !!gmGet(K.vib, vibrantSat);
                iconsShown = !!gmGet(K.icons, iconsShown);

                sl = Number(gmGet(K.SL, sl));
                sr = Number(gmGet(K.SR, sr));
                bl = Number(gmGet(K.BL, bl));
                wl = Number(gmGet(K.WL, wl));
                dn = Number(gmGet(K.DN, dn));
                hdr = Number(gmGet(K.HDR, hdr));

                profile = String(gmGet(K.PROF, profile)).toLowerCase();
                if (!['off', 'film', 'anime', 'gaming', 'eyecare', 'user'].includes(profile)) profile = 'off';

                renderMode = String(gmGet(K.RENDER_MODE, renderMode)).toLowerCase();
                if (!['svg', 'gpu'].includes(renderMode)) renderMode = 'svg';

                gradingHudShown = !!gmGet(K.G_HUD, gradingHudShown);
                ioHudShown = !!gmGet(K.I_HUD, ioHudShown);
                scopesHudShown = !!gmGet(K.S_HUD, scopesHudShown);

                u_contrast = Number(gmGet(K.U_CONTRAST, u_contrast));
                u_black = Number(gmGet(K.U_BLACK, u_black));
                u_white = Number(gmGet(K.U_WHITE, u_white));
                u_highlights = Number(gmGet(K.U_HIGHLIGHTS, u_highlights));
                u_shadows = Number(gmGet(K.U_SHADOWS, u_shadows));
                u_sat = Number(gmGet(K.U_SAT, u_sat));
                u_vib = Number(gmGet(K.U_VIB, u_vib));
                u_sharp = Number(gmGet(K.U_SHARP, u_sharp));
                u_gamma = Number(gmGet(K.U_GAMMA, u_gamma));
                u_grain = Number(gmGet(K.U_GRAIN, u_grain));
                u_hue = Number(gmGet(K.U_HUE, u_hue));

                u_r_gain = Number(gmGet(K.U_R_GAIN, u_r_gain));
                u_g_gain = Number(gmGet(K.U_G_GAIN, u_g_gain));
                u_b_gain = Number(gmGet(K.U_B_GAIN, u_b_gain));

                autoOn = !!gmGet(K.AUTO_ON, autoOn);
                notify = !!gmGet(K.NOTIFY, notify);
                autoStrength = clamp(Number(gmGet(K.AUTO_STRENGTH, autoStrength)), 0, 1);
                autoLockWB = !!gmGet(K.AUTO_LOCK_WB, autoLockWB);

                cbFilter = String(gmGet(K.CB_FILTER, cbFilter)).toLowerCase();
                if (!['none', 'protanopia', 'deuteranopia', 'tritanomaly'].includes(cbFilter)) cbFilter = 'none';

                // Reload custom SVG codes and refresh modal if open
                if (changedKey === K.CUSTOM_SVG_CODES) {
                    loadCustomSvgCodes();
                    regenerateSvgImmediately();
                    updateCustomWebglOverlays();
                    // Force canvas2d instances to recompile with new params by clearing _paramSig
                    const video = getWebglPrimaryVideo() || getGpuPrimaryVideo() || getHudPrimaryVideo();
                    CustomCanvas2DOverlayManager.forceRecompileAll(video);
                    updateCustomCanvas2DOverlays();
                    updateCustomAudioOverlays();
                    const modal = document.getElementById('gvf-custom-svg-modal');
                    if (modal && modal._gvfRenderList) modal._gvfRenderList();
                    const badge = document.getElementById('gvf-svg-codes-count');
                    if (badge) {
                        const ac = customSvgCodes.filter(e => e.enabled).length;
                        badge.textContent = customSvgCodes.length ? `${ac}/${customSvgCodes.length} active` : '';
                    }
                    _inSync = false;
                    return;
                }

                // Debug/Load settings from storage
                logs = !!gmGet(K.LOGS, logs);
                debug = !!gmGet(K.DEBUG, debug);
                LOG.on = logs;

                scheduleGlobalSyncApply(profileAutoSaveKeys.has(changedKey) ? 70 : 40);
            } finally {
                _inSync = false;
            }
        };

        Object.values(K).forEach(key => {
            try {
                GM_addValueChangeListener(key, function() {
                    sync(key);
                });
            } catch (_) { }
        });

        try {
            window.addEventListener('storage', function(ev) {
                const key = ev && ev.key ? String(ev.key) : '';
                if (!key) return;
                // User profile storage sync is intentionally disabled here.
                // Manual save only: do not auto-switch or auto-merge profiles across tabs.
            }, false);
        } catch (_) { }
    }

    function cycleProfile() {
        const order = ['off', 'film', 'anime', 'gaming', 'eyecare', 'user'];
        const cur = order.indexOf(profile);
        profile = order[(cur < 0 ? 0 : (cur + 1)) % order.length];
        gmSet(K.PROF, profile);
        log('Profile cycled:', profile);
        showProfileCycleNotification(profile);

        // Save current settings in active profile
        updateCurrentProfileSettings();

        if (renderMode === 'gpu') {
            applyGpuFilter();
        } else {
            regenerateSvgImmediately();
        }
        scheduleOverlayUpdate();
    }

    function toggleGradingHud() {
        gradingHudShown = !gradingHudShown;
        gmSet(K.G_HUD, gradingHudShown);
        logToggle('Grading HUD (Ctrl+Alt+G)', gradingHudShown);
        scheduleOverlayUpdate();
    }

    function toggleIOHud() {
        ioHudShown = !ioHudShown;
        gmSet(K.I_HUD, ioHudShown);
        logToggle('IO HUD (Ctrl+Alt+I)', ioHudShown);
        scheduleOverlayUpdate();
    }

    function toggleScopesHud() {
        scopesHudShown = !scopesHudShown;
        gmSet(K.S_HUD, scopesHudShown);
        logToggle('Scopes HUD (Ctrl+Alt+S)', scopesHudShown);
        scheduleOverlayUpdate();

        if (scopesHudShown) {
            startScopesLoop();
        } else {
            document.querySelectorAll('.gvf-scope-luma [data-index]').forEach(bar => {
                bar.style.height = '2px';
            });
            document.querySelectorAll('.gvf-scope-red [data-index]').forEach(bar => {
                bar.style.height = '2px';
            });
            document.querySelectorAll('.gvf-scope-green [data-index]').forEach(bar => {
                bar.style.height = '2px';
            });
            document.querySelectorAll('.gvf-scope-blue [data-index]').forEach(bar => {
                bar.style.height = '2px';
            });
            const satFill = document.querySelector('.gvf-scope-sat-fill');
            if (satFill) satFill.style.width = '0%';
            const satValue = document.querySelector('.gvf-scope-sat-value');
            if (satValue) satValue.textContent = '0.00';

            const avgYEl = document.querySelector('.gvf-scope-avg-y');
            if (avgYEl) avgYEl.textContent = 'Y: 0.00';
            const avgRGBEl = document.querySelector('.gvf-scope-avg-rgb');
            if (avgRGBEl) avgRGBEl.textContent = 'RGB: 0.00';
            const avgSatEl = document.querySelector('.gvf-scope-avg-sat');
            if (avgSatEl) avgSatEl.textContent = 'Sat: 0.00';
        }
    }

    function init() {
        const isFirefoxBrowser = isFirefox();
        try { ensureHudTheme(); } catch (_) { } // dark dropdowns also in Config / LUT / Custom SVG windows
        if (activeUserProfile && activeUserProfile.settings && typeof activeUserProfile.settings === 'object') {
            try {
                applyUserProfileSettings(activeUserProfile.settings);
            } catch (e) {
                logW('Failed to restore active user profile on init:', e);
            }
        }

        sl = normSL(); gmSet(K.SL, sl);
        sr = normSR(); gmSet(K.SR, sr);
        bl = normBL(); gmSet(K.BL, bl);
        wl = normWL(); gmSet(K.WL, wl);
        dn = normDN(); gmSet(K.DN, dn);
        hdr = normHDR(); gmSet(K.HDR, hdr);
        if (hdr !== 0) gmSet(K.HDR_LAST, hdr);

        u_contrast = normU(u_contrast); gmSet(K.U_CONTRAST, u_contrast);
        u_black = normU(u_black); gmSet(K.U_BLACK, u_black);
        u_white = normU(u_white); gmSet(K.U_WHITE, u_white);
        u_highlights = normU(u_highlights); gmSet(K.U_HIGHLIGHTS, u_highlights);
        u_shadows = normU(u_shadows); gmSet(K.U_SHADOWS, u_shadows);
        u_sat = normU(u_sat); gmSet(K.U_SAT, u_sat);
        u_vib = normU(u_vib); gmSet(K.U_VIB, u_vib);
        u_sharp = normU(u_sharp); gmSet(K.U_SHARP, u_sharp);
        u_gamma = normU(u_gamma); gmSet(K.U_GAMMA, u_gamma);
        u_grain = normU(u_grain); gmSet(K.U_GRAIN, u_grain);
        u_hue = normU(u_hue); gmSet(K.U_HUE, u_hue);

        u_r_gain = normRGB(u_r_gain); gmSet(K.U_R_GAIN, u_r_gain);
        u_g_gain = normRGB(u_g_gain); gmSet(K.U_G_GAIN, u_g_gain);
        u_b_gain = normRGB(u_b_gain); gmSet(K.U_B_GAIN, u_b_gain);

        gmSet(K.G_HUD, gradingHudShown);
        gmSet(K.I_HUD, ioHudShown);
        gmSet(K.S_HUD, scopesHudShown);

        if (!['off', 'film', 'anime', 'gaming', 'eyecare', 'user'].includes(profile)) profile = 'off';
        gmSet(K.PROF, profile);

        if (!['svg', 'gpu'].includes(renderMode)) renderMode = 'svg';
        gmSet(K.RENDER_MODE, renderMode);

        gmSet(K.AUTO_ON, autoOn);
        gmSet(K.AUTO_STRENGTH, autoStrength);
        gmSet(K.AUTO_LOCK_WB, autoLockWB);

        gmSet(K.CB_FILTER, cbFilter);

        gmSet(K.LOGS, logs);
        gmSet(K.DEBUG, debug);

        // Manual save only: do not auto-save user profiles during init.

        setAutoDotState(autoOn ? (debug ? 'idle' : 'off') : 'off');

        autoMatrixStr = matToSvgValues(autoOn ? buildAutoMatrixValues() : matIdentity4x5());
        _autoLastMatrixStr = autoMatrixStr;
        AUTO.lastGoodMatrixStr = autoMatrixStr;
        AUTO.lastAppliedMs = 0;

        loadCustomSvgCodes();

        if (isFilterBlockedByDrm() && renderMode === 'gpu') {
            renderMode = 'svg';
            gmSet(K.RENDER_MODE, renderMode);
            deactivateWebGLMode();
            const gpuStyle = document.getElementById(STYLE_ID);
            if (gpuStyle) gpuStyle.remove();
            document.querySelectorAll('[' + WEBGL_WRAPPER_ATTR + ']').forEach(el => el.remove());
            document.querySelectorAll('video').forEach(v => { v.style.opacity = ''; });
        }

        if (renderMode === 'gpu') {
            applyGpuFilter();
        } else {
            regenerateSvgImmediately();
        }

        listenGlobalSync();
        primeAutoOnVideoActivity();

        // Ensure GLSL overlays are created as soon as any video becomes ready
        ['canplay', 'loadedmetadata', 'play', 'playing'].forEach(evt => {
            document.addEventListener(evt, scheduleOverlayUpdate, { passive: true, capture: true });
        });

        // DRM auto-detection:
        // 1. Attach encrypted listener immediately to all existing video elements.
        // 2. Watch for new video elements via MutationObserver so we never miss the
        //    encrypted event — it fires before playback starts, so late attachment = miss.
        // 3. Fallback mediaKeys check on play/timeupdate for already-playing DRM videos.
        document.querySelectorAll('video').forEach(v => _attachDrmListenerToVideo(v));
        const _drmVideoObserver = gvfObserveDom(mutations => {
            if (isCurrentDomainGlslBlacklisted()) { _drmVideoObserver.disconnect(); return; }
            if (!gvfMutationsTouch(mutations, ['VIDEO'])) return;
            for (const m of mutations) {
                m.addedNodes.forEach(node => {
                    if (node.nodeName === 'VIDEO') _attachDrmListenerToVideo(node);
                    else if (node.querySelectorAll) {
                        node.querySelectorAll('video').forEach(v => _attachDrmListenerToVideo(v));
                    }
                });
            }
        });

        let _drmTimeupdateBound = false;
        ['play', 'playing'].forEach(evt => {
            document.addEventListener(evt, () => scheduleDrmCheck(3000), { passive: true, capture: true });
        });
        // timeupdate fires when video actually advances — most reliable signal that video is playing
        document.addEventListener('timeupdate', () => {
            if (_drmTimeupdateBound) return;
            _drmTimeupdateBound = true;
            scheduleDrmCheck(1500);
            // Reset after 10s so re-checks happen if user navigates to new video
            setTimeout(() => { _drmTimeupdateBound = false; }, 10000);
        }, { passive: true, capture: true });

        ensureAutoLoop();
        setAutoOn(autoOn);

        if (scopesHudShown) startScopesLoop();

        // Initialize config menu (but do not display)
        createConfigMenu();
        if (wsEnabled()) wsRefreshRenderer();

        log('Init complete with WebGL2 Canvas Pipeline! RGB Gain now works correctly!', {
            enabled, darkMoody, tealOrange, vibrantSat, iconsShown,
            hdr: normHDR(), profile, renderMode,
            autoOn, autoStrength: Number(autoStrength.toFixed(2)), autoLockWB,
            scopesHudShown,
            rgb: { r_gain: u_r_gain, g_gain: u_g_gain, b_gain: u_b_gain },
            adaptiveFps: { min: ADAPTIVE_FPS.MIN, max: ADAPTIVE_FPS.MAX, current: ADAPTIVE_FPS.current },
            motionThresh: AUTO.motionThresh,
            motionMinFrames: AUTO.motionMinFrames,
            smoothTauMs: AUTO.smoothTauMs,
            gpuPipeline: renderMode === 'gpu',
            branchlessShader: true,
            debug: debug,
            logs: logs,
            colorBlindnessFilter: cbFilter,
            isFirefox: isFirefoxBrowser,
            bugfixes: 'REC.stopRequested evaluated, AUTO.blink reset, null check in updateAutoMatrixInSvg',
            userProfiles: userProfiles.length,
            activeProfile: activeUserProfile?.name,
            newFeatures: 'v1.14.1: Custom Filter Codes modal — tag-filter row below search removed (type filter & search unaffected)'
        });

        document.addEventListener('keydown', (e) => {
            const tag = (e.target && e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || e.isComposing) return;

            const k = e.ctrlKey && e.altKey && /^Key[A-Z]$/.test(e.code)
				? e.code.slice(3).toLowerCase()
				: (e.key || '').toLowerCase();

            // Custom filter hotkeys — single key, no modifier required
            if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
                const hkEntry = customSvgCodes.find(e2 => e2.hotkey && e2.hotkey.toLowerCase() === k);
                if (hkEntry) {
                    e.preventDefault();
                    hkEntry.enabled = !hkEntry.enabled;
                    saveCustomSvgCodes();
                    regenerateSvgImmediately();
                    updateCustomWebglOverlays();
                    updateCustomCanvas2DOverlays();
                    updateCustomAudioOverlays();
                    showToggleNotification(hkEntry.label || 'Custom Filter', hkEntry.enabled);
                    return;
                }
            }

            // F8 / Shift+F8 for profile cycling
            if (!e.ctrlKey && !e.altKey && e.key === PROFILE_CYCLE_KEY) {
                e.preventDefault();
                log('F8/Shift+F8 pressed - cycling to next profile');
                cycleToNextProfile();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === SCOPES_KEY) {
                e.preventDefault();
                toggleScopesHud();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === COMPARE_KEY) {
                e.preventDefault();
                BeforeAfterSlider.toggle();
                return;
            }

            if (e.key === 'Escape' && BeforeAfterSlider.isActive()) {
                BeforeAfterSlider.toggle();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === IO_HUD_KEY) {
                e.preventDefault();
                toggleIOHud();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === GRADE_HUD_KEY) {
                e.preventDefault();
                toggleGradingHud();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === GPU_MODE_KEY) {
                e.preventDefault();
                toggleRenderMode();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === PROF_TOGGLE_KEY) {
                e.preventDefault();
                cycleProfile();
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === HDR_TOGGLE_KEY) {
                e.preventDefault();
                if (isFilterBlockedByDrm()) { showToggleNotification('Filter unavailable', false, 'Not supported in Edge — Widevine L1 + Hardware-Compositing'); return; }
                const cur = normHDR();
                if (cur === 0) {
                    const hs = GVF_HDR_SETTINGS;
                    const last = hs.useLastValue ? Number(gmGet(K.HDR_LAST, hs.defaultValue)) : hs.defaultValue;
                    hdr = clamp(last || hs.defaultValue, -1.0, 2.0);
                    logToggle('HDR (Ctrl+Alt+P)', true, `value=${normHDR().toFixed(2)}`);
                    showValueNotification('HDR', `Enabled (${normHDR().toFixed(2)})`, '#4cff6a');
                } else {
                    gmSet(K.HDR_LAST, cur);
                    hdr = 0;
                    logToggle('HDR (Ctrl+Alt+P)', false);
                    showToggleNotification('HDR', false);
                }
                gmSet(K.HDR, normHDR());

                // Save current settings in active profile
                updateCurrentProfileSettings();

                if (renderMode === 'gpu') {
                    applyGpuFilter();
                } else {
                    regenerateSvgImmediately();
                }
                return;
            }

            if (e.ctrlKey && e.altKey && !e.shiftKey && k === AUTO_KEY) {
                e.preventDefault();
                if (isFilterBlockedByDrm()) { showToggleNotification('Filter unavailable', false, 'Not supported in Edge — Widevine L1 + Hardware-Compositing'); return; }
                setAutoOn(!autoOn);
                updateCurrentProfileSettings();
                return;
            }

            if (!(e.ctrlKey && e.altKey) || e.shiftKey) return;

            const _drmBlocked = isFilterBlockedByDrm();
            const _showDrmNote = () => showToggleNotification('Filter unavailable', false, 'Not supported in Edge — Widevine L1 + Hardware-Compositing');

            if (k === HK.base) {
                enabled = !enabled; gmSet(K.enabled, enabled); e.preventDefault(); logToggle('Base (Ctrl+Alt+B)', enabled);
                if (_drmBlocked) { _showDrmNote(); return; }
                showToggleNotification('Base Tone Chain', enabled);
                updateCurrentProfileSettings();
                if (renderMode === 'gpu') applyGpuFilter(); else regenerateSvgImmediately(); return;
            }
            if (k === HK.moody) {
                darkMoody = !darkMoody; gmSet(K.moody, darkMoody); e.preventDefault(); logToggle('Dark&Moody (Ctrl+Alt+D)', darkMoody);
                if (_drmBlocked) { _showDrmNote(); return; }
                showToggleNotification('Dark & Moody', darkMoody);
                updateCurrentProfileSettings();
                if (renderMode === 'gpu') applyGpuFilter(); else regenerateSvgImmediately(); return;
            }
            if (k === HK.teal) {
                tealOrange = !tealOrange; gmSet(K.teal, tealOrange); e.preventDefault(); logToggle('Teal&Orange (Ctrl+Alt+O)', tealOrange);
                if (_drmBlocked) { _showDrmNote(); return; }
                showToggleNotification('Teal & Orange', tealOrange);
                updateCurrentProfileSettings();
                if (renderMode === 'gpu') applyGpuFilter(); else regenerateSvgImmediately(); return;
            }
            if (k === HK.vib) {
                vibrantSat = !vibrantSat; gmSet(K.vib, vibrantSat); e.preventDefault(); logToggle('Vibrant (Ctrl+Alt+V)', vibrantSat);
                if (_drmBlocked) { _showDrmNote(); return; }
                showToggleNotification('Vibrant & Saturated', vibrantSat);
                updateCurrentProfileSettings();
                if (renderMode === 'gpu') applyGpuFilter(); else regenerateSvgImmediately(); return;
            }
            if (k === HK.icons) {
                iconsShown = !iconsShown; gmSet(K.icons, iconsShown); e.preventDefault(); logToggle('Overlay Icons (Ctrl+Alt+H)', iconsShown); scheduleOverlayUpdate(); return;
            }
        });

        window.addEventListener('scroll', scheduleOverlayUpdate, { passive: true });
        window.addEventListener('resize', scheduleOverlayUpdate, { passive: true });

        document.addEventListener('fullscreenchange', onFsChange);
        document.addEventListener('webkitfullscreenchange', onFsChange);

        gvfObserveDom(mutations => {
            if (!document.getElementById(SVG_ID) && renderMode === 'svg') {
                regenerateSvgImmediately();
            }
            if (gvfMutationsTouch(mutations, ['VIDEO'])) scheduleOverlayUpdate();
        });

        scheduleOverlayUpdate();
    }

    document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', init, { once: true })
        : init();


})();
