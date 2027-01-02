"use strict";

// What comes out of the player, recorded on its way to the speakers.

const { test, expect, expectPlaying } = require("./helpers/player");
const { record } = require("./helpers/sound");

/* global sound, createSound */

const inMedia = (page, read, arg) => page.locator("#media").evaluate(read, arg);

/** Move a slider by hand: each value in turn, this many milliseconds apart. */
const slide = (page, id, values, every = 30) => page.evaluate(async ([id, values, every]) => {
    const slider = document.getElementById(id);
    for (const value of values) {
        slider.value = value;
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, every));
    }
}, [id, values, every]);

const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

async function play(player, name, settings = {}) {
    player.writeSettings({ settings: { ...settings }, settingsSchema: 1 });
    const page = await player.launch([player.addFile(name, name)]);
    await expectPlaying(page, name);
    // Without the processor the player still plays, with Chromium's own speed.
    expect(await inMedia(page, (media) => media.preservesPitch)).toBe(false);
    await page.waitForTimeout(500);
    return page;
}

async function changeSpeedAndPitch(player, name) {
    const page = await play(player, name);
    const stop = await record(page);
    await slide(page, "speed-slider", [...range(100, 150, 2), ...range(150, 50, -4), ...range(50, 100, 2)]);
    await slide(page, "pitch-slider", [...range(0, 12, 0.5), ...range(12, -12, -1), ...range(-12, 0, 0.5)]);
    await page.locator("#pitch-follows-speed").evaluate((input) => input.click());
    await slide(page, "speed-slider", [...range(100, 130, 2), ...range(130, 70, -4), ...range(70, 100, 2)]);
    await page.waitForTimeout(300);
    const heard = await stop();
    expect(heard.gap).toBeLessThanOrEqual(5);
    expect(heard.pop).toBeLessThan(0.2);
}

test("changing speed and pitch leaves no gap in a song", ({ player }) => changeSpeedAndPitch(player, "song.mp3"));
test("changing speed and pitch leaves no gap in a video", ({ player }) => changeSpeedAndPitch(player, "video.mp4"));

/** Jump with the arrow keys, then drag the position slider. */
async function moveThrough(player, name, settings) {
    const page = await play(player, name, settings);
    let stop = await record(page);
    for (let i = 0; i < 4; i++) {
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(400);
    }
    expect((await stop()).gap).toBeLessThanOrEqual(10);

    stop = await record(page);
    const { x, y, width, height } = await page.locator("#position").boundingBox();
    await page.mouse.move(x + width * 0.1, y + height / 2);
    await page.mouse.down();
    // For a second and a half, as fast as a hand's: a move for every frame drawn.
    const started = Date.now();
    for (let part = 0.1; part < 0.8; part = 0.1 + (Date.now() - started) / 1500 * 0.7) await page.mouse.move(x + width * part, y + height / 2);
    await page.mouse.move(x + width * 0.8, y + height / 2);
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect((await stop()).gap).toBeLessThanOrEqual(10);
    // It's where it was let go.
    const at = await inMedia(page, (media) => media.currentTime / media.duration);
    expect(at).toBeGreaterThan(0.78);
    expect(at).toBeLessThan(0.84);
}

const CHANGED = { tempo: 120, pitch: -3 };
test("moving through a song leaves no gap, at the defaults", ({ player }) => moveThrough(player, "song.mp3"));
test("moving through a song leaves no gap, at another speed and pitch", ({ player }) => moveThrough(player, "song.mp3", CHANGED));
test("moving through a video leaves no gap, at the defaults", ({ player }) => moveThrough(player, "video.mp4"));
test("moving through a video leaves no gap, at another speed and pitch", ({ player }) => moveThrough(player, "video.mp4", CHANGED));

test("changing speed and pitch skips and repeats nothing", async ({ player }) => {
    const page = await play(player, "clicks.wav");
    const from = await inMedia(page, (media) => media.currentTime);
    const stop = await record(page);
    await slide(page, "speed-slider", [...range(100, 150, 5), ...range(150, 80, -5), ...range(80, 100, 5)], 60);
    await slide(page, "pitch-slider", [...range(0, 6, 0.5), ...range(6, -6, -1), ...range(-6, 0, 0.5)], 60);
    const to = await inMedia(page, (media) => media.currentTime);
    const { clicks } = await stop();
    const between = clicks.slice(1).map((at, i) => at - clicks[i]);
    expect(Math.abs(clicks.length - (to - from) * 10)).toBeLessThanOrEqual(2);
    // A tenth of a second apart, at 150% down to 80%.
    expect(Math.max(...between)).toBeLessThan(150);
});

