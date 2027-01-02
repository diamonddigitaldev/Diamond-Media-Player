"use strict";

// Full screen: the button, and hiding the controls over a video. They slide away after
// two seconds with the mouse still, on a click on the picture, or on Escape, and
// slide back when the mouse moves. A song keeps them.

const IDLE_MS = 2000;
/** How far the mouse moves before the controls come back, as the hand often moves a little after a click. */
const MOVED_PX = 10;

/**
 * @param {{ media: HTMLVideoElement, picture: HTMLElement, bar: HTMLElement, button: HTMLButtonElement, isVideo: () => boolean, inUse: () => boolean }} parts -
 *   inUse: whether a panel of the controls is open, which keeps them.
 */
function createHiding({ media, picture, bar, button, isVideo, inUse }) {
    let shell = null;
    let timer = null;
    let mouseAt = null;
    /** Where the mouse was for the click or Escape that hid them, until it moves away. */
    let hiddenAt = null;
    /** Set while a button of the mouse is down, such as on a slider held still. */
    let held = false;

    const isAway = () => bar.classList.contains("slid-away");
    const canHide = () => shell?.fullScreen === true && isVideo() && !inUse() && !picture.closest(".kit-view-hidden, [hidden]");

    function show() {
        clearTimeout(timer);
        hiddenAt = null;
        bar.classList.remove("slid-away");
        document.documentElement.classList.remove("no-cursor");
        timer = setTimeout(hideWhenIdle, IDLE_MS);
    }

    function hide() {
        if (!canHide()) return;
        clearTimeout(timer);
        if (bar.contains(document.activeElement)) document.activeElement.blur();
        bar.classList.add("slid-away");
        document.documentElement.classList.add("no-cursor");
    }

    function hideWhenIdle() {
        // Someone using the controls by keyboard keeps them. What the mouse used has let go of the focus.
        if (!media.paused && !held && !bar.contains(document.activeElement)) hide();
    }

    document.addEventListener("mousemove", ({ clientX: x, clientY: y }) => {
        // Chromium sends one of these when what's under a still mouse changes, as it does when they hide.
        if (mouseAt && mouseAt.x === x && mouseAt.y === y) return;
        mouseAt = { x, y };
        if (hiddenAt && Math.hypot(x - hiddenAt.x, y - hiddenAt.y) < MOVED_PX) return;
        show();
    });
    document.addEventListener("mouseleave", hideWhenIdle);
    document.addEventListener("pointerdown", () => { held = true; }, true);
    for (const event of ["pointerup", "pointercancel"]) {
        document.addEventListener(event, () => {
            held = false;
            if (!isAway()) show();
        }, true);
    }

    for (const event of ["play", "pause"]) media.addEventListener(event, show);

    // What counts is how they were when the button went down: moving during the click,
    // or tapping a touchscreen, shows them before "click" arrives.
    let hiddenOnPress = false;
    picture.addEventListener("pointerdown", () => { hiddenOnPress = isAway(); }, true);
    picture.addEventListener("click", ({ clientX: x, clientY: y }) => {
        if (!canHide()) return;
        if (hiddenOnPress) {
            show();
            return;
        }
        hide();
        hiddenAt = { x, y };
    });

    window.kit.keys.onKey((event) => {
        if (event.key === "Tab") show();
        if (event.key !== "Escape" || event.repeat || isAway() || !canHide()) return;
        // The kit leaves full screen on an Escape the app hasn't used, so the next one does.
        event.preventDefault();
        hide();
        hiddenAt = mouseAt;
    });

    return {
        show,
        /** Follow the frame, which the kit hands over once it's built. */
        follow(frame) {
            shell = frame;
        },
        /** The window has gone full screen, or left it. */
        changed(on) {
            button.firstElementChild.textContent = on ? "fullscreen_exit" : "fullscreen";
            button.title = on ? "Leave full screen" : "Full screen";
            button.setAttribute("aria-label", button.title);
            show();
        },
    };
}
