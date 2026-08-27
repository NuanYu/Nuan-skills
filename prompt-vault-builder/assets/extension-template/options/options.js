// options.js
(function () {
  const optFloating = document.getElementById('opt-floating');
  const optSlash = document.getElementById('opt-slash');
  const optTrigger = document.getElementById('opt-trigger');
  const optSync = document.getElementById('opt-sync');
  const syncStatus = document.getElementById('sync-status');

  const btnExport = document.getElementById('btn-export');
  const btnImport = document.getElementById('btn-import');
  const btnImportReplace = document.getElementById('btn-import-replace');
  const fileInput = document.getElementById('file-input');

  const manageSearch = document.getElementById('manage-search');
  const manageList = document.getElementById('manage-list');
  const totalCount = document.getElementById('total-count');
  const btnNew = document.getElementById('btn-new');
  const editFormCard = document.getElementById('edit-form-card');
  const editFormTitle = document.getElementById('edit-form-title');
  const efTitle = document.getElementById('ef-title');
  const efContent = document.getElementById('ef-content');
  const efCategory = document.getElementById('ef-category');
  const efTags = document.getElementById('ef-tags');
  const efSave = document.getElementById('ef-save');
  const efCancel = document.getElementById('ef-cancel');
  const efDelete = document.getElementById('ef-delete');
  const efCatList = document.getElementById('ef-cat-list');
  let editingId = null;

  let importMode = 'merge';
  let allPrompts = [];

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function loadSettings() {
    const s = await window.PV.getSettings();
    optFloating.checked = s.enableFloatingButton;
    optSlash.checked = s.enableSlashMenu;
    optTrigger.value = s.slashTrigger || '/';
    optSync.checked = s.useSyncStorage;
    updateSyncStatus();
  }

  async function updateSyncStatus() {
    const list = await window.PV.getPrompts();
    const size = new Blob([JSON.stringify(list)]).size;
    syncStatus.textContent = '当前共 ' + list.length + ' 条 Prompt，占用约 ' + (size / 1024).toFixed(1) + ' KB' + (optSync.checked ? '（同步存储上限约 100KB，请留意）' : '');
  }

  optFloating.addEventListener('change', () => window.PV.setSettings({ enableFloatingButton: optFloating.checked }));
  optSlash.addEventListener('change', () => window.PV.setSettings({ enableSlashMenu: optSlash.checked }));
  optTrigger.addEventListener('change', () => {
    const v = optTrigger.value.trim() || '/';
    optTrigger.value = v;
    window.PV.setSettings({ slashTrigger: v });
  });

  optSync.addEventListener('change', async () => {
    const useSync = optSync.checked;
    const confirmed = confirm(
      useSync
        ? '开启后将把当前所有 Prompt 迁移到浏览器账号同步存储，并在多设备间自动同步。若数据量超过同步容量限制会导致保存失败，是否继续？'
        : '关闭后将把数据迁移回本地存储（不再自动跨设备同步），是否继续？'
    );
    if (!confirmed) {
      optSync.checked = !useSync;
      return;
    }
    try {
      // 迁移：先读出当前存储位置的数据，切换设置后写入新位置
      const list = await window.PV.getPrompts();
      await window.PV.setSettings({ useSyncStorage: useSync });
      await window.PV.savePrompts(list);
      updateSyncStatus();
      alert('切换成功');
    } catch (e) {
      alert('切换失败：' + e.message);
      optSync.checked = !useSync;
      await window.PV.setSettings({ useSyncStorage: !useSync });
    }
  });

  btnExport.addEventListener('click', async () => {
    const json = await window.PV.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = 'prompt-vault-backup-' + date + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  btnImport.addEventListener('click', () => {
    importMode = 'merge';
    fileInput.click();
  });
  btnImportReplace.addEventListener('click', () => {
    if (!confirm('这将删除当前所有 Prompt，并用文件中的数据完全替换，确定继续吗？')) return;
    importMode = 'replace';
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const count = await window.PV.importJSON(text, importMode);
      alert(importMode === 'replace' ? '已替换为文件中的 ' + count + ' 条 Prompt' : '成功导入 ' + count + ' 条新 Prompt（已跳过重复项）');
      refreshList();
      updateSyncStatus();
    } catch (e) {
      alert('导入失败：' + e.message);
    }
    fileInput.value = '';
  });

  async function refreshList() {
    allPrompts = await window.PV.getPrompts();
    totalCount.textContent = allPrompts.length;
    renderManageList();
  }

  function renderManageList() {
    const kw = manageSearch.value.trim().toLowerCase();
    let list = allPrompts;
    if (kw) {
      list = list.filter(
        (p) =>
          (p.title || '').toLowerCase().includes(kw) ||
          (p.content || '').toLowerCase().includes(kw) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(kw))
      );
    }
    manageList.innerHTML = '';
    if (list.length === 0) {
      manageList.innerHTML = '<div style="text-align:center;color:#9297a6;font-size:12.5px;padding:20px;">没有匹配的 Prompt</div>';
      return;
    }
    list.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'manage-item';
      row.innerHTML =
        '<div class="manage-title" title="' + escapeHtml(p.content || '') + '">' + escapeHtml(p.title || '未命名') + '</div>' +
        '<div class="manage-cat">' + escapeHtml(p.category || '未分类') + '</div>' +
        '<button class="manage-edit" title="编辑">✎</button>' +
        '<button class="manage-del" title="删除">🗑</button>';
      row.querySelector('.manage-edit').addEventListener('click', () => openEditForm(p));
      row.querySelector('.manage-del').addEventListener('click', async () => {
        if (!confirm('确定删除「' + (p.title || '未命名') + '」吗？')) return;
        await window.PV.deletePrompt(p.id);
        refreshList();
      });
      manageList.appendChild(row);
    });
  }

  manageSearch.addEventListener('input', renderManageList);

  // 新增/编辑表单
  function openEditForm(prompt) {
    editingId = prompt ? prompt.id : null;
    editFormTitle.textContent = prompt ? '编辑 Prompt' : '新增 Prompt';
    efTitle.value = prompt ? (prompt.title || '') : '';
    efContent.value = prompt ? (prompt.content || '') : '';
    efCategory.value = prompt ? (prompt.category || '') : '';
    efTags.value = prompt ? (prompt.tags || []).join(', ') : '';
    efDelete.style.display = prompt ? '' : 'none';
    // 同步分类 datalist
    efCatList.innerHTML = allPrompts
      .map(p => p.category).filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i)
      .map(c => '<option value="' + escapeHtml(c) + '"></option>')
      .join('');
    editFormCard.style.display = '';
    editFormCard.scrollIntoView({ behavior: 'smooth' });
    efTitle.focus();
  }

  function closeEditForm() {
    editFormCard.style.display = 'none';
    editingId = null;
  }

  btnNew.addEventListener('click', () => openEditForm(null));
  efCancel.addEventListener('click', closeEditForm);

  efSave.addEventListener('click', async () => {
    const title = efTitle.value.trim();
    const content = efContent.value.trim();
    if (!title || !content) { alert('标题和内容不能为空'); return; }
    const tags = efTags.value.split(/[,，]/).map(t => t.trim()).filter(Boolean);
    await window.PV.upsertPrompt({
      id: editingId,
      title,
      content,
      category: efCategory.value.trim() || '未分类',
      tags,
    });
    closeEditForm();
    refreshList();
    updateSyncStatus();
  });

  efDelete.addEventListener('click', async () => {
    if (!editingId) return;
    if (!confirm('确定删除这条 Prompt 吗？')) return;
    await window.PV.deletePrompt(editingId);
    closeEditForm();
    refreshList();
    updateSyncStatus();
  });

  loadSettings();
  refreshList();
})();
