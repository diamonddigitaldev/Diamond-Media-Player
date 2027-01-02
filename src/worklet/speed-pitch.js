// The speed and pitch processor. Every song and video goes through it, always, so nothing
// is switched in or out while it plays. Its input plays faster or slower, and higher or
// lower with it. It moves the pitch to where it should be, with Signalsmith Stretch.
//
// At the defaults, what comes out is what went in, a fixed time later. The library needs
// that time, and as it never changes, no change of speed or pitch skips or repeats a moment.

import "./library.js";
import "../../node_modules/signalsmith-stretch/SignalsmithStretch.js";

const StretchProcessor = globalThis.StretchProcessor;

/**
 * How long after a jump its silence can start, in seconds, leaving out the silence itself, which a slow
 * drive makes long. An MP3 can send a little sound between two silences. Later silence is the file's own.
 */
const JUMP = 0.3;
const MOST_GAPS = 2;
/**
 * Silence that starts this long after a jump is the file's own, however silent it has been since. On a drive
 * slower than this, a second silence isn't filled, but the sound has been gone for seconds by then.
 */
const LONGEST_WAIT = 3;
/** A shorter silence, such as one sample of a tone, isn't counted as one. */
const SHORT = 0.001;
/** The last sound is held for this long at most, then it fades out. In seconds, as are the rest. */
const HOLD = 0.3;
const FADE_OUT = 0.2;
/** How much of the last sound is used to hold it, at most. */
const HELD_FROM = 0.1;
/** An MP3's first sound after a jump is faint for this long, so it's never held. */
const FAINT = 0.02;
/** After a reset, Chromium still has about 8 ms of the old sound to send. This much is left out. */
const STALE = 0.01;
/** It has sent all of it once it has been silent for this long. */
const DRAINED = 0.1;
/** From the held sound to the new one, and between the plain sound and the stretched. */
const BLEND_NEW = 0.02;
const BLEND = 0.03;
/** To take away a step where sound that stops short meets the held one. */
const SMOOTH = 0.003;
/** Above this, in Hz, sounds move by a set distance and not in proportion, which keeps voices and cymbals natural. */
const TONAL_LIMIT = 8000;
/** A pitch asked for no longer than this is passed through, and not heard. */
const PASSING = 0.032;

/** One step of a fade between 0 and 1. */
const towards = (now, wanted, step) => (now < wanted ? Math.min(wanted, now + step) : Math.max(wanted, now - step));

class SpeedPitchProcessor extends StretchProcessor {
    static get parameterDescriptors() {
        return [
            // How far to move the pitch of what comes in.
            { name: "semitones", defaultValue: 0, minValue: -36, maxValue: 36 },
            // Milliseconds from in to out. A change waits for the next reset, unless nothing has been heard since the last.
            { name: "delay", defaultValue: 100, minValue: 20, maxValue: 200 },
            // Goes up by one for each jump, pause and play.
            { name: "jumps", defaultValue: 0 },
            // Goes up by one when a file ends: the silence that follows is real.
            { name: "ends", defaultValue: 0 },
            // Goes up by one to forget the sound still inside, as for a new file.
            { name: "resets", defaultValue: 0 },
        ].map((each) => ({ ...each, automationRate: "k-rate" }));
    }

    constructor(options) {
        super(options);
        this.delay = 0;
        this.jumps = 0;
        this.ends = 0;
        this.resets = 0;
        /** How many samples of silence have come in since the last sound. */
        this.silence = 0;
    }

    /** Start again with nothing inside. */
    clear() {
        /** Samples still to leave out. */
        this.stale = this.heard && this.silence < DRAINED * sampleRate ? Math.round(STALE * sampleRate) : 0;
        this.heard = false;
        /** Samples left in which silence that starts is a jump's, and how many it has had. */
        this.jumping = 0;
        this.gaps = 0;
        /** Samples left until the silence since the jump is the file's own. */
        this.waiting = 0;
        /** Whether the last block ended in a jump's silence. */
        this.inGap = false;
        /** How far into the held sound it is, how many samples of it there are, and how loud it is (0 to 1). */
        this.held = 0;
        this.holding = 0;
        this.filling = 0;
        /** How long this silence is, and how much sound has come since the last one, in samples. */
        this.gap = 0;
        this.since = Infinity;
        /** The step to take away, for each channel, and how much of it is left (1 to 0). */
        this.step = this.buffersIn.map(() => 0);
        this.stepping = 0;
        /** How much of the output is the stretched sound (1), and how much is the plain one (0). */
        this.stretched = 0;
        /** Above 0 when the two move together, so a blend of them doesn't cancel out. */
        this.agreement = 0;
        /** The semitones asked for, a block at a time, newest first. */
        this.asked = [];
        for (const channel of this.past) channel.fill(0);
        this.wasmModule._reset();
    }

