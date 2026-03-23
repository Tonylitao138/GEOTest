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
    setTimeout(() => {
      chrome.storage.local.get('pendingTasks', (result) => {
        renderTasks(result.pendingTasks || []);
      });
    }, 1500);
  });
}

function renderTasks(tasks) {
  const list = $('taskList');
  list.innerHTML = '';

  if (!tasks.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '暂无待发布任务';
    list.appendChild(empty);
    return;
  }

  tasks.forEach((t) => {
    const card = document.createElement('div');
    card.className = 'task-card';

    const titleEl = document.createElement('div');
    titleEl.className = 'task-title';
    titleEl.title = t.title || '';
    titleEl.textContent = t.title || '';
    card.appendChild(titleEl);

    const meta = document.createElement('div');
    meta.className = 'task-meta';
    const p1 = document.createElement('span');
    p1.textContent = t.platform || '';
    const p2 = document.createElement('span');
    p2.textContent = t.accountDisplayName || '默认账号';
    meta.appendChild(p1);
    meta.appendChild(p2);
    card.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const execBtn = document.createElement('button');
    execBtn.className = 'task-btn exec';
    execBtn.textContent = '执行发布';
    execBtn.addEventListener('click', () => handleExec(t.publicationId, t.platform));
    actions.appendChild(execBtn);

    const skipBtn = document.createElement('button');
    skipBtn.className = 'task-btn skip';
    skipBtn.textContent = '跳过';
    skipBtn.addEventListener('click', () => handleSkip(t.publicationId));
    actions.appendChild(skipBtn);

    card.appendChild(actions);
    list.appendChild(card);
  });
}

const PUBLISH_URLS = {
  zhihu: 'https://zhuanlan.zhihu.com/write',
  sohu: 'https://mp.sohu.com/mpfe/v3/main/new-article',
  toutiao: 'https://mp.toutiao.com/profile_v4/graphic/publish',
  xiaohongshu: 'https://creator.xiaohongshu.com/publish/publish',
  baijiahao: 'https://baijiahao.baidu.com/builder/rc/edit',
  csdn: 'https://mp.csdn.net/mp_blog/creation/editor',
};

async function handleExec(pubId, platform) {
  showMsg('正在领取任务...', 'ok');

  try {
    const taskRes = await fetch(`${currentApiBase}/extension/plugin/task/${pubId}`, {
      headers: { 'X-Extension-Token': currentToken },
    });
    const taskJson = await taskRes.json();
    if (!taskJson.success || !taskJson.data) {
      showMsg('获取任务详情失败', 'err');
      return;
    }
    const task = taskJson.data;

    await fetch(`${currentApiBase}/extension/plugin/ack-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Extension-Token': currentToken },
      body: JSON.stringify({ publicationId: pubId }),
    });

    const pubPlatform = platform || task.platform;
    await chrome.storage.local.set({
      activePublishTask: {
        publicationId: pubId,
        platform: pubPlatform,
        title: task.title || '',
        content: task.content || '',
        contentHtml: task.contentHtml || '',
        createdAt: Date.now(),
      },
    });

    const url = PUBLISH_URLS[pubPlatform] || PUBLISH_URLS['zhihu'];
    await chrome.tabs.create({ url });

    const stored = await chrome.storage.local.get('pendingTasks');
    const remaining = (stored.pendingTasks || []).filter((t) => t.publicationId !== pubId);
    await chrome.storage.local.set({ pendingTasks: remaining });

    showMsg('已开启自动发布，请等待页面加载后自动填充', 'ok');
    setTimeout(() => loadTasks(), 1000);
  } catch (err) {
    showMsg('执行失败: ' + err.message, 'err');
  }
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

