"use strict";

const { test, expect, expectPlaying } = require("./helpers/player");

const button = (page, name) => page.getByRole("region", { name: "Player Controls" }).getByRole("button", { name, exact: true });
const inMedia = (page, read, arg) => page.locator("#media").evaluate(read, arg);
const paused = (page) => inMedia(page, (media) => media.paused);
const time = (page) => inMedia(page, (media) => media.currentTime);
/* global sound */
const heard = (page) => page.evaluate(() => Math.round(sound.volume.gain.value * 100));
const saved = (page) => page.evaluate(() => window.kitAPI.getSettings());

/** Press the mouse on a slider, this far along it. */
async function clickSlider(page, slider, part) {
    const { x, y, width, height } = await slider.boundingBox();
    await page.mouse.click(x + width * part, y + height / 2);
}

async function useMouse(player, name, about) {
    const page = await player.launch([player.addFile(name)]);
    await expectPlaying(page, name);
    await expect(page.locator("#media-about")).toHaveText(about);

    await button(page, "Pause").click();
    await expect(button(page, "Play")).toBeVisible();
    expect(await paused(page)).toBe(true);
    await clickSlider(page, page.getByRole("slider", { name: "Position" }), 0.5);
    await expect.poll(() => time(page)).toBeGreaterThan(28);
    expect(await time(page)).toBeLessThan(32);
    await expect(page.locator("#time-now")).toHaveText(/^0:(29|30)$/);
    await expect(page.locator("#time-left")).toHaveText(/^-0:(3[01])$/);

    await button(page, "Play").click();
    await expect(button(page, "Pause")).toBeVisible();
    await expect.poll(() => time(page)).toBeGreaterThan(30.2);
}

test("a song plays, pauses and is moved through with the mouse", ({ player }) => useMouse(player, "My song.mp3", "MP3"));
test("a video plays, pauses and is moved through with the mouse", ({ player }) => useMouse(player, "My film.mp4", "MP4 · 640 × 360"));

async function useKeyboard(player, name) {
    const page = await player.launch([player.addFile(name)]);
    await expectPlaying(page, name);
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
    const from = await time(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => time(page)).toBeCloseTo(from + 20, 1);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => time(page)).toBeCloseTo(from + 10, 1);
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(false);

    // Every control can be reached, and Space presses the one it's on.
    await page.locator("#previous").evaluate((first) => { first.disabled = false; });
    await page.locator("#position").focus();
    for (const id of ["previous", "play", "next", "repeat", "speed", "mute", "volume", "full-screen"]) {
        await page.locator("#next").evaluate((next) => { next.disabled = false; });
        await page.keyboard.press("Tab");
        await expect(page.locator(`#${id}`)).toBeFocused();
    }
    await page.locator("#mute").focus();
    await page.keyboard.press("Space");
    await expect(button(page, "Unmute")).toBeVisible();
    expect(await paused(page)).toBe(false);
}

test("a song is played and moved through from the keyboard", ({ player }) => useKeyboard(player, "song.mp3"));
test("a video is played and moved through from the keyboard", ({ player }) => useKeyboard(player, "film.mp4"));

test("holding Space plays or pauses once", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await inMedia(page, (media) => {
        window.changes = 0;
        for (const event of ["play", "pause"]) media.addEventListener(event, () => { window.changes++; });
    });
    for (let press = 0; press < 6; press++) await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.changes)).toBe(1);
    await page.keyboard.press("Control+Space");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.changes)).toBe(1);
});

test("Space does nothing until a file is open, and there are no controls", async ({ player }) => {
    const page = await player.launch();
    await expect(page.locator("#controls")).toBeHidden();
    await page.keyboard.press("Space");
    await page.waitForTimeout(200);
    expect(await paused(page)).toBe(true);
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe("none");
});

test("the volume is changed with the slider and the arrow keys, and is kept", async ({ player }) => {
    player.writeSettings({ settings: { volume: 50 }, settingsSchema: 1 });
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    expect(await heard(page)).toBe(50);

    // Ten steps down is silence, not a little above it.
    for (let step = 0; step < 10; step++) await page.keyboard.press("ArrowDown");
    await expect(page.locator("#mute .material-icons-round")).toHaveText("volume_off");
    expect(await heard(page)).toBe(0);
    await expect.poll(async () => (await saved(page)).volume).toBe(0);
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#mute .material-icons-round")).toHaveText("volume_down");

    const slider = page.getByRole("slider", { name: "Volume" });
    await clickSlider(page, slider, 0.8);
    const now = await heard(page);
    expect(now).toBeGreaterThan(75);
    expect(now).toBeLessThan(90);
    await expect(slider).toHaveAttribute("title", `${now}%`);
    await expect(page.locator("#mute .material-icons-round")).toHaveText("volume_up");
    await expect.poll(async () => (await saved(page)).volume).toBe(now);

    // The slider let go of the keyboard, so Space is the player's again.
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
});

