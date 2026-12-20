import * as T from 'three';
import { createAsurada } from './vehicle/asurada.js';
import { rival } from './vehicle/rivals.js';
import { loadGlbCar } from './vehicle/glbCar.js';
import { indexModel } from './vehicle/pack.js';
import { shade } from './vehicle/shading.js';
import { loadFonts } from './vehicle/load-fonts.js';
import { studio } from './vehicle/studio.js';
import { fitCamera, silhouette } from './vehicle/camera.js';
import { clamp, cars as carSpecs, gapAlong } from './race.js';
import { world as buildHkWorld, canvasTex, loadTextures as loadHkTextures } from './world.js';
import {
  buildWorld as buildTokyoWorld,
  loadTextures as loadTokyoTextures,
} from './world_tokyo.js';
import {
  buildWorld as buildHakoneWorld,
  loadTextures as loadHakoneTextures,
} from './world_hakone.js';

const pi = Math.PI;
const scale = [0.825, 0.894, 0.92, 0.86, 0.84, 0.85, 0.86, 0.84];
// Each car can have one or more symmetric left/right nozzle pairs [x, y, z]
const pipes = [
  [[0.538, 1.023, -2.65]], // 0: Super Asurada 01
  [[0.482, 0.544, -2.62]], // 1: Superion GTR
  [[0.649, 0.68, -2.62]], // 2: Stealth Jaguar Z-7
  [[0.55, 0.96, -2.68]], // 3: Nu Asurada AKF-0
  [
    [0.274, 0.952, -2.58],
    [1.411, 1.013, -2.61],
  ], // 4: Ogre AN-21 (quad boosters)
  [
    [0.24, 0.96, -2.56],
    [0.24, 0.72, -2.56],
  ], // 5: Issuxark 007 (stacked hex boosters)
  [[0.52, 0.95, -2.66]], // 6: Zenith Asurada AKF-0/G
  [
    [0.28, 0.94, -2.56],
    [1.36, 1.0, -2.6],
  ], // 7: Hou-Ogre AA-1 (quad boosters)
];

export async function makeCar(id) {
  let car;
  if (id >= 3) {
    try {
      car = await loadGlbCar(id);
    } catch (err) {
      console.warn('GLB load failed for car', id, err);
      car = id === 3 || id === 6 ? createAsurada() : rival(id % 2 ? 1 : 2);
      if (id === 3 || id === 6) await shade(car.model);
      indexModel(car.model);
    }
  } else {
    car = id ? rival(id) : createAsurada();
    if (!id) await shade(car.model);
    indexModel(car.model);
  }
  car.hull = silhouette(car.model);
  car.id = id;
  return car;
}

