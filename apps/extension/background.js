const DEFAULT_API_BASE = 'http://localhost:3001/api/v1';
const POLL_INTERVAL_MS = 10_000;

let apiBase = DEFAULT_API_BASE;
let extensionToken = '';
let configReady = false;
let activePublishTask = null;

// ===================== 初始化（每次 service worker 启动都加载）=====================

function loadConfig() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['apiBase', 'extensionToken'], (result) => {
      if (result.apiBase) apiBase = result.apiBase;
      if (result.extensionToken) extensionToken = result.extensionToken;
      configReady = true;
      resolve();
    });
  });
}

const configPromise = loadConfig();

chrome.runtime.onInstalled.addListener(() => {
  loadConfig();
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.apiBase) apiBase = changes.apiBase.newValue || DEFAULT_API_BASE;
  if (changes.extensionToken) extensionToken = changes.extensionToken.newValue || '';
});

// ===================== 轮询任务 =====================

chrome.alarms.create('poll-tasks', { periodInMinutes: POLL_INTERVAL_MS / 60_000 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'poll-tasks') {
    await pollTasks();
  }
});

async function pollTasks() {
  await configPromise;
  if (!extensionToken) return;

  try {
    const res = await fetch(`${apiBase}/extension/plugin/heartbeat`, {
      headers: { 'X-Extension-Token': extensionToken },
    });
    const json = await res.json();
    if (!json.success || !json.data.tasks.length) return;

    const tasks = json.data.tasks;
    updateBadge(tasks.length);

    chrome.storage.local.set({ pendingTasks: tasks });
  } catch (err) {
    console.error('[智荐通] 轮询失败:', err.message);
  }
}

function updateBadge(count) {
  if (count > 0) {
    chrome.action.setBadgeText({ text: String(count) });
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

// ===================== 消息处理（popup / content script）=====================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATUS') {
    sendResponse({ token: extensionToken, apiBase });
    return true;
  }

  if (message.type === 'SAVE_CONFIG') {
    extensionToken = message.token || '';
    apiBase = message.apiBase || DEFAULT_API_BASE;
    chrome.storage.local.set({ extensionToken, apiBase });
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === 'POLL_NOW') {
    pollTasks().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'ACK_TASK') {
    ackTask(message.publicationId).then(sendResponse);
    return true;
  }

  if (message.type === 'EXEC_TASK') {
    execTask(message.publicationId, message.platform).then(sendResponse);
    return true;
  }

  if (message.type === 'GET_ACTIVE_PUBLISH_TASK') {
    const senderTabId = sender?.tab?.id;
    if (!activePublishTask || !senderTabId) {
      sendResponse({ ok: false });
      return true;
    }

    const expired = Date.now() - activePublishTask.createdAt > 15 * 60 * 1000;
    const sameTab = activePublishTask.tabId === senderTabId;
    const samePlatform = activePublishTask.platform === message.platform;
    if (expired || !sameTab || !samePlatform) {
      sendResponse({ ok: false });
      return true;
    }

    sendResponse({
      ok: true,
      data: {
        publicationId: activePublishTask.publicationId,
        platform: activePublishTask.platform,
        title: activePublishTask.title,
        content: activePublishTask.content,
        contentHtml: activePublishTask.contentHtml,
      },
    });
    return true;
  }

  if (message.type === 'AUTO_PUBLISH_RESULT') {
    handleAutoPublishResult(message.data).then(sendResponse);
    return true;
  }

  if (message.type === 'REPORT_RESULT') {
    reportResult(message.data).then(sendResponse);
    return true;
  }

  if (message.type === 'REPORT_ACCOUNT') {
    reportAccountStatus(message.data).then(sendResponse);
    return true;
  }

  if (message.type === 'PLATFORM_DETECTED') {
    handlePlatformDetected(message.data).then(() => {
      sendResponse({ ok: true });
    }).catch((err) => {
      console.error('[智荐通] handlePlatformDetected error:', err);
      sendResponse({ ok: false });
    });
    return true;
  }
});

// ===================== API 调用 =====================

async function ackTask(publicationId) {
  try {
    const res = await fetch(`${apiBase}/extension/plugin/ack-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Extension-Token': extensionToken },
      body: JSON.stringify({ publicationId }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: { message: err.message } };
  }
}

async function reportResult(data) {
  try {
    const res = await fetch(`${apiBase}/extension/plugin/publish-result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Extension-Token': extensionToken },
      body: JSON.stringify(data),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: { message: err.message } };
  }
}

