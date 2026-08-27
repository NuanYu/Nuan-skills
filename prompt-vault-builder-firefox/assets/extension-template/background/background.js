// background.js (Firefox 非持久后台脚本，不是 Service Worker)
// 负责：首次安装写入示例 Prompt、右键菜单插入、快捷键广播给当前标签页
//
// 注意：Firefox 的 MV3 background 用的是 "scripts" 数组（普通后台脚本，共享同一全局作用域），
// 不是 Chrome 的 "service_worker"。manifest.json 里已经把 common/storage.js 排在本文件之前
// 加载，两者共享全局作用域，所以这里不需要（也不能用）Chrome 里的 importScripts()。

const SAMPLE_PROMPTS = [
  /* PROMPT_VAULT_BUILDER:START */
  /* PROMPT_VAULT_BUILDER:END */
];

// 点击插件图标 → 在当前页面内打开选择面板（不再使用会自动关闭的浏览器 popup）
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  const injected = await ensureContentScripts(tab.id);
  if (!injected) return;
  chrome.tabs.sendMessage(tab.id, { type: 'PV_OPEN_PICKER' });
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    const list = await pvGetPrompts();
    if (!list || list.length === 0) {
      for (const p of SAMPLE_PROMPTS) {
        await pvUpsertPrompt(p);
      }
    }
  }
  try {
    chrome.contextMenus.create({
      id: 'pv-open-picker',
      title: '插入 Prompt…',
      contexts: ['editable'],
    });
  } catch (e) {
    // 已存在时忽略
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'pv-open-picker' && tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'PV_OPEN_PICKER' });
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-prompt-picker' && tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'PV_OPEN_PICKER' });
  }
});

// 向标签页注入 content scripts（当页面在扩展安装前已打开时，scripts 未自动注入）
async function ensureContentScripts(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, { type: 'PV_PING' }, (res) => {
      if (!chrome.runtime.lastError && res && res.pong) {
        resolve(true); // 已注入
        return;
      }
      // 未注入，手动注入
      chrome.scripting.insertCSS(
        { target: { tabId }, files: ['content/content.css'] },
        () => {
          chrome.scripting.executeScript(
            { target: { tabId }, files: ['common/storage.js', 'content/inserter.js', 'content/picker_ui.js', 'content/slash_menu.js', 'content/content.js'] },
            () => {
              setTimeout(() => resolve(!chrome.runtime.lastError), 300);
            }
          );
        }
      );
    });
  });
}

// popup 请求把某条 prompt 插入到当前活动标签页
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PV_OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  } else if (message.type === 'PV_INSERT_TO_ACTIVE_TAB') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const tab = tabs[0];
      if (!tab || !tab.id) { sendResponse({ ok: false, reason: 'no-tab' }); return; }
      await ensureContentScripts(tab.id);
      chrome.tabs.sendMessage(tab.id, { type: 'PV_INSERT_TEXT', prompt: message.prompt }, (res) => {
        sendResponse(chrome.runtime.lastError ? { ok: false, reason: 'msg-failed' } : (res || { ok: false }));
      });
    });
    return true; // 异步响应
  }
});
