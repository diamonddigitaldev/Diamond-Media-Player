"use strict";

const path = require("path");
const { APP_NAME } = require("./constants");

const kit = require("@diamonddigitaldev/electron-kit/main").start({
    appId: "com.diamonddigitaldev.diamondmediaplayer",
    // package.json's name also names the settings folder, so it stays as it was in 1.x.
    name: APP_NAME,
    log: "file",
    updates: {},
    credits: {
        lines: [
            ["Created and maintained by ", { text: "Diamond Digital Development", href: "https://diamonddigital.dev" }, "."],
            ["Logo designed by ", { text: "TheFuturisticIdiot", href: "https://github.com/TheFuturisticIdiot" }, "."],
            "This software is licensed under the Apache 2.0 license.",
        ],
        donate: "https://buymeacoff.ee/willtda",
    },
});

kit.ready.then(() => {
    kit.windows.createMain({
        page: path.join(__dirname, "index.html"),
        size: { width: 1160, height: 760 },
        min: { width: 880, height: 600 },
        title: APP_NAME,
        icon: path.join(__dirname, "assets", "diamondmediaplayer"),
        webPreferences: { preload: path.join(__dirname, "preload.js") },
    });
});
