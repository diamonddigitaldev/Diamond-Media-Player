"use strict";

const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
    testDir: "e2e",
    // Each test has its own profile and files, so they can run side by side.
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    // A flaky test gets fixed, not retried.
    retries: 0,
    reporter: "list",
    timeout: 60_000,
});
