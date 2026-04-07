const $ = (id) => document.getElementById(id);

let currentToken = '';
let currentApiBase = '';

document.addEventListener('DOMContentLoaded', async () => {
  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
    if (chrome.runtime.lastError) return;
    currentToken = res?.token || '';
    currentApiBase = res?.apiBase || '';
    $('apiBaseInput').value = currentApiBase;
    $('tokenInput').value = currentToken;

    if (currentToken) {
      setConnected(true);
    } else {
      setConnected(false);
    }
  });

  $('saveBtn').addEventListener('click', () => {
    const token = $('tokenInput').value.trim();
    const apiBase = $('apiBaseInput').value.trim();
    if (!token) { showMsg('请输入配对码', 'err'); return; }
    chrome.runtime.sendMessage({ type: 'SAVE_CONFIG', token, apiBase }, () => {
      if (chrome.runtime.lastError) return;
      currentToken = token;
      currentApiBase = apiBase;
      showMsg('配置已保存', 'ok');
      setConnected(true);
    });
  });

  $('openWebBtn').addEventListener('click', () => {
    const base = currentApiBase || 'http://localhost:4620/api/v1';
    const webUrl = base.replace(/\/api\/v1\/?$/, '').replace(/:\d+/, ':3750');
    chrome.tabs.create({ url: webUrl + '/publish/accounts' });
  });

  $('openPublishBtn').addEventListener('click', () => {
    const base = currentApiBase || 'http://localhost:4620/api/v1';
    const webUrl = base.replace(/\/api\/v1\/?$/, '').replace(/:\d+/, ':3750');
    chrome.tabs.create({ url: webUrl + '/publish' });
  });
});

function setConnected(yes) {
  $('statusDot').className = `dot ${yes ? 'on' : 'off'}`;
  $('statusText').textContent = yes ? '已连接' : '未配置';
  $('guideSection').style.display = !yes ? 'block' : 'none';
  $('configSection').style.display = 'none';
  $('connectedSection').style.display = yes ? 'block' : 'none';
}

function showMsg(text, type) {
  const area = $('msgArea');
  area.innerHTML = `<div class="msg ${type}">${text}</div>`;
  setTimeout(() => { area.innerHTML = ''; }, 3000);
}
