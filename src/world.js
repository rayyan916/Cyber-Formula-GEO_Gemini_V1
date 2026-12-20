// Street circuit. The building lots, parks, shoreline, streets and race path
// share one horizontal metre grid. Distant surfaces are spatially batched.
import * as T from 'three';
import { hk, point, L, clamp, mix } from './race.js';
import skyURL from './sky.webp';
import facesURL from './facade.webp';
const pi = Math.PI;
let seed = 89119;
function rng() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const colors = new Map(),
  cc = (x) => {
    if (!colors.has(x)) colors.set(x, new T.Color(x).toArray());
    return colors.get(x);
  };
const mat = (conf = {}) => new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false, ...conf });
export function canvasTex(w, h, fn) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  fn(a.getContext('2d'), w, h);
  const m = new T.CanvasTexture(a);
  m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 4;
  m.wrapS = m.wrapT = T.RepeatWrapping;
  return m;
}
class Batch {
  constructor() {
    this.p = [];
    this.c = [];
    this.t = [];
    this.i = [];
  }
  quad(a, b, c, d, col, u = 1, v = 1, ox = 0, oy = 0, top = col) {
    const base = this.p.length / 3,
      l = cc(col),
      h = cc(top);
    this.p.push(...a, ...b, ...c, ...d);
    this.c.push(...l, ...l, ...h, ...h);
    this.t.push(ox, oy, ox + u, oy, ox + u, oy + v, ox, oy + v);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  draw(g, m) {
    if (!this.i.length) return;
    let geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2));
    geo.setIndex(this.i);
    let o = new T.Mesh(geo, m);
    g.add(o);
    return o;
  }
  wall(x, z, X, Z, a, b, c, u = 1, v = 1, tt = c) {
    this.quad([x, a, z], [X, a, Z], [X, b, Z], [x, b, z], c, u, v, 0, 0, tt);
  }
  block(p, dx, h, dz, color) {
    let [x, y, z] = p;
    let q = [
      [x - dx / 2, z - dz / 2],
      [x + dx / 2, z - dz / 2],
      [x + dx / 2, z + dz / 2],
      [x - dx / 2, z + dz / 2],
    ];
    for (let j = 0; j < 4; j++) this.wall(...q[j], ...q[(j + 1) % 4], y, y + h, color);
    this.quad(...q.map((v) => [v[0], y + h, v[1]]), color);
  }
}
export async function loadTextures() {
  const loader = new T.TextureLoader();
  const [sky, faces] = await Promise.all([skyURL, facesURL].map((url) => loader.loadAsync(url)));
  for (let tx of [sky, faces]) {
    tx.colorSpace = T.SRGBColorSpace;
    tx.wrapS = T.RepeatWrapping;
    tx.anisotropy = 4;
  }
  return { sky, faces };
}
function textureBank(faces) {
  const walls = Array.from({ length: 8 }, (_, j) =>
    mat({
      map: canvasTex(256, 512, (c, w, h) => {
        let img = faces.image,
          sw = img.width / 4,
          sh = img.height / 2;
        c.drawImage(img, sw * (j % 4) + 3, sh * (j >> 2) + 3, sw - 6, sh - 6, 0, 0, w, h);
      }),
      vertexColors: true,
    }),
  );
  const road = canvasTex(1024, 1024, (c, w, h) => {
    let im = c.createImageData(w, h),
      d = im.data;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        let f = x / w,
          dist = Math.abs(f - 0.5),
          r = rng(),
          gr = (r - 0.5) * 26 + (rng() - 0.5) * 15 + (r > 0.991 ? 32 : 0);
        const l =
          68 +
          5 * Math.cos(13 * pi * f) +
          4 * Math.sin(53 * pi * f) +
          gr -
          21 * Math.pow(2 * dist, 7) +
          Math.sin(y * 0.00614) * 5;
        d[i] = l * 0.91;
        d[i + 1] = l;
        d[i + 2] = l * 1.155;
        d[i + 3] = 255;
      }
    c.putImageData(im, 0, 0);
    for (let i = 0; i < 2300; i++) {
      let x = rng() * w;
      c.fillStyle = rng() > 0.56 ? '#030f1f11' : '#b1cfed0e';
      c.fillRect(x, rng() * h, rng() * 2 + 1, rng() * 77);
    }
    for (let i = 0; i < 10; i++) {
      const x = rng() * w,
        g = c.createLinearGradient(x - 32, 0, x + 32, 0);
      g.addColorStop(0, '#0d152100');
      g.addColorStop(0.5, '#060d2026');
      g.addColorStop(1, '#060d2000');
      c.fillStyle = g;
      c.fillRect(x - 32, 0, 64, h);
    }
    for (let f of [0.024, 0.976]) {
      c.fillStyle = '#eee6d3';
      c.fillRect(f * w - 3, 0, 6, h);
    }
    for (let f of [0.257, 0.5, 0.743]) {
      c.fillStyle = '#e4e2da';
      for (let j = 0; j < 2; j++) c.fillRect(f * w - 3, j * 512 + 122, 6, 172);
    }
    for (let i = 0; i < 4; i++) {
      let x = i > 1 ? w - 94 : 22,
        y = 192 + 512 * (i % 2);
      c.save();
      c.translate(x, y);
      c.scale(0.41, 1.55);
      let g = c.createRadialGradient(0, 0, 0, 0, 0, 126);
      g.addColorStop(0, i % 2 ? '#ffae6238' : '#d2eeff40');
      g.addColorStop(1, '#f5cb8000');
      c.fillStyle = g;
      c.fillRect(-126, -126, 252, 252);
      c.restore();
    }
  });
  const logo = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#092544';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff6139';
    c.fillRect(0, 0, 318, h);
    c.fillStyle = 'white';
    c.font = 'italic 900 75px Race,Arial';
    c.fillText('GEO', 54, 92);
    c.font = 'italic 900 73px Han, sans-serif';
    c.fillText('HONG KONG  /  香港', 358, 91, 622);
    c.fillStyle = '#57e3ff';
    c.fillRect(318, 0, 706, 6);
  });
  const wire = canvasTex(256, 128, (c, w, h) => {
    c.lineWidth = 1.7;
    c.strokeStyle = '#afc5da91';
    c.beginPath();
    for (let i = -128; i < 512; i += 12) {
      c.moveTo(i, 0);
      c.lineTo(i - 68, 128);
      c.moveTo(i, 0);
      c.lineTo(i + 68, 128);
    }
    c.stroke();
    c.fillStyle = '#354159';
    c.fillRect(0, 0, 5, h);
    c.fillRect(0, 0, w, 5);
    c.fillRect(0, h - 4, w, 4);
    c.fillStyle = '#ffc581';
    c.fillRect(0, 0, 3, h);
  });
  const tree = canvasTex(384, 384, (c, w, h) => {
    c.lineWidth = 10;
    c.strokeStyle = '#342e2c';
    c.beginPath();
    c.moveTo(w / 2, h);
    c.lineTo(w / 2, 100);
    c.stroke();
    for (let j = 0; j < 145; j++) {
      let a = rng() * pi * 2,
        r = Math.sqrt(rng()),
        x = w / 2 + Math.cos(a) * r * 153,
        y = 153 + Math.sin(a) * r * 129;
      c.strokeStyle = '#2c3034';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(w / 2, 242);
      c.lineTo(x, y);
      c.stroke();
    }
    for (let j = 0; j < 460; j++) {
      let a = rng() * pi * 2,
        r = Math.sqrt(rng()),
        x = w / 2 + Math.cos(a) * r * 153,
        y = 153 + Math.sin(a) * r * 124;
      let l = (1 - y / 334) * 85 + rng() * 29;
      for (let i = 0; i < 56; i++) {
        const k = l + rng() * 22;
        c.fillStyle =
          'rgb(' +
          Math.round(k * 0.67) +
          ',' +
          Math.round(k + 16) +
          ',' +
          Math.round(k * 0.71 + 13) +
          ')';
        c.beginPath();
        c.ellipse(
          x + (rng() - 0.5) * 49,
          y + (rng() - 0.5) * 39,
          2 + rng() * 3,
          2 + rng() * 6,
          a,
          0,
          pi * 2,
        );
        c.fill();
      }
    }
  });
  const strip = canvasTex(512, 512, (c, w, h) => {
    const words = [
      '海景冰室',
      '灣仔電器',
      '香港書城',
      '金鐘廣場',
      '明華藥房',
      '百樂酒家',
      '利東珠寶',
      '港島銀行',
    ];
    for (let j = 0; j < 8; j++) {
      c.fillStyle = [
        '#bf161e',
        '#007779',
        '#12538c',
        '#963231',
        '#308970',
        '#c94d0d',
        '#74213e',
        '#1a3860',
      ][j];
      c.fillRect(0, j * 64, w, 64);
      c.fillStyle = '#ffe9aa';
      c.font = 'bold 48px Han, sans-serif';
      c.fillText(words[j].split('').join('  '), 114, 51 + j * 64);
      c.fillRect(0, j * 64 + 2, w, 3);
      c.fillStyle = '#fef8d6';
      c.fillRect(8, j * 64 + 12, 46, 43);
      c.fillRect(w - 54, j * 64 + 12, 46, 43);
    }
  });
  const watermark = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#244760';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 12000; j++) {
      c.fillStyle = ['#9fc3e534', '#ffbe8629', '#0a203846', '#edeaff26'][j % 4];
      c.fillRect(rng() * 512, rng() * 512, rng() * 19, 1 + rng());
    }
  });
  const map = (m, opts = {}) => mat({ map: m, vertexColors: true, ...opts });
  return {
    walls,
    post: mat({ vertexColors: true }),
    road: map(road),
    barrier: map(logo),
    fence: map(wire, { alphaTest: 0.29 }),
    tree: map(tree, { alphaTest: 0.39 }),
    shop: map(strip, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    water: map(watermark),
  };
}
function populateCity(g, mt) {
  const parts = new Map();
  function block(x, z) {
    const id = Math.floor(x / 295) + '/' + Math.floor(z / 295);
    if (!parts.has(id)) parts.set(id, { solid: new Batch(), street: new Batch(), walls: new Map() });
    return parts.get(id);
  }
  for (const row of hk.buildings) {
    const h = row[0],
      x = row[1],
      z = row[2],
      b = block(x, z),
      type = (h > 81 || rng() < 0.32 ? 4 : 0) + Math.floor(rng() * 4);
    if (!b.walls.has(type)) b.walls.set(type, new Batch());
    let wall = b.walls.get(type),
      area = 0;
    for (let i = 1; i < row.length; i += 2) {
      const j = i + 2 < row.length ? i + 2 : 1;
      area += row[i] * row[j + 1] - row[j] * row[i + 1];
    }
    const facing = area > 0 ? -1 : 1;
    const base = type < 4 ? 4.15 : 5.7;
    for (let i = 1; i < row.length; i += 2) {
      const j = i + 2 < row.length ? i + 2 : 1,
        [x1, z1, x2, z2] = [row[i], row[i + 1], row[j], row[j + 1]];
      let width = Math.hypot(x2 - x1, z2 - z1);
      if (width < 0.6) continue;
      const u = Math.max(1, Math.round(width / (type < 4 ? 14 : 20))),
        v = Math.max(0.23, (h - base) / 24);
      const tint = clamp(0.6 + ((x2 - x1) * 0.18) / width + ((z2 - z1) * 0.21) / width, 0.33, 1);
      const color = new T.Color(tint * 0.92, tint * 0.96, tint).getHex();
      wall.wall(x1, z1, x2, z2, base, h, color, u, v, 0xf2edff);
      wall.wall(x1, z1, x2, z2, -1, base, 0x3e4564, u, 0.27, 0xd2dcee);
      b.solid.wall(x1, z1, x2, z2, base - 0.26, base, 0x172338, 1, 1, 0x495576);
      if (width > 4 && rng() < 0.69 && h > 12 && h < 77 && z > -650 && z < 450) {
        const j = Math.floor(rng() * 8);
        b.street.quad(
          [x1, 2.66, z1],
          [x2, 2.66, z2],
          [x2, base, z2],
          [x1, base, z1],
          0xffffff,
          facing * Math.max(1, Math.round(width / 13)),
          0.122,
          0,
          j / 8,
        );
      }
      if (width > 17 && h > 90)
        b.solid.wall(x1, z1, x2, z2, h, h + 0.73, rng() > 0.52 ? 0x8fd4ff : 0xffc9a7);
    }
  }
  for (let b of parts.values()) {
    b.solid.draw(g, mt.post);
    b.street.draw(g, mt.shop);
    for (let [j, w] of b.walls) w.draw(g, mt.walls[j]);
  }
}
function landmarks(g, m) {
  const s = new Batch(),
    glass = new Batch(),
    silver = new Batch();
  // Fan-shaped convention centre roof, harbour skyline and signature cross-braces.
  const tower = (x, z, r, h, n, start = 0, kind = 0) => {
    for (let i = 0; i < n; i++) {
      const p = (k) => [
          x + r * Math.cos(start + (k * 2 * pi) / n),
          z + r * Math.sin(start + (k * 2 * pi) / n),
        ],
        a = p(i),
        b = p(i + 1);
      let height = kind === 1 ? 291 : h;
      glass.wall(
        ...a,
        ...b,
        -2,
        height,
        0x8cb5ef,
        Math.max(1, Math.floor(14 / n)),
        height / 29,
        0xfff1ed,
      );
      s.block([a[0], 0, a[1]], 1.35, height, 1.35, kind ? 0xf0edff : 0x75acdc);
      if (kind === 1) {
        for (let y = 5; y < height - 5; y += 53) {
          const end = Math.min(y + 53, height);
          for (let [u, v] of [
            [a, b],
            [b, a],
          ])
            s.quad(
              [u[0], y, u[1]],
              [u[0], y + 2.15, u[1]],
              [v[0], end + 2.15, v[1]],
              [v[0], end, v[1]],
              0xf4fdff,
            );
        }
      }
    }
  };
  tower(161, 81, 44, 289, 4, 0, 1);
  tower(-75, -580, 38, 401, 12, pi / 12);
  tower(-75, -580, 30, 415, 12, pi / 12);
  for (const x of [154, 168]) s.block([x, 288, 81], 1.45, 78, 1.45, 0xdcf8ff);
  tower(1405, 0, 38, 284, 6, pi / 6);
  tower(1405, 0, 24, 308, 6);
  tower(1405, 0, 14, 320, 6);
  s.block([1405, 314, 0], 1.2, 60, 1.2, 0xffc568);
  for (let j = 0; j < 24; j++) {
    function arc(i, t) {
      let a = (pi * i) / 24;
      return [
        1222 + 150 * Math.cos(a),
        42 + 28 * Math.sin(a) + 12 * t * Math.sin(2 * a),
        -367 + 74 * t - 108 * Math.sin(a),
      ];
    }
    const a = arc(j, 0),
      b = arc(j + 1, 0),
      c = arc(j + 1, 1),
      d = arc(j, 1);
    silver.quad(a, b, c, d, 0xd0e3ea);
    s.quad(a, b, [b[0], b[1] - 3, b[2]], [a[0], a[1] - 3, a[2]], 0xffe4b8);
    glass.quad([a[0], -1, a[2]], [b[0], -1, b[2]], b, a, 0x79b5cd, 1, 2);
  }
  for (let i = 0; i < 48; i++) {
    const arc = (r, n) => [25 + r * Math.cos((n * pi) / 24), 31 + r * Math.sin((n * pi) / 24), -605];
    s.quad(arc(29, i), arc(29, i + 1), arc(30, i + 1), arc(30, i), 0xff5062);
    if (i % 2 === 0) {
      s.block(arc(29, i), 2.7, 2.7, 2.7, 0xffd8c4);
      s.quad(arc(0, i), arc(0, i + 1), arc(29, i + 0.15), arc(29, i), 0xe0c9bb);
    }
  }
  const water = new Batch();
  water.quad(
    [-3900, -2, -2800],
    [6900, -2, -2800],
    [6900, -2, 2350],
    [-3900, -2, 2350],
    0xffffff,
    169,
    68,
  );
  water.draw(g, m.water);
  // Draw each harbourfront section back to the hillside, leaving open water on its seaward side.
  for (const row of hk.coast) {
    if (row[0][1] < -1600 || row[0][0] < -1900 || row[0][0] > 5500) continue;
    for (let i = 1; i < row.length; i++) {
      let [x, z] = row[i - 1],
        [X, Z] = row[i];
      if (Math.min(z, Z) < -1510 || Math.abs(x - X) > 1600) continue;
      if (x > X) s.quad([x, -0.25, z], [X, -0.25, Z], [X, -0.25, 1700], [x, -0.25, 1700], 0x343f50);
      s.wall(x, z, X, Z, -1.9, 0.2, 0x4e5664);
    }
  }
  for (let p of hk.roads)
    for (let i = 2; i < p.length; i += 2) {
      let x = p[i - 2],
        z = p[i - 1],
        X = p[i],
        Z = p[i + 1],
        d = Math.hypot(x - X, z - Z);
      if (!d) continue;
      const k = ((z - Z) * 3.8) / d,
        t = ((X - x) * 3.8) / d;
      s.quad(
        [x + k, -0.14, z + t],
        [X + k, -0.14, Z + t],
        [X - k, -0.14, Z - t],
        [x - k, -0.14, z - t],
        0x535766,
      );
    }
  s.draw(g, m.post);
  glass.draw(g, m.walls[6]);
  silver.draw(g, m.post);
}
function asphalt(g, m) {
  const N = Math.round(L / 4),
    d = L / N;
  const signs = [];
  function banner(dist, name, en, gate = false) {
    let p = point(dist),
      w = gate ? 20 : 10,
      h = gate ? 2.15 : 2.38;
    const tex = canvasTex(1024, 192, (c, W, H) => {
      c.fillStyle = gate ? '#0c172e' : '#0b549e';
      c.fillRect(0, 0, W, H);
      c.strokeStyle = gate ? '#ff723b' : '#f4f9ff';
      c.lineWidth = 8;
      c.strokeRect(6, 6, W - 12, H - 12);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 90px Han, sans-serif';
      c.fillText(name, 504, 94, 707);
      c.font = 'bold 58px Han, sans-serif';
      c.fillText(en, 508, 164, 737);
      if (gate) {
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++)
            if ((i + j) % 2 === 0) for (let o of [19, 845]) c.fillRect(o + 40 * i, 16 + 40 * j, 40, 40);
      } else {
        c.font = 'bold 115px Han, sans-serif';
        c.fillText('↑', 86, 129);
        c.fillText('↑', 936, 129);
      }
    });
    const o = new T.Mesh(new T.PlaneGeometry(w, h), mat({ map: tex }));
    o.position.set(p.x, p.y + 7.52, p.z);
    o.rotation.y = Math.atan2(-p.fx, -p.fz);
    g.add(o);
    signs.push(o);
  }
  banner(0, '高智能方程式 GEO', 'HONG KONG  •  STREET CIRCUIT', true);
  const boards = [
    [492, '銅鑼灣', 'Causeway Bay'],
    [1443, '灣仔', 'Wan Chai'],
    [2632, '金鐘', 'Admiralty'],
    [3629, '中環海濱', 'Central Harbourfront'],
    [4192, '會議展覽中心', 'Convention & Exhibition Centre'],
    [5338, '銅鑼灣', 'Causeway Bay'],
    [6470, '天后', 'Tin Hau'],
  ];
  for (const a of boards) banner(...a);
  const arches = [0, ...boards.map((s) => s[0])];
  for (let start = 0; start < N; start += 40) {
    const a = new Batch(),
      s = new Batch(),
      b = new Batch(),
      w = new Batch(),
      t = new Batch();
    for (let i = start; i < Math.min(N, start + 40); i++) {
      let r = i * d,
        p = point(r),
        q = point((i + 1) * d);
      const V = (o, x, y) => [o.x - x * o.fz, o.y + y, o.z + x * o.fx],
        A = (x, y = 0) => V(p, x, y),
        B = (x, y = 0) => V(q, x, y),
        line = (x, y, X, Y, c) => s.quad(A(x, y), A(X, Y), B(X, Y), B(x, y), c),
        stripe = (x, X, y, c) => line(x, y, X, y, c);
      const tunnel = r > 4415 && r < 4575;
      const light = tunnel ? 0xa7bac9 : 0xffffff;
      a.quad(A(-p.w), A(p.w), B(q.w), B(-q.w), light, 1, N ? d / 22 : 1, 0, r / 22);
      if (r < 810 || (r > 1160 && r < 1817) || (r > 2800 && r < 3450)) {
        for (let k of [-2.26, -1.18, 1.18, 2.26]) {
          stripe(k - 0.073, k + 0.073, 0.012, 0x141c28);
          stripe(k - 0.045, k + 0.013, 0.021, 0x98a1a6);
        }
      }
      if (tunnel) {
        line(-11.6, 7.9, 11.6, 7.9, 0x2c3345);
        for (let j of [-1, 1]) {
          line(11.51 * j, -1, 11.51 * j, 8, i % 2 ? 0x818aa2 : 0x77809a);
          line(j * 6, 7.79, j * 6 + 0.32, 7.79, i % 4 ? 0xfff5ce : 0x444856);
          line(j * 11.48, 3, j * 11.48, 3.62, 0x0d5584);
          line(j * 11.46, 6.94, j * 11.46, 7.75, 0x344357);
          line(j * 11.42, 3.69, j * 11.42, 3.75, 0xd6ebfb);
          if (i % 3 === 0) {
            s.block(A(j * 11.42, 0.61), 0.17, 6.3, 0.09, 0x454f61);
            s.block(A(j * 11.39, 2.18), 0.33, 0.68, 0.08, 0xffd0a0);
            s.block(A(j * 11.35, 4.61), 0.07, 0.41, 0.15, 0xfefff3);
          }
        }
        line(-1.37, 7.78, 1.37, 7.78, 0x101522);
        if (i % 5 === 0)
          s.quad(A(-11.36, 7.57), A(11.36, 7.57), A(11.36, 7.88), A(-11.36, 7.88), 0x515669);
      }
      for (let k of [-1, 1]) {
        let x = p.w * k,
          y = q.w * k;
        s.quad(A(x - 0.08 * k, 0.008), A(x, 0.008), B(y, 0.008), B(y - 0.08 * k, 0.008), 0xf4c554);
        s.quad(
          A(x, 0.015),
          B(y, 0.015),
          B(y + 0.44 * k, 0.061),
          A(x + 0.44 * k, 0.061),
          i % 2 ? 0xe9e9ea : 0xe34841,
        );
        s.quad(
          A(x + 0.45 * k, -0.14),
          B(y + 0.45 * k, -0.14),
          B(y + 0.45 * k, 1.04),
          A(x + 0.45 * k, 1.04),
          0x2a3a4a,
        );
        s.quad(
          A(x + 0.46 * k, 1.04),
          B(y + 0.46 * k, 1.04),
          B(y + 0.85 * k, 1.04),
          A(x + 0.85 * k, 1.04),
          0xbdc4d2,
        );
        b.quad(
          A(x + 0.38 * k, 0.126),
          B(y + 0.38 * k, 0.126),
          B(y + 0.38 * k, 0.991),
          A(x + 0.38 * k, 0.991),
          0xffffff,
          -k * 0.5,
          1,
          (-k * (i % 2)) / 2,
        );
        if (!tunnel) {
          w.quad(
            A(x + k * 0.71, 1),
            B(y + k * 0.71, 1),
            B(y + k * 0.71, 3.27),
            A(x + k * 0.71, 3.27),
            0xffffff,
          );
          line(x + k * 0.71, 3.28, x + k * 0.69, 3.327, 0x9cabbd);
          if (i % 2 === 0) s.block(A(x + 0.71 * k, 1), 0.065, 2.46, 0.065, 0xa2b4cb);
        }
        if (r > 5535 && r < 6105) {
          line(x, -0.64, x + 0.84 * k, -0.7, 0x313b48);
          if (i % 8 === 0) s.block(A(0, -p.y), 2.1, p.y, 2.1, 0x51596a);
        } else stripe(x + 0.54 * k, x + 4.6 * k, -0.046, 0x737883);
        if (!tunnel && i % 8 === 0) {
          s.block(A(x + k * 1.24, 0), 0.128, 8, 0.128, 0x768796);
          s.quad(
            A(x + k * 1.31, 7.89),
            A(x - k * 1.4, 8.05),
            A(x - k * 1.4, 8.18),
            A(x + k * 1.31, 8.02),
            0x8d9db2,
          );
          const loc = A(x - k * 1.05, 7.95);
          s.block(loc, 0.87, 0.13, 0.78, 0xfff5c7);
          if (r < 810 || (r > 2750 && r < 3460)) {
            s.quad(A(x, 6.13), A(0, 6.18), A(0, 6.22), A(x, 6.17), 0x2c3541);
          }
        }
        if (
          ((r > 283 && r < 813 && k > 0) ||
            (r > 3960 && r < 5010) ||
            (r > 5990 && r < 6814 && k > 0) ||
            i % 23 === 0) &&
          !tunnel &&
          i % 3 === 0
        ) {
          const h = 7 + rng() * 4.4,
            [tx, ty, tz] = A(x + (3.8 + rng() * 4) * k, -0.43);
          const wd = h * 0.46;
          t.wall(tx - wd, tz, tx + wd, tz, ty, ty + h, 0x918cab, 1, 1, 0xffefcf);
          t.wall(tx, tz - wd, tx, tz + wd, ty, ty + h, 0x948eb1, 1, 1, 0xffe6d1);
        }
        if (Math.abs(p.k) > 0.009 && Math.sign(p.k) === -k && i % 2 === 0) {
          const pos = (u, y) => V(p, x + u, y);
          s.quad(pos(-1.08, 1.09), pos(1.08, 1.09), pos(1.08, 2.45), pos(-1.08, 2.45), 0x171b23);
          for (let f of [-0.62, 0.26]) {
            const pt = (l, z) =>
              pos((l + f) * -k, z).map((v, j) => v - (j === 0 ? p.fx : j === 2 ? p.fz : 0) * 0.06);
            for (let u of [-1, 1])
              s.quad(
                pt(-0.1, 1.77 + u * 0.593),
                pt(0.31, 1.77 + u * 0.593),
                pt(0.778, 1.77),
                pt(0.34, 1.77),
                0xffc849,
              );
          }
        }
      }
      if (r < 800 || (r > 2830 && r < 3390))
        for (let x of [-1.7, 1.7]) line(x, 5.93, x + 0.027, 5.96, 0x2a3242);
      if (i % 45 === 2 && r < 3440) {
        for (let j = -8; j < 9; j++) stripe(j, j + 0.456, 0.03, 0xe8b74f);
      }
      if (i === 0) {
        for (let j = -16; j < 16; j++)
          for (let k = 0; k < 3; k++) {
            let p0 = point(k * 0.575),
              p1 = point((k + 1) * 0.575);
            s.quad(
              V(p0, j * 0.584, 0.027),
              V(p0, (j + 1) * 0.584, 0.027),
              V(p1, (j + 1) * 0.584, 0.027),
              V(p1, j * 0.584, 0.027),
              (j + k) % 2 === 0 ? 0xf6faff : 0x131820,
            );
          }
      }
      if (i === 0 || arches.some((v) => v >= r && v < r + d)) {
        for (let j of [-1, 1]) s.block(A((p.w + 0.87) * j, 0), 0.31, 8.78, 0.31, 0xb4bcca);
        s.quad(A(-p.w - 1, 8.24), A(p.w + 1, 8.24), A(p.w + 1, 8.54), A(-p.w - 1, 8.54), 0x737981);
      }
      if (
        [932, 1608, 2100, 2590, 3040, 3348, 3632, 4320, 5140, 6011].some((o) => o >= r && o < r + d)
      ) {
        for (let k of [-1, 1]) s.block(A(k * 12, 0), 0.77, 6.78, 0.88, 0x636f80);
        line(-19, 6.7, 19, 6.7, 0x363d50);
        for (let [y, h, c] of [
          [6.7, 0.87, 0x9da0a1],
          [7.57, 1.48, 0x425a78],
          [9.05, 0.39, 0xc1c7cb],
        ])
          s.quad(A(-19, y), A(19, y), A(19, y + h), A(-19, y + h), c);
        for (let j = -18; j <= 18; j += 2) s.block(A(j, 7.57), 0.125, 1.6, 0.125, 0xdecbc0);
      }
    }
    a.draw(g, m.road);
    s.draw(g, m.post);
    b.draw(g, m.barrier);
    w.draw(g, m.fence);
    t.draw(g, m.tree);
  }
}
// Low-poly double-deck ferries on the water, beyond the circuit barriers.
function harbour(scene, mt) {
  const vessels = [];
  function ferry(x, z, course, speed) {
    const hull = new Batch(),
      q = (a, y, b) => [a, y, b];
    for (const side of [-1, 1]) {
      const p = [
        [-23, 0],
        [-18, 4.7],
        [-12, 5.8],
        [12, 5.8],
        [18, 4.7],
        [23, 0],
      ];
      for (let j = 0; j < p.length - 1; j++) {
        const [u, v] = p[j],
          [w, t] = p[j + 1];
        for (const [lo, hi, col] of [
          [-0.2, 0.58, 0x182330],
          [0.58, 2.7, 0x135346],
          [2.7, 3.1, 0xe3dbbd],
          [3.1, 3.38, 0x1b2828],
        ])
          hull.wall(u, v * side, w, t * side, lo, hi, col);
      }
      for (const y of [3.3, 5.46]) {
        hull.block([0, y, 0], 37, 0.52, 10, 0xe3e7e4);
        hull.block([0, y + 0.52, 0], 36, 1.48, 9.56, 0x1e303a);
        for (let j = -17; j <= 17; j += 2) {
          hull.block([j, y + 0.45, side * 4.83], 0.13, 1.71, 0.09, 0xd7e5e3);
          hull.block(
            [j + 0.89, y + 0.71, side * 4.85],
            1.52,
            0.38,
            0.05,
            (j + 17) % 6 ? 0xbba67e : 0xf6dea1,
          );
        }
      }
      hull.block([side * 15, 7.69, 0], 5, 1.74, 6, 0xe9e2ce);
      hull.block([side * 15, 8.29, 0], 5.05, 0.79, 6.01, 0x232d39);
      hull.block([side * 11, 7.81, 0], 0.15, 6, 0.15, 0xe4dcc8);
      hull.block([side * 11, 13.81, 0], 0.36, 0.45, 0.29, 0xffd175);
    }
    hull.block([0, 7.44, 0], 37, 0.37, 10, 0xf1dfc3);
    hull.block([0, 7.72, 0], 4.6, 3.97, 3.33, 0x152333);
    hull.block([0, 9.4, 0], 4.67, 1.45, 3.38, 0xf7e4cf);
    const o = hull.draw(scene, mt.post);
    o.position.set(x, -1.95, z);
    o.rotation.y = course;
    o.userData.moving = true;
    vessels.push({ o, x, z, speed, course });
  }
  ferry(830, -507, -0.12, 3.47);
  ferry(1970, -482, 0.31, 2.55);
  const marina = new Batch();
  for (let i = 0; i < 37; i++) {
    const x = 2450 + rng() * 211,
      z = -355 - rng() * 170,
      u = 3 + rng() * 6;
    marina.block([x, -1.91, z], u, 1.42, 2.5, 0xccdfe6);
    marina.block([x, -0.5, z], u * 0.54, 0.7, 2, 0x788da8);
    marina.block([x, -0.3, z], 0.096, 6 + rng() * 7, 0.1, 0xb5c8d2);
  }
  marina.draw(scene, mt.post);
  return (clock) => {
    for (const { o, x, z, speed, course } of vessels) {
      o.position.x = x + 86 * Math.sin((clock * speed) / 86);
      o.position.z = z - 24 * Math.sin((clock * speed) / 86);
      o.rotation.y = course + Math.cos(clock * 0.04) * 0.081;
      o.rotation.x = 0.023 * Math.sin(clock * 1.45);
      o.position.y = -1.87 + 0.092 * Math.cos(clock * 2.32);
    }
    mt.water.map.offset.x = clock * 0.006;
    mt.water.map.offset.y = clock * 0.008;
  };
}
export function world(resources, environment) {
  let scene = new T.Scene();
  scene.background = new T.Color(0xf99c7f);
  scene.fog = new T.FogExp2(0x736d86, 0.00149);
  const geo = new T.CylinderGeometry(2100, 2100, 3320, 96, 1, true),
    u = geo.attributes.uv;
  for (let i = 0; i < u.count; i++) {
    u.setXY(i, 2 * u.getX(i) + 0.41, 1.24 * (u.getY(i) - 0.5) + 0.151);
  }
  let sky = new T.Mesh(geo, mat({ map: resources.sky, fog: false, depthWrite: false }));
  sky.renderOrder = -9;
  scene.add(sky);
  const mt = textureBank(resources.faces);
  populateCity(scene, mt);
  landmarks(scene, mt);
  asphalt(scene, mt);
  scene.environment = environment;
  scene.environmentIntensity = 1.02;
  const key = new T.DirectionalLight(0xffd6b9, 2.4);
  key.position.set(-1, 1.4, 0.7);
  scene.add(key);
  scene.add(new T.HemisphereLight(0xcde6ff, 0x928ea1, 1.57));
  return { scene, sky, water: harbour(scene, mt) };
}
