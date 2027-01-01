"use strict";

// Windows' own media controls, which media keys and headphones use. Each test's
// app is listed under an ID of its own, so nobody's player is touched.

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
