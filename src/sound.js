"use strict";

// The one way the sound takes, for songs and videos: the element, the speed and pitch
// processor (worklet/speed-pitch.js), the volume, the speakers. It's built once and never
// rewired, as unplugging a part while it plays is heard.

/** From the element to the speakers, in milliseconds. A video's is shorter, to stay with the picture, and its lowest notes pay for it. */
const SONG_DELAY = 100;
const VIDEO_DELAY = 60;
/** How long to wait for the processor at launch, before playing without it. */
const LOAD_MS = 10_000;

/** @param {HTMLVideoElement} media */
function createSound(media) {
    const context = new AudioContext();
    const source = context.createMediaElementSource(media);
    const volume = context.createGain();
    volume.connect(context.destination);

    /** The processor's settings, once it's there. */
    let settings = null;
    let speed = 100;
    let pitch = 0;

    async function load() {
        await context.audioWorklet.addModule("worklet/speed-pitch.js");
        const processor = new AudioWorkletNode(context, "speed-pitch", { channelCount: 2, channelCountMode: "explicit", outputChannelCount: [2] });
        await new Promise((resolve, reject) => {
            // The library says so once it can run.
            processor.port.onmessage = resolve;
            processor.onprocessorerror = reject;
            setTimeout(() => reject(new Error("The processor took too long to load.")), LOAD_MS);
        });
        source.connect(processor).connect(volume);
        settings = processor.parameters;
    }

    const count = (name) => {
        if (settings) settings.get(name).value++;
    };

    function apply() {
        // Opening a file goes back to the default rate.
        media.defaultPlaybackRate = speed / 100;
        media.playbackRate = speed / 100;
        const byItself = 12 * Math.log2(speed / 100);
        // Chromium's own correction pops as the speed leaves 100%, so the processor does all of it.
        // Without the processor, it's the nearer of the two that Chromium can do.
        media.preservesPitch = settings === null && Math.abs(pitch) <= Math.abs(pitch - byItself);
        if (settings) settings.get("semitones").value = pitch - byItself;
    }

    /** The silence that's coming is the file finding its place, and not its own. */
    const jump = () => count("jumps");

    /** Forget the sound still on its way. */
    const reset = () => count("resets");

    // Stopped while nothing plays, as a running one keeps the computer awake. It stops with sound still
    // on its way, which comes out on Play, so none is lost.
    let stopping = null;
    function stop() {
        clearTimeout(stopping);
        stopping = null;
        context.suspend();
    }
    media.addEventListener("play", () => {
        clearTimeout(stopping);
        stopping = null;
        jump();
        context.resume();
    });
    media.addEventListener("pause", () => {
        if (media.ended) {
            // The last of it has still to be heard.
            count("ends");
            clearTimeout(stopping);
            stopping = setTimeout(() => {
                reset();
                stop();
            }, SONG_DELAY * 3);
            return;
        }
        jump();
        stop();
    });
    media.addEventListener("seeking", () => {
        if (!media.paused) jump();
        // Moved while paused, what's on its way is from the old place. At the end, it's the song's last sound.
        else if (stopping === null) reset();
    });
    media.addEventListener("emptied", () => {
        if (settings) settings.get("delay").value = SONG_DELAY;
        reset();
    });
    media.addEventListener("loadedmetadata", () => {
        if (settings) settings.get("delay").value = media.videoWidth > 0 ? VIDEO_DELAY : SONG_DELAY;
    });

    return {
        context,
        volume,
        /** Resolves once files can be played, with whether the pitch can be changed. */
        ready: load().catch((err) => {
            // The player still plays, and its speed still changes.
            console.error(`Couldn't load the speed and pitch processor: ${err?.message ?? err.type}`);
            source.connect(volume);
        }).then(() => {
            apply();
            if (media.paused) context.suspend();
            return settings !== null;
        }),
        jump,
        /** @param {number} level - 0 to 1. */
        setVolume(level) {
            volume.gain.value = level;
        },
        /**
         * @param {number} percent
         * @param {number} semitones - The pitch wanted, whatever the speed.
         */
        setSpeedAndPitch(percent, semitones) {
            speed = percent;
            pitch = semitones;
            apply();
        },
    };
}
