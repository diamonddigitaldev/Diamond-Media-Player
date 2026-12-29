"use strict";

// The real app, run from source with a profile and files of the test's own. It
// never reads or writes the settings of a Media Player installed here, its
// sound is muted, and it stays out of the system's media controls.
//
// Each launch writes a net log. Once a test has passed, the logs must show the
// app looked up no name beyond this machine.

const { spawn } = require("child_process");
const { once } = require("events");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { _electron: electron, expect, test: base } = require("@playwright/test");
const { netLogSwitches, assertNoOutsideLookups } = require("@diamonddigitaldev/electron-kit/testing");

const { MEDIA } = require("./media");

const APP_DIR = path.join(__dirname, "..", "..");
const QUIET = path.join(__dirname, "quiet.cjs");
const WATCH_SETTINGS = path.join(__dirname, "watch-settings.cjs");

/** Some shells set ELECTRON_RUN_AS_NODE, which makes Electron run as plain Node. */
function appEnv() {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    return env;
}

class Player {
    constructor() {
        this.root = fs.mkdtempSync(path.join(os.tmpdir(), "dmp-test-"));
        this.profile = path.join(this.root, "profile");
        this.folder = path.join(this.root, "media");
        fs.mkdirSync(this.profile);
        fs.mkdirSync(this.folder);
        this.runs = [];
        this.netLogs = [];
    }

    /** A copy of one of the made files (media.js) in this test's folder, under this name. Returns its path. */
    addFile(name, made = path.extname(name) === ".mp4" ? "video.mp4" : "song.mp3") {
        const file = path.join(this.folder, name);
        fs.copyFileSync(path.join(MEDIA, made), file);
        return file;
    }

    /** Write the settings file, as an earlier version left it. */
    writeSettings(settings) {
        fs.writeFileSync(this.settingsFile, typeof settings === "string" ? settings : JSON.stringify(settings));
    }

    readSettings() {
        return JSON.parse(fs.readFileSync(this.settingsFile, "utf8"));
    }

    get settingsFile() {
        return path.join(this.profile, "config.json");
    }

    /** The environment for a launch whose every use of the settings file is noted, for settingsUses(). */
    #watched(name) {
        return {
            ...appEnv(),
            NODE_OPTIONS: `--require "${WATCH_SETTINGS.replaceAll("\\", "/")}"`,
            DMP_TEST_SETTINGS: this.settingsFile,
            DMP_TEST_USES: path.join(this.root, `${name}.txt`),
        };
    }

    /** What a launch did with the settings file, after "started". Launches are "first" and "again". */
    settingsUses(name) {
        return fs.readFileSync(path.join(this.root, `${name}.txt`), "utf8").trim().split("\n");
    }

    #switches() {
        const netLog = path.join(this.root, `netlog-${this.netLogs.length + 1}.json`);
        this.netLogs.push(netLog);
        return [`--user-data-dir=${this.profile}`, ...netLogSwitches(netLog), "--mute-audio", "--disable-features=HardwareMediaKeyHandling,MediaSessionService"];
    }

    /**
     * Launch the app, and return its window's page once the frame is up.
     * @param {string[]} [args] - What follows the app on the command line.
     * @param {{ cwd?: string, colorScheme?: "light" | "dark" }} [options]
     */
    async launch(args = [], { cwd = this.root, colorScheme = "light" } = {}) {
        this.app = await electron.launch({
            executablePath: require("electron"),
            args: ["-r", QUIET, ...this.#switches(), APP_DIR, ...args],
            cwd,
            env: this.#watched("first"),
            colorScheme,
        });
        this.runs.push(this.app);
        const page = await this.app.firstWindow();
        await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
        return page;
    }

    /**
     * Launch the app again while it's open, as opening a file from the file
     * manager does. Resolves with the second launch's exit code.
     * @param {string[]} [args]
     * @param {{ cwd?: string }} [options]
     */
    async launchAgain(args = [], { cwd = this.root } = {}) {
        // Playwright turns Chromium's sandbox off on Linux, where it needs setting up as root.
        const noSandbox = process.platform === "linux" ? ["--no-sandbox"] : [];
        const child = spawn(require("electron"), [...noSandbox, ...this.#switches(), APP_DIR, ...args], { cwd, env: this.#watched("again"), stdio: "ignore" });
        const timer = setTimeout(() => child.kill(), 30_000);
        const [code] = await once(child, "exit");
        clearTimeout(timer);
        return code;
    }

    async quit() {
        await this.app.close();
        this.runs = this.runs.filter((run) => run !== this.app);
    }

    async end() {
        for (const run of this.runs) await run.close();
    }
}

const test = base.extend({
    player: async ({}, use, testInfo) => {
        const player = new Player();
        try {
            await use(player);
        } finally {
            await player.end();
        }
        if (testInfo.status === testInfo.expectedStatus) for (const log of player.netLogs) assertNoOutsideLookups(log);
        fs.rmSync(player.root, { recursive: true, force: true, maxRetries: 10 });
    },
});

/** Check a file is playing: its name shows, its sound is decoded and its time moves on. */
async function expectPlaying(page, name) {
    await expect(page.locator("#media-name")).toHaveText(name);
    const state = () => page.locator("#media").evaluate((media) => ({
        playing: !media.paused && media.currentTime > 0.2, sound: media.webkitAudioDecodedByteCount > 0, error: media.error?.message ?? null,
    }));
    await expect.poll(state, { timeout: 15_000 }).toEqual({ playing: true, sound: true, error: null });
}

/** Drop files from disk on part of the page, as a person drags them from a folder. */
async function dropFiles(page, files, on = "#player-view") {
    const picker = await page.evaluateHandle(() => {
        const input = document.createElement("input");
        Object.assign(input, { type: "file", multiple: true, hidden: true });
        document.body.append(input);
        return input;
    });
    await picker.asElement().setInputFiles(files);
    const dataTransfer = await page.evaluateHandle((input) => {
        const transfer = new DataTransfer();
        for (const file of input.files) transfer.items.add(file);
        input.remove();
        return transfer;
    }, picker);
    for (const type of ["dragenter", "dragover", "drop"]) await page.locator(on).dispatchEvent(type, { dataTransfer });
}

module.exports = { test, expect, expectPlaying, dropFiles };
