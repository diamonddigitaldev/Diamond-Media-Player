"use strict";

const fs = require("fs");
const path = require("path");
const { test, expect, expectPlaying } = require("./helpers/player");

/** 1.2.6's settings file, each setting changed from its default. */
const OLD = {
    volume: "35", tempo: 90, pitch: -1.8, linked: false, loop: true,
    visualiserFftSize: "4096", eqStaysPaused: true, lastOpenedDirectory: "C:\\Music",
};
const { loop, ...SAME } = OLD;
const CARRIED = { ...SAME, volume: 35, visualiserFftSize: 4096, repeat: "one" };

const settingsIn = (page) => page.evaluate(() => window.kitAPI.getSettings());
/* global sound */
const volumeIn = (page) => page.evaluate(() => Math.round(sound.volume.gain.value * 100));

test("1.2.6's settings are there after the update, and are carried over once", async ({ player }) => {
    player.writeSettings(OLD);
    let page = await player.launch();
    expect(await settingsIn(page)).toMatchObject(CARRIED);
    await expect.poll(() => volumeIn(page)).toBe(35);

    // A change made since isn't undone by the old value, which is still in the file for 1.2.6.
    await page.locator("#volume").evaluate((slider) => {
        slider.value = 60;
        slider.dispatchEvent(new Event("input"));
    });
    await expect.poll(async () => (await settingsIn(page)).volume).toBe(60);
    await player.quit();
    expect(player.readSettings().volume).toBe("35");

    page = await player.launch();
    expect(await settingsIn(page)).toMatchObject({ ...CARRIED, volume: 60 });
    await expect.poll(() => volumeIn(page)).toBe(60);
});

test("a second launch never reads or writes the settings", async ({ player }) => {
    const page = await player.launch();
    // The first launch's own uses show that they're noted.
    expect(player.settingsUses("first")).toContain("readFileSync");

    expect(await player.launchAgain([player.addFile("song.mp3")])).toBe(0);
    await expectPlaying(page, "song.mp3");
    expect(player.settingsUses("again")).toEqual(["started"]);
});

test("the app opens with its defaults when the settings file is damaged, and keeps the file", async ({ player }) => {
    player.writeSettings("{\"volume\": 3");
    const page = await player.launch();
    expect(await settingsIn(page)).toMatchObject({ volume: 100, tempo: 100, repeat: "off" });
    const kept = fs.readdirSync(player.profile).filter((name) => name.startsWith("config.damaged-"));
    expect(kept).toHaveLength(1);
    expect(fs.readFileSync(path.join(player.profile, kept[0]), "utf8")).toBe("{\"volume\": 3");
});
