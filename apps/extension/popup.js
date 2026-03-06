const $ = (id) => document.getElementById(id);

let currentToken = '';
let currentApiBase = '';

document.addEventListener('DOMContentLoaded', async () => {
  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
    currentToken = res?.token || '';
    currentApiBase = res?.apiBase || '';
    $('apiBaseInput').value = currentApiBase;
    $('tokenInput').value = currentToken;

    if (currentToken) {
      setConnected(true);
      loadTasks();
    } else {
      setConnected(false);
    }
  });

  $('saveBtn').addEventListener('click', () => {
    const token = $('tokenInput').value.trim();
    const apiBase = $('apiBaseInput').value.trim();

    if (!token) {
      showMsg('请输入配对 Token', 'err');
      return;
    }

    chrome.runtime.sendMessage({ type: 'SAVE_CONFIG', token, apiBase }, () => {
      currentToken = token;
      currentApiBase = apiBase;
      showMsg('配置已保存', 'ok');
      setConnected(true);
      loadTasks();
    });
  });

  $('refreshBtn').addEventListener('click', () => {
    loadTasks();
  });
});

function setConnected(yes) {
  $('statusDot').className = `dot ${yes ? 'on' : 'off'}`;
  $('statusText').textContent = yes ? '已连接' : '未配置';
  $('taskSection').style.display = yes ? 'block' : 'none';
}

function showMsg(text, type) {
  const area = $('msgArea');
  area.innerHTML = `<div class="msg ${type}">${text}</div>`;
  setTimeout(() => { area.innerHTML = ''; }, 3000);
}

function loadTasks() {
  chrome.runtime.sendMessage({ type: 'POLL_NOW' }, () => {
    chrome.storage.local.get('pendingTasks', (result) => {
      renderTasks(result.pendingTasks || []);
    });
  });
}

function renderTasks(tasks) {
  const list = $('taskList');
  if (!tasks.length) {
    list.innerHTML = '<div class="empty">暂无待发布任务</div>';
    return;
  }

  list.innerHTML = tasks.map((t) => `
    <div class="task-card" data-id="${t.publicationId}">
      <div class="task-title" title="${escHtml(t.title)}">${escHtml(t.title)}</div>
      <div class="task-meta">
        <span>${t.platform}</span>
        <span>${t.accountDisplayName || '默认账号'}</span>
      </div>
      <div class="task-actions">
        <button class="task-btn exec" onclick="handleExec('${t.publicationId}', '${t.platform}')">执行发布</button>
        <button class="task-btn skip" onclick="handleSkip('${t.publicationId}')">跳过</button>
      </div>
    </div>
  `).join('');
}

async function handleExec(pubId, platform) {
  showMsg('正在领取任务...', 'ok');

  chrome.runtime.sendMessage({ type: 'EXEC_TASK', publicationId: pubId, platform }, (res) => {
    if (res?.ok) {
      showMsg('已开启一键自动发布，若遇风控会提示你手动确认', 'ok');
      setTimeout(() => loadTasks(), 1000);
    } else {
      showMsg('执行失败: ' + (res?.error || '未知错误'), 'err');
    }
  });
}

function handleSkip(pubId) {
  chrome.runtime.sendMessage({
    type: 'REPORT_RESULT',
    data: { publicationId: pubId, success: false, errorMsg: '用户跳过' },
  }, () => {
    showMsg('已跳过', 'ok');
    loadTasks();
  });
}

function escHtml(str) {
  const el = document.createElement('span');
  el.textContent = str || '';
  return el.innerHTML;
}
