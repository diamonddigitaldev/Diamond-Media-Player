"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SCRIPT = path.join(ROOT, ".github", "scripts", "check-versions.mjs");
const { version } = require("../package.json");
const BUG_FORM = ".github/ISSUE_TEMPLATE/bug_report.yml";
const FILES = ["package.json", "package-lock.json", "README.md", BUG_FORM];

/** Run the check on a copy of the files, with one of them changed. */
function check(t, file, change) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dmp-unit-"));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    fs.mkdirSync(path.join(folder, path.dirname(BUG_FORM)), { recursive: true });
    for (const each of FILES) {
        const text = fs.readFileSync(path.join(ROOT, each), "utf8");
        const written = each === file ? change(text) : text;
        if (each === file) assert.notEqual(written, text, `${file} wasn't changed`);
        fs.writeFileSync(path.join(folder, each), written);
    }
    const { status, stderr } = spawnSync(process.execPath, [SCRIPT, folder], { encoding: "utf8" });
    return { status, stderr };
}

const inJson = (edit) => (text) => {
    const json = JSON.parse(text);
    edit(json);
    return JSON.stringify(json);
};
const badge = version.replaceAll("-", "--");

test("the version check passes on the repository as it is", (t) => {
    assert.deepEqual(check(t), { status: 0, stderr: "" });
});

for (const [what, file, change, says] of [
    ["the lock file is behind", "package-lock.json", inJson((json) => { json.version = "9.9.9"; }), "package-lock.json: 9.9.9"],
    ["the lock file's own package is behind", "package-lock.json", inJson((json) => { json.packages[""].version = "9.9.9"; }), "package-lock.json (packages[\"\"]): 9.9.9"],
    ["the README's badge is behind", "README.md", (text) => text.replace(`version-${badge}-`, "version-9.9.9--beta.1-"), "README.md (version badge): 9.9.9-beta.1"],
    ["the README's badge is gone", "README.md", (text) => text.replace("![version]", "![release]"), "README.md (version badge): no version found"],
    ["the bug form's example is behind", BUG_FORM, (text) => text.replace(`e.g. ${version}`, "e.g. 9.9.9"), "(version example): 9.9.9"],
    ["the bug form's question is reworded", BUG_FORM, (text) => text.replace("label: App Version", "label: Version"), "(version example): no version found"],
    ["package.json moves on alone", "package.json", inJson((json) => { json.version = "9.9.9"; }), `package-lock.json: ${version}`],
    ["package.json has no version", "package.json", inJson((json) => { delete json.version; }), "package.json: no version found"],
]) {
    test(`the version check fails when ${what}`, (t) => {
        const { status, stderr } = check(t, file, change);
        assert.equal(status, 1);
        assert.ok(stderr.includes(says), stderr);
    });
}
