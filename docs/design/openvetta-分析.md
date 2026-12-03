# 拿 openVetta 做样本：适配器该写在 Agent 端，还是我们这边？

> v0.4 · 2026-12-02 · 基于本地 `D:\PROJECT\open-vetta` 源码实证
> 前置：[可行性评估.md](可行性评估.md)、[架构设计.md](架构设计.md)、[接入方式决策.md](接入方式决策.md)

> ⚠️ **本文结论的定位**（v0.5 修正）：下文论证的"内嵌插件"是**可选增强**，不是默认路径。
> 因为首要目标是兼容所有 Agent，默认路径必须不依赖 Agent 配合。请以 [兼容优先.md](兼容优先.md) 为准；本文保留的价值是——它证明了"精度上限长什么样"，以及状态模型被独立验证。

---

## 一、直接回答

**在 openVetta 这个样本上，插件写在 Agent 端明显更好，而且几乎没有第二种选择。**

不是理论偏好，是它源码里三件事同时成立：

| 事实 | 证据位置 | 含义 |
|---|---|---|
| Vetta 有 12 个 Coding Agent Hook 事件 | `packages/plugin-sdk/src/agent.ts` 的 `PLUGIN_CODING_AGENT_HOOK_EVENT_NAMES` | 我们能在它内部拿到精确事件，不必猜 |
| 插件跑在 renderer realm，**够不到桌宠窗口** | `docs/plugin/ui-slots.md`：全局浮层只能在宿主窗口内；`main/pet-window.ts` 是主进程独立 `BrowserWindow` | 插件只能"上报状态"，不能"渲染桌宠"——**这正好是我们要的分工** |
| 插件能发起本机 HTTP 请求 | `ctx.network.request`（`network.fetch` 权限，由主进程发起，无 renderer CORS 限制） | 插件能把归一化状态直接 POST 给我们的桌宠进程 |

三者拼起来就是一个完整的桥：**Agent 端插件当"眼睛"，我们当"身体"。**

---

## 二、Vetta 给了我们什么：12 个钩子 + 一条事件流

`packages/plugin-sdk/src/agent.ts:208-220`：

```
SessionStart / SessionEnd / UserPromptSubmit / PreToolUse / PermissionRequest /
PostToolUse / PostToolUseFailure / PreCompact / PostCompact /
SubagentStart / SubagentStop / Stop
```

对照我们的 7 态，**六个钩子就够覆盖全部**：

| 我们的状态 | 用哪个钩子 | 说明 |
|---|---|---|
| `idle` | `SessionStart` / `Stop` 后 | |
| `thinking` | 钩子**没有**，用 `ctx.conversation.on()` 的 `turn-start` + 首字间隔推断 | 这是唯一需要推断的状态，印证了 v0.3 说的"钩子普遍没有思考中" |
| `working` | `PreToolUse` → `PostToolUse` / `PostToolUseFailure` | 精确 |
| `waiting` | **`PermissionRequest`** | Vetta 明确有这个事件，且结果可返回 `permissionDecision` |
| `done` | `Stop` | |
| `error` | `PostToolUseFailure` / `Stop` 的失败语义 | |
| `offline` | `SessionEnd` / 插件 deactivate / 心跳超时 | |

`PermissionRequest` 是这里最有价值的一个：**它是"等人"状态的精确来源**，很多 Agent 没有这个钩子。这直接解决了 v0.3 里标为"最难拿"的 `waiting`。

---

## 三、反过来：写在我们这边，Vetta 只剩两条窄路

如果我们坚持不碰 Agent 端，对 Vetta 只能：

| 手段 | 实际能力 | 问题 |
|---|---|---|
| 读会话落盘 | `sessionsDirectory` 下按 `--<cwd 转横线>--` 分目录，内部 JSONL | 格式私有、随时会变、有缓冲延迟；`sessions/legacy/catalog.ts` 显示按 cwd 分目录，多会话还要自己归并 |
| 进程/窗口枚举 | 只知道"Vetta 开着" | 宠物只能做"在场"动画 |

**Vetta 桌面同时只展示一个活动会话**（`docs/plugin/conversation-and-agent.md`：所有对话 API 作用于"当前活动会话"），这比 v0.3 里担心的"多实例混流"要好一些——它内部本来就做了单会话收口。但外部读日志仍然拿不到这个收口结果。

对比一下就很清楚：

