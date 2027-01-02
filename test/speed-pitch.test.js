"use strict";

// The speed and pitch processor by itself, block by block, as Chromium's sound thread runs it.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const RATE = 48000;
const BLOCK = 128;

let Processor;
test.before(async () => {
    Object.assign(globalThis, {
        sampleRate: RATE,
        currentTime: 0,
        AudioWorkletProcessor: class {
            port = { postMessage: () => this.ready?.() };
        },
    });
    globalThis.registerProcessor = (_name, Made) => { Processor = Made; };
    await import(pathToFileURL(path.join(__dirname, "..", "src", "worklet", "speed-pitch.js")));
});

/** A processor, and a way to send it seconds of sound (a function of the sample's number, or null for silence). Returns what came out. */
async function start(settings = {}) {
    const processor = new Processor({ numberOfOutputs: 1, outputChannelCount: [2] });
    if (!processor.wasmReady) await new Promise((resolve) => { processor.ready = resolve; });
    const now = { semitones: 0, delay: 100, jumps: 0, ends: 0, resets: 0, ...settings };
    let at = 0;
    return {
        now,
        /** How many samples of sound have gone in. */
        get sent() {
            return at;
        },
        send(seconds, sound) {
            const heard = [];
            for (let block = 0; block < Math.round(seconds * RATE / BLOCK); block++) {
                const channel = new Float32Array(BLOCK);
                if (sound) for (let i = 0; i < BLOCK; i++) channel[i] = sound(at++);
                const output = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
                processor.process([[channel, channel]], [output], Object.fromEntries(Object.entries(now).map(([name, value]) => [name, [value]])));
                assert.ok(output[0].every((v, i) => Math.abs(v - output[1][i]) < 1e-3), "both sides are the same");
                heard.push(...output[0]);
            }
            return heard;
        },
    };
}

const tone = (hz, level = 0.4) => (n) => level * Math.sin(2 * Math.PI * hz * n / RATE) || 1e-9;
const noise = (n) => Math.sin(n * 12.9898 + n * n * 0.0001) * 0.3 || 1e-9;
/** The loudness of each 5 ms. */
const levels = (sound) => Array.from({ length: Math.floor(sound.length / 240) }, (_, k) => Math.sqrt(sound.slice(k * 240, k * 240 + 240).reduce((sum, v) => sum + v * v, 0) / 240));
/** How many times a second the sound goes up through 0, halved waves counted once. */
const pitchOf = (sound) => sound.filter((v, i) => i > 0 && v >= 0 && sound[i - 1] < 0).length / (sound.length / RATE);
const biggestStep = (sound) => sound.reduce((most, v, i) => (i ? Math.max(most, Math.abs(v - sound[i - 1])) : 0), 0);

test("at the defaults, what comes out is what went in, a tenth of a second later", async () => {
    const { send } = await start();
    const heard = send(1, noise);
    assert.ok(heard.slice(0, 4800).every((v) => v === 0));
    for (let n = 4800; n < heard.length; n++) assert.ok(Math.abs(heard[n] - noise(n - 4800)) < 1e-6, `sample ${n}`);
});

test("a video's sound comes out sooner", async () => {
    const { send } = await start({ delay: 60 });
    const heard = send(0.5, noise);
    assert.ok(Math.abs(heard[2880 + 1000] - noise(1000)) < 1e-6);
});

test("the pitch moves by as much as asked, and the change makes no gap or pop", async () => {
    for (const semitones of [-12, -3, 4, 12]) {
        const { send, now } = await start();
        send(0.5, tone(440));
        now.semitones = semitones;
        const change = send(0.5, tone(440));
        const after = send(1, tone(440));
        const wanted = 440 * 2 ** (semitones / 12);
        assert.ok(Math.abs(pitchOf(after) - wanted) < 6, `${semitones}: ${pitchOf(after)} Hz, not ${wanted}`);
        assert.ok(Math.min(...levels(change)) > 0.1, `${semitones}: ${Math.min(...levels(change))}`);
        assert.ok(biggestStep(change) < 0.08, `${semitones}: ${biggestStep(change)}`);
    }
});

test("back at the defaults, it's what went in again", async () => {
    const player = await start({ semitones: 3 });
    player.send(0.5, noise);
    player.now.semitones = 0;
    player.send(0.5, noise);
    const from = player.sent;
    const heard = player.send(0.5, noise);
    heard.forEach((v, i) => assert.ok(Math.abs(v - noise(from + i - 4800)) < 1e-6, `sample ${i}`));
});