// Cluster small parts in local space for procedural cars; preserve hierarchy for GLB cars.
function lightweight(source, coarse) {
  if (source.isGLB) {
    const rig = new Map();
    function cloneRec(src, isRoot = false) {
      const dst = src.isMesh ? new T.Mesh(src.geometry, src.material) : new T.Group();
      dst.name = src.name;
      dst.position.copy(src.position);
      dst.quaternion.copy(src.quaternion);
      dst.scale.copy(src.scale);
      // Never inherit visible=false from hidden garage cars onto race clones (fixes ghost cars)
      dst.visible = isRoot ? true : src.visible;
      rig.set(src, dst);
      for (const ch of src.children) {
        if (ch.isMesh || ch.children.length) dst.add(cloneRec(ch, false));
      }
      return dst;
    }
    const body = cloneRec(source.model, true);
    return { body, rig };
  }
  const step = coarse ? 0.047 : 0.014;
  const plain = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.43,
    roughness: 0.295,
    side: T.DoubleSide,
  });
  const dim = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.16,
    roughness: 0.56,
    side: T.DoubleSide,
  });
  const rig = new Map(),
    body = new T.Group(),
    m = source.materials;
  function rec(src, dst) {
    rig.set(src, dst);
    dst.name = src.name;
    dst.position.copy(src.position);
    dst.rotation.copy(src.rotation);
    dst.scale.copy(src.scale);
    const buckets = new Map();
    for (let obj of src.children) {
      if (!obj.isMesh) {
        let a = new T.Group();
        dst.add(a);
        rec(obj, a);
        continue;
      }
      const mat = obj.material;
      if (mat.map || mat.transparent || mat === m.stop || mat === m.led || mat === m.jet) {
        if (coarse && mat.map) continue;
        let o = new T.Mesh(obj.geometry, mat);
        dst.add(o);
        continue;
      }
      const target = mat.roughness > 0.41 || mat === m.rubber ? dim : plain;
      if (!buckets.has(target)) buckets.set(target, { pos: [], col: [], norm: [], idx: [] });
      const { pos, col, norm, idx } = buckets.get(target);
      const { position: P, color: C, normal: Q } = obj.geometry.attributes,
        I = obj.geometry.index.array;
      const snap = new Map(),
        indexes = new Int32Array(P.count);
      for (let i = 0; i < P.count; i++) {
        let x = Math.round(P.getX(i) / step),
          y = Math.round(P.getY(i) / step),
          z = Math.round(P.getZ(i) / step);
        let key = x + y * 1024 + z * 1048576;
        if (snap.has(key)) {
          indexes[i] = snap.get(key);
          continue;
        }
        let f = pos.length / 3;
        indexes[i] = f;
        snap.set(key, f);
        pos.push(P.getX(i), P.getY(i), P.getZ(i));
        norm.push(Q.getX(i), Q.getY(i), Q.getZ(i));
        const shade = C?.getX(i) ?? 1;
        let c = mat.color;
        col.push(c.r * shade, c.g * shade, c.b * shade);
      }
      for (let i = 0; i < I.length; i += 3) {
        let a = indexes[I[i]],
          b = indexes[I[i + 1]],
          c = indexes[I[i + 2]];
        if (a !== b && a !== c && b !== c) idx.push(a, b, c);
      }
    }
    for (let [mat, b] of buckets) {
      if (!b.idx.length) continue;
      let geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      dst.add(new T.Mesh(geo, mat));
    }
  }
  rec(source.model, body);
  return { body, rig };
}

function shadowMap() {
  return canvasTex(256, 384, (c) => {
    c.translate(128, 192);
    c.scale(125, 190);
    const rad = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    rad.addColorStop(0, '#00000aff');
    rad.addColorStop(0.61, '#00000ade');
    rad.addColorStop(1, '#01040a00');
    c.fillStyle = rad;
    c.fillRect(-1, -1, 2, 2);
  });
}

function flameMap(spiral = false) {
  return canvasTex(256, 128, (c) => {
    c.translate(128, 64);
    c.scale(128, 64);
    let r = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (spiral) {
      r.addColorStop(0, '#ffffff');
      r.addColorStop(0.14, '#ffe6ff');
      r.addColorStop(0.34, '#d058ffdd');
      r.addColorStop(0.66, '#48a8ff88');
      r.addColorStop(1, '#5800ff00');
    } else {
      r.addColorStop(0, '#ffffff');
      r.addColorStop(0.11, '#abffff');
      r.addColorStop(0.31, '#24b6ffbc');
      r.addColorStop(0.62, '#126fff7b');
      r.addColorStop(1, '#2700ff00');
    }
    c.fillStyle = r;
    c.fillRect(-1, -1, 2, 2);
  });
}

