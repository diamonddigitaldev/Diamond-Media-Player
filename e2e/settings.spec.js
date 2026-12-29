"use strict";

const fs = require("fs");
const { test, expect, expectPlaying } = require("./helpers/player");

/** 1.2.6's settings file, each setting changed from its default. */
const OLD = {
    volume: "35", tempo: 90, pitch: -1.8, linked: false, loop: true,
    visualiserFftSize: "4096", eqStaysPaused: true, lastOpenedDirectory: "C:\\Music",
};
const CARRIED = { ...OLD, volume: 35, visualiserFftSize: 4096 };

const settingsIn = (page) => page.evaluate(() => window.kitAPI.getSettings());
const volumeIn = (page) => page.locator("#media").evaluate((media) => Math.round(media.volume * 100));

test("1.2.6's settings are there after the update, and are carried over once", async ({ player }) => {
    player.writeSettings(OLD);
    let page = await player.launch();
    expect(await settingsIn(page)).toMatchObject(CARRIED);
    expect(await volumeIn(page)).toBe(35);

    // A change made since isn't undone by the old value, which is still in the file for 1.2.6.
    await page.locator("#media").evaluate((media) => { media.volume = 0.6; });
    await expect.poll(async () => (await settingsIn(page)).volume).toBe(60);
    await player.quit();
    expect(player.readSettings().volume).toBe("35");

    page = await player.launch();
    expect(await settingsIn(page)).toMatchObject({ ...CARRIED, volume: 60 });
    await expect.poll(() => volumeIn(page)).toBe(60);
});

test("a second launch never reads or writes the settings", async ({ player }) => {
    const page = await player.launch();
    await expect(page.getByText("Drag & Drop a File Here")).toBeVisible();

    // What a second launch could find if it read the file halfway through a save.
    const half = "{\"settings\": {\"volume\": 4";
    fs.writeFileSync(player.settingsFile, half);
    const written = fs.statSync(player.settingsFile).mtimeMs;
    expect(await player.launchAgain([player.addFile("song.mp3")])).toBe(0);
    await expectPlaying(page, "song.mp3");
    expect(fs.readFileSync(player.settingsFile, "utf8")).toBe(half);
    expect(fs.statSync(player.settingsFile).mtimeMs).toBe(written);
    expect(fs.readdirSync(player.profile)).not.toContain("config.damaged.json");

    // Put right before the app saves its window's place as it closes.
    fs.writeFileSync(player.settingsFile, "{}");
});

test("the app opens with its defaults when the settings file is damaged, and keeps the file", async ({ player }) => {
    player.writeSettings("{\"volume\": 3");
    const page = await player.launch();
    expect(await settingsIn(page)).toMatchObject({ volume: 100, tempo: 100, loop: false });
    expect(fs.readFileSync(player.settingsFile.replace("config.json", "config.damaged.json"), "utf8")).toBe("{\"volume\": 3");
});
