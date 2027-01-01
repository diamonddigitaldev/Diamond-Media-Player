"use strict";

// The songs and videos in a file's folder, which Next and Previous go through.

const fs = require("fs/promises");
const path = require("path");

const { AUDIO_EXTENSIONS, VIDEO_EXTENSIONS } = require("../constants");

const isMedia = (named) => [...AUDIO_EXTENSIONS, ...VIDEO_EXTENSIONS].includes(path.extname(named).slice(1).toLowerCase());

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** By name, with 2 before 10. Names alike but for their capitals or accents still have one order. */
const byName = (a, b) => collator.compare(a, b) || (a < b ? -1 : Number(a > b));

/** The names of a folder's files, or none for a folder that can't be read. */
async function namesIn(folder) {
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    return entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name);
}

/**
 * The songs and videos on each side of a file, nearest first. The file itself
 * can be of another kind, or have gone since it was opened.
 * @param {string[]} names - The names in its folder.
 * @param {string} name
 */
function around(names, name) {
    const media = names.filter(isMedia).sort(byName);
    return {
        before: media.filter((other) => byName(other, name) < 0).reverse(),
        after: media.filter((other) => byName(other, name) > 0),
    };
}

module.exports = { isMedia, namesIn, around };
