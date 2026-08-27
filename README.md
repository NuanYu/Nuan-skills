# ✨ Nuan Skills

#### 一些把日常灵感变成可直接调用工作流的 AI Skills

这里收录正在持续打磨的 Agent Skills：每个 Skill 都是一组可以被 AI Agent 直接加载的结构化指令。它们适合在 Codex、Claude Code、Cursor 等支持 `SKILL.md` 的工具中使用。

---

## 📋 目录

名字 | 一句话 | 讲解
--- | --- | ---
💡 [prompt-vault-builder（Prompt 百宝箱）](./prompt-vault-builder/) | 把常用 Prompt 或文章里提炼出的 Prompt，打包成可一键插入 AI 对话框的 Chrome / Edge / 360 扩展 | 待补充
🦊 [prompt-vault-builder-firefox（Prompt 百宝箱 · Firefox 版）](./prompt-vault-builder-firefox/) | 为 Firefox 用户生成专用 Prompt 扩展，并说明临时加载与长期安装方式 | 待补充
🌙 [dream-story（梦境故事）](./dream-story/) | 将零散或完整的梦境意象改编为梦幻、迷离的短篇故事 | 待补充

---

## 📦 安装方式

在支持 Agent Skills 的工具中，直接告诉 Agent：

```text
帮我安装这个 skill：https://github.com/NuanYu/Nuan-skills/tree/main/<skill-name>
```

将 `<skill-name>` 替换为要安装的目录名，例如 `prompt-vault-builder`、`prompt-vault-builder-firefox` 或 `dream-story`。如果你的工具尚不支持 Skill，也可以打开对应目录的 `SKILL.md`，将全文作为项目规则或直接贴入对话。

---

## ✨ Skills

### 💡 prompt-vault-builder（Prompt 百宝箱）

> 把散落在笔记、文章和对话里的 Prompt，变成随时可调用的小工具。

将用户提供的 Prompt 整理为可安装的 Chromium 浏览器扩展，支持 Chrome、Edge 与 360 浏览器的极速模式。它可通过悬浮球、斜杠命令、快捷键或工具栏图标，快速插入任意网页版 AI 对话界面；也能从教程、博客或公众号文章中识别并提取可复用的 Prompt，再按主题归类、补充可填写的变量。

适合：使用 Chrome、Edge 或 360 浏览器，积累了一批常用提示词，或希望把文章中的好 Prompt 收进自己的快捷库。360 用户需使用极速模式；Firefox 用户请使用下方专用版本。

→ [SKILL.md](./prompt-vault-builder/SKILL.md) · 公众号讲解（待补充）

### 🦊 prompt-vault-builder-firefox（Prompt 百宝箱 · Firefox 版）

> 用 Firefox，也能把常用 Prompt 放到 AI 对话框手边。

这是 Prompt 百宝箱的 Firefox 专用版本。核心整理、分类、变量填空与一键插入能力和主版本一致，但使用 Firefox 专用的扩展模板与安装流程；它会根据用户的使用目的，说明临时加载、Mozilla 自用签名，或 Developer Edition / Nightly 的安装选择。

适合：明确使用 Firefox（火狐浏览器），并希望把 Prompt 或文章中的可复用提示词做成浏览器扩展的用户。Chrome、Edge 与 360 用户请使用主版本。

→ [SKILL.md](./prompt-vault-builder-firefox/SKILL.md) · 公众号讲解（待补充）

### 🌙 dream-story（梦境故事）

> 每个梦都是一部没来得及写完的小说。

把完整叙述、片段画面或一个突如其来的意象，改写为带有梦幻、迷离和意识流质感的短篇故事。可选择轻松诙谐或荒诞恐怖的基调；信息足够时直接创作，零散时用最少的问题找准故事的情绪落点。

适合：记录梦境、将一个奇异画面发展成故事，或需要带有超现实感的写作灵感。

→ [SKILL.md](./dream-story/SKILL.md) · [公众号讲解](https://mp.weixin.qq.com/s/i4_raSZltS16t_5KT0oAnQ)
