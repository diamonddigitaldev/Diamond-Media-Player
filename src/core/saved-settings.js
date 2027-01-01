"use strict";

// 1.x's settings, which it kept as flat keys at the top of config.json, where
// electron-kit keeps its own under "settings".

const { SETTINGS_DEFAULTS, SETTINGS_CHECKS } = require("../constants");

/**
 * 1.x's settings, each one the app still takes. 1.x saved some numbers as text,
 * such as the volume ("75").
 * @param {Record<string, unknown>} old - What the settings file holds beside the kit's own keys.
 */
function keepOldSettings(old) {
    const kept = {};
    for (const [key, fallback] of Object.entries(SETTINGS_DEFAULTS)) {
        let value = old[key];
        if (typeof fallback === "number" && typeof value === "string" && value.trim() !== "") value = Number(value);
        if (typeof value !== typeof fallback || Number.isNaN(value)) continue;
        if (SETTINGS_CHECKS[key] && !SETTINGS_CHECKS[key](value)) continue;
        kept[key] = value;
    }
    // Repeat was "loop", on or off.
    if (old.loop === true) kept.repeat = "one";
    return kept;
}

module.exports = { keepOldSettings };
