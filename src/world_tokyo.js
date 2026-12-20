// Tokyo Wangan Expressway Phase 2 — High-Fidelity Photorealistic Post-Rain Night 3D World
// Features: 12 independent Tokyo landmarks (Rainbow Bridge w/ animated Yurikamome train, Tokyo Tower,
// Zojo-ji Temple, Fuji TV, Statue of Liberty, Daiba Battery 3, Tokyo Big Sight, Dentsu, Shiodome,
// Shibaura Island, Skytree, Mt. Fuji), 840+ multi-tier buildings w/ ground storefronts & neon signs,
// 499 instanced local Japanese trees, banked expressway, Shuto noise barriers, and wet PBR asphalt.
import * as T from 'three';
import { tokyoData as track, tokyoPoint as point, tokyoL as L, clamp, tokyoIsTunnel as isTunnel, tokyoIsBridge as isBridge } from './tracks.js';
import skyTokyoUrl from './textures/sky_tokyo_night.png';
import facadeTokyoUrl from './textures/facade_tokyo_night.png';

const pi = Math.PI;
let seed = 20261221;
function rng() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const colorCache = new Map();
const cc = (hex) => {
  if (!colorCache.has(hex)) colorCache.set(hex, new T.Color(hex).toArray());
  return colorCache.get(hex);
};

export function canvasTex(w, h, fn, srgb = true) {
  const a = document.createElement('canvas');
  a.width = w; a.height = h;
  fn(a.getContext('2d'), w, h);
  const m = new T.CanvasTexture(a);
  if (srgb) m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 4;
  m.wrapS = m.wrapT = T.RepeatWrapping;
  return m;
}

class Batch {
  constructor() { this.p = []; this.c = []; this.t = []; this.i = []; }
  quad(a, b, c, d, col, u = 1, v = 1, ox = 0, oy = 0, top = col) {
    const base = this.p.length / 3;
    const l = cc(col), h = cc(top);
    this.p.push(...a, ...b, ...c, ...d);
    this.c.push(...l, ...l, ...h, ...h);
    this.t.push(ox, oy, ox + u, oy, ox + u, oy + v, ox, oy + v);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  draw(g, m, computeNormals = false) {
    if (!this.i.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2));
    geo.setIndex(this.i);
    if (computeNormals) geo.computeVertexNormals();
    const o = new T.Mesh(geo, m);
    g.add(o);
    return o;
  }
  wall(x, z, X, Z, a, b, col, u = 1, v = 1, top = col) {
    this.quad([x, a, z], [X, a, Z], [X, b, Z], [x, b, z], col, u, v, 0, 0, top);
  }
  block(pos, dx, h, dz, color, top = color) {
    const [x, y, z] = pos;
    const q = [[x - dx / 2, z - dz / 2], [x + dx / 2, z - dz / 2], [x + dx / 2, z + dz / 2], [x - dx / 2, z + dz / 2]];
    for (let j = 0; j < 4; j++) this.wall(...q[j], ...q[(j + 1) % 4], y, y + h, color, 1, 1, top);
    this.quad(...q.map((v) => [v[0], y + h, v[1]]), top);
  }
}

export async function loadTextures() {
  const loader = new T.TextureLoader();
  const [sky, faces] = await Promise.all([
    loader.loadAsync(skyTokyoUrl),
    loader.loadAsync(facadeTokyoUrl),
  ]);
  for (const tx of [sky, faces]) {
    tx.colorSpace = T.SRGBColorSpace;
    tx.wrapS = T.RepeatWrapping;
    tx.anisotropy = 4;
  }
  return { sky, faces };
}

