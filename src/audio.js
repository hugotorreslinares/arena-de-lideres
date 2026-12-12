// Audio: disparos/impactos/poderes sintetizados con WebAudio + pasos OGG (Kenney CC0).
let ctx = null;
let master = null;
let noiseBuf = null;
const stepFiles = ['footstep_concrete_000.ogg', 'footstep_concrete_001.ogg', 'footstep_concrete_002.ogg'];
let stepIdx = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

function noiseBurst(dur, freq, gainVal, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filt); filt.connect(g); g.connect(master);
  src.start(t); src.stop(t + dur + 0.02);
}

function tone(freq, dur, gainVal, type = 'sine', slideTo = null, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

export function sfxShot(dist = 0) {
  const vol = Math.max(0.04, 0.5 - dist * 0.012);
  noiseBurst(0.13, 2600 - Math.min(dist * 30, 1600), vol);
  tone(150, 0.07, vol * 0.5, 'square', 60);
}

export function sfxHit(head) {
  tone(head ? 1250 : 880, 0.06, 0.22, 'triangle');
}

export function sfxKill() {
  tone(660, 0.1, 0.25, 'triangle');
  tone(990, 0.16, 0.25, 'triangle', null, 0.09);
}

export function sfxHurt() {
  noiseBurst(0.08, 900, 0.2);
  tone(140, 0.09, 0.18, 'sawtooth', 80);
}

export function sfxReload() {
  noiseBurst(0.05, 1800, 0.18);
  noiseBurst(0.05, 1400, 0.22, 0.35);
  noiseBurst(0.06, 2000, 0.26, 0.85);
}

export function sfxPower(kind) {
  if (kind === 'teleport') { tone(900, 0.22, 0.3, 'sine', 180); noiseBurst(0.18, 1200, 0.15); }
  else if (kind === 'emp') { tone(1400, 0.3, 0.3, 'square', 120); noiseBurst(0.25, 3000, 0.2); }
  else if (kind === 'buff') { tone(440, 0.14, 0.22, 'triangle'); tone(660, 0.18, 0.22, 'triangle', null, 0.1); }
  else if (kind === 'heal') { tone(520, 0.2, 0.2, 'sine', 780); }
  else { tone(300, 0.2, 0.25, 'sawtooth', 700); noiseBurst(0.2, 1800, 0.12); }
}

export function sfxStep(vol = 0.35) {
  try {
    const a = new Audio('sounds/' + stepFiles[stepIdx++ % stepFiles.length]);
    a.volume = Math.max(0, Math.min(0.18, vol));
    a.play().catch(() => {});
  } catch (e) { /* sin audio */ }
}

export function sfxUltReady() {
  tone(880, 0.12, 0.25, 'triangle');
  tone(1320, 0.22, 0.25, 'triangle', null, 0.1);
}