test("nothing is connected or taken away while a video plays and its settings change", async ({ player }) => {
    const page = await play(player, "video.mp4");
    await page.evaluate(() => {
        window.rewired = [];
        for (const name of ["connect", "disconnect"]) {
            const real = AudioNode.prototype[name];
            AudioNode.prototype[name] = function (...args) {
                window.rewired.push(name);
                return real.apply(this, args);
            };
        }
    });
    await slide(page, "speed-slider", [110, 90, 100]);
    await slide(page, "pitch-slider", [3, -3, 0]);
    await page.locator("#pitch-follows-speed").evaluate((input) => input.click());
    await page.locator("#repeat").click();
    await page.locator("#volume").evaluate((slider) => { slider.value = 50; slider.dispatchEvent(new Event("input")); });
    await page.evaluate(() => window.kitAPI.setSettings({ visualiserFftSize: 4096 }));
    await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(() => window.rewired)).toEqual([]);
});

test("Mute and pause are silent, and a song paused plays on with no gap", async ({ player }) => {
    const page = await play(player, "song.mp3");
    await page.locator("#mute").click();
    await page.waitForTimeout(50);
    let stop = await record(page);
    await page.waitForTimeout(300);
    expect((await stop()).pop).toBe(0);
    await page.locator("#mute").click();

    stop = await record(page);
    await page.waitForTimeout(300);
    // On a slow computer, the page hears that it has paused well after the sound has stopped.
    await inMedia(page, (media) => {
        const pause = media.pause;
        media.pause = () => {
            pause.call(media);
            for (const until = performance.now() + 60; performance.now() < until;);
        };
    });
    for (let i = 0; i < 3; i++) {
        await page.keyboard.press("Space");
        await expect.poll(() => page.evaluate(() => sound.context.state)).toBe("suspended");
        await page.keyboard.press("Space");
        await page.waitForTimeout(400);
    }
    const heard = await stop();
    expect(heard.gap).toBeLessThanOrEqual(10);
});

test("a paused song moved elsewhere plays nothing of the old place", async ({ player }) => {
    const page = await play(player, "noise.wav");
    await page.keyboard.press("Space");
    await expect.poll(() => page.evaluate(() => sound.context.state)).toBe("suspended");
    // Its noise lasts 3 seconds.
    await inMedia(page, (media) => { media.currentTime = 6; });
    await expect.poll(() => inMedia(page, (media) => media.seeking)).toBe(false);
    const stop = await record(page);
    await page.keyboard.press("Space");
    await page.waitForTimeout(600);
    const heard = await stop();
    expect(heard.length).toBeGreaterThan(300);
    expect(heard.pop).toBeLessThan(0.01);
});

test("the last of a song is heard, and then nothing runs", async ({ player }) => {
    player.addFile("short.mp3", "short.mp3");
    const page = await player.launch();
    const stop = await record(page);
    await page.evaluate((file) => window.electronAPI.openDropped([file]), player.addFile("short.mp3", "short.mp3"));
    await expect.poll(() => page.evaluate(() => sound.context.state)).toBe("running");
    await expect.poll(() => page.evaluate(() => sound.context.state), { timeout: 10_000 }).toBe("suspended");
    const heard = await stop();
    expect(heard.length - heard.gap).toBeGreaterThan(1480);
});

test("a file moved to just before its end isn't held past it, or heard again on Play", async ({ player }) => {
    const page = await play(player, "song.mp3");
    const state = () => page.evaluate(() => sound.context.state);
    let stop = await record(page);
    await inMedia(page, (media) => { media.currentTime = media.duration - 0.25; });
    await expect.poll(state).toBe("suspended");
    // The rest before the move is as loud, so what counts is the silence at its end.
    expect((await stop()).gap).toBeGreaterThan(120);

    stop = await record(page);
    await page.keyboard.press("Space");
    await page.waitForTimeout(400);
    // The start of the file comes after the delay, with nothing before it.
    expect((await stop()).start).toBeGreaterThan(90);
});

test("without the processor, files still play, and their speed still changes", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    const result = await page.evaluate(async () => {
        AudioWorklet.prototype.addModule = () => Promise.reject(new Error("no"));
        const other = document.createElement("video");
        other.src = document.getElementById("media").src;
        const made = createSound(other);
        const canShift = await made.ready;
        await other.play();
        made.setSpeedAndPitch(150, 0);
        const stays = other.preservesPitch;
        made.setSpeedAndPitch(150, 7.02);
        const follows = !other.preservesPitch;
        const meter = new AnalyserNode(made.context);
        made.volume.connect(meter);
        await new Promise((resolve) => setTimeout(resolve, 500));
        const wave = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(wave);
        other.pause();
        return { canShift, stays, follows, rate: other.playbackRate, heard: wave.some((v) => v !== 0) };
    });
    expect(result).toEqual({ canShift: false, stays: true, follows: true, rate: 1.5, heard: true });
});
