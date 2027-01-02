"use strict";

// What the main process and the page share. The sandboxed preload can't require
// this file, so it has its own copy of the channels, and test/preload.test.js
// checks the two match.

const APP_NAME = "Diamond Media Player";

const IPC = {
    // Page to main: the page can take files now. Answers with a list of what was waiting.
    MEDIA_TAKE_WAITING: "media:take-waiting",
    // Page to main: show the Open dialog.
    MEDIA_BROWSE: "media:browse",
    // Page to main: open one of some dropped files, string[].
    MEDIA_OPEN_DROPPED: "media:open-dropped",
    // Page to main: play the song or video after this one in its folder (1), or before it (-1). 0 only looks.
    // Answers { previous, next }, whether there's one each way, if there was none to play. Otherwise null.
    MEDIA_STEP: "media:step",
    // Page to main: show the file last opened in its folder.
    MEDIA_SHOW_IN_FOLDER: "media:show-in-folder",
    // Main to page: { name, url, kind, previous, next } to play, or { problem } to show.
    MEDIA_OPENED: "media:opened",
};

const AUDIO_EXTENSIONS = ["mp3", "aac", "m4a", "ogg", "opus", "wav"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mkv", "ogv"];

/** How a kind of file is written, where capitals alone aren't right. */
const KIND_NAMES = { ogg: "Ogg", opus: "Opus", webm: "WebM" };

/** 1.x's settings, under the names it gave them. */
const SETTINGS_DEFAULTS = {
    volume: 100,
    tempo: 100,
    pitch: 0,
    // 1.x's was true. Anyone who changed it there keeps what they chose.
    linked: false,
    // A name, not on or off, so there can be more modes.
    repeat: "off",
    visualiserFftSize: 1024,
    eqStaysPaused: false,
    lastOpenedDirectory: "",
};

/** What Repeat does, in the order its button steps through them. */
const REPEAT_MODES = ["off", "one"];

const between = (min, max) => (n) => n >= min && n <= max;

/** The values each setting takes, where its kind alone doesn't say. */
const SETTINGS_CHECKS = {
    volume: (n) => Number.isInteger(n) && between(0, 100)(n),
    tempo: between(50, 150),
    pitch: between(-12, 12),
    repeat: (mode) => REPEAT_MODES.includes(mode),
    visualiserFftSize: (n) => [256, 512, 1024, 2048, 4096].includes(n),
};

module.exports = { APP_NAME, IPC, AUDIO_EXTENSIONS, VIDEO_EXTENSIONS, KIND_NAMES, SETTINGS_DEFAULTS, SETTINGS_CHECKS };
