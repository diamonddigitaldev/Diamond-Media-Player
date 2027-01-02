"use strict";

const { test, expect, expectPlaying } = require("./helpers/player");

const opener = (page) => page.getByRole("button", { name: "Speed and pitch", exact: true });
const panel = (page) => page.getByRole("dialog", { name: "Speed and Pitch" });
const slider = (page, name) => panel(page).getByRole("slider", { name });
const number = (page, name) => panel(page).getByRole("textbox", { name });
const reset = (page) => panel(page).getByRole("button", { name: "Reset" });
const follows = (page) => panel(page).getByRole("switch", { name: "Pitch follows speed" });
const rate = (page) => page.locator("#media").evaluate((media) => media.playbackRate);
const isFull = (player) => player.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
/** What's kept for the next launch. */
const kept = async (page) => {
    const { tempo, pitch, linked } = await page.evaluate(() => window.kitAPI.getSettings());
    return { tempo, pitch: Math.round(pitch * 100) / 100, linked };
};

async function openPanel(player, { file = "song.mp3", ...settings } = {}) {
    player.writeSettings({ settings, settingsSchema: 1 });
    const page = await player.launch([player.addFile(file)]);
    await expectPlaying(page, file);
    await opener(page).click();
    await expect(panel(page)).toBeVisible();
    return page;
}

/** Type a number over the one that's there. */
async function type(page, name, text, key = "Enter") {
    await number(page, name).click();
    await page.keyboard.type(text);
    await page.keyboard.press(key);
}

test("speed and pitch are changed with their sliders, and are there for the next file and the next launch", async ({ player }) => {
    let page = await openPanel(player);
    expect(await kept(page)).toEqual({ tempo: 100, pitch: 0, linked: false });
    await expect(opener(page)).not.toHaveClass(/\bon\b/);
    await expect(reset(page)).toBeDisabled();
    await slider(page, "Speed").fill("120");
    await expect(number(page, "Speed")).toHaveValue("120%");
    await expect(number(page, "Pitch")).toHaveValue("0.0");
    await slider(page, "Pitch").fill("-2.5");
    await expect(number(page, "Pitch")).toHaveValue("-2.5");
    await expect(slider(page, "Pitch")).toHaveAttribute("aria-valuetext", "-2.5 semitones");
    await expect(opener(page)).toHaveClass(/\bon\b/);
    expect(await rate(page)).toBe(1.2);

    const next = player.addFile("next.mp3");
    await page.evaluate((file) => window.electronAPI.openDropped([file]), next);
    await expectPlaying(page, "next.mp3");
    expect(await rate(page)).toBe(1.2);
    await expect.poll(() => kept(page)).toEqual({ tempo: 120, pitch: -2.5, linked: false });
    await player.quit();

    page = await player.launch([next]);
    await expectPlaying(page, "next.mp3");
    expect(await rate(page)).toBe(1.2);
    await expect(opener(page)).toHaveClass(/\bon\b/);
    await opener(page).click();
    await expect(number(page, "Pitch")).toHaveValue("-2.5");
});

test("with Pitch follows speed on, each moves the other, as on a record", async ({ player }) => {
    const page = await openPanel(player, { tempo: 110 });
    await expect(panel(page).getByText("Speed changes and the pitch stays.")).toBeVisible();
    await follows(page).click();
    await expect(panel(page).getByText("Faster sounds higher, as on a record.")).toBeVisible();
    // Nothing changes until one of them is moved.
    await expect(number(page, "Pitch")).toHaveValue("0.0");
    await slider(page, "Speed").fill("50");
    await expect(number(page, "Pitch")).toHaveValue("-12.0");
    await slider(page, "Pitch").fill("12");
    await expect(number(page, "Speed")).toHaveValue("150%");
    await slider(page, "Pitch").fill("-1");
    await expect(number(page, "Speed")).toHaveValue("94%");
    await expect.poll(() => kept(page)).toMatchObject({ pitch: -1, linked: true });
});

test("Reset puts speed and pitch back, and leaves the switch", async ({ player }) => {
    const page = await openPanel(player, { tempo: 80, pitch: 3, linked: true });
    await reset(page).click();
    await expect(number(page, "Speed")).toHaveValue("100%");
    await expect(number(page, "Pitch")).toHaveValue("0.0");
    await expect(follows(page)).toBeChecked();
    await expect(reset(page)).toBeDisabled();
    await expect(opener(page)).not.toHaveClass(/\bon\b/);
    await expect.poll(() => kept(page)).toEqual({ tempo: 100, pitch: 0, linked: true });
});

