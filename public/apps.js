// 53 公司 · 应用中心：搜索、分类筛选、日期显示与键盘快捷键
(() => {
  'use strict';

  const searchInput = document.getElementById('appSearch');
  const tiles = Array.from(document.querySelectorAll('.app-tile'));
  const filterButtons = Array.from(document.querySelectorAll('.filter'));
  const quickButtons = Array.from(document.querySelectorAll('[data-quick-search]'));
  const resultInfo = document.getElementById('resultInfo');
  const emptyState = document.getElementById('emptyState');
  const clearButton = document.getElementById('clearBtn');
  const emptyReset = document.getElementById('emptyReset');
  const appsTitle = document.getElementById('appsTitle');
  const appsSection = document.querySelector('.apps');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const FILTER_LABELS = {
    all: '全部',
    featured: '常用',
    m365: 'Microsoft 365',
    internal: '53 内部',
  };

  let activeFilter = 'all';

  function normalize(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function setActiveFilter(filter) {
    activeFilter = filter;
    filterButtons.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function applyFilters() {
    const query = normalize(searchInput.value);
    let visible = 0;

    tiles.forEach((tile) => {
      const category = tile.dataset.category || '';
      const featured = tile.dataset.featured === 'true';
      const haystack = normalize(`${tile.dataset.search || ''} ${tile.textContent || ''}`);
      const categoryOk =
        activeFilter === 'all' ||
        (activeFilter === 'featured' ? featured : category === activeFilter);
      const queryOk = !query || haystack.includes(query);
      const show = categoryOk && queryOk;

      tile.hidden = !show;
      if (show) visible += 1;
    });

    emptyState.hidden = visible !== 0;
    clearButton.hidden = !query && activeFilter === 'all';

    if (query) {
      resultInfo.textContent = `找到 ${visible} 个应用`;
    } else if (activeFilter === 'all') {
      resultInfo.textContent = `共 ${visible} 个应用`;
    } else {
      resultInfo.textContent = `${FILTER_LABELS[activeFilter]} · ${visible} 个应用`;
    }
  }

  function resetFilters() {
    searchInput.value = '';
    setActiveFilter('all');
    applyFilters();
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      setActiveFilter(button.dataset.filter || 'all');
      applyFilters();
    });
  });

  searchInput.addEventListener('input', applyFilters);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (searchInput.value) {
      searchInput.value = '';
      applyFilters();
    } else {
      searchInput.blur();
    }
  });

  clearButton.addEventListener('click', () => {
    resetFilters();
    searchInput.focus();
  });

  emptyReset.addEventListener('click', () => {
    resetFilters();
    searchInput.focus();
  });

  quickButtons.forEach((button) => {
    button.addEventListener('click', () => {
      setActiveFilter('all');
      searchInput.value = button.dataset.quickSearch || '';
      applyFilters();
      if (appsSection) {
        appsSection.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
      if (appsTitle) appsTitle.focus({ preventScroll: true });
    });
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing =
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      searchInput.focus();
      searchInput.select();
      return;
    }

    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  // 顶栏快捷键提示：Mac 显示 ⌘ K，其他系统显示 Ctrl K
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  document.querySelectorAll('.search-kbd').forEach((hint) => {
    hint.textContent = isMac ? '⌘ K' : 'Ctrl K';
  });

  // 今天的日期：欢迎区日期卡片 + 日历图标
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const dayText = String(now.getDate()).padStart(2, '0');
  let weekday = '';
  try {
    weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(now);
  } catch {
    weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()];
  }

  const dateDay = document.getElementById('dateDay');
  const dateMonth = document.getElementById('dateMonth');
  const dateWeekday = document.getElementById('dateWeekday');
  if (dateDay) dateDay.textContent = dayText;
  if (dateMonth) dateMonth.textContent = `${year}年 ${month}月`;
  if (dateWeekday) dateWeekday.textContent = weekday;

  const englishMonths = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  document.querySelectorAll('.js-cal-month').forEach((element) => {
    element.textContent = englishMonths[now.getMonth()];
  });
  document.querySelectorAll('.js-cal-day').forEach((element) => {
    element.textContent = String(now.getDate());
  });

  // 顶栏中的参考日期
  document.querySelectorAll('.js-year').forEach((element) => {
    element.textContent = String(year);
  });

  // ---------- 我的工作台：固定 / 最近使用 / 账号概览 ----------
  const WB_PINS = 'g53-app-pins';
  const WB_RECENT = 'g53-app-recent';
  const DEFAULT_PINS = ['五三聊天室', '五三待办', '小 AI', '五三奖励', '班级互动'];
  const tileByName = new Map();
  tiles.forEach((tile) => {
    const nameEl = tile.querySelector('.app-name');
    if (nameEl) tileByName.set(nameEl.textContent.trim(), tile);
  });

  function readList(key, fallback) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      return Array.isArray(raw) ? raw.filter((item) => typeof item === 'string') : fallback;
    } catch {
      return fallback;
    }
  }

  function saveList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list.slice(0, 12))); } catch { /* ignore */ }
  }

  function addPinControls() {
    tiles.forEach((tile) => {
      const nameEl = tile.querySelector('.app-name');
      if (!nameEl) return;
      const name = nameEl.textContent.trim();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile-pin';
      btn.textContent = '☆';
      btn.title = '固定到工作台';
      btn.setAttribute('aria-label', `固定或取消固定 ${name}`);
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const pins = readList(WB_PINS, DEFAULT_PINS).filter((item) => tileByName.has(item));
        const idx = pins.indexOf(name);
        if (idx >= 0) pins.splice(idx, 1); else pins.unshift(name);
        saveList(WB_PINS, pins);
        renderWorkbenchChips();
      });
      tile.appendChild(btn);
      tile.addEventListener('click', () => {
        const recent = readList(WB_RECENT, []).filter((item) => item !== name);
        recent.unshift(name);
        saveList(WB_RECENT, recent.slice(0, 8));
      });
    });
  }

  function chipFor(name) {
    const tile = tileByName.get(name);
    if (!tile) return null;
    const chip = document.createElement('a');
    chip.className = 'workbench-chip';
    chip.href = tile.getAttribute('href') || '#';
    const icon = tile.querySelector('.app-icon');
    if (icon) {
      const clone = icon.cloneNode(true);
      clone.classList.add('workbench-chip-icon');
      clone.setAttribute('aria-hidden', 'true');
      chip.appendChild(clone);
    }
    const label = document.createElement('span');
    label.textContent = name;
    chip.appendChild(label);
    return chip;
  }

  function renderWorkbenchChips() {
    const pinnedBox = document.getElementById('pinnedApps');
    const recentBox = document.getElementById('recentApps');
    if (!pinnedBox || !recentBox) return;
    const pins = readList(WB_PINS, DEFAULT_PINS).filter((name) => tileByName.has(name));
    const recent = readList(WB_RECENT, []).filter((name) => tileByName.has(name));
    pinnedBox.replaceChildren();
    pins.forEach((name) => { const chip = chipFor(name); if (chip) pinnedBox.appendChild(chip); });
    if (!pins.length) {
      const empty = document.createElement('span');
      empty.className = 'workbench-empty';
      empty.textContent = '点应用卡片右上角的 ☆ 可以固定常用应用。';
      pinnedBox.appendChild(empty);
    }
    recentBox.replaceChildren();
    if (!recent.length) {
      const empty = document.createElement('span');
      empty.className = 'workbench-empty';
      empty.textContent = '还没有使用记录，点开一个应用试试。';
      recentBox.appendChild(empty);
    }
    recent.forEach((name) => { const chip = chipFor(name); if (chip) recentBox.appendChild(chip); });
    tiles.forEach((tile) => {
      const nameEl = tile.querySelector('.app-name');
      const btn = tile.querySelector('.tile-pin');
      if (!nameEl || !btn) return;
      const pinned = pins.includes(nameEl.textContent.trim());
      btn.textContent = pinned ? '★' : '☆';
      btn.classList.toggle('is-pinned', pinned);
      btn.title = pinned ? '已固定，点击取消' : '固定到工作台';
      btn.setAttribute('aria-pressed', String(pinned));
    });
  }

  async function loadWorkbench() {
    const section = document.getElementById('workbench');
    const statsBox = document.getElementById('workbenchStats');
    if (!section || !statsBox) return;
    let me = null;
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      me = await response.json();
    } catch {
      me = null;
    }
    if (!me || !me.authenticated) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    renderWorkbenchChips();
    const results = await Promise.allSettled([
      fetch('/api/todo/tasks', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/rewards/summary', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/ai/status', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ]);
    let todoOpen = null;
    let coins = me.vip ? me.vip.coins : null;
    let quota = null;
    const todoData = results[0].status === 'fulfilled' ? results[0].value : null;
    if (todoData && Array.isArray(todoData.tasks)) todoOpen = todoData.tasks.filter((task) => !task.completed).length;
    const rewardData = results[1].status === 'fulfilled' ? results[1].value : null;
    if (rewardData && typeof rewardData.coins === 'number') coins = rewardData.coins;
    const aiData = results[2].status === 'fulfilled' ? results[2].value : null;
    if (aiData && aiData.quota) quota = aiData.quota;
    const makeStat = (label, value, href) => {
      const link = document.createElement('a');
      link.className = 'workbench-stat';
      link.href = href;
      const strong = document.createElement('strong');
      strong.textContent = value;
      const span = document.createElement('span');
      span.textContent = label;
      link.append(strong, span);
      return link;
    };
    statsBox.replaceChildren();
    statsBox.append(makeStat('未完成待办', todoOpen === null ? '—' : `${todoOpen} 件`, '/todo'));
    statsBox.append(makeStat('五三币', coins === null ? '—' : `${coins}`, '/rewards'));
    statsBox.append(makeStat('今日小 AI 剩余', quota ? `${quota.remaining}/${quota.limit} 次` : '—', '/ai'));
    statsBox.append(makeStat('当前账号', me.name || '已登录', '/'));
  }

  addPinControls();
  renderWorkbenchChips();
  loadWorkbench();
  applyFilters();
})();
