"use strict";

// Loaded into the app before its own code. The tests' windows open without
// taking the focus, so they don't interrupt whoever is using the computer.

// Playwright drops NODE_OPTIONS, so the first launch gets this here.
require("./watch-settings.cjs");

const { app } = require("electron");

// "-r <this file>" is in the app's argv, where it would look like a file to open.
const at = process.argv.indexOf(__filename);
if (at > 0) process.argv.splice(at - 1, 2);

// For a test of the system's media controls: an ID of its own, so it only ever controls its own copy.
if (process.env.DMP_TEST_APP_ID) {
    app.setAppUserModelId(process.env.DMP_TEST_APP_ID);
    app.setAppUserModelId = () => {};
}

app.on("browser-window-created", (_event, win) => {
    win.show = () => win.showInactive();
    win.focus = () => {};
    // The computer's own mouse would show and hide the controls. The tests' clicks don't come from it.
    win.setIgnoreMouseEvents(true);
});

const Module = require("module");
const load = Module._load;
let quiet = null;
Module._load = function (name, ...rest) {
    const loaded = load.call(this, name, ...rest);
    if (name !== "electron") return loaded;
    if (!quiet) {
        class QuietWindow extends loaded.BrowserWindow {
            constructor(options) {
                super({ ...options, show: false });
                if (options?.show !== false) this.showInactive();
            }
        }
        // BrowserWindow.getAllWindows() finds windows by this name.
        Object.defineProperty(QuietWindow, "name", { value: "BrowserWindow" });
        quiet = new Proxy(loaded, { get: (target, key) => (key === "BrowserWindow" ? QuietWindow : target[key]) });
    }
    return quiet;
};
