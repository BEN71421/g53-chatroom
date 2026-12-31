// 53 公司 · 五三待办
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    todayLine: $('todayLine'),
    userChip: $('userChip'),
    userAvatar: $('userAvatar'),
    userName: $('userName'),
    loginLink: $('loginLink'),
    countStamp: $('countStamp'),
    openCount: $('openCount'),
    composeCard: $('composeCard'),
    addForm: $('addForm'),
    taskTitle: $('taskTitle'),
    taskDue: $('taskDue'),
    taskPriority: $('taskPriority'),
    taskRecurrence: $('taskRecurrence'),
    taskRemind: $('taskRemind'),
    taskNotes: $('taskNotes'),
    addError: $('addError'),
    addBtn: $('addBtn'),
    aiTaskText: $('aiTaskText'),
    aiParseBtn: $('aiParseBtn'),
    aiError: $('aiError'),
    aiSourceBadge: $('aiSourceBadge'),
    aiPreview: $('aiPreview'),
    aiPreviewList: $('aiPreviewList'),
    aiSelectAllBtn: $('aiSelectAllBtn'),
    aiAddBtn: $('aiAddBtn'),
    loadingState: $('loadingState'),
    signedOutState: $('signedOutState'),
    errorState: $('errorState'),
    errorText: $('errorText'),
    retryBtn: $('retryBtn'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyText: $('emptyText'),
    emptyAction: $('emptyAction'),
    taskList: $('taskList'),
    filters: $('filters'),
    editDialog: $('editDialog'),
    editForm: $('editForm'),
    editCloseBtn: $('editCloseBtn'),
    editTaskTitle: $('editTaskTitle'),
    editTaskDue: $('editTaskDue'),
    editTaskPriority: $('editTaskPriority'),
    editTaskRecurrence: $('editTaskRecurrence'),
    editTaskRemind: $('editTaskRemind'),
    editTaskNotes: $('editTaskNotes'),
    editError: $('editError'),
    editCancelBtn: $('editCancelBtn'),
    editSaveBtn: $('editSaveBtn'),
    dutyPanel: $('dutyPanel'),
    dutyWeek: $('dutyWeek'),
    dutyGrid: $('dutyGrid'),
    sharedPanel: $('sharedPanel'),
    sharedForm: $('sharedForm'),
    sharedTitle: $('sharedTitle'),
    sharedAssignee: $('sharedAssignee'),
    sharedDue: $('sharedDue'),
    sharedList: $('sharedList'),
    memberNames: $('memberNames'),
    calendarPanel: $('calendarPanel'),
    calPrev: $('calPrev'),
    calNext: $('calNext'),
    calLabel: $('calLabel'),
    calendarGrid: $('calendarGrid'),
    toast: $('toast'),
  };

  const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };
  const PRIORITY_LABEL = { high: '要紧', normal: '一般', low: '不急' };
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const DAY_MS = 24 * 60 * 60 * 1000;

  const state = {
    tasks: [],
    me: null,
    filter: 'open',
    ready: false,
    adding: false,
    editingId: null,
    savingEdit: false,
    busyIds: new Set(),
    aiTasks: [],
    aiParsing: false,
    aiAdding: false,
  };

  let toastTimer = null;
  let loadSequence = 0;
  let calendarCursor = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  let sharedTasks = [];
  let isAdminUser = false;

  function startOfLocalDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function localDayNumber(date) {
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
  }

  function parseDateOnly(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (
      !Number.isFinite(date.getTime()) ||
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function shortDate(date) {
    const today = new Date();
    const year = date.getFullYear() !== today.getFullYear() ? `${date.getFullYear()}年` : '';
    return `${year}${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function dueInfo(dueDate, completed) {
    const date = parseDateOnly(dueDate);
    if (!date) return { text: '没定日期', className: 'due-none' };
    const text = shortDate(date);
    if (completed) return { text, className: '' };
    const diff = localDayNumber(date) - localDayNumber(startOfLocalDay());
    if (diff < 0) return { text: `已过期 · ${text}`, className: 'due-overdue' };
    if (diff === 0) return { text: '今天', className: 'due-today' };
    if (diff === 1) return { text: '明天', className: 'due-soon' };
    return {
      text: `${text} 周${WEEKDAYS[date.getDay()]}`,
      className: diff <= 7 ? 'due-soon' : '',
    };
  }

  function completedText(value) {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const today = startOfLocalDay();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const day = startOfLocalDay(date);
    if (day.getTime() === today.getTime()) return '今天做完';
    if (day.getTime() === yesterday.getTime()) return '昨天做完';
    return `${shortDate(date)}做完`;
  }

  function normalizeTask(raw, fallback = {}) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const priority = ['low', 'normal', 'high'].includes(source.priority)
      ? source.priority
      : fallback.priority || 'normal';
    return {
      id: String(source.id ?? fallback.id ?? ''),
      title: String(source.title ?? fallback.title ?? ''),
      notes: String(source.notes ?? fallback.notes ?? ''),
      dueDate:
        source.dueDate === undefined || source.dueDate === null
          ? fallback.dueDate || ''
          : String(source.dueDate),
      priority,
      completed:
        typeof source.completed === 'boolean' ? source.completed : Boolean(fallback.completed),
      completedAt:
        source.completedAt === undefined ? fallback.completedAt ?? null : source.completedAt,
      recurrence: ['daily', 'weekly', 'monthly'].includes(source.recurrence)
        ? source.recurrence
        : (fallback.recurrence || ''),
      remindAt:
        source.remindAt === undefined ? (fallback.remindAt ?? null) : source.remindAt,
      createdAt: Number(source.createdAt ?? fallback.createdAt) || Date.now(),
      updatedAt: Number(source.updatedAt ?? fallback.updatedAt) || Date.now(),
    };
  }

  const RECURRENCE_LABEL = { daily: '每天', weekly: '每周', monthly: '每月' };

  function remindAtToInput(ms) {
    if (!ms) return '';
    const d = new Date(Number(ms));
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function inputToRemindAt(value) {
    if (!value) return null;
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : null;
  }

  function sortTasks() {
    state.tasks.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.completed) return (b.completedAt || 0) - (a.completedAt || 0);
      const aDue = a.dueDate || '9999-12-31';
      const bDue = b.dueDate || '9999-12-31';
      if (aDue !== bDue) return aDue.localeCompare(bDue);
      const rank = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
      if (rank !== 0) return rank;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function visibleTasks() {
    if (state.filter === 'done') return state.tasks.filter((task) => task.completed);
    if (state.filter === 'open') return state.tasks.filter((task) => !task.completed);
    return state.tasks;
  }

  async function api(path, options = {}) {
    const init = {
      method: options.method || 'GET',
      cache: 'no-store',
      headers: options.headers ? { ...options.headers } : {},
    };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    try {
      const response = await fetch(path, init);
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data };
    } catch {
      return {
        ok: false,
        status: 0,
        data: { error: '连不上服务器，请检查网络后再试。' },
      };
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2300);
  }

  function setFormError(element, message) {
    element.textContent = message || '';
    element.hidden = !message;
  }

  function setTodayLine() {
    const now = new Date();
    els.todayLine.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${WEEKDAYS[now.getDay()]}`;
  }

  function renderAccount() {
    const me = state.me || {};
    const name = String(me.name || '同学');
    els.userName.textContent = name;
    els.userChip.title = `当前登录：${name}`;
    els.userChip.setAttribute('aria-label', `当前登录：${name}`);
    els.userAvatar.textContent = '';
    if (me.avatar) {
      const img = document.createElement('img');
      img.src = me.avatar;
      img.alt = '';
      img.addEventListener('error', () => {
        els.userAvatar.textContent = [...name][0]?.toUpperCase() || '?';
      });
      els.userAvatar.appendChild(img);
    } else {
      els.userAvatar.textContent = [...name][0]?.toUpperCase() || '?';
    }
  }

  function applyAuthUI(loggedIn) {
    els.composeCard.hidden = !loggedIn;
    els.filters.hidden = !loggedIn;
    els.countStamp.hidden = !loggedIn;
    els.userChip.hidden = !loggedIn;
    els.loginLink.hidden = loggedIn;
    if (loggedIn) {
      renderAccount();
    } else {
      els.userName.textContent = '';
      els.userAvatar.textContent = '?';
      els.userChip.title = '';
    }
  }

  function showListState(mode) {
    els.loadingState.hidden = mode !== 'loading';
    els.signedOutState.hidden = mode !== 'signedOut';
    els.errorState.hidden = mode !== 'error';
    els.emptyState.hidden = mode !== 'empty';
    els.taskList.hidden = mode !== 'tasks';
  }

  function setFilter(filter) {
    if (!['open', 'all', 'done'].includes(filter)) return;
    state.filter = filter;
    document.querySelectorAll('.filter-btn').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
    render();
  }

  function updateCounts() {
    const total = state.tasks.length;
    const open = state.tasks.filter((task) => !task.completed).length;
    els.openCount.textContent = String(open);
    document.querySelectorAll('[data-count]').forEach((element) => {
      const key = element.dataset.count;
      element.textContent = String(key === 'open' ? open : key === 'done' ? total - open : total);
    });
  }

  function setEmptyMessage(total, open) {
    let title = '清单还是空的';
    let text = '在上面记一条，做完就划掉。';
    let actionLabel = '';
    let actionFilter = '';

    if (total > 0 && state.filter === 'open') {
      title = '没做完的事没有了';
      text = '都划掉了。想加点什么，就在上面写。';
      actionLabel = '看看做过的';
      actionFilter = 'done';
    } else if (total > 0 && state.filter === 'done') {
      title = '还没有做完了的事';
      text = '做完一条，就来这里打个勾。';
      if (open > 0) {
        actionLabel = '回到没做完的';
        actionFilter = 'open';
      }
    }

    els.emptyTitle.textContent = title;
    els.emptyText.textContent = text;
    els.emptyAction.hidden = !actionLabel;
    els.emptyAction.textContent = actionLabel;
    els.emptyAction.dataset.targetFilter = actionFilter;
  }

  function createTaskItem(task) {
    const item = document.createElement('li');
    item.className = `task-item priority-${task.priority}${task.completed ? ' is-done' : ''}`;
    item.dataset.id = task.id;

    const checkLabel = document.createElement('label');
    checkLabel.className = 'task-check';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.disabled = state.busyIds.has(task.id);
    checkbox.setAttribute(
      'aria-label',
      task.completed ? `把「${task.title}」放回没做完` : `把「${task.title}」标记为做完`,
    );
    checkbox.addEventListener('change', () => toggleTask(task.id, checkbox.checked));
    const mark = document.createElement('span');
    mark.className = 'check-mark';
    mark.setAttribute('aria-hidden', 'true');
    checkLabel.append(checkbox, mark);

    const body = document.createElement('div');
    body.className = 'task-body';

    const titleRow = document.createElement('div');
    titleRow.className = 'task-title-row';
    const title = document.createElement('h3');
    title.className = 'task-title';
    title.textContent = task.title;
    titleRow.appendChild(title);
    if (task.priority === 'high' || task.priority === 'low') {
      const badge = document.createElement('span');
      badge.className = `priority-badge ${task.priority}`;
      badge.textContent = PRIORITY_LABEL[task.priority];
      titleRow.appendChild(badge);
    }
    if (task.recurrence) {
      const badge = document.createElement('span');
      badge.className = 'priority-badge recurrence';
      badge.textContent = `🔁 ${RECURRENCE_LABEL[task.recurrence] || task.recurrence}`;
      titleRow.appendChild(badge);
    }
    body.appendChild(titleRow);

    if (task.notes) {
      const notes = document.createElement('p');
      notes.className = 'task-notes';
      notes.textContent = task.notes;
      body.appendChild(notes);
    }

    const meta = document.createElement('div');
    meta.className = 'task-meta';
    const due = dueInfo(task.dueDate, task.completed);
    const dueChip = document.createElement('span');
    dueChip.className = `due-chip${due.className ? ` ${due.className}` : ''}`;
    dueChip.textContent = due.text;
    meta.appendChild(dueChip);
    if (task.remindAt && !task.completed) {
      const remindChip = document.createElement('span');
      remindChip.className = 'due-chip remind-chip';
      const rd = new Date(Number(task.remindAt));
      remindChip.textContent = Number.isNaN(rd.getTime())
        ? '⏰ 有提醒'
        : `⏰ ${rd.getMonth() + 1}月${rd.getDate()}日 ${String(rd.getHours()).padStart(2, '0')}:${String(rd.getMinutes()).padStart(2, '0')}`;
      meta.appendChild(remindChip);
    }

    const doneText = task.completed ? completedText(task.completedAt) : '';
    if (doneText) {
      const doneChip = document.createElement('span');
      doneChip.className = 'done-chip';
      doneChip.textContent = doneText;
      meta.appendChild(doneChip);
    }
    body.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'task-action edit';
    editBtn.textContent = '修改';
    editBtn.setAttribute('aria-label', `修改「${task.title}」`);
    editBtn.disabled = state.busyIds.has(task.id);
    editBtn.addEventListener('click', () => openEditDialog(task.id));
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'task-action delete';
    deleteBtn.textContent = '删除';
    deleteBtn.setAttribute('aria-label', `删除「${task.title}」`);
    deleteBtn.disabled = state.busyIds.has(task.id);
    deleteBtn.addEventListener('click', () => deleteTask(task.id));
    actions.append(editBtn, deleteBtn);

    item.append(checkLabel, body, actions);
    return item;
  }

  function render() {
    if (!state.ready) return;
    const active = document.activeElement;
    const activeItem = active && active.closest ? active.closest('.task-item') : null;
    const focusKey = activeItem && activeItem.dataset.id && els.taskList.contains(activeItem)
      ? {
          id: activeItem.dataset.id,
          kind: active.matches('input[type="checkbox"]')
            ? 'check'
            : active.classList.contains('delete')
              ? 'delete'
              : active.classList.contains('edit')
                ? 'edit'
                : '',
        }
      : null;
    updateCounts();
    renderCalendar();
    document.querySelectorAll('.filter-btn').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
    });

    const total = state.tasks.length;
    const open = state.tasks.filter((task) => !task.completed).length;
    const tasks = visibleTasks();

    if (tasks.length === 0) {
      setEmptyMessage(total, open);
      showListState('empty');
      return;
    }

    els.taskList.innerHTML = '';
    const fragment = document.createDocumentFragment();
    tasks.forEach((task) => fragment.appendChild(createTaskItem(task)));
    els.taskList.appendChild(fragment);
    showListState('tasks');
    if (focusKey && focusKey.kind) {
      const item = [...els.taskList.children].find((node) => node.dataset.id === focusKey.id);
      const selector = focusKey.kind === 'check'
        ? 'input[type="checkbox"]'
        : focusKey.kind === 'delete'
          ? '.task-action.delete'
          : '.task-action.edit';
      const target = item ? item.querySelector(selector) : null;
      if (target && !target.disabled) {
        target.focus({ preventScroll: true });
      } else {
        const fallback = els.taskList.querySelector('input[type="checkbox"]')
          || document.querySelector('.filter-btn[aria-pressed="true"]')
          || els.taskTitle;
        if (fallback) fallback.focus({ preventScroll: true });
      }
    }
  }

  function signedOut() {
    state.tasks = [];
    state.me = null;
    state.ready = false;
    state.filter = 'open';
    state.busyIds.clear();
    state.savingEdit = false;
    state.editingId = null;
    state.aiTasks = [];
    state.aiParsing = false;
    state.aiAdding = false;
    renderAiPreview();
    if (els.aiSourceBadge) els.aiSourceBadge.textContent = '智能模式';
    els.aiAddBtn.disabled = false;
    els.aiAddBtn.textContent = '添加选中的待办';
    if (els.aiParseBtn) {
      els.aiParseBtn.disabled = false;
      els.aiParseBtn.textContent = 'AI 自动整理';
    }
    applyAuthUI(false);
    showListState('signedOut');
  }

  function sessionExpired() {
    if (els.editDialog.open) {
      state.savingEdit = false;
      els.editDialog.close();
    }
    signedOut();
    showToast('登录过期了，重新登录后再记。');
  }

  async function loadTasks() {
    const sequence = ++loadSequence;
    state.ready = false;
    state.busyIds.clear();
    els.userChip.hidden = true;
    els.loginLink.hidden = true;
    els.composeCard.hidden = true;
    els.filters.hidden = true;
    els.countStamp.hidden = true;
    showListState('loading');
    els.loadingState.textContent = '正在打开清单…';

    const [meResult, todoResult] = await Promise.all([api('/api/auth/me'), api('/api/todo/tasks')]);
    if (sequence !== loadSequence) return;

    if (todoResult.status === 401) {
      signedOut();
      return;
    }
    if (!todoResult.ok || !Array.isArray(todoResult.data.tasks)) {
      state.me = null;
      state.ready = false;
      applyAuthUI(false);
      els.errorText.textContent = todoResult.data.error || '清单没打开，可能是网络不太稳。';
      showListState('error');
      return;
    }

    state.me =
      meResult.ok && meResult.data && meResult.data.authenticated
        ? meResult.data
        : { name: '同学', avatar: '' };
    state.tasks = todoResult.data.tasks
      .map((item) => normalizeTask(item))
      .filter((item) => item.id);
    sortTasks();
    state.ready = true;
    applyAuthUI(true);
    render();
    loadExtras();
  }

  function setAddBusy(busy) {
    els.addBtn.disabled = busy;
    els.addBtn.textContent = busy ? '正在记…' : '记下来';
  }

  async function addTask(event) {
    event.preventDefault();
    if (state.adding) return;
    const title = els.taskTitle.value.replace(/\s+/g, ' ').trim();
    if (!title) {
      setFormError(els.addError, '先写一下要做什么。');
      els.taskTitle.focus();
      return;
    }

    setFormError(els.addError, '');
    state.adding = true;
    setAddBusy(true);
    const result = await api('/api/todo/tasks', {
      method: 'POST',
      body: {
        title,
        notes: els.taskNotes.value.trim(),
        dueDate: els.taskDue.value,
        priority: els.taskPriority.value,
        recurrence: els.taskRecurrence ? els.taskRecurrence.value : '',
        remindAt: els.taskRemind ? inputToRemindAt(els.taskRemind.value) : null,
      },
    });
    state.adding = false;
    setAddBusy(false);

    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (!result.ok || !result.data.task) {
      setFormError(els.addError, result.data.error || '没有记上，再试一次。');
      return;
    }

    state.tasks.push(normalizeTask(result.data.task));
    sortTasks();
    if (state.filter === 'done') state.filter = 'open';
    els.addForm.reset();
    els.taskPriority.value = 'normal';
    render();
    showToast('记下来了。');
    els.taskTitle.focus();
  }

  async function toggleTask(id, completed) {
    if (state.busyIds.has(id)) return;
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    const before = { ...task };
    state.busyIds.add(id);
    task.completed = completed;
    task.completedAt = completed ? Date.now() : null;
    render();

    const result = await api(`/api/todo/tasks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { completed },
    });
    state.busyIds.delete(id);

    if (result.status === 401) {
      sessionExpired();
      return;
    }
    const latest = state.tasks.find((item) => item.id === id);
    if (!latest) return;
    if (!result.ok || !result.data.task) {
      latest.completed = before.completed;
      latest.completedAt = before.completedAt;
      latest.updatedAt = before.updatedAt;
      render();
      showToast(result.data.error || '没改成，再试一次。');
      return;
    }

    Object.assign(latest, normalizeTask(result.data.task, latest));
    if (result.data.nextTask) {
      const next = normalizeTask(result.data.nextTask);
      if (next.id && !state.tasks.some((item) => item.id === next.id)) state.tasks.push(next);
      sortTasks();
      render();
      showToast(`做完了；已自动生成下一次：${next.dueDate || '未定日期'}`);
      return;
    }
    sortTasks();
    render();
    showToast(completed ? '做完了，划掉一条。' : '放回清单了。');
  }

  function setEditBusy(busy) {
    els.editSaveBtn.disabled = busy;
    els.editSaveBtn.textContent = busy ? '正在保存…' : '保存修改';
    els.editCancelBtn.disabled = busy;
    els.editCloseBtn.disabled = busy;
    els.editTaskTitle.disabled = busy;
    els.editTaskDue.disabled = busy;
    els.editTaskPriority.disabled = busy;
    if (els.editTaskRecurrence) els.editTaskRecurrence.disabled = busy;
    if (els.editTaskRemind) els.editTaskRemind.disabled = busy;
    els.editTaskNotes.disabled = busy;
  }

  function openEditDialog(id) {
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    state.editingId = id;
    els.editTaskTitle.value = task.title;
    els.editTaskNotes.value = task.notes;
    els.editTaskDue.value = task.dueDate || '';
    els.editTaskPriority.value = task.priority;
    if (els.editTaskRecurrence) els.editTaskRecurrence.value = task.recurrence || '';
    if (els.editTaskRemind) els.editTaskRemind.value = remindAtToInput(task.remindAt);
    setFormError(els.editError, '');
    setEditBusy(false);
    if (typeof els.editDialog.showModal === 'function') {
      els.editDialog.showModal();
    } else {
      els.editDialog.setAttribute('open', '');
    }
    setTimeout(() => {
      els.editTaskTitle.focus();
      els.editTaskTitle.select();
    }, 0);
  }

  function closeEditDialog(force = false) {
    if (state.savingEdit && !force) return;
    if (typeof els.editDialog.close === 'function' && els.editDialog.open) {
      els.editDialog.close();
    } else {
      els.editDialog.removeAttribute('open');
    }
    state.editingId = null;
    setFormError(els.editError, '');
  }

  async function saveEdit(event) {
    event.preventDefault();
    if (state.savingEdit || !state.editingId) return;
    const title = els.editTaskTitle.value.replace(/\s+/g, ' ').trim();
    if (!title) {
      setFormError(els.editError, '待办名称不能空着。');
      els.editTaskTitle.focus();
      return;
    }

    const id = state.editingId;
    state.savingEdit = true;
    setFormError(els.editError, '');
    setEditBusy(true);
    const result = await api(`/api/todo/tasks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: {
        title,
        notes: els.editTaskNotes.value.trim(),
        dueDate: els.editTaskDue.value,
        priority: els.editTaskPriority.value,
        recurrence: els.editTaskRecurrence ? els.editTaskRecurrence.value : '',
        remindAt: els.editTaskRemind ? inputToRemindAt(els.editTaskRemind.value) : null,
      },
    });

    if (result.status === 401) {
      state.savingEdit = false;
      closeEditDialog(true);
      sessionExpired();
      return;
    }
    if (!result.ok || !result.data.task) {
      state.savingEdit = false;
      setEditBusy(false);
      setFormError(els.editError, result.data.error || '没保存上，再试一次。');
      return;
    }

    const index = state.tasks.findIndex((item) => item.id === id);
    if (index >= 0) {
      state.tasks[index] = normalizeTask(result.data.task, state.tasks[index]);
      sortTasks();
    }
    state.savingEdit = false;
    closeEditDialog(true);
    render();
    showToast('改好了。');
  }

  async function deleteTask(id) {
    if (state.busyIds.has(id)) return;
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    if (!window.confirm(`把“${task.title}”删掉？删掉就找不回来了。`)) return;

    state.busyIds.add(id);
    const result = await api(`/api/todo/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    state.busyIds.delete(id);
    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (!result.ok) {
      showToast(result.data.error || '没删成，再试一次。');
      return;
    }
    state.tasks = state.tasks.filter((item) => item.id !== id);
    render();
    showToast('删掉了。');
  }

  function normalizeAiTask(raw, index) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const dueDate = parseDateOnly(source.dueDate) ? String(source.dueDate) : '';
    return {
      id: `ai-${index}-${Date.now()}`,
      title: String(source.title || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      notes: String(source.notes || '').replace(/\r\n/g, '\n').trim().slice(0, 1000),
      dueDate,
      priority: ['high', 'normal', 'low'].includes(source.priority) ? source.priority : 'normal',
      selected: true,
    };
  }

  function renderAiPreview() {
    if (!els.aiPreview || !els.aiPreviewList) return;
    els.aiPreview.hidden = state.aiTasks.length === 0;
    els.aiPreviewList.innerHTML = '';
    if (els.aiSelectAllBtn) {
      const allSelected = state.aiTasks.length > 0 && state.aiTasks.every((task) => task.selected);
      els.aiSelectAllBtn.textContent = allSelected ? '取消全选' : '全选';
      els.aiSelectAllBtn.disabled = state.aiTasks.length === 0;
    }
    for (const task of state.aiTasks) {
      const li = document.createElement('li');
      li.className = 'ai-preview-item';
      li.dataset.aiId = task.id;

      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = task.selected;
      check.setAttribute('aria-label', `选择「${task.title}」`);
      check.addEventListener('change', () => {
        task.selected = check.checked;
        const allSelected = state.aiTasks.length > 0 && state.aiTasks.every((item) => item.selected);
        if (els.aiSelectAllBtn) els.aiSelectAllBtn.textContent = allSelected ? '取消全选' : '全选';
      });

      const copy = document.createElement('div');
      copy.className = 'ai-preview-copy';
      const title = document.createElement('strong');
      title.textContent = task.title;
      copy.appendChild(title);

      const meta = document.createElement('span');
      const due = task.dueDate ? dueInfo(task.dueDate, false).text : '没定日期';
      const priority = PRIORITY_LABEL[task.priority] || '一般';
      meta.textContent = `${due} · ${priority}`;
      copy.appendChild(meta);

      if (task.notes) {
        const notes = document.createElement('p');
        notes.textContent = task.notes;
        copy.appendChild(notes);
      }

      li.append(check, copy);
      els.aiPreviewList.appendChild(li);
    }
  }

  async function parseAiTasks() {
    if (state.aiParsing) return;
    const text = els.aiTaskText.value.replace(/\r\n/g, '\n').trim();
    if (!text) {
      setFormError(els.aiError, '先写一下什么时候要做什么。');
      els.aiTaskText.focus();
      return;
    }
    setFormError(els.aiError, '');
    state.aiParsing = true;
    els.aiParseBtn.disabled = true;
    els.aiParseBtn.textContent = '正在整理…';
    els.aiSourceBadge.textContent = '智能处理中';
    try {
      const result = await api('/api/todo/parse', {
        method: 'POST',
        body: { text },
      });
      if (result.status === 401) {
        sessionExpired();
        return;
      }
      if (!result.ok || !Array.isArray(result.data.tasks)) {
        throw new Error(result.data.error || 'AI 没有整理出来，再试一次。');
      }
      state.aiTasks = result.data.tasks
        .map(normalizeAiTask)
        .filter((task) => task.title);
      els.aiSourceBadge.textContent = result.data.source === 'ai' ? 'AI 已整理' : '智能本地整理';
      renderAiPreview();
      if (!state.aiTasks.length) {
        setFormError(els.aiError, '没有拆出待办，请把事情说得再具体一点。');
      } else {
        showToast(`整理出了 ${state.aiTasks.length} 条待办。`);
      }
    } catch (error) {
      if (els.aiSourceBadge.textContent === '智能处理中') els.aiSourceBadge.textContent = '智能模式';
      setFormError(els.aiError, error.message || '整理失败，请再试一次。');
    } finally {
      state.aiParsing = false;
      els.aiParseBtn.disabled = false;
      els.aiParseBtn.textContent = 'AI 自动整理';
      if (els.aiSourceBadge.textContent === '智能处理中') els.aiSourceBadge.textContent = '智能模式';
    }
  }

  function selectAllAiTasks() {
    const selectedCount = state.aiTasks.filter((task) => task.selected).length;
    const next = selectedCount !== state.aiTasks.length;
    for (const task of state.aiTasks) task.selected = next;
    renderAiPreview();
  }

  async function addSelectedAiTasks() {
    if (state.aiAdding) return;
    const selected = state.aiTasks.filter((task) => task.selected);
    if (!selected.length) {
      setFormError(els.aiError, '先选择至少一条待办。');
      return;
    }
    setFormError(els.aiError, '');
    state.aiAdding = true;
    els.aiAddBtn.disabled = true;
    els.aiAddBtn.textContent = '正在添加…';
    let added = 0;
    const failedTasks = [];
    for (const task of selected) {
      const result = await api('/api/todo/tasks', {
        method: 'POST',
        body: {
          title: task.title,
          notes: task.notes,
          dueDate: task.dueDate,
          priority: task.priority,
        },
      });
      if (result.status === 401) {
        state.aiAdding = false;
        els.aiAddBtn.disabled = false;
        els.aiAddBtn.textContent = '添加选中的待办';
        sessionExpired();
        return;
      }
      if (result.ok && result.data.task) {
        added += 1;
      } else {
        failedTasks.push(task);
      }
    }
    if (state.filter === 'done') state.filter = 'open';
    await loadTasks();
    state.aiAdding = false;
    els.aiAddBtn.disabled = false;
    els.aiAddBtn.textContent = '添加选中的待办';
    state.aiTasks = failedTasks;
    const failed = failedTasks.length;
    if (failed === 0) {
      els.aiTaskText.value = '';
      els.aiSourceBadge.textContent = '智能模式';
    }
    renderAiPreview();
    if (added > 0 && failed === 0) {
      showToast(`已添加 ${added} 条待办。`);
    } else if (added > 0) {
      showToast(`已添加 ${added} 条，${failed} 条没有添加成功，可以再试一次。`);
      setFormError(els.aiError, `还有 ${failed} 条没有添加成功，已保留在预览里，可以再点一次添加。`);
    } else {
      showToast('没有添加成功，再试一次。');
      setFormError(els.aiError, '没有添加成功，请检查登录状态或网络后再试。');
    }
  }

  // ---------- 班级共享任务 / 值日表 / 日历 ----------
  function mkEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function localDateString(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  async function loadExtras() {
    try {
      const hint = await api('/api/class/admin-hint');
      isAdminUser = Boolean(hint.ok && hint.data && hint.data.admin);
    } catch {
      isAdminUser = false;
    }
    if (isAdminUser) loadMembersForShared();
    loadShared();
    loadDuty();
  }

  async function loadMembersForShared() {
    try {
      const result = await api('/api/members');
      if (!result.ok || !result.data || !Array.isArray(result.data.members)) return;
      if (els.memberNames) {
        els.memberNames.replaceChildren();
        for (const member of result.data.members) {
          const option = document.createElement('option');
          option.value = member.name;
          els.memberNames.appendChild(option);
        }
      }
    } catch { /* 忽略 */ }
  }

  async function loadShared() {
    const result = await api('/api/todo/shared');
    if (!result.ok || !result.data || !Array.isArray(result.data.tasks)) return;
    sharedTasks = result.data.tasks;
    renderShared();
  }

  function renderShared() {
    if (!els.sharedPanel) return;
    els.sharedPanel.hidden = false;
    if (els.sharedForm) els.sharedForm.hidden = !isAdminUser;
    els.sharedList.replaceChildren();
    if (!sharedTasks.length) {
      els.sharedList.append(mkEl('li', 'shared-empty', isAdminUser ? '还没有班级任务，可以安排值日或班级事务。' : '目前没有班级共享任务。'));
      return;
    }
    for (const task of sharedTasks) {
      const li = mkEl('li', 'shared-item' + (task.completed ? ' is-done' : ''));
      const main = mkEl('div', 'shared-main');
      main.append(mkEl('strong', '', task.title));
      const metaParts = [];
      if (task.assignee) metaParts.push(`指派给 ${task.assignee}`);
      if (task.dueDate) metaParts.push(`截止 ${task.dueDate}`);
      metaParts.push(task.completed ? '已完成' : '未完成');
      if (task.createdBy) metaParts.push(`由 ${task.createdBy} 发布`);
      main.append(mkEl('span', '', metaParts.join(' · ')));
      li.append(main);
      const actions = mkEl('div', 'shared-actions');
      const mine = task.assignee && state.me && task.assignee === state.me.name;
      if (!task.completed && (isAdminUser || mine)) {
        const doneBtn = mkEl('button', 'task-action edit', '完成');
        doneBtn.type = 'button';
        doneBtn.addEventListener('click', async () => {
          doneBtn.disabled = true;
          const r = await api(`/api/todo/shared/${encodeURIComponent(task.id)}/done`, { method: 'POST', body: { done: true } });
          if (r.ok) { showToast('已完成班级任务。'); loadShared(); } else { doneBtn.disabled = false; showToast(r.data.error || '操作失败'); }
        });
        actions.append(doneBtn);
      }
      if (isAdminUser) {
        const delBtn = mkEl('button', 'task-action delete', '删除');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`删除班级任务「${task.title}」？`)) return;
          const r = await api(`/api/todo/shared/${encodeURIComponent(task.id)}`, { method: 'DELETE' });
          if (r.ok) { showToast('已删除。'); loadShared(); } else { showToast(r.data.error || '删除失败'); }
        });
        actions.append(delBtn);
      }
      if (actions.childElementCount) li.append(actions);
      els.sharedList.append(li);
    }
  }

  async function loadDuty() {
    const result = await api('/api/todo/duty');
    if (!result.ok || !result.data || !Array.isArray(result.data.days)) return;
    if (!els.dutyPanel) return;
    els.dutyPanel.hidden = false;
    els.dutyWeek.textContent = `本周（${result.data.weekStart || ''} 起）`;
    els.dutyGrid.replaceChildren();
    for (const day of result.data.days) {
      const card = mkEl('div', 'duty-day' + (day.isToday ? ' is-today' : ''));
      const head = mkEl('div', 'duty-day-head');
      head.append(mkEl('strong', '', day.weekday || ''), mkEl('span', '', String(day.date || '').slice(5)));
      card.append(head, mkEl('div', 'duty-members', (day.members || []).join('、') || '—'));
      els.dutyGrid.append(card);
    }
  }

  function renderCalendar() {
    if (!els.calendarPanel || !els.calendarGrid) return;
    els.calendarPanel.hidden = false;
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    els.calLabel.textContent = `${year} 年 ${month + 1} 月`;
    els.calendarGrid.replaceChildren();
    for (const w of ['一', '二', '三', '四', '五', '六', '日']) {
      els.calendarGrid.append(mkEl('div', 'cal-weekday', `周${w}`));
    }
    const first = new Date(year, month, 1);
    const startDow = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((startDow + daysInMonth) / 7) * 7;
    const byDate = new Map();
    for (const task of state.tasks) {
      if (!task.dueDate) continue;
      if (!byDate.has(task.dueDate)) byDate.set(task.dueDate, []);
      byDate.get(task.dueDate).push(task);
    }
    const todayStr = localDateString(new Date());
    for (let i = 0; i < cellCount; i += 1) {
      const dayNum = i - startDow + 1;
      const cell = mkEl('div', 'cal-cell');
      if (dayNum < 1 || dayNum > daysInMonth) {
        cell.classList.add('is-blank');
        els.calendarGrid.append(cell);
        continue;
      }
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      if (ds === todayStr) cell.classList.add('is-today');
      cell.append(mkEl('span', 'cal-daynum', dayNum));
      const list = byDate.get(ds) || [];
      if (list.length) cell.classList.add('has-tasks');
      for (const task of list.slice(0, 3)) {
        cell.append(mkEl('span', 'cal-task' + (task.completed ? ' is-done' : ''), task.title));
      }
      if (list.length > 3) cell.append(mkEl('span', 'cal-more', `+${list.length - 3}`));
      els.calendarGrid.append(cell);
    }
  }

  function bindEvents() {
    els.addForm.addEventListener('submit', addTask);
    els.addForm.addEventListener('input', () => {
      if (!els.addError.hidden) setFormError(els.addError, '');
    });
    els.aiParseBtn.addEventListener('click', parseAiTasks);
    els.aiTaskText.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        parseAiTasks();
      }
    });
    els.aiTaskText.addEventListener('input', () => {
      if (!els.aiError.hidden) setFormError(els.aiError, '');
    });
    els.aiSelectAllBtn.addEventListener('click', selectAllAiTasks);
    els.aiAddBtn.addEventListener('click', addSelectedAiTasks);

    els.filters.addEventListener('click', (event) => {
      const button = event.target.closest('.filter-btn');
      if (button) setFilter(button.dataset.filter);
    });

    els.emptyAction.addEventListener('click', () => {
      const target = els.emptyAction.dataset.targetFilter;
      if (target) setFilter(target);
    });

    els.retryBtn.addEventListener('click', loadTasks);
    els.editForm.addEventListener('submit', saveEdit);
    els.editCancelBtn.addEventListener('click', () => closeEditDialog());
    els.editCloseBtn.addEventListener('click', () => closeEditDialog());
    els.editDialog.addEventListener('cancel', (event) => {
      if (state.savingEdit) event.preventDefault();
    });
    els.editDialog.addEventListener('close', () => {
      state.editingId = null;
      state.savingEdit = false;
      setEditBusy(false);
      setFormError(els.editError, '');
    });
    els.editDialog.addEventListener('click', (event) => {
      if (event.target === els.editDialog) closeEditDialog();
    });

    els.calPrev?.addEventListener('click', () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
      renderCalendar();
    });
    els.calNext?.addEventListener('click', () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
      renderCalendar();
    });
    els.sharedForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const title = (els.sharedTitle.value || '').trim();
      if (!title) {
        showToast('先写一下任务名称。');
        els.sharedTitle.focus();
        return;
      }
      const result = await api('/api/todo/shared', {
        method: 'POST',
        body: {
          title,
          assignee: (els.sharedAssignee.value || '').trim(),
          dueDate: els.sharedDue.value || '',
        },
      });
      if (!result.ok) {
        showToast(result.data.error || '发布失败');
        return;
      }
      els.sharedForm.reset();
      showToast('班级任务已发布。');
      loadShared();
    });
  }

  function init() {
    setTodayLine();
    bindEvents();
    loadTasks();
  }

  init();
})();
