import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const pi = Math.PI;
const paint = (col, metal = 0.53, rough = 0.235, light = 0, bright = 0.6) =>
  new T.MeshStandardMaterial({
    color: col,
    metalness: metal,
    roughness: rough,
    side: T.DoubleSide,
    emissive: light,
    emissiveIntensity: bright,
  });
export function rival(which) {
  const gt = which === 1,
    model = new T.Group(),
    rig = { wheels: [], pods: [], nozzles: [], steering: [] };
  const base = paint(gt ? 0xc6081c : 0xd01769),
    accent = paint(gt ? 0xf63b25 : 0xff3886),
    rim = paint(gt ? 0xffddd0 : 0xfff3fb, 0.24),
    trim = paint(gt ? 0xe39336 : 0xcbbad6),
    dark = paint(gt ? 0x490711 : 0x400829),
    metal = paint(0x677b91, 0.78),
    black = paint(0x101320, 0.26, 0.43),
    glass = paint(0x122240, 0.5, 0.11),
    h = paint(0xa5beea, 0.84, 0.18),
    tire = paint(0x11121a, 0.08, 0.7),
    stop = paint(0xd90012, 0.2, 0.26, 0xff0827),
    led = paint(0xffc728, 0.4, 0.18, 0xffba38),
    hot = paint(0x131b2d, 0.58, 0.45, 0x33dfff, 0);
  const materials = { stop, led, jet: hot, blue: base, mid: accent };
  const moving = new Set([model]);
  function group(g, x, y, z) {
    let p = new T.Group();
    p.position.set(x, y, z);
    g.add(p);
    moving.add(p);
    return p;
  }
  function shape(g, m, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const a = new T.Mesh(geo, m);
    a.position.set(x, y, z);
    a.rotation.set(rx, ry, rz);
    g.add(a);
    a.castShadow = a.receiveShadow = true;
    return a;
  }
  function box(g, m, x, y, z, w, a, d, r = 0, rx = 0, ry = 0, rz = 0) {
    return shape(
      g,
      m,
      r ? new RoundedBoxGeometry(w, a, d, 1, r) : new T.BoxGeometry(w, a, d),
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  function round(g, m, x, y, z, r, d, axis = 0, t = r, segs = 28) {
    return shape(
      g,
      m,
      new T.CylinderGeometry(t, r, d, segs),
      x,
      y,
      z,
      axis ? pi / 2 : 0,
      0,
      axis ? 0 : -pi / 2,
    );
  }
  function ring(g, m, x, y, z, r, a, axis = 0) {
    return shape(g, m, new T.TorusGeometry(r, a, 6, 32), x, y, z, 0, axis ? 0 : pi / 2);
  }
  // Sculpted transverse sections [longitudinal position, centre X, centre Y, radii X and Y].
  function body(g, m, rows, s = 1, k = 0.55) {
    let v = [],
      f = [],
      uv = [],
      n = 20;
    const signed = (a) => Math.sign(a) * Math.abs(a) ** k;
    rows.forEach(([z, x, y, w, h], i) => {
      for (let j = 0; j < n; j++) {
        let a = (j * pi * 2) / n;
        v.push(s * (x + w * signed(Math.cos(a))), y + h * signed(Math.sin(a)), z);
        uv.push(i / rows.length, j / n);
        if (i) {
          let l = i * n + j,
            b = i * n + ((j + 1) % n);
          f.push(l - n, b - n, l, b - n, b, l);
        }
      }
    });
    let last = (rows.length - 1) * n;
    for (let j = 2; j < n; j++) f.push(0, j, j - 1, last, last + j - 1, last + j);
    if (s < 0) f.reverse();
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(f);
    geo.computeVertexNormals();
    return shape(g, m, geo);
  }
  function plate(g, m, ps, y, t, s = 1) {
    const path = new T.Shape(ps.map(([x, z]) => new T.Vector2(s * x, -z)));
    const geo = new T.ExtrudeGeometry(path, {
      depth: t,
      bevelSize: 0.009,
      bevelThickness: 0.006,
      bevelSegments: 2,
    });
    geo.rotateX(-pi / 2);
    return shape(g, m, geo, 0, y, 0);
  }
  function fin(g, m, ps, x, t, s) {
    const path = new T.Shape(ps.map(([z, y]) => new T.Vector2(-z, y)));
    const geo = new T.ExtrudeGeometry(path, {
      depth: t,
      bevelSize: 0.012,
      bevelThickness: 0.01,
      bevelSegments: 2,
    });
    geo.rotateY(pi / 2);
    return shape(g, m, geo, s * x - t * 0.5);
  }
  const ct = document.createElement('canvas');
  ct.width = ct.height = 256;
  let ctx = ct.getContext('2d');
  ctx.font = 'italic 900 196px Race,Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(gt ? '5' : '9', 121, 135);
  const mp = new T.CanvasTexture(ct);
  mp.colorSpace = T.SRGBColorSpace;
  const sticker = new T.MeshBasicMaterial({
    map: mp,
    transparent: true,
    alphaTest: 0.3,
    depthWrite: false,
    side: T.DoubleSide,
  });
  box(model, black, 0, 0.175, -0.25, 1.88, 0.18, 4.1, 0.06);
  body(
    model,
    base,
    gt
      ? [
          [-2.37, 0, 0.53, 1.13, 0.31],
          [-1.88, 0, 0.56, 1.31, 0.4],
          [-0.96, 0, 0.56, 1.27, 0.43],
          [0.2, 0, 0.5, 1.09, 0.38],
          [1.52, 0, 0.49, 1.07, 0.38],
          [2.18, 0, 0.405, 1.08, 0.198],
          [2.36, 0, 0.344, 0.83, 0.15],
        ]
      : [
          [-2.4, 0, 0.42, 0.57, 0.21],
          [-1.83, 0, 0.53, 1.15, 0.36],
          [-0.7, 0, 0.49, 1.18, 0.42],
          [0, 0, 0.41, 0.92, 0.36],
          [0.74, 0, 0.38, 0.72, 0.32],
          [1.74, 0, 0.28, 0.46, 0.18],
          [2.49, 0, 0.19, 0.24, 0.073],
        ],
  );
  body(
    model,
    dark,
    [
      [-1.75, 0, 0.78, 0.49, 0.32],
      [-0.62, 0, 0.89, 0.65, 0.42],
      [0.12, 0, 0.83, 0.64, 0.47],
      [0.95, 0, 0.68, 0.6, 0.36],
      [1.58, 0, 0.55, 0.56, 0.27],
      [1.93, 0, 0.53, 0.25, 0.11],
    ],
    1,
    0.83,
  );
  body(
    model,
    glass,
    [
      [-1.23, 0, 0.93, 0.42, 0.28],
      [-0.76, 0, 1, 0.58, 0.39],
      [-0.38, 0, 1.01, 0.622, 0.415],
      [0.2, 0, 0.964, 0.63, 0.39],
      [0.85, 0, 0.85, 0.58, 0.29],
      [1.44, 0, 0.748, 0.536, 0.151],
      [1.805, 0, 0.693, 0.32, 0.036],
    ],
    1,
    gt ? 0.67 : 0.96,
  );
  body(
    model,
    base,
    [
      [-2.21, 0, 0.92, 0.26, 0.12],
      [-1.58, 0, 1.04, 0.46, 0.28],
      [-1.03, 0, 1.09, 0.49, 0.305],
      [-0.71, 0, 1.23, 0.414, 0.155],
      [-0.48, 0, 1.34, 0.34, 0.086],
    ],
    1,
    0.69,
  );
  for (let k = 0; k < 5; k++)
    box(model, black, 0, 1.355 - k * 0.045, -1.25 - k * 0.157, 0.55, 0.035, 0.072, 0.007, -0.24);
  if (gt) {
    body(model, black, [
      [1.15, 0, 0.823, 0.51, 0.079],
      [1.77, 0, 0.815, 0.48, 0.119],
      [2.43, 0, 0.592, 0.537, 0.08],
      [2.58, 0, 0.495, 0.09, 0.047],
    ]);
    shape(model, sticker, new T.PlaneGeometry(0.635, 0.68), 0, 0.829, 2.089, -1.184);
  } else {
    plate(
      model,
      dark,
      [
        [-0.69, 1.29],
        [0, 1.95],
        [0.69, 1.29],
        [0.38, 2.32],
        [0, 2.67],
        [-0.38, 2.32],
      ],
      0.074,
      0.065,
    );
    body(model, black, [
      [1.42, 0, 0.455, 0.36, 0.065],
      [2.1, 0, 0.289, 0.29, 0.057],
      [2.6, 0, 0.169, 0.121, 0.014],
    ]);
    box(model, rim, 0, 1.13, -1.77, 2.8, 0.084, 0.42, 0.03, 0.057);
  }
  for (const s of [-1, 1]) {
    let mirrors = gt
      ? [
          [-1.713, 0.48, 1.134],
          [0.832, 0.333, 1.101],
          [1.574, 0.333, 1.12],
        ]
      : [
          [-1.757, 0.464, 1.171],
          [1.356, 0.33, 1.025],
        ];
    mirrors.forEach(([z, r, x], i) => {
      let drive = group(model, s * x, r, z),
        w = group(drive, 0, 0, 0);
      rig.wheels.push({ w, r });
      if (i) rig.steering.push(drive);
      const g = i ? 0.22 : 0.279;
      round(w, tire, 0, 0, 0, r, g * 2);
      ring(w, tire, s * g * 0.93, 0, 0, r * 0.93, r * 0.07);
      round(w, metal, s * g, 0, 0, r * 0.84, 0.039);
      round(w, black, s * (g + 0.024), 0, 0, r * 0.746, 0.02);
      for (let a = 0; a < 6; a++)
        box(w, gt ? h : trim, s * (g + 0.04), 0, 0, 0.034, r * 0.132, r * 1.45, 0, (a * pi) / 6);
      round(w, gt ? dark : rim, s * (g + 0.059), 0, 0, r * (gt ? 0.58 : 0.727), 0.024);
      ring(w, h, s * (g + 0.072), 0, 0, r * 0.79, 0.013);
      round(w, trim, s * (g + 0.079), 0, 0, r * 0.139, 0.042);
      ring(w, trim, s * (g + 0.091), 0, 0, r * 0.24, 0.01);
    });
    let pod = group(model, s * 0.98, 0.35, 0.7);
    rig.pods.push(pod);
    if (gt) {
      body(
        model,
        base,
        [
          [-2.32, 1.018, 0.66, 0.36, 0.275],
          [-2, 1.1, 0.78, 0.37, 0.33],
          [-1.56, 1.11, 0.84, 0.365, 0.28],
          [-1, 1.05, 0.68, 0.351, 0.349],
          [-0.4, 1.02, 0.563, 0.33, 0.298],
          [0.45, 0.92, 0.55, 0.392, 0.36],
          [1.58, 0.93, 0.667, 0.42, 0.385],
          [1.87, 0.921, 0.6, 0.424, 0.36],
          [2.35, 0.915, 0.421, 0.395, 0.232],
        ],
        s,
        0.42,
      );
      box(model, rim, 0.945 * s, 1.039, 1.437, 0.698, 0.028, 0.11, 0.008, -0.02);
      box(model, black, 1.002 * s, 0.806, -0.235, 0.586, 0.415, 0.539, 0.07, -0.12);
      for (let j = 0; j < 4; j++)
        box(model, trim, 1.308 * s, 0.68 + j * 0.062, -0.215, 0.044, 0.026, 0.45, 0.007, -0.15);
      plate(
        pod,
        dark,
        [
          [-0.785, 0.71],
          [-0.49, 1.8],
          [-0.055, 1.99],
          [0.486, 1.68],
          [0.38, 0.1],
        ],
        -0.252,
        0.059,
        s,
      );
      box(model, trim, 0.893 * s, 0.458, 2.332, 0.72, 0.25, 0.102, 0.032, -0.53);
      box(model, led, 0.893 * s, 0.462, 2.38, 0.625, 0.164, 0.067, 0.024, -0.53);
      for (let j = 0; j < 5; j++)
        box(model, rim, (0.638 + 0.12 * j) * s, 0.477, 2.406, 0.011, 0.128, 0.017, 0.004, -0.53);
      body(
        model,
        base,
        [
          [-2.56, 1.494, 1.42, 0.267, 0.153],
          [-2.23, 1.418, 1.303, 0.204, 0.212],
          [-1.68, 1.24, 1.051, 0.17, 0.104],
        ],
        s,
        0.37,
      );
      box(model, trim, s * 1.465, 1.356, -2.165, 0.148, 0.53, 0.83, 0.035, 0.47, 0, -s * 0.35);
      box(model, black, s * 1.472, 1.364, -2.111, 0.16, 0.44, 0.766, 0.04, 0.47, 0, -s * 0.35);
      box(model, base, s * 1.48, 1.58, -2.266, 0.32, 0.11, 0.727, 0.023, 0.38, 0, -s * 0.35);
      shape(model, sticker, new T.PlaneGeometry(0.52, 0.53), s * 1.37, 0.544, 1.24, 0, (s * pi) / 2, 0);
    } else {
      plate(
        model,
        rim,
        [
          [0.31, 1.347],
          [0.88, 1.654],
          [1.315, 1.56],
          [1.361, -1.887],
          [0.75, -2.254],
          [0.2, -0.72],
        ],
        0.115,
        0.066,
        s,
      );
      body(
        model,
        base,
        [
          [-2.33, 1.06, 0.713, 0.295, 0.247],
          [-1.83, 1.019, 0.606, 0.386, 0.459],
          [-1.11, 1.014, 0.683, 0.372, 0.345],
          [-0.437, 1.027, 0.566, 0.295, 0.293],
          [0.25, 0.899, 0.38, 0.27, 0.222],
          [1.19, 0.833, 0.27, 0.23, 0.197],
          [1.95, 0.948, 0.249, 0.216, 0.153],
          [2.478, 1.121, 0.126, 0.135, 0.037],
        ],
        s,
        0.66,
      );
      fin(
        model,
        rim,
        [
          [-2.57, 1.59],
          [-1.68, 0.991],
          [-0.918, 0.433],
          [0.193, 0.237],
          [-0.845, 0.221],
          [-1.157, 0.329],
          [-1.96, 0.839],
          [-2.43, 0.758],
        ],
        1.354,
        0.116,
        s,
      );
      body(
        model,
        rim,
        [
          [-1.73, 1.24, 0.237, 0.11, 0.088],
          [-0.69, 1.188, 0.206, 0.165, 0.087],
          [0.5, 0.96, 0.181, 0.214, 0.076],
          [1.158, 1.054, 0.177, 0.174, 0.102],
          [1.72, 1.12, 0.16, 0.133, 0.082],
          [2.521, 1.134, 0.126, 0.159, 0.047],
        ],
        s,
      );
      fin(
        pod,
        rim,
        [
          [0.038, 0.503],
          [0.68, 0.256],
          [1.885, -0.231],
          [0.793, -0.243],
          [0.37, 0.048],
          [0.034, 0.153],
        ],
        0.345,
        0.098,
        s,
      );
      plate(
        pod,
        accent,
        [
          [-0.51, 0.576],
          [-0.635, 1.331],
          [0.058, 1.705],
          [0.352, 1.866],
          [0.267, 0.788],
        ],
        -0.194,
        0.041,
        s,
      );
      box(pod, led, s * 0.102, -0.049, 1.432, 0.195, 0.108, 0.442, 0.023, 0.265, -s * 0.145);
      box(model, black, s * 1.146, 0.59, -0.403, 0.279, 0.195, 0.728, 0.06, 0.164);
      for (let j = 0; j < 4; j++)
        box(
          model,
          trim,
          s * 1.295,
          0.6 - j * 0.015,
          -0.629 + 0.15 * j,
          0.03,
          0.131,
          0.044,
          0.01,
          0.184,
        );
      shape(
        model,
        sticker,
        new T.PlaneGeometry(0.415, 0.408),
        1.425 * s,
        1.052,
        -2.012,
        0,
        (s * pi) / 2,
        0,
      ).material.color.setHex(0x211125);
      body(
        model,
        rim,
        [
          [-0.883, 0.716, 0.887, 0.245, 0.076],
          [-0.39, 0.696, 0.802, 0.165, 0.064],
          [0.159, 0.591, 0.662, 0.084, 0.044],
          [1.158, 0.436, 0.472, 0.036, 0.022],
        ],
        s,
      );
    }
    for (let j = 0; j < 4; j++)
      box(model, black, s * (0.35 + j * 0.224), 0.224, -2.224, 0.032, 0.206, 0.622, 0.011, 0.036);
    box(model, black, s * 0.936, 0.827, -2.338, 0.672, 0.206, 0.164, 0.044);
    box(model, stop, s * 0.936, 0.843, -2.436, 0.541, 0.061, 0.046, 0.019);
    box(model, rim, s * 0.946, 0.89, -2.448, 0.482, 0.012, 0.017);
    for (let j = 0; j < 3; j++)
      box(model, stop, s * (0.793 + 0.149 * j), 0.741, -2.441, 0.084, 0.029, 0.023);
    const x = gt ? 0.482 : 0.649,
      y = gt ? 0.544 : 0.68;
    const jet = group(model, s * x, y, -2.34);
    rig.nozzles.push(jet);
    round(jet, black, 0, 0, 0.164, 0.293, 0.65, 1, 0.32);
    round(jet, metal, 0, 0, -0.073, 0.242, 0.34, 1, 0.281);
    ring(jet, h, 0, 0, -0.238, 0.225, 0.022, 1);
    round(jet, black, 0, 0, -0.245, 0.201, 0.013, 1);
    ring(jet, trim, 0, 0, -0.252, 0.152, 0.014, 1);
    round(jet, hot, 0, 0, -0.256, 0.129, 0.015, 1);
    for (let i = 0; i < 16; i++) {
      const a = (i * pi) / 8;
      box(jet, h, 0.244 * Math.sin(a), 0.244 * Math.cos(a), -0.123, 0.014, 0.029, 0.217, 0, 0, -a);
    }
  }
  // Batch stationary panels under each articulated hub.
  for (const root of moving) {
    const lists = new Map();
    for (const a of [...root.children]) {
      if (!a.isMesh) continue;
      a.updateMatrix();
      const g = a.geometry.index ? a.geometry.toNonIndexed() : a.geometry;
      g.applyMatrix4(a.matrix);
      if (!lists.has(a.material)) lists.set(a.material, []);
      lists.get(a.material).push(g);
      root.remove(a);
    }
    for (const [m, list] of lists) shape(root, m, mergeGeometries(list));
  }
  return {
    model,
    rig,
    materials,
    animate({ distance = 0, steer = 0, extension = 0, aero = 0, headlights = false } = {}) {
      rig.nozzles.forEach((p) => (p.position.z = -2.34 - extension * 0.221));
      rig.wheels.forEach(({ w, r }) => (w.rotation.x = distance / r));
      rig.steering.forEach((w) => (w.rotation.y = steer));
      rig.pods.forEach((w) => (w.rotation.x = -aero * 0.103));
      led.emissiveIntensity = headlights ? 2.2 : 0.5;
      hot.emissiveIntensity = extension * 4;
    },
  };
}
