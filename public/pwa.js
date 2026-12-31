/*! G5-3 聊天室 · PWA 辅助脚本
 *
 *  由 index.html 用 <script src="/pwa.js" defer></script> 引入，负责：
 *    1. 注册 Service Worker（/sw.js，scope 为 /），并监听新版本；
 *    2. 监听 beforeinstallprompt，提供「安装到手机 / 添加到桌面」入口（#pwaInstallBtn）；
 *       iOS Safari 没有这个事件，改为显示一次「分享 → 添加到主屏幕」的小提示；
 *    3. 监听 online / offline，显示顶部细条 #pwaNetBar；
 *    4. Service Worker 更新后显示「页面已更新，点击刷新」。
 *
 *  管好边界：这里不申请 Notification 权限、也不订阅 Web Push —— 离线通知仍然只由 app.js 的开关负责。
 *
 *  pwa.js 自己创建（都是 pwa- 前缀的 class）：
 *    #pwaNetBar.pwa-net-bar
 *    #pwaUi.pwa-ui  （右下角的小卡片容器）
 *      #pwaInstallCard.pwa-install-card -> #pwaInstallBtn / #pwaInstallClose
 *      #pwaIosHint.pwa-ios-hint
 *      #pwaUpdateBar.pwa-update-bar   （整条是一个按钮：页面已更新，点击刷新）
 *      #pwaToast.pwa-toast
 *  如果页面里已经有 #pwaInstallBtn（比如主页面在设置面板里放了一个），就不再创建浮动卡片，
 *  只负责接管它的点击（promptInstall）。
 *
 *  对外小 API：window.g53PWA = { isStandalone(), canInstall(), promptInstall(), dismissInstall(), checkForUpdate() }
 */
