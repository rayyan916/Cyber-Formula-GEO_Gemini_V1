// Unified 120Hz Physics Engine for Formula Geo (8 Cars x 3 Tracks: HK, Tokyo Wangan, Hakone Mountain)
import { TRACKS, HK_TRACK, hk, clamp, mix } from './tracks.js';
export { TRACKS, hk, clamp, mix };

let currentTrack = HK_TRACK;
export let L = currentTrack.L;

export function getTrack() {
  return currentTrack;
}

export function setTrack(idOrIndex) {
  const found =
    typeof idOrIndex === 'number'
      ? TRACKS[idOrIndex]
      : TRACKS.find((t) => t.id === idOrIndex);
  if (found) {
    currentTrack = found;
    L = currentTrack.L;
  }
  return currentTrack;
}

export const wrap = (s) => currentTrack.wrap(s);
export const street = (s) => currentTrack.street(s);
export const bend = (s) => currentTrack.bend(s);
export const point = (s, r = 0) => currentTrack.point(s, r);
export const localToWgs = (x, z) => currentTrack.localToWgs(x, z);

export function gapAlong(fromS, toS, trackObj = currentTrack) {
  if (trackObj.mode === 'stage') return toS - fromS;
  const len = trackObj.L;
  return (((toS - fromS + len * 1.5) % len) + len) % len - len * 0.5;
}

export const cars = [
  {
    name: 'Super Asurada 01',
    no: '30',
    tag: '全能型',
    team: 'SUGO',
    color: '#3aa4ff',
    stats: [91, 92, 91, 90, 93, 96],
    v: 408,
    acc: 19.8,
    grip: 38,
    brake: 32,
    jet: 138,
    life: 3.6,
    spiralJet: 0,
    spiralLife: 0,
  },
  {
    name: 'Superion GTR',
    no: '05',
    tag: '極速型',
    team: 'AOI',
    color: '#ff5a46',
    stats: [99, 85, 80, 83, 87, 98],
    v: 435,
    acc: 18,
    grip: 35.2,
    brake: 30,
    jet: 145,
    life: 3.3,
    spiralJet: 0,
    spiralLife: 0,
  },
  {
    name: 'Stealth Jaguar Z-7',
    no: '09',
    tag: '靈活型',
    team: 'AOI ZIP',
    color: '#fd85c4',
    stats: [85, 99, 98, 96, 96, 87],
    v: 390,
    acc: 22,
    grip: 42,
    brake: 34.5,
    jet: 118,
    life: 3.9,
    spiralJet: 0,
    spiralLife: 0,
  },
  {
    name: '新阿斯拉達 AKF-0',
    no: '01',
    tag: '螺旋升壓型',
    team: 'SUGO ASURADA',
    color: '#38d6ff',
    stats: [96, 95, 95, 94, 95, 100],
    v: 428,
    acc: 21.2,
    grip: 40.5,
    brake: 33.8,
    jet: 142,
    life: 3.6,
    spiralJet: 78,
    spiralLife: 2.8,
  },
  {
    name: '凰呀 AN-21',
    no: '00',
    tag: '極限螺旋型',
    team: 'AOI ZIP',
    color: '#c96bff',
    stats: [100, 97, 89, 88, 91, 100],
    v: 448,
    acc: 21.8,
    grip: 37.8,
    brake: 31.8,
    jet: 152,
    life: 3.4,
    spiralJet: 88,
    spiralLife: 3.0,
  },
  {
    name: '伊修薩克 007',
    no: '07',
    tag: '德系精準型',
    team: 'UNION SAVIOR',
    color: '#ff9e3d',
    stats: [95, 93, 94, 95, 95, 94],
    v: 430,
    acc: 20.6,
    grip: 40.8,
    brake: 34.0,
    jet: 146,
    life: 3.7,
    spiralJet: 0,
    spiralLife: 0,
  },
  {
    name: 'Zenith Asurada AKF-0/G',
    no: '01',
    tag: '巔峰螺旋型',
    team: 'SUGO ASURADA',
    color: '#4de8ff',
    stats: [98, 97, 97, 96, 96, 100],
    v: 440,
    acc: 21.6,
    grip: 41.4,
    brake: 34.4,
    jet: 148,
    life: 3.7,
    spiralJet: 84,
    spiralLife: 2.9,
  },
  {
    name: '鳳・凰呀 AA-1',
    no: 'AA-1',
    tag: '鳳翼螺旋型',
    team: 'AOI ZIP FORMULA',
    color: '#d95eff',
    stats: [100, 99, 93, 92, 93, 100],
    v: 454,
    acc: 22.2,
    grip: 39.2,
    brake: 32.8,
    jet: 155,
    life: 3.5,
    spiralJet: 92,
    spiralLife: 3.1,
  },
];

