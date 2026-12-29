"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { loadPreload } = require("@diamonddigitaldev/electron-kit/testing");
const { IPC } = require("../src/constants");

test("the bridge calls the channels constants.js names", async () => {
    const { exposed, calls } = loadPreload(path.join(__dirname, "..", "src", "preload.js"));
    const { takeWaiting, browse, openDropped } = exposed.electronAPI;
    await takeWaiting();
    await browse();
    await openDropped(["C:\\a.mp3"]);
    assert.deepEqual(calls.filter(({ method }) => method === "invoke").map(({ channel, args }) => [channel, args]), [
        [IPC.MEDIA_TAKE_WAITING, []],
        [IPC.MEDIA_BROWSE, []],
        [IPC.MEDIA_OPEN_DROPPED, [["C:\\a.mp3"]]],
    ]);
});

test("the preload's channels are constants.js's", () => {
    const source = require("fs").readFileSync(path.join(__dirname, "..", "src", "preload.js"), "utf8");
    const copied = Object.fromEntries([...source.matchAll(/^ {4}([A-Z_]+): "([^"]+)"/gm)].map(([, key, channel]) => [key, channel]));
    assert.deepEqual(copied, IPC);
});