function entry(source, lod, player, shadeMap, flame, spiralFlame, slot) {
  const root = new T.Group(),
    parent = new T.Group(),
    id = source.id;
  root.add(parent);
  parent.scale.setScalar(scale[id] ?? 0.86);
  let shell = player ? lod.body : lod.body.clone(true);
  shell.visible = true;
  parent.add(shell);

  const lamps = player
    ? source.materials
    : { stop: source.materials.stop.clone(), jet: source.materials.jet.clone() };
  if (!player && !source.isGLB) {
    shell.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material === source.materials.stop) o.material = lamps.stop;
      if (o.material === source.materials.jet) o.material = lamps.jet;
      if ((slot !== 3 && slot !== 4) || !o.material.vertexColors || !o.geometry.attributes.color)
        return;
      const paint = o.geometry.attributes.color.clone();
      for (let j = 0; j < paint.count; j++) {
        const r = paint.getX(j),
          g = paint.getY(j),
          b = paint.getZ(j);
        if (r > 0.027 && r > 3.8 * g && r > 1.58 * b) {
          if (slot === 3) paint.setXYZ(j, g * 0.72, r * 0.79, r * 0.68);
          else paint.setXYZ(j, r * 1.38, 0.45 * r + g, 0.035 * r);
        }
      }
      const panel = o.geometry.clone();
      panel.setAttribute('color', paint);
      o.geometry = panel;
    });
  }

  const shadow = new T.Mesh(
    new T.PlaneGeometry(4.46, 6.46),
    new T.MeshBasicMaterial({
      map: shadeMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  shadow.rotation.x = -pi / 2;
  shadow.position.y = 0.054;
  shadow.renderOrder = 1;
  root.add(shadow);

  const jet = new T.Group();
  parent.add(jet);
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    map: flame,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const spiralMat = new T.MeshBasicMaterial({
    transparent: true,
    map: spiralFlame,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const jetSprites = [];
  const jetMeshes = [];
  const nozzleList = pipes[id] || pipes[0];

  for (const [x, y, z] of nozzleList) {
    for (let j of [-1, 1]) {
      const spriteMat = new T.SpriteMaterial({
        map: flame,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const light = new T.Sprite(spriteMat);
      light.scale.set(1.33, 1.23, 1);
      light.position.set(j * x, y, z - 0.31);
      jet.add(light);
      jetSprites.push(spriteMat);
      for (let v of [0, 1, 2]) {
        let quad = new T.Mesh(new T.PlaneGeometry(1.11, 4.4), mat);
        quad.position.set(x * j, y, z - 1.67);
        quad.rotation.order = 'ZXY';
        quad.rotation.x = -pi / 2;
        quad.rotation.z = (v * pi) / 3;
        jet.add(quad);
        jetMeshes.push(quad);
      }
    }
  }

  return {
    root,
    update(d, near, clock, tr) {
      if (!player && (d.end !== null || near > 380 || near < -12)) {
        root.visible = false;
        return;
      }
      root.visible = true;
      const p = tr.point(d.s, d.x);
      root.position.set(p.x, p.y + 0.045, p.z);
      root.rotation.order = 'YXZ';
      root.rotation.set(
        -Math.atan(clamp(p.slope, -0.35, 0.35)),
        Math.atan2(p.fx, p.fz) - d.yaw,
        -clamp(p.k * d.v * d.v * 0.00093 + d.steer * 0.028, -0.06, 0.06) + (p.bank || 0),
        'YXZ',
      );
      const sp = d.spiralExt || 0;
      jet.visible = d.ext > 0.03 || sp > 0.03;
      if (jet.visible) {
        const useSpiral = sp > 0.15;
        const targetMat = useSpiral ? spiralMat : mat;
        const targetTex = useSpiral ? spiralFlame : flame;
        for (const m of jetMeshes) m.material = targetMat;
        for (const sm of jetSprites) sm.map = targetTex;
        jet.scale.set(
          1 + sp * 0.28,
          1 + sp * 0.28,
          0.996 + d.ext * 0.04 + sp * 0.48 + 0.024 * Math.cos(clock * (useSpiral ? 165 : 109)),
        );
        targetMat.opacity = Math.max(d.ext, sp) * (useSpiral ? 0.98 : 0.91);
      }
      if (!player && !source.isGLB) {
        lamps.stop.emissiveIntensity = d.braking ? 5 : 0.4;
        lamps.jet.emissiveIntensity = (d.ext + sp * 0.6) * 4;
      }
      if (player) {
        source.animate({
          steer: -d.steer * 0.31,
          extension: d.ext,
          spiral: sp,
          distance: d.s / (scale[id] ?? 0.86),
          aero: d.mode === 1 ? 0 : d.mode === 2 ? 0.33 : 1,
          headlights: true,
        });
        if (source.materials.stopMats) {
          for (const sm of source.materials.stopMats)
            sm.emissiveIntensity = d.braking ? 4.5 : 0.55;
        } else {
          source.materials.stop.emissiveIntensity = d.braking ? 5 : 0.59;
        }
        for (let [a, b] of lod.rig) {
          b.quaternion.copy(a.quaternion);
          b.position.copy(a.position);
          b.scale.copy(a.scale);
        }
        parent.position.y = d.mode === 2 ? 0.064 : 0;
      }
    },
  };
}

export function renderer(canvas) {
  const r = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.98;
  const hkTexJob = loadHkTextures();
  let tokyoTexJob = null;
  let hakoneTexJob = null;

  let env,
    cam = new T.PerspectiveCamera(),
    garage = new T.Scene(),
    cars = [],
    shapes = [],
    stage,
    levels = {},
    level = null,
    activeTrackId = null,
    actors = [],
    objectsByTrack = {},
    sizeW = 0,
    sizeH = 0,
    px = 1.42;
  const ash = shadowMap(),
    fire = flameMap(false),
    spiralFire = flameMap(true);

  const isMobile =
    typeof navigator !== 'undefined' &&
    (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 640));

  function disposeScene(scene) {
    if (!scene) return;
    const geos = new Set();
    const mats = new Set();
    scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m) mats.add(m);
        }
      }
    });
    for (const g of geos) g.dispose?.();
    for (const m of mats) m.dispose?.();
  }

  function size(w, h, play = false) {
    const maxPx = isMobile ? (play ? 960000 : 1280000) : play ? 1520000 : 2280000;
    const maxDpr = isMobile ? (play ? Math.min(px, 1.25) : 1.35) : play ? px : 1.65;
    const factor = Math.min(devicePixelRatio || 1, maxDpr, Math.sqrt(maxPx / w / h));
    const W = Math.round(w * factor),
      H = Math.round(h * factor);
    if (W !== sizeW || H !== sizeH) {
      sizeW = W;
      sizeH = H;
      r.setSize(W, H, false);
    }
  }

  async function init() {
    await loadFonts();
    let car0 = await makeCar(0);
    cars[0] = car0;
    garage.add(car0.model);
    stage = studio(r, garage, car0);
    stage.params.paintMarks.value = 1;
    env = garage.environment;

    // Load remaining procedural & GLB cars in parallel for snappy startup
    const rest = await Promise.all(
      Array.from({ length: carSpecs.length - 1 }, (_, k) => makeCar(k + 1)),
    );
    for (const c of rest) {
      c.model.visible = false;
      garage.add(c.model);
      cars[c.id] = c;
    }
  }

  function show(id, state) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    size(w, h);
    garage.environment = env;
    r.toneMappingExposure = 0.98;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    cam.up.set(0, 1, 0);
    cam.rotation.set(0, 0, 0);
    for (let c of cars) c.model.visible = c.id === id;
    let car = cars[id];
    car.animate({
      aero: state.wings || 0,
      extension: state.jet || 0,
      spiral: state.spiral || 0,
      headlights: true,
    });
    if (car.materials.stopMats) {
      for (const sm of car.materials.stopMats) sm.emissiveIntensity = 0.55;
    } else {
      car.materials.stop.emissiveIntensity = 0.53;
    }
    fitCamera(cam, car.hull, state, w, h, {
      top: h * 0.09,
      bottom: h * 0.14,
      left: w * 0.043,
      right: w * 0.043,
    });
    stage.render(cam, true);
  }

  function renderThumb(id) {
    const car = cars[id];
    if (!car || !stage) return null;
    const prevW = sizeW,
      prevH = sizeH;
    const W = 520,
      H = 338;
    sizeW = W;
    sizeH = H;
    r.setSize(W, H, false);
    r.toneMappingExposure = 0.98;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    for (let c of cars) c.model.visible = c.id === id;
    car.animate({ aero: 0, extension: 0, spiral: 0, headlights: true });
    fitCamera(cam, car.hull, { az: 40, el: 16, d: 10.27, zoom: 1.06 }, W, H, {
      top: H * 0.06,
      bottom: H * 0.08,
      left: W * 0.04,
      right: W * 0.04,
    });
    stage.render(cam, true);
    const url = canvas.toDataURL('image/webp', 0.88);
    if (prevW && prevH) {
      sizeW = prevW;
      sizeH = prevH;
      r.setSize(prevW, prevH, false);
    }
    return url;
  }

  async function ensureLevel(trackId) {
    if (levels[trackId]) return levels[trackId];
    if (trackId === 'hk') {
      const built = buildHkWorld(await hkTexJob, env);
      const objs = [];
      for (const obj of built.scene.children) {
        if (obj === built.sky || !obj.geometry || obj.userData.moving) continue;
        obj.geometry.computeBoundingSphere();
        const q = obj.geometry.boundingSphere;
        objs.push({
          o: obj,
          r: q.radius,
          x: q.center.x + obj.position.x,
          z: q.center.z + obj.position.z,
        });
      }
      objectsByTrack[trackId] = objs;
      levels[trackId] = {
        scene: built.scene,
        sky: built.sky,
        update: (t) => built.water(t),
        far: 3260,
        exposure: 0.98,
        cull: true,
      };
    } else if (trackId === 'tokyo') {
      if (!tokyoTexJob) tokyoTexJob = loadTokyoTextures();
      const built = buildTokyoWorld(await tokyoTexJob, r);
      levels[trackId] = {
        scene: built.scene,
        sky: built.sky,
        update: (t) => built.updateBay?.(t),
        far: 16000,
        exposure: 1.08,
        cull: false,
      };
    } else if (trackId === 'hakone') {
      if (!hakoneTexJob) hakoneTexJob = loadHakoneTextures();
      const built = buildHakoneWorld(await hakoneTexJob);
      levels[trackId] = {
        scene: built.scene,
        sky: null,
        update: (t) => built.update?.(t),
        far: 45000,
        exposure: 1.02,
        cull: false,
      };
    }
    return levels[trackId];
  }

  const reuse = new Map();
  async function prepare(race) {
    const tid = race.track.id;
    if (level && actors.length) {
      for (let a of actors) level.scene.remove(a.root);
    }
    // Free previous track VRAM on mobile when switching tracks to prevent webglcontextlost
    if (isMobile && activeTrackId && activeTrackId !== tid && levels[activeTrackId]) {
      disposeScene(levels[activeTrackId].scene);
      delete levels[activeTrackId];
      delete objectsByTrack[activeTrackId];
    }
    activeTrackId = tid;
    level = await ensureLevel(tid);
    r.shadowMap.enabled = false;
    r.toneMappingExposure = level.exposure;

    actors = race.all.map((d) => {
      const p = d === race.player,
        id = d.model,
        i = id * 2 + (p ? 0 : 1);
      if (!shapes[i]) shapes[i] = lightweight(cars[id], !p);
      const key = d.id + '-' + id;
      if (!reuse.has(key)) reuse.set(key, entry(cars[id], shapes[i], p, ash, fire, spiralFire, d.id));
      const node = reuse.get(key);
      level.scene.add(node.root);
      return node;
    });
    cam.clearViewOffset();
    cam.near = 0.22;
    cam.far = level.far;
    qualityScale(1.32);
    draw(race);
  }

  function qualityScale(f) {
    px = clamp(f, 0.66, 1.58);
  }

  function draw(race) {
    const tr = race.track,
      d = race.player,
      w = canvas.clientWidth,
      h = canvas.clientHeight,
      ar = w / h;
    if (!w || !h || !level) return;
    size(w, h, true);
    const sp = d.spiralExt || 0;
    const p = tr.point(d.s, d.x),
      tail = 8.19 + clamp((1.59 - ar) * 6.5, 0, 5.4) + d.ext * 0.44 + sp * 0.68;
    let v = tr.point(d.s - tail, d.x * 0.86),
      aim = tr.point(d.s + Math.min(11, 6 + d.v * 0.046), d.x * 0.78 + d.yaw * 3.8);
    cam.fov = 48 + Math.min(7, d.v * 0.056) + 7 * d.ext + 5.5 * sp + Math.max(0, 1.26 - ar) * 20;
    cam.aspect = ar;
    const shake = d.flash * 0.26 * Math.sin(race.t * 177) + sp * 0.045 * Math.sin(race.t * 130);
    cam.position.set(v.x + shake, v.y + 3.35 + 0.145 * d.ext + 0.12 * sp + shake, v.z);
    cam.lookAt(aim.x, aim.y + 0.36, aim.z);
    cam.rotateZ(clamp(p.k * d.v * d.v * 0.00064, -0.055, 0.055) + d.steer * 0.014);
    cam.updateProjectionMatrix();
    if (level.sky) level.sky.position.copy(cam.position);
    level.update?.(race.t);
    if (level.cull && objectsByTrack[activeTrackId]) {
      for (let item of objectsByTrack[activeTrackId])
        item.o.visible = (item.x - p.x) ** 2 + (item.z - p.z) ** 2 < (item.r + 920) ** 2;
    }
    actors.forEach((a, i) => a.update(race.all[i], gapAlong(d.s, race.all[i].s, tr), race.t, tr));
    r.render(level.scene, cam);
  }

  return {
    init,
    show,
    draw,
    prepare,
    qualityScale,
    renderThumb,
    get scale() {
      return px;
    },
    get info() {
      return r.info.render;
    },
    get models() {
      return cars;
    },
  };
}