test("Mute silences the player, and Unmute brings its volume back", async ({ player }) => {
    player.writeSettings({ settings: { volume: 70 }, settingsSchema: 1 });
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await button(page, "Mute").click();
    expect(await heard(page)).toBe(0);
    // Muted isn't a volume to keep for the next launch.
    expect((await saved(page)).volume).toBe(70);
    await page.keyboard.press("ArrowDown");
    expect(await heard(page)).toBe(0);
    await button(page, "Unmute").click();
    expect(await heard(page)).toBe(70);

    // From 0% it goes back to the last volume that could be heard.
    await clickSlider(page, page.getByRole("slider", { name: "Volume" }), 0.001);
    expect(await heard(page)).toBe(0);
    await button(page, "Unmute").click();
    expect(await heard(page)).toBe(70);
});

test("Repeat plays a file again, and is kept", async ({ player }) => {
    const page = await player.launch([player.addFile("short.mp3", "short.mp3")]);
    await button(page, "Repeat: Off").click();
    await expect(button(page, "Repeat: One file")).toHaveAttribute("title", "Repeat: One file");
    await expect(page.locator("#repeat .material-icons-round")).toHaveText("repeat_one");
    await expect.poll(async () => (await saved(page)).repeat).toBe("one");
    await inMedia(page, (media) => media.addEventListener("seeked", () => { window.again = true; }));
    await page.waitForFunction(() => window.again);
    expect(await paused(page)).toBe(false);
    await button(page, "Repeat: One file").click();
    await expect(button(page, "Repeat: Off")).toBeVisible();
    await expect(page.locator("#repeat .material-icons-round")).toHaveText("repeat");
    await expect.poll(async () => (await saved(page)).repeat).toBe("off");
});

async function playToEnd(player, made) {
    player.writeSettings({ settings: { volume: 40 }, settingsSchema: 1 });
    const page = await player.launch([player.addFile(made, made)]);
    await expect(button(page, "Play")).toBeVisible();
    // Paused at its start, as Chromium drops a player that has ended from the system's media controls.
    await expect.poll(() => inMedia(page, (media) => [media.paused, media.ended, media.currentTime < 0.2, Math.round(sound.volume.gain.value * 100)]))
        .toEqual([true, false, true, 40]);
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe("paused");
    await page.keyboard.press("Space");
    await expect(button(page, "Pause")).toBeVisible();
    await expect.poll(() => time(page)).toBeGreaterThan(0.5);
}

test("a song that ends goes back to its start, ready to play again", ({ player }) => playToEnd(player, "short.mp3"));
test("a video that ends goes back to its start, ready to play again", ({ player }) => playToEnd(player, "short.mp4"));

test("Next and Previous go through the folder by name, and stop at its ends", async ({ player }) => {
    for (const name of ["2.mp3", "10.mp4", "3.mp3"]) player.addFile(name);
    const page = await player.launch(["3.mp3"], { cwd: player.folder });
    await expectPlaying(page, "3.mp3");
    await button(page, "Next").click();
    await expectPlaying(page, "10.mp4");
    await expect(button(page, "Next")).toBeDisabled();
    await button(page, "Previous").click();
    await expectPlaying(page, "3.mp3");
    await button(page, "Previous").click();
    await expectPlaying(page, "2.mp3");
    await expect(button(page, "Previous")).toBeDisabled();
});

/**
 * Hold the position slider, move it to each place in turn (a part of its length), or let go of it. Sent to the slider
 * itself: Chromium ends a mouse's drag when another window opens, as the other tests' do.
 */
const hold = (page, ...parts) => page.locator("#position").evaluate((slider, places) => {
    slider.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, bubbles: true }));
    for (const place of places) {
        slider.value = slider.max * place;
        slider.dispatchEvent(new Event("input", { bubbles: true }));
    }
}, parts);
const letGo = (page) => page.locator("#position").evaluate((slider) => {
    slider.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, bubbles: true }));
});

test("the position slider can be dragged to the end and back, and a file let go there goes to its start", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await hold(page, 0.25, 1);
    await expect.poll(() => inMedia(page, (media) => media.ended)).toBe(true);
    await page.waitForTimeout(200);
    await hold(page, 0.5);
    await letGo(page);
    await expect.poll(() => paused(page)).toBe(false);
    await expect.poll(() => time(page)).toBeGreaterThan(30);

    await hold(page, 1);
    await expect.poll(() => inMedia(page, (media) => media.ended)).toBe(true);
    await letGo(page);
    await expect(button(page, "Play")).toBeVisible();
    await expect.poll(() => time(page)).toBeLessThan(0.2);
});

