"use strict";

// The app's own bridge, window.electronAPI. It runs sandboxed, where only
// "electron" can be required: anything else leaves the bridge undefined.

const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {});
