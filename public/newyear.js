// ============================================================
// G5-3 聊天室 · 2027 新年主题开关
// ------------------------------------------------------------
// 主题有效期：2026-12-31 16:12 UTC ～ 2027-01-05 16:12 UTC
//            （北京时间 2027-01-01 00:12 ～ 2027-01-06 00:12）
//
// 到期后会自动移除 <html> 上的 ny-on，public/newyear.css 里所有
// 新年样式随之失效，页面恢复原来的暖纸 + 钴蓝主题，不需要手动改文件。
// 也可以在「设置 → 节日主题」里提前关闭；偏好记在 localStorage。
// 本脚本只负责外观，不读写账号、消息、待办或任何业务数据。
// ============================================================
(() => {
  'use strict';

  const EXPIRES_AT = Date.parse('2027-01-06T00:12:00+08:00');
  const STORAGE_KEY = 'g53-newyear-disabled-v1';
  const META_COLOR = '#8c1720';
  const root = document.documentElement;

  // 暴露只读信息，方便页面脚本、排查与自动化测试使用
  if (typeof window !== 'undefined') {
    window.G53_NEWYEAR = Object.freeze({ expiresAt: EXPIRES_AT, storageKey: STORAGE_KEY });
  }

  function readDisabled() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function writeDisabled(disabled) {
    try {
      if (disabled) window.localStorage.setItem(STORAGE_KEY, '1');
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 浏览器禁用了本地存储时，关闭只在当前页面有效
    }
  }

  function isExpired() {
    return Date.now() >= EXPIRES_AT;
  }

  let expiryTimer = null;
  let expiryWatch = null;

  function updateThemeMeta(on) {
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      if (!meta.dataset.nyOriginal) meta.dataset.nyOriginal = meta.getAttribute('content') || '#f3eee3';
      meta.setAttribute('content', on ? META_COLOR : meta.dataset.nyOriginal);
    });
  }

  const DECOR_HTML = [
    '<span class="ny-glow ny-glow-a"></span>',
    '<span class="ny-glow ny-glow-b"></span>',
    '<span class="ny-firework ny-fw-1"></span>',
    '<span class="ny-firework ny-fw-2"></span>',
    '<span class="ny-firework ny-fw-3"></span>',
    '<span class="ny-lantern ny-lantern-left"><span class="ny-rope"></span><span class="ny-cap"></span><span class="ny-core">新</span><span class="ny-tassel"></span></span>',
    '<span class="ny-lantern ny-lantern-right"><span class="ny-rope"></span><span class="ny-cap"></span><span class="ny-core">年</span><span class="ny-tassel"></span></span>',
    '<span class="ny-blessing">新年快乐<br>万事胜意</span>',
    '<i class="ny-flake"></i>'.repeat(14),
  ].join('');

  function removeDecor() {
    document.querySelectorAll('.ny-ambient').forEach((node) => node.remove());
  }

  function addDecor() {
    if (!root.classList.contains('ny-on') || !document.body) return;
    if (document.querySelector('.ny-ambient')) return;

    // 有专用的页面背景容器时，把装饰放进背景层（位于内容后面，不会盖住按钮）
    let host = document.querySelector('.paper-bg, .page-bg');
    let pageLevel = false;
    if (!host && document.body.dataset.page === 'chat') {
      host = document.querySelector('body[data-page="chat"] .backdrop');
    }
    if (!host) {
      host = document.body;
      pageLevel = true;
    }

    const ambient = document.createElement('div');
    ambient.className = 'ny-ambient' + (pageLevel ? ' ny-ambient--page' : '');
    ambient.setAttribute('aria-hidden', 'true');
    ambient.innerHTML = DECOR_HTML;

    if (pageLevel) host.insertBefore(ambient, host.firstChild);
    else host.appendChild(ambient);
  }

  function syncToggle(active) {
    const section = document.getElementById('newyearSection');
    const toggle = document.getElementById('newyearToggle');
    if (!section || !toggle) return;
    section.hidden = isExpired();
    toggle.checked = active;
    toggle.disabled = isExpired();
    toggle.setAttribute('aria-checked', String(active));
  }

  function setActive(on, { persist = false } = {}) {
    const allowed = Boolean(on) && !isExpired();
    root.classList.toggle('ny-on', allowed);
    if (allowed) addDecor();
    else removeDecor();
    updateThemeMeta(allowed);
    if (persist) writeDisabled(!allowed);
    syncToggle(allowed);
    if (allowed) scheduleExpiry();
    return allowed;
  }

  function handleExpiry() {
    if (!isExpired()) return;
    if (expiryTimer) window.clearTimeout(expiryTimer);
    if (expiryWatch) window.clearInterval(expiryWatch);
    expiryTimer = null;
    expiryWatch = null;
    setActive(false);
    document.documentElement.dataset.newyear = 'expired';
  }

  function scheduleExpiry() {
    const remaining = EXPIRES_AT - Date.now();
    if (remaining <= 0) {
      handleExpiry();
      return;
    }
    // setTimeout 的上限约为 24.8 天；这里的有效期只有 5 天，但仍做保护
    if (expiryTimer) window.clearTimeout(expiryTimer);
    expiryTimer = window.setTimeout(handleExpiry, Math.min(remaining + 80, 2147483647));
    // 电脑睡眠或改过时钟时再加一道保险：每分钟检查一次是否过期
    if (!expiryWatch) {
      expiryWatch = window.setInterval(() => {
        if (isExpired()) handleExpiry();
      }, 60000);
    }
  }

  function setupToggle() {
    const toggle = document.getElementById('newyearToggle');
    if (!toggle || toggle.dataset.nyBound === '1') return;
    toggle.dataset.nyBound = '1';
    toggle.addEventListener('change', () => {
      if (isExpired()) {
        toggle.checked = false;
        setActive(false);
        return;
      }
      setActive(toggle.checked, { persist: true });
    });
  }

  function initDom() {
    const active = !isExpired() && !readDisabled();
    root.classList.toggle('ny-on', active);
    updateThemeMeta(active);
    if (active) {
      addDecor();
      scheduleExpiry();
    }
    setupToggle();
    syncToggle(active);
    if (isExpired()) document.documentElement.dataset.newyear = 'expired';
  }

  // 这段脚本放在 <head> 里同步执行：先判断是否到期 / 被手动关闭，
  // 再立即决定加不加 ny-on，避免页面先闪一下新年配色。
  if (!isExpired() && !readDisabled()) {
    root.classList.add('ny-on');
    updateThemeMeta(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDom, { once: true });
  } else {
    initDom();
  }
})();
