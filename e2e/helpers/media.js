"use strict";

// The files the tests play, made with FFmpeg before the first test, so no
// one's own media is in the repository.

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const MEDIA = path.join(__dirname, "..", ".media");
const TONE = ["-f", "lavfi", "-i", "sine=440:d=60"];
const PICTURE = ["-f", "lavfi", "-i", "testsrc=s=640x360:r=15:d=60"];

function makeMedia() {
    fs.rmSync(MEDIA, { recursive: true, force: true });
    fs.mkdirSync(MEDIA);
    const make = (name, ...args) => execFileSync(require("ffmpeg-static"), ["-v", "error", ...args, path.join(MEDIA, name)]);
    make("song.mp3", ...TONE);
    make("video.mp4", ...PICTURE, ...TONE, "-pix_fmt", "yuv420p", "-c:v", "libx264", "-c:a", "aac");
    make("short.mp3", "-f", "lavfi", "-i", "sine=440:d=1.5");
    make("short.mp4", "-f", "lavfi", "-i", "testsrc=s=640x360:r=15:d=1.5", "-f", "lavfi", "-i", "sine=440:d=1.5", "-pix_fmt", "yuv420p");
    // Loud, then silent, and with no length in it, so it's guessed too short.
    make("guessed.mp3", "-f", "lavfi", "-i", "anoisesrc=d=3", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-filter_complex", "[0][1]concat=n=2:v=0:a=1,atrim=end=20", "-q:a", "4", "-write_xing", "0");
    // A click every tenth of a second, to count.
    make("clicks.wav", "-f", "lavfi", "-i", "aevalsrc='0.6*sin(2*PI*1500*t)*lt(mod(t,0.1),0.004)':d=60:s=48000");
    // Noise for 3 seconds, then silence.
    make("noise.wav", "-f", "lavfi", "-i", "anoisesrc=d=3:a=0.3", "-af", "apad=whole_dur=20");
    make("nothing.wav", "-f", "lavfi", "-i", "sine=440:d=1", "-frames:a", "0");
    fs.writeFileSync(path.join(MEDIA, "damaged.mp3"), "This isn't a song.");
}

module.exports = makeMedia;
module.exports.MEDIA = MEDIA;