(function () {
  'use strict';

  var doc = document;
  var win = window;

  var SW_URL = '/sw.js';
  var SW_SCOPE = '/';

  var INSTALL_DISMISS_KEY = 'g53-pwa-install-dismissed'; // 用户关掉安装提示的时间戳（7 天内不再主动弹）
  var IOS_HINT_KEY = 'g53-pwa-ios-hint'; // iOS 添加到主屏幕提示，显示一次后 7 天内不再弹
  var INSTALLED_KEY = 'g53-pwa-installed'; // 已经装过（appinstalled 事件）
  var SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

  var ICON_INSTALL =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 19.5h15"/></svg>';
  var ICON_SHARE =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M8.5 6.5 12 3l3.5 3.5"/><path d="M5 11v8.5h14V11"/></svg>';

  // ---------- 小工具 ----------

  function storageGet(key) {
    try {
      return win.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      win.localStorage.setItem(key, value);
    } catch (error) {
      /* 隐私模式 / 禁用存储：忽略，最多是提示多出现几次 */
    }
  }

  /** 这个键是不是还在“7 天冷静期”里。 */
  function isSuppressed(key) {
    var until = Number(storageGet(key) || 0);
    return until > Date.now();
  }

  function suppressFor(key, ms) {
    storageSet(key, String(Date.now() + ms));
  }

  function make(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /** 把一段固定的 SVG 常量塞进图标容器（不涉及任何外部/用户数据）。 */
  function setIcon(node, svg) {
    try {
      node.innerHTML = svg;
    } catch (error) {
      /* ignore */
    }
  }

  /** 是否已经以“独立 App”的方式打开（已安装）。 */
  function isStandalone() {
    try {
      if (win.matchMedia) {
        if (win.matchMedia('(display-mode: standalone)').matches) return true;
        if (win.matchMedia('(display-mode: minimal-ui)').matches) return true;
        if (win.matchMedia('(display-mode: window-controls-overlay)').matches) return true;
      }
      if (win.navigator.standalone === true) return true; // iOS Safari
    } catch (error) {
      /* ignore */
    }
    return false;
  }

  function isIos() {
    var nav = win.navigator || {};
    var ua = nav.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    // iPadOS 13+ 的 Safari 会把自己伪装成 Mac；用触摸点数区分。
    return nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1;
  }

  // ---------- 右下角小卡片容器（#pwaUi） ----------

  function getUiRoot() {
    if (!doc.body) return null;
    var root = doc.getElementById('pwaUi');
    if (!root) {
      root = make('div', 'pwa-ui');
      root.id = 'pwaUi';
      doc.body.appendChild(root);
    }
    return root;
  }

  function showToast(text, ms) {
    if (!doc.body) return;
    var root = getUiRoot();
    if (!root) return;
    var toast = doc.getElementById('pwaToast');
    if (!toast || !toast.isConnected) {
      toast = make('div', 'pwa-toast');
      toast.id = 'pwaToast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      root.appendChild(toast);
    }
    toast.textContent = text;
    toast.hidden = false;
    win.clearTimeout(showToast._timer);
    showToast._timer = win.setTimeout(
      function () {
        if (toast) toast.hidden = true;
      },
      typeof ms === 'number' ? ms : 4200,
    );
  }

  // ---------- 顶部离线状态条（#pwaNetBar） ----------

  var netBar = null;
  var netBarTimer = 0;
  var wasOffline = false;

  function showNetBar(online) {
    if (!doc.body) return;
    if (!netBar || !netBar.isConnected) {
      netBar = doc.getElementById('pwaNetBar') || make('div', 'pwa-net-bar');
      netBar.id = 'pwaNetBar';
      netBar.setAttribute('role', 'status');
      netBar.setAttribute('aria-live', 'polite');
      doc.body.appendChild(netBar);
    }
    win.clearTimeout(netBarTimer);
    netBar.textContent = online ? '已恢复连接' : '已离线，消息可能延迟';
    netBar.className = 'pwa-net-bar ' + (online ? 'pwa-net-bar--online' : 'pwa-net-bar--offline');
    netBar.hidden = false;
    if (online) {
      netBarTimer = win.setTimeout(function () {
        if (netBar) netBar.hidden = true;
      }, 2600);
    }
  }

  function handleOffline() {
    wasOffline = true;
    showNetBar(false);
  }

  function handleOnline() {
    if (!wasOffline) return; // 本来就在线：不用特意提示“已恢复连接”
    wasOffline = false;
    showNetBar(true);
  }

  // ---------- 安装到手机 ----------

  var deferredPrompt = null; // 保存 beforeinstallprompt 事件，等用户点按钮时再 prompt()
  var pageInstallBtn = null; // 页面自带的 #pwaInstallBtn（如果有）
  var installCard = null; // pwa.js 自己创建的小卡片

  function isInstalledHint() {
    return isStandalone() || Boolean(storageGet(INSTALLED_KEY));
  }

  function hideInstallCard() {
    if (installCard) installCard.hidden = true;
  }

  /** 创建右下角的浮动安装小卡（仅当页面里没有 #pwaInstallBtn 时才用）。 */
  function ensureInstallCard() {
    if (installCard && installCard.isConnected) return installCard;
    var root = getUiRoot();
    if (!root) return null;

    installCard = make('div', 'pwa-install-card');
    installCard.id = 'pwaInstallCard';
    installCard.setAttribute('role', 'region');
    installCard.setAttribute('aria-label', '安装到手机');

    var icon = make('span', 'pwa-install-icon');
    setIcon(icon, ICON_INSTALL);

    var textBox = make('span', 'pwa-install-text');
    textBox.appendChild(make('strong', 'pwa-install-title', '安装到手机'));
    textBox.appendChild(make('span', 'pwa-install-sub', '像 App 一样打开五三聊天室'));

    var installBtn = make('button', 'pwa-install-btn', '安装');
    installBtn.id = 'pwaInstallBtn';
    installBtn.type = 'button';
    installBtn.addEventListener('click', function () {
      requestInstall();
    });

    var closeBtn = make('button', 'pwa-install-close', '×');
    closeBtn.id = 'pwaInstallClose';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '暂时不安装');
    closeBtn.title = '暂时不安装';
    closeBtn.addEventListener('click', function () {
      dismissInstall();
    });

    installCard.appendChild(icon);
    installCard.appendChild(textBox);
    installCard.appendChild(installBtn);
    installCard.appendChild(closeBtn);
    root.appendChild(installCard);
    return installCard;
  }

  function showInstallCard() {
    if (isInstalledHint()) return;
    if (pageInstallBtn) {
      // 页面自己放了按钮：把它亮出来就行，不另造浮动卡片。
      pageInstallBtn.hidden = false;
      return;
    }
    var card = ensureInstallCard();
    if (card) card.hidden = false;
  }

  /** 用户关掉安装提示：记下时间，7 天内不再主动弹。 */
  function dismissInstall() {
    suppressFor(INSTALL_DISMISS_KEY, SEVEN_DAYS);
    hideInstallCard();
  }

  /** 真正去调浏览器的安装弹窗；返回是否成功发起。 */
  function requestInstall() {
    if (isStandalone()) return false;
    if (!deferredPrompt) {
      if (isIos()) {
        showIosHint(true);
        return false;
      }
      if (storageGet(INSTALLED_KEY)) {
        showToast('已经安装过啦：到手机主屏幕找「五三聊天室」图标就能打开。');
        return false;
      }
      showToast('这个浏览器不支持一键安装：可以在浏览器菜单里选“安装应用”或“添加到主屏幕”。');
      return false;
    }

    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      promptEvent.prompt();
    } catch (error) {
      showToast('安装弹窗没有打开，可以刷新页面再试一次。');
      return false;
    }
    try {
      Promise.resolve(promptEvent.userChoice)
        .then(function (choice) {
          var outcome = choice && choice.outcome;
          hideInstallCard();
          if (outcome === 'accepted') {
            storageSet(INSTALLED_KEY, '1');
            showToast('已开始安装，稍等片刻就能在主屏幕看到「五三聊天室」啦。');
          } else {
            // 用户点了“取消”：7 天内不再主动弹卡片（页面自带的按钮仍然可以再点）。
            suppressFor(INSTALL_DISMISS_KEY, SEVEN_DAYS);
          }
        })
        .catch(function () {
          hideInstallCard();
        });
    } catch (error) {
      hideInstallCard();
    }
    return true;
  }

  // ---------- iOS：没有 beforeinstallprompt，给一次「分享 → 添加到主屏幕」的提示 ----------

  var iosHint = null;

  function showIosHint(force) {
    if (isStandalone()) return;
    if (iosHint && iosHint.isConnected) return;
    var root = getUiRoot();
    if (!root) return;

    iosHint = make('div', 'pwa-ios-hint');
    iosHint.id = 'pwaIosHint';
    iosHint.setAttribute('role', 'note');

    var icon = make('span', 'pwa-ios-icon');
    setIcon(icon, ICON_SHARE);

    var textBox = make('span', 'pwa-ios-text');
    textBox.appendChild(make('strong', 'pwa-ios-title', '把五三聊天室添加到主屏幕'));
    textBox.appendChild(make('span', 'pwa-ios-sub', '在 Safari 点「分享」→「添加到主屏幕」'));

    var ok = make('button', 'pwa-ios-close', '知道了');
    ok.type = 'button';
    ok.addEventListener('click', function () {
      if (iosHint) iosHint.hidden = true;
    });

    iosHint.appendChild(icon);
    iosHint.appendChild(textBox);
    iosHint.appendChild(ok);
    root.appendChild(iosHint);

    // 自动弹的提示“显示一次，7 天内不再弹”；用户主动点安装按钮触发的（force）不记。
    if (!force) suppressFor(IOS_HINT_KEY, SEVEN_DAYS);
  }

  function scheduleIosHint() {
    if (!isIos() || isStandalone()) return;
    if (storageGet(INSTALLED_KEY)) return;
    if (isSuppressed(IOS_HINT_KEY) || isSuppressed(INSTALL_DISMISS_KEY)) return;
    win.setTimeout(function () {
      // 等 2.8 秒再出现，不打断刚打开页面的人；这期间用户可能已经点了安装/关掉了。
      if (isSuppressed(IOS_HINT_KEY) || isSuppressed(INSTALL_DISMISS_KEY) || isStandalone()) return;
      showIosHint(false);
    }, 2800);
  }

  // ---------- Service Worker 注册 + 更新提示 ----------

  var swRegistration = null;
  var hadController = false;
  var updateReloading = false;

  function showUpdateBar() {
    if (!doc.body) return;
    if (updateReloading) return;
    var root = getUiRoot();
    if (!root) return;
    var bar = doc.getElementById('pwaUpdateBar');
    if (!bar || !bar.isConnected) {
      // 整条就是一个按钮：文案“页面已更新，点击刷新”本身就是点击提示。
      bar = make('button', 'pwa-update-bar', '页面已更新，点击刷新');
      bar.id = 'pwaUpdateBar';
      bar.type = 'button';
      bar.addEventListener('click', applyUpdate);
      root.appendChild(bar);
    }
    bar.hidden = false;
  }

  function applyUpdate() {
    if (updateReloading) return;
    updateReloading = true;
    var waiting = null;
    try {
      waiting = (swRegistration && swRegistration.waiting) || null;
    } catch (error) {
      waiting = null;
    }
    if (waiting) {
      // 让等待中的新版本立刻接管；接管后会触发 controllerchange，在那边刷新。
      try {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch (error) {
        win.location.reload();
      }
      return;
    }
    win.location.reload();
  }

  function onControllerChange() {
    if (updateReloading) {
      win.location.reload();
      return;
    }
    if (!hadController) {
      // 第一次安装：Service Worker 刚接管这个页面，不算“更新”。
      hadController = true;
      return;
    }
    // 之前就有 Service Worker，现在换了一个新的 —— 说明有新版本。
    showUpdateBar();
  }

  function watchRegistration(reg) {
    if (!reg) return;
    try {
      if (reg.waiting && win.navigator.serviceWorker.controller) showUpdateBar();
      reg.addEventListener('updatefound', function () {
        var installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', function () {
          if (installing.state === 'installed' && win.navigator.serviceWorker.controller) {
            showUpdateBar();
          }
        });
      });
    } catch (error) {
      /* ignore */
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in win.navigator)) return;
    if (win.location.protocol !== 'https:' && win.location.protocol !== 'http:') return; // file: 等协议不注册
    if (win.isSecureContext === false) return; // http 局域网地址没有 SW，安静跳过

    var container = win.navigator.serviceWorker;
    hadController = Boolean(container.controller);
    try {
      container.addEventListener('controllerchange', onControllerChange);
    } catch (error) {
      /* ignore */
    }

    try {
      container
        .register(SW_URL, { scope: SW_SCOPE, updateViaCache: 'none' })
        .then(function (reg) {
          swRegistration = reg;
          watchRegistration(reg);
          // 浏览器自己最多 24 小时才查一次更新；页面重新回到前台时顺手查一下。
          doc.addEventListener('visibilitychange', function () {
            if (doc.visibilityState === 'visible' && swRegistration && typeof swRegistration.update === 'function') {
              try {
                var pending = swRegistration.update();
                if (pending && typeof pending.catch === 'function') pending.catch(function () {});
              } catch (error) {
                /* ignore */
              }
            }
          });
        })
        .catch(function (error) {
          // 注册失败（不支持、被禁用、证书问题…）只记一条警告，不影响页面其它功能。
          if (win.console && typeof win.console.warn === 'function') {
            win.console.warn('Service Worker 注册失败：', (error && error.message) || error);
          }
        });
    } catch (error) {
      if (win.console && typeof win.console.warn === 'function') {
        win.console.warn('Service Worker 注册失败：', (error && error.message) || error);
      }
    }
  }

  // ---------- 初始化 ----------

  function init() {
    // 页面自带的安装按钮（如果主页面放了的话）——先认出来，后面只接管点击，不另造卡片。
    pageInstallBtn = doc.getElementById('pwaInstallBtn');
    if (pageInstallBtn) {
      pageInstallBtn.addEventListener('click', function () {
        requestInstall();
      });
    }

    win.addEventListener('offline', handleOffline);
    win.addEventListener('online', handleOnline);
    if (win.navigator && win.navigator.onLine === false) handleOffline();

    win.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      storageSet(INSTALLED_KEY, '1');
      hideInstallCard();
      if (iosHint) iosHint.hidden = true;
      showToast('已安装到手机，可以在主屏幕找到「五三聊天室」。');
    });

    scheduleIosHint();
    registerServiceWorker();
  }

  // beforeinstallprompt 可能来得比较早，这两个监听在脚本一执行就挂上，不等 DOMContentLoaded。
  win.addEventListener('beforeinstallprompt', function (event) {
    // 拦下浏览器自带的小信息条，改成我们自己的“安装到手机”小卡片。
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    deferredPrompt = event;
    if (isInstalledHint()) return;
    if (isSuppressed(INSTALL_DISMISS_KEY)) return;
    showInstallCard();
  });

  // 有页面脚本可能在我们之后才插入 #pwaInstallBtn：暴露 promptInstall 给它们用。
  win.g53PWA = {
    isStandalone: isStandalone,
    canInstall: function () {
      return Boolean(deferredPrompt);
    },
    promptInstall: requestInstall,
    dismissInstall: dismissInstall,
    checkForUpdate: function () {
      if (swRegistration && typeof swRegistration.update === 'function') {
        try {
          var pending = swRegistration.update();
          if (pending && typeof pending.catch === 'function') pending.catch(function () {});
        } catch (error) {
          /* ignore */
        }
      }
    },
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
