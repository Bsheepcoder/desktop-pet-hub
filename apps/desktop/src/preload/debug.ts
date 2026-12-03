/**
 * 调试面板的 preload。
 */

import { contextBridge, ipcRenderer } from "electron";

import type { DebugBridge, DebugStatus, UnifiedState } from "../shared/ipc";

const bridge: DebugBridge = {
  setState: (state: UnifiedState) => {
    void ipcRenderer.invoke("state:apply", state);
  },
  flood: (count: number) => {
    void ipcRenderer.invoke("debug:flood", count);
  },
  getStatus: () => ipcRenderer.invoke("debug:status") as Promise<DebugStatus>,
  onStatus: (cb) => {
    ipcRenderer.on("debug:status", (_e, s: DebugStatus) => cb(s));
  },
  importPack: () => ipcRenderer.invoke("debug:import") as Promise<{ ok: boolean; message: string }>,
};

contextBridge.exposeInMainWorld("debug", bridge);
