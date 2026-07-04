/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

let sharedContext: AudioContext | null = null;
let sharedMaster: GainNode | null = null;

/** Keeps interaction sounds ambient — felt more than heard. */
const MASTER_GAIN = 0.38;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (!sharedContext) {
    try {
      sharedContext = new AudioContext();
    } catch {
      return null;
    }
  }

  if (sharedContext.state === "suspended") {
    void sharedContext.resume().catch(() => {});
  }

  return sharedContext;
}

function getOutput(): GainNode | null {
  const ctx = getAudioContext();
  if (!ctx) return null;

  if (!sharedMaster) {
    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.value = 2200;
    warmth.Q.value = 0.65;

    sharedMaster = ctx.createGain();
    sharedMaster.gain.value = MASTER_GAIN;
    sharedMaster.connect(warmth);
    warmth.connect(ctx.destination);
  }

  return sharedMaster;
}

function applyEnvelope(
  gain: GainNode,
  start: number,
  attackS: number,
  decayS: number,
  peak: number,
): void {
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attackS);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attackS + decayS);
}

function playTone(
  output: AudioNode,
  frequency: number,
  durationS: number,
  type: OscillatorType = "sine",
  peakGain = 0.07,
  frequencyRamp?: { end: number; time: number },
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (frequencyRamp) {
    oscillator.frequency.exponentialRampToValueAtTime(
      frequencyRamp.end,
      start + frequencyRamp.time,
    );
  }

  applyEnvelope(gain, start, 0.006, durationS, peakGain);

  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(start);
  oscillator.stop(start + durationS + 0.03);
}

/** Brief filtered noise — soft tactile texture instead of a pure beep. */
function playNoiseBurst(
  output: AudioNode,
  durationS: number,
  filterFreq: number,
  filterQ: number,
  peakGain: number,
  filterType: BiquadFilterType = "bandpass",
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * durationS));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  filter.Q.value = filterQ;

  const gain = ctx.createGain();
  const start = ctx.currentTime;
  applyEnvelope(gain, start, 0.004, durationS, peakGain);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(output);

  source.start(start);
  source.stop(start + durationS + 0.03);
}

function withSound(fn: (output: AudioNode) => void): void {
  if (prefersReducedMotion()) return;
  const output = getOutput();
  if (!output) return;
  fn(output);
}

/** Desktop pointer hover — soft fabric brush. */
export function playHoverSound(): void {
  withSound((output) => {
    playNoiseBurst(output, 0.02, 1300, 1.6, 0.014);
  });
}

/** Primary tap / click — warm wood tap. */
export function playClickSound(): void {
  withSound((output) => {
    playTone(output, 340, 0.04, "sine", 0.024);
    playNoiseBurst(output, 0.016, 480, 2, 0.01);
  });
}

/** Mobile press-and-hold — gentle two-note acknowledgment. */
export function playLongPressSound(): void {
  withSound((output) => {
    playTone(output, 290, 0.055, "sine", 0.02);

    const ctx = getAudioContext();
    if (!ctx) return;

    const start = ctx.currentTime + 0.05;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(385, start);
    applyEnvelope(gain, start, 0.008, 0.065, 0.018);

    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start(start);
    oscillator.stop(start + 0.09);
  });
}

/** Menu or sheet opened — drawer lift. */
export function playMenuOpenSound(): void {
  withSound((output) => {
    playTone(output, 270, 0.09, "sine", 0.022, { end: 430, time: 0.08 });
  });
}

/** Menu or sheet closed — drawer settle. */
export function playMenuCloseSound(): void {
  withSound((output) => {
    playTone(output, 400, 0.07, "sine", 0.018, { end: 240, time: 0.06 });
  });
}
