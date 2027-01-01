"use strict";

// Windows' own media controls, which media keys and headphones use. Each test's
// app is listed under an ID of its own, so nobody's player is touched.

const fs = require("fs");
const path = require("path");
const { test, expect, expectPlaying } = require("./helpers/player");

test.skip(process.platform !== "win32", "Windows' own media controls");

test("Windows shows the file's name, and its buttons play, pause and go through the folder", async ({ player }) => {
    for (const name of ["1 One.mp3", "3 Three.mp3"]) player.addFile(name);
    player.addFile("2 Two.mp4");
    const page = await player.launch(["1 One.mp3"], { cwd: player.folder, systemMedia: true });
    const windows = await player.systemMedia();
    await expectPlaying(page, "1 One.mp3");
    await expect.poll(() => windows("state")).toBe("Playing previous=False next=True");
    await expect.poll(() => windows("title")).toBe("1 One");

    await windows("toggle");
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await expect.poll(() => windows("state")).toMatch(/^Paused/);
    await windows("toggle");
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

    await windows("next");
    await expectPlaying(page, "2 Two.mp4");
    await expect.poll(() => windows("state")).toBe("Playing previous=True next=True");
    await expect.poll(() => windows("title")).toBe("2 Two");
    await windows("next");
    await expectPlaying(page, "3 Three.mp3");
    await expect.poll(() => windows("state")).toBe("Playing previous=True next=False");
    await windows("previous");
    await expectPlaying(page, "2 Two.mp4");
});

test("a short file that has ended or is muted stays in Windows' media controls", async ({ player }) => {
    player.addFile("1.mp3", "short.mp3");
    for (const name of ["2.mp3", "3.mp3"]) player.addFile(name);
    const page = await player.launch(["1.mp3"], { cwd: player.folder, systemMedia: true });
    const windows = await player.systemMedia();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await expect.poll(() => windows("state")).toBe("Paused previous=False next=True");
    await windows("toggle");
    await expect.poll(() => windows("state")).toBe("Playing previous=False next=True");
    await expect.poll(() => windows("state")).toBe("Paused previous=False next=True");
    await windows("next");
    await expectPlaying(page, "2.mp3");

    await page.getByRole("button", { name: "Mute", exact: true }).click();
    await expect.poll(() => windows("state")).toBe("Playing previous=True next=True");
    await windows("next");
    await expectPlaying(page, "3.mp3");
    await page.waitForTimeout(1000);
    expect(await windows("state")).toBe("Playing previous=True next=False");
});

test("songs opened one after another are all in Windows' media controls", async ({ player }) => {
    const files = [player.addFile("a.mp3"), player.addFile("b.mp3")];
    const page = await player.launch([], { systemMedia: true });
    const windows = await player.systemMedia();
    for (let turn = 0; turn < 8; turn++) {
        await page.evaluate((file) => window.electronAPI.openDropped([file]), files[turn % 2]);
        await expectPlaying(page, ["a.mp3", "b.mp3"][turn % 2]);
        await expect.poll(() => windows("title")).toBe(["a", "b"][turn % 2]);
        await page.waitForTimeout(500);
        expect(await windows("state")).toMatch(/^Playing/);
    }
});

test("the player never leaves Windows' media controls between songs, or when one ends", async ({ player }) => {
    // Gone for a moment, it's now and then missed when it comes back, and then media keys can't reach it.
    player.addFile("1.mp3", "short.mp3");
    for (const name of ["2.mp3", "3.mp3"]) player.addFile(name);
    const page = await player.launch(["2.mp3"], { cwd: player.folder, systemMedia: true });
    const windows = await player.systemMedia();
    const click = (name) => page.getByRole("button", { name, exact: true }).click();
    await expectPlaying(page, "2.mp3");
    await expect.poll(() => windows("state")).toMatch(/^Playing/);

    expect(await windows.during(() => click("Next"))).toBe("stayed");
    await expectPlaying(page, "3.mp3");
    await click("Pause");
    await expect.poll(() => windows("state")).toMatch(/^Paused/);
    expect(await windows.during(() => click("Previous"))).toBe("stayed");
    await expectPlaying(page, "2.mp3");
    expect(await windows.during(async () => {
        await click("Previous");
        await expect(page.locator("#media-name")).toHaveText("1.mp3");
        await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    })).toBe("stayed");
    await expect.poll(() => windows("state")).toMatch(/^Paused/);
});

test("Windows shows how far the song is, and can move it, playing or paused", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")], { systemMedia: true });
    const windows = await player.systemMedia();
    const now = () => page.locator("#media").evaluate((media) => Math.floor(media.currentTime));
    await expectPlaying(page, "song.mp3");
    const length = await page.locator("#media").evaluate((media) => Math.round(media.duration));
    await expect.poll(() => windows("length")).toBe(String(length));
    await windows("to20");
    await expect.poll(now).toBeGreaterThanOrEqual(20);

    await windows("toggle");
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await page.locator("#media").evaluate((media) => { media.currentTime = 5; });
    await expect.poll(() => windows("position")).toBe("5");
    expect(await windows("length")).toBe(String(length));
    await windows("to20");
    await expect.poll(now).toBe(20);
    await windows("toggle");
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});

test("a file that can't be played isn't shown as playing, and Windows can still go on from it", async ({ player }) => {
    player.addFile("1.mp3");
    fs.writeFileSync(path.join(player.folder, "2.mp3"), "not a song");
    player.addFile("3.mp3");
    const page = await player.launch(["1.mp3"], { cwd: player.folder, systemMedia: true });
    const windows = await player.systemMedia();
    await expectPlaying(page, "1.mp3");
    await windows("next");
    await expect(page.getByText("2.mp3 has no sound or picture the player can read.")).toBeVisible();
    await expect.poll(() => windows("state")).toBe("Paused previous=True next=True");
    await expect.poll(() => windows("length")).toBe("0");
    await windows("next");
    await expectPlaying(page, "3.mp3");

    // One that fails partway through.
    await expect.poll(() => windows("state")).toBe("Playing previous=True next=False");
    await page.locator("#media").evaluate((media) => { media.dispatchEvent(new Event("error")); });
    await expect.poll(() => windows("state")).toBe("Paused previous=True next=False");
});
