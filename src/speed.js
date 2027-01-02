"use strict";

// The speed and pitch panel, which opens above its button.

const SPEED = { min: 50, max: 150, normal: 100 };
const PITCH = { min: -12, max: 12, normal: 0 };
const within = ({ min, max }, n) => Math.max(min, Math.min(max, n));

/** Both as on a record: twice the speed is an octave, 12 semitones, higher. */
const pitchAt = (speed) => within(PITCH, 12 * Math.log2(speed / 100));
const speedAt = (pitch) => within(SPEED, 100 * 2 ** (pitch / 12));

/** One decimal, and never "-0.0". */
const oneDecimal = (n) => (Math.round(n * 10) / 10 || 0).toFixed(1);

/** @param {{ setSpeedAndPitch: (speed: number, pitch: number) => void, onClose: () => void }} actions */
function createSpeedPanel({ setSpeedAndPitch, onClose }) {
    const $ = (id) => document.getElementById(id);
    const button = $("speed");
    const panel = $("speed-panel");
    const speedSlider = $("speed-slider");
    const pitchSlider = $("pitch-slider");
    const reset = $("speed-reset");

    let speed = SPEED.normal;
    let pitch = PITCH.normal;
    let linked = false;

    const numbers = [
        { field: $("speed-number"), text: () => `${Math.round(speed)}%`, set: (n) => setSpeed(within(SPEED, n)) },
        { field: $("pitch-number"), text: () => oneDecimal(pitch), set: (n) => setPitch(within(PITCH, n)) },
    ];

    function show() {
        speedSlider.value = speed;
        speedSlider.setAttribute("aria-valuetext", `${Math.round(speed)}%`);
        pitchSlider.value = pitch;
        pitchSlider.setAttribute("aria-valuetext", `${oneDecimal(pitch)} semitones`);
        for (const { field, text } of numbers) field.value = text();
        const changed = speed !== SPEED.normal || pitch !== PITCH.normal;
        button.classList.toggle("on", changed);
        reset.disabled = !changed;
        setSpeedAndPitch(speed, pitch);
    }

    function keep() {
        show();
        window.kitAPI.setSettings({ tempo: speed, pitch });
    }

    function setSpeed(percent) {
        speed = percent;
        if (linked) pitch = pitchAt(speed);
        keep();
    }

    function setPitch(semitones) {
        pitch = semitones;
        if (linked) speed = speedAt(pitch);
        keep();
    }

    speedSlider.addEventListener("input", () => setSpeed(speedSlider.valueAsNumber));
    pitchSlider.addEventListener("input", () => setPitch(pitchSlider.valueAsNumber));

    const link = window.kit.ui.switchField({
        id: "pitch-follows-speed",
        label: "Pitch follows speed",
        help: { on: "Faster sounds higher, as on a record.", off: "Speed changes and the pitch stays." },
        onChange: (on) => {
            linked = on;
            window.kitAPI.setSettings({ linked });
        },
    });
    reset.before(link.element);

    reset.addEventListener("click", () => {
        // Greyed out, it would drop the focus.
        if (document.activeElement === reset) speedSlider.focus();
        speed = SPEED.normal;
        pitch = PITCH.normal;
        keep();
    });

    for (const { field, text, set } of numbers) {
        const apply = () => {
            // What's shown is rounded, so only a number that was typed is taken.
            if (field.value === text()) return;
            const typed = parseFloat(field.value.replace(",", "."));
            if (Number.isFinite(typed)) set(typed);
            else field.value = text();
        };
        field.addEventListener("focus", () => field.select());
        field.addEventListener("blur", apply);
        field.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                apply();
                field.select();
            } else if (event.key === "Escape") {
                event.preventDefault();
                if (field.value === text()) close();
                else {
                    field.value = text();
                    field.select();
                }
            }
        });
    }

    // -- Opening and closing ----------------------------------------------------------

    function close() {
        if (panel.hidden) return;
        if (panel.contains(document.activeElement)) button.focus();
        panel.hidden = true;
        button.setAttribute("aria-expanded", "false");
        onClose();
    }

    button.addEventListener("click", ({ detail }) => {
        if (!panel.hidden) {
            close();
            return;
        }
        panel.hidden = false;
        button.setAttribute("aria-expanded", "true");
        // Opened with the mouse, the keyboard stays the player's.
        if (detail === 0) speedSlider.focus();
    });
    // A slider dragged and let go outside the panel is a click outside it, which mustn't close it.
    let pressed = null;
    document.addEventListener("pointerdown", ({ target }) => { pressed = target; }, true);
    document.addEventListener("click", ({ target, detail }) => {
        const from = detail > 0 ? pressed : target;
        if (!panel.contains(from) && !button.contains(from)) close();
    });
    window.kit.keys.onKey((event) => {
        if (event.key !== "Escape" || panel.hidden) return;
        // So that it doesn't leave full screen too.
        event.preventDefault();
        close();
    });

    return {
        get open() {
            return !panel.hidden;
        },
        /**
         * Set what was kept from the last launch.
         * @param {{ tempo: number, pitch: number, linked: boolean }} saved
         * @param {boolean} canShift - Whether the pitch can be changed apart from the speed.
         */
        setSaved(saved, canShift) {
            pitchSlider.disabled = !canShift;
            numbers[1].field.disabled = !canShift;
            speed = saved.tempo;
            pitch = saved.pitch;
            linked = saved.linked;
            link.set(linked);
            show();
        },
    };
}
