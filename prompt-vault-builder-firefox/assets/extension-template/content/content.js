// content.js
// 悬浮球入口 + 与 background/popup 的消息通信

(function () {
  let floatingBtn = null;

  async function initFloatingButton() {
    const settings = await window.PV.getSettings();
    if (!settings.enableFloatingButton) return;
    if (floatingBtn) return;
    floatingBtn = document.createElement('div');
    floatingBtn.className = 'pv-floating-btn';
    floatingBtn.title = 'Prompt 百宝箱（点击选择，可拖动）';
    floatingBtn.textContent = '💡';
    floatingBtn.style.right = '24px';
    floatingBtn.style.bottom = '90px';

    let dragging = false;
    let moved = false;
    let startX, startY, startRight, startBottom;

    floatingBtn.addEventListener('mousedown', (e) => {
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = floatingBtn.getBoundingClientRect();
      startRight = window.innerWidth - rect.right;
      startBottom = window.innerHeight - rect.bottom;
      e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      floatingBtn.style.right = Math.max(4, startRight - dx) + 'px';
      floatingBtn.style.bottom = Math.max(4, startBottom - dy) + 'px';
    });
    document.addEventListener('mouseup', () => {
      dragging = false;
    });

    floatingBtn.addEventListener('click', () => {
      if (moved) return; // 拖动结束不触发点击
      openPickerAndInsert();
    });

    document.documentElement.appendChild(floatingBtn);
  }

  async function openPickerAndInsert() {
    // 记录当前可能失焦的目标（悬浮球点击不会改变 lastActiveEditable，因为按钮本身不可编辑）
    await window.PVPickerUI.openPanel({
      onSelect: async (prompt) => {
        await insertPromptWithVariables(prompt);
      },
    });
  }

  async function insertPromptWithVariables(prompt) {
    let content = prompt.content || '';
    const vars = window.PV.extractVariables(content);
    if (vars.length > 0) {
      const filled = await window.PVPickerUI.openVariableModal(content, vars);
      if (filled === null) return false;
      content = filled;
    }
    const target = window.PVInserter.getLastActiveEditable();
    if (!target) {
      window.PVPickerUI.showToast('未找到可输入的文本框，请先点击对话输入框后再试');
      return false;
    }
    const res = window.PVInserter.insertText(content, 'insert');
    if (res.ok) {
      window.PV.incrementUseCount(prompt.id);
      window.PVPickerUI.showToast('已插入 Prompt ✓');
    } else {
      window.PVPickerUI.showToast('插入失败，请手动点击输入框后重试');
    }
    return res.ok;
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'PV_PING') {
      sendResponse({ pong: true });
    } else if (message.type === 'PV_OPEN_PICKER') {
      openPickerAndInsert();
      sendResponse({ ok: true });
    } else if (message.type === 'PV_INSERT_TEXT') {
      insertPromptWithVariables(message.prompt).then((ok) => sendResponse({ ok }));
      return true; // 异步
    }
  });

  initFloatingButton();

  // 监听设置变化，动态显示/隐藏悬浮球
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.pv_settings) {
      const newVal = changes.pv_settings.newValue || {};
      if (!newVal.enableFloatingButton && floatingBtn) {
        floatingBtn.remove();
        floatingBtn = null;
      } else if (newVal.enableFloatingButton && !floatingBtn) {
        initFloatingButton();
      }
    }
  });
})();
