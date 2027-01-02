// Signalsmith Stretch's own file registers its processor and keeps nothing else in reach.
// This is loaded before it, and keeps the processor for speed-pitch.js to build on.
// Then the real function is back.
const real = globalThis.registerProcessor;
globalThis.registerProcessor = (_name, Processor) => {
    globalThis.StretchProcessor = Processor;
    globalThis.registerProcessor = real;
};
