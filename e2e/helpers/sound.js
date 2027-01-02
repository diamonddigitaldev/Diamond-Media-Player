"use strict";

// Records the sound on its way to the speakers, after all the app does to it, and measures it.

const path = require("path");
const { pathToFileURL } = require("url");

const RECORDER = pathToFileURL(path.join(__dirname, "recorder.js")).href;

/* global sound */

/** Start recording. Returns a function that stops, and resolves with what was heard. */
async function record(page) {
    await page.evaluate(async (url) => {
        if (!window.recorder) {
            await sound.context.audioWorklet.addModule(url);
            window.recorder = new AudioWorkletNode(sound.context, "test-recorder", { channelCount: 1, channelCountMode: "explicit" });
            sound.volume.connect(window.recorder).connect(sound.context.destination);
        }
        window.recorder.port.postMessage("start");
    }, RECORDER);
    return () => page.evaluate(async () => {
        const blocks = await new Promise((resolve) => {
            window.recorder.port.onmessage = ({ data }) => resolve(data);
            window.recorder.port.postMessage("stop");
        });
        const rate = sound.context.sampleRate;
        const samples = blocks.flatMap((block) => [...block]);

        // How loud it is, a millisecond at a time, over 5 milliseconds.
        const step = Math.round(rate / 1000);
        const levels = [];
        for (let at = 0; at + step * 5 <= samples.length; at += step) {
            let sum = 0;
            for (let i = at; i < at + step * 5; i++) sum += samples[i] ** 2;
            levels.push(Math.sqrt(sum / (step * 5)));
        }
        const usual = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 2)] ?? 0;
        let gap = 0;
        let quiet = 0;
        for (const level of levels) {
            quiet = level < usual * 0.1 ? quiet + 1 : 0;
            gap = Math.max(gap, quiet);
        }

        let pop = 0;
        for (let i = 1; i < samples.length; i++) {
            pop = Math.max(pop, Math.abs(samples[i] - samples[i - 1]));
        }
        // The loudest first, each leaving out the 55 milliseconds around it, which are the rest of the same click.
        const clicks = [];
        const loudest = levels.map((level, at) => [level, at]).sort(([a], [b]) => b - a);
        for (const [level, at] of loudest) if (level > 0.03 && clicks.every((click) => Math.abs(click - at) > 55)) clicks.push(at);
        return {
            /** In milliseconds. */
            length: levels.length,
            /** The longest gap in it, in milliseconds. */
            gap,
            /** How long it's silent at first. */
            start: levels.findIndex((level) => level > 0.005),
            loudness: usual,
            /** The biggest step from one sample to the next. A tone alone has small ones. */
            pop,
            /** The time of each click in clicks.wav, in milliseconds. */
            clicks: clicks.sort((a, b) => a - b),
        };
    });
}

module.exports = { record };
