// Formula Geo · Hakone Mountain Hillclimb Phase 2 (Fixed Road Winding, Zero Terrain Clipping,
// Zero White Mist Planes, 4m Roadbed Embankments, Guardrail Posts, Overhead Route 1 Gantries,
// 3-Tier Sugi Cedars, 402 Multi-Wing Ryokans & 12 Independent Hakone Landmarks)
import * as T from 'three';
import { hakoneData as track, hakonePoint as point, hakoneL as L, clamp, hakoneCurvature as bend } from './tracks.js';
import skyHakoneUrl from './textures/sky_hakone_morning.png';
import facadeHakoneUrl from './textures/facade_hakone_ryokan.png';

export function canvasTex(w, h, fn, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(c);
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeAsphaltTextures() {
  const map = canvasTex(512, 512, (ctx, w, h) => {
    // Rich dark charcoal Japanese mountain touge asphalt
    ctx.fillStyle = '#252a32';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9500; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      const v = 30 + (i % 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Realistic tire wear tracks & subtle braking dark streaks
    ctx.fillStyle = 'rgba(12,14,18,0.36)';
    ctx.fillRect(w * 0.20, 0, w * 0.16, h);
    ctx.fillRect(w * 0.64, 0, w * 0.16, h);
    // Concrete drainage gutters on edges
    ctx.fillStyle = '#686e75';
    ctx.fillRect(0, 0, w * 0.044, h);
    ctx.fillRect(w * 0.956, 0, w * 0.044, h);
    // Crisp Japanese Route 1 yellow-orange no-passing center line
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(w * 0.484, 0, w * 0.032, h);
    // Bright white outer lane shoulder lines
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(w * 0.058, 0, w * 0.024, h);
    ctx.fillRect(w * 0.918, 0, w * 0.024, h);
    // Road joint seam + storm drain grates
    ctx.fillStyle = 'rgba(10,12,16,0.55)';
    ctx.fillRect(0, h * 0.5, w, 3);
    ctx.fillStyle = '#1d2228';
    ctx.fillRect(w * 0.01, h * 0.24, w * 0.028, 24);
    ctx.fillRect(w * 0.962, h * 0.74, w * 0.028, 24);
  }, true);
  map.anisotropy = 8;

  const bump = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5500; i++) {
      const v = 84 + (i * 29) % 92;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
    }
  }, false);

  const rough = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b8b8b8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(w * 0.20, 0, w * 0.16, h);
    ctx.fillRect(w * 0.64, 0, w * 0.16, h);
  }, false);

  return { map, bump, rough };
}

function makeRetainingWallTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#737971';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4c524a';
    ctx.lineWidth = 3;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      const shift = ((y / 32) % 2) * 32;
      for (let x = shift; x < w; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke();
      }
    }
    for (let i = 0; i < 6; i++) {
      const wx = 32 + i * 42;
      const wy = 96 + (i % 2) * 64;
      ctx.fillStyle = '#222621';
      ctx.beginPath(); ctx.arc(wx, wy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(50, 82, 42, 0.45)';
      ctx.fillRect(wx - 4, wy + 5, 8, 52);
    }
  }, true);
}

export async function loadTextures() {
  const loader = new T.TextureLoader();
  const [skyTex, facadeTex] = await Promise.all([
    loader.loadAsync(skyHakoneUrl),
    loader.loadAsync(facadeHakoneUrl),
  ]);
  skyTex.colorSpace = T.SRGBColorSpace;
  skyTex.mapping = T.EquirectangularReflectionMapping;
  facadeTex.colorSpace = T.SRGBColorSpace;
  return { skyTex, facadeTex };
}

function buildDemTerrain(scene) {
  const d = track.dem;
  const nx = d.nx, nz = d.nz, heights = d.heights;
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  const dxStep = (d.x1 - d.x0) / (nx - 1);
  const dzStep = (d.z1 - d.z0) / (nz - 1);

  for (let iz = 0; iz < nz; iz++) {
    const z = d.z0 + iz * dzStep;
    for (let ix = 0; ix < nx; ix++) {
      const x = d.x0 + ix * dxStep;
      const idx = iz * nx + ix;
      const y = heights[idx];
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = z;

      const hL = heights[iz * nx + Math.max(0, ix - 1)];
      const hR = heights[iz * nx + Math.min(nx - 1, ix + 1)];
      const hU = heights[Math.max(0, iz - 1) * nx + ix];
      const hD = heights[Math.min(nz - 1, iz + 1) * nx + ix];
      const slope = Math.hypot((hR - hL) / (2 * dxStep), (hD - hU) / (2 * dzStep));

      let r, g, b;
      if (y < 722.2 && x < -1400) {
        r = 0.12; g = 0.22; b = 0.29;
      } else if (slope > 0.38) {
        const v = 0.28 + ((ix * 7 + iz * 13) % 9) * 0.008;
        r = v; g = v + 0.02; b = v;
      } else if (y > 1030) {
        r = 0.28; g = 0.40; b = 0.20;
      } else {
        const t = clamp((y - 90) / 850, 0, 1);
        r = 0.12 + t * 0.08;
        g = 0.25 + t * 0.09;
        b = 0.11 + t * 0.05;
      }
      col[idx * 3] = r; col[idx * 3 + 1] = g; col[idx * 3 + 2] = b;
    }
  }

  const indices = [];
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix, b = a + 1, c = a + nx, e = c + 1;
      indices.push(a, c, b, b, c, e);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildHayakawaRiver(scene) {
  const pts = track.hayakawa || [];
  if (pts.length < 2) return;
  const rPos = [], rIdx = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z] = pts[i];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const prev = pts[Math.max(0, i - 1)];
    const tx = next[0] - prev[0], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, tz) || 1;
    const rx = -tz / tl, rz = tx / tl;
    const hw = 18.0;
    rPos.push(x - rx * hw, y, z - rz * hw, x + rx * hw, y, z + rz * hw);
    if (i < pts.length - 1) {
      const b = i * 2;
      // Correct upward-facing winding
      rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(rPos, 3));
  geo.setIndex(rIdx);
  geo.computeVertexNormals();
  scene.add(new T.Mesh(geo, new T.MeshStandardMaterial({
    color: 0x267c9c, roughness: 0.16, metalness: 0.45, side: T.DoubleSide,
  })));
}

