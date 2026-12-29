"use strict";

// What the main process and the page share: the app's own IPC channels. The
// sandboxed preload can't require this file, so it has its own copy, and
// test/preload.test.js checks the two match.

const APP_NAME = "Diamond Media Player";

const IPC = {};

module.exports = { APP_NAME, IPC };