| | Agent 端插件 | 我们这边外挂 |
|---|---|---|
| 延迟 | 事件级，< 50ms | 0.5–2s（轮询落盘） |
| `waiting` | 有 `PermissionRequest`，精确 | 基本拿不到 |
| 稳定性 | 走官方权限模型，版本有兼容检查 | 格式私有，升级即坏 |
| 用户观感 | 在 Vetta 设置页里可见、可授权、可卸载 | 偷偷 tail 日志，像外挂 |

**结论：只要 Agent 有插件系统，就应该写成它的插件。** 这不是技术偏好，是"合法性"和"精度"同时更优。

---

## 四、但不能一刀切——两种宿主形态共用一套内核

写成 Agent 插件的前提是**它有插件系统**。Codex CLI 没有插件机制（只有 `notify` 钩子），Claude Code 只有 settings.json hooks，这时只能外挂。

所以架构上"插件写在哪边"不该由我们拍板，而应由 Agent 能力决定，**归一化内核只写一次，两种宿主共用**：

```
        ┌─────────────────────────────────────────────┐
        │  pet-core（我们写一次）                      │
        │  7 态 · 优先级 · 最小驻留 · 心跳 · 降级       │
        └──────────────▲──────────────▲───────────────┘
                       │              │
        形态 A：外挂式    │              │  形态 B：内嵌式
        adapter 进程      │              │  Agent 插件（Vetta / opencode）
        PTY / 钩子 / 日志  │              │  只做翻译 + POST 上报
                       │              │
              Codex / Claude Code    Vetta / opencode
```

两种形态的产物**是同一个上报协议**（v0.2 的 `{v, plugin, state, confidence, evidence, ts, seq}`），所以 pet-core 完全不知道自己是 A 还是 B。

差别只有部署方式：

| | 形态 A 外挂 | 形态 B 内嵌 |
|---|---|---|
| 分发 | 我们发可执行文件 | 打进 Agent 插件市场/`.vettapkg` |
| 授权 | 我们自己的同意流程 | 复用 Agent 的权限页（Vetta 的 `permissions` 数组） |
| 装钩子 | 我们改 Agent 配置（要还原能力） | **不用改**，插件系统本来就允许 |
| 失败影响 | 适配器崩，Agent 无感 | 插件崩，可能影响 Agent 自身 → 必须 try/catch 到底 |

**形态 B 的额外好处**：省掉 v0.3 里最脏的那件事——`needs.hookInstall` 的"改用户配置文件 + 一键还原"。Vetta 这类宿主天然给了插件授权面，我们不用碰用户的 `settings.json`。

---

## 五、openVetta 的实现，验证了什么、警告了什么

### 5.1 验证：我们的 7 态模型基本对得上

`apps/desktop/src/shared/pet-ipc.ts:20`：

```ts
export type PetActivityState =
  "idle" | "thinking" | "working" | "waiting_input" | "success" | "error" | "paused";
```

`main/pet/pet-session-presentation-controller.ts:32-40`：

```ts
const STATE_PRIORITY = {
  idle: 0, paused: 10, success: 20,
  thinking: 30, working: 40, error: 50, waiting_input: 60,
};
```

和我们 v0.2 的模型对照：

| 我们 | Vetta | 判断 |
|---|---|---|
| `waiting` | `waiting_input` | ✅ 一致，且都排最高 |
| `error` > `working` > `thinking` > `done` | `error(50) > working(40) > thinking(30) > success(20)` | ✅ **顺序完全一致** |
| `done` | `success` | ✅ 同义 |
| `offline` | 无（用 `paused` 表示中断） | ⚠️ 他们缺"未运行"，我们保留 |
| `paused`（中断/中止） | `paused` | ⚠️ 我们漏了"用户主动中断"这一态，建议补 |

**这是很有分量的独立验证**：一个成熟产品在没有和我们沟通的情况下，收敛出了几乎相同的 7 态与同样的优先级次序。说明这个模型不是拍脑袋。

唯一要补的是：**`aborted`（用户按了停止）应该和 `error` 分开**。Vetta 用 `paused` 处理它（`LIFECYCLE_INTENTS.aborted` → `paused` + 睡觉动作）。我们应把 `paused` 加进 7 态，变成 8 态。

### 5.2 警告一：Vetta 已有桌宠，我们是竞品也是补位

- 它有：独立透明置顶窗口（`main/pet-window.ts`）、8 段动作、空闲时段权重随机（`shared/pet-action-selection.ts` 的 `getWeightedPetActionIdsForNow`）、审批等待联动（`main/ipc/session.ts` 里四处 `petPresentationController.beginWaiting`）、锁屏暂停解码。
- 它没有：**多角色 / 导入角色包 / 切换桌宠**。

