// 智荐通 Content Script

(function () {
  // 如果有待粘贴内容，自动写入剪贴板
  chrome.storage.local.get('clipboardContent', (result) => {
    if (result.clipboardContent) {
      navigator.clipboard.writeText(result.clipboardContent).then(() => {
        console.log('[智荐通] 内容已复制到剪贴板，请 Ctrl+V 粘贴');
        chrome.storage.local.remove('clipboardContent');
      }).catch(() => {
        console.warn('[智荐通] 剪贴板写入失败，请手动复制');
      });
    }
  });

  const PLATFORM_MAP = {
    'www.zhihu.com': 'zhihu',
    'zhuanlan.zhihu.com': 'zhihu',
    'mp.sohu.com': 'sohu',
    'mp.toutiao.com': 'toutiao',
    'creator.xiaohongshu.com': 'xiaohongshu',
    'baijiahao.baidu.com': 'baijiahao',
    'mp.csdn.net': 'csdn',
  };

  const host = location.hostname;
  const platform = PLATFORM_MAP[host];
  if (!platform) return;

  setTimeout(() => detect(platform), 3000);
  setTimeout(() => detect(platform), 6000);
  setTimeout(() => detect(platform), 12000);
  setTimeout(() => tryAutoPublish(platform), 3500);
  setTimeout(() => tryAutoPublish(platform), 7000);
  setTimeout(() => tryAutoPublish(platform), 13000);

  function detect(platform) {
    const result = detectLogin(platform);
    chrome.runtime.sendMessage({
      type: 'PLATFORM_DETECTED',
      data: { host, platform, ...result },
    });
  }

  function detectLogin(platform) {
    switch (platform) {
      case 'zhihu': return detectZhihu();
      case 'sohu': return detectSohu();
      case 'toutiao': return detectToutiao();
      case 'xiaohongshu': return detectXiaohongshu();
      case 'baijiahao': return detectBaijiahao();
      case 'csdn': return detectCsdn();
      default: return { loggedIn: false, username: null, profileUrl: null };
    }
  }

  function detectZhihu() {
    const hasCookie = document.cookie.includes('z_c0=');

    const selectors = [
      '.AppHeader-profile',
      '.AppHeader-userInfo',
      '[data-za-detail-view-path-module="TopNavAccountMenu"]',
      '.TopNavBar-userInfo',
      'button[aria-label="个人主页"]',
      '.AppHeader .Avatar',
      'header .Avatar',
      'img.Avatar[alt]',
      '.GlobalSideBar-navItem[href="/people/"]',
      '[data-za-detail-view-path-module="Account"]',
    ];
    const found = selectors.some(s => document.querySelector(s));

    const hasLoginBtn = !!document.querySelector('button.SignContainer-switch, .SignContainer, .Login-content, [data-za-detail-view-path-module="SignUpAndLoginButton"]');
    const noLoginBtn = !hasLoginBtn;

    const loggedIn = hasCookie || found || noLoginBtn;

    let username = null;
    const avatarEl = document.querySelector('header img.Avatar[alt], .AppHeader .Avatar[alt]');
    if (avatarEl) username = avatarEl.getAttribute('alt')?.trim() || null;

    console.log('[智荐通] 知乎检测', { hasCookie, found, noLoginBtn, loggedIn, username });

    return {
      loggedIn,
      username,
      profileUrl: loggedIn ? 'https://www.zhihu.com/people/me' : null,
    };
  }

  function detectSohu() {
    const loggedIn = !!document.querySelector('.user-name, .header-user-name, .account-name') || document.cookie.includes('SUV=');
    return { loggedIn, username: null, profileUrl: null };
  }

  function detectToutiao() {
    const loggedIn = !!document.querySelector('.avatar-wrapper, .user-avatar, .byte-avatar') || document.cookie.includes('sso_uid=');
    return { loggedIn, username: null, profileUrl: null };
  }

  function detectXiaohongshu() {
    const loggedIn = !!document.querySelector('.user-info, .creator-header, .sidebar-user') || document.cookie.includes('customer-sso-sid=');
    return { loggedIn, username: null, profileUrl: null };
  }

  function detectBaijiahao() {
    const loggedIn = !!document.querySelector('.user-info, .account-info, .cheetah-header-user') || document.cookie.includes('BDUSS=');
    return { loggedIn, username: null, profileUrl: null };
  }

  function detectCsdn() {
    const loggedIn = !!document.querySelector('.csdn-toolbar .hasAvatar, .user-info, .toolbar-btn-logined') || document.cookie.includes('UserName=');
    return { loggedIn, username: null, profileUrl: null };
  }

  let autoPublishStarted = false;

  async function tryAutoPublish(platform) {
    if (autoPublishStarted) return;

    try {
      let task = null;

      const stored = await chrome.storage.local.get('activePublishTask');
      if (stored.activePublishTask && stored.activePublishTask.platform === platform) {
        const age = Date.now() - (stored.activePublishTask.createdAt || 0);
        if (age < 15 * 60 * 1000) {
          task = stored.activePublishTask;
          await chrome.storage.local.remove('activePublishTask');
          console.log('[智荐通] 从 storage 获取到发布任务:', task.title?.slice(0, 30));
        }
      }

      if (!task) {
        const taskRes = await sendMessage({
          type: 'GET_ACTIVE_PUBLISH_TASK',
          platform,
        });
        if (!taskRes?.ok || !taskRes?.data) return;
        task = taskRes.data;
      }

      autoPublishStarted = true;
      const login = detectLogin(platform);
      if (!login.loggedIn) {
        await sendMessage({
          type: 'AUTO_PUBLISH_RESULT',
          data: {
            publicationId: task.publicationId,
            success: false,
            manualRequired: true,
            errorMsg: '账号未登录，请先登录后再发布',
          },
        });
        showAssistNotice('检测到未登录，请先登录，登录后可直接发布。');
        return;
      }

      const filled = await fillForm(platform, task);
      if (!filled) {
        await sendMessage({
          type: 'AUTO_PUBLISH_RESULT',
          data: {
            publicationId: task.publicationId,
            success: false,
            manualRequired: true,
            errorMsg: '自动填充失败，请手动粘贴发布',
          },
        });
        showAssistNotice('自动填充失败，请手动粘贴并发布。');
        return;
      }

      const clicked = clickPublish(platform);
      if (!clicked) {
        await sendMessage({
          type: 'AUTO_PUBLISH_RESULT',
          data: {
            publicationId: task.publicationId,
            success: false,
            manualRequired: true,
            errorMsg: '自动点击发布失败，请手动确认发布',
          },
        });
        showAssistNotice('内容已自动填充，请手动点发布。');
        return;
      }

      const successInfo = await waitForPublishSuccess(platform);
      if (successInfo.success) {
        await sendMessage({
          type: 'AUTO_PUBLISH_RESULT',
          data: {
            publicationId: task.publicationId,
            success: true,
            url: successInfo.url || location.href,
          },
        });
      } else {
        await sendMessage({
          type: 'AUTO_PUBLISH_RESULT',
          data: {
            publicationId: task.publicationId,
            success: false,
            manualRequired: true,
            errorMsg: '已尝试自动发布，请人工确认是否成功',
          },
        });
        showAssistNotice('已尝试自动发布，请确认是否发布成功。');
      }
    } catch (err) {
      console.warn('[智荐通] 自动发布流程异常:', err);
    }
  }

  function fillForm(platform, task) {
    const cfg = getPlatformConfig(platform);
    if (!cfg) return Promise.resolve(false);

    const titleOk = fillTitle(cfg.titleSelectors, task.title || '');
    const bodyOk = fillBody(cfg.editorSelectors, task.contentHtml || task.content || '');
    return Promise.resolve(titleOk && bodyOk);
  }

  function fillTitle(selectors, title) {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (!el) continue;

      if (typeof el.value === 'string') {
        el.focus();
        el.value = title;
        fireInputEvents(el);
        return true;
      }
      if (el.isContentEditable) {
        el.focus();
        el.textContent = title;
        fireInputEvents(el);
        return true;
      }
    }
    return false;
  }

  function fillBody(selectors, content) {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (!el) continue;

      if (el.isContentEditable) {
        el.focus();
        el.innerHTML = content;
        fireInputEvents(el);
        return true;
      }
      if (typeof el.value === 'string') {
        el.focus();
        el.value = htmlToText(content);
        fireInputEvents(el);
        return true;
      }
    }
    return false;
  }

  function clickPublish(platform) {
    const cfg = getPlatformConfig(platform);
    if (!cfg) return false;

    for (const selector of cfg.publishSelectors) {
      const btn = document.querySelector(selector);
      if (!btn) continue;
      if (btn.disabled) continue;
      if (!isVisible(btn)) continue;
      btn.click();
      console.log('[智荐通] 点击发布按钮:', selector);
      return true;
    }

    const allBtns = document.querySelectorAll('button');
    for (const btn of allBtns) {
      const text = btn.textContent?.trim();
      if (text === '发布' && !btn.disabled && isVisible(btn)) {
        btn.click();
        console.log('[智荐通] 通过文本匹配点击发布按钮');
        return true;
      }
    }
    console.warn('[智荐通] 未找到发布按钮');
    return false;
  }

  async function waitForPublishSuccess(platform) {
    const successPatterns = getPlatformSuccessPatterns(platform);
    for (let i = 0; i < 6; i++) {
      await sleep(2000);
      const url = location.href || '';
      const bodyText = document.body?.innerText || '';

      const matchedByUrl = successPatterns.url.some((p) => p.test(url));
      const matchedByText = successPatterns.text.some((p) => p.test(bodyText));
      if (matchedByUrl || matchedByText) {
        return { success: true, url };
      }
    }
    return { success: false };
  }

  function getPlatformConfig(platform) {
    const common = {
      titleSelectors: [
        'input[placeholder*="标题"]',
        'input[placeholder*="请输入标题"]',
        'textarea[placeholder*="标题"]',
        '[contenteditable="true"][data-placeholder*="标题"]',
      ],
      editorSelectors: [
        '[contenteditable="true"][role="textbox"]',
        '[contenteditable="true"].ql-editor',
        '.ProseMirror[contenteditable="true"]',
        '[contenteditable="true"]',
        'textarea',
      ],
      publishSelectors: [
        'button[type="submit"]',
        'button.publish',
        'button[class*="publish"]',
      ],
    };

    const byPlatform = {
      zhihu: {
        titleSelectors: ['input[placeholder="请输入标题（建议30字以内）"]', ...common.titleSelectors],
        editorSelectors: ['.DraftEditor-root [contenteditable="true"]', '.RichTextEditor [contenteditable="true"]', ...common.editorSelectors],
        publishSelectors: ['button.PublishPanel-stepOneBtn', 'button[class*="Publish"]', 'button.Button--primary', ...common.publishSelectors],
      },
      sohu: common,
      toutiao: common,
      xiaohongshu: common,
      baijiahao: common,
      csdn: common,
    };

    return byPlatform[platform] || common;
  }

  function getPlatformSuccessPatterns(platform) {
    const map = {
      zhihu: {
        url: [/zhuanlan\.zhihu\.com\/p\/\d+/i],
        text: [/发布成功/i, /已发布/i],
      },
      sohu: {
        url: [/mp\.sohu\.com/i],
        text: [/发布成功/i, /提交成功/i],
      },
      toutiao: {
        url: [/mp\.toutiao\.com/i],
        text: [/发布成功/i, /提交成功/i],
      },
      xiaohongshu: {
        url: [/xiaohongshu\.com/i],
        text: [/发布成功/i, /提交成功/i],
      },
      baijiahao: {
        url: [/baijiahao\.baidu\.com/i],
        text: [/发布成功/i, /提交成功/i],
      },
      csdn: {
        url: [/csdn\.net/i],
        text: [/发布成功/i, /提交成功/i],
      },
    };
    return map[platform] || { url: [], text: [/发布成功/i, /提交成功/i] };
  }

  function fireInputEvents(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
  }

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function htmlToText(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return div.innerText || '';
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function sendMessage(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (res) => resolve(res));
    });
  }

  function showAssistNotice(text) {
    const id = 'zjt-auto-publish-tip';
    if (document.getElementById(id)) return;
    const box = document.createElement('div');
    box.id = id;
    box.textContent = text;
    box.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:16px',
      'z-index:2147483647',
      'padding:10px 12px',
      'border-radius:8px',
      'font-size:12px',
      'color:#fff',
      'background:rgba(15,23,42,.9)',
      'box-shadow:0 6px 20px rgba(0,0,0,.25)',
      'max-width:320px',
    ].join(';');
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 6000);
  }
})();