test("a paused file dragged to the end and back stays paused", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
    await hold(page, 1);
    await expect.poll(() => time(page)).toBeGreaterThan(59);
    await hold(page, 0.5);
    await letGo(page);
    await expect.poll(() => time(page)).toBeLessThan(32);
    await page.waitForTimeout(300);
    expect(await paused(page)).toBe(true);
    expect(await time(page)).toBeGreaterThan(28);

    // Let go at the end at once, it goes to its start, as a file that's playing does.
    await hold(page, 1);
    await letGo(page);
    await expect.poll(() => time(page)).toBeLessThan(0.2);
    await expect.poll(() => paused(page)).toBe(true);
});

test("a paused song let go at its end goes to its start the first time", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
    await hold(page, 1);
    await expect.poll(() => time(page)).toBeGreaterThan(59);
    await letGo(page);
    await expect.poll(() => time(page)).toBeLessThan(0.2);
    await expect.poll(() => paused(page)).toBe(true);
});

test("on Repeat, a file moved to its end plays on from its start", async ({ player }) => {
    player.writeSettings({ settings: { repeat: "one" }, settingsSchema: 1 });
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    // The first move to an MP3's end corrects its length, so the later ones differ.
    for (let move = 0; move < 6; move++) {
        await hold(page, 0.5);
        await letGo(page);
        await expect.poll(() => time(page)).toBeGreaterThan(29);
        await hold(page, 1);
        await letGo(page);
        await expect.poll(() => time(page)).toBeLessThan(10);
        await page.waitForTimeout(150);
        expect(await paused(page)).toBe(false);
    }
});

test("a song let go just as it reaches its end stops at its start", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await inMedia(page, (media) => {
        const position = document.getElementById("position");
        const pointer = (type) => position.dispatchEvent(new PointerEvent(type, { button: 0, pointerId: 1, bubbles: true }));
        // Let go once the move to the end is done, just before the player hears of it. On a slow computer
        // "ended" can come after that, so it's sent here.
        document.addEventListener("seeked", () => pointer("pointerup"), { capture: true, once: true });
        media.addEventListener("seeked", () => media.dispatchEvent(new Event("ended")), { once: true });
        pointer("pointerdown");
        position.value = position.max;
        position.dispatchEvent(new Event("input"));
    });
    await expect.poll(() => time(page)).toBe(0);
    await page.waitForTimeout(500);
    expect(await time(page)).toBe(0);
    expect(await paused(page)).toBe(true);
});

test("a song played again while the slider is held at its end carries on when it's let go", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await hold(page, 1);
    await expect.poll(() => inMedia(page, (media) => media.ended)).toBe(true);
    await page.keyboard.press("Space");
    await expect.poll(() => time(page)).toBeLessThan(10);
    await expect.poll(() => time(page)).toBeGreaterThan(1);
    await letGo(page);
    await page.waitForTimeout(300);
    expect(await time(page)).toBeGreaterThan(1);
    expect(await paused(page)).toBe(false);

    // Paused before it's let go, it stays paused.
    await hold(page, 1);
    await expect.poll(() => inMedia(page, (media) => media.ended)).toBe(true);
    await page.keyboard.press("Space");
    await expect.poll(() => time(page)).toBeLessThan(10);
    await expect.poll(() => time(page)).toBeGreaterThan(0.5);
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
    await letGo(page);
    await page.waitForTimeout(300);
    expect(await time(page)).toBeGreaterThan(0.5);
    expect(await paused(page)).toBe(true);
});

/** Hold End on the position slider for a second, and count how often the file goes back to its start. */
async function holdEnd(player, repeat, name = "song.mp3") {
    player.writeSettings({ settings: { repeat }, settingsSchema: 1 });
    const page = await player.launch([player.addFile(name)]);
    await expectPlaying(page, name);
    await inMedia(page, (media) => {
        window.toStart = 0;
        media.addEventListener("seeking", () => { if (media.currentTime < 1) window.toStart++; });
    });
    await page.locator("#position").focus();
    for (let press = 0; press < 10; press++) {
        await page.keyboard.down("End");
        await page.waitForTimeout(100);
    }
    await page.keyboard.up("End");
    await expect.poll(() => time(page)).toBeLessThan(10);
    expect(await page.evaluate(() => window.toStart)).toBe(1);
    return page;
}

test("End held on the position slider goes to the end and stops at the start", async ({ player }) => {
    const page = await holdEnd(player, "off");
    await expect.poll(() => time(page)).toBeLessThan(0.2);
    await expect.poll(() => paused(page)).toBe(true);
});

test("End held on the position slider goes round once on Repeat", async ({ player }) => {
    // A video's length is right from the start, and goes round sooner.
    const page = await holdEnd(player, "one", "film.mp4");
    expect(await paused(page)).toBe(false);
});

