"use strict";

const { test, expect } = require("./helpers/player");

test("the app opens with Player and Queue in the rail, and Settings with Update and Credits", async ({ player }) => {
    const page = await player.launch();
    const rail = page.getByRole("navigation", { name: "Sections" });
    await expect(rail.getByRole("button")).toContainText(["Player", "Queue", "Settings", "Collapse"]);
    await expect(rail.getByRole("button", { name: "Player" })).toHaveAttribute("aria-current", "page");

    await rail.getByRole("button", { name: "Queue" }).click();
    await expect(rail.getByRole("button", { name: "Queue" })).toHaveAttribute("aria-current", "page");
    await expect(rail.getByRole("button", { name: "Player" })).not.toHaveAttribute("aria-current");

    await rail.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("tab")).toHaveText(["Update", "Credits"]);
    await page.getByRole("tab", { name: "Credits" }).click();
    await expect(page.getByText(`Diamond Media Player v${require("../package.json").version}`)).toBeVisible();
    await expect(page.getByRole("link", { name: "TheFuturisticIdiot" })).toBeVisible();
});

test("the page has the kit's bridge and the app's own, and no Node", async ({ player }) => {
    const page = await player.launch();
    expect(await page.evaluate(() => [typeof window.kitAPI, typeof window.electronAPI, typeof window.require, typeof window.process]))
        .toEqual(["object", "object", "undefined", "undefined"]);
});
