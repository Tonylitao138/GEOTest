const DEFAULT_API_BASE = 'http://localhost:4620/api/v1';
const POLL_INTERVAL_MS = 30_000;

let apiBase = DEFAULT_API_BASE;
let extensionToken = '';
let configReady = false;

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

chrome.runtime.onInstalled.addListener(() => { loadConfig(); });

chrome.storage.onChanged.addListener((changes) => {
  if (changes.apiBase) apiBase = changes.apiBase.newValue || DEFAULT_API_BASE;
  if (changes.extensionToken) extensionToken = changes.extensionToken.newValue || '';
});

// ===================== 心跳 =====================

chrome.alarms.create('heartbeat', { periodInMinutes: POLL_INTERVAL_MS / 60_000 });
chrome.alarms.create('check-login-health', { periodInMinutes: 5 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'heartbeat') await heartbeat();
  if (alarm.name === 'check-login-health') await checkAllPlatformHealth();
});

async function heartbeat() {
  await configPromise;
  if (!extensionToken) return;
  try {
    await fetch(`${apiBase}/extension/plugin/heartbeat`, {
      headers: { 'X-Extension-Token': extensionToken },
    });
  } catch { /* 静默 */ }
}

// ===================== 消息处理 =====================

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'GET_STATUS') {
    sendResponse({ token: extensionToken, apiBase });
    return true;
  }

  if (message.type === 'SAVE_CONFIG') {
    extensionToken = message.token || '';
    apiBase = message.apiBase || DEFAULT_API_BASE;
    chrome.storage.local.set({ extensionToken, apiBase });
    heartbeat();
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === 'PLATFORM_DETECTED') {
    handlePlatformDetected(message.data)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === 'REPORT_ACCOUNT') {
    reportAccountStatus(message.data)
      .then((r) => sendResponse(r))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});

// ===================== API 调用 =====================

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

// ===================== 平台登录检测 =====================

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
  } catch { return null; }
}

async function handlePlatformDetected(data) {
  await configPromise;
  if (!extensionToken || !data?.platform) return;

  try {
    const cookieLoggedIn = await checkLoginCookie(data.platform);
    const loggedIn = cookieLoggedIn === true || data.loggedIn;

    const accRes = await fetch(`${apiBase}/extension/plugin/accounts-by-platform?platform=${data.platform}`, {
      headers: { 'X-Extension-Token': extensionToken },
    });
    const accJson = await accRes.json();
    if (!accJson.success || !accJson.data?.length) return;

    const newStatus = loggedIn ? 'CONNECTED' : 'EXPIRED';
    for (const acc of accJson.data) {
      await reportAccountStatus({
        accountId: acc.id,
        status: newStatus,
        username: data.username || undefined,
        profileUrl: data.profileUrl || undefined,
      });
    }
  } catch { /* 静默 */ }
}

async function checkAllPlatformHealth() {
  await configPromise;
  if (!extensionToken) return;

  for (const platform of Object.keys(PLATFORM_LOGIN_COOKIES)) {
    try {
      const loggedIn = await checkLoginCookie(platform);
      if (loggedIn === null) continue;

      const accRes = await fetch(`${apiBase}/extension/plugin/accounts-by-platform?platform=${platform}`, {
        headers: { 'X-Extension-Token': extensionToken },
      });
      const accJson = await accRes.json();
      if (!accJson.success || !accJson.data?.length) continue;

      const newStatus = loggedIn ? 'CONNECTED' : 'EXPIRED';
      for (const acc of accJson.data) {
        if (acc.status === newStatus) continue;
        await reportAccountStatus({ accountId: acc.id, status: newStatus });
      }
    } catch { /* 静默 */ }
  }
}