function buildLakeAshi(scene) {
  const poly = track.lakeAshi;
  if (!poly?.length) return null;
  const shape = new T.Shape();
  poly.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();

  const geo = new T.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const waterTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#185476';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.09)' : 'rgba(110,190,235,0.13)';
      ctx.fillRect((i * 37) % w, (i * 19) % h, 26 + (i % 24), 2);
    }
  }, true);
  waterTex.repeat.set(26, 26);

  const lake = new T.Mesh(geo, new T.MeshStandardMaterial({
    map: waterTex, color: 0x1e6084, roughness: 0.12, metalness: 0.58, envMapIntensity: 1.4,
  }));
  lake.position.y = track.lakeElevM || 723.0;
  scene.add(lake);
  return { lake, waterTex };
}

function buildBankedRoadAndWalls(scene) {
  const step = 4;
  const count = Math.floor(L / step);
  const rPos = [], rUv = [], rIdx = [];
  const shPos = [], shIdx = [];
  const embPos = [], embCol = [], embIdx = [];
  const wallPos = [], wallUv = [], wallIdx = [];
  const railPos = [], railIdx = [];
  const curbPos = [], curbUv = [], curbIdx = [];
  const postMatrices = [];

  const { map: asphaltMap, bump: asphaltBump, rough: asphaltRough } = makeAsphaltTextures();
  const wallTex = makeRetainingWallTex();
  const curbTex = canvasTex(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, h / 2, w, h / 2);
  }, true);

  for (let i = 0; i <= count; i++) {
    const s = Math.min(L, i * step);
    const p = point(s, 0);
    const hw = p.w;

    const lx = p.cx - p.rx * hw, ly = p.cy - p.ry * hw, lz = p.cz - p.rz * hw;
    const rx = p.cx + p.rx * hw, ry = p.cy + p.ry * hw, rz = p.cz + p.rz * hw;
    rPos.push(lx, ly + 0.08, lz, rx, ry + 0.08, rz);
    rUv.push(0, s / 14, 1, s / 14);

    // 4m-sampled concrete road shoulders (1.4m outside asphalt on both sides)
    const shL = [p.cx - p.rx * (hw + 1.4), p.cy - p.ry * hw + 0.02, p.cz - p.rz * (hw + 1.4)];
    const shR = [p.cx + p.rx * (hw + 1.4), p.cy + p.ry * hw + 0.02, p.cz + p.rz * (hw + 1.4)];
    shPos.push(lx, ly + 0.04, lz, ...shL, rx, ry + 0.04, rz, ...shR);

    // 4m-sampled Uphill Retaining Wall (Left mountain side)
    const wOffL = hw + 1.35;
    const wlBase = [p.cx - p.rx * wOffL, p.cy - p.ry * hw - 0.5, p.cz - p.rz * wOffL];
    const wlTop = [p.cx - p.rx * (wOffL + 1.2), p.cy - p.ry * hw + 6.2, p.cz - p.rz * (wOffL + 1.2)];
    wallPos.push(...wlBase, ...wlTop);
    wallUv.push(s / 10, 0, s / 10, 1);

    // 4m-sampled Seamless Mountain Cut & Valley Embankment Skirts (bridges road -> recessed DEM with ZERO clipping!)
    const upFar = [p.cx - p.rx * (hw + 68), p.cy - p.ry * hw + 22.0, p.cz - p.rz * (hw + 68)];
    const dnFar = [p.cx + p.rx * (hw + 55), p.cy + p.ry * hw - 22.0, p.cz + p.rz * (hw + 55)];
    embPos.push(...wlTop, ...upFar, ...shR, ...dnFar);
    // Lush dark mossy Hakone hillside vertex colors
    embCol.push(0.18, 0.30, 0.15,  0.14, 0.26, 0.13,  0.22, 0.28, 0.17,  0.13, 0.24, 0.12);

    // White Japanese W-beam guardrails (height 0.42m..0.84m)
    railPos.push(
      p.cx - p.rx * (hw + 0.45), p.cy - p.ry * hw + 0.42, p.cz - p.rz * (hw + 0.45),
      p.cx - p.rx * (hw + 0.45), p.cy - p.ry * hw + 0.84, p.cz - p.rz * (hw + 0.45),
      p.cx + p.rx * (hw + 0.45), p.cy + p.ry * hw + 0.42, p.cz + p.rz * (hw + 0.45),
      p.cx + p.rx * (hw + 0.45), p.cy + p.ry * hw + 0.84, p.cz + p.rz * (hw + 0.45)
    );

    // Steel guardrail posts every 8m
    if (i % 2 === 0) {
      postMatrices.push(
        [p.cx - p.rx * (hw + 0.52), p.cy - p.ry * hw, p.cz - p.rz * (hw + 0.52)],
        [p.cx + p.rx * (hw + 0.52), p.cy + p.ry * hw, p.cz + p.rz * (hw + 0.52)]
      );
    }

    // Red-white hairpin rumble curbs along bends
    const sharp = Math.abs(bend(s)) > 0.0028;
    const cLift = sharp ? 0.13 : -0.45;
    curbPos.push(
      p.cx - p.rx * (hw - 0.12), p.cy - p.ry * hw + cLift, p.cz - p.rz * (hw - 0.12),
      p.cx - p.rx * (hw + 0.36), p.cy - p.ry * hw + cLift, p.cz - p.rz * (hw + 0.36),
      p.cx + p.rx * (hw - 0.12), p.cy + p.ry * hw + cLift, p.cz + p.rz * (hw - 0.12),
      p.cx + p.rx * (hw + 0.36), p.cy + p.ry * hw + cLift, p.cz + p.rz * (hw + 0.36)
    );
    curbUv.push(0, s / 4, 1, s / 4, 0, s / 4, 1, s / 4);

    if (i < count) {
      const b = i * 2;
      // FIXED UPWARD-FACING WINDING (normal = +Y!)
      rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      wallIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      const rb = i * 4;
      shIdx.push(rb, rb + 1, rb + 4, rb + 1, rb + 5, rb + 4);
      shIdx.push(rb + 2, rb + 6, rb + 3, rb + 3, rb + 6, rb + 7);
      embIdx.push(rb, rb + 1, rb + 4, rb + 1, rb + 5, rb + 4);
      embIdx.push(rb + 2, rb + 6, rb + 3, rb + 3, rb + 6, rb + 7);
      railIdx.push(rb, rb + 4, rb + 1, rb + 1, rb + 4, rb + 5);
      railIdx.push(rb + 2, rb + 3, rb + 6, rb + 3, rb + 7, rb + 6);
      curbIdx.push(rb, rb + 1, rb + 4, rb + 1, rb + 5, rb + 4);
      curbIdx.push(rb + 2, rb + 6, rb + 3, rb + 3, rb + 6, rb + 7);
    }
  }

  const roadGeo = new T.BufferGeometry();
  roadGeo.setAttribute('position', new T.Float32BufferAttribute(rPos, 3));
  roadGeo.setAttribute('uv', new T.Float32BufferAttribute(rUv, 2));
  roadGeo.setIndex(rIdx);
  roadGeo.computeVertexNormals();
  const roadMesh = new T.Mesh(roadGeo, new T.MeshStandardMaterial({
    map: asphaltMap, bumpMap: asphaltBump, bumpScale: 0.08,
    roughnessMap: asphaltRough, roughness: 0.72, metalness: 0.08, side: T.DoubleSide,
  }));
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  const shGeo = new T.BufferGeometry();
  shGeo.setAttribute('position', new T.Float32BufferAttribute(shPos, 3));
  shGeo.setIndex(shIdx);
  shGeo.computeVertexNormals();
  scene.add(new T.Mesh(shGeo, new T.MeshStandardMaterial({ color: 0x5c636a, roughness: 0.9, side: T.DoubleSide })));

  const embGeo = new T.BufferGeometry();
  embGeo.setAttribute('position', new T.Float32BufferAttribute(embPos, 3));
  embGeo.setAttribute('color', new T.Float32BufferAttribute(embCol, 3));
  embGeo.setIndex(embIdx);
  embGeo.computeVertexNormals();
  scene.add(new T.Mesh(embGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide })));

  const wallGeo = new T.BufferGeometry();
  wallGeo.setAttribute('position', new T.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('uv', new T.Float32BufferAttribute(wallUv, 2));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();
  scene.add(new T.Mesh(wallGeo, new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9, side: T.DoubleSide })));

  const railGeo = new T.BufferGeometry();
  railGeo.setAttribute('position', new T.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  scene.add(new T.Mesh(railGeo, new T.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.35, metalness: 0.45, side: T.DoubleSide })));

  // Instanced steel guardrail posts
  const postGeo = new T.CylinderGeometry(0.06, 0.06, 0.95, 6);
  postGeo.translate(0, 0.45, 0);
  const postInst = new T.InstancedMesh(postGeo, new T.MeshStandardMaterial({ color: 0xbec6ce, metalness: 0.6, roughness: 0.4 }), postMatrices.length);
  const dummy = new T.Object3D();
  postMatrices.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  });
  scene.add(postInst);

  const curbGeo = new T.BufferGeometry();
  curbGeo.setAttribute('position', new T.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('uv', new T.Float32BufferAttribute(curbUv, 2));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  scene.add(new T.Mesh(curbGeo, new T.MeshStandardMaterial({ map: curbTex, roughness: 0.6, side: T.DoubleSide })));

  // Start, Finish & Japanese Route 1 Overhead Directional Sign Gantries
  const gantryMat = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
  const buildGantry = (sPos, topLine, subLine, bgHex, accentHex, withCheckered = false) => {
    const p = point(sPos, 0);
    const grp = new T.Group();
    grp.position.set(p.cx, p.cy, p.cz);
    grp.rotation.y = p.yaw;
    const span = p.w * 2 + 2.4;
    for (const side of [-1, 1]) {
      const post = new T.Mesh(new T.BoxGeometry(0.55, 8.2, 0.55), gantryMat);
      post.position.set(side * (p.w + 0.9), 4.1, 0);
      grp.add(post);
    }
    const signTex = canvasTex(512, 144, (ctx, w, h) => {
      ctx.fillStyle = bgHex; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = accentHex; ctx.fillRect(14, 14, w - 28, 10);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 38px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(topLine, w / 2, 72);
      ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 24px sans-serif';
      ctx.fillText(subLine, w / 2, 114);
    });
    const beam = new T.Mesh(new T.BoxGeometry(span * 0.85, 2.3, 0.35), new T.MeshStandardMaterial({ map: signTex, roughness: 0.35 }));
    beam.position.set(0, 7.6, 0);
    grp.add(beam);

    if (withCheckered) {
      const chkTex = canvasTex(256, 64, (ctx) => {
        for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
          ctx.fillRect(x * 16, y * 32, 16, 32);
        }
      });
      const strip = new T.Mesh(new T.PlaneGeometry(p.w * 1.9, 2.8), new T.MeshBasicMaterial({ map: chkTex }));
      strip.rotation.x = -Math.PI / 2;
      strip.position.y = 0.14;
      grp.add(strip);
    }
    scene.add(grp);
  };

  buildGantry(48, '箱根山岳極速賽 START · 箱根湯本', '国道1号 HAKONE-YUMOTO 標高96m', '#0f172a', '#0ea5e9', true);
  buildGantry(2350, '↑ 大平台・宮ノ下   国道1号', 'OHIRADAI HAIRPINS · MIYANOSHITA', '#0369a1', '#facc15', false);
  buildGantry(5350, '↑ 小涌谷・元箱根   宮ノ下', 'KOWAKUDANI · FUJIYA HOTEL', '#0369a1', '#facc15', false);
  buildGantry(8850, '↑ 元箱根・芦ノ湖   標高874m', 'MOTO-HAKONE · LAKE ASHI', '#0369a1', '#facc15', false);
  buildGantry(L - 12, 'FINISH · 蘆之湖・箱根關所', 'LAKE ASHI · HAKONE CHECKPOINT 723m', '#0f172a', '#f59e0b', true);
}

