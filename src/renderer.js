"use strict";

/* global createSound, createControls, createHiding, createSpeedPanel */

const app = window.electronAPI;
const { ui } = window.kit;

const empty = document.getElementById("player-empty");
const problem = document.getElementById("player-problem");
const problemText = document.getElementById("problem-text");
const picture = document.getElementById("picture");
const media = document.getElementById("media");
const songIcon = document.getElementById("song-icon");
const controlsBar = document.getElementById("controls");
const fullScreenButton = document.getElementById("full-screen");

/** What main said about the file showing, or null before the first. */
let file = null;
const isVideo = () => media.videoWidth > 0;

/** Play the next song or video in the folder (1), or the one before (-1). 0 only looks for them. */
async function step(by) {
    const neighbours = await app.step(by);
    if (neighbours) controls.setNeighbours(neighbours);
}

const sound = createSound(media);
const controls = createControls(media, sound, { step });
const hiding = createHiding({ media, picture, bar: controlsBar, button: fullScreenButton, isVideo, inUse: () => speedPanel.open });
// After what hides the controls, and before the frame, so Escape closes the panel and does nothing else.
const speedPanel = createSpeedPanel({ setSpeedAndPitch: sound.setSpeedAndPitch, onClose: hiding.show });

const shell = ui.mountShell({
    title: "Diamond Media Player",
    sections: [
        { view: "player", label: "Player", icon: "play_circle", element: document.getElementById("player-view"), edgeToEdge: true },
        { view: "queue", label: "Queue", icon: "queue_music", element: document.getElementById("queue-view") },
    ],
    toolbar: document.getElementById("toolbar"),
    dock: controlsBar,
    credits: { logo: "assets/diamondmediaplayer.png" },
    onFullScreenChange: (on) => {
        // Full screen is for what's playing, whichever section it's asked for from.
        if (on && file) shell.showView("player");
        hiding.changed(on);
    },
});
hiding.follow(shell);
fullScreenButton.addEventListener("click", () => shell.setFullScreen(!shell.fullScreen));

// -- Opening a file ---------------------------------------------------------------

// A file can be dropped anywhere in the window, whichever section is showing.
const { zone } = ui.dropZone(document.body, {
    icon: "play_circle",
    label: "Drag & Drop a File Here",
    browseLabel: "Select File",
    onBrowse: () => app.browse(),
    onPaths: (files) => app.openDropped(files),
});
empty.append(zone);
document.getElementById("open-file").addEventListener("click", () => app.browse());

/** Show one part of the Player section: the drop zone, the picture or why the file can't be played. */
function showPart(part) {
    for (const each of [empty, problem, picture]) each.hidden = each !== part;
}

/** Play a file main has opened, or say why there's none. What's playing carries on if there's none. */
function open(opened) {
    if (opened.problem) {
        ui.toast(opened.problem, { type: "danger" });
        return;
    }
    file = opened;
    shell.showView("player");
    showPart(picture);
    controls.load(opened);
}

media.addEventListener("loadedmetadata", () => {
    const video = isVideo();
    songIcon.hidden = video;
    picture.classList.toggle("song", !video);
    if (video) controls.setAbout([file.kind, `${media.videoWidth} × ${media.videoHeight}`].filter(Boolean).join(" · "));
    // A video may have hidden them from a song. And while one loads, they can't hide yet.
    hiding.show();
});

media.addEventListener("error", () => {
    problemText.textContent = `${file.name} has no sound or picture the player can read.`;
    controls.fail();
    hiding.show();
    showPart(problem);
});

// A file may have been added to the folder, such as one still downloading when this one opened.
window.addEventListener("focus", () => step(0));
media.addEventListener("ended", () => step(0));

document.getElementById("play-next").addEventListener("click", () => step(1));
document.getElementById("show-in-folder").addEventListener("click", () => app.showInFolder());

// -- Starting --------------------------------------------------------------------------

Promise.all([window.kitAPI.getSettings(), sound.ready]).then(async ([{ volume, repeat, tempo, pitch, linked }, canShift]) => {
    controls.setSavedVolume(volume);
    controls.setRepeat(repeat);
    speedPanel.setSaved({ tempo, pitch, linked }, canShift);
    app.onOpened(open);
    for (const opened of await app.takeWaiting()) open(opened);
});
