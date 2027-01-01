"use strict";

const { test, expect, expectPlaying, dropFiles } = require("./helpers/player");

const controls = (page) => page.getByRole("region", { name: "Player Controls" });
const isFull = (player) => player.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
/** Before the two seconds after which the controls hide by themselves. */
const AT_ONCE = { timeout: 1000 };
/** F11, as the system sends it: Playwright's own keys don't reach the menu. Only a window with the focus gets it. */
const pressF11 = (player) => player.app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows();
    BrowserWindow.prototype.focus.call(win);
    win.webContents.focus();
    for (const type of ["keyDown", "keyUp"]) win.webContents.sendInputEvent({ type, keyCode: "F11" });
});

/** Turn full screen on or off with F11. Pressed again if another test's window took the focus first. */
const turnFullScreen = (player, on) => expect(async () => {
    if (await isFull(player) !== on) await pressF11(player);
    await expect.poll(() => isFull(player), { timeout: 1000 }).toBe(on);
}).toPass({ timeout: 15_000 });

/** Play a file in full screen, the mouse in the middle of the picture. */
async function fillScreen(player, name) {
    const page = await player.launch([player.addFile(name)]);
    await expectPlaying(page, name);
    await controls(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect.poll(() => isFull(player)).toBe(true);
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden();
    await page.mouse.move(400, 300);
    await expect(controls(page)).toBeVisible();
    return page;
}

test("F11 fills the screen with the picture, the controls float over it, and F11 goes back", async ({ player }) => {
    const page = await player.launch([player.addFile("film.mp4")]);
    await expectPlaying(page, "film.mp4");
    await page.getByRole("button", { name: "Queue", exact: true }).click();
    await turnFullScreen(player, true);
    await expect(controls(page).getByRole("button", { name: "Leave full screen" })).toBeVisible();
    const measure = () => page.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        const [picture, bar] = [box("picture"), box("controls")];
        const radius = (id) => parseFloat(getComputedStyle(document.getElementById(id)).borderRadius);
        return {
            picture: [picture.left, picture.top, innerWidth - picture.right, innerHeight - picture.bottom],
            controls: [bar.left, innerWidth - bar.right, innerHeight - bar.bottom],
            corners: [radius("picture"), radius("controls") > 0],
        };
    });
    await expect.poll(measure).toEqual({ picture: [0, 0, 0, 0], controls: [20, 20, 20], corners: [0, true] });

    await turnFullScreen(player, false);
    await expect(controls(page).getByRole("button", { name: "Full screen", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
});

test("over a video in full screen, the controls go when the mouse is still, and come back when it moves or the video pauses", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    await expect(controls(page)).toBeHidden({ timeout: 4000 });
    await page.mouse.move(420, 320);
    await expect(controls(page)).toBeVisible();
    await expect(controls(page)).toBeHidden({ timeout: 4000 });
    await page.keyboard.press("Space");
    await expect(controls(page)).toBeVisible();
    await page.waitForTimeout(2500);
    await expect(controls(page)).toBeVisible();
});

test("the controls hide over a video that was slow to load", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    // As when its drive has to start up: nothing is known of it until after the two seconds.
    await page.evaluate(() => {
        const media = document.getElementById("media");
        Object.defineProperty(media, "videoWidth", { configurable: true, get: () => 0 });
    });
    await page.mouse.move(200, 200);
    await page.waitForTimeout(2500);
    await expect(controls(page)).toBeVisible();
    await page.evaluate(() => {
        const media = document.getElementById("media");
        delete media.videoWidth;
        media.dispatchEvent(new Event("loadedmetadata"));
    });
    await expect(controls(page)).toBeHidden({ timeout: 4000 });
});

test("a click on a video in full screen hides the controls, and another shows them", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    await page.mouse.click(400, 300);
    await expect(controls(page)).toBeHidden(AT_ONCE);
    // The hand moving a little isn't a move.
    await page.mouse.move(404, 303);
    expect(await controls(page).isVisible()).toBe(false);
    await page.mouse.click(404, 303);
    await expect(controls(page)).toBeVisible();
    await page.mouse.click(404, 303);
    await expect(controls(page)).toBeHidden(AT_ONCE);
    await page.mouse.move(440, 303);
    await expect(controls(page)).toBeVisible();
});

