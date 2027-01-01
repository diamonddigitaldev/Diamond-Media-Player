"use strict";

// The app's own bridge, window.electronAPI. It runs sandboxed, where only
// "electron" can be required: anything else leaves the bridge undefined. So the
// channels are a copy of constants.js's, which test/preload.test.js checks.

const { contextBridge, ipcRenderer } = require("electron");

const IPC = {
    MEDIA_TAKE_WAITING: "media:take-waiting",
    MEDIA_BROWSE: "media:browse",
    MEDIA_OPEN_DROPPED: "media:open-dropped",
    MEDIA_STEP: "media:step",
    MEDIA_SHOW_IN_FOLDER: "media:show-in-folder",
    MEDIA_OPENED: "media:opened",
};

contextBridge.exposeInMainWorld("electronAPI", {
    takeWaiting: () => ipcRenderer.invoke(IPC.MEDIA_TAKE_WAITING),
    browse: () => ipcRenderer.invoke(IPC.MEDIA_BROWSE),
    openDropped: (files) => ipcRenderer.invoke(IPC.MEDIA_OPEN_DROPPED, files),
    step: (by) => ipcRenderer.invoke(IPC.MEDIA_STEP, by),
    showInFolder: () => ipcRenderer.invoke(IPC.MEDIA_SHOW_IN_FOLDER),
    onOpened: (callback) => {
        ipcRenderer.on(IPC.MEDIA_OPENED, (_event, opened) => callback(opened));
    },
});
