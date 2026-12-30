"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

/** The names of a file's tests. */
const testsIn = (file) => [...read(file).matchAll(/^test\(("(?:[^"\\]|\\.)*")/gm)].map(([, name]) => JSON.parse(name));

const named = [...read("docs/requirements.md").matchAll(/\| `([^`]+\.js)`: (.+) \|\r?$/gm)].map(([, file, name]) => ({ file, name }));

test("every test the requirements name exists", () => {
    assert.ok(named.length > 0);
    for (const { file, name } of named) assert.ok(testsIn(file).includes(name), `${file} has no test "${name}"`);
});

test("every test of the real app is in the requirements", () => {
    for (const spec of fs.readdirSync(path.join(ROOT, "e2e")).filter((file) => file.endsWith(".spec.js"))) {
        for (const name of testsIn(`e2e/${spec}`)) assert.ok(named.some((each) => each.file === `e2e/${spec}` && each.name === name), `"${name}" isn't in docs/requirements.md`);
    }
});