    setDelay(delay) {
        this.delay = delay;
        this.config = { blockMs: delay, intervalMs: delay / 4 };
        // Sets the library's own delay, and its memory.
        this.configure();
        // What went in: as much as is still to come out, and as much again before it, for refill().
        this.past = this.buffersIn.map(() => new Float32Array(this.bufferLength * 2));
        this.at = 0;
        /** The last sound before a gap, newest first. */
        this.last = this.buffersIn.map(() => new Float32Array(Math.min(this.bufferLength, Math.round(HELD_FROM * sampleRate))));
        this.clear();
    }

    view(pointer, size) {
        const wasm = this.wasmModule;
        return new Float32Array((wasm.exports ? wasm.exports.memory : wasm.HEAP8).buffer, pointer, size);
    }

    /** What went in this many samples ago. 1 is the last. */
    ago(channel, samples) {
        const past = this.past[channel];
        return past[(this.at - samples + past.length) % past.length];
    }

    /** Give the library the last of the sound afresh, so what it makes is in step with the plain sound again. */
    refill() {
        const size = this.bufferLength;
        this.wasmModule._reset();
        for (const back of [size * 2, size]) {
            this.buffersIn.forEach((pointer, c) => {
                const into = this.view(pointer, size);
                for (let i = 0; i < size; i++) into[i] = this.ago(c, back - i);
            });
            this.wasmModule._process(size, size);
        }
    }

    /** Where in the block a jump's silence starts and ends, or null for none. */
    gapIn(input, size) {
        if (!this.heard) return null;
        const silent = (i) => input.every((channel) => channel[i] === 0);
        let end = 0;
        // Silence at the start of a block only goes on from silence at the end of the last one, for as long as it takes.
        if (this.inGap) while (end < size && silent(end)) end++;
        if (end === size) return [0, size];
        if (this.jumping <= 0 || this.gaps >= MOST_GAPS) return end > 0 ? [0, end] : null;
        let start = size;
        while (start > 0 && silent(start - 1)) start--;
        return start < size ? [start, size] : [0, end];
    }

    /**
     * Change the next samples, one for each channel, to what goes on from here. Chromium sends
     * silence while it finds a new place in a file. The last sound is held over it, played
     * backwards and forwards so that it joins with no step, and blends into the new one.
     */
    bridge(samples, inGap) {
        if (inGap) {
            if (this.gap++ === 0) this.hold();
            this.filling = this.holding === 0 || this.gap > HOLD * sampleRate ? towards(this.filling, 0, 1 / (FADE_OUT * sampleRate)) : towards(this.filling, 1, 1 / (BLEND_NEW * sampleRate));
        } else {
            if (this.gap > SHORT * sampleRate) this.since = 0;
            // Once it has faded out, it doesn't come back.
            if (this.gap > 0 && this.filling === 0) this.holding = 0;
            // It can end before the held sound is all there.
            if (this.gap > 0 && this.filling > 0 && this.filling < 1) this.stepping = 1;
            this.gap = 0;
            this.since++;
            this.filling = towards(this.filling, 0, 1 / (BLEND_NEW * sampleRate));
        }
        if (this.filling === 0 && this.stepping === 0) return;
        const turn = this.holding > 0 ? this.held++ % (this.holding * 2) : 0;
        const i = turn < this.holding ? turn : this.holding * 2 - 1 - turn;
        for (let c = 0; c < samples.length; c++) {
            if (this.filling > 0) samples[c] += (this.last[c][i] - samples[c]) * this.filling;
            if (this.stepping === 1) this.step[c] = this.ago(c, 1) - samples[c];
            samples[c] += this.step[c] * this.stepping;
        }
        this.stepping = towards(this.stepping, 0, 1 / (SMOOTH * sampleRate));
    }

    /**
     * Take the last sound, to hold it. If too little has come since the last silence, the sound held then
     * goes on. If that has faded out, nothing is held.
     */
    hold() {
        const good = this.since - FAINT * sampleRate;
        if (good < FAINT * sampleRate) {
            this.stepping = 1;
            return;
        }
        this.held = 0;
        this.filling = 1;
        this.holding = Math.round(Math.min(this.last[0].length, good));
        this.last.forEach((last, c) => {
            for (let i = 0; i < this.holding; i++) last[i] = this.ago(c, i + 1);
        });
    }

