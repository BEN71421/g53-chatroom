// 小 AI · 前端交互（零依赖）
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    topRoleChip: $('topRoleChip'),
    topRoleText: $('topRoleText'),
    openSettingsBtn: $('openSettingsBtn'),
    headerLoginLink: $('headerLoginLink'),
    signedOutView: $('signedOutView'),
    aiApp: $('aiApp'),
    aiSidebar: $('aiSidebar'),
    sidebarCloseBtn: $('sidebarCloseBtn'),
    sidebarScrim: $('sidebarScrim'),
    sidebarOpenBtn: $('sidebarOpenBtn'),
    newChatBtn: $('newChatBtn'),
    conversationList: $('conversationList'),
    convEmpty: $('convEmpty'),
    providerCard: $('providerCard'),
    providerDot: $('providerDot'),
    providerName: $('providerName'),
    providerDesc: $('providerDesc'),
    sidebarSettingsBtn: $('sidebarSettingsBtn'),
    chatHeading: $('chatHeading'),
    chatSubheading: $('chatSubheading'),
    modeBadge: $('modeBadge'),
    refreshStatusBtn: $('refreshStatusBtn'),
    configBanner: $('configBanner'),
    configBannerText: $('configBannerText'),
    configBannerBtn: $('configBannerBtn'),
    chatScroll: $('chatScroll'),
    welcomePanel: $('welcomePanel'),
    welcomeLede: $('welcomeLede'),
    capabilityChatIcon: $('capabilityChatIcon'),
    capabilityChatTitle: $('capabilityChatTitle'),
    capabilityChatDesc: $('capabilityChatDesc'),
    capabilitySecondIcon: $('capabilitySecondIcon'),
    capabilitySecondTitle: $('capabilitySecondTitle'),
    capabilitySecondDesc: $('capabilitySecondDesc'),
    capabilityThirdIcon: $('capabilityThirdIcon'),
    capabilityThirdTitle: $('capabilityThirdTitle'),
    capabilityThirdDesc: $('capabilityThirdDesc'),
    suggestionGrid: $('suggestionGrid'),
    messageList: $('messageList'),
    streamBubble: $('streamBubble'),
    streamText: $('streamText'),
    thinkingCard: $('thinkingCard'),
    thinkingText: $('thinkingText'),
    promptInput: $('promptInput'),
    composerBox: $('composerBox'),
    composerTip: $('composerTip'),
    sendBtn: $('sendBtn'),
    settingsDialog: $('settingsDialog'),
    closeSettingsBtn: $('closeSettingsBtn'),
    settingsTabs: $('settingsTabs'),
    tabProvider: $('tabProvider'),
    tabDeploy: $('tabDeploy'),
    tabPersonal: $('tabPersonal'),
    settingsReadonlyNote: $('settingsReadonlyNote'),
    settingsReadonlySummary: $('settingsReadonlySummary'),
    panelProvider: $('panelProvider'),
    panelDeploy: $('panelDeploy'),
    panelPersonal: $('panelPersonal'),
    prefAllowPublic: $('prefAllowPublic'),
    memoryList: $('memoryList'),
    memoryInput: $('memoryInput'),
    addMemoryBtn: $('addMemoryBtn'),
    refreshMemoryBtn: $('refreshMemoryBtn'),
    clearMemoriesBtn: $('clearMemoriesBtn'),
    personalMsg: $('personalMsg'),
    personalQuota: $('personalQuota'),
    clearAiDataBtn: $('clearAiDataBtn'),
    backupList: $('backupList'),
    backupPreset: $('backupPreset'),
    backupModel: $('backupModel'),
    backupBaseUrl: $('backupBaseUrl'),
    backupKey: $('backupKey'),
    addBackupBtn: $('addBackupBtn'),
    poolStatus: $('poolStatus'),
    presetCards: $('presetCards'),
    providerSelect: $('providerSelect'),
    presetHint: $('presetHint'),
    presetDocs: $('presetDocs'),
    providerBaseUrl: $('providerBaseUrl'),
    providerModel: $('providerModel'),
    providerApiKey: $('providerApiKey'),
    providerKeyBadge: $('providerKeyBadge'),
    toggleProviderKeyBtn: $('toggleProviderKeyBtn'),
    providerKeyHelp: $('providerKeyHelp'),
    clearProviderKeyRow: $('clearProviderKeyRow'),
    clearProviderKey: $('clearProviderKey'),
    providerToolMode: $('providerToolMode'),
    testProviderBtn: $('testProviderBtn'),
    saveProviderBtn: $('saveProviderBtn'),
    providerMsg: $('providerMsg'),
    deployGithubRepo: $('deployGithubRepo'),
    deployGithubBranch: $('deployGithubBranch'),
    deployGithubToken: $('deployGithubToken'),
    deployGithubTokenBadge: $('deployGithubTokenBadge'),
    toggleGithubTokenBtn: $('toggleGithubTokenBtn'),
    clearGithubTokenRow: $('clearGithubTokenRow'),
    clearGithubToken: $('clearGithubToken'),
    deployRailwayTokenType: $('deployRailwayTokenType'),
    deployRailwayToken: $('deployRailwayToken'),
    deployRailwayTokenBadge: $('deployRailwayTokenBadge'),
    toggleRailwayTokenBtn: $('toggleRailwayTokenBtn'),
    clearRailwayTokenRow: $('clearRailwayTokenRow'),
    clearRailwayToken: $('clearRailwayToken'),
    deployRailwayProjectId: $('deployRailwayProjectId'),
    deployRailwayEnvironmentId: $('deployRailwayEnvironmentId'),
    deployRailwayServiceId: $('deployRailwayServiceId'),
    deployIdHelp: $('deployIdHelp'),
    refreshDeployBtn: $('refreshDeployBtn'),
    saveDeployBtn: $('saveDeployBtn'),
    deployMsg: $('deployMsg'),
    deployStatusBox: $('deployStatusBox'),
    toast: $('toast'),
  };

  const ACTIVE_CONVERSATION_KEY = 'g53-ai-active-conversation';
  const state = {
    status: null,
    config: null,
    conversations: [],
    conversationId: null,
    messages: [],
    sending: false,
    currentPresetId: 'deepseek',
    activeTab: 'provider',
    streamText: '',
    backups: [],
  };
  let toastTimer = null;

  // ---------- 基础小工具 ----------
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function toast(message) {
    if (!message) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  async function api(url, options = {}) {
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    if (options.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(url, { cache: 'no-store', ...options, headers });
    } catch {
      throw new Error('连不上服务器，请检查网络后再试。');
    }
    const contentType = response.headers.get('content-type') || '';
    let data = {};
    if (contentType.includes('json')) data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `请求失败（${response.status}）`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function formatClock(timestamp) {
    const date = new Date(timestamp);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  function formatRelative(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    if (sameDay) return `今天 ${formatClock(timestamp)}`;
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return `昨天 ${formatClock(timestamp)}`;
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    try {
      return date.toLocaleString('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      return date.toLocaleString('zh-CN');
    }
  }

  function persistActiveConversation() {
    try {
      if (state.conversationId) localStorage.setItem(ACTIVE_CONVERSATION_KEY, state.conversationId);
      else localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
    } catch {
      // 忽略隐私模式下的存储错误
    }
  }

  function readStoredConversation() {
    try {
      return localStorage.getItem(ACTIVE_CONVERSATION_KEY) || '';
    } catch {
      return '';
    }
  }

  // ---------- 安全 Markdown 渲染 ----------
  function inlineMarkdown(escapedText) {
    let out = escapedText;
    out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label, url) => (
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
    ));
    return out;
  }

  function renderMarkdown(source) {
    const raw = String(source ?? '').replace(/\r\n?/g, '\n');
    const codeBlocks = [];
    const withPlaceholders = raw.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (match, langRaw, codeRaw) => {
      const lang = escapeHtml(String(langRaw || '').trim().split(/\s+/)[0] || 'code');
      const code = escapeHtml(String(codeRaw).replace(/\n$/, ''));
      const index = codeBlocks.length;
      codeBlocks.push(
        `<div class="md-code"><div class="md-code-head"><span>${lang}</span><button class="md-copy" type="button">复制</button></div><pre><code>${code}</code></pre></div>`,
      );
      return `\n\u0001C${index}\u0001\n`;
    });
    const lines = escapeHtml(withPlaceholders).split('\n');
    const html = [];
    let paragraph = [];
    let listType = '';

    const flushParagraph = () => {
      if (!paragraph.length) return;
      html.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`);
      paragraph = [];
    };
    const closeList = () => {
      if (!listType) return;
      html.push(`</${listType}>`);
      listType = '';
    };

    for (const line of lines) {
      const trimmed = line.trim();
      const placeholder = /^\u0001C(\d+)\u0001$/.exec(trimmed);
      if (placeholder) {
        flushParagraph();
        closeList();
        html.push(codeBlocks[Number(placeholder[1])] || '');
        continue;
      }
      if (!trimmed) {
        flushParagraph();
        closeList();
        continue;
      }
      const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        closeList();
        const level = heading[1].length;
        html.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
        continue;
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push('<hr>');
        continue;
      }
      const quote = trimmed.match(/^&gt;\s?(.*)$/);
      if (quote) {
        flushParagraph();
        closeList();
        html.push(`<blockquote>${inlineMarkdown(quote[1])}</blockquote>`);
        continue;
      }
      const unordered = trimmed.match(/^[-*+]\s+(.+)$/);
      if (unordered) {
        flushParagraph();
        if (listType !== 'ul') {
          closeList();
          html.push('<ul>');
          listType = 'ul';
        }
        html.push(`<li>${inlineMarkdown(unordered[1])}</li>`);
        continue;
      }
      const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (ordered) {
        flushParagraph();
        if (listType !== 'ol') {
          closeList();
          html.push('<ol>');
          listType = 'ol';
        }
        html.push(`<li>${inlineMarkdown(ordered[1])}</li>`);
        continue;
      }
      closeList();
      paragraph.push(trimmed);
    }
    flushParagraph();
    closeList();
    return html.join('');
  }

  // ---------- 状态与外壳 ----------
  async function refreshStatus({ notify = false } = {}) {
    try {
      const data = await api('/api/ai/status');
      state.status = data;
      applyStatus();
      if (notify) toast('连接状态已刷新');
      return data;
    } catch (error) {
      if (notify) toast(`刷新状态失败：${error.message}`);
      return null;
    }
  }

  function applyStatus() {
    const status = state.status;
    if (!status) return;
    const authenticated = Boolean(status.authenticated);
    const admin = Boolean(status.admin);
    const principal = status.principal || {};
    const provider = status.provider || {};
    const configured = Boolean(provider.configured);

    els.signedOutView.hidden = authenticated;
    els.aiApp.hidden = !authenticated;
    els.headerLoginLink.hidden = authenticated;
    els.openSettingsBtn.hidden = !authenticated;
    els.topRoleChip.hidden = !authenticated;
    els.topRoleText.textContent = authenticated ? `${principal.name || '已登录'} · ${principal.roleLabel || (admin ? '管理员模式' : '学生模式')}` : '';
    els.topRoleChip.classList.toggle('is-admin', admin);

    els.modeBadge.textContent = admin ? '管理员模式' : '学生模式';
    els.modeBadge.classList.toggle('is-admin', admin);
    els.chatSubheading.textContent = admin ? '可以聊天、操控网站和发布上线' : '可以聊天、管理自己的待办和查看账号';
    els.welcomeLede.textContent = admin
      ? '陪你聊天、管理聊天室；也能在确认后操控网站，并把代码发布到 GitHub 和 Railway。'
      : '陪你聊天、整理自己的五三待办、查看自己的五三币和 VIP；操控网站与部署上线仅对管理员开放。';
    els.capabilityChatIcon.textContent = '💬';
    els.capabilityChatTitle.textContent = '自由聊天';
    els.capabilityChatDesc.textContent = '写作、问答、头脑风暴';
    if (admin) {
      els.capabilitySecondIcon.textContent = '🛠️';
      els.capabilitySecondTitle.textContent = '操控网站';
      els.capabilitySecondDesc.textContent = '公告、管理同学与消息';
      els.capabilityThirdIcon.textContent = '🚀';
      els.capabilityThirdTitle.textContent = '一键部署';
      els.capabilityThirdDesc.textContent = 'GitHub 推送 · Railway 上线';
    } else {
      els.capabilitySecondIcon.textContent = '✅';
      els.capabilitySecondTitle.textContent = '我的待办';
      els.capabilitySecondDesc.textContent = '查看、添加、修改、完成';
      els.capabilityThirdIcon.textContent = '🪙';
      els.capabilityThirdTitle.textContent = '我的账号';
      els.capabilityThirdDesc.textContent = '自己的五三币与 VIP';
    }

    els.providerDot.classList.toggle('is-ready', configured);
    els.providerDot.classList.toggle('is-warn', !configured);
    if (configured) {
      const sourceText = provider.keySource === 'saved'
        ? '密钥已加密保存'
        : provider.keySource === 'env'
          ? '来自环境变量'
          : provider.providerId === 'pollinations'
            ? '免密钥公共试用'
            : '无需 API Key';
      els.providerName.textContent = provider.label || 'AI 已连接';
      const chainCount = Array.isArray(provider.pool?.chain) ? provider.pool.chain.length : 0;
      els.providerDesc.textContent = `${provider.model || ''} · ${sourceText}${chainCount > 1 ? ` · ${chainCount} 条线路` : ''}`;
    } else {
      els.providerName.textContent = 'AI 尚未连接';
      els.providerDesc.textContent = admin ? '打开连接设置，接入免费 AI' : '请管理员在连接设置里配置 AI';
    }

    const publicTrial = configured && provider.providerId === 'pollinations' && provider.keySource === 'none-needed';
    if (!configured) {
      els.configBanner.hidden = false;
      els.configBannerText.textContent = admin
        ? '还没有连接 AI 服务。可以接入 Gemini、OpenRouter 等免费 AI，或任何 OpenAI 兼容接口。'
        : '管理员还没有连接 AI 服务，连接后就可以开始聊天。';
      els.configBannerBtn.hidden = !admin;
      els.configBannerBtn.textContent = '打开连接设置';
    } else if (publicTrial) {
      els.configBanner.hidden = false;
      els.configBannerText.textContent = admin
        ? '当前使用免密钥公共 AI 试用：约每 45 秒 1 次回复，带工具的操作会自动等待；对话会发送给第三方公共模型，仅建议试玩。'
        : '当前使用免密钥公共 AI 试用：约每 45 秒 1 次回复，带工具的操作会自动等待；对话会发送给第三方公共模型。';
      els.configBannerBtn.hidden = !admin;
      els.configBannerBtn.textContent = '换成自己的 AI';
    } else {
      els.configBanner.hidden = true;
    }

    renderSuggestions();
    updateComposerState();
    if (!authenticated) closeSidebar();
  }

  function suggestionsForRole() {
    const admin = Boolean(state.status?.admin);
    if (admin) {
      return [
        { icon: '📊', title: '网站现在怎么样？', sub: '在线人数、消息数量和待处理申请', prompt: '帮我看一下网站现在的运行概况。' },
        { icon: '📣', title: '发一条全班公告', sub: '先拟好内容，确认后以小 AI 身份发送', prompt: '帮我以小 AI 的身份发一条全班公告：今天放学后记得值日，谢谢大家！' },
        { icon: '🚀', title: '查看部署状态', sub: 'GitHub 最新提交与 Railway 状态', prompt: '帮我看一下 GitHub 和 Railway 的部署状态。' },
        { icon: '🌐', title: '发布到 GitHub 和 Railway', sub: '先检查，再弹出确认卡片', prompt: '帮我把当前修改发布到 GitHub 和 Railway。' },
      ];
    }
    return [
      { icon: '💬', title: '陪我聊聊天', sub: '学习、写作、头脑风暴都可以', prompt: '你好，小 AI，先介绍一下你能做什么吧。' },
      { icon: '✅', title: '看看我的待办', sub: '只读取你自己的清单', prompt: '帮我看看我现在有哪些待办？' },
      { icon: '📝', title: '记一条待办', sub: '说一句话，自动识别日期', prompt: '帮我记一条待办：明天交数学作业，要紧。' },
      { icon: '🪙', title: '我的五三币和 VIP', sub: '查看自己的余额、等级和待办数量', prompt: '帮我看看我的五三币余额、VIP 等级和待办数量。' },
    ];
  }

  function renderSuggestions() {
    els.suggestionGrid.replaceChildren();
    for (const item of suggestionsForRole()) {
      const button = el('button', 'suggestion-card');
      button.type = 'button';
      button.dataset.prompt = item.prompt;
      button.append(el('span', 'suggestion-icon', item.icon));
      const copy = el('span', 'suggestion-copy');
      copy.append(el('strong', '', item.title), el('small', '', item.sub));
      button.append(copy);
      els.suggestionGrid.append(button);
    }
  }

  function updateComposerState() {
    const status = state.status;
    const authenticated = Boolean(status?.authenticated);
    const configured = Boolean(status?.provider?.configured);
    const admin = Boolean(status?.admin);
    const ready = authenticated && configured;
    const busy = state.sending;
    const quota = status?.quota || null;
    const exhausted = Boolean(quota && quota.remaining <= 0);
    els.promptInput.disabled = !ready || busy || exhausted;
    els.sendBtn.disabled = !ready || busy || exhausted || !els.promptInput.value.trim();
    els.composerBox.classList.toggle('is-busy', busy);
    if (!ready) {
      els.promptInput.placeholder = admin ? '先打开右上角「连接设置」接入 AI…' : '等待管理员连接 AI 服务…';
      els.composerTip.textContent = '连接 AI 后即可开始对话';
    } else if (exhausted) {
      els.promptInput.placeholder = '今天的额度用完了，明天 0 点重置～';
      els.composerTip.textContent = '今日额度已用完（' + quota.limit + ' 次）';
    } else if (busy) {
      els.promptInput.placeholder = '小 AI 正在回复，请稍候…';
      els.composerTip.textContent = '正在处理…';
    } else {
      els.promptInput.placeholder = '问点什么，或者让我帮你操控网站、发布上线…';
      els.composerTip.textContent = quota
        ? '今日剩余 ' + quota.remaining + '/' + quota.limit + ' 次 · Enter 发送 · Shift + Enter 换行'
        : 'Enter 发送 · Shift + Enter 换行';
    }
  }

  function autoGrow() {
    els.promptInput.style.height = 'auto';
    els.promptInput.style.height = `${Math.min(els.promptInput.scrollHeight, 168)}px`;
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
    });
  }

  function openSidebar() {
    els.aiSidebar.classList.add('is-open');
    els.sidebarScrim.hidden = false;
  }

  function closeSidebar() {
    els.aiSidebar.classList.remove('is-open');
    els.sidebarScrim.hidden = true;
  }

  function showThinking(show, text) {
    els.thinkingCard.hidden = !show;
    if (text) els.thinkingText.textContent = text;
  }

  // ---------- 对话列表 ----------
  async function loadConversations() {
    try {
      const data = await api('/api/ai/conversations');
      state.conversations = Array.isArray(data.conversations) ? data.conversations : [];
    } catch (error) {
      if (error.status === 401) await refreshStatus();
      state.conversations = [];
    }
    renderConversationList();
  }

  function renderConversationList() {
    els.conversationList.replaceChildren();
    els.convEmpty.hidden = state.conversations.length > 0;
    for (const conversation of state.conversations) {
      const item = el('div', `conv-item${conversation.id === state.conversationId ? ' is-active' : ''}`);
      const openButton = el('button', 'conv-open');
      openButton.type = 'button';
      openButton.dataset.id = conversation.id;
      openButton.append(
        el('span', 'conv-title', conversation.title || '新对话'),
        el('span', 'conv-meta', `${formatRelative(conversation.updatedAt)} · ${conversation.messageCount || 0} 条`),
      );
      openButton.addEventListener('click', () => openConversation(conversation.id));
      const deleteButton = el('button', 'conv-del', '×');
      deleteButton.type = 'button';
      deleteButton.title = '删除这条对话';
      deleteButton.setAttribute('aria-label', `删除对话：${conversation.title || '新对话'}`);
      deleteButton.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteConversation(conversation.id);
      });
      item.append(openButton, deleteButton);
      els.conversationList.append(item);
    }
  }

  function updateChatHeader() {
    const current = state.conversations.find((item) => item.id === state.conversationId);
    els.chatHeading.textContent = current?.title || '新对话';
    const admin = Boolean(state.status?.admin);
    els.chatSubheading.textContent = admin ? '可以聊天、操控网站和发布上线' : '可以聊天、管理自己的待办和查看账号';
  }

  async function openConversation(id, { silent = false } = {}) {
    if (state.sending) {
      toast('小 AI 正在回复，请等它说完再切换对话。');
      return;
    }
    try {
      const data = await api(`/api/ai/conversations/${encodeURIComponent(id)}`);
      state.conversationId = data.conversation.id;
      state.messages = Array.isArray(data.messages) ? data.messages : [];
      persistActiveConversation();
      renderConversationList();
      renderMessages();
      updateChatHeader();
      closeSidebar();
    } catch (error) {
      if (error.status === 404) {
        try {
          localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
        } catch {
          // ignore
        }
        if (state.conversationId === id) startNewChat({ silent: true });
      }
      if (!silent) toast(error.message);
    }
  }

  async function reloadConversation(id) {
    const data = await api(`/api/ai/conversations/${encodeURIComponent(id)}`);
    state.conversationId = data.conversation.id;
    state.messages = Array.isArray(data.messages) ? data.messages : [];
    persistActiveConversation();
    renderMessages();
    updateChatHeader();
  }

  function startNewChat({ silent = false } = {}) {
    if (state.sending) {
      if (!silent) toast('小 AI 正在回复，请等它说完再开新对话。');
      return;
    }
    state.conversationId = null;
    state.messages = [];
    persistActiveConversation();
    renderConversationList();
    renderMessages();
    updateChatHeader();
    closeSidebar();
    if (!silent) els.promptInput.focus();
  }

  async function deleteConversation(id) {
    if (state.sending) {
      toast('小 AI 正在回复，请等它说完再删除对话。');
      return;
    }
    const target = state.conversations.find((item) => item.id === id);
    if (!window.confirm(`删除对话「${target?.title || '新对话'}」吗？删除后无法恢复。`)) return;
    try {
      const data = await api(`/api/ai/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      state.conversations = Array.isArray(data.conversations) ? data.conversations : [];
      if (state.conversationId === id) {
        state.conversationId = null;
        state.messages = [];
        persistActiveConversation();
        renderMessages();
      }
      renderConversationList();
      updateChatHeader();
      toast('对话已删除');
    } catch (error) {
      toast(error.message);
      if (error.status === 401) await refreshStatus();
    }
  }

  // ---------- 消息渲染 ----------
  function renderMessages() {
    const hasMessages = state.messages.length > 0;
    els.welcomePanel.hidden = hasMessages;
    els.messageList.hidden = !hasMessages;
    els.messageList.replaceChildren();
    for (const message of state.messages) {
      els.messageList.append(buildMessageElement(message));
    }
    if (hasMessages) {
      scrollToBottom();
    } else {
      requestAnimationFrame(() => {
        els.chatScroll.scrollTop = 0;
      });
    }
  }

  function buildToolEvent(event) {
    const details = el('details', `tool-event${event.ok === false ? ' is-failed' : ''}`);
    const summary = document.createElement('summary');
    summary.append(
      el('span', 'tool-dot'),
      el('strong', '', `🛠 ${event.label || event.name || '工具'}`),
      el('span', 'tool-event-summary', event.summary || (event.ok === false ? '失败' : '完成')),
    );
    details.append(summary);
    if (event.resultPreview) details.append(el('pre', 'tool-event-body', event.resultPreview));
    return details;
  }

  function confirmStatusMeta(status) {
    switch (status) {
      case 'pending': return { label: '等待确认', cls: '', icon: '!' };
      case 'approved': return { label: '已执行', cls: 'is-approved', icon: '✓' };
      case 'rejected': return { label: '已取消', cls: 'is-rejected', icon: '×' };
      case 'failed': return { label: '执行失败', cls: 'is-failed', icon: '!' };
      case 'expired': return { label: '已过期', cls: 'is-expired', icon: '–' };
      default: return { label: '处理中', cls: '', icon: '…' };
    }
  }

  function buildConfirmEvent(event) {
    const meta = confirmStatusMeta(event.status || 'pending');
    const card = el('div', `confirm-event ${meta.cls}`.trim());
    card.dataset.confirmId = event.id || '';
    const head = el('div', 'confirm-head');
    head.append(
      el('span', 'confirm-head-icon', meta.icon),
      el('span', '', '需要你确认'),
      el('span', 'confirm-state', meta.label),
    );
    card.append(head);
    const body = el('div', 'confirm-body');
    body.append(
      el('span', 'confirm-type', `操作：${event.label || event.tool || ''}`),
      el('span', 'confirm-summary', event.summary || ''),
    );
    if (event.resultPreview && ['approved', 'rejected', 'failed', 'expired'].includes(event.status)) {
      body.append(el('p', 'confirm-result', event.resultPreview));
    }
    if (event.status === 'pending') {
      const actions = el('div', 'confirm-actions');
      const approve = el('button', 'confirm-btn confirm-btn--approve', '确认执行');
      approve.type = 'button';
      approve.addEventListener('click', () => handleConfirm(event.id, 'approve'));
      const reject = el('button', 'confirm-btn confirm-btn--reject', '取消');
      reject.type = 'button';
      reject.addEventListener('click', () => handleConfirm(event.id, 'reject'));
      actions.append(approve, reject, el('span', 'confirm-expiry', '10 分钟内有效'));
      body.append(actions);
    }
    card.append(body);
    return card;
  }

  function buildMessageElement(message) {
    const mine = message.role === 'user';
    const article = el('article', `ai-msg ${mine ? 'ai-msg--user' : 'ai-msg--assistant'}`);
    article.dataset.id = message.id || '';
    article.append(el('div', 'msg-avatar', mine ? '你' : '✦'));
    const main = el('div', 'msg-main');
    const meta = el('div', 'msg-meta');
    const name = mine ? (state.status?.principal?.name || '你') : '小 AI';
    meta.append(el('strong', '', name), el('time', '', formatClock(message.createdAt || Date.now())));
    main.append(meta);
    const bubble = el('div', 'msg-bubble');
    const events = Array.isArray(message.events) ? message.events : [];
    if (!mine && events.length) {
      const eventsBox = el('div', 'msg-events');
      for (const event of events) {
        if (!event || typeof event !== 'object') continue;
        if (event.type === 'tool') eventsBox.append(buildToolEvent(event));
        else if (event.type === 'confirm') eventsBox.append(buildConfirmEvent(event));
      }
      if (eventsBox.childElementCount) bubble.append(eventsBox);
    }
    const text = el('div', 'msg-text');
    text.innerHTML = renderMarkdown(message.content || '');
    bubble.append(text);
    main.append(bubble);
    article.append(main);
    return article;
  }

  async function handleConfirm(id, decision) {
    if (state.sending) return;
    state.sending = true;
    updateComposerState();
    const buttons = els.messageList.querySelectorAll('.confirm-btn');
    buttons.forEach((button) => {
      button.disabled = true;
    });
    showThinking(true, decision === 'approve' ? '正在执行已确认的操作…' : '正在取消操作…');
    try {
      const data = await api('/api/ai/confirm', {
        method: 'POST',
        body: JSON.stringify({ id, decision }),
      });
      if (Array.isArray(data.messages)) state.messages = data.messages;
      if (Array.isArray(data.conversations)) state.conversations = data.conversations;
      renderMessages();
      renderConversationList();
      updateChatHeader();
      if (data.error) toast(data.error);
      else if (data.cancelled) toast('已取消操作');
      else toast('操作已完成');
    } catch (error) {
      if (Array.isArray(error.data?.messages)) state.messages = error.data.messages;
      if (Array.isArray(error.data?.conversations)) state.conversations = error.data.conversations;
      toast(error.message);
      if (error.status === 401) await refreshStatus();
      renderMessages();
      renderConversationList();
      updateChatHeader();
    } finally {
      state.sending = false;
      showThinking(false);
      updateComposerState();
    }
  }

  // ---------- 发送消息 ----------
  async function sendMessage(rawText) {
    const status = state.status;
    const text = String(rawText ?? '').trim();
    if (!status?.authenticated) {
      toast('请先登录后再使用小 AI。');
      return;
    }
    if (!status.provider?.configured) {
      if (status.admin) openSettings('provider');
      else toast('管理员还没有连接 AI 服务。');
      return;
    }
    if (state.sending || !text) return;

    state.sending = true;
    updateComposerState();
    els.promptInput.value = '';
    autoGrow();
    const localId = `local-${Date.now()}`;
    state.messages.push({ id: localId, role: 'user', content: text, events: [], createdAt: Date.now() });
    renderMessages();
    showThinking(true, '正在准备请求…');
    scrollToBottom();

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        cache: 'no-store',
        body: JSON.stringify({ message: text, conversationId: state.conversationId || undefined }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('ndjson')) {
        const data = await response.json().catch(() => ({}));
        const error = new Error(data.error || `请求失败（${response.status}）`);
        error.status = response.status;
        error.data = data;
        throw error;
      }
      if (!response.body) throw new Error('这个浏览器不支持流式回复，请换一个浏览器再试。');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let doneReceived = false;
      let streamError = null;

      const handleEvent = (event) => {
        if (!event || typeof event !== 'object') return;
        if (event.type === 'delta_reset') {
          state.streamText = '';
          els.streamText.textContent = '';
          els.streamBubble.hidden = true;
        } else if (event.type === 'delta') {
          if (typeof event.text === 'string' && event.text) {
            state.streamText += event.text;
            els.streamText.textContent = state.streamText;
            els.streamBubble.hidden = false;
            scrollToBottom();
          }
        } else if (event.type === 'status') {
          showThinking(true, event.text || '正在处理…');
        } else if (event.type === 'tool') {
          if (event.phase === 'start') showThinking(true, `正在${event.label || '调用工具'}…`);
          else if (event.phase === 'confirm') showThinking(true, `已准备好「${event.label || '操作'}」，等待你确认…`);
          else if (event.phase === 'done') {
            const summary = event.summary || (event.ok === false ? '没有成功' : '完成');
            showThinking(true, `${event.label || '工具'}：${summary}`);
          }
        } else if (event.type === 'done') {
          doneReceived = true;
          els.streamBubble.hidden = true;
          els.streamText.textContent = '';
          state.streamText = '';
          if (state.status && state.status.quota && Number.isFinite(state.status.quota.used)) {
            state.status.quota.used += 1;
            state.status.quota.remaining = Math.max(0, (state.status.quota.limit || 30) - state.status.quota.used);
          }
          if (Array.isArray(event.messages)) state.messages = event.messages;
          if (event.conversationId) {
            state.conversationId = event.conversationId;
            persistActiveConversation();
          }
          if (Array.isArray(event.conversations)) state.conversations = event.conversations;
          renderMessages();
          renderConversationList();
          updateChatHeader();
        } else if (event.type === 'error') {
          streamError = new Error(event.error || '小 AI 暂时无法回复，请稍后再试。');
          streamError.conversationId = event.conversationId || '';
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 1);
          if (line.trim()) {
            let event;
            try {
              event = JSON.parse(line);
            } catch {
              continue;
            }
            handleEvent(event);
          }
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        let event = null;
        try {
          event = JSON.parse(buffer);
        } catch {
          event = null;
        }
        if (event) handleEvent(event);
      }
      if (streamError) throw streamError;
      if (!doneReceived) throw new Error('连接中断了，请再试一次。');
    } catch (error) {
      toast(error.message || '发送失败，请稍后重试。');
      if (error.status === 401) await refreshStatus();
      if (error.conversationId) {
        try {
          await reloadConversation(error.conversationId);
          await loadConversations();
        } catch {
          // 保留当前界面
        }
      } else {
        state.messages = state.messages.filter((item) => item.id !== localId);
        if (!els.promptInput.value) {
          els.promptInput.value = text;
          autoGrow();
        }
        renderMessages();
      }
    } finally {
      state.sending = false;
      els.streamBubble.hidden = true;
      els.streamText.textContent = '';
      state.streamText = '';
      showThinking(false);
      updateComposerState();
      renderConversationList();
      updateChatHeader();
      requestAnimationFrame(() => {
        scrollToBottom();
        if (window.matchMedia('(min-width: 961px)').matches && !els.settingsDialog.open) {
          els.promptInput.focus({ preventScroll: true });
        }
      });
    }
  }

  // ---------- 设置弹窗 ----------
  function setFieldMessage(element, text, type = '') {
    element.textContent = text || '';
    element.className = `form-msg${type === 'ok' ? ' is-ok' : type === 'error' ? ' is-error' : ''}`;
    element.hidden = !text;
  }

  function setBadge(element, text, type = '') {
    element.textContent = text;
    element.className = `field-badge${type ? ` ${type}` : ''}`;
  }

  function setButtonBusy(button, busy, busyText) {
    if (busy) {
      if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
      button.disabled = true;
      button.textContent = busyText;
    } else {
      button.disabled = false;
      if (button.dataset.originalText) button.textContent = button.dataset.originalText;
    }
  }

  function currentTab() {
    return state.activeTab === 'deploy' ? 'deploy' : 'provider';
  }

  function switchSettingsTab(tab) {
    const isAdmin = Boolean(state.status?.admin);
    let next = ['provider', 'deploy', 'personal'].includes(tab) ? tab : 'provider';
    if (!isAdmin && next !== 'personal') next = 'personal';
    state.activeTab = next;
    const buttons = { provider: els.tabProvider, deploy: els.tabDeploy, personal: els.tabPersonal };
    for (const [key, button] of Object.entries(buttons)) {
      if (!button) continue;
      const active = key === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    els.panelProvider.hidden = !isAdmin || next !== 'provider';
    els.panelDeploy.hidden = !isAdmin || next !== 'deploy';
    els.panelPersonal.hidden = next !== 'personal';
    els.settingsReadonlyNote.hidden = true;
    if (next === 'personal') renderPersonal();
  }

  function renderReadonlySummary() {
    const status = state.status || {};
    const provider = status.provider || {};
    const deploy = status.deploy || {};
    const rows = [
      ['AI 服务', provider.configured ? `${provider.label} · ${provider.model}` : '尚未连接'],
      ['GitHub 配置', deploy.githubConfigured ? '已配置' : '未配置'],
      ['Railway 配置', deploy.railwayConfigured ? '已配置' : '未配置'],
    ];
    els.settingsReadonlySummary.replaceChildren();
    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.append(el('span', '', label), el('span', '', value));
      els.settingsReadonlySummary.append(row);
    }
  }

  async function openSettings(tab = 'provider') {
    if (!state.status?.authenticated) {
      toast('请先登录后再查看连接设置。');
      return;
    }
    const admin = Boolean(state.status.admin);
    els.settingsTabs.hidden = false;
    els.tabProvider.hidden = !admin;
    els.tabDeploy.hidden = !admin;
    switchSettingsTab(admin ? tab : 'personal');
    if (!els.settingsDialog.open) els.settingsDialog.showModal();
    if (!admin) return;
    try {
      await loadConfig();
      renderPersonal();
    } catch (error) {
      if (error.status === 401) {
        els.settingsDialog.close();
        await refreshStatus();
        toast('管理员登录已过期，请重新登录后台后再试。');
      } else {
        toast(`读取连接设置失败：${error.message}`);
      }
    }
  }

  async function loadConfig() {
    const data = await api('/api/ai/config');
    state.config = data;
    populateProviderForm(data.provider);
    populateDeployForm(data.deploy);
    state.backups = Array.isArray(data.provider?.backups)
      ? data.provider.backups.map((item) => ({ ...item, apiKey: '', clearApiKey: false }))
      : [];
    populateBackupPresets(data.provider?.presets || []);
    renderBackups();
    renderPool();
    return data;
  }

  function presetFor(id) {
    return state.config?.provider?.presets?.find((item) => item.id === id) || null;
  }

  function renderPresetDocs(preset) {
    els.presetDocs.replaceChildren();
    if (!preset?.docsUrl) return;
    els.presetDocs.append(document.createTextNode('获取或管理 API Key：'));
    const link = el('a', '', '打开服务商控制台 ↗');
    link.href = preset.docsUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    els.presetDocs.append(link);
  }

  function updateProviderKeyUi(provider) {
    const preset = presetFor(state.currentPresetId);
    const savedPreset = provider && state.currentPresetId === provider.providerId;
    const savedSource = savedPreset ? provider.keySource : '';
    const requiresKey = preset ? preset.requiresKey !== false : true;
    let placeholder = '粘贴服务商给你的 API Key';
    let badgeText = '未配置';
    let badgeType = 'is-warn';
    let showClear = false;

    if (savedPreset) {
      if (savedSource === 'saved') {
        placeholder = '已保存（留空表示不修改）';
        badgeText = '已加密保存';
        badgeType = 'is-ok';
        showClear = true;
      } else if (savedSource === 'env') {
        placeholder = '使用环境变量中的密钥；填写可覆盖';
        badgeText = '来自环境变量';
        badgeType = 'is-env';
      } else if (savedSource === 'none-needed') {
        placeholder = '这个服务商不需要 Key，可留空';
        badgeText = '无需 Key';
        badgeType = 'is-ok';
      } else {
        placeholder = requiresKey ? '粘贴服务商给你的 API Key' : '通常不需要 Key，可留空';
        badgeText = '未配置';
        badgeType = 'is-warn';
      }
    } else {
      placeholder = requiresKey ? '填写这个服务商的 API Key' : '通常不需要 Key，可留空';
      badgeText = '保存后生效';
      badgeType = '';
    }
    els.providerApiKey.placeholder = placeholder;
    setBadge(els.providerKeyBadge, badgeText, badgeType);
    els.clearProviderKeyRow.hidden = !showClear;
    if (!showClear) els.clearProviderKey.checked = false;
    els.providerKeyHelp.textContent = requiresKey
      ? '密钥只保存在服务器的加密存储里，网页不会显示完整内容；留空保存会保留原密钥。'
      : '这个服务商可以不填 API Key；如果对方需要鉴权，也可以照常填写。';
  }

  function selectPreset(id, { fromSaved = false } = {}) {
    const preset = presetFor(id);
    if (!preset) return;
    state.currentPresetId = id;
    els.providerSelect.value = id;
    els.presetCards.querySelectorAll('.preset-card').forEach((card) => {
      card.classList.toggle('is-active', card.dataset.presetId === id);
      card.setAttribute('aria-pressed', String(card.dataset.presetId === id));
    });
    if (!fromSaved) {
      els.providerBaseUrl.value = preset.baseUrl || '';
      els.providerModel.value = preset.model || '';
      els.providerApiKey.value = '';
      els.clearProviderKey.checked = false;
    }
    els.presetHint.textContent = preset.description || '';
    renderPresetDocs(preset);
    updateProviderKeyUi(state.config?.provider || null);
  }

  function populateProviderForm(provider) {
    if (!provider) return;
    const presets = Array.isArray(provider.presets) ? provider.presets : [];
    els.presetCards.replaceChildren();
    els.providerSelect.replaceChildren();
    for (const preset of presets) {
      const card = el('button', 'preset-card');
      card.type = 'button';
      card.dataset.presetId = preset.id;
      card.setAttribute('aria-pressed', 'false');
      card.append(el('span', 'preset-card-name', preset.label), el('span', 'preset-card-tag', preset.tag || ''));
      card.addEventListener('click', () => {
        if (state.currentPresetId === preset.id) return;
        selectPreset(preset.id);
      });
      els.presetCards.append(card);
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = `${preset.label}${preset.tag ? ` · ${preset.tag}` : ''}`;
      els.providerSelect.append(option);
    }
    els.providerBaseUrl.value = provider.baseUrl || '';
    els.providerModel.value = provider.model || '';
    els.providerApiKey.value = '';
    els.clearProviderKey.checked = false;
    els.providerToolMode.value = provider.toolMode || 'auto';
    selectPreset(provider.providerId, { fromSaved: true });
  }

  function populateDeployForm(deploy) {
    if (!deploy) return;
    els.deployGithubRepo.value = deploy.githubRepo || '';
    els.deployGithubBranch.value = deploy.githubBranch || 'main';
    els.deployGithubToken.value = '';
    els.clearGithubToken.checked = false;
    els.deployRailwayTokenType.value = deploy.railwayTokenType === 'project' ? 'project' : 'account';
    els.deployRailwayToken.value = '';
    els.clearRailwayToken.checked = false;
    els.deployRailwayProjectId.value = deploy.railwayProjectId || '';
    els.deployRailwayEnvironmentId.value = deploy.railwayEnvironmentId || '';
    els.deployRailwayServiceId.value = deploy.railwayServiceId || '';

    if (deploy.githubTokenConfigured) {
      setBadge(
        els.deployGithubTokenBadge,
        deploy.githubTokenSource === 'saved' ? '已加密保存' : '来自环境变量',
        deploy.githubTokenSource === 'saved' ? 'is-ok' : 'is-env',
      );
      els.deployGithubToken.placeholder = deploy.githubTokenSource === 'saved'
        ? '已保存（留空表示不修改）'
        : '使用环境变量中的 Token；填写可覆盖';
    } else {
      setBadge(els.deployGithubTokenBadge, '未配置', 'is-warn');
      els.deployGithubToken.placeholder = 'ghp_… 或 github_pat_…（需要 repo 权限）';
    }
    els.clearGithubTokenRow.hidden = deploy.githubTokenSource !== 'saved';

    if (deploy.railwayTokenConfigured) {
      setBadge(
        els.deployRailwayTokenBadge,
        deploy.railwayTokenSource === 'saved' ? '已加密保存' : '来自环境变量',
        deploy.railwayTokenSource === 'saved' ? 'is-ok' : 'is-env',
      );
      els.deployRailwayToken.placeholder = deploy.railwayTokenSource === 'saved'
        ? '已保存（留空表示不修改）'
        : '使用环境变量中的令牌；填写可覆盖';
    } else {
      setBadge(els.deployRailwayTokenBadge, '未配置', 'is-warn');
      els.deployRailwayToken.placeholder = '粘贴 Railway Token';
    }
    els.clearRailwayTokenRow.hidden = deploy.railwayTokenSource !== 'saved';

    els.deployIdHelp.textContent = deploy.localGitAvailable
      ? '当前服务器检测到本地 Git 工作区，可以把本地修改推送到 GitHub；Railway 的 Project / Environment / Service ID 可在项目 Settings 中找到。'
      : '当前服务器没有本地 Git 工作区（例如 Railway 线上）；小 AI 会部署 GitHub 最新提交到 Railway。Project / Environment / Service ID 可在 Railway 项目 Settings 中找到。';
  }

  // ---------- 备用线路 ----------
  function populateBackupPresets(presets) {
    if (!els.backupPreset) return;
    els.backupPreset.replaceChildren();
    for (const preset of presets) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = `${preset.label}${preset.tag ? ' · ' + preset.tag : ''}`;
      els.backupPreset.append(option);
    }
    syncBackupPresetFields();
  }

  function syncBackupPresetFields() {
    if (!els.backupPreset) return;
    const preset = presetFor(els.backupPreset.value);
    if (!preset) return;
    els.backupModel.value = preset.model || '';
    els.backupBaseUrl.value = preset.baseUrl || '';
  }

  function renderBackups() {
    if (!els.backupList) return;
    els.backupList.replaceChildren();
    if (!state.backups.length) {
      els.backupList.append(el('p', 'backup-empty', '还没有备用线路。主线路可用时无需添加。'));
      return;
    }
    state.backups.forEach((item, index) => {
      const row = el('div', 'backup-row');
      const copy = el('div', 'backup-copy');
      copy.append(el('strong', '', `${index + 1}. ${item.label || item.presetId}`), el('span', '', item.model || ''));
      const hasKey = Boolean(item.apiKey) || item.keyConfigured || item.keySource === 'none-needed';
      const badge = el('span', 'field-badge ' + (hasKey ? 'is-ok' : 'is-warn'), hasKey ? (item.keySource === 'none-needed' ? '无需 Key' : '已有 Key') : '缺 Key');
      const remove = el('button', 'backup-remove', '移除');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        state.backups.splice(index, 1);
        renderBackups();
        setFieldMessage(els.providerMsg, '已从待保存列表移除，点「保存 AI 连接」后生效。', '');
      });
      row.append(copy, badge, remove);
      els.backupList.append(row);
    });
  }

  function renderPool() {
    if (!els.poolStatus) return;
    const pool = state.config?.provider?.pool || state.status?.provider?.pool;
    if (!pool || !Array.isArray(pool.chain) || !pool.chain.length) {
      els.poolStatus.textContent = '';
      return;
    }
    const parts = pool.chain.map((item) => `${item.label}（${item.model}）${item.state === 'cooldown' ? ` · 冷却中 ${item.cooldownSeconds}s` : ''}`);
    els.poolStatus.textContent = '当前线路顺序：' + parts.join(' → ');
  }

  function addBackup() {
    const preset = presetFor(els.backupPreset.value);
    if (!preset) return;
    if (state.backups.length >= 5) {
      setFieldMessage(els.providerMsg, '最多添加 5 条备用线路。', 'error');
      return;
    }
    const apiKey = els.backupKey.value.trim();
    const model = els.backupModel.value.trim() || preset.model || '';
    if (!model) {
      setFieldMessage(els.providerMsg, '请填写备用线路的模型名称。', 'error');
      return;
    }
    state.backups.push({
      presetId: preset.id,
      label: preset.label,
      baseUrl: els.backupBaseUrl.value.trim(),
      model,
      toolMode: 'auto',
      enabled: true,
      apiKey,
      keyConfigured: Boolean(apiKey),
      keySource: apiKey ? 'saved' : (preset.requiresKey === false ? 'none-needed' : 'missing'),
    });
    els.backupKey.value = '';
    renderBackups();
    setFieldMessage(els.providerMsg, '已加入待保存列表，点「保存 AI 连接」后生效。', '');
  }

  // ---------- 我的数据（记忆 / 隐私 / 额度） ----------
  function renderPersonal() {
    const status = state.status || {};
    const quota = status.quota || null;
    if (els.personalQuota) {
      els.personalQuota.textContent = quota
        ? `今天已使用 ${quota.used} / ${quota.limit} 次，剩余 ${quota.remaining} 次。额度按北京时间 0 点重置。`
        : '登录后可使用小 AI。';
    }
    const prefs = status.prefs || { allowPublicProvider: true };
    if (els.prefAllowPublic) els.prefAllowPublic.checked = prefs.allowPublicProvider !== false;
    renderMemories(Array.isArray(status.memories) ? status.memories : []);
  }

  function renderMemories(list) {
    if (!els.memoryList) return;
    els.memoryList.replaceChildren();
    if (!list.length) {
      els.memoryList.append(el('p', 'memory-empty', '还没有记忆。你可以在聊天里说“请记住……”，或在上面手动添加。'));
      return;
    }
    for (const item of list) {
      const row = el('div', 'memory-item');
      row.append(el('span', 'memory-text', item.content));
      const del = el('button', 'memory-del', '删除');
      del.type = 'button';
      del.addEventListener('click', () => deleteMemory(item.id));
      row.append(del);
      els.memoryList.append(row);
    }
  }

  async function refreshPersonal() {
    try {
      const data = await api('/api/ai/status');
      state.status = data;
      applyStatus();
      renderPersonal();
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function addMemory() {
    const content = els.memoryInput.value.trim();
    if (!content) return;
    setFieldMessage(els.personalMsg, '');
    try {
      const data = await api('/api/ai/memory', { method: 'POST', body: JSON.stringify({ content }) });
      if (state.status) state.status.memories = data.memories || [];
      renderMemories(data.memories || []);
      els.memoryInput.value = '';
      setFieldMessage(els.personalMsg, data.added ? '已添加记忆。' : '这条内容之前已经记住了。', 'ok');
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function deleteMemory(id) {
    try {
      const data = await api('/api/ai/memory', { method: 'DELETE', body: JSON.stringify({ id }) });
      if (state.status) state.status.memories = data.memories || [];
      renderMemories(data.memories || []);
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function clearMemories() {
    if (!window.confirm('清空小 AI 记住的关于你的全部内容？')) return;
    try {
      const data = await api('/api/ai/memory', { method: 'DELETE', body: JSON.stringify({}) });
      if (state.status) state.status.memories = data.memories || [];
      renderMemories(data.memories || []);
      setFieldMessage(els.personalMsg, '已清空全部记忆。', 'ok');
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function savePrefs() {
    try {
      const data = await api('/api/ai/prefs', { method: 'POST', body: JSON.stringify({ allowPublicProvider: els.prefAllowPublic.checked }) });
      if (state.status) state.status.prefs = data.prefs;
      setFieldMessage(els.personalMsg, data.prefs.allowPublicProvider ? '已开启：允许匿名公共线路处理我的对话。' : '已关闭：不会把我的对话交给匿名公共线路。', 'ok');
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function clearAiData() {
    if (!window.confirm('确定清空你在小 AI 里的全部对话、记忆、今日额度和隐私设置？此操作无法恢复，但不会影响聊天室消息、待办或五三币。')) return;
    try {
      await api('/api/ai/data', { method: 'DELETE' });
      state.conversationId = null;
      state.messages = [];
      state.conversations = [];
      persistActiveConversation();
      renderMessages();
      renderConversationList();
      updateChatHeader();
      await refreshStatus();
      renderPersonal();
      setFieldMessage(els.personalMsg, '已清空你的全部 AI 数据。', 'ok');
      toast('已清空你的全部 AI 数据');
    } catch (error) {
      setFieldMessage(els.personalMsg, error.message, 'error');
    }
  }

  async function saveProviderConfig() {
    setFieldMessage(els.providerMsg, '');
    setButtonBusy(els.saveProviderBtn, true, '保存中…');
    try {
      const preset = presetFor(state.currentPresetId);
      const body = {
        providerId: state.currentPresetId,
        baseUrl: els.providerBaseUrl.value.trim(),
        model: els.providerModel.value.trim(),
        toolMode: els.providerToolMode.value,
        apiKey: els.providerApiKey.value.trim(),
        clearApiKey: els.clearProviderKey.checked,
        backups: state.backups.map((item) => ({
          presetId: item.presetId,
          baseUrl: item.baseUrl || '',
          model: item.model || '',
          toolMode: item.toolMode || 'auto',
          enabled: item.enabled !== false,
          apiKey: item.apiKey || '',
        })),
      };
      if (!body.baseUrl) throw new Error('请填写 AI 接口地址（Base URL）。');
      if (!body.model) throw new Error('请填写模型名称。');
      if (preset && preset.requiresKey !== false && !body.apiKey && !els.clearProviderKey.checked && !(state.config?.provider?.providerId === state.currentPresetId && state.config?.provider?.keyConfigured)) {
        // 服务端还会再校验环境变量密钥，这里只给出友好提醒，不直接拦截
        if (!state.config?.provider?.keyConfigured) {
          setFieldMessage(els.providerMsg, '提示：还没有填写 API Key。如果服务器没有在环境变量里配置对应密钥，请填好后再保存。', '');
        }
      }
      const data = await api('/api/ai/config', { method: 'POST', body: JSON.stringify({ provider: body }) });
      state.config = { ...(state.config || {}), ...data };
      populateProviderForm(data.provider);
      state.backups = Array.isArray(data.provider?.backups)
        ? data.provider.backups.map((item) => ({ ...item, apiKey: '', clearApiKey: false }))
        : [];
      renderBackups();
      renderPool();
      els.providerMsg.hidden = true;
      if (data.provider.configured) {
        setFieldMessage(els.providerMsg, 'AI 连接已保存。现在可以点「测试连接」确认是否可用。', 'ok');
      } else {
        setFieldMessage(els.providerMsg, '设置已保存，但还缺少 API Key；填写好并再次保存后才能开始聊天。', 'error');
      }
      await refreshStatus();
    } catch (error) {
      setFieldMessage(els.providerMsg, error.message, 'error');
      if (error.status === 401) {
        els.settingsDialog.close();
        await refreshStatus();
        toast('管理员登录已过期，请重新登录后台后再试。');
      }
    } finally {
      setButtonBusy(els.saveProviderBtn, false);
    }
  }

  async function testProviderConnection() {
    setFieldMessage(els.providerMsg, '正在测试已保存的 AI 连接，请稍候…', '');
    setButtonBusy(els.testProviderBtn, true, '测试中…');
    try {
      const data = await api('/api/ai/config/test', { method: 'POST' });
      setFieldMessage(els.providerMsg, `连接成功（${data.latencyMs} ms）：${data.reply || '模型已响应'}`, 'ok');
      await refreshStatus();
    } catch (error) {
      setFieldMessage(els.providerMsg, `测试失败：${error.message}`, 'error');
    } finally {
      setButtonBusy(els.testProviderBtn, false);
    }
  }

  async function saveDeployConfig() {
    setFieldMessage(els.deployMsg, '');
    setButtonBusy(els.saveDeployBtn, true, '保存中…');
    try {
      const body = {
        githubRepo: els.deployGithubRepo.value.trim(),
        githubBranch: els.deployGithubBranch.value.trim() || 'main',
        githubToken: els.deployGithubToken.value.trim(),
        clearGithubToken: els.clearGithubToken.checked,
        railwayTokenType: els.deployRailwayTokenType.value,
        railwayToken: els.deployRailwayToken.value.trim(),
        clearRailwayToken: els.clearRailwayToken.checked,
        railwayProjectId: els.deployRailwayProjectId.value.trim(),
        railwayEnvironmentId: els.deployRailwayEnvironmentId.value.trim(),
        railwayServiceId: els.deployRailwayServiceId.value.trim(),
      };
      const data = await api('/api/ai/config', { method: 'POST', body: JSON.stringify({ deploy: body }) });
      state.config = { ...(state.config || {}), ...data };
      populateDeployForm(data.deploy);
      setFieldMessage(els.deployMsg, '部署设置已保存。可以点「刷新部署状态」检查配置。', 'ok');
      await refreshStatus();
    } catch (error) {
      setFieldMessage(els.deployMsg, error.message, 'error');
      if (error.status === 401) {
        els.settingsDialog.close();
        await refreshStatus();
        toast('管理员登录已过期，请重新登录后台后再试。');
      }
    } finally {
      setButtonBusy(els.saveDeployBtn, false);
    }
  }

  function safeLink(url, text, className = '') {
    if (!/^https?:\/\//i.test(String(url || ''))) return el('span', className, text);
    const link = el('a', className, text);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function deployStatusRow(label, valueNode) {
    const row = el('div', 'deploy-status-row');
    row.append(el('strong', '', label), valueNode);
    return row;
  }

  function renderDeployStatus(status) {
    els.deployStatusBox.replaceChildren();
    els.deployStatusBox.hidden = false;
    const github = status?.github || {};
    const railway = status?.railway || {};
    const localGit = status?.localGit || {};

    // GitHub
    const gitValue = el('div', 'deploy-status-value');
    if (github.configured) {
      const commit = github.latestCommit;
      if (commit) {
        gitValue.append(safeLink(commit.url || github.url, `${github.repo} @ ${github.branch} · ${commit.shortSha}`, ''));
        gitValue.append(el('span', '', commit.message || ''));
        gitValue.append(el('small', '', `${commit.author || '未知作者'} · ${formatDateTime(commit.date)} · ${github.private ? '私有仓库' : '公开仓库'}${github.tokenConfigured ? '' : ' · 未配置 Token（只能读取）'}`));
      } else {
        gitValue.append(safeLink(github.url, `${github.repo} @ ${github.branch}`));
        gitValue.append(el('small', '', '暂时没有读取到最新提交，请检查上面的错误提示。'));
      }
    } else {
      gitValue.append(el('span', '', '还没有配置 GitHub 仓库（owner/repo）'));
    }
    els.deployStatusBox.append(deployStatusRow('GitHub', gitValue));

    // Railway
    const railwayValue = el('div', 'deploy-status-value');
    if (railway.configured) {
      const dep = railway.latestDeployment;
      if (dep) {
        const statusText = String(dep.status || 'UNKNOWN').toUpperCase();
        const pillClass = statusText === 'SUCCESS'
          ? 'status-pill'
          : ['FAILED', 'CRASHED'].includes(statusText)
            ? 'status-pill is-error'
            : 'status-pill is-warn';
        railwayValue.append(el('span', pillClass, statusText));
        railwayValue.append(el('span', '', `最近部署 ${String(dep.id || '').slice(0, 8)} · ${formatDateTime(dep.createdAt)}`));
        const url = dep.staticUrl || dep.url || '';
        if (/^https?:\/\//i.test(url)) railwayValue.append(safeLink(url, url, ''));
      } else {
        railwayValue.append(el('span', '', '配置完整，但还没有查到部署记录'));
      }
      railwayValue.append(el('small', '', `Service ${String(railway.serviceId || '').slice(0, 8)} · Environment ${String(railway.environmentId || '').slice(0, 8)} · ${railway.tokenType === 'project' ? '项目令牌' : '账户令牌'}`));
    } else {
      const missing = [];
      if (!railway.tokenConfigured) missing.push('令牌');
      if (!railway.projectId) missing.push('Project ID');
      if (!railway.environmentId) missing.push('Environment ID');
      if (!railway.serviceId) missing.push('Service ID');
      railwayValue.append(el('span', '', `Railway 配置不完整：还缺 ${missing.join('、') || '配置'}`));
    }
    els.deployStatusBox.append(deployStatusRow('Railway', railwayValue));

    // Local Git
    const localValue = el('div', 'deploy-status-value');
    if (localGit.available) {
      const changes = Array.isArray(localGit.changes) ? localGit.changes : [];
      localValue.append(el('span', '', `本地 Git 可用 · ${changes.length} 个未提交修改 · ${localGit.ahead || 0} 个提交待推送`));
      if (localGit.head) localValue.append(el('small', '', `当前提交 ${localGit.head}`));
      if (changes.length) {
        localValue.append(el('small', '', `文件：${changes.slice(0, 6).map((item) => item.path).join('、')}${changes.length > 6 ? '…' : ''}`));
      }
    } else {
      localValue.append(el('span', '', '当前服务器不是本地 Git 工作区，只支持把 GitHub 最新提交部署到 Railway'));
    }
    els.deployStatusBox.append(deployStatusRow('本地代码', localValue));

    const errors = Array.isArray(status?.errors) ? status.errors : [];
    if (errors.length) {
      const box = el('div', 'deploy-status-errors');
      box.append(el('strong', '', '需要处理：'));
      const list = document.createElement('ul');
      for (const message of errors) list.append(el('li', '', message));
      box.append(list);
      els.deployStatusBox.append(box);
    }
  }

  async function refreshDeployStatus() {
    setFieldMessage(els.deployMsg, '');
    setButtonBusy(els.refreshDeployBtn, true, '读取中…');
    try {
      const data = await api('/api/ai/deploy/status');
      renderDeployStatus(data.status);
    } catch (error) {
      setFieldMessage(els.deployMsg, error.message, 'error');
      if (error.status === 401) {
        els.settingsDialog.close();
        await refreshStatus();
        toast('管理员登录已过期，请重新登录后台后再试。');
      }
    } finally {
      setButtonBusy(els.refreshDeployBtn, false);
    }
  }

  // ---------- 事件绑定 ----------
  function bindSecretToggle(button, input) {
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? '隐藏' : '显示';
    });
  }

  function bindEvents() {
    els.openSettingsBtn.addEventListener('click', () => openSettings('provider'));
    els.sidebarSettingsBtn.addEventListener('click', () => openSettings('provider'));
    els.configBannerBtn.addEventListener('click', () => openSettings('provider'));
    els.refreshStatusBtn.addEventListener('click', async () => {
      await refreshStatus({ notify: true });
      if (state.status?.authenticated) await loadConversations();
    });

    els.newChatBtn.addEventListener('click', () => startNewChat());
    els.sidebarOpenBtn.addEventListener('click', openSidebar);
    els.sidebarCloseBtn.addEventListener('click', closeSidebar);
    els.sidebarScrim.addEventListener('click', closeSidebar);

    els.suggestionGrid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-prompt]');
      if (!button) return;
      if (!state.status?.provider?.configured) {
        if (state.status?.admin) openSettings('provider');
        else toast('管理员还没有连接 AI 服务。');
        return;
      }
      sendMessage(button.dataset.prompt);
    });

    els.promptInput.addEventListener('input', () => {
      autoGrow();
      updateComposerState();
    });
    els.promptInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.shiftKey) return;
      if (event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!els.sendBtn.disabled) sendMessage(els.promptInput.value);
    });
    els.sendBtn.addEventListener('click', () => sendMessage(els.promptInput.value));

    els.messageList.addEventListener('click', async (event) => {
      const copyButton = event.target.closest('.md-copy');
      if (!copyButton) return;
      const code = copyButton.closest('.md-code')?.querySelector('pre code');
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code.textContent || '');
        const original = copyButton.textContent;
        copyButton.textContent = '已复制';
        setTimeout(() => {
          copyButton.textContent = original;
        }, 1500);
      } catch {
        toast('复制失败，请手动选择代码复制。');
      }
    });

    // 设置弹窗
    els.closeSettingsBtn.addEventListener('click', () => els.settingsDialog.close());
    els.settingsDialog.addEventListener('click', (event) => {
      if (event.target === els.settingsDialog) els.settingsDialog.close();
    });
    els.settingsTabs.addEventListener('click', (event) => {
      const button = event.target.closest('[data-tab]');
      if (!button) return;
      switchSettingsTab(button.dataset.tab);
    });
    els.providerSelect.addEventListener('change', () => {
      selectPreset(els.providerSelect.value);
    });
    if (els.backupPreset) els.backupPreset.addEventListener('change', syncBackupPresetFields);
    if (els.addBackupBtn) els.addBackupBtn.addEventListener('click', addBackup);
    if (els.prefAllowPublic) els.prefAllowPublic.addEventListener('change', savePrefs);
    if (els.addMemoryBtn) els.addMemoryBtn.addEventListener('click', addMemory);
    if (els.memoryInput) {
      els.memoryInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          addMemory();
        }
      });
    }
    if (els.refreshMemoryBtn) els.refreshMemoryBtn.addEventListener('click', refreshPersonal);
    if (els.clearMemoriesBtn) els.clearMemoriesBtn.addEventListener('click', clearMemories);
    if (els.clearAiDataBtn) els.clearAiDataBtn.addEventListener('click', clearAiData);
    els.saveProviderBtn.addEventListener('click', saveProviderConfig);
    els.testProviderBtn.addEventListener('click', testProviderConnection);
    els.saveDeployBtn.addEventListener('click', saveDeployConfig);
    els.refreshDeployBtn.addEventListener('click', refreshDeployStatus);
    bindSecretToggle(els.toggleProviderKeyBtn, els.providerApiKey);
    bindSecretToggle(els.toggleGithubTokenBtn, els.deployGithubToken);
    bindSecretToggle(els.toggleRailwayTokenBtn, els.deployRailwayToken);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && els.aiSidebar.classList.contains('is-open') && !els.settingsDialog.open) {
        closeSidebar();
      }
    });
  }

  async function init() {
    bindEvents();
    const status = await refreshStatus();
    if (!status) {
      els.signedOutView.hidden = false;
      els.aiApp.hidden = true;
      toast('连不上服务器，请稍后刷新页面重试。');
      return;
    }
    if (!status.authenticated) return;

    await loadConversations();
    const storedId = readStoredConversation();
    if (storedId && state.conversations.some((item) => item.id === storedId)) {
      await openConversation(storedId, { silent: true });
    } else {
      renderMessages();
      updateChatHeader();
    }

    if (location.hash === '#settings') openSettings('provider');
    else if (location.hash === '#deploy') openSettings('deploy');
    else if (location.hash === '#personal') openSettings('personal');
  }

  init().catch((error) => {
    console.error('小 AI 页面初始化失败：', error);
  });
})();
