// picker_ui.js
// 共用的 Prompt 选择浮层 UI：
// - openPanel(): 居中大面板，带分类 Tab + 搜索框（悬浮球/右键菜单/快捷键触发）
// - openAnchored(): 锚定在光标位置的小型下拉菜单（"/" 斜杠命令触发）

(function () {
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function highlightMatch(text, keyword) {
    if (!keyword) return escapeHtml(text);
    const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
    if (idx === -1) return escapeHtml(text);
    return (
      escapeHtml(text.slice(0, idx)) +
      '<mark style="background:#fde68a;color:#1f2330;border-radius:2px;">' +
      escapeHtml(text.slice(idx, idx + keyword.length)) +
      '</mark>' +
      escapeHtml(text.slice(idx + keyword.length))
    );
  }

  function filterPrompts(prompts, keyword, category) {
    let list = prompts;
    if (category && category !== '__all__') {
      list = list.filter((p) => (p.category || '未分类') === category);
    }
    if (keyword) {
      const kw = keyword.toLowerCase();
      list = list.filter(
        (p) =>
          (p.title || '').toLowerCase().includes(kw) ||
          (p.content || '').toLowerCase().includes(kw) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(kw))
      );
    }
    return list;
  }

  function renderList(listEl, prompts, keyword, onPick) {
    listEl.innerHTML = '';
    if (prompts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'pv-empty';
      empty.textContent = '没有找到匹配的 Prompt';
      listEl.appendChild(empty);
      return [];
    }
    const items = [];
    prompts.forEach((p, idx) => {
      const item = document.createElement('div');
      item.className = 'pv-item';
      if (idx === 0) item.classList.add('pv-highlight');
      const preview = (p.content || '').replace(/\s+/g, ' ').slice(0, 60);
      item.innerHTML =
        '<div class="pv-item-title">' +
        '<span>' + highlightMatch(p.title || '未命名', keyword) + '</span>' +
        '<span class="pv-item-cat">' + escapeHtml(p.category || '未分类') + '</span>' +
        '</div>' +
        '<div class="pv-item-preview">' + highlightMatch(preview, keyword) + '</div>';
      item.addEventListener('click', () => onPick(p));
      listEl.appendChild(item);
      items.push(item);
    });
    return items;
  }

  function setupKeyboardNav(inputEl, getItems, getPrompts, onPick, onClose) {
    let highlightIdx = 0;
    function applyHighlight(items) {
      items.forEach((it, i) => it.classList.toggle('pv-highlight', i === highlightIdx));
      const active = items[highlightIdx];
      if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
    }
    inputEl.addEventListener('keydown', (e) => {
      const items = getItems();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightIdx = Math.min(highlightIdx + 1, items.length - 1);
        applyHighlight(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightIdx = Math.max(highlightIdx - 1, 0);
        applyHighlight(items);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const prompts = getPrompts();
        if (prompts[highlightIdx]) onPick(prompts[highlightIdx]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    });
    return {
      reset() {
        highlightIdx = 0;
      },
    };
  }

  // 居中大面板
  async function openPanel({ onSelect }) {
    closeAny();
    const allPrompts = await window.PV.getPrompts();
    const categories = ['__all__'].concat(await window.PV.getCategories());

    const overlay = document.createElement('div');
    overlay.className = 'pv-overlay';
    overlay.id = 'pv-active-overlay';

    const panel = document.createElement('div');
    panel.className = 'pv-panel';

    panel.innerHTML =
      '<div class="pv-header">' +
      '  <div class="pv-panel-head-row">' +
      '    <div class="pv-panel-title">💡 Prompt 百宝箱</div>' +
      '    <div style="display:flex;align-items:center;gap:6px;">' +
      '      <div class="pv-mgmt-btn" title="管理 Prompt / 新增 / 设置">⚙ 管理</div>' +
      '      <div class="pv-close" title="关闭 (Esc)">✕</div>' +
      '    </div>' +
      '  </div>' +
      '  <input class="pv-search" placeholder="搜索标题 / 内容 / 标签…" />' +
      '</div>' +
      '<div class="pv-tabs"></div>' +
      '<div class="pv-list"></div>' +
      '<div class="pv-footer"><span>↑↓ 选择 · Enter 插入 · Esc 关闭</span><span>共 ' + allPrompts.length + ' 条</span></div>';

    overlay.appendChild(panel);
    document.documentElement.appendChild(overlay);

    const searchInput = panel.querySelector('.pv-search');
    const tabsEl = panel.querySelector('.pv-tabs');
    const listEl = panel.querySelector('.pv-list');
    const closeBtn = panel.querySelector('.pv-close');

    let currentCategory = '__all__';
    let currentItems = [];
    let currentPrompts = [];

    function renderTabs() {
      tabsEl.innerHTML = '';
      categories.forEach((cat) => {
        const tab = document.createElement('div');
        tab.className = 'pv-tab' + (cat === currentCategory ? ' pv-active' : '');
        tab.textContent = cat === '__all__' ? '全部' : cat;
        tab.addEventListener('click', () => {
          currentCategory = cat;
          renderTabs();
          doRender();
        });
        tabsEl.appendChild(tab);
      });
    }

    function doRender() {
      currentPrompts = filterPrompts(allPrompts, searchInput.value.trim(), currentCategory);
      currentItems = renderList(listEl, currentPrompts, searchInput.value.trim(), pick);
      nav.reset();
    }

    function pick(prompt) {
      close();
      onSelect(prompt);
    }

    function close() {
      overlay.remove();
      document.removeEventListener('keydown', escHandler, true);
    }
    function escHandler(e) {
      if (e.key === 'Escape') close();
    }

    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) close();
    });
    closeBtn.addEventListener('click', close);
    panel.querySelector('.pv-mgmt-btn').addEventListener('click', () => {
      close();
      chrome.runtime.sendMessage({ type: 'PV_OPEN_OPTIONS' });
    });
    document.addEventListener('keydown', escHandler, true);

    const nav = setupKeyboardNav(searchInput, () => currentItems, () => currentPrompts, pick, close);
    searchInput.addEventListener('input', doRender);

    renderTabs();
    doRender();
    setTimeout(() => searchInput.focus(), 0);

    return { close };
  }

  // 锚定小菜单（斜杠命令）
  function openAnchored({ anchorRect, keyword, onSelect, onClose }) {
    closeAny();
    const box = document.createElement('div');
    box.className = 'pv-anchored';
    box.id = 'pv-active-anchored';
    box.innerHTML = '<div class="pv-list" style="max-height:280px;"></div><div class="pv-footer"><span>↑↓ 选择 · Enter/Tab 插入 · Esc 取消</span></div>';
    document.documentElement.appendChild(box);

    // 定位：优先显示在锚点下方，超出视口则显示在上方
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let top = anchorRect.bottom + 6;
    let left = anchorRect.left;
    const boxWidth = 360;
    if (left + boxWidth > vw - 10) left = Math.max(10, vw - boxWidth - 10);
    box.style.left = left + 'px';
    box.style.top = top + 'px';
    // 先插入以获取高度，再判断是否超出底部
    requestAnimationFrame(() => {
      const rect = box.getBoundingClientRect();
      if (rect.bottom > vh - 10) {
        box.style.top = Math.max(10, anchorRect.top - rect.height - 6) + 'px';
      }
    });

    const listEl = box.querySelector('.pv-list');
    let currentItems = [];
    let currentPrompts = [];
    let allPrompts = [];

    function pick(prompt) {
      close();
      onSelect(prompt);
    }
    function close() {
      box.remove();
      document.removeEventListener('mousedown', outsideHandler, true);
      onClose && onClose();
    }
    function outsideHandler(e) {
      if (!box.contains(e.target)) close();
    }
    document.addEventListener('mousedown', outsideHandler, true);

    async function init() {
      allPrompts = await window.PV.getPrompts();
      render(keyword);
    }

    function render(kw) {
      currentPrompts = filterPrompts(allPrompts, kw, '__all__').slice(0, 20);
      currentItems = renderList(listEl, currentPrompts, kw, pick);
    }

    init();

    return {
      close,
      updateKeyword(kw) {
        keyword = kw;
        render(kw);
      },
      moveHighlight(delta) {
        // 由外部键盘事件驱动的简单高亮移动
        const items = currentItems;
        if (!items.length) return;
        let idx = items.findIndex((it) => it.classList.contains('pv-highlight'));
        if (idx === -1) idx = 0;
        items[idx].classList.remove('pv-highlight');
        idx = Math.min(Math.max(idx + delta, 0), items.length - 1);
        items[idx].classList.add('pv-highlight');
        items[idx].scrollIntoView({ block: 'nearest' });
      },
      selectHighlighted() {
        const items = currentItems;
        let idx = items.findIndex((it) => it.classList.contains('pv-highlight'));
        if (idx === -1) idx = 0;
        if (currentPrompts[idx]) pick(currentPrompts[idx]);
      },
      hasResults() {
        return currentPrompts.length > 0;
      },
    };
  }

  function closeAny() {
    const a = document.getElementById('pv-active-overlay');
    if (a) a.remove();
    const b = document.getElementById('pv-active-anchored');
    if (b) b.remove();
  }

  // 变量填充弹窗，返回 Promise<string|null>（null 表示用户取消）
  function openVariableModal(promptContent, variables) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'pv-var-overlay';
      const panel = document.createElement('div');
      panel.className = 'pv-var-panel';

      let fieldsHtml = '';
      variables.forEach((v, i) => {
        fieldsHtml +=
          '<div class="pv-var-field">' +
          '<label class="pv-var-label">' + escapeHtml(v) + '</label>' +
          '<textarea class="pv-var-input" rows="2" data-var="' + escapeHtml(v) + '" ' + (i === 0 ? 'autofocus' : '') + '></textarea>' +
          '</div>';
      });

      panel.innerHTML =
        '<div class="pv-var-title">✏️ 填写变量</div>' +
        '<div>' + fieldsHtml + '</div>' +
        '<div class="pv-var-actions">' +
        '<button class="pv-btn pv-btn-secondary" data-act="cancel">取消</button>' +
        '<button class="pv-btn pv-btn-primary" data-act="ok">插入</button>' +
        '</div>';

      overlay.appendChild(panel);
      document.documentElement.appendChild(overlay);

      const inputs = panel.querySelectorAll('.pv-var-input');
      if (inputs[0]) setTimeout(() => inputs[0].focus(), 0);

      function finish(values) {
        overlay.remove();
        document.removeEventListener('keydown', escHandler, true);
        if (values === null) {
          resolve(null);
        } else {
          resolve(window.PV.fillVariables(promptContent, values));
        }
      }

      function escHandler(e) {
        if (e.key === 'Escape') finish(null);
      }
      document.addEventListener('keydown', escHandler, true);

      panel.querySelector('[data-act="cancel"]').addEventListener('click', () => finish(null));
      panel.querySelector('[data-act="ok"]').addEventListener('click', () => {
        const values = {};
        inputs.forEach((inp) => (values[inp.dataset.var] = inp.value));
        finish(values);
      });
      overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) finish(null);
      });
    });
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'pv-toast';
    t.textContent = msg;
    document.documentElement.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  window.PVPickerUI = { openPanel, openAnchored, openVariableModal, showToast, closeAny };
})();