export const modes = [
  {
    name: 'Technical Circuit Mode',
    short: 'Technical',
    label: '彎道',
    v: 1,
    acc: 1,
    grip: 1.06,
    steer: 1.12,
    damp: 1,
    brake: 1.05,
  },
  {
    name: 'Aero Mode',
    short: 'Aero',
    label: '極速',
    v: 1.092,
    acc: 1.04,
    grip: 0.85,
    steer: 0.89,
    damp: 0.85,
    brake: 0.92,
  },
  {
    name: 'Rally Mode',
    short: 'Rally',
    label: '穩定',
    v: 0.91,
    acc: 1.09,
    grip: 1.12,
    steer: 0.96,
    damp: 1.25,
    brake: 1.09,
  },
];

export const threshold = 220,
  cooldown = 12,
  spiralDelay = 0.35;

export function drivetrain(v) {
  const km = v * 3.6,
    gears = [0, 84, 157, 225, 292, 362, 435, 760];
  let g = 1;
  while (km > gears[g] && g < 7) g++;
  return [
    g,
    Math.round(
      g === 1
        ? 2400 + km * 150
        : 9100 + (6100 * (km - gears[g - 1])) / (gears[g] - gears[g - 1]),
    ),
  ];
}

export function time(t) {
  if (!Number.isFinite(t)) return '—:——.———';
  const a = Math.round(t * 1000);
  return (
    String(Math.floor(a / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(a / 1000) % 60).padStart(2, '0') +
    '.' +
    String(a % 1000).padStart(3, '0')
  );
}

const rivalPool = [
  ['K. KAGA', 7],
  ['H. KAZAMI', 6],
  ['K. LANDOLT', 5],
  ['R. CHAN', 4],
  ['N. SHINJO', 3],
  ['A. WONG', 0],
  ['T. YIP', 1],
  ['S. MAK', 2],
];

function buildGrid(playerModel) {
  const chosen = [];
  for (const [name, model] of rivalPool) {
    if (model === playerModel) continue;
    chosen.push([name, model]);
    if (chosen.length === 5) break;
  }
  return chosen;
}

function driver(id, name, model, isStage) {
  return {
    id,
    name,
    model,
    car: cars[model],
    s: isStage ? 42 - id * 7 : -5 - id * 7,
    x: id % 2 ? 2.6 : -2.6,
    side: 0,
    v: 0,
    yaw: 0,
    max: 0,
    steer: 0,
    boost: 0,
    spiral: 0,
    spiralUsed: false,
    cd: 0,
    ext: 0,
    spiralExt: 0,
    mode: 0,
    hit: 0,
    flash: 0,
    slip: 0,
    lap: 1,
    last: 0,
    laps: [],
    end: null,
    rank: 0,
    aiLane: 0,
    aiWait: 0,
    braking: false,
    draft: false,
    recovery: 0,
  };
}

export class Race {
  constructor(name, model, laps, assist = true, trackObj = currentTrack) {
    this.track = trackObj;
    setTrack(trackObj.id);
    const isStage = trackObj.mode === 'stage';
    const grid = buildGrid(model);
    this.player = driver(5, name, model, isStage);
    this.all = [...grid.map(([rName, rModel], i) => driver(i, rName, rModel, isStage)), this.player];
    this.assist = assist;
    this.count = isStage ? 1 : laps;
    this.t = 0;
    this.finished = [];
    this.hits = 0;
    this.boosts = 0;
    this.spirals = 0;
    this.events = [];
    this.contacts = new Map();
    this.rank();
  }
  rank() {
    this.order = [...this.all].sort((a, b) =>
      a.end !== null || b.end !== null ? (a.end ?? Infinity) - (b.end ?? Infinity) : b.s - a.s,
    );
    this.order.forEach((a, i) => (a.rank = i + 1));
  }
  canBoost(d = this.player) {
    return d.boost <= 0 && d.spiral <= 0 && d.cd <= 0 && d.v * 3.6 >= threshold && d.end === null;
  }
  canSpiral(d = this.player) {
    return (
      d.car.spiralLife > 0 &&
      d.boost > 0 &&
      d.boost <= d.car.life - spiralDelay &&
      d.spiral <= 0 &&
      !d.spiralUsed &&
      d.end === null
    );
  }
  ignite(d = this.player) {
    if (this.canSpiral(d)) {
      d.boost = 0;
      d.spiral = d.car.spiralLife;
      d.spiralUsed = true;
      if (d === this.player) {
        this.spirals++;
        this.events.push('spiral');
      }
      return 'spiral';
    }
    if (!this.canBoost(d)) return false;
    d.boost = d.car.life;
    d.spiralUsed = false;
    if (d === this.player) {
      this.boosts++;
      this.events.push('boost');
    }
    return true;
  }
  advance(d, dt) {
    const tr = this.track;
    const len = tr.L;
    const delta = Math.max(0, Math.cos(d.yaw) * d.v * dt);
    d.s += delta;
    d.max = Math.max(d.max, d.v * 3.6);
    d.hit = Math.max(0, d.hit - dt);
    d.flash = Math.max(0, d.flash - dt);
    if (d.spiral > 0) {
      d.spiral = Math.max(0, d.spiral - dt);
      if (!d.spiral) {
        d.cd = cooldown;
        d.spiralUsed = false;
      }
    } else if (d.boost > 0) {
      d.boost = Math.max(0, d.boost - dt);
      if (!d.boost) {
        d.cd = cooldown;
        d.spiralUsed = false;
      }
    } else d.cd = Math.max(0, d.cd - dt);
    const active = d.boost > 0 || d.spiral > 0;
    d.ext = mix(d.ext, active ? 1 : 0, 1 - Math.exp(-dt * 10));
    d.spiralExt = mix(d.spiralExt, d.spiral > 0 ? 1 : 0, 1 - Math.exp(-dt * 10));
    if (d.s >= len * d.lap) {
      let cross = this.t - (d.s - len * d.lap) / Math.max(d.v, 0.001);
      d.laps.push(cross - d.last);
      d.last = cross;
      if (d.lap === this.count) {
        d.end = cross;
        this.finished.push(d);
      } else {
        d.lap++;
        if (d === this.player) this.events.push('lap');
      }
    }
  }
  human(dt, ctrl) {
    const tr = this.track;
    const d = this.player,
      m = modes[d.mode],
      c = d.car,
      p = tr.point(d.s),
      throttle = ctrl.throttle ? 1 : 0;
    d.steer = mix(
      d.steer,
      clamp(ctrl.steer || 0, -1, 1),
      1 - Math.exp(-dt * (ctrl.steer ? 9.6 : 14)),
    );
    const grip = c.grip * m.grip,
      limit = p.safe * Math.sqrt(grip / 38),
      boost = d.boost > 0,
      spiral = d.spiral > 0;
    const auto = this.assist && d.v > limit * 1.01,
      brake = !!ctrl.brake;
    d.braking = brake || auto;
    d.draft = this.all.some(
      (a) =>
        a !== d && a.end == null && a.s - d.s > 5 && a.s - d.s < 35 && Math.abs(d.x - a.x) < 1.95,
    );
    const jetBonus = spiral ? c.jet + c.spiralJet : boost ? c.jet : 0;
    const max = ((c.v * m.v + jetBonus) * (d.draft ? 1.04 : 1)) / 3.6;
    const motor = c.acc * m.acc * (d.draft ? 1.17 : 1),
      ratio = d.v / max;
    d.recovery = Math.max(0, d.recovery - dt);
    const load = (Math.abs(p.k) * d.v * d.v) / grip;
    const drive =
      clamp(1 - d.recovery * 0.92, 0.08, 1) * clamp(1 - Math.max(0, load - 0.79) * 0.53, 0.22, 1);
    const boostThrust = spiral ? 34 : boost ? 23 : 0;
    let acc =
      drive * (throttle * motor * (1.06 - 0.2 * ratio) + boostThrust) -
      (motor * 0.84 * ratio * ratio + 0.48);
    acc -= Math.min(23, Math.max(0, load - 1.18) * 9.3);
    acc -= Math.abs(d.steer) * Math.min(3, d.v * 0.035) + clamp(p.slope, -0.18, 0.18) * 9.81;
    if (auto) acc = -Math.min(c.brake * m.brake, 20 + 4 * (d.v - limit));
    if (brake) acc = -c.brake * m.brake - 3.2 * ratio;
    if (d.v > max) acc = Math.min(-9, acc);
    d.v = clamp(d.v + acc * dt, 0, Math.max(d.v, max));
    const turn = d.v * d.v * p.k,
      blend = clamp(d.v / 17, 0, 1),
      response = grip * m.steer * blend;
    const guide = this.assist ? 0.925 : 0.52;
    const restore = d.side * (this.assist ? 3.32 : 2.65) * m.damp;
    let force = d.steer * response + turn * guide - restore;
    const peak = grip * (brake ? 0.84 : 1),
      traction = clamp(force, -peak, peak);
    d.slip = mix(d.slip, clamp((Math.abs(force) - peak * 0.8) / 22, 0, 1), dt * 8);
    d.side += dt * (traction - turn);
    const cap = Math.min(0.64 * d.v, 16.5);
    d.side = clamp(d.side, -cap, cap);
    d.x += d.side * dt;
    d.yaw = mix(
      d.yaw,
      Math.atan2(d.side, Math.max(22, d.v)) * (1 + d.slip * 0.29) + d.steer * 0.068 * blend,
      1 - Math.exp(-dt * 11),
    );
    const edge = Math.max(2.6, p.w - 1.49);
    if (Math.abs(d.x) > edge) {
      const dir = Math.sign(d.x);
      d.x = edge * dir;
      if (d.hit <= 0) {
        const grazing = Math.abs(d.side) * 0.029 + Math.abs(d.yaw) * 0.27;
        const overspeed = clamp((load - 1.03) * 0.34, 0, 0.68);
        const severity = clamp(grazing + overspeed, 0.055, 0.875) * (d.mode === 2 ? 0.84 : 1);
        d.v *= 1 - severity;
        d.recovery = Math.max(d.recovery, Math.max(0, severity - 0.19) * 4.6);
        d.hit = 0.44;
        this.impact(severity);
      }
      d.side = -dir * clamp(Math.abs(d.side) * 0.58, 1, 7);
    }
  }
  impact(power) {
    if (this.player.flash > 0) return;
    this.hits++;
    this.player.flash = 0.24;
    this.events.push('hit');
    if (power > 0.22 && (this.player.boost > 0 || this.player.spiral > 0)) {
      this.player.boost = 0;
      this.player.spiral = 0;
      this.player.spiralUsed = false;
      this.player.cd = cooldown;
    }
  }
  ai(d, dt) {
    const tr = this.track;
    const p = tr.point(d.s),
      c = d.car;
    const pace = [0.989, 0.965, 1.03, 0.927, 0.979][d.id],
      future = tr.point(d.s + Math.max(8, d.v * 0.43));
    const top = c.v * 0.257 * pace,
      goal = Math.min(
        top + (d.spiral > 0 ? 40 : d.boost > 0 ? 26 : 0),
        p.ai * pace * Math.sqrt(c.grip / 38),
      );
    d.aiWait -= dt;
    const laneScale = clamp((p.w - 2.0) / 7.5, 0.4, 1.0);
    let desired =
      [-2.7, 2.6, -0.25, -4.6, 4.9][d.id] * laneScale +
      clamp(future.k * 480, -2, 2) +
      Math.sin(d.s * 0.009 + d.id) * 1.25 * laneScale;
    let v = goal;
    for (const o of this.all) {
      if (o === d || o.end != null) continue;
      const gap = gapAlong(d.s, o.s, tr);
      if (gap > 0 && gap < 44 && Math.abs(o.x - d.x) < 3.45) {
        if (d.aiWait <= 0) {
          d.aiLane = o.x + (o.x > 1 ? -4.2 : o.x < -1 ? 4.2 : d.x > o.x ? 4.2 : -4.2);
          d.aiWait = 1.4;
        }
        if (gap < 13) v = Math.min(v, Math.max(6, o.v + (gap - 9) * 1.7));
      }
    }
    if (d.aiWait > 0) desired = d.aiLane;
    if (goal > 89 && p.safe > 114 && this.canBoost(d) && (d.s + 500 * d.id) % 1490 < 130)
      this.ignite(d);
    else if (this.canSpiral(d) && d.boost < 0.85 && p.safe > 122) this.ignite(d);
    const accel = clamp(
      (v - d.v) * 3,
      -29,
      (c.acc * (0.93 - (d.v / top) * 0.58) + (d.spiral > 0 ? 26 : d.boost > 0 ? 18 : 0)) * pace,
    );
    d.braking = accel < -5;
    d.v = Math.max(0, d.v + accel * dt);
    d.side = mix(d.side, clamp((desired - d.x) * 2, -6, 6), dt * 5);
    const aiEdge = Math.max(2.2, p.w - 1.7);
    d.x = clamp(d.x + d.side * dt, -aiEdge, aiEdge);
    d.yaw = Math.atan2(d.side, d.v + 12);
  }
  contact(a, b) {
    const tr = this.track;
    const gap = gapAlong(a.s, b.s, tr);
    if (Math.abs(gap) > 5.2 || Math.abs(a.x - b.x) > 2.94) return;
    const side = Math.sign(b.x - a.x) || 1,
      dir = Math.sign(gap) || 1;
    const overX = 2.94 - Math.abs(a.x - b.x),
      overS = 5.2 - Math.abs(gap);
    const key = a.id * 10 + b.id,
      cool = (this.contacts.get(key) ?? -1) > this.t;
    if (overX < overS * 1.2) {
      a.x -= overX * 0.51 * side;
      b.x += overX * 0.51 * side;
      if (!cool) {
        const kick = clamp(1.1 + (a.side - b.side) * side * 0.65, 1.4, 7);
        a.side -= kick * side;
        b.side += kick * side;
        a.v *= 0.983;
        b.v *= 0.983;
      }
    } else {
      const front = dir > 0 ? b : a,
        back = dir > 0 ? a : b;
      const diff = Math.max(0, back.v - front.v);
      if (!cool) {
        front.v += diff * 0.37;
        back.v = Math.max(0, back.v - diff * 0.73 - 2.1);
        a.side -= side * 2.1;
        b.side += side * 2.1;
      }
      const minS = tr.mode === 'stage' ? 0 : back.lap > 1 ? (back.lap - 1) * tr.L : -70;
      back.s = Math.max(minS, back.s - overS);
    }
    if (!cool) {
      this.contacts.set(key, this.t + 0.48);
      if (b === this.player || a === this.player) this.impact(0.12);
    }
  }
  step(dt, ctrl) {
    if (this.player.end != null) return;
    this.t += dt;
    for (const d of this.all) {
      if (d.end != null) continue;
      if (d === this.player) this.human(dt, ctrl);
      else this.ai(d, dt);
      this.advance(d, dt);
    }
    for (let i = 0; i < this.all.length; i++)
      for (let j = i + 1; j < this.all.length; j++) {
        const a = this.all[i],
          b = this.all[j];
        if (a.end == null && b.end == null) this.contact(a, b);
      }
    for (const d of this.all) {
      let e = Math.max(2.6, this.track.point(d.s).w - 1.49);
      d.x = clamp(d.x, -e, e);
    }
    this.rank();
  }
}
