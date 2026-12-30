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

  applyFilters();
})();
