"use strict";

const app = window.electronAPI;
const { ui } = window.kit;

const playerView = document.getElementById("player-view");
const empty = document.getElementById("player-empty");
const problem = document.getElementById("player-problem");
const problemText = document.getElementById("problem-text");
const player = document.getElementById("player-media");
const media = document.getElementById("media");
const mediaName = document.getElementById("media-name");
const songIcon = document.getElementById("song-icon");

const shell = ui.mountShell({
    title: "Diamond Media Player",
    sections: [
        { view: "player", label: "Player", icon: "play_circle", element: playerView },
        { view: "queue", label: "Queue", icon: "queue_music", element: document.getElementById("queue-view") },
    ],
    toolbar: document.getElementById("toolbar"),
    credits: { logo: "assets/diamondmediaplayer.png" },
});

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

/** Show one part of the Player section: the drop zone, the file playing or why it can't be played. */
function showPart(part) {
    for (const each of [empty, problem, player]) each.hidden = each !== part;
}

/** Play a file main has opened, or say why there's none. What's playing carries on if there's none. */
function play(opened) {
    if (opened.problem) {
        ui.toast(opened.problem, { type: "danger" });
        return;
    }
    shell.showView("player");
    showPart(player);
    songIcon.hidden = true;
    mediaName.textContent = opened.name;
    // Without a title, the system's media panel shows the app's name in place of the file's.
    navigator.mediaSession.metadata = new MediaMetadata({ title: opened.name.replace(/\.[^.]+$/, "") });
    media.src = opened.url;
    // Refused when another file replaces this one, or it can't be played, which the error event says.
    media.play().catch(() => {});
}

media.addEventListener("loadedmetadata", () => {
    songIcon.hidden = media.videoWidth > 0;
});

// Without this, files of 5 seconds or less aren't in Windows' media controls.
const showPlaybackState = () => {
    navigator.mediaSession.playbackState = media.paused ? "paused" : "playing";
};
// Loading a file stops the last one with "emptied", not "pause".
for (const event of ["play", "pause", "emptied"]) media.addEventListener(event, showPlaybackState);

media.addEventListener("error", () => {
    problemText.textContent = `${mediaName.textContent} has no sound or picture the player can read.`;
    showPart(problem);
    // A file that fails to load still counts as playing.
    navigator.mediaSession.playbackState = "none";
});

// -- The volume, kept for the next launch -------------------------------------------

let savedVolume = null;

media.addEventListener("volumechange", () => {
    const volume = Math.round(media.volume * 100);
    if (savedVolume === null || volume === savedVolume) return;
    savedVolume = volume;
    window.kitAPI.setSettings({ volume });
});

window.kitAPI.getSettings().then(async ({ volume }) => {
    media.volume = volume / 100;
    savedVolume = volume;
    app.onOpened(play);
    for (const opened of await app.takeWaiting()) play(opened);
});
