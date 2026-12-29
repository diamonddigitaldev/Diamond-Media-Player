"use strict";

// The settings file as 1.x left it: flat keys at the top of config.json, where
// electron-kit keeps its own under "settings".

const fs = require("fs");
const path = require("path");
const { SETTINGS_DEFAULTS, SETTINGS_CHECKS } = require("../constants");

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** What a settings file holds: an object, null with no file, or undefined for a damaged one. */
function readFile(file) {
    let text;
    try {
        text = fs.readFileSync(file, "utf8");
    } catch (err) {
        if (err.code === "ENOENT") return null;
        throw err;
    }
    try {
        const saved = JSON.parse(text);
        return isObject(saved) ? saved : undefined;
    } catch {
        return undefined;
    }
}

/**
 * 1.x's settings from its file, each one the app still takes. 1.x saved some
 * numbers as text, such as the volume ("75").
 * @param {string} file
 */
function readOldSettings(file) {
    const saved = readFile(file) ?? {};
    const kept = {};
    for (const [key, fallback] of Object.entries(SETTINGS_DEFAULTS)) {
        let value = saved[key];
        if (typeof fallback === "number" && typeof value === "string" && value.trim() !== "") value = Number(value);
        if (typeof value !== typeof fallback || Number.isNaN(value)) continue;
        if (SETTINGS_CHECKS[key] && !SETTINGS_CHECKS[key](value)) continue;
        kept[key] = value;
    }
    return kept;
}

/**
 * Put a damaged settings file aside, so the app opens with its defaults.
 * Returns the name it's kept under, or null when it wasn't damaged.
 * @param {string} file
 */
function setAsideIfDamaged(file) {
    if (readFile(file) !== undefined) return null;
    let kept = file.replace(/\.json$/, ".damaged.json");
    try {
        fs.renameSync(file, kept);
    } catch {
        // Another program can hold either file, which stops a rename but not always a copy.
        kept = file.replace(/\.json$/, `.damaged-${Date.now()}.json`);
        fs.copyFileSync(file, kept);
        fs.writeFileSync(file, "{}");
    }
    return path.basename(kept);
}

module.exports = { readOldSettings, setAsideIfDamaged };
