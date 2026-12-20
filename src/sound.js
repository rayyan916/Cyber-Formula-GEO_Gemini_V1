// Synthesised powertrain, gearbox whine, turbo, spiral boost and impacts. Starts on a user gesture.
import { drivetrain } from './race.js';
let ac,
  master,
  engine,
  tone,
  hiss,
  whistle,
  buff,
  muted = false;
function volume(node, gain, time = 0.04) {
  if (ac) node.gain.setTargetAtTime(gain, ac.currentTime, time);
}
function osc(type, hz = 140, gain = 0.05) {
  const o = ac.createOscillator(),
    v = ac.createGain();
  o.type = type;
  o.frequency.value = hz;
  v.gain.value = gain;
  o.connect(v);
  v.connect(master);
  o.start();
  return { o, v };
}
function noise(f, q) {
  const n = ac.createBufferSource(),
    v = ac.createGain(),
    filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = f;
  filter.Q.value = q;
  n.buffer = buff;
  n.loop = true;
  n.connect(filter);
  filter.connect(v);
  v.connect(master);
  v.gain.value = 0;
  n.start();
  return { n, v, filter };
}
export function enable(active) {
  muted = !active;
  try {
    if (!ac && active) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.connect(ac.destination);
      master.gain.value = 0.42;
      buff = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      let data = buff.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      engine = osc('sawtooth', 80, 0);
      tone = osc('triangle', 95, 0);
      whistle = osc('sine', 140, 0);
      hiss = noise(490, 1.8);
    }
    if (ac) {
      if (active) ac.resume().catch(() => {});
      volume(master, active ? 0.39 : 0);
    }
  } catch {}
}
export function sound(type) {
  if (!ac || muted) return;
  let t = ac.currentTime;
  if (type === 'hit' || type === 'boost' || type === 'spiral') {
    const freq = type === 'hit' ? 290 : type === 'spiral' ? 3200 : 2090;
    const fx = noise(freq, type === 'spiral' ? 0.85 : 0.62);
    fx.v.gain.setValueAtTime(type === 'hit' ? 0.8 : type === 'spiral' ? 0.65 : 0.51, t);
    fx.v.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'hit' ? 0.36 : type === 'spiral' ? 2.2 : 1.91));
    fx.n.stop(t + 2.3);
  }
  if (type === 'spiral') {
    // Twin-harmonic rising turbine surge for Spiral Boost
    for (const [startHz, endHz, vol] of [
      [260, 1880, 0.085],
      [520, 2640, 0.055],
    ]) {
      const a = osc('sawtooth', startHz, vol);
      a.o.frequency.exponentialRampToValueAtTime(endHz, t + 0.68);
      a.v.gain.setValueAtTime(vol, t);
      a.v.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      a.o.stop(t + 0.75);
    }
    return;
  }
  const [hz, end, len, vol] = {
    hit: [76, 29, 0.19, 0.24],
    boost: [180, 1200, 0.46, 0.069],
    count: [521, 521, 0.126, 0.18],
    green: [990, 990, 0.52, 0.155],
    lap: [663, 993, 0.26, 0.11],
    click: [490, 723, 0.069, 0.093],
    mode: [790, 411, 0.1, 0.094],
    finish: [413, 1250, 0.57, 0.119],
  }[type] || [480, 680, 0.1, 0.09];
  let a = osc('sine', hz, vol);
  a.o.frequency.exponentialRampToValueAtTime(end, t + len);
  a.v.gain.setValueAtTime(vol, t);
  a.v.gain.exponentialRampToValueAtTime(0.001, t + len);
  a.o.stop(t + len + 0.02);
}
export function motor(d, gas) {
  if (!engine) return;
  if (!d || muted) {
    [engine, tone, whistle, hiss].forEach((a) => volume(a.v, 0, 0.018));
    return;
  }
  const [gear, rpm] = drivetrain(d.v),
    t = ac.currentTime,
    rev = rpm / 60,
    sp = d.spiralExt || 0;
  for (let [a, f, l] of [
    [engine, rev * (0.721 + sp * 0.14), 0.048 + (gas ? 0.027 : 0) + sp * 0.02],
    [tone, rev * (1.49 + sp * 0.25), 0.076 + sp * 0.02],
    [whistle, rev * (3.14 + sp * 1.15), 0.009 + d.ext * 0.021 + sp * 0.035],
    [hiss, 0, d.slip * 0.186 + d.v * 0.00055 + d.ext * 0.25 + sp * 0.18],
  ]) {
    if (a.o) a.o.frequency.setTargetAtTime(f, t, 0.037);
    volume(a.v, l);
  }
  hiss.filter.frequency.setTargetAtTime(
    290 + d.v * 6 + 1450 * d.slip + 1120 * d.ext + 1400 * sp,
    t,
    0.069,
  );
}