async function reportAccountStatus(data) {
  try {
    const res = await fetch(`${apiBase}/extension/plugin/account-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Extension-Token': extensionToken },
      body: JSON.stringify(data),
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: { message: err.message } };
  }
}

const PLATFORM_LOGIN_COOKIES = {
  zhihu:       { url: 'https://www.zhihu.com', names: ['z_c0'] },
  sohu:        { url: 'https://mp.sohu.com', names: ['SUV', 'passport'] },
  toutiao:     { url: 'https://mp.toutiao.com', names: ['passport_csrf_token', 'sso_uid', 'ttwid', 'sid_tt'] },
  xiaohongshu: { url: 'https://creator.xiaohongshu.com', names: ['customer-sso-sid', 'customerClientId'] },
  baijiahao:   { url: 'https://baijiahao.baidu.com', names: ['BDUSS', 'BDUSS_BFESS'] },
  csdn:        { url: 'https://mp.csdn.net', names: ['UserName', 'UserToken'] },
};

async function checkLoginCookie(platform) {
  const cfg = PLATFORM_LOGIN_COOKIES[platform];
  if (!cfg) return null;
  try {
    for (const name of cfg.names) {
      const cookie = await chrome.cookies.get({ url: cfg.url, name });
      if (cookie) return true;
    }
    return false;
  } catch {
    return null;
  }
}

async function handlePlatformDetected(data) {
  await configPromise;
  if (!extensionToken || !data?.platform) {
    console.warn('[智荐通] 跳过回报：token 为空或 platform 缺失', { hasToken: !!extensionToken, platform: data?.platform });
    return;
  }

  try {
    const cookieLoggedIn = await checkLoginCookie(data.platform);
    const loggedIn = cookieLoggedIn === true || data.loggedIn;
    console.log(`[智荐通] ${data.platform} 登录判定: cookie=${cookieLoggedIn}, contentScript=${data.loggedIn}, final=${loggedIn}`);

    const accRes = await fetch(`${apiBase}/extension/plugin/accounts-by-platform?platform=${data.platform}`, {
      headers: { 'X-Extension-Token': extensionToken },
    });
    const accJson = await accRes.json();
    if (!accJson.success || !accJson.data?.length) {
      console.log(`[智荐通] ${data.platform} 没有关联账号，跳过回报`);
      return;
    }

    const newStatus = loggedIn ? 'CONNECTED' : 'EXPIRED';

    for (const acc of accJson.data) {
      const result = await reportAccountStatus({
        accountId: acc.id,
        status: newStatus,
        username: data.username || undefined,
        profileUrl: data.profileUrl || undefined,
      });
      console.log(`[智荐通] 回报 ${acc.displayName} 状态: ${newStatus}`, result);
    }

    console.log(`[智荐通] ${data.platform} 登录状态已回报: ${newStatus}`);
  } catch (err) {
    console.error('[智荐通] 回报登录状态失败:', err.message);
  }
}

// ===================== 执行发布任务 =====================

const PUBLISH_URLS = {
  zhihu: 'https://zhuanlan.zhihu.com/write',
  sohu: 'https://mp.sohu.com/mpfe/v3/main/new-article',
  toutiao: 'https://mp.toutiao.com/profile_v4/graphic/publish',
  xiaohongshu: 'https://creator.xiaohongshu.com/publish/publish',
  baijiahao: 'https://baijiahao.baidu.com/builder/rc/edit',
  csdn: 'https://mp.csdn.net/mp_blog/creation/editor',
};

async function fetchTaskDetail(publicationId) {
  const url = `${apiBase}/extension/plugin/task/${publicationId}`;
  console.log(`[智荐通] fetchTaskDetail: url=${url}, token=${extensionToken?.slice(0, 8)}...`);
  try {
    const res = await fetch(url, {
      headers: { 'X-Extension-Token': extensionToken },
    });
    console.log(`[智荐通] fetchTaskDetail: status=${res.status}`);
    const json = await res.json();
    console.log(`[智荐通] fetchTaskDetail: success=${json.success}`);
    if (json.success) return json.data;
    console.error(`[智荐通] fetchTaskDetail: API error:`, json.error);
  } catch (err) {
    console.error('[智荐通] fetchTaskDetail 失败:', err.message, err.stack);
  }
  return null;
}

async function execTask(publicationId, platform) {
  try {
    await configPromise;
    console.log(`[智荐通] execTask 开始: pubId=${publicationId}, platform=${platform}, apiBase=${apiBase}, hasToken=${!!extensionToken}`);

    // 先获取任务详情（包含文章标题和正文）
    const task = await fetchTaskDetail(publicationId);
    console.log(`[智荐通] fetchTaskDetail 结果:`, task ? `title=${task.title?.slice(0, 30)}` : 'NULL');
    if (!task) {
      return { ok: false, error: '获取任务详情失败，请检查插件是否已配置 Token' };
    }

    // 领取任务
    const ackRes = await ackTask(publicationId);
    if (!ackRes?.success) {
      console.warn('[智荐通] ack 失败（可能已被领取），继续执行:', ackRes?.error?.message);
    }

    const title = task.title || '';
    const bodyText = task.content || '';
    const bodyHtml = task.contentHtml || '';
    const pubPlatform = platform || task.platform;

    const url = PUBLISH_URLS[pubPlatform] || PUBLISH_URLS['zhihu'];
    const tab = await chrome.tabs.create({ url });
    activePublishTask = {
      publicationId,
      platform: pubPlatform,
      title,
      content: bodyText,
      contentHtml: bodyHtml,
      tabId: tab.id,
      createdAt: Date.now(),
    };

    console.log(`[智荐通] 已打开 ${pubPlatform} 发布页, tabId=${tab.id}, 标题="${title.slice(0, 30)}"`);

    // 清理 pendingTasks 缓存
    const stored = await chrome.storage.local.get('pendingTasks');
    const allTasks = (stored.pendingTasks || []).filter(t => t.publicationId !== publicationId);
    await chrome.storage.local.set({ pendingTasks: allTasks });
    updateBadge(allTasks.length);

    return { ok: true };
  } catch (err) {
    console.error('[智荐通] execTask 失败:', err);
    return { ok: false, error: err.message };
  }
}

async function handleAutoPublishResult(data) {
  try {
    if (!data?.publicationId || !activePublishTask) return { ok: false };
    if (data.publicationId !== activePublishTask.publicationId) return { ok: false };

    if (data.success) {
      const result = await reportResult({
        publicationId: data.publicationId,
        success: true,
        url: data.url || undefined,
        errorMsg: '',
      });
      activePublishTask = null;
      return { ok: !!result?.success, data: result };
    }

    // 自动化遇到风控/验证码/页面结构变化时，不直接判失败，交由用户最后一步确认。
    if (data.manualRequired) {
      return { ok: true };
    }

    return { ok: true };
  } catch (err) {
    console.error('[智荐通] handleAutoPublishResult 失败:', err);
    return { ok: false, error: err.message };
  }
}
