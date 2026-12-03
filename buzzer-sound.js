let audioCtx = null;

function getAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
            return null;
        }
        audioCtx = new AudioContextClass();
    }
    return audioCtx;
}

export function unlockBuzzerAudio() {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
    }
}

function triggerBuzzerNodes(ctx, duration) {
    const now = ctx.currentTime;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(4, now);
    compressor.ratio.setValueAtTime(12, now);
    compressor.attack.setValueAtTime(0.001, now);
    compressor.release.setValueAtTime(0.08, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.exponentialRampToValueAtTime(1.0, now + 0.006);
    masterGain.gain.setValueAtTime(1.0, now + Math.max(0.05, duration - 0.04));
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Band-limit to strip low horn boom while keeping crisp electronic bite
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(320, now);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(4500, now);

    // Rapid square-wave amplitude modulation creates the classic electronic "bzzzt"
    const amGain = ctx.createGain();
    amGain.gain.setValueAtTime(0.6, now);

    const lfo = ctx.createOscillator();
    lfo.type = "square";
    lfo.frequency.setValueAtTime(58, now);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.4, now);

    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);

    amGain.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Pure square-wave carriers for an unmistakable electronic quiz buzzer
    const voices = [
        { type: "square", freq: 480, gain: 0.55 },
        { type: "square", freq: 498, gain: 0.45 }
    ];

    for (const voice of voices) {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();

        osc.type = voice.type;
        osc.frequency.setValueAtTime(voice.freq, now);
        voiceGain.gain.setValueAtTime(voice.gain, now);

        osc.connect(voiceGain);
        voiceGain.connect(amGain);

        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    lfo.start(now);
    lfo.stop(now + duration + 0.02);
}

export function playBuzzerSound(duration = 0.5) {
    const ctx = getAudioContext();
    if (!ctx) return;

    const trigger = () => triggerBuzzerNodes(ctx, duration);

    if (ctx.state === "suspended") {
        ctx.resume().then(trigger).catch(() => {});
    } else {
        trigger();
    }
}
