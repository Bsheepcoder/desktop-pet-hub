/**
 * 面板 UI 审计：起一个隔离实例，逐视图测量并存截图。
 *
 *   npm run audit:ui
 *   → apps/desktop/.ui-audit/{panel,library,plugins,scenes,settings,debug}.png + report.json
 *
 * 测的是可验证项：溢出、字号、点击目标、对比度、截断、常驻元素。
 * 用它做回归——改完样式先跑这个，再看截图。
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const electron = require("electron");

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const work = path.join(root, ".ui-audit");
const userData = path.join(work, "userdata");
const out = work;
/** `--banner`：先把一个包塞进投递箱，让更新横幅真的显示出来再量。 */
const withBanner = process.argv.includes("--banner");

await rm(work, { recursive: true, force: true });
await mkdir(userData, { recursive: true });

if (withBanner) {
  const src = path.join(root, "updates-out");
  if (!existsSync(path.join(src, "update.json"))) {
    console.error("[ui-audit] 没有 updates-out/，先跑 npm run update:pack");
    process.exit(2);
  }
  const inbox = path.join(userData, "updates");
  await mkdir(inbox, { recursive: true });
  for (const f of await readdir(src)) {
    if (f.endsWith(".zip") || f === "update.json") {
      await copyFile(path.join(src, f), path.join(inbox, f));
    }
  }
}

const child = spawn(electron, ["."], {
  cwd: root,
  env: { ...process.env, PET_USER_DATA: userData, PET_UI_AUDIT: out },
  stdio: ["ignore", "pipe", "pipe"],
});

let log = "";
for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (log += d.toString()));

const code = await new Promise((resolve) => {
  const timer = setTimeout(() => {
    child.kill("SIGKILL");
    resolve(-1);
  }, 90_000);
  child.on("exit", (c) => {
    clearTimeout(timer);
    resolve(c ?? 1);
  });
});

const file = path.join(out, "report.json");
if (code !== 0 || !existsSync(file)) {
  console.error(`[ui-audit] 失败（exit ${code}）\n${log}`);
  process.exit(1);
}

const payload = JSON.parse(await readFile(file, "utf8"));
const report = payload.views ?? [];
const toast = payload.toast;

// ── 把测量结果打成人能读的摘要 ──────────────────────────

const SEV = { blocker: "阻断", major: "重要", minor: "细节" };
const findings = [];

for (const { view, data } of report) {
  if (!data) {
    findings.push({ sev: "blocker", view, msg: "探针没有返回任何数据（页面可能没起来）" });
    continue;
  }

  if (data.activeView !== view) {
    findings.push({ sev: "major", view, msg: `切页失败：当前显示的是 ${data.activeView}` });
  }
  if (data.docScroll?.overflowX) {
    findings.push({ sev: "blocker", view, msg: `出现横向滚动条（${data.docScroll.scrollW} > ${data.viewport.w}）` });
  }
  if (data.viewBox?.overflows) {
    findings.push({
      sev: "major",
      view,
      msg: `视图内容超出可视区：scrollHeight ${data.viewBox.scrollHeight} > clientHeight ${data.viewBox.clientHeight}，溢出部分用户看不到`,
    });
  }
  for (const t of data.tinyText ?? []) {
    findings.push({ sev: "minor", view, msg: `字号 ${t.fontSize}px < 11px：${t.el}` });
  }
  for (const t of data.smallTargets ?? []) {
    // 桌面指针的下限取 24px；24–31 在桌面上够用，只记细节。
    // （32px 是触屏口径，拿它要求桌面面板会让报告失去可信度。）
    const min = Math.min(t.w, t.h);
    findings.push({
      sev: min < 24 ? "major" : "minor",
      view,
      msg: `点击目标 ${t.w}×${t.h}px${min < 24 ? "（< 24，偏小）" : "（桌面够用）"}：${t.el}`,
    });
  }
  for (const t of data.lowContrast ?? []) {
    findings.push({
      sev: t.ratio < 3 ? "major" : "minor",
      view,
      msg: `对比度 ${t.ratio}:1（${t.fontSize}px/${t.weight}）：${t.el}`,
    });
  }
  for (const t of data.clipped ?? []) {
    findings.push({ sev: "minor", view, msg: `文本被截断（需要 ${t.need}px，只有 ${t.has}px）：${t.el}` });
  }
  for (const t of data.outOfView ?? []) {
    findings.push({ sev: "major", view, msg: `元素超出窗口：${t.el} → right ${t.right} / bottom ${t.bottom}` });
  }
}

// 操作回执：它浮在内容之上，出错时用户唯一的解释来源
if (toast?.error) {
  findings.push({ sev: "blocker", view: "toast", msg: toast.error });
} else if (toast) {
  const { shown, after, shiftsLayout } = toast;
  if (shown.hidden || shown.on !== "1") {
    findings.push({ sev: "blocker", view: "toast", msg: "触发后没有显示" });
  }
  if (shown.w < 120 || shown.h < 20) {
    findings.push({ sev: "major", view: "toast", msg: `回执尺寸异常 ${shown.w}×${shown.h}` });
  }
  if (shown.right > 900 + 1 || shown.bottom > 560 + 1 || shown.w > 900) {
    findings.push({ sev: "major", view: "toast", msg: `回执超出窗口：right ${shown.right} / bottom ${shown.bottom}` });
  }
  if (shiftsLayout) {
    findings.push({ sev: "major", view: "toast", msg: "回执出现时把页面撑出了滚动条（它应该浮在上面，不参与布局）" });
  }
  if (!after.hidden) {
    findings.push({ sev: "major", view: "toast", msg: "4.2 秒后仍然可见，自动消失失效" });
  }
}

const head = `\n[ui-audit] ${report.length} 个视图：${report.map((r) => r.view).join(" / ")}`;
console.log(head);
console.log(`  视口 ${report[0]?.data?.viewport?.w}×${report[0]?.data?.viewport?.h}`);

if (findings.length === 0) {
  console.log("  没有发现可测量的问题");
} else {
  for (const sev of ["blocker", "major", "minor"]) {
    const list = findings.filter((f) => f.sev === sev);
    if (list.length === 0) continue;
    console.log(`\n  ── ${SEV[sev]}（${list.length}）`);
    for (const f of list) console.log(`   [${f.view}] ${f.msg}`);
  }
}

console.log(`\n  截图与原始数据：${out}`);
