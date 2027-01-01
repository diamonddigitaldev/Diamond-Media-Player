"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { keepOldSettings } = require("../src/core/saved-settings");
const { SETTINGS_DEFAULTS, SETTINGS_CHECKS } = require("../src/constants");

test("each default is a value its own check takes", () => {
    for (const [key, check] of Object.entries(SETTINGS_CHECKS)) assert.equal(check(SETTINGS_DEFAULTS[key]), true, key);
});

test("1.x's settings are kept, with the numbers it saved as text", () => {
    assert.deepEqual(keepOldSettings({
        volume: "35", tempo: 112.5, pitch: "-2.4", linked: false, loop: true,
        visualiserFftSize: "2048", eqStaysPaused: true, lastOpenedDirectory: "D:\\Music", somethingElse: 1,
    }), {
        volume: 35, tempo: 112.5, pitch: -2.4, linked: false, repeat: "one",
        visualiserFftSize: 2048, eqStaysPaused: true, lastOpenedDirectory: "D:\\Music",
    });
});

test("a saved value the app doesn't take is left out, and a volume of 0 isn't", () => {
    assert.deepEqual(keepOldSettings({ volume: 0, tempo: 900, pitch: "high", linked: "yes", visualiserFftSize: 1000 }), { volume: 0 });
});

test("a loop that was off in 1.x leaves Repeat off", () => {
    assert.deepEqual(keepOldSettings({ loop: false }), {});
});

test("nothing saved means no old settings", () => {
    assert.deepEqual(keepOldSettings({}), {});
});
