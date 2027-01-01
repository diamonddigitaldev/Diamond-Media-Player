"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const files = require("fs/promises");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const { filesNamed, fullPath, openFirst, createOpener } = require("../src/core/opening");

/** A folder of the test's own, with these files in it. */
function folderWith(t, ...names) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dmp-unit-"));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    for (const name of names) fs.writeFileSync(path.join(folder, name), "");
    return folder;
}

test("a command line's files are what isn't a switch, or the app's own folder from source", () => {
    const appPath = path.resolve("/apps/player");
    const source = { cwd: appPath, isPackaged: false, appPath };
    assert.deepEqual(filesNamed(["electron", ".", "--mute-audio", "song.mp3", ""], source), ["song.mp3"]);
    assert.deepEqual(filesNamed(["electron", appPath, "song.mp3"], { ...source, cwd: path.resolve("/music") }), ["song.mp3"]);
    assert.deepEqual(filesNamed(["player.exe", "a.mp3", "b.mp3"], { ...source, isPackaged: true }), ["a.mp3", "b.mp3"]);
});

test("on Windows, a file is found however it's named", () => {
    const cases = [
        ["song.mp3", "C:\\Music\\song.mp3"],
        ["..\\song.mp3", "C:\\song.mp3"],
        ["D:\\song.mp3", "D:\\song.mp3"],
        ["\\\\?\\C:\\Music\\song.mp3", "C:\\Music\\song.mp3"],
        ["\\\\?\\UNC\\nas\\music\\song.mp3", "\\\\nas\\music\\song.mp3"],
        ["\\\\nas\\music\\song.mp3", "\\\\nas\\music\\song.mp3"],
        ["file:///C:/Music/my%20song.mp3", "C:\\Music\\my song.mp3"],
        ["file:///C:/Music/100%25.mp3", "C:\\Music\\100%.mp3"],
        ["file:///C:/Music/100%.mp3", "C:\\Music\\100%.mp3"],
        ["FILE:///C:/Music/a%23b.mp3", "C:\\Music\\a#b.mp3"],
        ["100%25.mp3", "C:\\Music\\100%25.mp3"],
    ];
    for (const [named, file] of cases) assert.equal(fullPath(named, "C:\\Music", true), file, named);
});

test("on Linux, a file is found however it's named", () => {
    const cases = [
        ["song.mp3", "/music/song.mp3"],
        ["/films/a.mp4", "/films/a.mp4"],
        ["file:///films/my%20film.mp4", "/films/my film.mp4"],
        ["file:///films/100%25.mp4", "/films/100%.mp4"],
    ];
    for (const [named, file] of cases) assert.equal(fullPath(named, "/music", false), file, named);
    assert.equal(fullPath("file://nas/films/a.mp4", "/music", false), null, "another computer's address");
});

test("a file's address keeps every character of its name", async (t) => {
    const name = "50% off #1 é.mp3";
    const folder = folderWith(t, name);
    const file = path.join(folder, name);
    assert.deepEqual(await openFirst([name], folder), {
        file, page: { name, url: pathToFileURL(file).href, kind: "MP3", previous: false, next: false },
    });
});

test("a file named with other capitals is given its real name", async (t) => {
    const folder = folderWith(t, "Song.mp3");
    const opened = await openFirst(["SONG.MP3"], folder);
    // Only where the system treats the two as one file.
    if (fs.existsSync(path.join(folder, "SONG.MP3"))) assert.equal(opened.page.url, pathToFileURL(path.join(folder, "Song.mp3")).href);
    else assert.deepEqual(opened, { problem: "Couldn't find SONG.MP3." });
});

test("the first file that can be opened is, and a problem is given only when none can", async (t) => {
    const folder = folderWith(t, "song.mp3");
    assert.equal((await openFirst(["gone.mp3", "song.mp3"], folder)).page.name, "song.mp3");
    assert.deepEqual(await openFirst(["gone.mp3", "also gone.mp3"], folder), { problem: "Couldn't find gone.mp3." });
    assert.deepEqual(await openFirst([folder], folder), { problem: `${path.basename(folder)} is a folder. Open a file instead.` });
});

test("an opening waits for the page, and the newest one wins", async (t) => {
    const folder = folderWith(t, "a.mp3", "b.mp3", "c.mp3");
    const sent = [];
    const opener = createOpener((opened) => sent.push(opened.name));

    // The first is the slower, with files to look for before its own.
    const missing = Array.from({ length: 100 }, (_, i) => `gone ${i}.mp3`);
    await Promise.all([opener.open([...missing, "a.mp3"], folder), opener.open(["b.mp3"], folder)]);
    assert.deepEqual(sent, []);
    assert.deepEqual(opener.take().map(({ name }) => name), ["b.mp3"]);
    assert.deepEqual(opener.take(), [], "handed over once");

    await opener.open(["c.mp3"], folder);
    await opener.open([], folder);
    assert.deepEqual(sent, ["c.mp3"]);
});

test("songs and videos are tried before other files", async (t) => {
    const folder = folderWith(t, "cover.jpg", "Song.MP3", "odd.xyz");
    assert.equal((await openFirst(["cover.jpg", "Song.MP3"], folder)).page.name, "Song.MP3");
    assert.equal((await openFirst(["odd.xyz", "gone.mp3"], folder)).page.name, "odd.xyz");
});

