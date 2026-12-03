# Desktop Pet Hub

把 Agent 的运行状态渲染成桌面角色。**本仓库当前只有表现层，不含任何 Agent 接入。**

- Windows + macOS 双端，同一份代码
- 角色包格式复用 `character-forge/1`（来自 `character-generator-v1`）
- 状态一律由调试面板灌入 —— "没有 Agent 也能验证兼容性"是本项目的第一条设计约束

---

## 为什么先做表现层

三个原因：

1. **能验证**。若一开始就接 Agent，任何异常都同时有三个嫌疑人（观测错、映射错、渲染错），排查成本翻几倍。
2. **有复用**。表现层是唯一与"哪个 Agent"无关的部分，做完就固定下来。
3. **可停机**。停在任意阶段，产物都独立可用。

---

## 快速开始

```bash
npm install
npm run dev          # 构建并启动
npm test             # 24 项：core 状态机 13 + 导入链路 11
npm run typecheck
```

首次启动没有角色，调试面板会自动弹出，点“选择角色包”导入一个 `character-forge/1` 的 zip。
示例包可用 `character-generator-v1` 的导出结果。

**冒烟测试**（带真窗口 + 逐态截图，不需要人看）：

```bash
npm run smoke -- "D:\path\to\pack.zip"
# → apps/desktop/.smoke-shots/{offline,idle,...}.png + report.json
```

它验三件单测验不了的事：Chromium 真能解 alpha WebM、窗口真的是透明的、8 个状态真的换画面。

打包：

```bash
npm run dist:win     # NSIS，x64
npm run dist:mac     # dmg + zip，arm64/x64
```

---

## 仓库结构

```
packages/core/          纯 TS，零运行时依赖
  src/state.ts          8 个统一状态、优先级、驻留时长
  src/mapping.ts        状态 → 动作组（数据驱动，含回落链）
  src/machine.ts        优先级 + 两档驻留 + 心跳衰减
  test/                 node --test

apps/desktop/
  src/main/
    main.ts             入口：锁、IPC、菜单、冒烟钩子
    pet-window.ts       透明/置顶/穿透/拖动（平台差异全在这一个文件）
    media-protocol.ts   pet-media:// + Range
    media-url.ts        URL 拼装（不 import electron，所以能被单测）
    character-store.ts  角色包导入与恢复
    state-host.ts       状态宿主（唯一写入点）
    dev-panel.ts        调试面板窗口
  src/preload/          contextBridge 白名单
  src/renderer/pet/     桌宠页（无框架，两个 <video> 交叉淡化）
  src/renderer/debug/   假事件面板
  src/shared/ipc.ts     两端共用的契约
  scripts/smoke.mjs     真窗口冒烟 + 截图
  test/                 导入链路单测
```

---

## 设计要点（先看这几条，能省一天）

**状态权属在主进程。** 渲染进程不持有"当前状态"，只画收到的指令。将来接 Agent，只需要往 `state-host.ts` 的 `apply()` 里灌事件，不动渲染层。

**动作组是数据，不是类型。** `character.json` 里的 `group_name` 原样带出，映射表在 `mapping.ts`。新增素材不改代码。

**绝不使用 `setIgnoreMouseEvents(true, { forward: true })`。** 它会把 `mousemove` 送进透明区域，把下层的鼠标样式抢成 `cursor-move`。本项目只有"穿透"和"不穿透"两态。

**交叉淡化用两个 `<video>`。** 单 `<video>` 直接换 `src` 会黑一帧。

**`focusable: false` 只默认开在 macOS。** 在 Windows 上它会伤及原生右键菜单与滚轮，属待实测项。

---

## 状态模型

| 状态 | 优先级 | 终态 | 默认组 |
|---|---|---|---|
| waiting | 7 | 否 | alert → work → idle |
| error | 6 | 是 | error → idle |
| paused | 5 | 是 | idle |
| working | 4 | 否 | work → think → idle |
| thinking | 3 | 否 | think → work → idle |
| done | 2 | 是 | done → idle |
| idle | 1 | 否 | idle |
| offline | 0 | 否 | idle |

- 状态级最小驻留 400ms，终态 3000ms 后自动回 `idle`
- `waiting` 不衰减（它是唯一要人立刻行动的态）
- 90 秒无心跳 → `idle`，5 分钟 → `offline`

---

## 文档

- [MVP方案](docs/MVP方案.md) —— 范围、阶段、验收、工作量
- `docs/design/` —— 表现层方案、架构设计、可行性评估等上游设计文档

---

## 已经验过什么

| 项 | 结论 | 证据 |
|---|---|---|
| 状态机（优先级 / 驻留 / 衰减） | 过 | 13 项单测 |
| 角色包导入（穿越拦截 / NFC-NFD / 反斜杠条目 / 缺失动作） | 过 | 11 项单测 |
| Chromium 解 alpha WebM | 过 | 冒烟截图四角 `A=0`、中心 `A=255` |
| 窗口透明 | 过 | `capturePage` 输出真带 alpha |
| 8 态真的换画面 | 过 | `idle` vs `working` 像素差 32% |
| macOS 全部图形行为 | **未验** | 开发机为 Windows |

---

## 已知限制

| 限制 | 状态 |
|---|---|
| macOS 侧的 `type:'panel'` / `focusable:false` / `acceptFirstMouse` / `roundedCorners` | 按源码与文档实现，**开发机为 Windows，尚无真机验证** |
| Windows 独占全屏（DirectX exclusive）之上不显示 | 技术无解，如实标注 |
| 签名与公证产物 | 必须在 macOS 上构建，且需 Apple Developer 账号 |
| 多宠物并存 | 架构已留位（一宠一窗），MVP 只跑一只 |
| zip 里的符号链接 / 加密条目 | 未处理（`fflate` 不展开符号链接） |