test("the controls slide out of sight and back", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    const slide = (away) => page.evaluate((gone) => new Promise((resolve) => {
        const bar = document.getElementById("controls");
        const shownAt = [];
        const look = () => {
            const { top } = bar.getBoundingClientRect();
            if (getComputedStyle(bar).visibility === "visible") shownAt.push(top);
            if (gone ? top >= innerHeight : shownAt.length > 1 && top === shownAt.at(-2) && top < innerHeight - bar.offsetHeight) resolve(new Set(shownAt).size);
            else requestAnimationFrame(look);
        };
        look();
        if (gone) document.getElementById("picture").click();
        else document.dispatchEvent(new MouseEvent("mousemove", { clientX: 500, clientY: 200 }));
    }), away);
    expect(await slide(true)).toBeGreaterThan(3);
    await expect(controls(page)).toBeHidden();
    expect(await slide(false)).toBeGreaterThan(3);
    await expect(controls(page)).toBeVisible();
});

test("Escape hides the controls over a video, then leaves full screen", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    await page.keyboard.press("Escape");
    await expect(controls(page)).toBeHidden(AT_ONCE);
    expect(await isFull(player)).toBe(true);
    // Tab brings them back, with the focus in them, and they stay while it's there.
    await page.keyboard.press("Tab");
    await expect(controls(page)).toBeVisible();
    await page.waitForTimeout(2500);
    await expect(controls(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(controls(page)).toBeHidden(AT_ONCE);
    await page.keyboard.press("Escape");
    await expect.poll(() => isFull(player)).toBe(false);
    await expect(controls(page)).toBeVisible();
});

test("a song keeps its controls in full screen, after a video that hid them too, and Escape leaves", async ({ player }) => {
    const page = await fillScreen(player, "film.mp4");
    await page.keyboard.press("Escape");
    await expect(controls(page)).toBeHidden(AT_ONCE);
    await player.launchAgain([player.addFile("song.mp3")]);
    await expectPlaying(page, "song.mp3");
    await expect(controls(page)).toBeVisible();
    await page.mouse.click(400, 300);
    await page.waitForTimeout(2500);
    await expect(controls(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => isFull(player)).toBe(false);
});

test("in a window, a video keeps its controls", async ({ player }) => {
    const page = await player.launch([player.addFile("film.mp4")]);
    await expectPlaying(page, "film.mp4");
    await page.locator("#picture").click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await expect(controls(page)).toBeVisible();
});

test("the drop area, the picture and the controls share their edges with the title and the last button, at three widths", async ({ player }) => {
    const page = await player.launch();
    const resize = (width) => player.app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 700), width);
    const edges = (ids) => page.evaluate((wanted) => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const [left, right] = [box(".app-title").left, box("#open-file").right];
        return { width: innerWidth, off: wanted.flatMap((selector) => [box(selector).left - left, box(selector).right - right]).map((px) => Math.round(px * 10) / 10) };
    }, ids);
    const widths = [900, 1160, 1500];
    for (const width of widths) {
        await resize(width);
        await expect.poll(() => edges(["#player-empty > *"])).toEqual({ width, off: [0, 0] });
    }
    for (const name of ["film.mp4", "song.mp3"]) {
        await dropFiles(page, [player.addFile(name)]);
        await expectPlaying(page, name);
        for (const width of widths) {
            await resize(width);
            await expect.poll(() => edges(["#picture", "#controls"])).toEqual({ width, off: [0, 0, 0, 0] });
        }
    }
});

test("the empty view is the drop zone, and a file dragged over one that's playing lights it", async ({ player }) => {
    const page = await player.launch();
    const fills = await page.evaluate(() => {
        const [zone, content] = ["#player-empty > *", ".app-content"].map((selector) => document.querySelector(selector).getBoundingClientRect());
        return Math.round(content.height - zone.height);
    });
    // The content's own 4px all round, for the focus rings.
    expect(fills).toBe(8);
    const zoneLine = () => page.evaluate(() => getComputedStyle(document.querySelector("#player-empty > *")).borderTopColor);
    const unlit = await zoneLine();
    await dropFiles(page, [player.addFile("film.mp4")], "#player-view", ["dragenter", "dragover"]);
    await expect.poll(zoneLine).not.toBe(unlit);

    await dropFiles(page, [player.addFile("film.mp4")]);
    await expectPlaying(page, "film.mp4");
    const line = () => page.evaluate(() => getComputedStyle(document.getElementById("picture"), "::after").borderTopStyle);
    expect(await line()).toBe("none");
    await dropFiles(page, [player.addFile("song.mp3")], "#picture", ["dragenter", "dragover"]);
    expect(await line()).toBe("dashed");
});
