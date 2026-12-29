"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { readOldSettings, setAsideIfDamaged } = require("../src/core/saved-settings");
const { SETTINGS_DEFAULTS, SETTINGS_CHECKS } = require("../src/constants");

/** A settings file of the test's own, holding this text. */
function settingsFile(t, text) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dmp-unit-"));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    const file = path.join(folder, "config.json");
    if (text !== undefined) fs.writeFileSync(file, text);
    return file;
}

test("each default is a value its own check takes", () => {
    for (const [key, check] of Object.entries(SETTINGS_CHECKS)) assert.equal(check(SETTINGS_DEFAULTS[key]), true, key);
});

test("1.x's settings are read, with the numbers it saved as text", (t) => {
    const file = settingsFile(t, JSON.stringify({
        volume: "35", tempo: 112.5, pitch: "-2.4", linked: false, loop: true,
        visualiserFftSize: "2048", eqStaysPaused: true, lastOpenedDirectory: "D:\\Music", somethingElse: 1,
    }));
    assert.deepEqual(readOldSettings(file), {
        volume: 35, tempo: 112.5, pitch: -2.4, linked: false, loop: true,
        visualiserFftSize: 2048, eqStaysPaused: true, lastOpenedDirectory: "D:\\Music",
    });
});

test("a saved value the app doesn't take is left out, and a volume of 0 isn't", (t) => {
    const file = settingsFile(t, JSON.stringify({ volume: 0, tempo: 900, pitch: "high", linked: "yes", visualiserFftSize: 1000 }));
    assert.deepEqual(readOldSettings(file), { volume: 0 });
});

test("no file means no old settings", (t) => {
    assert.deepEqual(readOldSettings(settingsFile(t)), {});
});

test("a damaged settings file is put aside, and a good or missing one is left alone", (t) => {
    for (const text of ["", "{\"volume\": 3", "null", "[1]"]) {
        const file = settingsFile(t, text);
        assert.equal(setAsideIfDamaged(file), "config.damaged.json", JSON.stringify(text));
        assert.equal(fs.existsSync(file), false);
        assert.equal(fs.readFileSync(file.replace("config.json", "config.damaged.json"), "utf8"), text);
    }
    const good = settingsFile(t, "{\"volume\":3}");
    assert.equal(setAsideIfDamaged(good), null);
    assert.equal(fs.readFileSync(good, "utf8"), "{\"volume\":3}");
    assert.equal(setAsideIfDamaged(settingsFile(t)), null);
});

test("a damaged settings file that can't be renamed is copied, and emptied", (t) => {
    const file = settingsFile(t, "{");
    // A folder in the way stops the rename.
    fs.mkdirSync(path.join(path.dirname(file), "config.damaged.json", "in the way"), { recursive: true });
    const kept = setAsideIfDamaged(file);
    assert.match(kept, /^config\.damaged-\d+\.json$/);
    assert.equal(fs.readFileSync(path.join(path.dirname(file), kept), "utf8"), "{");
    assert.equal(fs.readFileSync(file, "utf8"), "{}");
});
