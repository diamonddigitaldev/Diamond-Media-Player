"use strict";

const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect, expectPlaying, dropFiles } = require("./helpers/player");

const pictureWidth = (page) => page.locator("#media").evaluate((media) => media.videoWidth);

/** Have the Open dialog answer with this file, or be cancelled, and note what it's asked for. */
const answerDialog = (player, file) => player.app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async (_window, options) => {
        globalThis.dialogOptions = options;
        return { canceled: chosen === null, filePaths: chosen === null ? [] : [chosen] };
    };
}, file);

const pressMenuItem = (player, label) => player.app.evaluate(({ Menu }, wanted) => {
    Menu.getApplicationMenu().items.flatMap((item) => item.submenu?.items ?? []).find((item) => item.label === wanted).click();
}, label);

test("a song opened from the file manager plays", async ({ player }) => {
    const page = await player.launch([player.addFile("My song.mp3")]);
    await expectPlaying(page, "My song.mp3");
    await expect(page.locator("#song-icon")).toBeVisible();
    expect(await page.evaluate(() => navigator.mediaSession.metadata.title)).toBe("My song");
});

test("a video opened from the file manager plays", async ({ player }) => {
    const page = await player.launch([player.addFile("My film.mp4")]);
    await expectPlaying(page, "My film.mp4");
    expect(await pictureWidth(page)).toBe(640);
    await expect(page.locator("#song-icon")).toBeHidden();
});

test("a file named by a relative path in a typed command plays", async ({ player }) => {
    player.addFile("song.mp3");
    const page = await player.launch(["song.mp3"], { cwd: player.folder });
    await expectPlaying(page, "song.mp3");
});

test("a second launch plays its file in the window already open, from the folder it ran in", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await page.getByRole("button", { name: "Settings", exact: true }).click();

    player.addFile("film.mp4");
    expect(await player.launchAgain(["film.mp4"], { cwd: player.folder })).toBe(0);
    await expectPlaying(page, "film.mp4");
    expect(await pictureWidth(page)).toBe(640);
    await expect(page.locator("#media")).toBeVisible();

    expect(await player.launchAgain([path.join(player.folder, "song.mp3")])).toBe(0);
    await expectPlaying(page, "song.mp3");
    await expect(page.locator("#song-icon")).toBeVisible();
    expect(player.app.windows()).toHaveLength(1);
});

test("a file:// address plays, with a % code or a % in the name", async ({ player }) => {
    const page = await player.launch([pathToFileURL(player.addFile("a song.mp3")).href]);
    await expectPlaying(page, "a song.mp3");
    expect(await player.launchAgain([pathToFileURL(player.addFile("100% film.mp4")).href])).toBe(0);
    await expectPlaying(page, "100% film.mp4");
});

test("names with #, %, & and accents play", async ({ player }) => {
    const page = await player.launch([player.addFile("#1 50%25 & café 日本.mp3")]);
    await expectPlaying(page, "#1 50%25 & café 日本.mp3");
});

test("on Windows, a file named with other capitals plays under its real name", async ({ player }) => {
    test.skip(process.platform !== "win32", "Linux treats them as two files");
    player.addFile("Song.mp3");
    const page = await player.launch(["SONG.MP3"], { cwd: player.folder });
    await expectPlaying(page, "Song.mp3");
});

test("on Windows, a \\\\?\\ path plays", async ({ player }) => {
    test.skip(process.platform !== "win32", "Windows' own kind of path");
    const page = await player.launch([`\\\\?\\${player.addFile("song.mp3")}`]);
    await expectPlaying(page, "song.mp3");
});

test("dropped files play the first", async ({ player }) => {
    const page = await player.launch();
    await expect(page.getByText("Drag & Drop a File Here")).toBeVisible();
    await dropFiles(page, [player.addFile("first.mp4"), player.addFile("second.mp3")]);
    await expectPlaying(page, "first.mp4");
});

test("a file dropped on another section plays, and the cover with it doesn't", async ({ player }) => {
    const page = await player.launch();
    await page.getByRole("button", { name: "Queue", exact: true }).click();
    await expect(page.getByText("Nothing queued yet")).toBeVisible();
    await dropFiles(page, [player.addFile("cover.jpg", "damaged.mp3"), player.addFile("song.mp3")], "#queue-view");
    await expectPlaying(page, "song.mp3");
    await expect(page.locator("#media")).toBeVisible();
});

test("Open File in the menu plays the file chosen, and opens in that folder next time", async ({ player }) => {
    const page = await player.launch();
    await answerDialog(player, player.addFile("song.mp3"));
    await pressMenuItem(player, "Open File");
    await expectPlaying(page, "song.mp3");

    await answerDialog(player, null);
    await page.getByRole("button", { name: "Open File" }).click();
    await expect.poll(() => player.app.evaluate(() => globalThis.dialogOptions.defaultPath)).toBe(player.folder);
    await expectPlaying(page, "song.mp3");
});

test("a file that isn't there says so, and leaves what's playing alone", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    expect(await player.launchAgain(["gone.mp3"], { cwd: player.folder })).toBe(0);
    await expect(page.getByText("Couldn't find gone.mp3.")).toBeVisible();
    await expectPlaying(page, "song.mp3");
});

test("a file that can't be played says so, and the next one plays", async ({ player }) => {
    const page = await player.launch([player.addFile("broken.mp3", "damaged.mp3")]);
    await expect(page.getByRole("heading", { name: "This File Can't Be Played" })).toBeVisible();
    await expect(page.getByText("broken.mp3 has no sound or picture the player can read.")).toBeVisible();
    await expect(page.locator("#media")).toBeHidden();
    await expect.poll(() => page.evaluate(() => navigator.mediaSession.playbackState)).toBe("paused");

    await player.launchAgain([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await expect(page.getByRole("heading", { name: "This File Can't Be Played" })).toBeHidden();
});

test("a file can be paused, played on and moved through from the keyboard", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    const media = page.locator("#media");
    const shownToSystem = () => page.evaluate(() => navigator.mediaSession.playbackState);
    expect(await shownToSystem()).toBe("playing");
    await media.focus();
    await page.keyboard.press("Space");
    await expect.poll(() => media.evaluate((m) => m.paused)).toBe(true);
    await expect.poll(shownToSystem).toBe("paused");
    const before = await media.evaluate((m) => m.currentTime);
    // Chromium's own controls move by a hundredth of the file, 0.6 s of this one.
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => media.evaluate((m) => m.currentTime)).toBeGreaterThan(before + 0.5);
    await page.keyboard.press("Space");
    await expect.poll(() => media.evaluate((m) => m.paused)).toBe(false);
});
