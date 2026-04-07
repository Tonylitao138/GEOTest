// 智荐通 Bridge — 在 web 应用页面运行，桥接 window.postMessage 与扩展 background

(function () {
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== 'zhijiantong-web') return;

    if (msg.type === 'EXEC_PUBLISH') {
      chrome.runtime.sendMessage(
        { type: 'EXEC_TASK', publicationId: msg.publicationId, platform: msg.platform },
        (response) => {
          window.postMessage({
            source: 'zhijiantong-ext',
            type: 'EXEC_PUBLISH_RESULT',
            publicationId: msg.publicationId,
            ...response,
          }, '*');
        }
      );
    }

    if (msg.type === 'CHECK_EXTENSION') {
      chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
        window.postMessage({
          source: 'zhijiantong-ext',
          type: 'CHECK_EXTENSION_RESULT',
          connected: !!(response && response.token),
        }, '*');
      });
    }

    if (msg.type === 'POLL_TASKS') {
      chrome.runtime.sendMessage({ type: 'POLL_NOW' }, (response) => {
        window.postMessage({
          source: 'zhijiantong-ext',
          type: 'POLL_TASKS_RESULT',
          ...response,
        }, '*');
      });
    }

    if (msg.type === 'AUTO_PAIR') {
      chrome.runtime.sendMessage(
        { type: 'SAVE_CONFIG', token: msg.token, apiBase: msg.apiBase },
        (response) => {
          window.postMessage({
            source: 'zhijiantong-ext',
            type: 'AUTO_PAIR_RESULT',
            ok: !!(response && response.ok),
          }, '*');
        }
      );
    }
  });

  // 通知网页插件已就绪，同时携带当前配对状态
  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
    window.postMessage({
      source: 'zhijiantong-ext',
      type: 'BRIDGE_READY',
      paired: !!(response && response.token),
    }, '*');
  });
})();
