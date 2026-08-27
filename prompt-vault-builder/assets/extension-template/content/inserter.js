// inserter.js
// 通用文本插入逻辑：兼容原生 input/textarea（含 React/Vue 等框架的受控组件）
// 以及 contenteditable 元素（如 ChatGPT、Claude、豆包等网页版对话框大多使用 contenteditable div）。

(function () {
  let lastActiveEditable = null;

  function isEditable(el) {
    if (!el) return false;
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (tag === 'textarea') return true;
    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return ['text', 'search', 'url', 'email', ''].includes(type);
    }
    if (el.isContentEditable) return true;
    return false;
  }

  // 插件自身弹出的 UI（选择面板/斜杠菜单/变量填写框等）不应被当作"用户想要插入内容的目标框"，
  // 否则点击搜索框或填写变量时会覆盖掉真正想插入的输入框。
  function isOwnUI(el) {
    return !!(el && el.closest && el.closest('.pv-panel, .pv-anchored, .pv-var-overlay, .pv-floating-btn'));
  }

  function trackFocus(e) {
    const el = e.target;
    if (isEditable(el) && !isOwnUI(el)) {
      lastActiveEditable = el;
    }
  }

  document.addEventListener('focusin', trackFocus, true);
  document.addEventListener('click', trackFocus, true);

  // 兼容 Shadow DOM：沿 host 链向上找，判断元素是否仍挂载在页面里
  function isAttached(el) {
    if (!el) return false;
    let node = el;
    while (node) {
      if (node === document) return true;
      if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
        node = node.host; // shadow root → host element
      } else {
        node = node.parentNode;
      }
    }
    return false;
  }

  function getLastActiveEditable() {
    if (lastActiveEditable && isAttached(lastActiveEditable)) {
      return lastActiveEditable;
    }
    // 尝试穿透 Shadow DOM 找真正聚焦的元素
    let active = document.activeElement;
    while (active && active.shadowRoot) {
      const inner = active.shadowRoot.activeElement;
      if (!inner) break;
      active = inner;
    }
    if (isEditable(active) && !isOwnUI(active)) return active;
    return null;
  }

  // 使用原生 setter 触发 React 等框架的受控组件更新
  function nativeSetValue(el, value) {
    const proto = el.tagName.toLowerCase() === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function insertIntoInputOrTextarea(el, text, mode) {
    el.focus();
    const start = el.selectionStart != null ? el.selectionStart : el.value.length;
    const end = el.selectionEnd != null ? el.selectionEnd : el.value.length;
    let newValue;
    if (mode === 'replace') {
      newValue = text;
    } else {
      newValue = el.value.slice(0, start) + text + el.value.slice(end);
    }
    nativeSetValue(el, newValue);
    const caret = mode === 'replace' ? text.length : start + text.length;
    try {
      el.setSelectionRange(caret, caret);
    } catch (e) {
      /* 部分 input type 不支持 setSelectionRange，忽略 */
    }
  }

  function insertIntoContentEditable(el, text, mode) {
    el.focus();
    if (mode === 'replace') {
      el.textContent = '';
    }
    const sel = window.getSelection();
    let range;
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      range = sel.getRangeAt(0);
    } else {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    range.deleteContents();

    // 按换行拆分，插入 <br> 以保留多行格式
    const lines = text.split('\n');
    const frag = document.createDocumentFragment();
    let lastNode = null;
    lines.forEach((line, idx) => {
      if (idx > 0) {
        const br = document.createElement('br');
        frag.appendChild(br);
        lastNode = br;
      }
      const textNode = document.createTextNode(line);
      frag.appendChild(textNode);
      lastNode = textNode;
    });
    range.insertNode(frag);

    if (lastNode) {
      const newRange = document.createRange();
      newRange.setStartAfter(lastNode);
      newRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(newRange);
    }

    el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // mode: 'insert'(在光标处插入，默认) | 'replace'(替换整个输入框内容)
  function insertText(text, mode) {
    mode = mode || 'insert';
    const el = getLastActiveEditable();
    if (!el) {
      return { ok: false, reason: 'no-target' };
    }
    const tag = el.tagName.toLowerCase();
    try {
      if (tag === 'textarea' || tag === 'input') {
        insertIntoInputOrTextarea(el, text, mode);
      } else {
        insertIntoContentEditable(el, text, mode);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: String(err) };
    }
  }

  function removeCharsBeforeCaret(el, count) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      const start = el.selectionStart;
      const newStart = Math.max(0, start - count);
      const newValue = el.value.slice(0, newStart) + el.value.slice(start);
      nativeSetValue(el, newValue);
      el.setSelectionRange(newStart, newStart);
    } else {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      for (let i = 0; i < count; i++) {
        range.setStart(range.startContainer, Math.max(0, range.startOffset - 1));
      }
      range.deleteContents();
      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
    }
  }

  window.PVInserter = {
    isEditable,
    getLastActiveEditable,
    insertText,
    removeCharsBeforeCaret,
  };
})();