`shared/pet-config.ts` 的 `PetConfig` 字段是 `enabled / autoMode / alwaysOnTop / size / debugFrame / videoScale / videoBaseSizeByAction` —— **没有任何 `characterId`。** 动作是 `stoat_*` 一组写死的白鼬。

所以对 Vetta 用户，我们的卖点**不能是"有桌宠"**，只能是两条：

1. 跨 Agent 统一（一个宠物同时反映 Codex + Vetta + Claude Code，Vetta 内置的只看自己）
2. 用自己的角色（正好接 `character-generator-v1` 的产线）

### 5.3 警告二：`PetActionId` 是编译期字面量联合，这是他们做不了"导入角色"的根因

`shared/pet-actions.ts`：

```ts
export const PET_ACTIONS = [ ...8 个 definePetAction({ id: "stoat_..." }) ] as const;
export type PetActionId = (typeof PET_ACTIONS)[number]["id"];
```

动作 id 是**编译期字面量类型**，`PetConfig`、IPC 命令、设置页全部按这个联合收窄。要支持用户导入角色包，必须把这层改成运行时注册表 —— 牵动 schemaVersion、IPC、持久化、预览。

**这是我们必须在第一天就避开的设计陷阱**：从 v1 起，动作与角色必须是**运行时数据**（`character-forge/1` 的 `character.json` 天然就是），类型层只保留 `string` + 校验函数。否则等有了用户再改，就是一次全链路重构。

### 5.4 警告三：`PET_PRESENTATION_MIN_HOLD_MS = 3_000` 偏长

```
PET_PRESENTATION_MIN_HOLD_MS = 3_000   // 任一状态切换后的最小驻留
```

3 秒对"抖动抑制"有效，但代价是**宠物比 Agent 慢半拍**：工具只跑了 800ms，宠物要 3 秒才切走。它用在 `success`/`paused` 的"停留 3 秒再回 idle"上是合理的，用在所有状态上偏重。

建议我们分两档：

| 用途 | 建议值 |
|---|---|
| 状态最小驻留（防抖动） | **400–800ms** |
| `done` / `error` 停留后回 idle | 3000ms（照抄，这个是对的） |

### 5.5 警告四：Pet 是独立 BrowserWindow，插件注入不进去

`docs/agent/coding-agent/05-greenfield-rewrite/08-implementation-log/122-...differential.md:75` 明确写：跨页面验证时"**明确排除 Pet**、Quick Panel、Onboarding 和 `devtools://` 页面"。桌宠是独立 page。

含义：**别指望用 Vetta 插件去改它的桌宠外观或动作**。插件能做的只有两件事——上报状态、在设置页塞一个 UI 块（`PetSettingsView` 有 `aiAssistSlot` 插槽）。想换角色，只能在 Vetta 之外自己开窗口。

---

## 六、决策表

| 问题 | 结论 |
|---|---|
| 在 Vetta 上，适配器写 Agent 端还是我们这边？ | **Agent 端**。12 个钩子 + `PermissionRequest` + `network.request`，精度和合法性问题都解决 |
| 那为什么不全都写 Agent 端？ | 因为 Codex CLI / Claude Code 没有插件系统，只有钩子或什么都没有。必须有形态 A 兜底 |
| 两种形态怎么共存？ | 归一化内核 + 上报协议只写一次；形态只是"眼睛怎么装"，不改变 pet-core |
| Vetta 的实现教会我们什么？ | 7 态与优先级顺序基本正确（建议补 `paused`）；`PetActionId` 严禁做成编译期字面量；最小驻留别照抄 3s |
| 对 Vetta 用户我们的价值是什么？ | 不是"有桌宠"，是"跨 Agent 统一"+"能用自己的角色" |

---

## 七、对现有文档的修正

| 文档 | 原结论 | 修正 |
|---|---|---|
| 架构设计.md | 7 态 | **建议 8 态**：补 `paused`（用户主动中断），与 `error` 区分。Vetta 的实测支持这个判断 |
| 接入方式决策.md | 一律"我们写适配器" | 改为**"按 Agent 能力选形态"**：有插件系统 → 内嵌（形态 B）；只有钩子/CLI → 外挂（形态 A） |
| 接入方式决策.md | "同一 Agent 多实例事件混流"是硬边界 | Vetta 内部已做单活动会话收口，这条对 Vetta 不成立；但 Codex/Claude 多开仍需要 `session` 粒度 |
| 架构设计.md | `hookInstall` 需同意/还原 | 形态 B 不需要：宿主本来就允许插件注册钩子，直接复用其权限页 |