test("clicking a number and then elsewhere changes nothing", async ({ player }) => {
    const page = await openPanel(player, { linked: true });
    await slider(page, "Pitch").fill("-1");
    // It's shown as 94%.
    const before = await page.evaluate(() => window.kitAPI.getSettings());
    expect(before.tempo).toBeCloseTo(94.387, 2);
    for (const name of ["Speed", "Pitch", "Speed"]) {
        await number(page, name).click();
        await panel(page).getByRole("heading").click();
        await expect(number(page, name)).not.toBeFocused();
    }
    await number(page, "Speed").click();
    await page.keyboard.press("Enter");
    const { tempo, pitch } = await page.evaluate(() => window.kitAPI.getSettings());
    expect({ tempo, pitch }).toEqual({ tempo: before.tempo, pitch: before.pitch });
    expect(await rate(page)).toBeCloseTo(before.tempo / 100, 6);
});

test("speed and pitch can be typed, and Escape puts the number back", async ({ player }) => {
    const page = await openPanel(player);
    await type(page, "Speed", "87.5%");
    await expect.poll(() => rate(page)).toBe(0.875);
    await type(page, "Speed", "400");
    await expect(number(page, "Speed")).toHaveValue("150%");
    await type(page, "Pitch", "-2,5");
    await expect(number(page, "Pitch")).toHaveValue("-2.5");
    await type(page, "Pitch", "fast");
    await expect(number(page, "Pitch")).toHaveValue("-2.5");
    await type(page, "Pitch", "7", "Escape");
    await expect(number(page, "Pitch")).toHaveValue("-2.5");
    await expect(panel(page)).toBeVisible();
    // Clicking away takes what was typed too.
    await number(page, "Pitch").click();
    await page.keyboard.type("4");
    await panel(page).getByRole("heading").click();
    await expect(number(page, "Pitch")).toHaveValue("4.0");
    await expect.poll(() => kept(page)).toMatchObject({ tempo: 150, pitch: 4 });
    // None of it reached the player's own keys.
    expect(await page.locator("#media").evaluate((media) => media.paused)).toBe(false);
});

test("the panel closes with its button, Escape or a click elsewhere, and not when a slider is let go outside it", async ({ player }) => {
    const page = await openPanel(player);
    await opener(page).click();
    await expect(panel(page)).toBeHidden();
    await opener(page).click();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();

    await opener(page).click();
    const box = await slider(page, "Speed").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 100, box.y - 200);
    await page.mouse.up();
    await expect(number(page, "Speed")).toHaveValue("50%");
    await expect(panel(page)).toBeVisible();
    await page.locator("#picture").click({ position: { x: 20, y: 20 } });
    await expect(panel(page)).toBeHidden();
});

test("the panel is used from the keyboard, and its arrow keys don't move the file", async ({ player }) => {
    const page = await openPanel(player);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Space");
    await opener(page).focus();
    await page.keyboard.press("Enter");
    await expect(slider(page, "Speed")).toBeFocused();
    const at = await page.locator("#media").evaluate((media) => media.currentTime);
    await page.keyboard.press("ArrowRight");
    await expect(number(page, "Speed")).toHaveValue("101%");
    for (const control of [number(page, "Pitch"), slider(page, "Pitch"), follows(page), reset(page)]) {
        await page.keyboard.press("Tab");
        await expect(control).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(number(page, "Speed")).toHaveValue("100%");
    await expect(slider(page, "Speed")).toBeFocused();
    expect(await page.locator("#media").evaluate((media) => media.currentTime)).toBe(at);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
    await expect(opener(page)).toBeFocused();
});

test("in full screen the controls stay while the panel is open, and Escape closes only the panel", async ({ player }) => {
    const page = await openPanel(player, { file: "film.mp4" });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Full screen", exact: true }).click();
    await expect.poll(() => isFull(player)).toBe(true);
    await opener(page).click();
    await page.waitForTimeout(3000);
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
    await expect(page.getByRole("region", { name: "Player Controls" })).toBeVisible();
    expect(await isFull(player)).toBe(true);
    await opener(page).click();
    // The click that closes it doesn't hide the controls as well.
    await page.mouse.click(300, 200);
    await expect(panel(page)).toBeHidden();
    await expect(page.locator("#controls")).not.toHaveClass(/slid-away/);
});