function buildNightEnvMap(renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  envScene.background = new T.Color(0x0c1930);
  const strips = [
    [0x4ce8ff, [0, 8, -22], [42, 4.5, 1]],
    [0xff7a3c, [22, 6, 0], [1, 5.5, 36]],
    [0xffd584, [-22, 7, 0], [1, 4.5, 36]],
    [0x6ea8ff, [0, 14, 22], [44, 5, 1]],
    [0xffffff, [0, 22, 0], [20, 1, 20]],
  ];
  for (const [col, pos, scale] of strips) {
    const m = new T.Mesh(new T.BoxGeometry(...scale), new T.MeshBasicMaterial({ color: col }));
    m.position.set(...pos);
    envScene.add(m);
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function textureBank(faces) {
  const basicMat = (conf = {}) => new T.MeshBasicMaterial({ side: T.DoubleSide, ...conf });

  // 8 High-Resolution 512x512 Tokyo Architectural Facades from 2048x1024 Atlas
  const walls = Array.from({ length: 8 }, (_, j) =>
    basicMat({
      map: canvasTex(512, 512, (c, w, h) => {
        const img = faces.image;
        const sw = img.width / 4, sh = img.height / 2;
        c.drawImage(img, sw * (j % 4) + 2, sh * (j >> 2) + 2, sw - 4, sh - 4, 0, 0, w, h);
      }),
      vertexColors: true,
    }),
  );

  // Wet post-rain Japanese expressway asphalt diffuse + specular reflection streaks
  const roadDiffuse = canvasTex(1024, 1024, (c, w, h) => {
    const im = c.createImageData(w, h);
    const d = im.data;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const f = x / w;
        const dist = Math.abs(f - 0.5);
        const r = rng();
        const grain = (r - 0.5) * 18 + (r > 0.992 ? 26 : 0);
        const tireWear =
          -12 * Math.exp(-Math.pow((Math.abs(f - 0.25) - 0.05) / 0.04, 2)) -
          12 * Math.exp(-Math.pow((Math.abs(f - 0.75) - 0.05) / 0.04, 2));
        const l = 40 + grain + tireWear - 14 * Math.pow(2 * dist, 6) + Math.sin(y * 0.012) * 3;
        d[i] = clamp(l * 0.88, 12, 255);
        d[i + 1] = clamp(l * 0.97, 14, 255);
        d[i + 2] = clamp(l * 1.2, 18, 255);
        d[i + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);

    // Glossy rain puddles & specular neon reflection pools
    for (let i = 0; i < 28; i++) {
      const px = rng() * w, py = rng() * h;
      const g = c.createRadialGradient(px, py, 4, px, py, 42 + rng() * 68);
      g.addColorStop(0, 'rgba(78, 148, 215, 0.24)');
      g.addColorStop(0.6, 'rgba(20, 46, 82, 0.14)');
      g.addColorStop(1, 'rgba(10, 20, 35, 0)');
      c.fillStyle = g;
      c.fillRect(px - 115, py - 115, 230, 230);
    }

    for (let i = 0; i < 6; i++) {
      const x = i < 3 ? 62 + (i % 2) * 42 : w - 62 - (i % 2) * 42;
      const y = 140 + (i % 3) * 340;
      c.save();
      c.translate(x, y);
      c.scale(0.36, 2.3);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 115);
      g.addColorStop(0, i % 2 ? 'rgba(255, 182, 88, 0.48)' : 'rgba(92, 226, 255, 0.42)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(-115, -115, 230, 230);
      c.restore();
    }

    c.fillStyle = 'rgba(10, 16, 26, 0.6)';
    c.fillRect(0, 508, w, 6);
    c.fillStyle = '#334255';
    c.fillRect(14, 240, 20, 36);
    c.fillRect(w - 34, 740, 20, 36);

    c.fillStyle = '#eef5fc';
    c.fillRect(w * 0.032, 0, 8, h);
    c.fillRect(w * 0.968 - 8, 0, 8, h);
    c.fillStyle = '#dde8f2';
    for (const f of [0.27, 0.5, 0.73]) {
      for (let j = 0; j < 2; j++) c.fillRect(f * w - 4, j * 512 + 110, 8, 210);
    }
    c.fillStyle = 'rgba(235, 246, 255, 0.58)';
    for (const ax of [w * 0.385, w * 0.615]) {
      c.beginPath();
      c.moveTo(ax, 180); c.lineTo(ax - 18, 226); c.lineTo(ax - 7, 226);
      c.lineTo(ax - 7, 290); c.lineTo(ax + 7, 290); c.lineTo(ax + 7, 226);
      c.lineTo(ax + 18, 226); c.closePath(); c.fill();
    }
  });

  const roadRoughness = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#424242';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const px = rng() * w, py = rng() * h;
      const g = c.createRadialGradient(px, py, 2, px, py, 24 + rng() * 48);
      g.addColorStop(0, '#0a0a0a');
      g.addColorStop(1, 'rgba(66,66,66,0)');
      c.fillStyle = g;
      c.fillRect(px - 75, py - 75, 150, 150);
    }
  }, false);

  const roadBump = canvasTex(256, 256, (c, w, h) => {
    const im = c.createImageData(w, h);
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 110 + Math.floor(rng() * 36);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, false);

  const barrierTex = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#071a30'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#006a38'; c.fillRect(0, 0, 310, h);
    c.fillStyle = '#ffffff';
    c.font = 'italic 900 72px Arial, sans-serif'; c.fillText('GEO', 54, 90);
    c.font = '900 58px "Noto Sans TC", sans-serif'; c.fillText('TOKYO WANGAN  •  首都高速', 338, 86, 650);
    c.fillStyle = '#48e5ff'; c.fillRect(310, 0, 714, 7);
    c.fillStyle = '#ff6a2b'; c.fillRect(0, h - 7, w, 7);
  });

  // Shuto Expressway semi-transparent polycarbonate noise barrier
  const noiseGlassTex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = 'rgba(120, 175, 225, 0.22)';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#3b4f68';
    c.fillRect(0, 0, 8, h);
    c.fillRect(w - 8, 0, 8, h);
    c.fillRect(0, 0, w, 6);
    c.fillRect(0, h - 6, w, 6);
    c.fillStyle = 'rgba(210, 238, 255, 0.35)';
    c.fillRect(0, h * 0.48, w, 4);
  });

  // Ground-floor Japanese storefronts & illuminated awnings
  const shopTex = canvasTex(512, 512, (c, w, h) => {
    const shops = [
      ['24H コンビニ', '#007a45', '#ffffff'],
      ['東京ラーメン', '#b51e1e', '#ffe49e'],
      ['芝浦カフェ', '#214c78', '#d8f4ff'],
      ['家電・カメラ', '#0d47a1', '#ffeb3b'],
      ['居酒屋 港', '#7a2518', '#ffd89b'],
      ['ドラッグストア', '#00695c', '#e0fff9'],
      ['湾岸ホテル', '#1c2b48', '#ffd479'],
      ['東京銀行', '#143a66', '#b8e8ff'],
    ];
    for (let j = 0; j < 8; j++) {
      const [txt, bg, fg] = shops[j];
      c.fillStyle = '#182436'; c.fillRect(0, j * 64, w, 64);
      // Warm lit shopfront glass window
      c.fillStyle = '#ffdf9e'; c.fillRect(14, j * 64 + 34, w - 28, 26);
      c.fillStyle = bg; c.fillRect(0, j * 64 + 2, w, 30);
      c.fillStyle = fg;
      c.textAlign = 'center';
      c.font = '900 22px "Noto Sans TC", "Hiragino Sans", sans-serif';
      c.fillText(txt, w / 2, j * 64 + 24, w - 24);
    }
  });

  // Vertical & Horizontal Glowing Japanese Neon Billboards
  const neonTex = canvasTex(512, 512, (c, w, h) => {
    const signs = [
      ['東京湾岸高速', '#006a38', '#ffffff'],
      ['お台場メディア', '#0c4a8c', '#7ef4ff'],
      ['芝浦タワー', '#b81d24', '#fff0b8'],
      ['首都高 C1 環状', '#123e75', '#ffd466'],
      ['品川マリン', '#007a78', '#d4fff8'],
      ['レインボー港', '#8a1c54', '#ffd6f0'],
      ['東京タワー展望', '#d9480f', '#fff4d6'],
      ['サイバーＧＥＯ', '#13284c', '#48e5ff'],
    ];
    for (let j = 0; j < 8; j++) {
      const [txt, bg, fg] = signs[j];
      c.fillStyle = bg; c.fillRect(0, j * 64, w, 64);
      c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(4, j * 64 + 4, w - 8, 56);
      c.fillStyle = fg; c.textAlign = 'center';
      c.font = '900 40px "Noto Sans TC", "Hiragino Sans", sans-serif';
      c.fillText(txt, w / 2, j * 64 + 46, w - 32);
    }
  });

  const waterTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#061527'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 11000; j++) {
      c.fillStyle = ['rgba(72, 229, 255, 0.18)', 'rgba(255, 174, 92, 0.18)', 'rgba(18, 48, 86, 0.35)', 'rgba(225, 244, 255, 0.14)'][j % 4];
      c.fillRect(rng() * w, rng() * h, 6 + rng() * 26, 1 + rng() * 1.5);
    }
  });

  return {
    walls,
    post: basicMat({ vertexColors: true }),
    pbrSolid: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.28, side: T.DoubleSide }),
    road: new T.MeshStandardMaterial({
      map: roadDiffuse,
      roughnessMap: roadRoughness,
      bumpMap: roadBump,
      bumpScale: 0.08,
      roughness: 0.30,
      metalness: 0.36,
      envMapIntensity: 1.85,
      vertexColors: true,
      side: T.DoubleSide,
    }),
    barrier: basicMat({ map: barrierTex, vertexColors: true }),
    noiseGlass: basicMat({ map: noiseGlassTex, vertexColors: true, transparent: true, opacity: 0.88 }),
    shop: basicMat({ map: shopTex, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }),
    neon: basicMat({ map: neonTex, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }),
    water: new T.MeshStandardMaterial({ map: waterTex, roughness: 0.14, metalness: 0.76, envMapIntensity: 1.55, side: T.DoubleSide }),
  };
}

