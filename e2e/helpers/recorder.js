// Keeps what it's sent, from "start" to "stop". Loaded by sound.js into the app's own page.
registerProcessor("test-recorder", class extends AudioWorkletProcessor {
    constructor() {
        super();
        this.kept = null;
        this.port.onmessage = ({ data }) => {
            if (data === "stop") this.port.postMessage(this.kept);
            this.kept = data === "start" ? [] : null;
        };
    }

    process([[left]]) {
        this.kept?.push(left ? left.slice() : new Float32Array(128));
        return true;
    }
});
