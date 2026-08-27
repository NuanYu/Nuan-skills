// storage.js
// 统一封装 chrome.storage 读写。支持在“本地存储”和“浏览器账号同步(chrome.storage.sync)”之间切换。
// 本地存储容量大，适合保存大量/较长的 Prompt；同步存储容量小(约100KB，单条8KB)，
// 但可以借助浏览器自带账号在多设备间自动同步。默认使用本地存储，用户可在设置里开启同步存储，
// 同时始终提供 JSON 导入/导出作为可靠的备份手段。

const PV_KEYS = {
  PROMPTS: 'pv_prompts',
  SETTINGS: 'pv_settings',
};

const PV_DEFAULT_SETTINGS = {
  useSyncStorage: false, // 是否使用 chrome.storage.sync
  slashTrigger: '/',     // 触发斜杠菜单的字符
  enableSlashMenu: true,
  enableFloatingButton: true,
};

function pvGetArea(useSync) {
  return useSync ? chrome.storage.sync : chrome.storage.local;
}

async function pvGetSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get([PV_KEYS.SETTINGS], (res) => {
      const settings = Object.assign({}, PV_DEFAULT_SETTINGS, res[PV_KEYS.SETTINGS] || {});
      resolve(settings);
    });
  });
}

async function pvSetSettings(partial) {
  const current = await pvGetSettings();
  const next = Object.assign({}, current, partial);
  return new Promise((resolve) => {
    // 设置本身始终存在 local，避免“切换同步方式”这个开关本身产生同步依赖问题
    chrome.storage.local.set({ [PV_KEYS.SETTINGS]: next }, () => resolve(next));
  });
}

async function pvGetPrompts() {
  const settings = await pvGetSettings();
  const area = pvGetArea(settings.useSyncStorage);
  return new Promise((resolve) => {
    area.get([PV_KEYS.PROMPTS], (res) => {
      const list = res[PV_KEYS.PROMPTS] || [];
      resolve(list);
    });
  });
}

async function pvSavePrompts(list) {
  const settings = await pvGetSettings();
  const area = pvGetArea(settings.useSyncStorage);
  return new Promise((resolve, reject) => {
    area.set({ [PV_KEYS.PROMPTS]: list }, () => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(list);
      }
    });
  });
}

function pvGenId() {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

async function pvUpsertPrompt(promptData) {
  const list = await pvGetPrompts();
  const now = Date.now();
  if (promptData.id) {
    const idx = list.findIndex((p) => p.id === promptData.id);
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], promptData, { updatedAt: now });
      await pvSavePrompts(list);
      return list[idx];
    }
  }
  const newPrompt = Object.assign(
    {
      id: pvGenId(),
      title: '',
      content: '',
      category: '未分类',
      tags: [],
      useCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    promptData,
    { id: promptData.id || pvGenId() }
  );
  list.unshift(newPrompt);
  await pvSavePrompts(list);
  return newPrompt;
}

async function pvDeletePrompt(id) {
  const list = await pvGetPrompts();
  const next = list.filter((p) => p.id !== id);
  await pvSavePrompts(next);
  return next;
}

async function pvIncrementUseCount(id) {
  const list = await pvGetPrompts();
  const idx = list.findIndex((p) => p.id === id);
  if (idx >= 0) {
    list[idx].useCount = (list[idx].useCount || 0) + 1;
    list[idx].lastUsedAt = Date.now();
    await pvSavePrompts(list);
  }
}

async function pvGetCategories() {
  const list = await pvGetPrompts();
  const set = new Set(list.map((p) => p.category || '未分类'));
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh'));
}

async function pvGetAllTags() {
  const list = await pvGetPrompts();
  const set = new Set();
  list.forEach((p) => (p.tags || []).forEach((t) => set.add(t)));
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh'));
}

async function pvExportJSON() {
  const list = await pvGetPrompts();
  const settings = await pvGetSettings();
  const payload = {
    type: 'prompt-vault-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { slashTrigger: settings.slashTrigger },
    prompts: list,
  };
  return JSON.stringify(payload, null, 2);
}

// mode: 'merge' | 'replace'
async function pvImportJSON(jsonText, mode = 'merge') {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (e) {
    throw new Error('文件不是合法的 JSON 格式');
  }
  const incoming = Array.isArray(data) ? data : data.prompts;
  if (!Array.isArray(incoming)) {
    throw new Error('未找到可导入的 Prompt 数据');
  }
  const cleaned = incoming.map((p) => ({
    id: p.id || pvGenId(),
    title: p.title || '未命名 Prompt',
    content: p.content || '',
    category: p.category || '未分类',
    tags: Array.isArray(p.tags) ? p.tags : [],
    useCount: p.useCount || 0,
    createdAt: p.createdAt || Date.now(),
    updatedAt: p.updatedAt || Date.now(),
  }));

  if (mode === 'replace') {
    await pvSavePrompts(cleaned);
    return cleaned.length;
  }

  // merge: 按 id 去重，已存在则跳过（保留本地版本），新 id 则追加
  const current = await pvGetPrompts();
  const existingIds = new Set(current.map((p) => p.id));
  const toAdd = cleaned.filter((p) => !existingIds.has(p.id));
  const merged = toAdd.concat(current);
  await pvSavePrompts(merged);
  return toAdd.length;
}

// 解析 {{变量名}} 占位符，返回去重后的变量名列表，按出现顺序
function pvExtractVariables(text) {
  const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const seen = [];
  const seenSet = new Set();
  let m;
  while ((m = re.exec(text)) !== null) {
    const name = m[1].trim();
    if (name && !seenSet.has(name)) {
      seenSet.add(name);
      seen.push(name);
    }
  }
  return seen;
}

// 用给定的变量值字典替换占位符
function pvFillVariables(text, values) {
  return text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, name) => {
    const key = name.trim();
    return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match;
  });
}

// 供非 module 环境（content script / popup 普通 script 标签）使用
if (typeof window !== 'undefined') {
  window.PV = {
    getSettings: pvGetSettings,
    setSettings: pvSetSettings,
    getPrompts: pvGetPrompts,
    savePrompts: pvSavePrompts,
    upsertPrompt: pvUpsertPrompt,
    deletePrompt: pvDeletePrompt,
    incrementUseCount: pvIncrementUseCount,
    getCategories: pvGetCategories,
    getAllTags: pvGetAllTags,
    exportJSON: pvExportJSON,
    importJSON: pvImportJSON,
    extractVariables: pvExtractVariables,
    fillVariables: pvFillVariables,
    genId: pvGenId,
    DEFAULT_SETTINGS: PV_DEFAULT_SETTINGS,
  };
}