function makeJapaneseHighwaySign(scene, sDist, routeBadge, jpTitle, enSub, isStart = false) {
  const p = point(sDist);
  const w = isStart ? 22.5 : 14.0;
  const h = isStart ? 2.6 : 3.0;
  const tex = canvasTex(1024, 220, (c, W, H) => {
    c.fillStyle = isStart ? '#08182e' : '#006a38';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = isStart ? '#48e5ff' : '#f4fff8';
    c.lineWidth = 10; c.strokeRect(8, 8, W - 16, H - 16);
    if (!isStart) {
      c.fillStyle = routeBadge === 'B' ? '#0066b3' : '#008c4a';
      c.fillRect(34, 38, 130, 144);
      c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.strokeRect(34, 38, 130, 144);
      c.fillStyle = '#ffffff'; c.textAlign = 'center';
      c.font = '900 76px Arial, sans-serif'; c.fillText(routeBadge, 99, 136);
      c.textAlign = 'left';
      c.font = '900 74px "Noto Sans TC", "Hiragino Sans", sans-serif'; c.fillText(jpTitle, 194, 108, 690);
      c.font = '700 44px Arial, sans-serif'; c.fillStyle = '#d8f7e6'; c.fillText(enSub, 194, 174, 690);
      c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '900 112px sans-serif'; c.fillText('↑', 948, 144);
    } else {
      c.textAlign = 'center'; c.fillStyle = '#ffffff';
      c.font = '900 84px "Noto Sans TC", sans-serif'; c.fillText(jpTitle, W / 2, 106, 740);
      c.fillStyle = '#48e5ff'; c.font = '800 46px Arial, sans-serif'; c.fillText(enSub, W / 2, 176, 740);
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
        if ((i + j) % 2 === 0) { c.fillRect(24 + i * 32, 36 + j * 36, 32, 36); c.fillRect(W - 152 + i * 32, 36 + j * 36, 32, 36); }
    }
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
  mesh.position.set(p.x, p.y + 8.3, p.z);
  mesh.rotation.y = Math.atan2(-p.fx, -p.fz);
  scene.add(mesh);
}

// 840+ Multi-Tier Stepped Tokyo Buildings with Storefronts, Mechanical Penthouses & Japanese Neon Signs
function populateCity(scene, mt) {
  const parts = new Map();
  const getCell = (x, z) => {
    const id = `${Math.floor(x / 360)}/${Math.floor(z / 360)}`;
    if (!parts.has(id)) parts.set(id, { solid: new Batch(), shop: new Batch(), neon: new Batch(), walls: new Map() });
    return parts.get(id);
  };

  for (const row of track.buildings) {
    // [height, styleIdx, hasSetback, x1, z1, x2, z2, x3, z3, x4, z4]
    const h = row[0], style = row[1] % 8, hasSetback = row[2];
    const cx = (row[3] + row[5] + row[7] + row[9]) * 0.25;
    const cz = (row[4] + row[6] + row[8] + row[10]) * 0.25;
    const cell = getCell(cx, cz);
    if (!cell.walls.has(style)) cell.walls.set(style, new Batch());
    const wall = cell.walls.get(style);

    const base = style < 4 ? 5.2 : 6.8;
    const mainH = hasSetback ? h * 0.78 : h;

    for (let i = 3; i < row.length; i += 2) {
      const j = i + 2 < row.length ? i + 2 : 3;
      const [x1, z1, x2, z2] = [row[i], row[i + 1], row[j], row[j + 1]];
      const width = Math.hypot(x2 - x1, z2 - z1);
      if (width < 0.8) continue;

      const u = Math.max(1, Math.round(width / (style < 4 ? 14 : 20)));
      const v = Math.max(0.25, (mainH - base) / 26);
      const shade = clamp(0.70 + ((x2 - x1) * 0.16) / width + ((z2 - z1) * 0.18) / width, 0.48, 1.0);
      const col = new T.Color(shade * 0.88, shade * 0.94, shade).getHex();

      // Main architectural shaft
      wall.wall(x1, z1, x2, z2, base, mainH, col, u, v, 0xeef6ff);
      wall.wall(x1, z1, x2, z2, -2, base, 0x1e2a40, u, 0.25, 0x7b95bc);

      // Ground-floor illuminated Japanese storefront
      if (width > 8 && rng() < 0.58) {
        const sIdx = Math.floor(rng() * 8);
        cell.shop.quad(
          [x1, 0.2, z1], [x2, 0.2, z2], [x2, base, z2], [x1, base, z1],
          0xffffff, Math.max(1, Math.round(width / 12)), 0.122, 0, sIdx / 8,
        );
      }

      // Upper glowing Japanese neon billboard
      if (width > 12 && rng() < 0.44 && mainH > 24) {
        const nIdx = Math.floor(rng() * 8);
        const ny = mainH > 55 ? base + 10 + rng() * 16 : base + 3;
        cell.neon.quad(
          [x1, ny, z1], [x2, ny, z2], [x2, ny + 5.6, z2], [x1, ny + 5.6, z1],
          0xffffff, Math.max(1, Math.round(width / 22)), 0.122, 0, nIdx / 8,
        );
      }

      // Upper stepped setback tier for skyscrapers
      if (hasSetback) {
        const sx1 = cx + (x1 - cx) * 0.72, sz1 = cz + (z1 - cz) * 0.72;
        const sx2 = cx + (x2 - cx) * 0.72, sz2 = cz + (z2 - cz) * 0.72;
        wall.wall(sx1, sz1, sx2, sz2, mainH, h, col, Math.max(1, u - 1), Math.max(0.2, (h - mainH) / 24), 0xf6fbff);
      }

      // Rooftop architectural crown LED band
      if (width > 16 && h > 82) {
        const crownCol = rng() > 0.5 ? 0x5be8ff : 0xffbe6b;
        cell.solid.wall(x1, z1, x2, z2, mainH, mainH + 1.0, crownCol);
      }
    }

    // Roof slab + rooftop mechanical penthouse + red aviation beacon
    cell.solid.quad([row[3], mainH, row[4]], [row[5], mainH, row[6]], [row[7], mainH, row[8]], [row[9], mainH, row[10]], 0x162236);
    if (h > 48) cell.solid.block([cx, h, cz], 9, 4.2, 8, 0x22324a);
    if (h > 98) cell.solid.block([cx, h + 4.2, cz], 2.0, 4.5, 2.0, 0xff2b2b);
  }

  for (const cell of parts.values()) {
    cell.solid.draw(scene, mt.post);
    cell.shop.draw(scene, mt.shop);
    cell.neon.draw(scene, mt.neon);
    for (const [j, w] of cell.walls) w.draw(scene, mt.walls[j]);
  }
}

// 499 Instanced Local Japanese Trees (Ginkgo, Black Pine, Odaiba Coastal Palm)
function buildVegetation(scene) {
  if (!track.trees?.length) return;
  const ginkgos = track.trees.filter((t) => t[2] === 0);
  const pines = track.trees.filter((t) => t[2] === 1);
  const palms = track.trees.filter((t) => t[2] === 2);
  const dummy = new T.Object3D();

  const placeGroup = (list, crownGeo, crownCol, trunkH) => {
    if (!list.length) return;
    const trunkGeo = new T.CylinderGeometry(0.28, 0.42, trunkH, 6);
    trunkGeo.translate(0, trunkH * 0.5, 0);
    const trunks = new T.InstancedMesh(trunkGeo, new T.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.9 }), list.length);
    const crowns = new T.InstancedMesh(crownGeo, new T.MeshStandardMaterial({ color: crownCol, roughness: 0.78 }), list.length);
    list.forEach(([x, z, , h], i) => {
      const s = h / 10;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, (i * 1.7) % (pi * 2), 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(trunks, crowns);
  };

  const ginkgoGeo = new T.DodecahedronGeometry(3.4, 0); ginkgoGeo.translate(0, 7.6, 0);
  const pineGeo = new T.ConeGeometry(3.6, 7.8, 7); pineGeo.translate(0, 6.8, 0);
  const palmGeo = new T.ConeGeometry(4.2, 2.4, 6); palmGeo.rotateX(pi); palmGeo.translate(0, 9.2, 0);

  placeGroup(ginkgos, ginkgoGeo, 0x2c563a, 5.2);
  placeGroup(pines, pineGeo, 0x1b4232, 4.0);
  placeGroup(palms, palmGeo, 0x245842, 8.2);
}

// 12 Independent High-Fidelity Tokyo Landmarks + Yurikamome Train + Yakatabune Boats
function buildLandmarks(scene, mt) {
  const solid = new Batch();
  const glow = new Batch();
  const anim = { beacons: [], fujiSphere: null, yurikamome: null };

  // 1. TOKYO TOWER (333m — Arched 4-leg base, 7 orange/white lattice tiers, Main & Top Decks)
  const tt = track.landmarks.find((l) => l.id === 'tokyo_tower');
  if (tt) {
    const { x: tx, z: tz } = tt;
    const levels = [
      [0, 42, 0xff4518], [36, 31, 0xf8fbff], [82, 21, 0xff4518], [136, 13.5, 0xf8fbff],
      [148, 18.5, 0xffc154], [162, 12.5, 0xff4518], [210, 7.8, 0xf8fbff], [244, 5.4, 0xff4518],
      [250, 8.2, 0xffd973], [260, 4.2, 0xf8fbff], [300, 1.9, 0xff4518], [333, 0.45, 0xffffff],
    ];
    for (let li = 0; li < levels.length - 1; li++) {
      const [y0, r0, col] = levels[li], [y1, r1] = levels[li + 1];
      const pts = (y, r) => [[tx - r, y, tz - r], [tx + r, y, tz - r], [tx + r, y, tz + r], [tx - r, y, tz + r]];
      const a = pts(y0, r0), b = pts(y1, r1);
      for (let side = 0; side < 4; side++) {
        const nxt = (side + 1) % 4;
        const lw = Math.max(1.0, r0 * 0.14);
        solid.quad(a[side], [a[side][0] + lw, a[side][1], a[side][2]], [b[side][0] + lw, b[side][1], b[side][2]], b[side], col);
        solid.quad(a[side], a[nxt], [a[nxt][0], a[nxt][1] + 2.4, a[nxt][2]], [a[side][0], a[side][1] + 2.4, a[side][2]], col);
        solid.quad(a[side], [a[side][0] + 1.2, a[side][1], a[side][2]], [b[nxt][0] + 1.2, b[nxt][1], b[nxt][2]], b[nxt], col);
        solid.quad(a[nxt], [a[nxt][0] - 1.2, a[nxt][1], a[nxt][2]], [b[side][0] - 1.2, b[side][1], b[side][2]], b[side], col);
      }
      if (li === 4 || li === 8) {
        for (let side = 0; side < 4; side++) glow.quad(a[side], a[(side + 1) % 4], b[(side + 1) % 4], b[side], 0xffd478);
      }
    }
    const beacon = new T.Mesh(new T.SphereGeometry(3.0, 12, 12), new T.MeshBasicMaterial({ color: 0xff2222 }));
    beacon.position.set(tx, 336, tz);
    scene.add(beacon);
    anim.beacons.push(beacon);
  }

  // 2. ZOJO-JI TEMPLE & VERMILION SANGEDATSUMON GATE (in front of Tokyo Tower)
  const zj = track.landmarks.find((l) => l.id === 'zojoji_temple');
  if (zj) {
    const { x: zx, z: zz } = zj;
    // Iconic Vermilion Sangedatsumon Two-Story Gate
    solid.block([zx, 0, zz], 36, 13, 14, 0xb82418, 0xd83424);
    solid.block([zx, 13, zz], 42, 4.5, 18, 0x222936, 0x384254); // Curved dark roof tier 1
    solid.block([zx, 17.5, zz], 28, 7, 11, 0xb82418, 0xd83424);
    solid.block([zx, 24.5, zz], 34, 4.5, 15, 0x1d232e, 0x303a4a); // Top roof tier 2
    glow.block([zx, 4.5, zz + 7.2], 26, 2.2, 0.5, 0xffd480); // Warm temple uplights
    // Main Hall (Hondo) behind the gate
    solid.block([zx - 45, 0, zz - 35], 58, 16, 34, 0x323b4a);
    solid.block([zx - 45, 16, zz - 35], 66, 9, 40, 0x1a202c, 0x2d3748);
  }

  // 3. FUJI TV HEADQUARTERS (Kenzo Tange Twin Grid + 32m Hachitama Sphere)
  const fj = track.landmarks.find((l) => l.id === 'fuji_tv');
  if (fj) {
    const { x: fx, z: fz } = fj;
    solid.block([fx, 0, fz], 134, 26, 74, 0x364760, 0x556c8c);
    solid.block([fx - 38, 26, fz], 36, 98, 56, 0x90a8c4, 0xcce0f5);
    solid.block([fx + 38, 26, fz], 36, 98, 56, 0x90a8c4, 0xcce0f5);
    for (const cy of [44, 64, 84, 108]) {
      solid.block([fx, cy, fz], 110, 5.5, 16, 0xbcd2e6, 0xe6f2ff);
      glow.block([fx, cy + 1.2, fz - 8.2], 84, 2.2, 0.5, 0x62e8ff);
      glow.block([fx, cy + 1.2, fz + 8.2], 84, 2.2, 0.5, 0x62e8ff);
    }
    const sphere = new T.Mesh(
      new T.SphereGeometry(16.8, 24, 24),
      new T.MeshStandardMaterial({ color: 0xdcebf8, metalness: 0.9, roughness: 0.16, emissive: 0x2678c4, emissiveIntensity: 0.6 }),
    );
    sphere.position.set(fx, 96, fz - 16);
    scene.add(sphere);
    anim.fujiSphere = sphere;
  }

  // 4. ODAIBA STATUE OF LIBERTY + DAIBA BATTERY NO. 3
  const lib = track.landmarks.find((l) => l.id === 'odaiba_liberty');
  if (lib) {
    solid.block([lib.x, 0, lib.z], 7, 5.5, 7, 0x7c8694);
    solid.block([lib.x, 5.5, lib.z], 3.2, 9.5, 3.2, 0x4b9e88);
    glow.block([lib.x + 1.5, 16.2, lib.z], 1.4, 2.2, 1.4, 0xffc854); // Glowing torch!
  }
  const bat = track.landmarks.find((l) => l.id === 'daiba_battery3');
  if (bat) {
    solid.block([bat.x, -1.8, bat.z], 140, 6.2, 140, 0x3b444c, 0x1c3a2d); // Historic Edo stone fort island
  }

  // 5. TOKYO BIG SIGHT (4 Inverted Pyramids)
  const bs = track.landmarks.find((l) => l.id === 'tokyo_big_sight');
  if (bs) {
    const { x: bx, z: bz } = bs;
    solid.block([bx, 0, bz], 112, 18, 92, 0x2c3e55, 0x4b6482);
    solid.block([bx - 22, 18, bz], 16, 26, 20, 0x7b93ad);
    solid.block([bx + 22, 18, bz], 16, 26, 20, 0x7b93ad);
    const pyrGeo = new T.ConeGeometry(21.5, 24, 4); pyrGeo.rotateX(pi); pyrGeo.rotateY(pi / 4);
    const pyrMat = new T.MeshStandardMaterial({ color: 0xd0e2f2, metalness: 0.74, roughness: 0.24, emissive: 0x1a4e78, emissiveIntensity: 0.48 });
    for (const [ox, oz] of [[-24, -18], [24, -18], [-24, 18], [24, 18]]) {
      const m = new T.Mesh(pyrGeo, pyrMat);
      m.position.set(bx + ox, 52, bz + oz);
      scene.add(m);
    }
  }

  // 6. RAINBOW BRIDGE (Double-Deck Suspension Bridge + Concrete Anchorages + Animated Yurikamome Train!)
  const [sTowerA, sTowerB] = track.mainBridge;
  const [bStart, bEnd] = track.bridgeSpan;
  const pA = point(sTowerA), pB = point(sTowerB);
  const towerHalfSpan = 17.0, towerTopY = 126;

  // Massive Shibaura & Daiba white concrete cable anchorages
  for (const sAnch of [bStart + 40, bEnd - 40]) {
    const pa = point(sAnch);
    solid.block([pa.x, -2, pa.z], 38, pa.y + 4, 38, 0xb8c8da, 0xd8e6f4);
  }

  // Twin 126m White Steel H-Towers
  for (const tp of [pA, pB]) {
    for (const side of [-1, 1]) {
      const lx = tp.x - side * towerHalfSpan * tp.fz;
      const lz = tp.z + side * towerHalfSpan * tp.fx;
      solid.block([lx, -2, lz], 4.6, towerTopY + 2, 5.4, 0xebf2fa, 0xffffff);
      glow.block([lx, 54, lz], 4.9, 68, 1.5, 0xe4f7ff);
    }
    for (const cy of [42, 78, 102, 121]) {
      const aL = [tp.x + towerHalfSpan * tp.fz, cy, tp.z - towerHalfSpan * tp.fx];
      const aR = [tp.x - towerHalfSpan * tp.fz, cy, tp.z + towerHalfSpan * tp.fx];
      solid.quad(aL, aR, [aR[0], cy + 4.8, aR[2]], [aL[0], cy + 4.8, aL[2]], 0xf2f8ff);
    }
  }

  // Main Catenary Cables + Red/White/Green Solar Lights + Lower-Deck Truss Structure
  const cableSteps = 68;
  const lampColors = [0xff4a5c, 0xf2fbff, 0x3ef29b];
  for (const side of [-1, 1]) {
    let prev = null;
    for (let k = 0; k <= cableSteps; k++) {
      const s = bStart + ((bEnd - bStart) * k) / cableSteps;
      const pt = point(s);
      let cy;
      if (s < sTowerA) {
        const t = (s - bStart) / Math.max(1, sTowerA - bStart);
        cy = pt.y + 4 + (towerTopY - pt.y - 4) * (t * t);
      } else if (s > sTowerB) {
        const t = (bEnd - s) / Math.max(1, bEnd - sTowerB);
        cy = pt.y + 4 + (towerTopY - pt.y - 4) * (t * t);
      } else {
        const u = ((s - sTowerA) / Math.max(1, sTowerB - sTowerA)) * 2 - 1;
        cy = pt.y + 7 + (towerTopY - pt.y - 7) * (u * u);
      }
      const cx = pt.x - side * towerHalfSpan * pt.fz;
      const cz = pt.z + side * towerHalfSpan * pt.fx;
      const cur = [cx, cy, cz];
      if (prev) {
        solid.quad(prev, cur, [cur[0], cur[1] + 0.95, cur[2]], [prev[0], prev[1] + 0.95, prev[2]], 0xe0ecf8);
        glow.block([cx, cy + 1.2, cz], 1.25, 1.25, 1.25, lampColors[k % 3]);
      }
      if (k % 2 === 0 && cy > pt.y + 3) {
        solid.quad([cx, pt.y - 9.5, cz], [cx + 0.35, pt.y - 9.5, cz + 0.35], [cx + 0.35, cy, cz + 0.35], [cx, cy, cz], 0xb8cce2);
      }
      prev = cur;
    }
  }

  // Animated Yurikamome Automated Train gliding on the Rainbow Bridge lower deck (-8.5m below upper deck)
  const trainGroup = new T.Group();
  const carMat = new T.MeshStandardMaterial({ color: 0xeaf4ff, metalness: 0.5, roughness: 0.3 });
  const winMat = new T.MeshBasicMaterial({ color: 0xffe49e });
  for (let c = 0; c < 4; c++) {
    const body = new T.Mesh(new T.BoxGeometry(2.8, 3.0, 11.5), carMat);
    body.position.set(0, 0, c * 12.2);
    const win = new T.Mesh(new T.BoxGeometry(2.9, 1.1, 10.2), winMat);
    win.position.set(0, 0.4, c * 12.2);
    trainGroup.add(body, win);
  }
  scene.add(trainGroup);
  anim.yurikamome = trainGroup;

  // 7. DENTSU BUILDING (Shiodome wedge skyscraper) & Signature Towers
  const den = track.landmarks.find((l) => l.id === 'dentsu_bldg');
  if (den) {
    solid.block([den.x, 0, den.z], 62, den.height, 34, 0x1d3554, 0x5c8ab8);
    for (let y = 30; y < den.height; y += 26) glow.block([den.x, y, den.z + 17.2], 58, 1.6, 0.5, 0x7ce8ff);
  }
  for (const lm of track.landmarks) {
    if (['tokyo_tower', 'zojoji_temple', 'fuji_tv', 'odaiba_liberty', 'daiba_battery3', 'tokyo_big_sight', 'dentsu_bldg', 'tokyo_skytree'].includes(lm.id)) continue;
    solid.block([lm.x, 0, lm.z], 48, lm.height, 44, 0x203756, 0x5d8cb8);
    glow.block([lm.x, lm.height - 3, lm.z], 49, 2.8, 45, 0x62e5ff);
    solid.block([lm.x, lm.height, lm.z], 24, 10, 22, 0x36557a);
  }

  // 8. DISTANT TOKYO SKYTREE (634m pale-blue Iki spire on NE horizon!)
  const st = track.landmarks.find((l) => l.id === 'tokyo_skytree');
  if (st) {
    const spire = new T.Mesh(
      new T.ConeGeometry(34, 634, 6),
      new T.MeshBasicMaterial({ color: 0x82d8ff, fog: true }),
    );
    spire.position.set(st.x, 317, st.z);
    scene.add(spire);
    const deck = new T.Mesh(new T.CylinderGeometry(28, 24, 24, 12), new T.MeshBasicMaterial({ color: 0xe6f8ff }));
    deck.position.set(st.x, 350, st.z);
    scene.add(deck);
  }

  // 9. DISTANT MOUNT FUJI SILHOUETTE (Far Western Horizon, ~95km scaled to far dome)
  const fuji = new T.Mesh(
    new T.ConeGeometry(1950, 920, 24),
    new T.MeshBasicMaterial({ color: 0x15233d, fog: true }),
  );
  fuji.position.set(-7600, 380, 1200);
  scene.add(fuji);
  const fujiSnow = new T.Mesh(
    new T.ConeGeometry(580, 275, 24),
    new T.MeshBasicMaterial({ color: 0x6b88b0, fog: true }),
  );
  fujiSnow.position.set(-7600, 710, 1200);
  scene.add(fujiSnow);

  // 10. Oi Container Terminal Red-and-White Gantry Cranes
  for (let i = 0; i < 7; i++) {
    const cx = -960 + i * 68, cz = 1920 + i * 110;
    solid.block([cx, 0, cz], 6, 50, 6, 0xd8322c);
    solid.block([cx + 16, 0, cz], 6, 50, 6, 0xf4f6fa);
    solid.block([cx + 18, 44, cz], 60, 4.5, 5, 0xd8322c);
    glow.block([cx + 46, 48, cz], 2.5, 2.5, 2.5, 0xffaa44);
  }

  // Tokyo Bay Water & Extruded Landmasses
  const waterGeo = new T.PlaneGeometry(14000, 14000);
  waterGeo.rotateX(-pi / 2);
  waterGeo.attributes.uv.array.forEach((v, i, arr) => (arr[i] = v * 110));
  const waterMesh = new T.Mesh(waterGeo, mt.water);
  waterMesh.position.set(0, -1.8, 0);
  scene.add(waterMesh);

  const landMat = new T.MeshStandardMaterial({ color: 0x152234, roughness: 0.85, metalness: 0.1 });
  for (const lm of track.landmasses) {
    const shape = new T.Shape();
    lm.poly.forEach(([x, z], idx) => (idx ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
    geo.rotateX(-pi / 2);
    const mesh = new T.Mesh(geo, landMat);
    mesh.position.y = -2.0;
    scene.add(mesh);
  }

  const parkMat = new T.MeshBasicMaterial({ color: 0x133830, side: T.DoubleSide });
  for (const flat of track.parks) {
    const shape = new T.Shape();
    for (let j = 0; j < flat.length; j += 2) {
      if (j === 0) shape.moveTo(flat[j], -flat[j + 1]);
      else shape.lineTo(flat[j], -flat[j + 1]);
    }
    shape.closePath();
    const geo = new T.ShapeGeometry(shape); geo.rotateX(-pi / 2);
    const m = new T.Mesh(geo, parkMat); m.position.y = 0.25; scene.add(m);
  }

  solid.draw(scene, mt.pbrSolid, true);
  glow.draw(scene, mt.post);

  // Tokyo Bay Night Ships + Traditional Lantern Yakatabune Boats
  const ships = [];
  for (const [sx, sz, ang, spd, isYaka] of [
    [-120, -450, 0.4, 6.5, false],
    [360, -180, -0.5, 4.2, true],
    [480, 120, 0.15, 3.8, true],
    [-460, 820, 0.25, 4.8, false],
    [150, 1250, -0.3, 5.8, false],
  ]) {
    const b = new Batch();
    if (isYaka) {
      b.block([0, 0, 0], 24, 2.8, 7, 0x3b2418, 0x6b4228);
      b.block([0, 2.8, 0], 18, 2.4, 6, 0xffe096); // Warm glowing paper-screen cabin
      b.block([0, 5.2, 0], 20, 0.8, 6.8, 0x241c1a);
      for (let lx = -8; lx <= 8; lx += 3.2) b.block([lx, 4.6, 3.5], 0.6, 0.8, 0.6, 0xff4e2a); // Red lanterns!
    } else {
      b.block([0, 0, 0], 46, 4.2, 11, 0x1a2c44, 0xdde8f5);
      b.block([0, 4.2, 0], 28, 3.6, 8.5, 0xf2f6fa);
      b.block([0, 5.4, 4.4], 24, 1.4, 0.3, 0xffd27d);
      b.block([0, 5.4, -4.4], 24, 1.4, 0.3, 0xffd27d);
    }
    const o = b.draw(scene, mt.post);
    o.position.set(sx, -1.5, sz); o.rotation.y = ang;
    ships.push({ o, sx, sz, ang, spd });
  }

  return (clock) => {
    for (const s of ships) {
      s.o.position.x = s.sx + Math.sin(clock * 0.04 * s.spd) * 140;
      s.o.position.z = s.sz + Math.cos(clock * 0.03 * s.spd) * 70;
      s.o.position.y = -1.5 + Math.sin(clock * 2.1 + s.sx) * 0.14;
    }
    for (const b of anim.beacons) b.visible = Math.sin(clock * 4.5) > -0.2;
    if (anim.fujiSphere) anim.fujiSphere.material.emissiveIntensity = 0.45 + 0.32 * Math.sin(clock * 1.8);
    if (anim.yurikamome) {
      const t = (clock * 0.045) % 1;
      const sy = bStart + (bEnd - bStart) * t;
      const py = point(sy);
      anim.yurikamome.position.set(py.x, py.y - 8.5, py.z);
      anim.yurikamome.rotation.y = Math.atan2(py.fx, py.fz);
    }
    mt.water.map.offset.x = clock * 0.004;
    mt.water.map.offset.y = clock * 0.006;
  };
}

// High-Detail Banked 4m 3D Expressway, Shuto Noise Barriers, Viaduct Piers & Underwater Tunnel
function buildExpressway(scene, mt) {
  const N = Math.round(L / 4);
  const d = L / N;

  makeJapaneseHighwaySign(scene, 0, '11', '高智能方程式 GEO · 東京灣岸', 'ODAIBA START / FINISH  •  TOKYO WANGAN', true);
  const gantries = [
    [520, '11', 'レインボーブリッジ  芝浦', 'Rainbow Bridge · Shibaura'],
    [2250, '1', '芝浦JCT  1号羽田線・都心環状', 'Shibaura JCT · Route 1 Haneda'],
    [3900, 'C1', '浜崎橋JCT  都心環状線 C1', 'Hamazakibashi JCT · C1 Inner Loop'],
    [4950, 'C1', '芝公園  東京タワー・増上寺', 'Shiba Park · Tokyo Tower · Zojo-ji'],
    [7650, '1', '天王洲アイル  品川埠頭・大井', 'Tennozu Isle · Shinagawa Wharf'],
    [9850, 'B', '大井JCT  湾岸線 B 東京港トンネル', 'Oi JCT · Bayshore B · Tokyo Port Tunnel'],
    [12200, 'B', '有明JCT  臨海副都心・お台場', 'Ariake JCT · Rinkai-Fukutoshin · Odaiba'],
  ];
  for (const g of gantries) makeJapaneseHighwaySign(scene, ...g);
  const archPositions = [0, ...gantries.map((g) => g[0])];

  const pierMatrices = [];
  const lampMatrices = [];
  const dummy = new T.Object3D();

  for (let start = 0; start < N; start += 45) {
    const roadBatch = new Batch();
    const solidBatch = new Batch();
    const barrierBatch = new Batch();
    const glassBatch = new Batch();

    for (let i = start; i < Math.min(N, start + 45); i++) {
      const r = i * d;
      const p = point(r);
      const q = point((i + 1) * d);
      // Include curve banking elevation offset r * sin(bank)
      const V = (o, x, y) => [o.x - x * o.fz, o.y + y + x * Math.sin(o.bank || 0), o.z + x * o.fx];
      const A = (x, y = 0) => V(p, x, y);
      const B = (x, y = 0) => V(q, x, y);
      const strip = (x, y, X, Y, col) => solidBatch.quad(A(x, y), A(X, Y), B(X, Y), B(x, y), col);

      const inTun = isTunnel(r);
      const onBr = isBridge(r);
      roadBatch.quad(A(-p.w), A(p.w), B(q.w), B(-q.w), inTun ? 0x9ab0c4 : 0xffffff, 1, d / 24, 0, r / 24);

      if (!inTun && p.y > 4) {
        strip(-p.w - 0.8, -1.7, p.w + 0.8, -1.7, onBr ? 0x3f536e : 0x263244);
        strip(-p.w - 0.8, -1.7, -p.w - 0.5, 0.1, 0x38465a);
        strip(p.w + 0.5, 0.1, p.w + 0.8, -1.7, 0x38465a);

        // Rainbow Bridge lower deck slab (for Yurikamome & Route 482)
        if (onBr) {
          strip(-p.w - 2.2, -10.5, p.w + 2.2, -10.5, 0x2e3e54);
          if (i % 3 === 0) {
            solidBatch.block(A(-p.w - 1.2, -10.5), 0.7, 9.2, 0.7, 0x8ea6c2);
            solidBatch.block(A(p.w + 1.2, -10.5), 0.7, 9.2, 0.7, 0x8ea6c2);
          }
        } else if (i % 12 === 0) {
          dummy.position.set(p.x, p.y * 0.5 - 1.7, p.z);
          dummy.rotation.set(0, Math.atan2(p.fx, p.fz), 0);
          dummy.scale.set(1, Math.max(1, p.y), 1);
          dummy.updateMatrix();
          pierMatrices.push(dummy.matrix.clone());
        }
      }

      if (inTun) {
        const tw = p.w + 1.4;
        strip(-tw, 8.2, tw, 8.2, 0x1d2536);
        for (const s of [-1, 1]) {
          strip(tw * s, -0.5, tw * s, 8.2, i % 2 ? 0x627086 : 0x56647a);
          strip((tw - 0.08) * s, 2.2, (tw - 0.08) * s, 2.85, 0x006a38);
          strip(s * 5.8, 8.05, s * 5.8 + 0.45, 8.05, i % 3 ? 0xffe4a8 : 0x364052);
          if (i % 6 === 0) solidBatch.block(A(s * (tw - 0.2), 1.4), 0.25, 0.8, 0.25, 0xffaa44);
        }
        if (i % 10 === 0) solidBatch.block(A(0, 7.1), 2.8, 0.9, 1.8, 0x2f3b52);
      }

      for (const k of [-1, 1]) {
        const x = p.w * k, y = q.w * k;
        solidBatch.quad(A(x - 0.1 * k, 0.012), A(x, 0.012), B(y, 0.012), B(y - 0.1 * k, 0.012), 0xf4c554);
        const curbCol = Math.abs(p.k) > 0.0022 ? (i % 2 ? 0xf0f4f8 : 0xe53935) : 0x455368;
        solidBatch.quad(A(x, 0.02), B(y, 0.02), B(y + 0.48 * k, 0.09), A(x + 0.48 * k, 0.09), curbCol);
        solidBatch.quad(A(x + 0.48 * k, -0.1), B(y + 0.48 * k, -0.1), B(y + 0.48 * k, 1.12), A(x + 0.48 * k, 1.12), 0x27364a);
        solidBatch.quad(A(x + 0.48 * k, 1.12), B(y + 0.48 * k, 1.12), B(y + 0.92 * k, 1.12), A(x + 0.92 * k, 1.12), 0x8ea4be);
        barrierBatch.quad(A(x + 0.41 * k, 0.14), B(y + 0.41 * k, 0.14), B(y + 0.41 * k, 1.04), A(x + 0.41 * k, 1.04), 0xffffff, -k * 0.5, 1, (-k * (i % 2)) / 2);

        // Authentic Shuto Expressway polycarbonate sound-barrier walls in urban segments (open view on Rainbow Bridge!)
        if (!inTun && !onBr) {
          glassBatch.quad(A(x + 0.78 * k, 1.12), B(y + 0.78 * k, 1.12), B(y + 0.78 * k, 2.85), A(x + 0.78 * k, 2.85), 0xffffff);
        }

        if (!inTun && i % 9 === 0) {
          const [lx, ly, lz] = A(x + k * 1.1, 0);
          dummy.position.set(lx, ly, lz);
          dummy.rotation.set(0, Math.atan2(p.fx, p.fz) + (k > 0 ? 0 : pi), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          lampMatrices.push(dummy.matrix.clone());
        }

        if (Math.abs(p.k) > 0.0045 && Math.sign(p.k) === -k && i % 3 === 0) {
          const pos = (u, h) => V(p, x + u, h);
          solidBatch.quad(pos(-0.9, 1.25), pos(0.9, 1.25), pos(0.9, 2.55), pos(-0.9, 2.55), 0x111722);
          solidBatch.quad(pos(-0.5, 1.45), pos(0.5, 1.45), pos(0.5, 2.35), pos(-0.5, 2.35), 0xffcc33);
        }
      }

      if (i === 0) {
        for (let j = -16; j < 16; j++) {
          for (let k = 0; k < 3; k++) {
            const p0 = point(k * 0.65), p1 = point((k + 1) * 0.65);
            solidBatch.quad(V(p0, j * 0.62, 0.03), V(p0, (j + 1) * 0.62, 0.03), V(p1, (j + 1) * 0.62, 0.03), V(p1, j * 0.62, 0.03), (j + k) % 2 === 0 ? 0xffffff : 0x101620);
          }
        }
      }

      if (i === 0 || archPositions.some((v) => v >= r && v < r + d)) {
        for (const s of [-1, 1]) solidBatch.block(A((p.w + 0.95) * s, 0), 0.45, 9.7, 0.45, 0xa8bcd2);
        solidBatch.quad(A(-p.w - 1.1, 9.2), A(p.w + 1.1, 9.2), A(p.w + 1.1, 9.75), A(-p.w - 1.1, 9.75), 0x6c8098);
      }
    }

    roadBatch.draw(scene, mt.road, true);
    solidBatch.draw(scene, mt.post);
    barrierBatch.draw(scene, mt.barrier);
    glassBatch.draw(scene, mt.noiseGlass);
  }

  if (pierMatrices.length) {
    const piers = new T.InstancedMesh(new T.BoxGeometry(3.6, 1.0, 3.6), new T.MeshStandardMaterial({ color: 0x3b485b, roughness: 0.85 }), pierMatrices.length);
    pierMatrices.forEach((m, i) => piers.setMatrixAt(i, m));
    piers.instanceMatrix.needsUpdate = true;
    scene.add(piers);
  }

  if (lampMatrices.length) {
    const poleGeo = new T.CylinderGeometry(0.11, 0.16, 8.6, 6); poleGeo.translate(0, 4.3, 0);
    const poles = new T.InstancedMesh(poleGeo, new T.MeshStandardMaterial({ color: 0x7b90a8, metalness: 0.6, roughness: 0.4 }), lampMatrices.length);
    const headGeo = new T.BoxGeometry(1.65, 0.24, 0.62); headGeo.translate(-0.9, 8.55, 0);
    const heads = new T.InstancedMesh(headGeo, new T.MeshBasicMaterial({ color: 0xffe8b5 }), lampMatrices.length);
    lampMatrices.forEach((m, i) => { poles.setMatrixAt(i, m); heads.setMatrixAt(i, m); });
    poles.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
    scene.add(poles, heads);
  }
}

export function buildWorld(resources, renderer) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x071326);
  scene.fog = new T.FogExp2(0x0c1b34, 0.00024);

  const skyGeo = new T.CylinderGeometry(9600, 9600, 6200, 72, 1, true);
  const uv = skyGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.0, clamp(uv.getY(i) * 1.15 - 0.05, 0, 1));
  const sky = new T.Mesh(skyGeo, new T.MeshBasicMaterial({ map: resources.sky, side: T.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  scene.add(sky);

  scene.environment = buildNightEnvMap(renderer);
  scene.environmentIntensity = 1.35;

  const moonLight = new T.DirectionalLight(0xa4d0ff, 1.7);
  moonLight.position.set(-1.2, 2.3, 0.9);
  scene.add(moonLight);

  const cityRim = new T.DirectionalLight(0xffb878, 0.95);
  cityRim.position.set(1.4, 1.0, -1.2);
  scene.add(cityRim);

  scene.add(new T.HemisphereLight(0x4270ab, 0x18253d, 1.25));

  const mt = textureBank(resources.faces);
  populateCity(scene, mt);
  buildVegetation(scene);
  const updateBay = buildLandmarks(scene, mt);
  buildExpressway(scene, mt);

  return { scene, sky, updateBay };
}
