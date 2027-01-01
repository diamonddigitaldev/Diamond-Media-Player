"use strict";

// From what the app was asked to open, on a command line, by a second launch,
// a drop or the Open dialog, to the file to play.

const fs = require("fs/promises");
const path = require("path");
const { fileURLToPath, pathToFileURL } = require("url");

const { KIND_NAMES } = require("../constants");
const { isMedia, namesIn, around } = require("./folder");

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
 * A file's name as it is on disk. Windows opens SONG.mp3 for song.mp3, but the
 * folder's list has only the real name.
 * @param {string} base
 * @param {string[]} names - The names in its folder.
 */
function realName(base, names) {
    if (names.includes(base)) return base;
    return names.find((name) => name.toLowerCase() === base.toLowerCase()) ?? base;
}

/** What kind of file it is, from its name: "MP3". */
function kindOf(name) {
    const extension = path.extname(name).slice(1);
    return KIND_NAMES[extension.toLowerCase()] ?? extension.toUpperCase();
}

/**
 * Find one file.
 * @param {string} named
 * @param {string} cwd
 * @returns {Promise<{ file: string, page: object } | { problem: string }>} Its path, and what the page is told.
 */
async function openOne(named, cwd) {
    const file = fullPath(named, cwd);
    if (file === null) return { problem: "That address isn't a file on this computer." };
    const name = path.basename(file) || file;
    try {
        if ((await fs.stat(file)).isDirectory()) return { problem: `${name} is a folder. Open a file instead.` };
        const { dir, base } = path.parse(file);
        // A folder that can't be listed may still have a file that plays.
        const names = await namesIn(dir).catch(() => []);
        const real = realName(base, names);
        const { before, after } = around(names, real);
        return {
            file: path.join(dir, real),
            page: { name: real, url: pathToFileURL(path.join(dir, real)).href, kind: kindOf(real), previous: before.length > 0, next: after.length > 0 },
        };
    } catch (err) {
        return { problem: `Couldn't ${["ENOENT", "ENOTDIR"].includes(err.code) ? "find" : "open"} ${name}.` };
    }
}

/**
 * The first of some files that can be opened, or else why the first can't. Songs
 * and videos come before anything else, such as the cover dropped with an album.
 * @param {string[]} named
 * @param {string} cwd
 */
async function openFirst(named, cwd) {
    let problem = null;
    for (const one of [...named.filter(isMedia), ...named.filter((each) => !isMedia(each))]) {
        const opened = await openOne(one, cwd);
        if (opened.file) return opened;
        problem ??= opened;
    }
    return problem;
}

/**
 * Hands each opening to the page, or keeps it until the page can take it. The
 * newest file wins: a slow one never replaces a file opened after it. A problem
 * is always passed on, and never costs a file its turn.
 * @param {(opened: object) => void} send
 */
function createOpener(send) {
    let started = 0;
    let newest = 0;
    let current = null;
    let waiting = null;
    let problems = [];
    let pageReady = false;
    /** Files opened by choice, not by a step. A step belongs to the one that was open when it was asked for. */
    let chosen = 0;
    /** The openings by choice under way, by number. */
    const opening = new Map();
    let steps = Promise.resolve();
    let looking = null;

    async function openNow(named, cwd, byChoice, id = ++started) {
        const opened = await openFirst(named, cwd);
        if (opened.file) {
            if (id < newest) return;
            newest = id;
            current = opened.file;
            if (byChoice) {
                chosen++;
                // The steps asked for before this drop out by themselves. One asked for now doesn't wait for them.
                steps = Promise.resolve();
            }
        }
        if (pageReady) send(opened.page ?? opened);
        else if (opened.file) waiting = opened.page;
        else problems.push(opened);
    }

    async function open(named, cwd) {
        if (named.length === 0) return;
        const id = ++started;
        const done = openNow(named, cwd, true, id);
        opening.set(id, done);
        await done.finally(() => opening.delete(id));
    }

    /** What's each side of the current file, read again each time as files come and go. Null if another has replaced it, or the folder can't be read now. */
    async function sides() {
        const file = current;
        if (file === null) return null;
        const { dir, base } = path.parse(file);
        const names = await namesIn(dir).catch(() => null);
        return names && file === current ? { dir, ...around(names, base) } : null;
    }

    const neighbours = ({ before, after }) => ({ previous: before.length > 0, next: after.length > 0 });

    async function stepFrom(asked, by) {
        const found = await sides();
        // One being opened by choice wins, if there turns out to be a file. One that a newer file has beaten can't.
        const ahead = () => [...opening].filter(([id]) => id > newest).map(([, done]) => done);
        while (ahead().length > 0) await Promise.race(ahead());
        if (!found || chosen !== asked) return null;
        const wanted = by > 0 ? found.after : found.before;
        if (wanted.length === 0) return neighbours(found);
        await openNow(wanted.map((name) => path.join(found.dir, name)), "", false);
        return null;
    }

    return {
        open,
        /** The file last opened, or null. */
        current: () => current,
        /**
         * Open the next song or video in the folder (1), or the one before (-1). Pressed quickly, each press counts.
         * @returns {Promise<{ previous: boolean, next: boolean } | null>} Whether there's one each way, if there was none to open.
         */
        step(by) {
            const asked = chosen;
            const done = steps.then(() => stepFrom(asked, by));
            steps = done.catch(() => {});
            return done;
        },
        /** Whether there's a file each way now, or null if that isn't known. Never holds up a step. */
        look() {
            if (looking?.file !== current) {
                const look = { file: current };
                look.answer = sides().then((found) => found && neighbours(found)).finally(() => {
                    if (looking === look) looking = null;
                });
                looking = look;
            }
            return looking?.answer ?? null;
        },
        /** The page is ready: everything waiting for it, at most one of them a file. */
        take() {
            pageReady = true;
            const all = waiting ? [waiting, ...problems] : problems;
            waiting = null;
            problems = [];
            return all;
        },
    };
}

module.exports = { filesNamed, fullPath, openFirst, createOpener };
