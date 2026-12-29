"use strict";

// From what the app was asked to open, on a command line, by a second launch,
// a drop or the Open dialog, to the file to play.

const fs = require("fs/promises");
const path = require("path");
const { fileURLToPath, pathToFileURL } = require("url");

const ON_WINDOWS = process.platform === "win32";

/**
 * The files named on a command line: what isn't a switch, or the app's own
 * folder when it's run from source.
 * @param {string[]} argv
 * @param {{ cwd: string, isPackaged: boolean, appPath: string }} context
 */
function filesNamed(argv, { cwd, isPackaged, appPath }) {
    return argv.slice(1).filter((arg) => arg !== "" && !arg.startsWith("-")
        && (isPackaged || path.resolve(cwd, arg) !== path.resolve(appPath)));
}

/**
 * The full path of a file named in any of these ways: a full or relative path,
 * a file:// address, or Windows' \\?\ form, which the page can't load.
 * @param {string} named
 * @param {string} cwd - The folder the command ran in.
 * @param {boolean} [windows]
 * @returns {string | null} Null for an address that names no file.
 */
function fullPath(named, cwd, windows = ON_WINDOWS) {
    let file = named;
    if (/^file:/i.test(file)) {
        try {
            // A % that starts no code is the character itself.
            file = fileURLToPath(file.replace(/%(?![0-9a-f]{2})/gi, "%25"), { windows });
        } catch {
            return null;
        }
    }
    if (windows) file = file.replace(/^[\\/]{2}\?[\\/]UNC[\\/]/i, "\\\\").replace(/^[\\/]{2}\?[\\/](?=[a-z]:)/i, "");
    return (windows ? path.win32 : path.posix).resolve(cwd, file);
}

/**
 * A file's path with its name as it is on disk. Windows opens SONG.mp3 for
 * song.mp3, but the folder's list has only the real name.
 * @param {string} file
 */
async function withRealName(file) {
    const { dir, base } = path.parse(file);
    const names = await fs.readdir(dir).catch(() => []);
    if (names.includes(base)) return file;
    const real = names.find((name) => name.toLowerCase() === base.toLowerCase());
    return real === undefined ? file : path.join(dir, real);
}

/**
 * What the page is told about one file.
 * @param {string} named
 * @param {string} cwd
 * @returns {Promise<{ name: string, url: string } | { problem: string }>}
 */
async function openOne(named, cwd) {
    const file = fullPath(named, cwd);
    if (file === null) return { problem: "That address isn't a file on this computer." };
    const name = path.basename(file) || file;
    try {
        if ((await fs.stat(file)).isDirectory()) return { problem: `${name} is a folder. Open a file instead.` };
        const real = await withRealName(file);
        return { name: path.basename(real), url: pathToFileURL(real).href };
    } catch (err) {
        return { problem: `Couldn't ${["ENOENT", "ENOTDIR"].includes(err.code) ? "find" : "open"} ${name}.` };
    }
}

/**
 * The first of some files that can be opened, or else why the first can't.
 * @param {string[]} named
 * @param {string} cwd
 */
async function openFirst(named, cwd) {
    let problem = null;
    for (const one of named) {
        const opened = await openOne(one, cwd);
        if (opened.url) return opened;
        problem ??= opened;
    }
    return problem;
}

/**
 * Hands each opening to the page, or keeps it until the page can take it. The
 * newest wins: a slow one never replaces a file opened after it.
 * @param {(opened: object) => void} send
 */
function createOpener(send) {
    let newest = 0;
    let waiting = null;
    let pageReady = false;
    return {
        async open(named, cwd) {
            if (named.length === 0) return;
            const id = ++newest;
            const opened = await openFirst(named, cwd);
            if (id !== newest) return;
            if (pageReady) send(opened);
            else waiting = opened;
        },
        /** The page is ready: what's waiting for it, or null. */
        take() {
            pageReady = true;
            const opened = waiting;
            waiting = null;
            return opened;
        },
    };
}

module.exports = { filesNamed, fullPath, openFirst, createOpener };