test("the last sound is held over a jump, and blends into the new one", async () => {
    for (const semitones of [0, 3]) {
        const { send, now } = await start({ semitones });
        send(0.5, tone(440));
        now.jumps++;
        const heard = [...send(0.02, tone(440)), ...send(0.15, null), ...send(0.05, tone(660)), ...send(0.1, null), ...send(0.5, tone(660))];
        assert.ok(Math.min(...levels(heard)) > 0.1, `${semitones}: ${Math.min(...levels(heard))}`);
        assert.ok(biggestStep(heard) < 0.1, `${semitones}: ${biggestStep(heard)}`);
    }
});

test("a slider that goes past the default and comes back makes no gap or pop", async () => {
    const { send, now } = await start();
    send(0.5, tone(440));
    const heard = [];
    for (const semitones of [0.1, 0, -0.1, 0, 0, 0, 0.1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -3]) {
        now.semitones = semitones;
        heard.push(...send(0.03, tone(440)));
    }
    assert.ok(Math.min(...levels(heard)) > 0.1, String(Math.min(...levels(heard))));
    assert.ok(biggestStep(heard) < 0.08, String(biggestStep(heard)));
});

test("after a jump it goes back to what went in, and the next change is in step with it", async () => {
    const player = await start();
    const { send, now } = player;
    send(0.5, noise);
    now.jumps++;
    send(0.05, null);
    send(0.5, noise);
    now.semitones = 0.001;
    const from = player.sent;
    // So small a change that what's made should still be what went in, or all but.
    const heard = send(0.1, noise);
    const wrong = heard.map((v, i) => Math.abs(v - noise(from + i - 4800)));
    assert.ok(Math.max(...wrong.slice(0, 2400)) < 0.03, String(Math.max(...wrong.slice(0, 2400))));
});

test("silence in a song stays silent", async () => {
    const { send, now } = await start();
    now.jumps++;
    send(0.5, tone(440));
    const heard = send(0.5, null);
    assert.ok(heard.slice(4800).every((v) => v === 0));
});

test("a long wait after a jump fades out, and the old sound doesn't come back with the new", async () => {
    const player = await start();
    const { send, now } = player;
    send(0.5, tone(440));
    now.jumps++;
    const heard = send(1, null);
    assert.ok(Math.min(...levels(heard.slice(0, 0.38 * RATE))) > 0.1);
    assert.ok(heard.slice(0.62 * RATE).every((v) => v === 0));
    const from = player.sent;
    const after = send(0.5, noise);
    assert.ok(after.slice(0, 4700).every((v) => v === 0));
    after.slice(4800).forEach((v, i) => assert.ok(Math.abs(v - noise(from + i)) < 1e-6, `sample ${i}`));
});

test("a reset forgets the sound inside, and a silent start isn't held", async () => {
    const { send, now } = await start({ semitones: 2 });
    send(0.5, tone(440));
    now.resets++;
    now.jumps++;
    assert.ok(send(0.3, null).every((v) => v === 0));
});

test("a new delay waits for the next file once sound has been heard", async () => {
    const player = await start({ delay: 60 });
    const { send, now } = player;
    send(0.5, noise);
    now.delay = 100;
    const before = player.sent;
    const kept = send(0.1, noise);
    kept.forEach((v, i) => assert.ok(Math.abs(v - noise(before + i - 2880)) < 1e-6, `sample ${i}`));
    now.resets++;
    const from = player.sent;
    const heard = send(0.3, noise);
    assert.ok(heard.slice(0, 4800).every((v) => v === 0));
    assert.ok(Math.abs(heard[4800 + 600] - noise(from + 600)) < 1e-6);
});

test("the last of the old sound, which Chromium sends after a reset, isn't heard", async () => {
    const { send, now } = await start();
    send(0.5, noise);
    now.resets++;
    now.jumps++;
    send(0.008, noise);
    assert.ok(send(0.5, null).every((v) => v === 0));
});

test("silence that's the file's own is left alone soon after a start, and a moment after a jump", async () => {
    // A click every tenth of a second, long ones and ones that start and end within a block.
    for (const [length, offset] of [[200, 0], [50, 70], [50, 30]]) {
        const { send, now } = await start();
        const click = (n) => ((n + 4800 - offset) % 4800 < length ? 0.5 : 0);
        now.jumps++;
        const first = send(1, click);
        first.slice(4800).forEach((v, i) => assert.ok(Math.abs(v - click(i)) < 1e-6, `sample ${i}`));
        now.jumps++;
        send(0.5, click);
        const at = Math.round(1 * RATE / BLOCK) * BLOCK + Math.round(0.5 * RATE / BLOCK) * BLOCK;
        send(0.5, click).forEach((v, i) => assert.ok(Math.abs(v - click(at + i - 4800)) < 1e-6, `later, sample ${i}`));
    }
});

