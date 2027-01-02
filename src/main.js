"use strict";

const fs = require("fs");
const path = require("path");
const { app, dialog, shell } = require("electron");
const { APP_NAME, IPC, AUDIO_EXTENSIONS, VIDEO_EXTENSIONS, SETTINGS_DEFAULTS, SETTINGS_CHECKS } = require("./constants");
const { menuItems } = require("./menu");
const { filesNamed, createOpener } = require("./core/opening");
const { keepOldSettings } = require("./core/saved-settings");

const kit = require("@diamonddigitaldev/electron-kit/main").start({
    appId: "com.diamonddigitaldev.diamondmediaplayer",
    // package.json's name also names the settings folder, so it stays as it was in 1.x.
    name: APP_NAME,
    log: "file",
    updates: {},
    settings: {
        defaults: SETTINGS_DEFAULTS,
        checks: SETTINGS_CHECKS,
        mainOnly: ["lastOpenedDirectory"],
        version: 1,
        // 1.x's own keys are left in the file, for anyone who goes back to it.
        migrate: (settings, from, old) => (from < 1 ? { ...keepOldSettings(old), ...settings } : settings),
    },
    menu: { items: menuItems({ openFile: browse, fullScreen: toggleFullScreen }) },
    credits: {
        lines: [
            ["Created and maintained by ", { text: "Diamond Digital Development", href: "https://diamonddigital.dev" }, "."],
            ["Logo designed by ", { text: "TheFuturisticIdiot", href: "https://github.com/TheFuturisticIdiot" }, "."],
            "This software is licensed under the Apache 2.0 license.",
            // Its license's text is in licenses/.
            "Speed and pitch use Signalsmith Stretch by Geraint Luff, under the MIT license.",
        ],
        donate: "https://buymeacoff.ee/willtda",
    },
});

const opener = createOpener((opened) => kit.windows.main()?.webContents.send(IPC.MEDIA_OPENED, opened));

/** Show the Open dialog, in the folder it was last used in, and play what's chosen. */
async function browse() {
    const { lastOpenedDirectory } = kit.settings.get();
    const options = {
        properties: ["openFile"],
        filters: [
            { name: "Audio and Video", extensions: [...AUDIO_EXTENSIONS, ...VIDEO_EXTENSIONS] },
            { name: "All Files", extensions: ["*"] },
        ],
        defaultPath: lastOpenedDirectory && fs.existsSync(lastOpenedDirectory) ? lastOpenedDirectory : app.getPath("music"),
    };
    const { canceled, filePaths } = await dialog.showOpenDialog(kit.windows.main(), options);
    if (canceled || filePaths.length === 0) return;
    await opener.open(filePaths, "");
    try {
        kit.settings.set({ lastOpenedDirectory: path.dirname(filePaths[0]) });
    } catch (err) {
        kit.log.warn(`Couldn't save the folder last opened: ${err.code ?? err.name}`);
    }
}

/** Fill the screen, or leave it. The kit's frame follows the window. */
function toggleFullScreen() {
    const win = kit.windows.main();
    win?.setFullScreen(!win.isFullScreen());
}

// A second launch has handed its command line to the first and is quitting. It
// must never reach the settings, which the first may be saving.
if (kit.primary) {
    // kit-gap: https://github.com/diamonddigitaldev/electron-kit/issues/113
    // The kit's own files option waits 500 ms, and doesn't take a relative path or a file:// address.
    const openNamed = (argv, cwd) => opener.open(filesNamed(argv, { cwd, isPackaged: app.isPackaged, appPath: app.getAppPath() }), cwd);
    openNamed(process.argv, process.cwd());
    app.on("second-instance", (_event, argv, cwd) => openNamed(argv, cwd));
    app.on("open-file", (event, file) => {
        event.preventDefault();
        opener.open([file], "");
    });

    kit.ipc.handle(IPC.MEDIA_TAKE_WAITING, () => opener.take());
    kit.ipc.handle(IPC.MEDIA_BROWSE, browse);
    kit.ipc.handle(IPC.MEDIA_STEP, (_event, by) => (by === 0 ? opener.look() : opener.step(by === -1 ? -1 : 1)));
    kit.ipc.handle(IPC.MEDIA_SHOW_IN_FOLDER, () => {
        if (opener.current()) shell.showItemInFolder(opener.current());
    });
    kit.ipc.handle(IPC.MEDIA_OPEN_DROPPED, (_event, files) => opener.open(files.filter((file) => path.isAbsolute(file)), ""));
}

kit.ready.then(() => {
    kit.windows.createMain({
        page: path.join(__dirname, "index.html"),
        size: { width: 1160, height: 760 },
        min: { width: 880, height: 600 },
        title: APP_NAME,
        fullScreen: true,
        icon: path.join(__dirname, "assets", "diamondmediaplayer"),
        webPreferences: { preload: path.join(__dirname, "preload.js") },
    });
});
