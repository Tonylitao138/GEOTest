// 智荐通 Content Script — 仅做平台登录状态检测

(function () {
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
  setTimeout(() => detect(platform), 12000);

  function detect(p) {
    const result = detectLogin(p);
    chrome.runtime.sendMessage(
      { type: 'PLATFORM_DETECTED', data: { host, platform: p, ...result } },
      () => { if (chrome.runtime.lastError) { /* ignore */ } }
    );
  }

  function detectLogin(p) {
    switch (p) {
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
      '.AppHeader-profile', '.AppHeader-userInfo',
      '[data-za-detail-view-path-module="TopNavAccountMenu"]',
      '.TopNavBar-userInfo', 'img.Avatar[alt]',
    ];
    const found = selectors.some(s => document.querySelector(s));
    const hasLoginBtn = !!document.querySelector('button.SignContainer-switch, .SignContainer, .Login-content');
    const loggedIn = hasCookie || found || !hasLoginBtn;
    let username = null;
    const avatarEl = document.querySelector('header img.Avatar[alt], .AppHeader .Avatar[alt]');
    if (avatarEl) username = avatarEl.getAttribute('alt')?.trim() || null;
    return { loggedIn, username, profileUrl: loggedIn ? 'https://www.zhihu.com/people/me' : null };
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
})();
