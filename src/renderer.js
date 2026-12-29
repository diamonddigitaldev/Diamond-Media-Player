"use strict";

window.kit.ui.mountShell({
    title: "Diamond Media Player",
    sections: [
        { view: "player", label: "Player", icon: "play_circle", element: document.getElementById("player-view") },
        { view: "queue", label: "Queue", icon: "queue_music", element: document.getElementById("queue-view") },
    ],
    credits: { logo: "assets/diamondmediaplayer.png" },
});
