"use strict";

// What the main process and the page share. The sandboxed preload can't require
// this file, so it has its own copy of the channels, and test/preload.test.js
// checks the two match.

const APP_NAME = "Diamond Media Player";

const IPC = {
    // Page to main: the page can take files now. Answers with the opening that was waiting, or null.
    MEDIA_TAKE_WAITING: "media:take-waiting",
    // Page to main: show the Open dialog.
    MEDIA_BROWSE: "media:browse",
    // Page to main: open the first of some dropped files, string[].
    MEDIA_OPEN_DROPPED: "media:open-dropped",
    // Main to page: { name, url } to play, or { problem } to show.
    MEDIA_OPENED: "media:opened",
};

const AUDIO_EXTENSIONS = ["mp3", "aac", "m4a", "ogg", "opus", "wav"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mkv", "ogv"];

/** 1.x's settings, under the names it gave them. */
const SETTINGS_DEFAULTS = {
    volume: 100,
    tempo: 100,
    pitch: 0,
    linked: true,
    loop: false,
    visualiserFftSize: 1024,
    eqStaysPaused: false,
    lastOpenedDirectory: "",
};

const between = (min, max) => (n) => n >= min && n <= max;

/** The values each setting takes, where its kind alone doesn't say. */
const SETTINGS_CHECKS = {
    volume: (n) => Number.isInteger(n) && between(0, 100)(n),
    tempo: between(50, 150),
    pitch: between(-12, 12),
    visualiserFftSize: (n) => [256, 512, 1024, 2048, 4096].includes(n),
};

module.exports = { APP_NAME, IPC, AUDIO_EXTENSIONS, VIDEO_EXTENSIONS, SETTINGS_DEFAULTS, SETTINGS_CHECKS };
