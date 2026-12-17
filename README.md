# UniPhone 通用套件与注入器（SillyTavern Extension）

为任意 SillyTavern（v1.14.0+）角色卡一键无损挂载 **UniPhone 通用小手机（29 APP）**、**动态粒子轮盘悬浮球**、**多皮肤对话头像气泡**、**行动选项（1~4 档）**、**暗骰/掷骰渲染**、**变量更新栏万金油** 与 **MVU 近期事件记忆**。

> **免安装在线试用**：可直接打开 [**UniPhone 全量交互沙盒预览（29 APP + 楼层套件）**](https://liarmttt.github.io/ST-UniPhone/) 体验真实手机壳与内置 APP 交互（沙盒采用示例夹具数据，真实模型与世界书联动请以 SillyTavern 实机安装为准）。
>
> **开源自由改造 & 欢迎共创**：本项目完全开源，**你可以按自己的喜好随意改造、换皮、二改或增删 APP / 套件**，也非常欢迎通过 [GitHub Issues](https://github.com/LiarMTTT/ST-UniPhone/issues) 提出建议、反馈问题，或直接发 Pull Request 参与开发！

## 核心亮点

- **完整自包含无损注入（双源 MVU + 模块化世界书 + 原卡世界书零丢失）**：按勾选模块将全套酒馆助手脚本（含**国外主源自动切国内镜像 + 国内镜像备用**双源 MVU 加载器，检测到原卡已启用自有 MVU 时自动禁用防双开冲突）、美化正则与模块化 MVU 世界书（`[initvar]` 初始变量、`00·变量输出格式与总则`、`01~07` 模块化 `[mvu_update]` 含 `04·近期事件与记忆压缩`，外加气泡/行动选项 1~4 档/掷骰）写入角色卡；支持「**创建并绑定完整独立世界书**（100% 完整克隆原卡世界书全部条目 + 合并套件条目，原卡旧书零改动并同步写回 `character_book` 保证导出 PNG 自包含）」与「纯内嵌 `character_book`」二选一，支持「先复制独立副本再注入」与一键干净卸载。
- **APP 开关 ↔ 绑定世界书真实联动**：在小手机「设置 → 应用」开关任意 APP 或切换「日常精简」，直接同步修改当前卡绑定世界书内对应 `[UniPhone·MVU][mvu_update]01~07` 条目的启用状态与内容（绝不双份重复注入隐形提示词），关掉不用的 APP 立即省 Token；已配置「沿用原卡并搭桥」或「字段级合并」的域自动跳过或仅拼增量字段。
- **老卡 / MVU 自动识别与四选一策略（含保留原卡双向搭桥）**：支持「纯用通用小手机（仅关原版状态栏）」「关闭旧状态栏并自动投影适配」「**保留原卡状态栏前端与变量更新条目，并与小手机双向适配搭桥**」「仅保留原版状态栏」；自动扫描 11 大常见重叠变量域（环境时间、玩家资金、角色档案、资产背包、衣柜、任务、积分商店、近期事件、居所据点、载具车库、配方锻造），每域独立四选一（沿用原卡并搭桥 / 字段级合并增量补缺 / 采用小手机套件 / 各自独立并可选隐藏重复 APP），读/写自动按别名双向回译至原卡真实路径。
- **UP 管理面板「Agent 助手」多轮对话操作窗口**：在独立浮窗/全屏管理窗第 5 页签内置类 Agent 操作台（`agent-console.js` 按需加载），支持多会话对话留存（本机 `IndexedDB` + `localStorage` 兜底，可新建/搜/改名/删/导出 MD & JSON，绝不污染剧情与变量）、透明上下文抽屉（5 项上下文挂件勾选、实时预计字数、4/8/16 历史轮数、钉选长期规则、0 额度本地压缩或 AI 压缩、完整发送预览）、0 额度本地快速诊断，以及「只读自动查、写入必出可视化差异提案卡由玩家点确认执行并自动留存快照支持一键撤销」的安全闭环。
- **29 款内置 APP**：包含真实 `#sheld` 全屏阅读与侧栏陪伴抽屉、AI 绘坊（Plana 风格 + 法典直连）、多卡联动衣柜（支持**单件 / 整套 / 批量含配图一键打包上传创意工坊**与工坊服饰包选人装入回写本机相册）、DIY 双引擎造 App 与原生内容拓展、云端创意工坊双通道（安装前权限与范围审查 +「衣柜服饰」专栏）、金手指可视化变量树（与楼层万金油双向联动）、MVU 近期事件 10 字段记忆与归档。
- **平板 & 桌面端友好 + 版本更新 & 双类 QR 控制**：魔棒菜单直开独立居中浮窗 / 全屏管理窗（5 页签单行自适应 + 底部固定高对比度独立注入操作栏 + 顶栏与工具页「检测更新 / 一键更新扩展」+ 两类独立实时 QR 开关：UniPhone 入口默认关、MVU 基础操作默认开），注入副本自动命名为 `原卡名 · UniPhone版`，支持差异升级逐项取舍与整卡备份导出/还原。

## v1.2.8 幽讯与正文互通

- 幽讯单聊、群聊会参考当前存档的近期正文、玩家与联系人资料、双方位置和在场状态。面对面也可以发消息。已离开时不默认看见现场，位置未知时不猜测距离。
- 酒馆通道与独立模型都保留双方的发言顺序。读取当前绑定的主世界书、附加书、聊天书、全局书和玩家人设书。未绑定主书时可读卡内嵌书。优先保留命中的设定，跳过禁用条目、变量更新规则和未命中的关键词条目。
- 正文生成时附上按会话分组的近期私信备忘，标明参与者。手机收起后也生效，不增加可见楼层。手动「带入正文」的原文会去重。切换存档、切卡、停用互通时清除旧备忘，不删除已存消息。
- 互通默认开启。**使用独立模型时，相关剧情和设定会一起发往你填写的接口。** 可到「设置 → 通用 → 幽讯与正文互通」关闭并保存模型设置。互通开关不影响手动摘录。
- 手机按当前聊天筛选资料，按长度保留近期内容，不执行主线递归扫描、定时效果或变量更新。幽讯的动态、评论和其他应用不会自动获得这些私信。

**从 1.2.7 升级时**，若关闭过应用自动更新，请在套件管理里一并升级「幽讯」和「设置」。通用包仍为 29 个应用，独立随卡版需要单独更新。

## v1.2.7 主屏与阅读

- 主屏按可用空间排列应用，保留手动布局。通用手机内置 29 个应用。额外应用由角色卡或扩展按需注册，通用包不附带角色卡专属地图。
- 窄屏正文把头像与操作键放到消息头，整段文字使用气泡内宽。拖动和回弹使用浏览器动画帧。
- 《尸鬼 v1.1.1》自带专用手机，通用插件不接管该卡。其他卡仍可按原流程使用插件。
- 平板「立绘大图」左侧固定立绘，右侧滚动资料。设置的「角色词库」直达绘坊的角色页，保留角色外貌与服装间的空行。
- 设置抽屉和管理窗口显示当前版本。创意工坊导出的衣柜包也会记录实际运行的手机版本。

**从 1.2.6 升级时**，若关闭了应用自动更新，手机可能仍在使用旧版的设置、AI 绘坊和创意工坊。打开「魔棒菜单 → UniPhone 套件管理 → 提醒与工具 → 单 APP 模块运行态与独立热升级」，点「热升级未适配旧版 APP」。自行适配过的模块会保留，按需逐项复核。

## v1.2.6 小窗显示修复

- 恢复插件模式下的卡片留白和辅助文字颜色，改善窄屏、大字、横屏时的排版与滑动。
- 近期事件支持公历日期、时间段和旧版剧情天数。归档前可以核对将合并和保留的记录，原有选择规则不变。
- 修复带前导零的货架编号、任务时限和带单位的载具读数。修正角色档案、自身、居所和聊天工具栏在小窗里的挤压。

更新扩展后请刷新酒馆页面，让新外壳生效。如果日期或货架仍显示旧内容，请在套件管理的「提醒与工具」中检查应用版本。保留自定义适配，只更新已确认可以替换的应用。无需重新注入角色卡。

## 安装方式（SillyTavern v1.14.0+）

1. 打开 SillyTavern → 顶部 **扩展（Extensions）** → **安装扩展（Install extension）**；
2. 粘贴以下 Git URL 点击安装并刷新页面：
   ```text
   https://github.com/LiarMTTT/ST-UniPhone
   ```
3. 点击输入框左下角 **魔棒菜单 → UniPhone 套件管理** 打开管理窗口，选择任意角色卡一键接入（推荐保持勾选「先复制独立副本再注入」）。

> 本插件支持从任意仓库名安装，扩展路径自动动态解析，无需手动改目录名。

## 外部扩展联动 JS 接口（`apiVersion: 1`）

从 `v1.2.2` 起，`ST-UniPhone` 通过全局宿主对象 `window.__twUniPhoneExt` 对外提供轻量、跨换卡自动保活的第三方 SillyTavern 扩展联动接口，方便其他扩展（例如 MVU 存档、跑团系统、专属状态面板等）直接把页面挂载为小手机里的独立 APP，并感知小手机内的变量改动：

- **方法一览**：
  - `window.__twUniPhoneExt.registerExternalApp(def)`：注册独立外部 APP（`id` 须匹配 `/^[a-zA-Z][a-zA-Z0-9_-]{1,47}$/`，禁止覆盖内置 29 个 APP ID；换卡或重载小手机后自动重挂）
  - `window.__twUniPhoneExt.unregisterExternalApp(id)`：卸载外部 APP 并清理独立样式（若正打开该 APP 会自动退回主屏）
  - `window.__twUniPhoneExt.listExternalApps()`：列出当前已注册的外部 APP 及其挂载态
  - `window.__twUniPhoneExt.redrawExternalApp(id)`：安全通知重绘（遵循输入法防打断，支持按 `shouldShow(stat)` 刷新主屏图标）
  - `window.__twUniPhoneExt.getCurrentStat()`：只读获取当前最新 `stat_data` 副本
  - `window.__twUniPhoneExt.openApp(id)`：展开小手机并直达指定 APP
- **生命周期与变量事件（`window` 上的 `CustomEvent`）**：
  - `tw-uniphone:ready`（`detail: { api, version, apiVersion }`）：UniPhone 宿主入口就绪（若第三方扩展先加载，也可先把回调 `(api) => ...` 或 APP 定义对象推入 `window.__twUniPhoneQueue` 数组，UniPhone 启动时自动消化）
  - `tw-uniphone:mounted` / `tw-uniphone:unmounted`：小手机随当前角色卡挂载或卸载
  - `tw-uniphone:vars-changed`（`detail: { op: 'set' | 'remove', path, scope }`）：玩家在金手指 / 衣柜 / 资产等小手机界面直接修改或删除变量落盘后触发，便于外部存档类插件同步状态
- **最小接入示例（15 行代码）**：
  ```js
  function mountMyPluginApp(api) {
    api.registerExternalApp({
      id: 'ext_demo_panel',       // 仅字母/数字/_/-，不含冒号，不可与内置 APP 重名
      name: '扩展面板',
      icon: 'puzzle',             // Tabler 图标名
      color: '#6b8afd',           // #rrggbb 主题强调色
      pluginId: 'my-st-plugin',
      pinToHome: true,            // 挂到主屏网格（自动避开内置布局，满页自动扩页）
      pinToRail: false,           // 可选：同时挂到全屏模式左侧快捷栏
      shouldShow: (S) => !!S,     // 可选：按当前卡变量决定是否显示图标
      css: '.my-card{padding:12px;border-radius:12px;background:rgba(255,255,255,.06)}',
      view(ctx) {
        const keys = Object.keys(ctx.S || {});
        return ctx.ui.head('扩展面板', `${keys.length} 个根变量`, [], ctx.back)
          + `<div class="my-card"><button class="ph-btn" data-ph-act="${ctx.act('ping', 'ok')}">测试交互</button></div>`;
      },
      actions: {
        ping(ctx, msg) { console.log('clicked:', msg, ctx.S); },
      },
    });
  }
  if (window.__twUniPhoneExt) mountMyPluginApp(window.__twUniPhoneExt);
  else (window.__twUniPhoneQueue = window.__twUniPhoneQueue || []).push(mountMyPluginApp);
  ```

## 配套制卡工作流 · TavernWeave（双倍轮椅）

如果你手里还没有角色卡，或想用 AI Agent（Codex / Claude Code / Antigravity / DeepSeek Harness）从零制作、拆改旧卡、写世界书/MVU 变量或定制专属开场页，推荐搭配同作者开源的 **[TavernWeave（TW）](https://github.com/LiarMTTT/TavernWeave)**：

- **TavernWeave 管「做卡」**：用 23 个专职 Skill 辅助完成人设、开场白、世界书、MVU 变量与专属前端，经 `tw_card.py` 导出干净无侵入的标准 JSON / PNG 角色卡。
- **ST-UniPhone 管「玩卡」**：卡导出进酒馆后，用 UniPhone 一键无损挂载 29 APP 通用小手机、动态悬浮球与 5 大楼层套件，老卡也能自动识别并双向搭桥。
- **配套入口**：
  - GitHub 仓库：[https://github.com/LiarMTTT/TavernWeave](https://github.com/LiarMTTT/TavernWeave)
  - 奶人入门教程与全量沙盒引导：[https://liarmttt.github.io/TavernWeave/](https://liarmttt.github.io/TavernWeave/)

## 自由改造与参与开发

UniPhone 是完全开源项目，**欢迎你按自己的角色卡风格和游玩习惯随意魔改、换皮、删减模块或扩展新 APP**，也欢迎任何形式的交流与共建：

- 发现 Bug、适配问题或有新点子：欢迎到 [Issues](https://github.com/LiarMTTT/ST-UniPhone/issues) 提建议；
- 写出了新皮肤、新适配策略或实用改进：欢迎直接提交 Pull Request 一起完善！
