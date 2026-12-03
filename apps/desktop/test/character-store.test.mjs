import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { zipSync, strToU8 } from "fflate";

import { PackError, importPack, loadInstalled } from "../dist/main/character-store.js";

function makeManifest(over = {}) {
  return JSON.stringify({
    format: "character-forge/1",
    version: 1,
    name: "测试角色",
    actions: [
      { name: "站", group_name: "idle", loop: true, file: "actions/idle.webm" },
      { name: "跑", group_name: "work", loop: true, file: "actions/work.webm" },
    ],
    ...over,
  });
}

function makeZip(files) {
  const out = {};
  for (const [k, v] of Object.entries(files)) {
    out[k] = typeof v === "string" ? strToU8(v) : v;
  }
  return zipSync(out);
}

const fakeVideo = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);

async function withTmp(fn) {
  const dir = await mkdtemp(path.join(tmpdir(), "pet-test-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("正常导入：解出文件、分组、生成协议 URL", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest(),
      "actions/idle.webm": fakeVideo,
      "actions/work.webm": fakeVideo,
      "master.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    });

    const c = await importPack(zip, dir);
    assert.equal(c.view.name, "测试角色");
    assert.equal(c.view.actions.length, 2);
    assert.deepEqual(c.view.groups, ["idle", "work"]);

    const idle = c.view.actions.find((a) => a.group === "idle");
    assert.ok(idle);
    assert.ok(idle.url.startsWith("pet-media://local/stream?path="));
    assert.ok(idle.url.includes(encodeURIComponent("idle.webm")));

    // 文件真的落了盘
    const onDisk = path.join(dir, c.view.id, "idle.webm");
    assert.equal((await stat(onDisk)).size, fakeVideo.length);
  });
});

test("拒绝没有 character.json 的 zip", async () => {
  await withTmp(async (dir) => {
    await assert.rejects(
      () => importPack(makeZip({ "readme.txt": "hi" }), dir),
      (e) => e instanceof PackError && /character\.json/.test(String(e)),
    );
  });
});

test("拒绝不认识的 format", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest({ format: "something-else/9" }),
      "actions/idle.webm": fakeVideo,
    });
    await assert.rejects(
      () => importPack(zip, dir),
      (e) => e instanceof PackError && /格式/.test(String(e)),
    );
  });
});

test("拒绝无任何可用动作的包", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({ "character.json": makeManifest({ actions: [] }) });
    await assert.rejects(
      () => importPack(zip, dir),
      (e) => e instanceof PackError && /任何可用动作/.test(String(e)),
    );
  });
});

test("动作文件缺失时跳过，不整体失败", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest(),
      "actions/idle.webm": fakeVideo,
      // work.webm 故意不存在
    });
    const c = await importPack(zip, dir);
    assert.equal(c.view.actions.length, 1);
    assert.deepEqual(c.view.groups, ["idle"]);
  });
});

test("路径穿越条目被丢弃（不进磁盘、不进动作表）", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest({
        actions: [{ name: "坏", group_name: "idle", file: "../../evil.webm" }],
      }),
      "../../evil.webm": fakeVideo,
      "actions/ok.webm": fakeVideo,
    });
    await assert.rejects(
      () => importPack(zip, dir),
      (e) => e instanceof PackError && /任何可用动作/.test(String(e)),
    );
    // 被拒后不能留下空目录
    const left = await readdir(dir).catch(() => []);
    assert.deepEqual(left, []);
  });
});

test("只 idel 的包导入后能被重新加载", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest({ actions: [{ name: "站", group_name: "idle", file: "actions/idle.webm" }] }),
      "actions/idle.webm": fakeVideo,
    });
    const first = await importPack(zip, dir);
    const again = await loadInstalled(dir);
    assert.ok(again);
    assert.equal(again.view.id, first.view.id);
    assert.equal(again.view.actions.length, 1);
    assert.ok(again.view.actions[0]?.url.includes("idle.webm"));
  });
});

test("NFC/NFD 文件名差异能被兜住", async () => {
  await withTmp(async (dir) => {
    // 清单里用 NFC，zip 条目用 NFD
    const nfd = "actions/caf\u00e9.webm".normalize("NFD");
    const zip = makeZip({
      "character.json": makeManifest({
        actions: [{ name: "咖啡", group_name: "idle", file: "actions/caf\u00e9.webm" }],
      }),
      [nfd]: fakeVideo,
    });
    const c = await importPack(zip, dir);
    assert.equal(c.view.actions.length, 1);
    // 文件名以条目真名落盘（NFD），不是清单里的 NFC
    const entries = await readdir(path.join(dir, c.view.id));
    const webm = entries.find((n) => n.endsWith(".webm"));
    assert.ok(webm);
    assert.equal(webm.normalize("NFC"), "caf\u00e9.webm".normalize("NFC"));
    const bytes = await readFile(path.join(dir, c.view.id, webm));
    assert.equal(bytes.length, fakeVideo.length);
  });
});

test("zip 里用反斜杠分隔的条目也能找到（Windows 打 zip 常见）", async () => {
  await withTmp(async (dir) => {
    const zip = makeZip({
      "character.json": makeManifest({
        actions: [{ name: "站", group_name: "idle", file: "actions/idle.webm" }],
      }),
      "actions\\idle.webm": fakeVideo,
    });
    const c = await importPack(zip, dir);
    assert.equal(c.view.actions.length, 1);
    assert.equal(c.view.actions[0].name, "站");
  });
});

test("空目录 loadInstalled 返回 undefined", async () => {
  await withTmp(async (dir) => {
    assert.equal(await loadInstalled(path.join(dir, "nonexistent")), undefined);
  });
});
