// ==UserScript==
// @name         Niconico Picture-in-Picture for iOS Safari
// @namespace    local.niconico.pip
// @version      1.0.0
// @description  Add a native Picture-in-Picture button to Niconico watch pages.
// @match        https://nicovideo.jp/*
// @match        https://*.nicovideo.jp/*
// @run-at       document-end
// @inject-into  content
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const ID = 'niconico-native-pip-userscript';
  if (document.getElementById(ID)) return;
  const MODE = 'picture-in-picture';
  const host = document.createElement('div');
  host.id = ID;
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; position: fixed; right: max(12px, env(safe-area-inset-right));
        bottom: calc(72px + env(safe-area-inset-bottom, 0px)); z-index: 2147483647; }
      :host([hidden]) { display: none !important; }
      button { appearance: none; -webkit-appearance: none; display: flex; align-items: center;
        gap: 6px; padding: 10px 13px; min-height: 44px; border: 1px solid #ffffff66;
        border-radius: 12px; background: #202124ee; color: white; font: 600 14px system-ui;
        box-shadow: 0 3px 12px #0005; cursor: pointer; touch-action: manipulation; }
      button[data-active="true"] { background: #176b42; }
      button[data-ready="false"] { opacity: .72; }
      svg { flex: none; }
    </style>
    <button type="button" aria-label="Picture-in-Picture" data-ready="false">
      <svg width="20" height="18" viewBox="0 0 24 20" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="21" height="17" rx="2" stroke="currentColor" stroke-width="1.6"/>
        <rect x="11" y="9" width="10" height="8" rx="1" fill="currentColor"/>
      </svg><span>PiP</span>
    </button>`;
  const button = root.querySelector('button');
  const label = root.querySelector('span');
  host.hidden = true;
  document.documentElement.appendChild(host);

  const isWatch = () => /^\/watch(?:\/|$)/.test(location.pathname) &&
    !/^(?:live|live2|live3)\./.test(location.hostname);
  const supportsWebKit = v => {
    try { return typeof v.webkitSetPresentationMode === 'function' &&
      (typeof v.webkitSupportsPresentationMode !== 'function' || v.webkitSupportsPresentationMode(MODE)); }
    catch { return false; }
  };
  const active = v => !!v && (v.webkitPresentationMode === MODE || document.pictureInPictureElement === v);
  const videos = () => Array.from(document.querySelectorAll('video'));
  function selectVideo() {
    const list = videos();
    const current = list.find(active);
    if (current) return current;
    let best = null, bestScore = -Infinity;
    for (const v of list) {
      const r = v.getBoundingClientRect();
      const style = getComputedStyle(v);
      if (!v.isConnected || style.display === 'none' || style.visibility === 'hidden' || r.width < 2 || r.height < 2) continue;
      const visibleArea = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) *
        Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      const score = Math.log1p(r.width * r.height) + (visibleArea > 0 ? 5 : 0) +
        (v.readyState >= 1 && v.videoWidth > 0 ? 12 : 0) + (!v.paused && !v.ended ? 8 : 0);
      if (score > bestScore) { best = v; bestScore = score; }
    }
    return best;
  }
  function refresh() {
    host.hidden = !isWatch();
    if (host.hidden) return;
    const v = selectVideo();
    const on = active(v);
    button.dataset.active = String(on);
    button.dataset.ready = String(!!v && v.readyState >= 1 && v.videoWidth > 0);
    button.setAttribute('aria-pressed', String(on));
    label.textContent = on ? 'PiP OFF' : 'PiP';
  }
  function diagnostic(v, error) {
    const lines = [
      'Niconico PiP v1.0.0',
      `Result: ${error || 'OK'}`,
      `Video count: ${videos().length}`,
      `Standard PiP enabled: ${String(document.pictureInPictureEnabled)}`,
      `Standalone: ${String(navigator.standalone === true)}`,
      `Visibility: ${document.visibilityState}`,
      `User activation: ${navigator.userActivation ? navigator.userActivation.isActive : 'unknown'}`
    ];
    if (v) lines.push(
      `Ready state: ${v.readyState}`, `Size: ${v.videoWidth}x${v.videoHeight}`,
      `Paused: ${v.paused}`, `Ended: ${v.ended}`,
      `WebKit PiP API: ${typeof v.webkitSetPresentationMode === 'function'}`,
      `WebKit PiP supported: ${supportsWebKit(v)}`,
      `Standard PiP API: ${typeof v.requestPictureInPicture === 'function'}`,
      `PiP disabled by player: ${v.hasAttribute('disablepictureinpicture') || v.disablePictureInPicture === true}`,
      `Presentation mode: ${v.webkitPresentationMode || 'unknown'}`);
    const message = lines.join('\n');
    console.info('[Niconico PiP]', message);
    return message;
  }
  let pending = false;
  let operation = 0;
  function fail(v, error) {
    pending = false;
    refresh();
    alert('PiPを開始・解除できませんでした。\n動画を再生してから再度お試しください。\n\n' + diagnostic(v, error));
  }
  function verify(v, expected, token) {
    // Verify asynchronously, but always request PiP synchronously in the tap handler.
    setTimeout(() => {
      if (!pending || token !== operation) return;
      pending = false;
      refresh();
      if (v.isConnected && active(v) !== expected) {
        fail(v, 'PiP mode did not change');
      }
    }, 1200);
  }
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (pending) return;
    const v = selectVideo();
    if (!v) { fail(null, 'No visible video element'); return; }
    const wasActive = active(v);
    if (!wasActive && (v.readyState < 1 || !v.videoWidth)) { fail(v, 'Video is not ready'); return; }
    if (!wasActive && (v.hasAttribute('disablepictureinpicture') || v.disablePictureInPicture === true)) {
      fail(v, 'PiP disabled by player'); return;
    }
    pending = true;
    const token = ++operation;
    const onError = e => { if (pending && token === operation) fail(v, `${e.name}: ${e.message}`); };
    try {
      if (wasActive && v.webkitPresentationMode === MODE && typeof v.webkitSetPresentationMode === 'function') {
        v.webkitSetPresentationMode('inline');
      } else if (wasActive && document.pictureInPictureElement === v && typeof document.exitPictureInPicture === 'function') {
        Promise.resolve(document.exitPictureInPicture()).catch(onError);
      } else if (!wasActive && supportsWebKit(v)) {
        v.webkitSetPresentationMode(MODE);
      } else if (!wasActive && typeof v.requestPictureInPicture === 'function' && document.pictureInPictureEnabled !== false) {
        Promise.resolve(v.requestPictureInPicture()).catch(onError);
      } else {
        fail(v, 'No supported PiP API for this video'); return;
      }
      verify(v, !wasActive, token);
    } catch (e) { fail(v, `${e.name}: ${e.message}`); }
  });
  // Media changes and SPA navigation are handled without observing every comment mutation.
  for (const name of ['loadedmetadata', 'play', 'pause', 'emptied', 'enterpictureinpicture', 'leavepictureinpicture', 'webkitpresentationmodechanged']) {
    document.addEventListener(name, refresh, true);
  }
  window.addEventListener('pageshow', refresh);
  window.addEventListener('popstate', refresh);
  setInterval(refresh, 1000);
  refresh();
})();
