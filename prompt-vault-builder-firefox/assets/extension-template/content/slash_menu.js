// slash_menu.js
// 在任意可编辑元素中输入触发字符（默认 "/"）时，弹出锚定在光标位置的 Prompt 搜索菜单。

(function () {
  let currentMenu = null;
  let currentEl = null;
  let currentMatchLen = 0; // 需要在插入前删除的字符数（含触发符）
  let settingsCache = null;

  async function getSettings() {
    if (!settingsCache) settingsCache = await window.PV.getSettings();
    return settingsCache;
  }
  chrome.storage.onChanged && chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.pv_settings) {
      settingsCache = changes.pv_settings.newValue;
    }
  });

  // ---- 获取 textarea/input 光标处的屏幕坐标（镜像 div 技术） ----
  const MIRROR_PROPS = [
    'boxSizing', 'width', 'height', 'overflowX', 'overflowY', 'borderTopWidth', 'borderRightWidth',
    'borderBottomWidth', 'borderLeftWidth', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight',
    'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing',
    'tabSize', 'whiteSpace', 'wordWrap', 'wordBreak',
  ];

  function getCaretRectForInput(el) {
    const div = document.createElement('div');
    const style = window.getComputedStyle(el);
    MIRROR_PROPS.forEach((p) => (div.style[p] = style[p]));
    div.style.position = 'fixed';
    div.style.visibility = 'hidden';
    div.style.whiteSpace = 'pre-wrap';
    div.style.wordWrap = 'break-word';
    div.style.top = '0px';
    div.style.left = '-9999px';
    const rect = el.getBoundingClientRect();
    div.style.width = rect.width + 'px';

    const caretPos = el.selectionStart || 0;
    const text = el.value.slice(0, caretPos);
    div.textContent = text;
    const span = document.createElement('span');
    span.textContent = '​';
    div.appendChild(span);
    document.body.appendChild(div);
    const spanRect = span.getBoundingClientRect();
    const divRect = div.getBoundingClientRect();
    const offsetTop = spanRect.top - divRect.top;
    const offsetLeft = spanRect.left - divRect.left;
    document.body.removeChild(div);

    return {
      top: rect.top + offsetTop - el.scrollTop,
      bottom: rect.top + offsetTop - el.scrollTop + parseInt(style.lineHeight || '20', 10),
      left: rect.left + offsetLeft - el.scrollLeft,
      right: rect.left + offsetLeft - el.scrollLeft,
    };
  }

  function getCaretRectForContentEditable() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(true);
    let rects = range.getClientRects();
    if (rects.length === 0) {
      // 空行时插入临时占位节点获取坐标
      const span = document.createElement('span');
      span.textContent = '​';
      range.insertNode(span);
      const r = span.getBoundingClientRect();
      span.parentNode.removeChild(span);
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.left };
    }
    const r = rects[0];
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.left };
  }

  function getCaretRect(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      return getCaretRectForInput(el);
    }
    return getCaretRectForContentEditable() || el.getBoundingClientRect();
  }

  function getTextBeforeCaret(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      return el.value.slice(0, el.selectionStart || 0);
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return '';
    const range = document.createRange();
    range.selectNodeContents(el);
    range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return range.toString();
  }

  function buildTriggerRegex(trigger) {
    const escaped = trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|\\s)' + escaped + '([^\\s' + escaped + ']{0,30})$');
  }

  async function handleInput(e) {
    const el = e.target;
    if (!window.PVInserter || !window.PVInserter.isEditable(el)) return;
    const settings = await getSettings();
    if (!settings.enableSlashMenu) return;

    const trigger = settings.slashTrigger || '/';
    const textBefore = getTextBeforeCaret(el);
    const re = buildTriggerRegex(trigger);
    const match = textBefore.match(re);

    if (match) {
      const keyword = match[1];
      // 需要删除的是触发符 + 已输入的关键字（不含前面可能匹配到的空白）
      currentMatchLen = trigger.length + keyword.length;

      if (currentMenu && currentEl === el) {
        currentMenu.updateKeyword(keyword);
      } else {
        closeMenu();
        currentEl = el;
        const rect = getCaretRect(el);
        currentMenu = window.PVPickerUI.openAnchored({
          anchorRect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
          keyword,
          onSelect: (prompt) => selectPrompt(el, prompt),
          onClose: () => {
            currentMenu = null;
            currentEl = null;
          },
        });
      }
    } else if (currentMenu && currentEl === el) {
      closeMenu();
    }
  }

  async function selectPrompt(el, prompt) {
    window.PVInserter.removeCharsBeforeCaret(el, currentMatchLen);
    let content = prompt.content || '';
    const vars = window.PV.extractVariables(content);
    if (vars.length > 0) {
      const filled = await window.PVPickerUI.openVariableModal(content, vars);
      if (filled === null) return; // 用户取消
      content = filled;
    }
    window.PVInserter.insertText(content, 'insert');
    window.PV.incrementUseCount(prompt.id);
  }

  function closeMenu() {
    if (currentMenu) currentMenu.close();
    currentMenu = null;
    currentEl = null;
  }

  function handleKeydown(e) {
    if (!currentMenu || currentEl !== e.target) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      currentMenu.moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      currentMenu.moveHighlight(-1);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (currentMenu.hasResults()) {
        e.preventDefault();
        e.stopPropagation();
        currentMenu.selectHighlighted();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
    }
  }

  document.addEventListener('input', handleInput, true);
  // capture 阶段拦截，确保先于站点自身的 Enter-发送逻辑
  document.addEventListener('keydown', handleKeydown, true);
})();
