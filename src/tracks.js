// Unified 3-Track Geometry & GIS Engine for Formula Geo
// Supports: 0 = Hong Kong Island North (circuit), 1 = Tokyo Shuto Expressway Wangan (circuit), 2 = Hakone Mountain Hillclimb (stage)
import hkData from './data/hk.json' with { type: 'json' };
import tokyoData from './data/tokyo_wangan.json' with { type: 'json' };
import hakoneData from './data/hakone_mountain.json' with { type: 'json' };

export { hkData as hk, hkData, tokyoData, hakoneData };

export const clamp = (x, l, h) => Math.min(h, Math.max(l, x));
export const mix = (a, b, f) => a + (b - a) * f;
const ramp = (s, a, b) => 0.5 - 0.5 * Math.cos(Math.PI * clamp((s - a) / (b - a), 0, 1));

// ---------------------------------------------------------------------------
// 0. Hong Kong Island North (Circuit, 7.25 km)
// ---------------------------------------------------------------------------
function buildHkTrack() {
  const P = hkData.center;
  const n = P.length;
  const D = [0];
  for (let i = 1; i <= n; i++) {
    D.push(D[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
  }
  const L = D[n];
  const wrap = (s) => ((s % L) + L) % L;
  const N = Math.round(L / 2);
  const ds = L / N;
  const table = [];
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds;
    while (j < n - 1 && D[j + 1] <= s) j++;
    const a = P[j];
    const b = P[(j + 1) % n];
    const f = (s - D[j]) / Math.max(1e-6, D[j + 1] - D[j]);
    const y =
      1.45 * (ramp(s, 2580, 3110) - ramp(s, 3290, 3760)) +
      6.5 * (ramp(s, 5490, 5740) - ramp(s, 5880, 6120)) +
      1.75 * (ramp(s, 6150, 6370) - ramp(s, 6450, 6660)) +
      0.12 * Math.sin((12 * Math.PI * i) / N);
    table.push({
      s,
      x: mix(a[0], b[0], f),
      y,
      z: mix(a[1], b[1], f),
      w: 9.7 + 1.1 * (ramp(s, 3680, 3960) - ramp(s, 6540, 6800)),
      bank: 0,
    });
  }
  const at = (i) => table[(i + N) % N];
  table.forEach((p, i) => {
    const u = at(i - 4),
      v = at(i + 4),
      d = Math.hypot(v.x - u.x, v.z - u.z) || 1;
    p.fx = (v.x - u.x) / d;
    p.fz = (v.z - u.z) / d;
    p.slope = (v.y - u.y) / d;
  });
  table.forEach((p, i) => {
    const a = at(i - 5),
      b = at(i + 5);
    const cross = clamp(a.fx * b.fz - a.fz * b.fx, -0.999, 0.999);
    p.k = Math.asin(cross) / (ds * 10);
    p.limit = clamp(Math.sqrt(31 / Math.max(0.0001, Math.abs(p.k))), 22, 150);
  });
  const corners = [];
  table.forEach((p, i) => {
    p.safe = p.limit;
    p.ai = p.limit;
    for (let k = 1; k <= 165; k++) {
      const b = at(i + k);
      p.safe = Math.min(p.safe, Math.sqrt(b.limit * b.limit + 2 * 20 * k * ds));
      p.ai = Math.min(p.ai, Math.sqrt(b.limit * b.limit + 2 * 17 * k * ds));
    }
    if (p.limit < 98 && p.limit <= at(i - 1).limit && p.limit < at(i + 1).limit) {
      const last = corners.at(-1);
      if (last && p.s - last.s < 72 && last.k * p.k > 0) {
        if (p.limit < last.limit) corners.pop();
        else return;
      }
      corners.push(p);
    }
  });
  function point(s, r = 0) {
    const fi = wrap(s) / ds,
      i = fi | 0,
      f = fi - i,
      p = at(i),
      q = at(i + 1);
    const fx = mix(p.fx, q.fx, f),
      fz = mix(p.fz, q.fz, f);
    return {
      x: mix(p.x, q.x, f) - r * fz,
      y: mix(p.y, q.y, f),
      z: mix(p.z, q.z, f) + r * fx,
      fx,
      fz,
      slope: p.slope,
      k: p.k,
      w: p.w,
      bank: 0,
      safe: p.safe,
      ai: p.ai,
    };
  }
  function street(s) {
    const d = wrap(s),
      rows = hkData.sectors;
    let i = rows.length - 1;
    while (i > 0 && rows[i][0] > d) i--;
    return rows[i];
  }
  function bend(s) {
    const d = wrap(s);
    const c = corners.find((c) => c.s >= d - 6) || corners[0];
    return { length: c.s - d + (c.s < d - 6 ? L : 0), k: c.k, limit: c.limit };
  }
  function localToWgs(x, z) {
    return {
      lat: 22.28 - z / 110742,
      lon: 114.16 + x / 103053,
    };
  }
  return {
    id: 'hk',
    index: 0,
    name: '香港島北街道賽道',
    shortName: '香港島北',
    enName: 'HONG KONG ISLAND NORTH',
    bylineTag: 'HONG KONG',
    subtitle: '日間海濱街道賽 · 金鐘 → 灣仔 → 銅鑼灣 → 天后',
    mode: 'circuit',
    lapOptions: [3, 5, 10, 15],
    defaultLaps: 3,
    mapsUrl: 'https://www.google.com/maps/@22.28057,114.17867,15z?hl=zh-HK',
    downloadName: 'hk.json',
    projection: 'x=(lon-114.16)*103053; z=(22.28-lat)*110742',
    data: hkData,
    L,
    wrap,
    point,
    street,
    bend,
    localToWgs,
  };
}

// ---------------------------------------------------------------------------
// 1. Tokyo Shuto Expressway · Wangan (Circuit, 14.01 km)
// ---------------------------------------------------------------------------
function buildTokyoTrack() {
  const P = tokyoData.center; // [x, z, y, halfWidth, bank]
  const n = P.length;
  const D = [0];
  for (let i = 1; i <= n; i++) {
    const a = P[i - 1];
    const b = P[i % n];
    D.push(D[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = D[n];
  const wrap = (s) => ((s % L) + L) % L;
  const N = Math.round(L / 2);
  const ds = L / N;
  const table = [];
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds;
    while (j < n - 1 && D[j + 1] <= s) j++;
    const a = P[j];
    const b = P[(j + 1) % n];
    const segLen = Math.max(1e-6, D[j + 1] - D[j]);
    const f = clamp((s - D[j]) / segLen, 0, 1);
    table.push({
      s,
      x: mix(a[0], b[0], f),
      y: mix(a[2], b[2], f),
      z: mix(a[1], b[1], f),
      w: mix(a[3], b[3], f),
      bank: mix(a[4] || 0, b[4] || 0, f),
      fx: 0,
      fz: 1,
      slope: 0,
      k: 0,
      limit: 140,
      safe: 140,
      ai: 140,
    });
  }
  const at = (i) => table[(i + N) % N];
  for (let i = 0; i < N; i++) {
    const u = at(i - 4),
      v = at(i + 4),
      d = Math.hypot(v.x - u.x, v.z - u.z) || 1;
    table[i].fx = (v.x - u.x) / d;
    table[i].fz = (v.z - u.z) / d;
    table[i].slope = (v.y - u.y) / d;
  }
  for (let i = 0; i < N; i++) {
    const a = at(i - 5),
      b = at(i + 5);
    const cross = clamp(a.fx * b.fz - a.fz * b.fx, -0.999, 0.999);
    table[i].k = Math.asin(cross) / (ds * 10);
    table[i].limit = clamp(Math.sqrt(28.5 / Math.max(0.0001, Math.abs(table[i].k))), 24, 152);
  }
  const corners = [];
  for (let i = 0; i < N; i++) {
    const p = table[i];
    p.safe = p.limit;
    p.ai = p.limit;
    for (let k = 1; k <= 175; k++) {
      const b = at(i + k);
      p.safe = Math.min(p.safe, Math.sqrt(b.limit * b.limit + 2 * 18.5 * k * ds));
      p.ai = Math.min(p.ai, Math.sqrt(b.limit * b.limit + 2 * 16.0 * k * ds));
    }
    if (p.limit < 105 && p.limit <= at(i - 1).limit && p.limit < at(i + 1).limit) {
      const last = corners.at(-1);
      if (last && p.s - last.s < 85 && last.k * p.k > 0) {
        if (p.limit < last.limit) corners.pop();
        else continue;
      }
      corners.push(p);
    }
  }
  function point(s, r = 0) {
    const fi = wrap(s) / ds;
    const i = Math.floor(fi) % N;
    const f = fi - Math.floor(fi);
    const p = at(i);
    const q = at(i + 1);
    const fx = mix(p.fx, q.fx, f);
    const fz = mix(p.fz, q.fz, f);
    const fl = Math.hypot(fx, fz) || 1;
    const nfx = fx / fl;
    const nfz = fz / fl;
    const bank = mix(p.bank, q.bank, f);
    return {
      x: mix(p.x, q.x, f) - r * nfz,
      y: mix(p.y, q.y, f) + r * Math.sin(bank),
      z: mix(p.z, q.z, f) + r * nfx,
      fx: nfx,
      fz: nfz,
      slope: mix(p.slope, q.slope, f),
      k: mix(p.k, q.k, f),
      w: mix(p.w, q.w, f),
      bank,
      safe: p.safe,
      ai: p.ai,
    };
  }
  function street(s) {
    const d = wrap(s),
      rows = tokyoData.sectors;
    let i = rows.length - 1;
    while (i > 0 && rows[i][0] > d) i--;
    return [rows[i][0], rows[i][1]];
  }
  function bend(s) {
    if (!corners.length) return { length: 999, k: 0, limit: 140 };
    const d = wrap(s);
    const c = corners.find((c) => c.s >= d - 6) || corners[0];
    return { length: c.s - d + (c.s < d - 6 ? L : 0), k: c.k, limit: c.limit };
  }
  function localToWgs(x, z) {
    return {
      lat: tokyoData.origin.lat - z / tokyoData.origin.mPerLat,
      lon: tokyoData.origin.lon + x / tokyoData.origin.mPerLon,
    };
  }
  const isTunnel = (s) => {
    const d = wrap(s);
    return d >= tokyoData.tunnelSpan[0] && d <= tokyoData.tunnelSpan[1];
  };
  const isBridge = (s) => {
    const d = wrap(s);
    return d >= tokyoData.bridgeSpan[0] && d <= tokyoData.bridgeSpan[1];
  };
  return {
    id: 'tokyo',
    index: 1,
    name: '日本東京首都高速公路賽',
    shortName: '東京首都高速',
    enName: 'TOKYO SHUTO EXPRESSWAY · WANGAN',
    bylineTag: 'TOKYO WANGAN',
    subtitle: '20:00 雨後夜景 · 彩虹大橋 → C1 東京鐵塔 → 東京港海底隧道',
    mode: 'circuit',
    lapOptions: [1, 3, 5, 10],
    defaultLaps: 3,
    mapsUrl: 'https://www.google.com/maps/@35.6355,139.7605,14z?hl=zh-HK',
    downloadName: 'tokyo_wangan.json',
    projection: `x=(lon-${tokyoData.origin.lon})*${tokyoData.origin.mPerLon}; z=(${tokyoData.origin.lat}-lat)*${tokyoData.origin.mPerLat}`,
    data: tokyoData,
    L,
    wrap,
    point,
    street,
    bend,
    localToWgs,
    isTunnel,
    isBridge,
  };
}

// ---------------------------------------------------------------------------
// 2. Hakone Mountain Hillclimb (Point-to-Point Stage, 12.39 km)
// ---------------------------------------------------------------------------
function buildHakoneTrack() {
  const spinePts = hakoneData.spine; // [x, y, z, halfWidth, bank]
  const segS = [0];
  const segLen = [];
  let acc = 0;
  for (let i = 0; i < spinePts.length - 1; i++) {
    const a = spinePts[i];
    const b = spinePts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    segLen.push(d);
    acc += d;
    segS.push(acc);
  }
  const L = acc;
  const wrap = (s) => clamp(s, 0, L);

  function rawPoint(s, r = 0) {
    const sc = clamp(s, 0, L);
    let lo = 0,
      hi = segLen.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (segS[mid + 1] <= sc) lo = mid + 1;
      else hi = mid;
    }
    const a = spinePts[lo];
    const b = spinePts[Math.min(lo + 1, spinePts.length - 1)];
    const dl = segLen[lo] || 1;
    const f = clamp((sc - segS[lo]) / dl, 0, 1);

    const cx = mix(a[0], b[0], f);
    const cy = mix(a[1], b[1], f);
    const cz = mix(a[2], b[2], f);
    const w = mix(a[3], b[3], f);
    const bank = mix(a[4] || 0, b[4] || 0, f);

    const prev = spinePts[Math.max(0, lo - 1)];
    const next = spinePts[Math.min(spinePts.length - 1, lo + 2)];
    const dx = mix(b[0] - prev[0], next[0] - a[0], f);
    const dy = mix(b[1] - prev[1], next[1] - a[1], f);
    const dz = mix(b[2] - prev[2], next[2] - a[2], f);
    const len3 = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len3;
    const ty = dy / len3;
    const tz = dz / len3;

    const hLen = Math.hypot(tx, tz) || 1;
    const fx = tx / hLen;
    const fz = tz / hLen;
    const rx = -fz;
    const rz = fx;
    const ry = Math.sin(bank);

    return {
      x: cx + rx * r,
      y: cy + ry * r,
      z: cz + rz * r,
      cx,
      cy,
      cz,
      tx,
      ty,
      tz,
      rx,
      ry,
      rz,
      fx,
      fz,
      slope: ty / Math.max(0.25, hLen),
      w,
      bank,
      grade: ty,
      yaw: Math.atan2(tx, tz),
      s: sc,
    };
  }

  function rawCurvature(s) {
    const s1 = clamp(s - 6, 0, L);
    const s2 = clamp(s + 6, 0, L);
    const p1 = rawPoint(s1, 0);
    const p2 = rawPoint(s2, 0);
    const cross = p1.tx * p2.tz - p1.tz * p2.tx;
    const dot = p1.tx * p2.tx + p1.tz * p2.tz;
    return Math.atan2(cross, dot) / Math.max(4, s2 - s1);
  }

  // Build 2m lookahead table for safe corner speeds, AI braking & turn warnings
  const N = Math.round(L / 2);
  const ds = L / N;
  const table = [];
  for (let i = 0; i <= N; i++) {
    const s = i * ds;
    const p = rawPoint(s, 0);
    const k = rawCurvature(s);
    const limit = clamp(Math.sqrt(26.5 / Math.max(0.0001, Math.abs(k))), 21, 138);
    table.push({ s, k, limit, safe: limit, ai: limit });
  }
  const corners = [];
  for (let i = 0; i <= N; i++) {
    const p = table[i];
    for (let step = 1; step <= 165 && i + step <= N; step++) {
      const b = table[i + step];
      p.safe = Math.min(p.safe, Math.sqrt(b.limit * b.limit + 2 * 18.5 * step * ds));
      p.ai = Math.min(p.ai, Math.sqrt(b.limit * b.limit + 2 * 15.5 * step * ds));
    }
    if (
      i > 0 &&
      i < N &&
      p.limit < 92 &&
      p.limit <= table[i - 1].limit &&
      p.limit < table[i + 1].limit
    ) {
      const last = corners.at(-1);
      if (last && p.s - last.s < 65 && last.k * p.k > 0) {
        if (p.limit < last.limit) corners.pop();
        else continue;
      }
      corners.push(p);
    }
  }

  function point(s, r = 0) {
    const p = rawPoint(s, r);
    const idx = clamp(Math.round(p.s / ds), 0, N);
    const row = table[idx];
    p.k = row.k;
    p.safe = row.safe;
    p.ai = row.ai;
    return p;
  }

  function street(s) {
    const sc = clamp(s, 0, L);
    const rows = hakoneData.sectors;
    let cur = rows[0];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] <= sc) cur = rows[i];
      else break;
    }
    return [cur[0], cur[2]];
  }

  function bend(s) {
    const d = clamp(s, 0, L);
    const c = corners.find((c) => c.s >= d - 4);
    if (!c) return { length: 9999, k: 0, limit: 138 };
    return { length: Math.max(0, c.s - d), k: c.k, limit: c.limit };
  }

  function localToWgs(x, z) {
    const o = hakoneData.origin;
    return {
      lat: o.lat - z / o.mPerDegLat,
      lon: o.lon + x / o.mPerDegLon,
    };
  }

  return {
    id: 'hakone',
    index: 2,
    name: '日本箱根山路賽',
    shortName: '箱根山路',
    enName: 'HAKONE MOUNTAIN HILLCLIMB',
    bylineTag: 'HAKONE HILLCLIMB',
    subtitle: '清晨微霧爬坡賽 · 箱根湯本 96m → 最高點 874m → 蘆之湖 723m',
    mode: 'stage',
    lapOptions: [1],
    defaultLaps: 1,
    mapsUrl: 'https://www.google.com/maps/@35.225,139.060,13z?hl=zh-HK',
    downloadName: 'hakone_mountain.json',
    projection: `x=(lon-${hakoneData.origin.lon})*${hakoneData.origin.mPerDegLon}; z=(${hakoneData.origin.lat}-lat)*${hakoneData.origin.mPerDegLat}`,
    data: hakoneData,
    L,
    wrap,
    point,
    street,
    bend,
    localToWgs,
    rawCurvature,
  };
}

export const HK_TRACK = buildHkTrack();
export const TOKYO_TRACK = buildTokyoTrack();
export const HAKONE_TRACK = buildHakoneTrack();
export const TRACKS = [HK_TRACK, TOKYO_TRACK, HAKONE_TRACK];

// Direct per-track exports for the 3 independent 3D world builders
export const hkL = HK_TRACK.L;
export const hkPoint = HK_TRACK.point;

export const tokyoL = TOKYO_TRACK.L;
export const tokyoPoint = TOKYO_TRACK.point;
export const tokyoIsTunnel = TOKYO_TRACK.isTunnel;
export const tokyoIsBridge = TOKYO_TRACK.isBridge;

export const hakoneL = HAKONE_TRACK.L;
export const hakonePoint = HAKONE_TRACK.point;
export const hakoneCurvature = HAKONE_TRACK.rawCurvature;
