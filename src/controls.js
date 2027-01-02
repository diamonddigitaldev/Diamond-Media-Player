"use strict";

// The player's controls: the bar under every section, the keyboard, and the
// system's media controls, which media keys and headphones use.

const SEEK_SECONDS = 10;
const VOLUME_STEP = 5;
/** The volume Unmute gives when the app opened at 0%. */
const QUIET = 50;
/** The least time between moves while the position slider is dragged, so each place is heard before the next. */
const DRAG_MS = 120;

/**
 * @param {HTMLMediaElement} media
 * @param {{ jump: () => void, setVolume: (level: number) => void }} sound - What sound.js made of it.
 * @param {{ step: (by: number) => void }} actions - step: play the next file (1) or the one before (-1).
 */
function createControls(media, sound, { step }) {
    const { format, keys } = window.kit;
    const $ = (id) => document.getElementById(id);
    const bar = $("controls");
    const position = $("position");
    const volumeSlider = $("volume");
    const session = navigator.mediaSession;

    /** Change a button's icon, and the name it's read out and hovered with. */
    function setButton(button, glyph, label) {
        button.firstElementChild.textContent = glyph;
        button.title = label;
        button.setAttribute("aria-label", label);
    }

    // -- Playing --------------------------------------------------------------------

    /** Whether there's a file that plays. */
    let ready = false;
    /** Set while a file that has ended goes back to its start. */
    let rewinding = false;

    // Windows' media controls go off and on again when one file replaces another, and Windows can miss them
    // coming back. They stay on while something plays, so this does, from one file to the next. Kept paused
    // with the file, it's also what's left there when one ends. Chromium leaves out sounds of 5 seconds or less.
    const silence = new Audio("assets/silence.wav");
    silence.loop = true;

    /** Set when a file ends, until a key is pressed afresh: a right arrow held down doesn't go on from the start. */
    let endedOnKey = false;
    /** Set when a file that was playing has reached its end, until it goes back to its start or is moved from there. */
    let resume = false;

    function play() {
        // Refused when another file replaces this one, or it can't be played, which the error event says.
        return media.play().catch(() => {});
    }

    function pause() {
        // Said first, as the silence can come before the event does.
        if (!media.paused) sound.jump();
        media.pause();
    }

    function togglePlay() {
        // Without this, an empty player counts as playing.
        if (!ready) return;
        if (media.paused) play();
        else pause();
    }

    // What's shown follows the element's events, whatever played or paused it.
    function showPlaying() {
        setButton($("play"), media.paused ? "play_arrow" : "pause", media.paused ? "Play" : "Pause");
        // Without this, files of 5 seconds or less aren't in Windows' media controls.
        session.playbackState = media.paused ? "paused" : "playing";
    }
    // Loading a file stops the last one with "emptied", not "pause".
    for (const event of ["play", "pause", "emptied"]) media.addEventListener(event, showPlaying);

    media.addEventListener("play", () => silence.play().catch(() => {}));
    // After the file's own pause, as the last one paused is the one Windows keeps.
    media.addEventListener("pause", () => silence.pause());

    media.addEventListener("ended", () => {
        // Ending paused it. Only what was playing gets this. A late one can come while it goes back to its start.
        if (!rewinding) resume = true;
        settle();
    });

    // -- Moving through the file --------------------------------------------------------

    /** Set while the position slider is held, when it leads and the file follows. */
    let seeking = false;
    /** Where the last move to the end went, as an MP3's length can turn out longer once it's there. */
    let endSentTo = Infinity;

    /** Go to a time. Does nothing in a file that isn't loaded or can't be played. */
    function seekTo(seconds) {
        if (media.readyState === 0) return;
        const toEnd = seconds >= media.duration;
        endSentTo = toEnd ? media.duration : Infinity;
        if (toEnd) endedOnKey = true;
        if (!media.paused) sound.jump();
        media.currentTime = Math.max(0, Number.isFinite(media.duration) ? Math.min(media.duration, seconds) : seconds);
        showTime();
    }

    /** Tell the system's media controls how far the file is, or they show the silent sound's time. */
    function sharePosition() {
        const duration = media.duration || 0;
        // At another speed, its time moves at that speed.
        session.setPositionState({ duration, position: Math.min(media.currentTime, duration), playbackRate: media.playbackRate });
    }
    for (const event of ["playing", "pause", "seeked", "ratechange", "durationchange", "emptied"]) media.addEventListener(event, sharePosition);

    function showTime() {
        const length = Number.isFinite(media.duration) ? Math.floor(media.duration) : 0;
        const now = Math.floor(media.currentTime);
        const shown = format.formatDuration(now);
        $("time-now").textContent = shown;
        $("time-left").textContent = `-${format.formatDuration(Math.max(0, length - now))}`;
        position.disabled = !(media.duration > 0 && Number.isFinite(media.duration));
        position.max = position.disabled ? 0 : media.duration;
        if (!seeking) position.value = media.currentTime;
        const text = `${shown} of ${format.formatDuration(length)}`;
        if (position.getAttribute("aria-valuetext") !== text) position.setAttribute("aria-valuetext", text);
    }
    for (const event of ["timeupdate", "durationchange", "seeked", "emptied"]) media.addEventListener(event, showTime);

    /** Set for a while after each move of a drag, while the next one waits. */
    let dragTimer = null;
    /** Where the slider has been dragged to since, or null. */
    let draggedTo = null;

    function drag(seconds) {
        // Paused, there's no sound to leave gaps in.
        if (!seeking || media.paused) seekTo(seconds);
        else if (dragTimer !== null) draggedTo = seconds;
        else {
            seekTo(seconds);
            dragTimer = setTimeout(dragOn, DRAG_MS);
        }
    }

    function dragOn() {
        dragTimer = null;
        if (draggedTo === null) return;
        if (media.seeking) {
            dragTimer = setTimeout(dragOn, DRAG_MS);
            return;
        }
        const seconds = draggedTo;
        draggedTo = null;
        drag(seconds);
    }

    /** Let go, or the file has gone: nothing waits any more. */
    function endDrag() {
        clearTimeout(dragTimer);
        dragTimer = null;
        draggedTo = null;
    }
    media.addEventListener("emptied", endDrag);

    /** The mouse or finger holding the slider, as another finger can tap elsewhere. */
    let holder = null;
    position.addEventListener("pointerdown", ({ button, pointerId }) => {
        if (button !== 0 || seeking) return;
        seeking = true;
        holder = pointerId;
    });
    for (const event of ["pointerup", "pointercancel"]) {
        document.addEventListener(event, ({ pointerId }) => {
            if (!seeking || pointerId !== holder) return;
            if (draggedTo !== null) seekTo(draggedTo);
            endDrag();
            seeking = false;
            settle();
            showTime();
        });
    }
    position.addEventListener("input", () => drag(position.valueAsNumber));

    /**
     * At the end, go back to the start, unless the slider is held there. Moved back from the end, carry on.
     * On a slow computer "ended" can come after the move, and until the move is done it still counts as ended.
     */
    function settle() {
        // One with nothing in it is always at its end.
        if (media.seeking || media.duration === 0) return;
        // Not "ended", which a paused file never is.
        if (media.currentTime >= Math.min(media.duration, endSentTo)) {
            if (seeking) return;
            endedOnKey = true;
            endSentTo = Infinity;
            // On Repeat, Chromium plays it again by itself.
            if (media.loop && !media.paused) return;
            resume = false;
            rewinding = true;
            // One moved to its end may not have stopped yet.
            media.pause();
            media.currentTime = 0;
        } else if (resume) {
            resume = false;
            play();
        }
    }
    media.addEventListener("seeked", () => {
        // One from the move to the end can come once it's on its way back.
        if (!media.seeking) rewinding = false;
        settle();
    });

    // -- Volume --------------------------------------------------------------------------

    /** In whole percentages, as steps of a twentieth of 1 add up to a little more or less than 0. */
    let volume = 100;
    let muted = false;
    /** What Unmute goes back to from 0%. */
    let lastHeard = QUIET;
    const heard = () => (muted ? 0 : volume);

    function showVolume() {
        const percent = heard();
        sound.setVolume(percent / 100);
        volumeSlider.value = percent;
        volumeSlider.title = `${percent}%`;
        volumeSlider.setAttribute("aria-valuetext", `${percent}%`);
        setButton($("mute"), percent > 50 ? "volume_up" : percent > 0 ? "volume_down" : "volume_off", percent > 0 ? "Mute" : "Unmute");
    }

    /** Change the volume, and keep it for the next launch. */
    function setVolume(percent) {
        muted = false;
        volume = Math.max(0, Math.min(100, Math.round(percent)));
        showVolume();
        window.kitAPI.setSettings({ volume });
    }

    // Kept apart from the volume, so the next launch has the volume and not the mute.
    function toggleMute() {
        if (heard() > 0) {
            muted = true;
            showVolume();
        } else setVolume(volume || lastHeard);
    }

    volumeSlider.addEventListener("input", () => setVolume(volumeSlider.valueAsNumber));
    // Once it's let go: the way down to 0% isn't a volume to go back to.
    volumeSlider.addEventListener("change", () => { lastHeard = volume || lastHeard; });

    // -- Repeat -----------------------------------------------------------------------------

    /** Each mode's icon and words, in the order the button steps through them. */
    const REPEAT_MODES = {
        off: { icon: "repeat", label: "Repeat: Off" },
        one: { icon: "repeat_one", label: "Repeat: One file" },
    };
    let repeat = "off";

    function setRepeat(mode) {
        repeat = mode;
        media.loop = mode === "one";
        const button = $("repeat");
        button.classList.toggle("on", mode !== "off");
        button.firstElementChild.textContent = REPEAT_MODES[mode].icon;
        button.title = REPEAT_MODES[mode].label;
        button.setAttribute("aria-label", button.title);
    }

    // -- The buttons ------------------------------------------------------------------------

    $("play").addEventListener("click", togglePlay);
    $("previous").addEventListener("click", () => step(-1));
    $("next").addEventListener("click", () => step(1));
    $("mute").addEventListener("click", toggleMute);
    $("repeat").addEventListener("click", () => {
        const modes = Object.keys(REPEAT_MODES);
        setRepeat(modes[(modes.indexOf(repeat) + 1) % modes.length]);
        window.kitAPI.setSettings({ repeat });
    });

    // Left to itself, Chromium would play, pause and move the silent sound too.
    const ACTIONS = {
        play: () => { if (media.paused) togglePlay(); },
        pause,
        stop: pause,
        seekto: ({ seekTime }) => seekTo(seekTime),
        seekbackward: ({ seekOffset }) => seekTo(media.currentTime - (seekOffset || SEEK_SECONDS)),
        seekforward: ({ seekOffset }) => seekTo(media.currentTime + (seekOffset || SEEK_SECONDS)),
    };
    for (const [action, handler] of Object.entries(ACTIONS)) session.setActionHandler(action, handler);

    /** Say whether there's a file each way, here and in the system's media controls. */
    function setNeighbours({ previous, next }) {
        $("previous").disabled = !previous;
        $("next").disabled = !next;
        $("play-next").disabled = !next;
        session.setActionHandler("previoustrack", previous ? () => step(-1) : null);
        session.setActionHandler("nexttrack", next ? () => step(1) : null);
    }

    // What's used with the mouse lets go of the keyboard, so Space plays or pauses afterwards.
    // What's reached with Tab keeps it.
    for (const event of ["mouseup", "click"]) {
        document.addEventListener(event, ({ detail }) => {
            const active = document.activeElement;
            // A number being typed is the exception.
            if (detail > 0 && !active?.matches("[type=text]") && active?.closest("#controls, #toolbar, #player-view, .nav-rail")) active.blur();
        });
    }

    // -- The keyboard --------------------------------------------------------------------------

    /** What Space or the arrow keys already work on, when it has the focus. A slider has no use for Space. */
    const PRESSED_BY_SPACE = "button, a[href], select, input:not([type=range]), [role=tab], [role=button]";

    keys.onKey((event) => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        const { target } = event;
        if (event.code === "Space") {
            if (target.closest(PRESSED_BY_SPACE)) return;
            event.preventDefault();
            // Held down, it's one press.
            if (!event.repeat) togglePlay();
            return;
        }
        // Held down on the slider, these would go back to the end each time.
        if (target === position && ["End", "PageUp"].includes(event.code)) {
            if (!event.repeat) endedOnKey = false;
            else if (endedOnKey) event.preventDefault();
            return;
        }
        const by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[event.code];
        if (!by || target === volumeSlider || target.closest("#speed-panel")) return;
        const onPosition = target === position;
        // The other sections have lists and tabs of their own to move through.
        if (!onPosition && document.querySelector(".app-shell").dataset.view !== "player") return;
        event.preventDefault();
        if (!event.repeat) endedOnKey = false;
        if (onPosition || event.code === "ArrowLeft" || event.code === "ArrowRight") {
            if (!endedOnKey) seekTo(media.currentTime + by * SEEK_SECONDS);
        }
        else if (!muted || by > 0) {
            setVolume(volume + by * VOLUME_STEP);
            lastHeard = volume || lastHeard;
        }
    });

    showTime();
    showVolume();

    return {
        setNeighbours,
        setRepeat,
        /** Set the volume kept from the last launch. */
        setSavedVolume(percent) {
            volume = percent;
            lastHeard = volume || lastHeard;
            showVolume();
        },
        /** Show a file's name and kind, and play it. */
        load({ name, url, kind, previous, next }) {
            rewinding = false;
            seeking = false;
            resume = false;
            endSentTo = Infinity;
            ready = true;
            bar.hidden = false;
            $("media-name").textContent = name;
            $("media-name").title = name;
            $("media-about").textContent = kind;
            $("play").disabled = false;
            setNeighbours({ previous, next });
            // Without a title, the system's media panel shows the app's name in place of the file's.
            session.metadata = new MediaMetadata({ title: name.replace(/\.[^.]+$/, "") });
            media.src = url;
            play();
        },
        /** Add what's known once the file has loaded, such as a video's size. */
        setAbout(text) {
            $("media-about").textContent = text;
        },
        /** The file can't be played. */
        fail() {
            ready = false;
            // One that fails partway isn't paused by it, and the system's media controls would show it as playing.
            media.pause();
            $("play").disabled = true;
            $("media-about").textContent = "Can't be played";
        },
    };
}
