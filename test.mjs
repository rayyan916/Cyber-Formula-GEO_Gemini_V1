// Run with npm test. No graphics device or network connection is required.
import assert from 'node:assert/strict';
import {
  Race,
  L,
  point,
  wrap,
  street,
  hk,
  cars,
  modes,
  threshold,
  cooldown,
  spiralDelay,
  clamp,
  time,
} from './src/race.js';

const dt = 1 / 120;
const run = (r, seconds, c = {}) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) r.step(dt, c);
};
const fresh = (model = 0, assist = true) => new Race('測試車手', model, 3, assist);

assert.ok(L > 7240 && L < 7260);
assert.equal(wrap(L), 0);
assert.deepEqual(point(0), point(L));
assert.equal(street(0)[1], '英皇道');
for (const street of ['英皇道', '高士威道', '軒尼詩道', '金鐘道', '龍和道', '維園道'])
  assert(hk.sectors.some((q) => q[1] === street));
assert.equal(time(59.9998), '01:00.000');
assert.equal(cars.length, 5);
assert.equal(new Set(cars.map((v) => v.v)).size, 5);
assert.equal(new Set(modes.map((v) => v.grip)).size, 3);
for (let s = 0; s < L; s += 2) {
  const p = point(s);
  assert.ok(p.w > 8 && p.safe > 18 && Number.isFinite(p.k));
  const q = point(s + 0.5);
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.51, 'Unexpected jump at ' + s);
}
console.log('Circuit OK', L.toFixed(2), 'm,', hk.buildings.length, 'building outlines,', cars.length, 'cars');

// Base steering, braking, boost threshold, cooldown and collisions
{
  const r = fresh(),
    d = r.player;
  assert.equal(d.rank, 6);
  assert.equal(r.canBoost(), false);
  assert.equal(r.canSpiral(), false);
  assert.equal(r.ignite(), false);
  d.s = 1580;
  d.x = 0;
  run(r, 0.68, { throttle: true, steer: 1 });
  assert.ok(d.v > 10 && d.x > 1);
  const v = d.v;
  run(r, 1.4, { brake: true });
  assert.equal(d.v, 0);
  assert(d.v < v);
  d.v = (threshold - 0.01) / 3.6;
  assert.equal(r.canBoost(), false);
  d.v = (threshold + 0.01) / 3.6;
  assert.equal(r.ignite(), true);
  assert.equal(r.ignite(), false);
  run(r, 0.6, { throttle: true });
  assert.ok(d.ext > 0.94 && d.v > 78);
  assert.equal(r.canSpiral(), false); // Super Asurada 01 has no Spiral Boost
  run(r, d.car.life - 0.55, { throttle: true });
  assert.ok(d.boost === 0 && d.cd > 11 && r.ignite() === false);
  run(r, cooldown + 0.2);
  assert.equal(d.cd, 0);
  assert.ok(d.ext < 0.01);
}

// Spiral Boost tests for Nu Asurada AKF-0 (3) and Ogre AN-21 (4)
for (const modelId of [3, 4]) {
  const r = fresh(modelId, false),
    d = r.player;
  d.s = 1580;
  d.x = 0;
  d.v = (threshold + 20) / 3.6;
  assert.equal(r.ignite(), true);
  assert.equal(r.canSpiral(), false); // must wait spiralDelay
  run(r, spiralDelay + 0.05, { throttle: true });
  assert.equal(r.canSpiral(), true);
  const vBeforeSpiral = d.v;
  assert.equal(r.ignite(), 'spiral');
  assert.equal(r.spirals, 1);
  assert.ok(d.spiral > 0 && d.boost === 0);
  assert.equal(r.canSpiral(), false);
  run(r, 1.0, { throttle: true });
  assert.ok(d.v > vBeforeSpiral + 25 && d.spiralExt > 0.94);
  run(r, d.car.spiralLife, { throttle: true });
  assert.ok(d.spiral === 0 && d.cd > 10);
  // Heavy wall impact cancels Spiral Boost
  d.cd = 0;
  d.v = 90;
  d.s = 1640;
  d.x = point(d.s).w - 1.49;
  d.side = 14;
  assert.equal(r.ignite(), true);
  d.boost = d.car.life - spiralDelay - 0.1;
  assert.equal(r.ignite(), 'spiral');
  r.step(dt, { steer: 1, throttle: true });
  assert.ok(d.spiral === 0 && d.cd > 0);
}
console.log('Spiral Boost OK for Nu Asurada AKF-0 & Ogre AN-21');

{
  const r = fresh(),
    d = r.player;
  d.s = 1640;
  d.x = point(d.s).w - 1.49;
  d.v = 70;
  d.side = 14;
  assert.ok(r.ignite());
  r.step(dt, { steer: 1, throttle: true });
  assert.ok(r.hits === 1 && d.v < 60 && d.side < 0 && d.boost === 0 && d.cd > 0);
  const t = fresh(),
    car = t.player,
    other = t.all[0];
  Object.assign(other, { x: 0, s: 270, v: 21 });
  Object.assign(car, { x: 0.1, s: 266, v: 53 });
  t.contact(car, other);
  assert.ok(car.v < 45 && other.v > 21 && t.hits === 1);
  assert.ok(other.s - car.s >= 5.199);
  other.x = 1;
  other.s = 2;
  car.x = 0;
  car.s = L - 1;
  car.lap = 1;
  t.contact(other, car);
  assert.ok(other.s === 2 && car.s < L);
}
console.log('Steering, braking, boost threshold, cooldown and collisions OK');

for (const [model, count, assist] of [
  [0, 3, true],
  [1, 5, false],
  [2, 3, true],
  [3, 3, true],
  [4, 3, false],
]) {
  const race = new Race('車手', model, count, assist),
    d = race.player;
  for (let i = 0; d.end === null && i < 120 * 170 * count; i++) {
    const p = point(d.s);
    const steer = clamp(
      -d.x * 0.098 - d.side * 0.037 + p.k * d.v * d.v * (assist ? 0.002 : 0.0108),
      -1,
      1,
    );
    if ((race.canBoost() || race.canSpiral()) && p.safe > 106) race.ignite();
    race.step(dt, { throttle: true, brake: !assist && d.v > p.safe * 1.03, steer });
    if (i % 120 === 0) {
      assert.ok(Math.abs(d.x) < point(d.s).w - 1.48);
      assert.ok(d.v >= 0 && Number.isFinite(d.v) && d.lap <= count);
    }
  }
  assert.ok(d.end > 0);
  assert.equal(d.laps.length, count);
  assert.equal(d.lap, count);
  assert.equal(race.events.filter((q) => q === 'lap').length, count - 1);
  assert.equal(race.order.length, 6);
  assert.ok(race.boosts > 0);
  if (d.car.spiralLife > 0) assert.ok(race.spirals > 0);
  assert.ok(Math.abs(d.end - d.laps.reduce((a, b) => a + b, 0)) < 0.00001);
  assert.equal(race.order[d.rank - 1], d);
  assert.equal(new Set(race.all.map((q) => q.rank)).size, 6);
  const t = race.t;
  run(race, 1, { throttle: true });
  assert.equal(race.t, t);
  console.log(
    'OK',
    d.car.name,
    '|',
    count,
    'laps |',
    assist ? 'assisted' : 'manual',
    '|',
    time(d.end),
    '| P' + d.rank,
    d.car.spiralLife > 0 ? '| spirals:' + race.spirals : '',
  );
}
