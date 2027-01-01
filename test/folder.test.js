"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { around } = require("../src/core/folder");

test("a folder's songs and videos are in order of name, with 2 before 10", () => {
    const names = ["10 b.mp3", "cover.jpg", "2 a.MP3", "1 c.mp4", "notes.txt", "Film.mkv"];
    assert.deepEqual(around(names, "2 a.MP3"), { before: ["1 c.mp4"], after: ["10 b.mp3", "Film.mkv"] });
    assert.deepEqual(around(names, "Film.mkv"), { before: ["10 b.mp3", "2 a.MP3", "1 c.mp4"], after: [] });
});

test("a file of another kind, or one that has gone, has neighbours too", () => {
    assert.deepEqual(around(["1.mp3", "3.mp3", "2.flac"], "2.flac"), { before: ["1.mp3"], after: ["3.mp3"] });
    assert.deepEqual(around(["1.mp3", "3.mp3"], "2.mp3"), { before: ["1.mp3"], after: ["3.mp3"] });
});

test("names alike but for their capitals are each other's neighbours once", () => {
    assert.deepEqual(around(["a.mp3", "A.mp3"], "A.mp3"), { before: [], after: ["a.mp3"] });
    assert.deepEqual(around(["a.mp3", "A.mp3"], "a.mp3"), { before: ["A.mp3"], after: [] });
});