test("a song longer than it first seemed keeps its place when the slider is pressed near its end", async ({ player }) => {
    const page = await player.launch([player.addFile("guessed.mp3", "guessed.mp3")]);
    await expect(button(page, "Pause")).toBeVisible();
    await expect.poll(() => inMedia(page, (media) => media.readyState)).toBe(4);
    const guessed = await inMedia(page, (media) => media.duration);
    await hold(page, 1);
    await letGo(page);
    await expect(button(page, "Play")).toBeVisible();
    await expect.poll(() => time(page)).toBeLessThan(0.2);
    expect(await inMedia(page, (media) => media.duration)).toBeGreaterThan(guessed + 1);

    await inMedia(page, (media, at) => { media.currentTime = at; }, guessed + 0.5);
    await expect.poll(() => time(page)).toBeGreaterThan(guessed);
    await hold(page);
    await letGo(page);
    await page.waitForTimeout(300);
    expect(await time(page)).toBeGreaterThan(guessed);
});

test("a file with nothing in it doesn't play over and over", async ({ player }) => {
    const page = await player.launch();
    await inMedia(page, (media) => {
        window.plays = 0;
        media.addEventListener("play", () => { window.plays++; });
    });
    await player.launchAgain([player.addFile("nothing.wav", "nothing.wav")]);
    await expect.poll(() => page.evaluate(() => window.plays)).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.plays)).toBeLessThan(3);
});

test("the right arrow held past the end stops at the file's start", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    for (let press = 0; press < 10; press++) {
        await page.keyboard.down("ArrowRight");
        await page.waitForTimeout(150);
    }
    await page.keyboard.up("ArrowRight");
    await expect(button(page, "Play")).toBeVisible();
    await expect.poll(() => time(page)).toBeLessThan(0.2);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => time(page)).toBeGreaterThan(9);
});

test("Next comes on for a file added to the folder, once the window has the focus again", async ({ player }) => {
    const page = await player.launch([player.addFile("1.mp3")]);
    await expectPlaying(page, "1.mp3");
    await expect(button(page, "Next")).toBeDisabled();
    player.addFile("2.mp3");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(button(page, "Next")).toBeEnabled();
});

test("a file that can't be played can't be moved through, and Play Next goes on", async ({ player }) => {
    player.addFile("1.mp3", "damaged.mp3");
    player.addFile("2.mp3");
    const page = await player.launch(["1.mp3"], { cwd: player.folder });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await expect(page.locator("#media-about")).toHaveText("Can't be played");
    await expect(button(page, "Play")).toBeDisabled();
    await clickSlider(page, page.locator("#position"), 0.5);
    await page.locator("#position").evaluate((slider) => slider.dispatchEvent(new Event("input")));
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await page.waitForTimeout(200);
    expect(errors).toEqual([]);
    expect(await time(page)).toBe(0);

    await page.getByRole("button", { name: "Play Next" }).click();
    await expectPlaying(page, "2.mp3");
    expect(await inMedia(page, (media) => media.played.start(0))).toBeLessThan(0.1);
});

test("Show in Folder shows the file that can't be played", async ({ player }) => {
    const file = player.addFile("broken.mp3", "damaged.mp3");
    const page = await player.launch([file]);
    await player.app.evaluate(({ shell }) => { shell.showItemInFolder = (shown) => { globalThis.shown = shown; }; });
    await page.getByRole("button", { name: "Show in Folder" }).click();
    await expect.poll(() => player.app.evaluate(() => globalThis.shown)).toBe(file);
});

test("of two songs opened straight after launch, the second plays from its start", async ({ player }) => {
    const files = [player.addFile("first.mp3"), player.addFile("second.mp3")];
    const page = await player.launch();
    // Nothing interrupts it: no second start, no jump, and no moment of silence.
    await inMedia(page, (media) => {
        window.interrupted = [];
        for (const event of ["pause", "seeking"]) media.addEventListener(event, () => window.interrupted.push(event));
        const setVolume = sound.setVolume;
        sound.setVolume = (level) => { window.interrupted.push("volume"); setVolume(level); };
    });
    await page.evaluate(([first, second]) => Promise.all([window.electronAPI.openDropped([first]), window.electronAPI.openDropped([second])]), files);
    await expectPlaying(page, "second.mp3");
    await expect.poll(() => time(page)).toBeGreaterThan(0.5);
    expect(await page.evaluate(() => window.interrupted)).toEqual([]);
});

test("the controls stay under every section, and the arrow keys are the Player's", async ({ player }) => {
    const page = await player.launch([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(button(page, "Pause")).toBeVisible();
    await page.keyboard.press("Space");
    await expect.poll(() => paused(page)).toBe(true);
    const before = await time(page);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    expect(await time(page)).toBe(before);
});