    process([input], [output], { semitones: [semitones], delay: [delay], jumps: [jumps], ends: [ends], resets: [resets] }) {
        // The page plays nothing until the library says it's ready.
        if (!this.wasmReady) return true;
        const reset = resets !== this.resets;
        this.resets = resets;
        if (delay !== this.delay && (reset || !this.heard)) this.setDelay(delay);
        else if (reset) this.clear();
        if (jumps !== this.jumps) {
            this.jumps = jumps;
            // With nothing heard yet, there's nothing to hold.
            this.jumping = this.heard ? JUMP * sampleRate : 0;
            this.gaps = 0;
            this.waiting = LONGEST_WAIT * sampleRate;
        }
        if (ends !== this.ends) {
            this.ends = ends;
            this.jumping = 0;
            this.inGap = false;
        }

        const size = output[0].length;
        const gap = this.gapIn(input, size);
        // Whether there's any sound of the file's in this block.
        const sounds = gap === null || gap[0] > 0 || gap[1] < size;
        if (this.inGap && sounds && this.gap > SHORT * sampleRate) this.gaps++;
        this.inGap = gap !== null && gap[1] === size;
        this.waiting -= size;
        if (this.waiting <= 0) this.jumping = 0;
        else if (sounds) this.jumping -= size;
        const into = this.buffersIn.map((pointer) => this.view(pointer, size));
        const plain = into.map(() => new Float32Array(size));
        // One for all of them, as this runs 48,000 times a second.
        const samples = into.map(() => 0);
        for (let i = 0; i < size; i++) {
            const inGap = gap !== null && i >= gap[0] && i < gap[1];
            let silent = true;
            for (let c = 0; c < samples.length; c++) {
                samples[c] = this.stale > 0 ? 0 : (input[c] ?? input[0])?.[i] ?? 0;
                if (samples[c] !== 0) silent = false;
            }
            if (this.stale > 0) this.stale--;
            this.silence = silent ? this.silence + 1 : 0;
            if (!silent) this.heard = true;
            this.bridge(samples, inGap);
            for (let c = 0; c < samples.length; c++) {
                into[c][i] = samples[c];
                plain[c][i] = this.ago(c, this.bufferLength);
                this.past[c][this.at] = samples[c];
            }
            this.at = (this.at + 1) % this.past[0].length;
        }

        const wasm = this.wasmModule;
        // The element's speed changes what comes in from now on, and what's inside came in at the old one.
        // The library works on sound from half the delay ago, and what comes out is from all of it.
        this.asked.unshift(semitones);
        const blocks = Math.ceil(this.bufferLength / size);
        if (this.asked.length > blocks + 1) this.asked.pop();
        const halfway = Math.min(Math.round(blocks / 2), this.asked.length - 1);
        // The middle value of those around it, which keeps every change where it is, but leaves out a pitch
        // passed through for less than the library's own step. That would only make it waver.
        const around = Math.round(PASSING * sampleRate / size);
        const nearby = this.asked.slice(Math.max(0, halfway - around), halfway + around + 1).sort((a, b) => a - b);
        wasm._setTransposeSemitones(nearby[nearby.length >> 1], TONAL_LIMIT / sampleRate);
        wasm._process(size, size);
        const made = this.buffersOut.map((pointer) => this.view(pointer, size));

        // Stretched sound isn't quite the same, even moved by 0, so it's only used where it's needed.
        // The blend starts as the library does, so it's over when the change comes out.
        const moved = this.asked.slice(halfway).some((each) => Math.abs(each) > 1e-4);
        const stretch = moved || (this.stretched === 1 && this.agreement <= 0) ? 1 : 0;
        const wasStretched = this.stretched;
        let together = 0;
        for (let i = 0; i < size; i++) {
            this.stretched = towards(this.stretched, stretch, 1 / (BLEND * sampleRate));
            output.forEach((channel, c) => {
                together += plain[c][i] * made[c][i];
                channel[i] = plain[c][i] + (made[c][i] - plain[c][i]) * this.stretched;
            });
        }
        this.agreement = this.agreement * 0.8 + together;
        if (wasStretched > 0 && this.stretched === 0) this.refill();
        return true;
    }
}

registerProcessor("speed-pitch", SpeedPitchProcessor);
