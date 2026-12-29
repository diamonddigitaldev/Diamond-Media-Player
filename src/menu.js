"use strict";

// The app's own items, which the kit puts first in its menu. Kept apart from
// main.js so the tests can check them without Electron.

/** @param {{ openFile: () => void }} actions */
const menuItems = ({ openFile }) => [
    { label: "Open File", accelerator: "CmdOrCtrl+O", click: openFile },
];

module.exports = { menuItems };
