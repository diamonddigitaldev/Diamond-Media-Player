"use strict";

// The app's own items, which the kit puts first in its menu. Kept apart from
// main.js so the tests can check them without Electron.

/** @param {{ openFile: () => void, fullScreen: () => void }} actions */
const menuItems = ({ openFile, fullScreen }) => [
    { label: "Open File", accelerator: "CmdOrCtrl+O", click: openFile },
    { label: "Full Screen", accelerator: "F11", click: fullScreen },
];

module.exports = { menuItems };
