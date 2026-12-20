import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TRACKS, Race, cars, setTrack, getTrack } from './src/race.js';

// 1. Verify 8 cars & GLB assets
assert.equal(cars.length, 8, 'Expected 8 cars');
const expectedNames = [
  'Super Asurada 01',
  'Superion GTR',
  'Stealth Jaguar Z-7',
  '新阿斯拉達 AKF-0',
  '凰呀 AN-21',
  '伊修薩克 007',
  'Zenith Asurada AKF-0/G',
  '鳳・凰呀 AA-1',
];
assert.deepEqual(
  cars.map((c) => c.name),
  expectedNames,
  'Car lineup names mismatch',
);

const glbFiles = [
  'Nu_Asurada_AKF_0.glb',
  'Ogre_AN_21.glb',
  'Issuxark_007.glb',
  'Zenith_Asurada_AKF_S0G.glb',
  'Hou_Ogre_AA1.glb',
];
for (const f of glbFiles) {
  assert.ok(fs.existsSync(f), `Missing GLB file: ${f}`);
  assert.ok(fs.statSync(f).size > 1_000_000, `GLB file too small: ${f}`);
}

// 2. Verify 3 tracks geometry & sampling
assert.equal(TRACKS.length, 3, 'Expected 3 tracks');
assert.deepEqual(
  TRACKS.map((t) => t.name),
  ['香港島北街道賽道', '日本東京首都高速公路賽', '日本箱根山路賽'],
);

for (const tr of TRACKS) {
  setTrack(tr.id);
  assert.equal(getTrack().id, tr.id);
  assert.ok(tr.L > 5000 && tr.L < 20000, `Unexpected track length for ${tr.id}: ${tr.L}`);
  for (let frac = 0; frac <= 1; frac += 0.1) {
    const s = frac * tr.L;
    const p = tr.point(s, 0);
    for (const k of ['x', 'y', 'z', 'fx', 'fz', 'slope', 'k', 'w', 'safe', 'ai']) {
      assert.ok(Number.isFinite(p[k]), `Non-finite ${k} at ${tr.id} s=${s}`);
    }
    const wgs = tr.localToWgs(p.x, p.z);
    assert.ok(Number.isFinite(wgs.lat) && Number.isFinite(wgs.lon), `Invalid WGS for ${tr.id}`);
    const st = tr.street(s);
    assert.ok(st && typeof st[1] === 'string' && st[1].length > 0, `Invalid street for ${tr.id}`);
    const bd = tr.bend(s);
    assert.ok(Number.isFinite(bd.length) && Number.isFinite(bd.limit), `Invalid bend for ${tr.id}`);
  }
}

// 3. Simulate Boost & Spiral Boost on new cars across all 3 tracks
for (const [trackId, carIdx, expectSpiral] of [
  ['hk', 5, false], // Issuxark 007 on HK
  ['tokyo', 6, true], // Zenith Asurada AKF-0/G on Tokyo
  ['hakone', 7, true], // Hou-Ogre AA-1 on Hakone
]) {
  const tr = setTrack(trackId);
  const race = new Race('TEST', carIdx, 1, true, tr);
  if (tr.mode === 'stage') {
    for (const d of race.all) {
      assert.ok(d.s >= 5, `Stage grid start should be >= 5m, got ${d.s}`);
    }
  }
  // Accelerate for 8 seconds
  for (let i = 0; i < 120 * 8; i++) {
    race.step(1 / 120, { throttle: true, brake: false, steer: 0 });
  }
  assert.ok(race.player.v * 3.6 > 220, `Car ${carIdx} failed to reach boost speed on ${trackId}`);
  const bRes = race.ignite();
  assert.equal(bRes, true, `Boost failed on ${trackId}`);
  // Step 0.5s to clear spiralDelay
  for (let i = 0; i < 60; i++) {
    race.step(1 / 120, { throttle: true, brake: false, steer: 0 });
  }
  const sRes = race.ignite();
  assert.equal(
    sRes,
    expectSpiral ? 'spiral' : false,
    `Spiral boost mismatch for car ${carIdx} on ${trackId}`,
  );
  // Step another 10 seconds to ensure physics stability
  for (let i = 0; i < 120 * 10; i++) {
    race.step(1 / 120, { throttle: true, brake: false, steer: 0 });
  }
  assert.ok(Number.isFinite(race.player.s) && Number.isFinite(race.player.x));
}

// 4. Verify bundled index.html integrity
const html = fs.readFileSync('index.html', 'utf8');
assert.ok(html.length > 5_000_000, 'index.html unexpectedly small');
for (const token of [
  '伊修薩克 007',
  'Zenith Asurada AKF-0/G',
  '鳳・凰呀 AA-1',
  '日本東京首都高速公路賽',
  '日本箱根山路賽',
  'Issuxark_007.glb',
  'Zenith_Asurada_AKF_S0G.glb',
  'Hou_Ogre_AA1.glb',
]) {
  assert.ok(html.includes(token), `index.html missing expected token: ${token}`);
}

console.log('ALL TESTS PASSED: 8 Cars x 3 Tracks verified!');