test("both silences of a slow jump are filled", async () => {
    for (const first of [0.15, 0.25, 0.3, 0.45, 2]) {
        const { send, now } = await start();
        send(0.5, tone(440));
        now.jumps++;
        send(0.02, tone(440));
        send(first, null);
        const heard = [...send(0.05, tone(660)), ...send(0.1, null), ...send(0.3, tone(660))].slice(5400);
        assert.ok(Math.min(...levels(heard)) > 0.1, `${first}: ${Math.min(...levels(heard))}`);
    }
});

test("the silence after a file's end isn't filled, however soon it comes", async () => {
    const { send, now } = await start();
    send(0.2, tone(440));
    now.jumps++;
    send(0.1, tone(440));
    now.ends++;
    const heard = send(0.5, null);
    assert.ok(heard.slice(4800).every((v) => v === 0));
});

test("a change of speed is corrected as it's heard, not before", async () => {
    for (const [from, to] of [[0.5, 1], [1, 0.5], [1, 1.5], [1.5, 1], [0.8, 1.2]]) {
        const { send, now } = await start({ semitones: -12 * Math.log2(from) });
        // What the element sends: the pitch goes with the speed.
        let phase = 0;
        const at = (speed) => () => 0.3 * Math.sin(phase += 2 * Math.PI * 440 * speed / RATE);
        const before = send(0.5, at(from));
        now.semitones = -12 * Math.log2(to);
        const heard = [...before, ...send(0.4, at(to))];
        const ups = heard.flatMap((v, i) => (i > 0 && heard[i - 1] < 0 && v >= 0 ? [i - v / (v - heard[i - 1])] : [])).filter((i) => i > 0.4 * RATE);
        // For how long it's more than a semitone out.
        const out = ups.slice(1).map((up, i) => up - ups[i]).filter((wave) => Math.abs(12 * Math.log2(RATE / wave / 440)) > 1).reduce((sum, wave) => sum + wave, 0) / RATE;
        assert.ok(out < 0.03, `${from} to ${to}: ${Math.round(out * 1000)} ms`);
    }
});

test("a jump straight after another goes on with the sound held, not the faint start of an MP3", async () => {
    for (const bit of [0.003, 0.01, 0.02, 0.03, 0.05, 0.07]) {
        const { send, now } = await start();
        send(0.5, tone(440));
        const heard = [];
        for (let jump = 0; jump < 4; jump++) {
            now.jumps++;
            const from = jump * 1e5;
            // Its first 20 milliseconds rise from nothing.
            let n = 0;
            heard.push(...send(0.07, null), ...send(bit, () => tone(440)(from + n) * Math.min(1, (n++ / 960) ** 2) || 1e-9));
        }
        now.jumps++;
        heard.push(...send(0.2, null));
        // Each 10 milliseconds, as a gap any shorter isn't heard.
        const least = Math.min(...Array.from({ length: Math.floor(heard.length / 480) }, (_, k) => Math.max(...levels(heard.slice(k * 480, k * 480 + 480)))));
        assert.ok(least > 0.05, `${bit}: ${least}`);
        assert.ok(biggestStep(heard) < 0.1, `${bit}: ${biggestStep(heard)}`);
    }
});

test("a rest after a jump into a long silence is the file's own", async () => {
    const { send, now } = await start();
    send(0.5, tone(440));
    now.jumps++;
    send(5, null);
    send(0.06, tone(440));
    const heard = send(0.5, null);
    assert.ok(heard.slice(4800).every((v) => v === 0), "nothing is held");
});

test("once the held sound has faded, the faint start of an MP3 isn't held either", async () => {
    const { send, now } = await start();
    send(0.5, tone(440));
    now.jumps++;
    send(0.7, null);
    let n = 0;
    send(0.01, () => tone(440)(n) * (n++ / 960) ** 2 || 1e-9);
    const heard = send(0.2, null);
    assert.ok(Math.max(...levels(heard.slice(4800 + 480))) < 1e-4, `${Math.max(...levels(heard.slice(4800 + 480)))}`);
    assert.ok(biggestStep(heard) < 0.05, `${biggestStep(heard)}`);
});

test("a short silence in a fast drag ends without a pop", async () => {
    for (const silence of [1, 2, 4, 6, 8]) {
        const { send, now } = await start();
        send(0.5, tone(440));
        now.jumps++;
        const heard = [...send(0.07, null), ...send(0.03, tone(440))];
        now.jumps++;
        heard.push(...send(silence * BLOCK / RATE, null));
        // The new place starts loud at once, as a WAV can.
        let n = 0;
        heard.push(...send(0.2, () => 0.5 * Math.cos(2 * Math.PI * 440 * n++ / RATE)));
        assert.ok(biggestStep(heard) < 0.1, `${silence} blocks: ${biggestStep(heard)}`);
    }
});
