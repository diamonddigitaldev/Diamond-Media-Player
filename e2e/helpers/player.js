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

const APP_DIR = path.join(__dirname, "..", "..");
const QUIET = path.join(__dirname, "quiet.cjs");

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

    get settingsFile() {
        return path.join(this.profile, "config.json");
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
            env: appEnv(),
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
        const child = spawn(require("electron"), [...noSandbox, ...this.#switches(), APP_DIR, ...args], { cwd, env: appEnv(), stdio: "ignore" });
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

module.exports = { test, expect, APP_DIR };
