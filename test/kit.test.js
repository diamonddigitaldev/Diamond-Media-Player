"use strict";

// What the app takes from electron-kit, checked with the kit's own helpers.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { assertAccentContrast, assertNoBareAccelerators } = require("@diamonddigitaldev/electron-kit/testing");
const { menuItems } = require("../src/menu");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

test("the accent meets WCAG 2.2 AA in both themes", () => {
    assertAccentContrast(path.join(ROOT, "src", "styles", "accent.css"));
});

test("every menu shortcut has a modifier or is a function key", () => {
    assertNoBareAccelerators(menuItems({ openFile: () => {}, fullScreen: () => {} }));
});

test("the settings folder keeps 1.x's name", () => {
    const pkg = require("../package.json");
    assert.equal(pkg.name, "diamond-media-player");
    assert.ok(!("productName" in pkg), "a top-level productName would move the settings folder");
});

test("the page loads the kit's styles before its own, and kit.js before renderer.js", () => {
    const html = read("src/index.html");
    const order = [
        "bootstrap/dist/css/bootstrap.min.css", "material-icons/iconfont/round.css", "electron-kit/css/kit.css",
        "styles/accent.css", "\"styles.css\"", "electron-kit/page/theme.js", "electron-kit/page/kit.js", "\"renderer.js\"",
    ].map((needle) => {
        assert.ok(html.includes(needle), `index.html loads ${needle}`);
        return html.indexOf(needle);
    });
    assert.deepEqual(order, order.toSorted((a, b) => a - b));
});

test("every one of the app's handlers goes through kit.ipc.handle(), which answers the app's own page only", () => {
    assert.doesNotMatch(read("src/main.js"), /ipcMain/);
});