function buildStreetFurniture(scene) {
  const poleMat = new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 });
  const hoodMat = new T.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.2 });
  const glassMat = new T.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.96, roughness: 0.04 });
  for (const [mx, my, mz, yaw] of track.mirrors || []) {
    const mg = new T.Group();
    mg.position.set(mx, my, mz);
    mg.rotation.y = yaw;
    const pole = new T.Mesh(new T.CylinderGeometry(0.09, 0.10, 4.1, 8), poleMat);
    pole.position.y = 2.05;
    mg.add(pole);
    const hood = new T.Mesh(new T.CylinderGeometry(0.64, 0.64, 0.22, 14), hoodMat);
    hood.rotation.x = Math.PI / 2;
    hood.position.set(0, 3.7, 0.12);
    mg.add(hood);
    const face = new T.Mesh(new T.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), glassMat);
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 3.7, 0.15);
    mg.add(face);
    scene.add(mg);
  }

  const chevTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(28, 12); ctx.lineTo(72, 12); ctx.lineTo(108, 64); ctx.lineTo(72, 116); ctx.lineTo(28, 116); ctx.lineTo(64, 64);
    ctx.closePath(); ctx.fill();
  });
  const chevMat = new T.MeshStandardMaterial({ map: chevTex, roughness: 0.35 });
  const greyPost = new T.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.5, roughness: 0.45 });
  for (const [cx, cy, cz, yaw, dir] of track.chevrons || []) {
    const cg = new T.Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = yaw;
    const p = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.2, 6), greyPost);
    p.position.y = 1.1; cg.add(p);
    const b = new T.Mesh(new T.BoxGeometry(1.15, 0.95, 0.08), chevMat);
    b.position.y = 1.85;
    if (dir < 0) b.scale.x = -1;
    cg.add(b);
    scene.add(cg);
  }

  const poles = track.poles || [];
  if (poles.length) {
    const concreteMat = new T.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    const poleGeo = new T.CylinderGeometry(0.14, 0.22, 10.5, 7);
    poleGeo.translate(0, 5.25, 0);
    const armGeo = new T.BoxGeometry(2.6, 0.14, 0.14);
    armGeo.translate(0, 9.4, 0);
    const poleInst = new T.InstancedMesh(poleGeo, concreteMat, poles.length);
    const armInst = new T.InstancedMesh(armGeo, greyPost, poles.length);
    const dummy = new T.Object3D();
    poles.forEach(([px, py, pz, yaw], i) => {
      dummy.position.set(px, py - 0.4, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      armInst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(poleInst, armInst);
  }
}

function buildInstancedForest(scene) {
  const trees = track.trees || [];
  if (!trees.length) return;
  const bySp = [[], [], [], []];
  for (const t of trees) bySp[t[4] || 0].push(t);
  const dummy = new T.Object3D();

  const tallTrees = [...bySp[0], ...bySp[1], ...bySp[2]];
  const trunkGeo = new T.CylinderGeometry(0.24, 0.44, 7.0, 6);
  trunkGeo.translate(0, 3.5, 0);
  const trunkInst = new T.InstancedMesh(trunkGeo, new T.MeshStandardMaterial({ color: 0x453020, roughness: 0.95 }), tallTrees.length);
  tallTrees.forEach(([x, y, z, sc], i) => {
    dummy.position.set(x, y - 0.6, z);
    dummy.scale.set(sc, sc * 1.18, sc);
    dummy.rotation.y = (i * 1.7) % 6.28;
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunkInst);

  // Species 0: 3-Tier Layered Japanese Sugi Cedar (rich natural alpine silhouette!)
  if (bySp[0].length) {
    const t1 = new T.InstancedMesh(new T.ConeGeometry(3.2, 8.8, 8), new T.MeshStandardMaterial({ color: 0x16341d, roughness: 0.90 }), bySp[0].length);
    const t2 = new T.InstancedMesh(new T.ConeGeometry(2.5, 8.2, 8), new T.MeshStandardMaterial({ color: 0x1d4224, roughness: 0.88 }), bySp[0].length);
    const t3 = new T.InstancedMesh(new T.ConeGeometry(1.7, 7.6, 8), new T.MeshStandardMaterial({ color: 0x24502b, roughness: 0.86 }), bySp[0].length);
    bySp[0].forEach(([x, y, z, sc], i) => {
      dummy.rotation.y = (i * 2.1) % 6.28;
      dummy.scale.set(sc, sc, sc);
      dummy.position.set(x, y + 6.4 * sc, z); dummy.updateMatrix(); t1.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + 10.6 * sc, z); dummy.updateMatrix(); t2.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + 14.5 * sc, z); dummy.updateMatrix(); t3.setMatrixAt(i, dummy.matrix);
    });
    scene.add(t1, t2, t3);
  }

  // Species 1: 2-Tier Hinoki Cypress
  if (bySp[1].length) {
    const c1 = new T.InstancedMesh(new T.ConeGeometry(3.4, 9.2, 8), new T.MeshStandardMaterial({ color: 0x234a28, roughness: 0.88 }), bySp[1].length);
    const c2 = new T.InstancedMesh(new T.ConeGeometry(2.3, 8.0, 8), new T.MeshStandardMaterial({ color: 0x2c5a30, roughness: 0.86 }), bySp[1].length);
    bySp[1].forEach(([x, y, z, sc], i) => {
      dummy.rotation.y = (i * 1.9) % 6.28;
      dummy.scale.set(sc, sc, sc);
      dummy.position.set(x, y + 6.8 * sc, z); dummy.updateMatrix(); c1.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + 11.4 * sc, z); dummy.updateMatrix(); c2.setMatrixAt(i, dummy.matrix);
    });
    scene.add(c1, c2);
  }

  // Species 2: Hakone Mountain Maple (smooth rounded canopy)
  if (bySp[2].length) {
    const inst = new T.InstancedMesh(new T.SphereGeometry(3.6, 8, 6), new T.MeshStandardMaterial({ color: 0x8c4222, roughness: 0.88 }), bySp[2].length);
    bySp[2].forEach(([x, y, z, sc], i) => {
      dummy.position.set(x, y + 7.4 * sc, z);
      dummy.scale.set(sc * 1.15, sc * 0.78, sc * 1.15);
      dummy.rotation.y = (i * 2.7) % 6.28;
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(inst);
  }

  // Species 3: Hakone Roadside Hydrangeas (あじさい)
  if (bySp[3].length) {
    const bushInst = new T.InstancedMesh(new T.SphereGeometry(1.25, 7, 6), new T.MeshStandardMaterial({ color: 0x26522a, roughness: 0.92 }), bySp[3].length);
    const bloomInst = new T.InstancedMesh(new T.SphereGeometry(0.85, 7, 6), new T.MeshStandardMaterial({ color: 0x7a8cf8, roughness: 0.75 }), bySp[3].length);
    bySp[3].forEach(([x, y, z, sc], i) => {
      dummy.scale.set(sc * 1.2, sc * 0.72, sc * 1.2);
      dummy.position.set(x, y + 0.55 * sc, z);
      dummy.rotation.y = i;
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(sc * 0.9, sc * 0.62, sc * 0.9);
      dummy.position.set(x, y + 1.05 * sc, z);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(bushInst, bloomInst);
  }
}

function buildHakoneBuildings(scene, facadeTex) {
  const bldgs = track.buildings || [];
  const roofMat = new T.MeshStandardMaterial({ color: 0x262e38, roughness: 0.72, metalness: 0.18 });
  const ridgeMat = new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  const lanternMat = new T.MeshBasicMaterial({ color: 0xfef08a });

  const tileMats = [];
  for (let i = 0; i < 8; i++) {
    const t = facadeTex.clone();
    t.needsUpdate = true;
    t.repeat.set(0.25, 0.5);
    t.offset.set((i % 4) * 0.25, Math.floor(i / 4) * 0.5);
    tileMats.push(new T.MeshStandardMaterial({ map: t, roughness: 0.70, metalness: 0.08 }));
  }

  const kanbanWords = ['箱根温泉', '名物そば', '温泉旅館', 'お土産処', '甘酒茶屋', '寄木細工'];
  const kanbanMats = kanbanWords.map((txt, idx) => {
    const tex = canvasTex(64, 256, (ctx, w, h) => {
      ctx.fillStyle = idx % 2 === 0 ? '#f5efe0' : '#4a2e1e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = idx % 2 === 0 ? '#7f1d1d' : '#f59e0b';
      ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = idx % 2 === 0 ? '#1c1917' : '#fef3c7';
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
      [...txt].forEach((ch, ci) => ctx.fillText(ch, w / 2, 54 + ci * 50));
    });
    return new T.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  });

  bldgs.forEach(([baseY, h, styleIdx, roofType, hasWing, cx, cz, w, d, rot], bi) => {
    const grp = new T.Group();
    grp.position.set(cx, baseY, cz);
    grp.rotation.y = rot;

    const mat = tileMats[styleIdx % 8];
    const body = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    body.position.y = h * 0.5;
    grp.add(body);

    if (hasWing) {
      const wing = new T.Mesh(new T.BoxGeometry(w * 0.55, h * 0.72, d * 0.65), mat);
      wing.position.set(w * 0.45, h * 0.36, d * 0.28);
      grp.add(wing);
    }

    if (roofType === 1) {
      const roof = new T.Mesh(new T.ConeGeometry(Math.max(w, d) * 0.78, 3.8, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = h + 1.9;
      grp.add(roof);
      const ridge = new T.Mesh(new T.BoxGeometry(w * 0.52, 0.45, 0.45), ridgeMat);
      ridge.position.y = h + 3.65;
      grp.add(ridge);
    } else {
      const cap = new T.Mesh(new T.BoxGeometry(w + 1.3, 0.75, d + 1.3), roofMat);
      cap.position.y = h + 0.38;
      grp.add(cap);
    }

    if (bi % 2 === 0) {
      const sign = new T.Mesh(new T.BoxGeometry(0.9, 3.8, 0.16), kanbanMats[bi % kanbanMats.length]);
      sign.position.set(w * 0.46, Math.min(h * 0.55, 6.2), d * 0.52);
      grp.add(sign);
      const lantern = new T.Mesh(new T.SphereGeometry(0.32, 8, 6), lanternMat);
      lantern.position.set(-w * 0.36, 4.4, d * 0.54);
      grp.add(lantern);
    }
    scene.add(grp);
  });
}

function buildHakoneLandmarks(scene) {
  const animated = [];
  const lmById = Object.fromEntries((track.landmarks || []).map((l) => [l.id, l]));

  if (lmById.yumoto_station) {
    const lm = lmById.yumoto_station;
    const g = new T.Group();
    g.position.set(lm.x, lm.y, lm.z);
    const deck = new T.Mesh(new T.BoxGeometry(48, 5.6, 16), new T.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.8 }));
    deck.position.y = 2.8; g.add(deck);
    const roof = new T.Mesh(new T.CylinderGeometry(9.6, 9.6, 50, 14, 1, false, 0, Math.PI), new T.MeshStandardMaterial({ color: 0x93c5fd, metalness: 0.72, roughness: 0.14, transparent: true, opacity: 0.68 }));
    roof.rotation.z = Math.PI / 2; roof.position.y = 6.2; g.add(roof);
    scene.add(g);
  }

  if (lmById.kanrei_domon) {
    const lm = lmById.kanrei_domon;
    const g = new T.Group();
    g.position.set(lm.x, lm.y, lm.z);
    g.rotation.y = lm.yaw || 0;
    const agedConcrete = new T.MeshStandardMaterial({ color: 0x9c988e, roughness: 0.88 });
    const trimStone = new T.MeshStandardMaterial({ color: 0x767268, roughness: 0.9 });
    const len = 56, span = 21.5, h = 8.4;
    const roofSlab = new T.Mesh(new T.BoxGeometry(span, 1.3, len), agedConcrete);
    roofSlab.position.set(0, h, 0); g.add(roofSlab);
    const parapet = new T.Mesh(new T.BoxGeometry(span + 0.8, 0.9, len + 0.8), trimStone);
    parapet.position.set(0, h + 1.0, 0); g.add(parapet);
    const mWall = new T.Mesh(new T.BoxGeometry(1.4, h, len), agedConcrete);
    mWall.position.set(-span * 0.48, h * 0.5, 0); g.add(mWall);
    for (let z = -len * 0.45; z <= len * 0.45; z += 7.0) {
      const pilaster = new T.Mesh(new T.BoxGeometry(1.3, h, 1.5), trimStone);
      pilaster.position.set(span * 0.48, h * 0.5, z); g.add(pilaster);
    }
    scene.add(g);
  }

  if (lmById.deyamabashi) {
    const lm = lmById.deyamabashi;
    const g = new T.Group();
    g.position.set(lm.x, lm.y + 18, lm.z);
    g.rotation.y = 0.55;
    const redSteel = new T.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.65, roughness: 0.35 });
    const stone = new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 });
    const span = 76;
    g.add(new T.Mesh(new T.BoxGeometry(span, 1.5, 5.4), redSteel));
    for (const ax of [-span * 0.48, span * 0.48]) {
      const abut = new T.Mesh(new T.BoxGeometry(6, 28, 7), stone);
      abut.position.set(ax, -14, 0); g.add(abut);
    }
    for (const s of [-2.5, 2.5]) {
      const topChord = new T.Mesh(new T.BoxGeometry(span * 0.84, 0.55, 0.45), redSteel);
      topChord.position.set(0, 7.6, s); g.add(topChord);
      for (let x = -30; x <= 30; x += 6) {
        const strut = new T.Mesh(new T.BoxGeometry(0.42, 7.6, 0.42), redSteel);
        strut.position.set(x, 3.8, s); g.add(strut);
      }
    }
    const train = new T.Group();
    const carMat = new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.4 });
    const creamBand = new T.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
    for (let c = -1; c <= 1; c++) {
      const body = new T.Mesh(new T.BoxGeometry(11.6, 3.1, 2.65), carMat);
      body.position.set(c * 12.2, 2.35, 0); train.add(body);
      const win = new T.Mesh(new T.BoxGeometry(9.8, 1.05, 2.75), creamBand);
      win.position.set(c * 12.2, 2.65, 0); train.add(win);
    }
    g.add(train);
    animated.push((t) => { train.position.x = Math.sin(t * 0.26) * 20; });
    scene.add(g);
  }

  if (lmById.fujiya_hotel) {
    const lm = lmById.fujiya_hotel;
    const g = new T.Group();
    g.position.set(lm.x, lm.y - 2.0, lm.z - 22);
    const creamMat = new T.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.72 });
    const crimsonWood = new T.MeshStandardMaterial({ color: 0x88221e, roughness: 0.62 });
    const tileRoof = new T.MeshStandardMaterial({ color: 0x24333a, roughness: 0.68 });
    const copperGreen = new T.MeshStandardMaterial({ color: 0x3b6e5c, roughness: 0.55, metalness: 0.25 });
    const mainWing = new T.Mesh(new T.BoxGeometry(46, 15.5, 16), creamMat);
    mainWing.position.y = 7.75; g.add(mainWing);
    const flowerPalace = new T.Mesh(new T.BoxGeometry(22, 18.5, 14), creamMat);
    flowerPalace.position.set(28, 9.25, -4); g.add(flowerPalace);
    const timberBand = new T.Mesh(new T.BoxGeometry(46.6, 1.5, 16.5), crimsonWood);
    timberBand.position.y = 8.2; g.add(timberBand);
    const mainRoof = new T.Mesh(new T.ConeGeometry(29, 7.8, 4), tileRoof);
    mainRoof.rotation.y = Math.PI / 4; mainRoof.scale.set(1.25, 1, 0.55); mainRoof.position.y = 19.2; g.add(mainRoof);
    const fpRoof = new T.Mesh(new T.ConeGeometry(16, 6.2, 4), copperGreen);
    fpRoof.rotation.y = Math.PI / 4; fpRoof.position.set(28, 21.5, -4); g.add(fpRoof);
    const gable = new T.Mesh(new T.BoxGeometry(12.5, 5.8, 19.5), crimsonWood);
    gable.position.set(0, 12.6, 2.5); g.add(gable);
    scene.add(g);
  }

  const steamMat = new T.MeshBasicMaterial({ color: 0xf4f7fb, transparent: true, opacity: 0.28, depthWrite: false });
  const puffs = [];
  if (lmById.kowakudani_steam) {
    const lm = lmById.kowakudani_steam;
    for (let i = 0; i < 6; i++) {
      const puff = new T.Mesh(new T.SphereGeometry(4.0 + (i % 3) * 1.8, 10, 8), steamMat);
      puff.position.set(lm.x - 24 + (i % 3) * 8, lm.y + 4 + i * 3.5, lm.z - 20 + (i % 3) * 8);
      scene.add(puff);
      puffs.push({ mesh: puff, baseY: lm.y + 2, rise: 26, phase: i * 0.9, baseSc: 1.0 });
    }
  }
  if (lmById.owakudani_plume) {
    const lm = lmById.owakudani_plume;
    for (let i = 0; i < 5; i++) {
      const puff = new T.Mesh(new T.SphereGeometry(30 + (i % 3) * 12, 10, 8), steamMat);
      puff.position.set(lm.x + (i % 3) * 35, lm.y + 20 + i * 28, lm.z - (i % 2) * 30);
      scene.add(puff);
      puffs.push({ mesh: puff, baseY: lm.y + 15, rise: 130, phase: i * 1.1, baseSc: 1.1 });
    }
  }
  if (puffs.length) {
    animated.push((t) => {
      for (const p of puffs) {
        const cycle = (t * 0.25 + p.phase) % 1;
        p.mesh.position.y = p.baseY + cycle * p.rise;
        const sc = p.baseSc * (0.7 + cycle * 1.4);
        p.mesh.scale.set(sc, sc * 0.85, sc);
      }
    });
  }

  if (lmById.route1_summit) {
    const lm = lmById.route1_summit;
    const g = new T.Group();
    g.position.set(lm.x + 11.5, lm.y, lm.z);
    const pillar = new T.Mesh(new T.BoxGeometry(1.5, 5.6, 1.5), new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 }));
    pillar.position.y = 2.8; g.add(pillar);
    const signTex = canvasTex(512, 192, (ctx, w, h) => {
      ctx.fillStyle = '#0369a1'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('国道1号 最高地点', w / 2, 74);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 54px sans-serif';
      ctx.fillText('標高 874m', w / 2, 146);
    });
    const sign = new T.Mesh(new T.BoxGeometry(5.5, 2.1, 0.22), new T.MeshStandardMaterial({ map: signTex, roughness: 0.38 }));
    sign.position.set(0, 4.6, 0.85); g.add(sign);
    scene.add(g);
  }

  if (lmById.heiwa_torii) {
    const lm = lmById.heiwa_torii;
    const g = new T.Group();
    g.position.set(lm.x, lm.y, lm.z);
    g.rotation.y = -0.65;
    const vermilion = new T.MeshStandardMaterial({ color: 0xdc261c, roughness: 0.38, metalness: 0.14 });
    const blackCap = new T.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
    for (const s of [-4.4, 4.4]) {
      const col = new T.Mesh(new T.CylinderGeometry(0.56, 0.72, 14.0, 12), vermilion);
      col.position.set(s, 6.4, 0); g.add(col);
      const base = new T.Mesh(new T.CylinderGeometry(0.82, 0.92, 2.0, 12), blackCap);
      base.position.set(s, 0.8, 0); g.add(base);
    }
    const kasagi = new T.Mesh(new T.BoxGeometry(14.8, 1.05, 1.4), vermilion);
    kasagi.position.set(0, 13.1, 0); g.add(kasagi);
    const cap = new T.Mesh(new T.BoxGeometry(15.6, 0.48, 1.55), blackCap);
    cap.position.set(0, 13.85, 0); g.add(cap);
    const nuki = new T.Mesh(new T.BoxGeometry(12.2, 0.82, 0.88), vermilion);
    nuki.position.set(0, 10.4, 0); g.add(nuki);
    const pqTex = canvasTex(64, 128, (ctx, w, h) => {
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 38px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('平', w / 2, 52); ctx.fillText('和', w / 2, 104);
    });
    const plaque = new T.Mesh(new T.BoxGeometry(1.5, 2.3, 0.35), new T.MeshStandardMaterial({ map: pqTex, roughness: 0.4 }));
    plaque.position.set(0, 11.7, 0); g.add(plaque);
    scene.add(g);
  }

  if (lmById.motohakone_pier) {
    const lm = lmById.motohakone_pier;
    const wood = new T.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.85 });
    const pier = new T.Mesh(new T.BoxGeometry(30, 1.2, 8.5), wood);
    pier.position.set(lm.x - 16, lm.y + 0.8, lm.z); scene.add(pier);

    const ship = new T.Group();
    const hullMat = new T.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.28 });
    const goldMat = new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.68 });
    const sailMat = new T.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.78, side: T.DoubleSide });
    const hull = new T.Mesh(new T.BoxGeometry(8.8, 4.4, 29), hullMat);
    hull.position.y = 2.1; ship.add(hull);
    const stern = new T.Mesh(new T.BoxGeometry(8.5, 4.0, 7.8), goldMat);
    stern.position.set(0, 5.4, -10.8); ship.add(stern);
    for (const mz of [-6.2, 1.5, 8.8]) {
      const mast = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 18.5, 8), wood);
      mast.position.set(0, 12.2, mz); ship.add(mast);
      const sail = new T.Mesh(new T.PlaneGeometry(7.5, 8.8), sailMat);
      sail.position.set(0, 13.8, mz + 0.4); ship.add(sail);
    }
    ship.position.set(lm.x - 280, lm.y + 0.2, lm.z - 220);
    scene.add(ship);
    animated.push((t) => {
      const ang = t * 0.045;
      ship.position.x = lm.x - 360 + Math.cos(ang) * 140;
      ship.position.z = lm.z - 280 + Math.sin(ang) * 260;
      ship.rotation.y = Math.atan2(-Math.sin(ang) * 140, Math.cos(ang) * 260);
    });
  }

  if (lmById.hakone_checkpoint) {
    const lm = lmById.hakone_checkpoint;
    const g = new T.Group();
    g.position.set(lm.x + 20, lm.y - 0.5, lm.z + 8);
    const darkWood = new T.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.85 });
    const plaster = new T.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.8 });
    const roofM = new T.MeshStandardMaterial({ color: 0x262d34, roughness: 0.75 });
    const hall = new T.Mesh(new T.BoxGeometry(18, 5.5, 9), darkWood);
    hall.position.y = 2.75; g.add(hall);
    const roof = new T.Mesh(new T.ConeGeometry(13.5, 4.2, 4), roofM);
    roof.rotation.y = Math.PI / 4; roof.position.y = 7.6; g.add(roof);
    const tower = new T.Mesh(new T.BoxGeometry(6.2, 10.5, 6.2), plaster);
    tower.position.set(-12, 5.25, -4); g.add(tower);
    const tRoof = new T.Mesh(new T.ConeGeometry(5.6, 3.2, 4), roofM);
    tRoof.rotation.y = Math.PI / 4; tRoof.position.set(-12, 12.1, -4); g.add(tRoof);
    scene.add(g);
  }

  if (lmById.mount_fuji) {
    const lm = lmById.mount_fuji;
    const fujiGeo = new T.ConeGeometry(13800, 3450, 56, 24, true);
    const posAttr = fujiGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
      const hNorm = (y + 1725) / 3450;
      const flare = Math.pow(1 - hNorm * 0.92, 1.38);
      const rOrig = Math.hypot(x, z);
      const theta = Math.atan2(z, x);
      if (rOrig > 1) {
        const hoeiAngle = Math.atan2(0.7, 0.7);
        const hoeiBulge = Math.exp(-Math.pow(theta - hoeiAngle, 2) / 0.14) * Math.exp(-Math.pow((hNorm - 0.58) / 0.14, 2)) * 950;
        const rTarget = 13800 * flare + 480 + hoeiBulge;
        x *= rTarget / rOrig; z *= rTarget / rOrig;
      }
      posAttr.setXYZ(i, x, y + Math.sin(theta * 11) * 58 * (1 - hNorm), z);
      const snowLine = 0.58 + 0.055 * Math.sin(theta * 15) + 0.025 * Math.cos(theta * 7);
      if (hNorm > snowLine) {
        const eastSun = clamp(x / Math.max(1, rOrig) * 0.5 + 0.5, 0, 1);
        colors[i * 3] = 0.96 + eastSun * 0.04;
        colors[i * 3 + 1] = 0.92 + eastSun * 0.03;
        colors[i * 3 + 2] = 0.95 - eastSun * 0.04;
      } else {
        const t = hNorm / snowLine;
        colors[i * 3] = 0.26 + t * 0.14;
        colors[i * 3 + 1] = 0.34 + t * 0.14;
        colors[i * 3 + 2] = 0.50 + t * 0.12;
      }
    }
    fujiGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    fujiGeo.computeVertexNormals();
    const fujiMesh = new T.Mesh(fujiGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.90, metalness: 0.02, fog: false }));
    fujiMesh.position.set(lm.x, 326 + 1725, lm.z);
    scene.add(fujiMesh);
  }

  return animated;
}

export function buildWorld(resources) {
  const scene = new T.Scene();
  scene.background = resources.skyTex;
  scene.environment = resources.skyTex;
  // Clean atmospheric morning haze — NO flat white horizontal planes blocking the road or car!
  scene.fog = new T.FogExp2(0xc4d8e8, 0.00010);

  const sun = new T.DirectionalLight(0xffe0b5, 2.45);
  sun.position.set(2200, 1450, 480);
  scene.add(sun);

  const hemi = new T.HemisphereLight(0x9bd0ff, 0x2c422c, 1.12);
  scene.add(hemi);

  buildDemTerrain(scene);
  buildHayakawaRiver(scene);
  const lakeRef = buildLakeAshi(scene);
  buildBankedRoadAndWalls(scene);
  buildStreetFurniture(scene);
  buildInstancedForest(scene);
  buildHakoneBuildings(scene, resources.facadeTex);
  const animators = buildHakoneLandmarks(scene);

  if (lakeRef?.waterTex) {
    animators.push((t) => {
      lakeRef.waterTex.offset.x = t * 0.012;
      lakeRef.waterTex.offset.y = t * 0.008;
    });
  }

  return {
    scene,
    update(timeSec) {
      for (const fn of animators) fn(timeSec);
    },
  };
}
