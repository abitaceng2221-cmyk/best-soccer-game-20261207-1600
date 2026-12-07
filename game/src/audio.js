// Tiny synthesized sound kit: referee whistle, boot on ball, post
// clang and a crowd swell. No audio files, so the game stays fully
// offline. The context is created on the first user gesture.

let ctx = null;
let master = null;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, seconds, type, gain, slideTo) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(amp).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

function noise(seconds, gain, filterFreq, sweepTo) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, t);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + seconds);
  filter.Q.value = 0.7;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + seconds * 0.25);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  source.connect(filter).connect(amp).connect(master);
  source.start(t);
}

// Two short peeps to start a half, three long ones at full time.
export function whistle(count = 1, long = false) {
  if (!ctx) return;
  for (let i = 0; i < count; i += 1) {
    setTimeout(() => tone(2350, long ? 0.55 : 0.22, 'square', 0.05, 2150), i * 320);
  }
}

export function kick(power = 0.5) {
  tone(120 + power * 60, 0.12, 'sine', 0.22, 55);
  noise(0.06, 0.08, 900);
}

export function postClang() {
  tone(1240, 0.5, 'triangle', 0.16, 1180);
  tone(1860, 0.34, 'sine', 0.08, 1790);
}

export function crowdCheer(big = true) {
  noise(big ? 2.6 : 1.2, big ? 0.34 : 0.16, 700, 1150);
  if (big) setTimeout(() => noise(1.8, 0.2, 950, 700), 350);
}

export function crowdGroan() {
  noise(1.1, 0.15, 520, 330);
}

export function uiClick() {
  tone(660, 0.07, 'triangle', 0.08, 520);
}
