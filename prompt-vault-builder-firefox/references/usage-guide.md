# Prompt 百宝箱（Firefox 版）· 原理与使用说明

这份文档解释生成出来的扩展是怎么工作的，以及交付给用户时应该告诉他们什么。核心功能和用法跟 Chrome/Edge 版完全一样，这份文档只讲 Firefox 特有的部分；通用的悬浮球/斜杠命令/变量占位符/设置页说明不重复写，需要时参考姊妹 Skill `prompt-vault-builder` 的 `references/usage-guide.md`。

## 和 Chrome/Edge 版的区别（技术层面，交付时不用主动讲）

- **后台脚本机制不同**：Chrome 用 Service Worker（`manifest.json` 里的 `background.service_worker`），Firefox 的 MV3 用普通后台脚本（`background.scripts` 数组），运行机制更接近传统的常驻页面，不是真正的 Service Worker。这份模板已经适配好了，`common/storage.js` 和 `background/background.js` 按顺序列在 `scripts` 数组里，共享同一个全局作用域，不需要 `importScripts()`。
- **加了 `browser_specific_settings.gecko`**：这是 Firefox 专属的扩展标识字段，用于给扩展一个稳定 ID，跟安装方式无关，不需要用户操心。
- 其余部分（`chrome.*` API、content scripts、options 页面）Firefox 直接兼容，因为 Firefox 把 `chrome` 作为 `browser` 命名空间的兼容别名提供，不需要重写成 `browser.*`。

## 安装方式——这是 Firefox 和 Chrome/Edge最大的不同，一定要讲清楚

Firefox 对未经 Mozilla 签名的扩展有严格限制，跟 Chrome/Edge 的"开发者模式加载后一直生效"不一样。**必须**跟用户说明白，否则他们装完之后重启浏览器插件消失了会觉得是 bug。

### 方式一：临时加载（最简单，但每次重启 Firefox 都要重新加载一次）

1. 地址栏输入 `about:debugging#/runtime/this-firefox` 并回车
2. 点击"临时载入附加组件…"（Load Temporary Add-on…）
3. 弹出的文件选择框里，可以直接选**解压出来的文件夹里的 `manifest.json` 文件**，也可以直接选**生成的 zip 文件**本身（不需要解压）——两种都可以
4. 加载成功后工具栏会出现图标，可以正常使用

**唯一的缺点**：Firefox 关闭或重启后，这个临时加载的扩展会自动消失，需要重复上面的步骤重新加载。如果只是想试用一下效果，这个方式最快；如果是要长期日常使用，建议走方式二或方式三。

### 方式二：永久安装（需要 Mozilla 免费签名，装一次长期有效）

Firefox 正式版（Release/Beta）出于安全策略，不允许安装未经 Mozilla 官方签名的扩展长期生效——这个限制没有办法在正式版里绕过，是 Mozilla 的政策，不是这个扩展的问题。想长期使用需要经过一次免费的自签名流程：

1. 注册一个 Mozilla 开发者账号：https://addons.mozilla.org/developers/
2. 用官方命令行工具 `web-ext` 给扩展签名（在能上网、装了 Node.js 的电脑上执行，把下面路径换成自己解压出来的文件夹）：
   ```
   npx web-ext sign --source-dir=./解压出来的文件夹 --api-key=你的AMO_API_KEY --api-secret=你的AMO_API_SECRET
   ```
   API Key/Secret 在 Mozilla 开发者账号后台的"API 密钥管理"页面生成。这是"非公开自用签名"（unlisted），不会公开发布到 Firefox 商店，别人搜不到，纯粹是为了拿到一个 Firefox 认可的签名文件。
3. 签名通过后（通常几分钟内自动完成）会生成一个 `.xpi` 文件，直接拖进 Firefox 窗口，或者在 `about:addons` 页面里选择"从文件安装附加组件"，选中这个 `.xpi`
4. 装好之后就和普通扩展一样，重启浏览器也不会消失

这一步需要用户自己动手（需要注册账号、需要命令行环境），这个 Skill 不能替用户完成，因为需要用户自己的 Mozilla 账号凭证。如果用户对命令行不熟悉，如实告知这是目前 Firefox 正式版长期使用的唯一途径，问他们是否需要更详细的分步指导。

### 方式三：Firefox Developer Edition / Nightly / ESR（关闭签名校验，图方便可以选这个）

如果用户不是必须用 Firefox 正式版，用 Developer Edition、Nightly 或 ESR 版本可以直接关闭签名强制校验，跳过方式二的签名步骤：

1. 下载安装 Firefox Developer Edition（https://www.mozilla.org/firefox/developer/）或 Nightly 版
2. 地址栏输入 `about:config`，搜索 `xpinstall.signatures.required`，双击改成 `false`
3. 打开 `about:addons`，右上角齿轮图标 → "从文件安装附加组件" → 选中生成的 zip 或打包好的 xpi
4. 装好后长期有效，重启也不会消失

**局限**：这个开关只在 Developer Edition / Nightly / ESR 上有效，Firefox 正式版（大多数普通用户用的版本）里这个设置项不起作用，选不了 `false`。所以这个方式本质是"换一个 Firefox 版本"，不是"正式版也能这样设置"。

## 该给用户推荐哪种方式

- 只是想试试效果、或者不常用：**方式一**，最简单，唯一代价是每次重启 Firefox 要重新点一下
- 要长期在正式版 Firefox 上用，且愿意花几分钟注册账号：**方式二**
- 本来就用 Developer Edition / Nightly，或者不介意换一个 Firefox 版本：**方式三**

交付的时候默认先讲方式一（最快能用起来），然后提一句"如果想要重启浏览器也不消失，还有两种长期方案"，具体展开哪个看用户反馈，不用一次性把三种方式都详细讲一遍——信息量太大反而让人却步。

## 常见问题

- **重启 Firefox 后扩展图标不见了**：属于方式一的正常现象（临时加载不持久），重新走一遍"临时载入附加组件"就行；如果不想每次都重复这一步，参考上面方式二/三。
- **`about:debugging` 打不开或者找不到"临时载入附加组件"**：确认 Firefox 版本不太旧（建议 109 及以上，本模板设置的最低版本是 126，因为 Firefox 126 之前的 MV3 不支持 `options_page`），版本太旧的话部分功能可能失效。
- **签名失败**：`web-ext sign` 报错通常是 API Key/Secret 填错，或者 `manifest.json` 里的 `browser_specific_settings.gecko.id` 跟之前签过的版本冲突（同一个 id 换内容重新签名是允许的，但如果用户手动改过这个 id 又签过别的东西，可能需要生成一个新的 id）。