test("a file that can't be opened never costs another its turn", async (t) => {
    const folder = folderWith(t, "a.mp3");
    const missing = { problem: "Couldn't find gone.mp3." };
    for (const order of [["a.mp3", "gone.mp3"], ["gone.mp3", "a.mp3"]]) {
        const sent = [];
        const opener = createOpener((opened) => sent.push(opened));
        await Promise.all(order.map((name) => opener.open([name], folder)));
        const waiting = opener.take();
        assert.equal(waiting[0].name, "a.mp3");
        assert.deepEqual(waiting.slice(1), [missing]);

        await Promise.all(order.map((name) => opener.open([name], folder)));
        assert.equal(sent.length, 2);
        assert.ok(sent.some(({ name }) => name === "a.mp3"));
        assert.ok(sent.some(({ problem }) => problem === missing.problem));
    }
});

test("the page is told a file's kind, and whether there's a file each way", async (t) => {
    const folder = folderWith(t, "1.webm", "2.opus", "3.flac", "cover.jpg", "none");
    const told = async (name) => {
        const { kind, previous, next } = (await openFirst([name], folder)).page;
        return [kind, previous, next];
    };
    assert.deepEqual(await told("1.webm"), ["WebM", false, true]);
    assert.deepEqual(await told("2.opus"), ["Opus", true, false]);
    assert.deepEqual(await told("3.flac"), ["FLAC", true, false]);
    assert.deepEqual(await told("none"), ["", true, false]);
});

test("Next and Previous go by name through the folder, and every quick press counts", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3", "3.mp4", "10.mp3", "cover.jpg");
    const sent = [];
    const opener = createOpener((opened) => sent.push(opened.name));
    opener.take();
    assert.equal(await opener.step(1), null, "nothing is open yet");

    await opener.open(["1.mp3"], folder);
    await Promise.all([opener.step(1), opener.step(1), opener.step(1)]);
    assert.deepEqual(sent, ["1.mp3", "2.mp3", "3.mp4", "10.mp3"]);
    assert.deepEqual(await opener.step(1), { previous: true, next: false });
    await opener.step(-1);
    assert.equal(sent.at(-1), "3.mp4");
});

test("Next never replaces a file opened after it was pressed", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3");
    const other = folderWith(t, "other.mp3");
    const opener = createOpener(() => {});
    opener.take();
    await opener.open(["1.mp3"], folder);
    // Two presses, the second still waiting for the first.
    await Promise.all([opener.step(1), opener.step(1), Promise.resolve().then(() => opener.open(["other.mp3"], other))]);
    assert.equal(path.basename(opener.current()), "other.mp3");

    // Pressed while the other is still being opened.
    await opener.open(["1.mp3"], folder);
    const opening = opener.open(["other.mp3"], other);
    const [answer] = await Promise.all([opener.step(1), opening]);
    assert.equal(answer, null);
    assert.equal(path.basename(opener.current()), "other.mp3");
});

/** Make reading this folder, or asking about a file in it, wait until the returned function is called. */
function stall(t, folder) {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    for (const method of ["stat", "readdir"]) {
        const real = files[method];
        t.mock.method(files, method, async (at, ...rest) => {
            if (String(at).startsWith(folder)) await held;
            return real(at, ...rest);
        });
    }
    return release;
}

test("a folder that never answers doesn't hold up a file opened after it", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3");
    const dead = folderWith(t, "slow.mp3");
    const opener = createOpener(() => {});
    opener.take();
    const release = stall(t, dead);
    const given = opener.open(["slow.mp3"], dead);
    await opener.open(["1.mp3"], folder);
    await opener.step(1);
    assert.equal(path.basename(opener.current()), "2.mp3");
    release();
    await given;
    assert.equal(path.basename(opener.current()), "2.mp3");
});

test("looking for files each way is about the file open now", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3");
    const slow = folderWith(t, "slow.mp3");
    const opener = createOpener(() => {});
    opener.take();
    await opener.open(["slow.mp3"], slow);
    const release = stall(t, slow);
    const old = opener.look();
    await opener.open(["1.mp3"], folder);
    assert.deepEqual(await opener.look(), { previous: false, next: true });
    release();
    assert.equal(await old, null);
});

test("a file that can't be opened doesn't cost Next its turn", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3");
    const sent = [];
    const opener = createOpener((opened) => sent.push(opened.name ?? opened.problem));
    opener.take();
    await opener.open(["1.mp3"], folder);
    await Promise.all([opener.step(1), Promise.resolve().then(() => opener.open(["gone.mp3"], folder))]);
    assert.deepEqual(sent, ["1.mp3", "Couldn't find gone.mp3.", "2.mp3"]);
});

test("a folder that can't be read for a moment leaves Next and Previous as they were", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3");
    const opener = createOpener(() => {});
    opener.take();
    await opener.open(["1.mp3"], folder);
    fs.renameSync(folder, `${folder}-away`);
    assert.equal(await opener.step(1), null);
    fs.renameSync(`${folder}-away`, folder);
    assert.deepEqual(await opener.look(), { previous: false, next: true });
    assert.equal(path.basename(opener.current()), "1.mp3");
    await opener.step(1);
    assert.equal(path.basename(opener.current()), "2.mp3");
});

test("Next and Previous see files that have come and gone since", async (t) => {
    const folder = folderWith(t, "1.mp3", "2.mp3", "4.mp3");
    const opener = createOpener(() => {});
    opener.take();
    await opener.open(["2.mp3"], folder);
    fs.rmSync(path.join(folder, "2.mp3"));
    fs.writeFileSync(path.join(folder, "3.mp3"), "");
    await opener.step(1);
    assert.equal(path.basename(opener.current()), "3.mp3");
    for (const name of ["1.mp3", "4.mp3"]) fs.rmSync(path.join(folder, name));
    assert.deepEqual(await opener.step(-1), { previous: false, next: false });
});
