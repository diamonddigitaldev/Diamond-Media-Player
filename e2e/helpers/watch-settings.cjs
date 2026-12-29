"use strict";

// Loaded into a launch before the app's own code: by quiet.cjs into the first,
// and through NODE_OPTIONS into a second. Notes each use of the settings file, or
// of one beside it with a name starting the same, so a test can tell a launch
// that never touched it from one that read it.

const fs = require("fs");
const { syncBuiltinESMExports } = require("module");

const { DMP_TEST_SETTINGS: settings, DMP_TEST_USES: uses } = process.env;
const note = fs.appendFileSync.bind(fs, uses);

function watch(from) {
    for (const [name, original] of Object.entries(from)) {
        if (typeof original !== "function" || !/^[a-z]/.test(name)) continue;
        const watched = function (...args) {
            if (args.slice(0, 2).some((arg) => typeof arg === "string" && arg.startsWith(settings))) note(`${name}\n`);
            return original.apply(this, args);
        };
        from[name] = Object.defineProperties(watched, Object.getOwnPropertyDescriptors(original));
    }
}

// Electron starts its other processes from this one, with the same environment.
if (process.type === "browser") {
    note("started\n");
    watch(fs);
    watch(fs.promises);
    syncBuiltinESMExports();
}
