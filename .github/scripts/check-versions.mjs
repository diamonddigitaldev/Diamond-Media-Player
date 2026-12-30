// Checks that every place showing the app's version gives the same one as
// package.json. It's set by hand, in one commit; this only checks it. CI runs it
// on every push and pull request. A place where no version is found fails too, so
// a reworded line can't slip past.
//
//   node .github/scripts/check-versions.mjs [folder]
//
// Plain Node, with nothing to install. It reads files and runs nothing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Each place that shows the version, and how to read it from the file's text.
const PLACES = [
    { file: "package.json", read: (text) => JSON.parse(text).version },
    { file: "package-lock.json", read: (text) => JSON.parse(text).version },
    { file: "package-lock.json", part: "packages[\"\"]", read: (text) => JSON.parse(text).packages?.[""]?.version },
    // A shields.io badge writes a hyphen in the version as two.
    { file: "README.md", part: "version badge", read: (text) => /!\[version\]\(https:\/\/img\.shields\.io\/badge\/version-((?:[^-)\s?]|--)+)-[a-z]+[?)]/.exec(text)?.[1].replaceAll("--", "-") },
    { file: ".github/ISSUE_TEMPLATE/bug_report.yml", part: "version example", read: (text) => /label: App Version\n(?: {6}.*\n)*? {6}placeholder: e\.g\. (\S+)/.exec(text.replaceAll("\r\n", "\n"))?.[1] },
];

const root = process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url));
const found = PLACES.map(({ file, part, read }) => ({
    where: part ? `${file} (${part})` : file,
    version: read(fs.readFileSync(path.join(root, file), "utf8")),
}));
const [{ version }] = found;

const width = Math.max(...found.map(({ where }) => where.length));
for (const each of found) console.log(`${each.where.padEnd(width)}  ${each.version ?? "(none)"}`);

const wrong = found.filter((each) => !each.version || each.version !== version);
if (wrong.length > 0) {
    console.error(`\nThese don't give package.json's version, ${version ?? "(none)"}:`);
    for (const each of wrong) console.error(`  ${each.where}: ${each.version ?? "no version found"}`);
    process.exit(1);
}
console.log(`\nAll ${found.length} give ${version}.`);
