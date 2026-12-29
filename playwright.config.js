"use strict";

const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
    testDir: "e2e",
    // Makes the files the tests play.
    globalSetup: "./e2e/helpers/media.js",
    // Each test has its own profile and files, so they can run side by side.
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    // A flaky test gets fixed, not retried.
    retries: 0,
    reporter: "list",
    timeout: 60_000,
    use: { trace: process.env.CI ? "retain-on-failure" : "off" },
});
