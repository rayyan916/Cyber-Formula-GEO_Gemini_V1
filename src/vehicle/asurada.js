import { prepareGeometry } from './refine.js';
// Super Asurada 01  •  30     Parametric vehicle assembly
// +Z is the nose, +Y up. Local units are proportional, with rear wheel radius 0.45.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const pi = Math.PI,
  tau = pi * 2,
  V = (...p) => new T.Vector3(...p);
const Z = [0, 0, 1],
  X = [1, 0, 0],
  Y = [0, 1, 0],
  UP = [0, 0, -1];
const add = (a, b) => a.map((v, i) => v + b[i]),
  mul = (a, x) => a.map((v) => v * x);
function material(name, color, metalness, roughness, props = {}) {
  return new T.MeshStandardMaterial({
    name,
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    ...props,
  });
}
function paint(name, color, metalness, roughness) {
  return new T.MeshPhysicalMaterial({
    name,
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    clearcoat: 0.58,
    clearcoatRoughness: 0.18,
  });
}
function palette() {
  return {
    blue: paint('Sugo • ultramarine', 0x0046b4, 0.64, 0.231),
    mid: paint('Sugo • racing blue', 0x0064de, 0.64, 0.223),
    navy: paint('Cobalt • recessed panel', 0x061c61, 0.48, 0.28),
    light: paint('Edge anodising', 0x3984ef, 0.54, 0.26),
    white: paint('Pearl ceramic', 0xf1f4fc, 0.22, 0.285),
    snow: paint('White cover', 0xfffefd, 0.15, 0.24),
    silver: paint('Wing aluminium', 0xbec9d6, 0.44, 0.34),
    red: paint('Carmine', 0xb50c25, 0.5, 0.25),
    black: material('Carbon fibre', 0x151b23, 0.37, 0.45),
    gap: material('Panel splits', 0x11151b, 0.13, 0.55),
    void: material('Air inlet • cavity', 0x040611, 0.07, 0.72),
    rubber: material('Racing slick', 0x161619, 0.09, 0.61),
    edge: material('Tyre shoulder', 0x0f1013, 0.04, 0.71),
    steel: material('Satin titanium', 0x87939e, 0.85, 0.29),
    iron: material('Gunmetal', 0x3d4655, 0.8, 0.325),
    chrome: material('Polished metal', 0xd4d8de, 0.95, 0.19),
    gold: material('Fasteners • gold', 0xda9a3e, 0.85, 0.24),
    amber: material('Amber • reflector', 0xc59d24, 0.83, 0.264, {
      emissive: 0xffad00,
      emissiveIntensity: 0.12,
    }),
    lens: paint('Headlight • outer lens', 0xe9bd29, 0.39, 0.173),
    led: material('Headlight • LED', 0xfff3a9, 0.4, 0.16, {
      emissive: 0xffcb34,
      emissiveIntensity: 0.36,
    }),
    stop: material('Tail lamp', 0xcc1721, 0.35, 0.19, { emissive: 0xf90700, emissiveIntensity: 0.36 }),
    glass: paint('Canopy • blue smoked glass', 0x183767, 0.35, 0.115),
    blueglass: paint('Canopy • jewel tip', 0x006fb8, 0.5, 0.145),
    jet: material('Turbine hot section', 0x271f24, 0.56, 0.39, {
      emissive: 0x459fff,
      emissiveIntensity: 0,
    }),
    carpet: material('Suede', 0x2e3545, 0, 0.85),
  };
}
const group = (parent, name, p = [0, 0, 0]) => {
  const g = new T.Group();
  g.name = name;
  g.position.set(...p);
  if (parent) parent.add(g);
  return g;
};
function mesh(g, m, geo, p = [0, 0, 0], ang = [0, 0, 0]) {
  const o = new T.Mesh(geo, m);
  o.position.set(...p);
  o.rotation.set(...ang);
  o.castShadow = !m.transparent && m.alphaTest === 0;
  o.receiveShadow = true;
  g.add(o);
  return o;
}
function box(g, m, p, size, r = 0, ang) {
  let [a, b, c] = size;
  return mesh(
    g,
    m,
    r > 0
      ? new RoundedBoxGeometry(a, b, c, 1, Math.min(r, 0.49 * Math.min(...size)))
      : new T.BoxGeometry(a, b, c),
    p,
    ang,
  );
}
function ball(g, m, p, a, b, c, seg = 24) {
  const o = mesh(g, m, new T.SphereGeometry(1, seg, Math.max(8, seg / 2)), p);
  o.scale.set(a, b, c);
  return o;
}
function cyl(g, m, p, r, h, axis = Z, segments = 32, rTop = r) {
  const o = mesh(g, m, new T.CylinderGeometry(rTop, r, h, segments), p);
  o.quaternion.setFromUnitVectors(V(...Y), V(...axis).normalize());
  return o;
}
function hoop(g, m, p, r, w, axis = Z, n = 40, k = 6) {
  const o = mesh(g, m, new T.TorusGeometry(r, w, k, n), p);
  o.quaternion.setFromUnitVectors(V(...Z), V(...axis).normalize());
  return o;
}
function rod(g, m, a, b, r, seg = 10, rB = r) {
  const d = V(...b).sub(V(...a));
  if (d.length() < 1e-6) return;
  return cyl(g, m, mul(add(a, b), 0.5), r, d.length(), d.toArray(), seg, rB);
}
function pipe(g, m, points, r, smooth = false, ns = 7) {
  if (!smooth) {
    for (let j = 1; j < points.length; j++) rod(g, m, points[j - 1], points[j], r, ns);
    return;
  }
  const c = new T.CatmullRomCurve3(
    points.map((a) => V(...a)),
    false,
    'catmullrom',
    0.4,
  );
  return mesh(g, m, new T.TubeGeometry(c, points.length * 4, r, ns, false));
}
// Irregular chamfered panels. Plan views are [x,z], side elevations [z,y].
function slab(g, m, points, v, t = 0.025, b = 0.006, axis = 'y') {
  let sh = new T.Shape(points.map((p) => new T.Vector2(...p)));
  let geo = new T.ExtrudeGeometry(sh, {
    depth: t,
    bevelEnabled: b > 0,
    bevelSegments: 2,
    bevelThickness: b,
    bevelSize: b,
    curveSegments: 8,
  });
  let pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let a = pos.getX(i),
      c = pos.getY(i),
      d = (typeof v === 'function' ? v(a, c) : v) + pos.getZ(i);
    if (axis === 'y') pos.setXYZ(i, a, d, c);
    else if (axis === 'x') pos.setXYZ(i, d, c, a);
    else pos.setXYZ(i, a, c, d);
  }
  if (axis !== 'z') reverse(geo);
  geo.computeVertexNormals();
  return mesh(g, m, geo);
}
const side = (g, m, pts, x, w, b) => slab(g, m, pts, x, w, b, 'x');
const face = (g, m, pts, z, t, b) => slab(g, m, pts, z, t, b, 'z');
function reverse(geo) {
  for (const a of Object.values(geo.attributes)) {
    const ar = a.array,
      N = a.itemSize;
    for (let i = 0; i < ar.length; i += 3 * N)
      for (let j = i + N; j < i + 2 * N; j++) [ar[j], ar[j + N]] = [ar[j + N], ar[j]];
  }
}
function grid(g, m, cols, rows, f, flip = false) {
  const points = [],
    uv = [],
    ix = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows;
      points.push(...f(u, v, i, j));
      uv.push(u, v);
      if (i && j) {
        const d = i + (cols + 1) * j,
          c = d - 1,
          b = d - cols - 1,
          a = b - 1;
        ix.push(...(flip ? [a, c, b, c, d, b] : [a, b, c, c, b, d]));
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  return mesh(g, m, geo);
}
// Stations [z, centre height, semi-width, semi-height, centre x, roundness exponent].
function loft(g, m, stations, n = 32, caps = true) {
  const fun = (s, a) => {
    let [z, y, w, h, x = 0, e = 1] = s;
    const f = (t) => Math.sign(t) * Math.pow(Math.abs(t), e);
    return [x + w * f(Math.cos(a)), y + h * f(Math.sin(a)), z];
  };
  const S = stations,
    rev = S[0][0] > S.at(-1)[0];
  const body = grid(g, m, n, S.length - 1, (u, v, i, j) => fun(S[j], u * tau), rev);
  weldSeam(body, n, S.length - 1);
  if (caps)
    for (let j of [0, S.length - 1])
      grid(
        g,
        m,
        n,
        1,
        (u, v) => (v ? fun(S[j], u * tau) : [S[j][4] || 0, S[j][1], S[j][0]]),
        !!j !== rev,
      );
  return body;
}
function weldSeam(o, n, rows) {
  const v = o.geometry.attributes.normal;
  for (let i = 0; i <= rows; i++) {
    let k = (n + 1) * i;
    const a = V()
      .fromBufferAttribute(v, k)
      .add(V().fromBufferAttribute(v, k + n))
      .normalize();
    v.setXYZ(k, ...a);
    v.setXYZ(k + n, ...a);
  }
}
// Revolved parts have no coplanar end discs. Profile coordinates are [axis, radius].
function spun(g, m, origin, profile, axis = Z, n = 48) {
  let body = grid(g, m, n, profile.length - 1, (u, v, i, j) => {
    const [z, r] = profile[j],
      a = u * tau;
    return axis === X ? [z, r * Math.cos(a), r * Math.sin(a)] : [r * Math.cos(a), r * Math.sin(a), z];
  });
  body.position.set(...origin);
  weldSeam(body, n, profile.length - 1);
  return body;
}
function bore(g, M, p, r = 0.009, axis = Y) {
  cyl(g, M.gap, p, r, 0.003, axis, 10);
  cyl(g, M.steel, add(p, mul(axis, 0.002)), r * 0.68, 0.003, axis, 6);
}
function twin(parent, label, fn) {
  for (let s of [-1, 1]) {
    const tag = s === 1 ? 'L' : 'R',
      gr = group(parent, label + '_' + tag);
    gr.scale.x = s;
    fn(gr, s, tag);
  }
}
// One dynamically typeset atlas for the silk-screen markings. No photographs or image files.
function livery() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d'),
    atlas = new T.CanvasTexture(canvas);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 8;
  const ink = material('Sugo • printed markings', 0xffffff, 0.19, 0.41, {
    map: atlas,
    alphaTest: 0.27,
    alphaToCoverage: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rect = {},
    paper = '#f9fcff',
    blue = '#043a9b',
    dark = '#10131d',
    red = '#c40721';
  let index = 0;
  function mark(k, fn) {
    const x = (index % 4) * 512,
      y = Math.floor(index / 4) * 204;
    index++;
    rect[k] = [x + 4, y + 4, 504, 196];
    ctx.save();
    ctx.translate(x + 4, y + 4);
    ctx.scale(5.04, 1.96);
    fn(ctx);
    ctx.restore();
  }
  function txt(t, col = dark, x = 0, y = 0, w = 100, h = 100, italic = true) {
    ctx.font = '900 100px BodyMark, Arial, sans-serif';
    ctx.fillStyle = col;
    const m = ctx.measureText(t);
    ctx.save();
    ctx.translate(x + (italic ? w * 0.002 : 0), y + h * 0.93);
    ctx.scale(
      w / (m.width + (italic ? 19 : 2)),
      (h * 0.91) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 70),
    );
    if (italic) ctx.transform(1, 0, -0.225, 1, 0, 0);
    ctx.fillText(t, 0, 0);
    ctx.restore();
  }
  function polygon(points, col, stroke, w = 1) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    if (col) {
      ctx.fillStyle = col;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  function star(x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 100, h / 100);
    polygon(
      [
        [7, 2],
        [30, 18],
        [97, 9],
        [73, 56],
        [40, 100],
        [32, 70],
        [3, 89],
        [14, 50],
      ],
      dark,
    );
    polygon(
      [
        [41, 23],
        [87, 16],
        [67, 49],
        [46, 51],
      ],
      '#15469e',
    );
    polygon(
      [
        [43, 53],
        [69, 53],
        [41, 91],
      ],
      red,
    );
    polygon(
      [
        [10, 10],
        [32, 24],
        [53, 12],
        [42, 43],
        [53, 55],
        [36, 60],
        [34, 82],
        [25, 62],
        [6, 79],
        [18, 46],
      ],
      '#ffdf20',
      dark,
      1.8,
    );
    ctx.restore();
  }
  function num(col) {
    polygon(
      [
        [3, 5],
        [39, 5],
        [46, 12],
        [46, 42],
        [40, 49],
        [46, 55],
        [46, 87],
        [40, 95],
        [2, 95],
        [2, 78],
        [28, 78],
        [28, 57],
        [10, 57],
        [10, 42],
        [28, 42],
        [28, 21],
        [3, 21],
      ],
      col,
    );
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(53, 5, 44, 90, 7);
    ctx.roundRect(69, 20, 12, 60, 2);
    ctx.fill('evenodd');
  }
  mark('n30', () => {
    ctx.transform(0.86, 0, -0.115, 1, 13, 0);
    num(blue);
  });
  mark('30', () => num(paper));
  mark('team', () => txt('SUGO Asurada Team', dark, 1, 9, 98, 83));
  mark('sugo', () => {
    txt('SUGO', paper, 0, 0, 100, 74);
    txt('ASURADA TEAM', paper, 20, 76, 75, 22);
  });
  mark('wing', () => {
    txt('SUPER ASURADA', paper, 0, 4, 75, 52, false);
    txt('3-MODE VARIABLE', paper, 17, 60, 58, 34, false);
    txt('01', paper, 77, 8, 23, 84, false);
  });
  mark('pod', () => {
    star(0, 3, 13, 94);
    txt('SUPER ASURADA 01', paper, 14, 15, 85, 72, false);
  });
  mark('badge', () => star(0, 0, 100, 100));
  mark('light', () => {
    txt('CF', dark, 0, 0, 34, 100);
    txt('LIGHT', dark, 32, 9, 66, 79, false);
  });
  mark('step', () => {
    polygon(
      [
        [1, 50],
        [14, 0],
        [86, 0],
        [99, 50],
        [86, 99],
        [14, 99],
      ],
      red,
    );
    txt('NO STEP', paper, 13, 20, 74, 60, false);
  });
  mark('driver', () => {
    txt('H.KAZAMI', dark, 0, 4, 79, 92, false);
    ctx.fillStyle = dark;
    ctx.fillRect(81, 9, 18, 82);
    ctx.fillStyle = paper;
    ctx.fillRect(82, 14, 16, 72);
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(90, 50, 5, 28, 0, 0, tau);
    ctx.fill();
  });
  mark('fuel', () => {
    for (let r of [45, 32, 25, 9]) {
      ctx.lineWidth = r === 45 ? 4 : 2;
      ctx.strokeStyle = r === 45 ? red : dark;
      ctx.setLineDash(r === 45 ? [8, 4] : []);
      ctx.beginPath();
      ctx.arc(50, 50, r, 0, tau);
      ctx.stroke();
    }
  });
  mark('cts', () => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        if ((i + j) % 2 === 1) {
          ctx.fillStyle = paper;
          ctx.fillRect(6 * i, 6 + j * 22, 6, 22);
        }
    txt('C.T.S.', paper, 25, 0, 72, 72, false);
    txt('CYBER TECHNOLOGY SYSTEM', paper, 13, 75, 86, 22, false);
  });
  mark('slide', () => {
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark;
    ctx.strokeRect(1, 3, 98, 94);
    txt('SLIDE', dark, 5, 7, 88, 62);
    txt('POWER TECHNOLOGY', dark, 8, 72, 82, 21, false);
  });
  mark('warn', () => {
    polygon(
      [
        [50, 2],
        [98, 97],
        [2, 97],
      ],
      paper,
      red,
      5,
    );
    txt('!', red, 42, 29, 16, 53, false);
  });
  mark('warnW', () => {
    polygon(
      [
        [50, 4],
        [97, 96],
        [3, 96],
      ],
      null,
      paper,
      7,
    );
    txt('!', paper, 43, 30, 14, 54, false);
  });
  mark('edge', () => {
    for (let i = 0; i < 3; i++)
      polygon(
        [
          [3 + 31 * i, 2],
          [16 + 31 * i, 2],
          [33 + 31 * i, 98],
          [20 + 31 * i, 98],
        ],
        paper,
      );
  });
  mark('rim', () => txt('CF RACING', blue, 0, 6, 100, 90, false));
  mark('traction', () => {
    ctx.save();
    ctx.translate(50, 50);
    ctx.scale(1, 1);
    const ring = (str, r, sz, w, rev, col) => {
      ctx.save();
      ctx.scale(rev ? -1 : 1, rev ? -1 : 1);
      ctx.fillStyle = col;
      ctx.font = 'italic 900 ' + sz + 'px Detail, Arial, sans-serif';
      ctx.textAlign = 'center';
      [...str].forEach((ch, i) => {
        ctx.save();
        ctx.rotate((i - (str.length - 1) / 2) * w);
        ctx.fillText(ch, 0, -r);
        ctx.restore();
      });
      ctx.restore();
    };
    ring('TRACTUS', 39, 7, 0.151, false, '#e6e8e3');
    ring('SPC-COMPOUND', 41, 4, 0.086, true, '#bdc1bd');
    for (let a of [0, pi]) {
      ctx.beginPath();
      ctx.arc(0, 0, 42.4, a - 0.78, a + 0.79);
      ctx.strokeStyle = '#cfd1ce';
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    ctx.restore();
  });
  mark('jet', () => {
    txt('GYRO CYCLE', paper, 0, 6, 69, 42);
    txt('ENGINE', paper, 26, 49, 43, 40);
    ctx.fillStyle = paper;
    ctx.fillRect(71, 5, 29, 89);
    txt('GCE', blue, 72, 30, 27, 43, false);
  });
  mark('note', () => {
    txt('SUGO ENGINEERING WORKS', paper, 0, 0, 100, 52);
    txt('3-MODE VARIABLE', paper, 9, 56, 84, 40, false);
  });
  mark('micro', () => txt('HIGH VOLTAGE', dark));
  mark('tiny', () => txt('CAUTION', paper));
  mark('pointer', () =>
    polygon(
      [
        [3, 40],
        [53, 40],
        [82, 7],
        [98, 7],
        [72, 51],
        [98, 95],
        [82, 95],
        [53, 62],
        [3, 62],
      ],
      paper,
    ),
  );
  mark('arrow', () =>
    polygon(
      [
        [0, 37],
        [73, 37],
        [73, 0],
        [100, 50],
        [73, 100],
        [73, 63],
        [0, 63],
      ],
      red,
    ),
  );
  mark('nose', () => {
    polygon(
      [
        [4, 16],
        [88, 16],
        [98, 44],
        [85, 92],
        [4, 92],
        [0, 67],
      ],
      dark,
    );
    ctx.fillStyle = red;
    ctx.fillRect(56, 23, 23, 33);
    txt('01', paper, 18, 31, 28, 40, false);
  });
  mark('rubric', () => txt('ASURADA SYSTEM', paper, 0, 6, 100, 89, false));
  atlas.needsUpdate = true;
  return (g, k, p, w, h, right = X, up = UP, warp = null, N = 1, M = 1) => {
    const [a, b, c, d] = rect[k];
    const o = grid(g, ink, N, M, (u, v) => {
      let x = (u - 0.5) * w,
        y = (v - 0.5) * h;
      return warp ? warp(x, y) : add(add(p, mul(right, x)), mul(up, y));
    });
    let uv = o.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (a + c * uv.getX(i)) / 2048, 1 - (b + d * (1 - uv.getY(i))) / 2048);
    return o;
  };
}
function runningGear(root, M, D, rig) {
  twin(root, 'Suspension', (g, s, tag) => {
    for (let i = 0; i < 3; i++) {
      const rear = i === 2,
        r = rear ? 0.45 : 0.255,
        w = rear ? 0.56 : 0.347,
        ax = rear ? 1.318 : 1.055;
      const z = [1.364, 0.777, -1.695][i],
        y = r,
        h = w / 2;
      const kn = group(g, 'Knuckle_' + tag + (i + 1), [ax, r, z]);
      const tire = group(kn, 'Wheel_' + tag + (i + 1));
      if (!rear) rig.steering.push({ group: kn, sign: s, ratio: i === 0 ? 1 : 0.72 });
      rig.wheels.push({ group: tire, radius: r });
      const origin = [0, 0, 0];
      spun(
        tire,
        M.rubber,
        origin,
        [
          [-h, 0.727 * r],
          [-h, 0.841 * r],
          [-h + 0.006, 0.9 * r],
          [-h + 0.021, 0.967 * r],
          [-h + 0.046, r * 0.995],
          [-h + 0.058, r],
          [0, r],
          [h - 0.058, r],
          [h - 0.046, r * 0.995],
          [h - 0.021, 0.967 * r],
          [h - 0.006, 0.9 * r],
          [h, 0.841 * r],
          [h, 0.727 * r],
        ],
        X,
        64,
      );
      for (let k of [-1, 1]) {
        hoop(tire, M.edge, [k * h, 0, 0], 0.75 * r, 0.007, X);
        hoop(tire, M.edge, [k * (h - 0.012), 0, 0], 0.936 * r, 0.003, X);
        hoop(tire, M.rubber, [k * (h - 0.004), 0, 0], 0.883 * r, 0.002, X);
      }
      cyl(tire, M.iron, origin, r * 0.741, w - 0.005, X, 48);
      const b = h - 0.001;
      D(tire, 'traction', [b + 0.006, 0, 0], 2.055 * r, 2.055 * r, mul(Z, -s), Y);
      hoop(tire, M.chrome, [b - 0.001, 0, 0], 0.71 * r, 0.016 * r, X);
      hoop(tire, M.gap, [b + 0.002, 0, 0], 0.676 * r, 0.025 * r, X);
      cyl(tire, M.silver, [b, 0, 0], r * 0.657, 0.016, X, 48);
      cyl(tire, M.white, [b + 0.009, 0, 0], r * 0.595, 0.009, X, 48);
      hoop(tire, M.chrome, [b + 0.017, 0, 0], r * 0.602, 0.009 * r, X);
      hoop(tire, M.iron, [b + 0.016, 0, 0], r * 0.624, 0.004 * r, X);
      for (let k = 0; k < 8; k++) {
        const a = (k * tau) / 8;
        cyl(
          tire,
          M.iron,
          [b + 0.012, 0.64 * r * Math.cos(a), 0.64 * r * Math.sin(a)],
          0.012 * r,
          0.005,
          X,
          7,
        );
      }
      for (let k of [-1, 1]) {
        pipe(
          tire,
          M.iron,
          [
            [b + 0.014, k * 0.02 * r, -0.02 * r],
            [b + 0.015, k * 0.25 * r, -0.14 * r],
            [b + 0.014, k * 0.44 * r, -0.41 * r],
          ],
          0.005 * r,
        );
        D(tire, 'rim', [b + 0.017, k * r * 0.38, 0], 0.397 * r, 0.073 * r, mul(Z, -s * k), mul(Y, k));
      }
      cyl(tire, M.steel, [b + 0.014, 0, 0], r * 0.12, 0.017, X, 12);
      cyl(tire, M.iron, [b + 0.02, 0, 0], r * 0.08, 0.018, X, 6);
      box(tire, M.gap, [b + 0.018, 0, 0], [0.011, 0.127 * r, 1.32 * r], 0.006);
      box(tire, M.iron, [b + 0.024, 0, 0], [0.009, 0.022 * r, 1.2 * r], 0.003);
      cyl(tire, M.stop, [b + 0.03, 0, -0.51 * r], 0.016 * r, 0.006, X, 8);
      tire.rotation.x = -0.41;
      const inner = ax - h - 0.043;
      cyl(g, M.steel, [inner, y, z], 0.535 * r, 0.07, X);
      cyl(g, M.iron, [inner - 0.037, y, z], 0.443 * r, 0.025, X);
      cyl(g, M.gap, [inner - 0.056, y, z], 0.218 * r, 0.08, X);
      box(
        g,
        M.gold,
        [inner - 0.021, y + 0.081 * r, z - 0.408 * r],
        [0.09, 0.384 * r, 0.139 * r],
        0.012,
      );
      rod(g, M.iron, [0.18, y, z], [inner - 0.02, y, z], 0.046);
      for (const k of [-1, 1]) {
        const x0 = rear ? 0.46 : 0.153;
        rod(g, M.black, [x0, y * 0.58, z + k * 0.26], [inner - 0.025, y * 0.66, z], 0.031);
        rod(g, M.black, [x0, y * 1.43, z + k * 0.22], [inner - 0.041, y * 1.36, z], 0.029);
        ball(g, M.iron, [inner - 0.035, y * (1 + k * 0.35), z], 0.051, 0.047, 0.05, 12);
      }
      rod(g, M.steel, [0.24, y * 1.65, z], [inner - 0.045, y * 0.83, z], 0.02);
      rod(g, M.black, [0.33, y * 1.55, z], [inner - 0.21, y * 1.061, z], 0.038);
      for (let j = 0; j < 6; j++) {
        const u = 0.18 + 0.085 * j;
        rod(
          g,
          M.iron,
          [0.24 + (inner - 0.285) * u, y * (1.65 - u * 0.82), z],
          [0.24 + (inner - 0.285) * (u + 0.033), y * (1.65 - (u + 0.033) * 0.82), z],
          0.049,
        );
      }
    }
    rod(g, M.black, [0.804, 0.25, 0.68], [0.804, 0.25, 1.46], 0.054);
    for (let k = 0; k < 2; k++) {
      let z = 0.777 + 0.587 * k;
      for (let dz of [-0.092, 0.092]) cyl(g, M.gold, [0.802, 0.251, z + dz], 0.061, 0.016, Z, 12);
      cyl(g, M.chrome, [0.802, 0.251, z + 0.155], 0.039, 0.103, Z);
      cyl(g, M.iron, [0.802, 0.25, z], 0.07, 0.155, Z);
    }
    // Upper wishbone, brake line and articulated arm.
    slab(
      g,
      M.silver,
      [
        [0.192, 0.72],
        [0.253, 0.88],
        [0.997, 1.112],
        [1.061, 1.055],
        [0.978, 0.972],
        [0.377, 0.756],
      ],
      (x, z) => 0.442 + x * 0.066,
      0.037,
      0.007,
    );
    bore(g, M, [0.885, 0.541, 0.988]);
    for (let t of [0, 0.5, 1])
      bore(g, M, [0.407 + 0.187 * t, 0.504 + 0.011 * t, 0.871 + 0.042 * t], 0.006);
    pipe(
      g,
      M.iron,
      [
        [0.299, 0.497, 0.877],
        [0.506, 0.508, 0.949],
        [0.91, 0.534, 1.065],
      ],
      0.003,
    );
    box(g, M.iron, [0.909, 0.522, 1.025], [0.055, 0.035, 0.123], 0.01);
    pipe(
      g,
      M.chrome,
      [
        [0.532, 0.655, 0.214],
        [0.617, 0.66, 0.294],
        [0.69, 0.645, 0.409],
        [0.69, 0.53, 0.46],
        [0.708, 0.46, 0.508],
        [0.74, 0.394, 0.584],
        [0.79, 0.25, 0.777],
      ],
      0.025,
      true,
      12,
    );
    rod(g, M.iron, [0.52, 0.655, 0.196], [0.608, 0.66, 0.31], 0.052, 16);
    rod(g, M.black, [0.702, 0.454, 0.509], [0.769, 0.294, 0.687], 0.047);
    for (const t of [0, 0.83])
      rod(
        g,
        M.gold,
        [0.701 + 0.067 * t, 0.455 - 0.16 * t, 0.509 + 0.178 * t],
        [0.707 + 0.067 * t, 0.44 - 0.16 * t, 0.525 + 0.178 * t],
        0.05,
      );
    rod(g, M.black, [0.733, 0.442, 0.569], [0.707, 0.25, 1.39], 0.024);
  });
}
function undertray(root, M, D) {
  let g = group(root, 'Carbon_monocoque');
  const half = [
    [0, 2.37],
    [0.19, 2.18],
    [0.235, 1.57],
    [0.317, 0.87],
    [0.576, 0.393],
    [0.913, 0.192],
    [1.01, -0.48],
    [1.088, -1.05],
    [0.861, -1.22],
    [0.788, -2.08],
    [0.555, -2.372],
    [0, -2.42],
  ];
  slab(
    g,
    M.black,
    half.concat(
      half
        .slice(1, -1)
        .reverse()
        .map(([x, z]) => [-x, z]),
    ),
    0.09,
    0.064,
    0.012,
  );
  loft(g, M.black, [
    [-2.4, 0.302, 0.472, 0.17, 0, 0.53],
    [-2.18, 0.354, 0.643, 0.24, 0, 0.42],
    [-1.69, 0.397, 0.662, 0.282, 0, 0.41],
    [-1.086, 0.393, 0.828, 0.29, 0, 0.42],
    [-0.571, 0.379, 0.87, 0.28, 0, 0.44],
    [0.01, 0.306, 0.687, 0.23, 0, 0.6],
    [0.734, 0.284, 0.283, 0.154, 0, 0.52],
    [1.663, 0.25, 0.22, 0.109, 0, 0.57],
    [2.355, 0.242, 0.135, 0.105, 0, 0.44],
  ]);
  // Central diffuser, layered extractor plates, exhaust louvres and impact lights.
  box(g, M.iron, [0, 0.436, -2.267], [1.26, 0.435, 0.276], 0.046);
  box(g, M.void, [0, 0.421, -2.413], [1.17, 0.345, 0.06], 0.022);
  box(g, M.black, [0, 0.228, -2.399], [1.43, 0.073, 0.259], 0.016, [0.22, 0, 0]);
  for (let i = -4; i <= 4; i++) {
    side(
      g,
      M.black,
      [
        [-2.543, 0.063],
        [-2.382, 0.065],
        [-1.84, 0.124],
        [-2.32, 0.221],
        [-2.514, 0.221],
      ],
      i * 0.168 - 0.011,
      0.022,
      0.004,
    );
  }
  for (let i = 0; i < 4; i++) {
    box(g, M.iron, [0, 0.308 + i * 0.078, -2.476], [0.4, 0.032, 0.09], 0.007, [0.23, 0, 0]);
    box(g, M.steel, [0, 0.319 + i * 0.078, -2.521], [0.38, 0.008, 0.008], 0.001);
  }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const p = [k * 0.389, 0.312 + i * 0.099, -2.448];
      box(g, M.steel, p, [0.273, 0.074, 0.074], 0.014);
      box(g, M.gap, add(p, [0, 0, -0.034]), [0.245, 0.053, 0.025], 0.011);
      for (let j = -4; j <= 4; j++)
        box(g, M.iron, add(p, [j * 0.024, 0, -0.048]), [0.006, 0.05, 0.007]);
    }
    box(g, M.black, [k * 0.582, 0.468, -2.444], [0.093, 0.32, 0.122], 0.016);
    for (let i = 0; i < 3; i++) {
      let p = [k * 0.584, 0.371 + i * 0.096, -2.516];
      cyl(g, M.chrome, p, 0.04, 0.03, Z, 20);
      cyl(g, M.stop, add(p, [0, 0, -0.016]), 0.03, 0.012, Z, 16);
    }
    for (let i = 0; i < 3; i++)
      pipe(
        g,
        i === 2 ? M.chrome : M.steel,
        [
          [k * 0.454, 0.607 + i * 0.06, -1.77],
          [k * 0.764, 0.558 + i * 0.061, -1.947],
          [k * 0.779, 0.422 + i * 0.079, -2.274],
          [k * 0.729, 0.404 + i * 0.079, -2.346],
        ],
        0.032,
        true,
      );
    rod(g, M.iron, [k * 0.43, 0.645, -2.289], [k * 1.01, 0.454, -1.701], 0.051);
    rod(g, M.chrome, [k * 0.54, 0.249, -2.295], [k * 1.02, 0.423, -1.77], 0.022);
  }
  box(g, M.stop, [0, 0.584, -2.437], [0.324, 0.042, 0.07], 0.011);
}
function frontModule(root, M, D) {
  const f = group(root, 'Front_aero');
  const mirror = (half) =>
    half.concat(
      half
        .slice(1, -1)
        .reverse()
        .map(([x, z]) => [-x, z]),
    );
  const skirt = mirror([
    [0, 2.698],
    [0.174, 2.655],
    [0.222, 2.642],
    [0.261, 2.599],
    [0.568, 2.553],
    [0.65, 2.574],
    [0.855, 2.536],
    [0.909, 2.415],
    [0.93, 2.123],
    [0.907, 1.761],
    [0.714, 1.611],
    [0.227, 1.844],
    [0, 1.954],
  ]);
  slab(f, M.navy, skirt, 0.056, 0.028, 0.008);
  slab(f, M.blue, skirt, 0.083, 0.017, 0.007);
  const bumper = mirror([
    [0, 2.594],
    [0.131, 2.555],
    [0.243, 2.398],
    [0.739, 2.369],
    [0.864, 2.372],
    [0.935, 2.226],
    [0.926, 1.773],
    [0.836, 1.747],
    [0.627, 1.936],
    [0.293, 1.953],
    [0, 2.01],
  ]);
  slab(f, M.blue, bumper, (x, z) => 0.231 + 0.059 * (2.57 - z) - 0.013 * Math.abs(x), 0.056, 0.012);
  const central = [
    [0, 2.612],
    [0.125, 2.572],
    [0.227, 2.412],
    [0.159, 2.061],
    [0, 2.016],
  ];
  slab(f, M.blue, mirror(central), (x, z) => 0.114 + 0.038 * (2.6 - z), 0.132, 0.013);
  slab(
    f,
    M.iron,
    mirror([
      [0, 2.576],
      [0.08, 2.557],
      [0.193, 2.387],
      [0.114, 2.126],
      [0, 2.068],
    ]),
    0.098,
    0.024,
    0.005,
  );
  // White arrowhead deck. The open V at the trailing edge reveals the upper chassis.
  const upper = (x, z) => 0.412 + 0.172 * (2.56 - z);
  const wing = mirror([
    [0, 2.547],
    [0.066, 2.53],
    [0.185, 2.486],
    [0.212, 2.447],
    [0.21, 2.341],
    [0.247, 2.282],
    [0.26, 2.236],
    [0.595, 2.159],
    [0.69, 2.211],
    [0.725, 2.425],
    [0.803, 2.477],
    [0.834, 2.546],
    [0.884, 2.562],
    [0.91, 2.115],
    [0.89, 1.709],
    [0.779, 1.692],
    [0.75, 1.776],
    [0.654, 1.795],
    [0.604, 1.91],
    [0.258, 1.863],
    [0.168, 1.806],
    [0.099, 1.91],
    [0, 2.106],
  ]);
  slab(f, M.white, wing, (x, z) => upper(x, z) - 0.046, 0.038, 0.008);
  D(f, 'badge', [0, upper(0, 2.384) + 0.01, 2.384], 0.075, 0.087, X, [0, 0.172, -1]);
  slab(
    f,
    M.white,
    mirror([
      [0, 2.515],
      [0.035, 2.492],
      [0.074, 2.32],
      [0.06, 2.232],
      [0, 2.182],
    ]),
    (x, z) => upper(x, z),
    0.003,
    0.002,
  );
  twin(f, 'Nose_flank', (g, s, tag) => {
    // Intake throats have real side walls, a raised brow, and internal guide vanes.
    face(
      g,
      M.void,
      [
        [0.146, 0.101],
        [0.858, 0.101],
        [0.819, 0.263],
        [0.223, 0.266],
      ],
      2.263,
      0.038,
      0.003,
    );
    for (let i = 0; i < 6; i++) box(g, M.black, [0.294 + 0.089 * i, 0.177, 2.3], [0.009, 0.121, 0.038]);
    face(
      g,
      M.blue,
      [
        [0.767, 0.254],
        [0.798, 0.287],
        [0.865, 0.246],
        [0.902, 0.104],
        [0.85, 0.096],
        [0.815, 0.13],
      ],
      2.227,
      0.253,
      0.008,
    );
    face(
      g,
      M.mid,
      [
        [0.753, 0.279],
        [0.79, 0.28],
        [0.843, 0.249],
        [0.895, 0.105],
        [0.862, 0.112],
        [0.812, 0.232],
      ],
      2.436,
      0.045,
      0.005,
    );
    face(
      g,
      M.blue,
      [
        [0.076, 0.11],
        [0.147, 0.103],
        [0.247, 0.266],
        [0.244, 0.289],
        [0.156, 0.24],
      ],
      2.423,
      0.078,
      0.006,
    );
    side(
      g,
      M.iron,
      [
        [2.407, 0.224],
        [2.425, 0.201],
        [2.49, 0.136],
        [2.47, 0.135],
      ],
      0.201,
      0.026,
      0.003,
    );
    slab(
      g,
      M.navy,
      [
        [0.207, 2.492],
        [0.264, 2.324],
        [0.79, 2.308],
        [0.837, 2.461],
        [0.597, 2.439],
      ],
      0.105,
      0.006,
      0.002,
    );
    for (let i of [0.227, 0.66, 0.812]) bore(g, M, [i, 0.106, 2.491], 0.008);
    for (let i = 0; i < 2; i++) {
      let x = 0.081 + 0.034 * i,
        z = 2.474 - 0.055 * i;
      box(g, M.gap, [x, 0.3 + 0.003 * i, z], [0.012, 0.007, 0.048], 0.002, [0.04, -0.58, 0]);
    }
    // Bridge where the endplate sweeps into the upper intake lip.
    slab(
      g,
      M.blue,
      [
        [0.201, 2.48],
        [0.253, 2.437],
        [0.766, 2.414],
        [0.812, 2.444],
        [0.841, 2.346],
        [0.684, 2.223],
        [0.303, 2.228],
      ],
      (x, z) => 0.247 + 0.081 * (2.42 - z),
      0.028,
      0.009,
    );
    slab(
      g,
      M.blue,
      [
        [0.781, 2.411],
        [0.823, 2.493],
        [0.865, 2.475],
        [0.931, 2.21],
        [0.894, 1.883],
        [0.814, 1.78],
      ],
      (x, z) => 0.222 + 0.17 * (2.5 - z),
      0.067,
      0.008,
    );
    // Turned-in edges of the two air tunnels.
    face(
      g,
      M.navy,
      [
        [0.809, 0.249],
        [0.825, 0.25],
        [0.868, 0.11],
        [0.855, 0.11],
      ],
      2.207,
      0.266,
      0.005,
    );
    slab(
      g,
      M.blue,
      [
        [0.23, 2.434],
        [0.729, 2.411],
        [0.806, 2.438],
        [0.851, 2.451],
        [0.877, 2.39],
        [0.891, 2.315],
        [0.734, 2.235],
        [0.243, 2.282],
      ],
      (x, z) => 0.251 + 0.053 * (2.406 - z),
      0.031,
      0.008,
    );
    D(g, 'tiny', [0.472, 0.117, 2.429], 0.103, 0.03, mul(X, s), UP);
    for (let k of [0, 1, 2]) bore(g, M, [0.15 + 0.221 * k, 0.107, 2.577 - 0.119 * k], 0.0087);
    // Twin amber lamp banks set under the white fairing.
    const lampShape = [
      [0.284, 0.311],
      [0.666, 0.312],
      [0.694, 0.367],
      [0.67, 0.444],
      [0.573, 0.484],
      [0.329, 0.436],
      [0.284, 0.405],
    ];
    face(g, M.black, lampShape, (x, y) => 2.234 - 0.202 * (x - 0.28), 0.046, 0.006);
    let back = group(g, 'Headlight_' + tag, [0.483, 0.366, 2.255]);
    back.rotation.y = 0.195;
    box(back, M.amber, [0, 0, 0.008], [0.372, 0.111, 0.048], 0.013);
    for (let k of [-1, 1]) {
      const xx = k * 0.092;
      const poly = [
        [-0.08, -0.025],
        [-0.081, 0.018],
        [-0.055, 0.042],
        [0.055, 0.042],
        [0.081, 0.017],
        [0.077, -0.026],
      ];
      face(
        back,
        M.gold,
        poly.map(([x, y]) => [x + xx, y + 0.007]),
        0.034,
        0.015,
        0.004,
      );
      for (let j = 0; j < 3; j++)
        box(
          back,
          j === 2 ? M.led : M.amber,
          [xx, -0.034 + 0.013 * j, 0.056],
          [0.134, 0.006, 0.008],
          0.002,
        );
      box(back, M.led, [xx, 0.015, 0.052], [0.097, 0.009, 0.003], 0.001);
    }
    box(back, M.lens, [0, 0, 0.05], [0.395, 0.121, 0.04], 0.014);
    // Anodised flaperon on each shoulder of the arrow.
    const pts = [
      [0.073, 1.807],
      [0.157, 1.94],
      [0.602, 1.939],
      [0.676, 1.811],
      [0.738, 1.797],
      [0.808, 1.873],
      [0.869, 1.65],
      [0.883, 1.478],
      [0.74, 1.59],
      [0.452, 1.657],
      [0.128, 1.681],
    ];
    const top = (x, z) => 0.539 + 0.11 * (1.93 - z);
    slab(g, M.silver, pts, (x, z) => top(x, z) - 0.024, 0.018, 0.006);
    D(g, 'team', [0.426, top(0, 1.786) + 0.004, 1.786], 0.464, 0.082, mul(X, s), [0, 0.11, -1]);
    D(g, 'fuel', [0.76, top(0, 1.679) + 0.004, 1.679], 0.119, 0.119, X, [0, 0.11, -1]);
    cyl(g, M.steel, [0.76, top(0, 1.679) + 0.009, 1.679], 0.027, 0.008, [0, 1, 0.11], 24);
    for (let [x, z] of [
      [0.165, 1.898],
      [0.58, 1.893],
      [0.708, 1.785],
    ])
      box(g, M.iron, [x, top(0, z) + 0.006, z], [0.009, 0.006, 0.041], 0.001, [0.11, 0, 0.004]);
    if (s > 0) D(g, 'n30', [0.496, upper(0, 2.025) + 0.004, 2.025], 0.192, 0.155, X, [0, 0.172, -1]);
    D(
      g,
      'light',
      [0.447, upper(0, 2.157) + 0.004, 2.157],
      0.206,
      0.059,
      mul([0.973, 0.035, -0.216], s),
      [-0.216, 0.168, -0.973],
    );
    D(g, 'step', [0.816, upper(0, 2.383) + 0.005, 2.383], 0.122, 0.044, mul(X, s), [0, 0.172, -1]);
    for (let [x, z] of [
      [0.031, 2.519],
      [0.137, 2.329],
      [0.206, 2.2],
      [0.303, 2.188],
      [0.577, 2.132],
      [0.733, 1.923],
      [0.117, 1.89],
    ])
      bore(g, M, [x, upper(0, z) + 0.002, z], 0.009, [0, 1, 0.172]);
    for (let [x, z] of [
      [0.043, 2.451],
      [0.197, 2.14],
      [0.683, 2.042],
      [0.554, 2.167],
    ]) {
      box(g, M.gap, [x, upper(0, z) + 0.003, z], [0.012, 0.005, 0.047], 0.002, [0.17, -0.2, 0]);
      box(g, M.steel, [x, upper(0, z) + 0.007, z], [0.006, 0.005, 0.027], 0.002, [0.17, -0.2, 0]);
    }
    // Pointed outer fins; side panels intersect the splitter through three brackets.
    const plan = [
      [0.91, 1.389],
      [1.197, 1.411],
      [1.158, 2.269],
      [1.124, 2.605],
      [1.062, 2.826],
      [0.981, 2.518],
      [0.908, 2.426],
      [0.881, 1.827],
    ];
    const sweep = (x, z) => 0.119 + 0.079 * (2.823 - z);
    slab(g, M.navy, plan, (x, z) => sweep(x, z) - 0.043, 0.018, 0.007);
    slab(g, M.blue, plan, (x, z) => sweep(x, z) - 0.012, 0.01, 0.004);
    side(
      g,
      M.blue,
      [
        [1.487, 0.184],
        [1.674, 0.36],
        [1.886, 0.387],
        [2.095, 0.313],
        [2.382, 0.21],
        [2.667, 0.144],
        [2.81, 0.103],
        [2.438, 0.102],
        [1.671, 0.143],
      ],
      (z, y) => 1.12 - 0.068 * (z - 1.61),
      0.039,
      0.004,
    );
    const finSide = (z, y) => 1.104 - 0.068 * (z - 1.61);
    side(
      g,
      M.mid,
      [
        [1.516, 0.188],
        [1.626, 0.329],
        [1.817, 0.407],
        [1.849, 0.39],
        [1.74, 0.185],
      ],
      1.164,
      0.028,
      0.004,
    );
    side(
      g,
      M.blue,
      [
        [1.737, 0.185],
        [1.877, 0.394],
        [2.031, 0.367],
        [2.235, 0.268],
        [2.502, 0.175],
        [2.326, 0.133],
        [1.851, 0.149],
      ],
      (z, y) => finSide(z, y) + 0.048,
      0.022,
      0.004,
    );
    const p = (z, y) => [finSide(z, y) + 0.076, y, z];
    D(g, 'note', p(2.138, 0.222), 0.318, 0.061, [s * 0.068, 0, -s], Y);
    D(g, 'edge', p(1.91, 0.336), 0.077, 0.056, [s * 0.068, 0, -s], Y);
    hoop(g, M.silver, p(1.913, 0.217), 0.024, 0.002, X, 20, 4);
    pipe(
      g,
      M.black,
      [p(1.795, 0.25), p(1.81, 0.321), p(1.87, 0.373), p(2.011, 0.35), p(2.231, 0.259)],
      0.004,
    );
    box(g, M.chrome, p(2.355, 0.177), [0.009, 0.019, 0.105], 0.004, [0.168, -0.068, 0]);
    for (let z of [1.74, 1.97, 2.289]) rod(g, M.iron, [0.866, 0.193, z], [1.116, 0.213, z], 0.025);
  });
}
function outriggers(root, M, D, rig) {
  twin(root, 'Front_pod', (support, s, tag) => {
    const pivot = group(support, 'Pod_hinge_' + tag, [1.026, 0.846, 0.777]);
    const g = group(pivot, 'Fairing', [-1.026, -0.846, -0.777]);
    rig.pods.push(pivot);
    const x = 1.026;
    // Aerodynamic outrigger casing, the entire pod rises toward the red collar.
    loft(
      g,
      M.blue,
      [
        [0.752, 0.847, 0.093, 0.084, x],
        [0.888, 0.841, 0.104, 0.104, x],
        [1.052, 0.824, 0.106, 0.108, x],
        [1.336, 0.766, 0.107, 0.107, x],
        [1.557, 0.712, 0.098, 0.101, x],
        [1.827, 0.609, 0.083, 0.101, x + 0.006],
        [2.055, 0.52, 0.063, 0.076, x + 0.012],
        [2.232, 0.474, 0.049, 0.055, x + 0.02],
        [2.347, 0.435, 0.007, 0.009, x + 0.024],
      ],
      32,
    );
    loft(
      g,
      M.navy,
      [
        [0.682, 0.838, 0.074, 0.076, x],
        [0.84, 0.854, 0.106, 0.102, x],
        [0.884, 0.843, 0.106, 0.103, x],
      ],
      24,
    );
    loft(
      g,
      M.red,
      [
        [0.645, 0.85, 0.08, 0.079, x],
        [0.661, 0.849, 0.098, 0.094, x],
        [0.82, 0.845, 0.105, 0.102, x],
        [0.842, 0.841, 0.104, 0.104, x],
      ],
      32,
    );
    side(
      g,
      M.navy,
      [
        [0.466, 0.996],
        [0.645, 0.905],
        [0.857, 0.869],
        [0.813, 0.815],
        [0.639, 0.819],
      ],
      x + 0.045,
      0.017,
      0.003,
    );
    side(
      g,
      M.blue,
      [
        [0.521, 1.005],
        [0.554, 0.845],
        [0.841, 0.837],
        [0.757, 0.903],
      ],
      x - 0.069,
      0.024,
      0.004,
    );
    pipe(
      g,
      M.red,
      [
        [x + 0.066, 0.841, 0.64],
        [x + 0.066, 0.837, 0.785],
      ],
      0.004,
    );
    slab(
      g,
      M.navy,
      [
        [0.917, 0.99],
        [0.94, 0.764],
        [0.93, 0.669],
        [0.965, 0.439],
        [1.066, 0.853],
        [1.058, 1.106],
      ],
      (a, z) => 0.922 - 0.121 * (z - 0.808),
      0.009,
      0.002,
    );
    // Curved lettering is wrapped on the outboard wall of the pod.
    D(
      g,
      'pod',
      null,
      0.451,
      0.051,
      X,
      Y,
      (u, v) => {
        let z = 1.096 - s * u;
        let a = 1.15 + v / 0.106;
        return [x + 0.113 * Math.cos(a), 0.818 - 0.173 * (z - 1.096) + 0.114 * Math.sin(a), z];
      },
      20,
      6,
    );
    for (let [z, y, r, tilt] of [
      [0.85, 0.842, 0.105, 0.07],
      [1.438, 0.743, 0.104, 0.195],
      [2.207, 0.477, 0.05, 0.25],
    ]) {
      hoop(g, M.gap, [x + (z > 2 ? 0.019 : 0), y, z], r, 0.003, [0, tilt, 1], 32, 5);
    }
    side(
      g,
      M.iron,
      [
        [1.35, 0.824],
        [1.386, 0.754],
        [1.478, 0.739],
        [1.394, 0.74],
        [1.322, 0.821],
      ],
      x + 0.066,
      0.018,
      0.002,
    );
    pipe(
      g,
      M.gap,
      [
        [x + 0.102, 0.778, 1.286],
        [x + 0.1, 0.734, 1.35],
        [x + 0.097, 0.709, 1.509],
        [x + 0.078, 0.651, 1.653],
        [x + 0.068, 0.589, 1.791],
        [x + 0.065, 0.569, 1.934],
      ],
      0.004,
    );
    cyl(g, M.iron, [x - 0.067, 0.797, 1.097], 0.039, 0.13, X);
    cyl(g, M.blue, [x - 0.126, 0.797, 1.097], 0.028, 0.023, X);
    bore(g, M, [x - 0.141, 0.798, 1.097], 0.009, [-1, 0, 0]);
    // Raised gold optic with individual reflector cells under the outer lens.
    const lens = [
      [1.547, 0.8, 0.007, 0.011, x - 0.005],
      [1.64, 0.768, 0.047, 0.038, x - 0.005],
      [1.745, 0.73, 0.069, 0.058, x - 0.005],
      [1.871, 0.676, 0.073, 0.06, x - 0.003],
      [2.015, 0.595, 0.049, 0.042, x + 0.002],
      [2.109, 0.551, 0.023, 0.021, x + 0.01],
      [2.163, 0.539, 0.012, 0.013, x + 0.012],
    ];
    loft(g, M.lens, lens, 24);
    for (let i = 0; i < lens.length - 1; i++) {
      let [z, y, w, h, a] = lens[i],
        [z2, y2, w2, h2, a2] = lens[i + 1];
      loft(
        g,
        M.amber,
        [
          [z, y, w * 0.87, h * 0.88, a],
          [z2, y2, w2 * 0.87, h2 * 0.88, a2],
        ],
        16,
      );
      if (i > 0 && i < 6) {
        hoop(g, M.gold, [a, y, z], w * 0.89, 0.003, [0, 0.44, 1], 20, 5).scale.y = 0.87;
        ball(g, M.led, [a, y + 0.018, z - 0.01], w * 0.56, h * 0.64, h * 0.57, 12);
        if (i < 5) box(g, M.gold, [a, y + h * 0.78, z], [w * 1.59, 0.009, 0.011], 0.003, [0.361, 0, 0]);
      }
    }
    pipe(
      g,
      M.gold,
      lens.map(([z, y, w, h, a]) => [a + w * 0.9, y, z]),
      0.003,
      true,
    );
    pipe(
      g,
      M.gold,
      lens.map(([z, y, w, h, a]) => [a - w * 0.9, y, z]),
      0.003,
      true,
    );
    pipe(
      g,
      M.navy,
      [
        [x + 0.079, 0.908, 0.92],
        [x + 0.078, 0.89, 1.05],
        [x + 0.076, 0.864, 1.168],
        [x + 0.059, 0.868, 1.234],
      ],
      0.0035,
    );
    for (let k of [1.35, 2.13]) {
      let a = k === 1.35 ? x + 0.091 : x + 0.065;
      bore(g, M, [a, k === 1.35 ? 0.791 : 0.51, k], 0.0085, X);
    }
    // Fin stays and pivot.
    side(
      g,
      M.blue,
      [
        [1.711, 0.576],
        [1.826, 0.385],
        [2.166, 0.412],
        [2.346, 0.437],
        [2.079, 0.511],
        [1.935, 0.551],
      ],
      0.999,
      0.066,
      0.006,
    );
    for (let z of [1.83, 2.023, 2.217]) bore(g, M, [1.077, 0.448, z], 0.009, X);
    pipe(
      g,
      M.mid,
      [
        [1.04, 0.523, 2.162],
        [1.04, 0.508, 2.242],
        [1.049, 0.461, 2.311],
      ],
      0.009,
    );
    pipe(
      support,
      M.steel,
      [
        [0.99, 0.834, 0.925],
        [0.904, 0.719, 0.935],
        [0.905, 0.57, 1.037],
        [0.963, 0.522, 1.045],
      ],
      0.025,
    );
    rod(support, M.iron, [1.025, 0.834, 0.777], [0.936, 0.519, 1.034], 0.041, 12);
    rod(support, M.chrome, [0.938, 0.516, 0.986], [0.923, 0.775, 0.786], 0.015, 10);
    rod(support, M.iron, [0.759, 0.306, 1.502], [0.967, 0.493, 1.562], 0.024);
    cyl(support, M.steel, [0.96, 0.493, 1.562], 0.033, 0.06, X, 16);

    side(
      support,
      M.blue,
      [
        [1.423, 0.536],
        [1.568, 0.416],
        [1.69, 0.359],
        [1.776, 0.347],
        [1.716, 0.538],
        [1.519, 0.629],
      ],
      0.971,
      0.066,
      0.005,
    );
  });
}
function cockpit(root, M, D) {
  const g = group(root, 'Cockpit');
  // The tub becomes a needle in front of the windscreen.
  loft(
    g,
    M.white,
    [
      [-1.288, 0.555, 0.317, 0.269, 0, 0.71],
      [-0.922, 0.635, 0.402, 0.338, 0, 0.77],
      [-0.601, 0.671, 0.433, 0.406, 0, 0.86],
      [-0.317, 0.7, 0.446, 0.428, 0, 0.79],
      [-0.159, 0.713, 0.422, 0.403, 0, 0.69],
      [-0.069, 0.666, 0.398, 0.337, 0, 0.73],
      [0.068, 0.545, 0.379, 0.219, 0, 0.54],
      [0.27, 0.488, 0.355, 0.21, 0, 0.63],
      [0.54, 0.447, 0.314, 0.204, 0, 0.6],
      [0.921, 0.449, 0.26, 0.193, 0, 0.62],
      [1.239, 0.462, 0.213, 0.166, 0, 0.67],
      [1.494, 0.485, 0.153, 0.161, 0, 0.7],
      [1.668, 0.5, 0.108, 0.142, 0, 0.73],
      [1.827, 0.497, 0.061, 0.085, 0, 0.8],
      [1.978, 0.472, 0.007, 0.014, 0, 0.8],
    ],
    40,
  );
  loft(g, M.black, [
    [0.216, 0.644, 0.302, 0.081],
    [0.658, 0.605, 0.255, 0.074],
    [1.024, 0.601, 0.2, 0.04],
    [1.469, 0.634, 0.108, 0.03],
    [1.649, 0.639, 0.037, 0.016],
  ]);
  // Interior bucket, belts, steering yoke and instrument binnacle.
  box(g, M.carpet, [0, 0.746, 0.078], [0.471, 0.315, 0.195], 0.075, [-0.32, 0, 0]);
  box(g, M.red, [0, 0.877, 0.024], [0.317, 0.256, 0.141], 0.058, [-0.25, 0, 0]);
  box(g, M.black, [0, 0.885, 0.065], [0.245, 0.176, 0.134], 0.047, [-0.25, 0, 0]);
  for (let s of [-1, 1]) {
    pipe(
      g,
      M.red,
      [
        [s * 0.176, 0.683, 0.378],
        [s * 0.185, 0.746, 0.206],
        [s * 0.19, 0.819, 0.145],
        [s * 0.14, 0.928, 0.08],
      ],
      0.019,
      true,
    );
    pipe(
      g,
      M.iron,
      [
        [s * 0.07, 0.733, 0.269],
        [s * 0.126, 0.759, 0.157],
        [s * 0.128, 0.854, 0.13],
      ],
      0.021,
      true,
    );
    box(g, M.iron, [s * 0.193, 0.674, 0.434], [0.089, 0.063, 0.453], 0.02);
    for (let i = 0; i < 6; i++)
      cyl(
        g,
        [M.red, M.blueglass, M.led][i % 3],
        [s * 0.183, 0.715, 0.289 + 0.046 * i],
        0.009,
        0.012,
        Y,
        10,
      );
  }
  rod(g, M.steel, [0, 0.645, 0.897], [0, 0.787, 0.635], 0.028);
  hoop(g, M.carpet, [0, 0.786, 0.625], 0.122, 0.02, [0, 0.36, -1], 32).scale.y = 0.73;
  box(g, M.black, [0, 0.785, 0.631], [0.224, 0.065, 0.046], 0.012);
  box(g, M.blueglass, [0, 0.795, 0.652], [0.078, 0.043, 0.013], 0.004);
  loft(g, M.iron, [
    [0.815, 0.698, 0.159, 0.082],
    [0.904, 0.677, 0.184, 0.075],
    [1.298, 0.647, 0.128, 0.031],
  ]);
  // Curved windscreen, with the slanted brow cut back at its two sides.
  const st = [
    [-0.148, 0.395, 0.829, 1.106, 0.606],
    [-0.116, 0.396, 0.781, 1.113, 0.592],
    [-0.062, 0.393, 0.743, 1.111, 0.568],
    [0.049, 0.379, 0.707, 1.1, 0.525],
    [0.23, 0.354, 0.681, 1.072, 0.447],
    [0.437, 0.319, 0.649, 1.031, 0.327],
    [0.58, 0.296, 0.633, 0.993, 0.238],
    [0.696, 0.279, 0.644, 0.956, 0.167],
    [0.869, 0.254, 0.643, 0.917, 0.097],
    [1.121, 0.213, 0.641, 0.856, 0.048],
    [1.35, 0.163, 0.647, 0.793, 0.023],
    [1.475, 0.128, 0.652, 0.753, 0],
    [1.572, 0.087, 0.655, 0.71, 0],
    [1.634, 0.044, 0.658, 0.681, 0],
    [1.667, 0.005, 0.66, 0.662, 0],
  ];
  const point = (u, j) => {
    let [z, w, lo, hi, shift] = st[j],
      a = (u - 0.5) * pi;
    const t = Math.sin(a),
      rise = Math.pow(Math.max(0, Math.cos(a)), 0.85),
      dz = shift * rise * (1 - 0.22 * Math.abs(t));
    return [w * t, lo + (hi - lo) * rise - dz * 0.146, z + dz];
  };
  grid(g, M.glass, 48, st.length - 1, (u, v, i, j) => point(u, j), true);
  grid(g, M.blueglass, 32, 3, (u, v, i, j) => add(point(u, j + 11), [0, 0.003, 0]), true);
  for (let k of [0, 1]) {
    let pts = st.map((_, j) => point(k, j));
    pipe(g, M.gap, pts, 0.013, true);
    pipe(
      g,
      M.silver,
      pts.map((p) => add(p, [k ? 0.008 : -0.008, -0.007, 0])),
      0.008,
      true,
    );
  }
  pipe(
    g,
    M.iron,
    Array.from({ length: 25 }, (_, i) => point(i / 24, 0)),
    0.018,
    true,
  );
  pipe(
    g,
    M.silver,
    Array.from({ length: 25 }, (_, i) => point(i / 24, 11)),
    0.005,
    true,
  );
  // White helmet-shaped surround. A small angular projection overlaps the glass.
  const roof = [
    [-0.752, 0.314, 0.792, 1.033, 0.035],
    [-0.589, 0.402, 0.79, 1.102, 0.05],
    [-0.431, 0.43, 0.804, 1.137, 0.053],
    [-0.281, 0.434, 0.804, 1.144, 0.065],
    [-0.174, 0.414, 0.801, 1.14, 0.137],
    [-0.122, 0.4, 0.811, 1.135, 0.27],
  ];
  const roofP = (u, j) => {
    if (j >= 6) {
      const [x, y, z] = point(u, 0);
      return [x * 1.017, y + 0.027, z + 0.022];
    }
    let [z, w, lo, hi, shift] = roof[j],
      a = (u - 0.5) * pi,
      t = Math.sin(a),
      r = Math.cos(a),
      dz = shift * Math.pow(r, 1.44);
    return [w * t, lo + (hi - lo) * Math.pow(r, 0.92) - 0.155 * dz, z + dz];
  };
  grid(g, M.snow, 48, 6, (u, v, i, j) => roofP(u, j), true);
  const trim = Array.from({ length: 49 }, (_, i) => roofP(i / 48, 6));
  pipe(
    g,
    M.iron,
    trim.map(([x, y, z]) => [x, y - 0.025, z + 0.002]),
    0.01,
    true,
  );
  pipe(g, M.white, trim, 0.008, true);
  grid(g, M.silver, 48, 1, (u, v, i, j) => add(trim[i], [0, -0.024 * v, 0.006 * v]));
  for (let j of [1, 4])
    pipe(
      g,
      M.iron,
      Array.from({ length: 31 }, (_, i) => roofP(i / 30, j)),
      0.004,
      true,
    );
  D(g, 'nose', null, 0.052, 0.111, X, Y, (a, b) => [a, 1.077 + 0.225 * b, 0.279 - b], 4, 4);
  D(g, 'warn', [0, 1.148, -0.391], 0.09, 0.074);
  D(g, 'badge', [0, 0.597, 1.801], 0.048, 0.05, X, [0, 0.53, -1]);
  side(
    g,
    M.iron,
    [
      [-0.502, 1.268],
      [-0.325, 1.155],
      [-0.226, 1.135],
      [-0.298, 1.16],
    ],
    -0.008,
    0.016,
    0.002,
  );
  box(g, M.steel, [0, 1.139, -0.301], [0.054, 0.023, 0.121], 0.008);
  ball(g, M.gap, [0, 1.132, -0.288], 0.018, 0.024, 0.051, 16);
  twin(g, 'Canopy_trim', (p, s) => {
    // Painted window reveals and driver identification on each side.
    const sill = [
      [-0.373, 0.915],
      [-0.187, 0.969],
      [-0.144, 0.864],
      [-0.114, 0.762],
      [0.032, 0.697],
      [0.259, 0.664],
      [0.483, 0.624],
      [0.426, 0.536],
      [-0.103, 0.527],
      [-0.361, 0.581],
    ];
    side(p, M.white, sill, (z, y) => 0.376 - 0.136 * z, 0.02, 0.006);
    const wall = (z, y) => [0.405 - 0.136 * z, y, z];
    D(p, 'driver', wall(0.076, 0.659), 0.233, 0.035, [0.136 * s, 0.108 * s, -s], Y);
    pipe(
      p,
      M.iron,
      [wall(-0.168, 0.965), wall(-0.147, 0.841), wall(-0.134, 0.806), wall(-0.117, 0.697)],
      0.0035,
    );
    for (let [zz, yy] of [
      [-0.121, 0.797],
      [0.342, 0.616],
      [0.238, 0.573],
    ])
      bore(p, M, wall(zz, yy), 0.008, X);
    cyl(p, M.silver, [0.419, 0.908, -0.295], 0.059, 0.037, X, 28);
    hoop(p, M.iron, [0.441, 0.908, -0.295], 0.05, 0.004, X, 24);
    box(p, M.steel, [0.443, 0.909, -0.295], [0.011, 0.009, 0.055], 0.003, [0.496, 0, 0]);
    D(p, 'step', [0.443, 0.907, -0.203], 0.09, 0.028, mul(Z, -s), Y);
    side(
      p,
      M.white,
      [
        [0.407, 0.637],
        [0.51, 0.677],
        [0.576, 0.657],
        [0.604, 0.619],
        [1.102, 0.601],
        [1.582, 0.609],
        [1.888, 0.495],
        [1.757, 0.441],
        [1.073, 0.427],
        [0.512, 0.452],
      ],
      (z, y) => 0.371 - 0.17 * z,
      0.025,
      0.004,
    );
    pipe(
      p,
      M.silver,
      [
        [0.296, 0.626, 0.606],
        [0.214, 0.612, 1.1],
        [0.132, 0.62, 1.51],
        [0.115, 0.612, 1.614],
      ],
      0.006,
    );
    for (let z of [0.91, 1.322, 1.559]) bore(p, M, [0.403 - 0.17 * z, 0.593, z], 0.006, X);
    for (let z of [-0.134, 0.06]) {
      const a = V(...roofP(0.757, z < 0 ? 4 : 6));
      pipe(
        p,
        M.iron,
        [
          [a.x, a.y + 0.003, a.z],
          [a.x - 0.028, a.y + 0.017, a.z + 0.013],
          [a.x - 0.02, a.y + 0.018, a.z + 0.052],
          [a.x + 0.017, a.y - 0.005, a.z + 0.036],
        ],
        0.003,
      );
    }
  });
}
function sidepods(root, M, D) {
  twin(root, 'Sidepod', (g, s) => {
    slab(
      g,
      M.blue,
      [
        [0.473, 0.372],
        [0.908, 0.143],
        [1.102, -0.153],
        [1.21, -0.66],
        [1.194, -1.24],
        [1.102, -1.317],
        [0.703, -1.298],
        [0.462, -1.102],
      ],
      0.118,
      0.105,
      0.009,
    );
    slab(
      g,
      M.navy,
      [
        [0.82, 0.142],
        [1.002, 0.113],
        [1.089, -0.227],
        [1.219, -0.721],
        [1.239, -1.112],
        [1.16, -1.25],
        [0.862, -1.217],
      ],
      0.078,
      0.024,
      0.006,
    );
    side(
      g,
      M.blue,
      [
        [-1.178, 0.119],
        [-1.119, 0.318],
        [-0.816, 0.369],
        [-0.248, 0.264],
        [-0.132, 0.163],
        [-0.418, 0.111],
      ],
      (z, y) => 1.001 - 0.157 * z,
      0.047,
      0.007,
    );
    D(g, 'cts', [1.215, 0.231, -0.852], 0.23, 0.067, [0, 0, -s], Y);
    box(g, M.iron, [1.087, 0.237, -0.298], [0.049, 0.064, 0.113], 0.007, [0, -0.14, 0]);
    box(g, M.stop, [1.122, 0.246, -0.305], [0.008, 0.021, 0.078], 0.002, [0, -0.14, 0]);
    // Radiator frame and individual cooling slats below the rear turbine.
    slab(
      g,
      M.mid,
      [
        [0.783, -0.56],
        [1.163, -0.61],
        [1.23, -1.201],
        [1.196, -1.339],
        [0.986, -1.36],
        [0.837, -1.322],
      ],
      0.172,
      0.155,
      0.009,
    );
    box(g, M.blue, [1.184, 0.218, -0.849], [0.059, 0.149, 0.403], 0.006);
    box(g, M.void, [1.037, 0.338, -0.94], [0.289, 0.021, 0.459], 0.01);
    for (let j = 0; j < 11; j++) {
      box(g, M.iron, [1.04, 0.352, -0.76 - 0.036 * j], [0.247, 0.028, 0.02], 0.004, [0.29, 0, 0]);
      box(g, M.steel, [1.038, 0.366, -0.76 - 0.036 * j], [0.23, 0.003, 0.006], 0);
    }
    for (let i of [-1, 1])
      box(g, M.black, [1.04 + i * 0.091, 0.37, -0.94], [0.007, 0.012, 0.412], 0.003);
    box(g, M.blue, [1.102, 0.37, -1.253], [0.268, 0.109, 0.175], 0.012);
    // Shoulder panels, side NACA duct and intake ring with an open centre.
    loft(g, M.white, [
      [-1.288, 0.432, 0.26, 0.102, 0.559, 0.5],
      [-1.151, 0.465, 0.377, 0.177, 0.549, 0.52],
      [-0.892, 0.481, 0.408, 0.19, 0.549, 0.51],
      [-0.62, 0.449, 0.436, 0.207, 0.527, 0.45],
      [-0.29, 0.421, 0.414, 0.208, 0.515, 0.4],
      [-0.06, 0.43, 0.397, 0.205, 0.467, 0.52],
      [0.108, 0.439, 0.364, 0.184, 0.4, 0.55],
      [0.4, 0.498, 0.24, 0.103, 0.397, 0.66],
      [0.52, 0.547, 0.106, 0.081, 0.377, 0.8],
      [0.648, 0.52, 0.016, 0.018, 0.283, 0.94],
    ]);
    const profile = [
      [-1.153, 0.547],
      [-1.011, 0.603],
      [-0.787, 0.593],
      [-0.684, 0.543],
      [-0.316, 0.535],
      [-0.265, 0.457],
      [-0.213, 0.429],
      [-0.263, 0.293],
      [-0.49, 0.25],
      [-0.91, 0.281],
      [-1.125, 0.369],
    ];
    side(g, M.white, profile, (z, y) => 0.835 - 0.082 * z, 0.046, 0.012);
    const pos = (z, y) => [0.907 - 0.082 * z, y, z];
    D(g, 'slide', pos(-0.911, 0.419), 0.218, 0.071, [s * 0.082, 0, -s], Y);
    D(g, 'arrow', pos(-0.75, 0.327), 0.164, 0.034, [s * 0.082, 0, -s], Y);
    pipe(
      g,
      M.iron,
      [
        pos(-0.684, 0.543),
        pos(-0.69, 0.383),
        pos(-0.516, 0.367),
        pos(-0.48, 0.41),
        pos(-0.423, 0.41),
        pos(-0.388, 0.367),
        pos(-0.302, 0.366),
      ],
      0.0036,
    );
    box(g, M.gap, pos(-0.36, 0.328), [0.018, 0.049, 0.05], 0.004);
    const ring = [
      [-0.295, 0.272],
      [-0.272, 0.381],
      [-0.143, 0.535],
      [0.09, 0.57],
      [0.275, 0.549],
      [0.217, 0.384],
      [0.009, 0.193],
      [-0.154, 0.172],
      [-0.245, 0.202],
    ];
    const airx = (z, y) => 0.874 - 0.63 * z + 0.035 * (y - 0.35);
    const loop = (t) => ring.map(([z, y]) => [z * t - 0.012 * (1 - t), 0.36 + (y - 0.36) * t]);
    side(g, M.iron, loop(1.04), airx, 0.023, 0.009);
    side(g, M.white, loop(1.01), (z, y) => airx(z, y) + 0.024, 0.065, 0.013);
    side(g, M.void, loop(0.81), (z, y) => airx(z, y) + 0.102, 0.007, 0.006);
    const vv = (z, y) => [airx(z, y) + 0.121, y, z];
    for (let j = 0; j < 5; j++)
      pipe(
        g,
        M.black,
        [vv(-0.171 + 0.021 * j, 0.286 + j * 0.043), vv(0.03 + 0.032 * j, 0.294 + j * 0.043)],
        0.009,
      );
    D(g, 'step', [1.087, 0.461, -0.151], 0.13, 0.031, [0.626 * s, 0, -s], [0, 0.78, 0.51]);
    side(
      g,
      M.white,
      [
        [-0.611, 0.39],
        [-0.509, 0.501],
        [-0.328, 0.49],
        [-0.253, 0.408],
        [-0.249, 0.29],
        [-0.372, 0.285],
        [-0.413, 0.333],
        [-0.502, 0.343],
        [-0.525, 0.329],
        [-0.612, 0.343],
      ],
      (z, y) => 0.894 - 0.081 * z,
      0.015,
      0.005,
    );
    side(
      g,
      M.gap,
      [
        [-0.386, 0.328],
        [-0.354, 0.355],
        [-0.303, 0.336],
        [-0.313, 0.291],
        [-0.381, 0.294],
      ],
      (z, y) => 0.91 - 0.081 * z,
      0.007,
      0.002,
    );
    for (let i = 0; i < 3; i++) bore(g, M, [0.962, 0.399 + 0.062 * i, -0.645], 0.006, X);
    // White shoulder, scoops, inspection markings and visible screws.
    const top = (x, z) => 0.635 - 0.049 * z - 0.074 * (x - 0.59);
    slab(
      g,
      M.white,
      [
        [0.286, -1.267],
        [0.73, -1.202],
        [0.902, -1.051],
        [0.918, -0.682],
        [0.85, -0.291],
        [0.817, -0.084],
        [0.677, 0.137],
        [0.392, 0.503],
        [0.283, 0.6],
      ],
      (x, z) => top(x, z) - 0.073,
      0.062,
      0.011,
    );
    const pt = (x, z) => [x, top(x, z) + 0.003, z];
    D(g, 'micro', pt(0.528, -0.487), 0.22, 0.036, mul([0, -0.049, 1], s), [1, -0.074, 0]);
    D(g, 'fuel', pt(0.511, -0.806), 0.086, 0.086, [1, -0.074, 0], [0, 0.049, -1]);
    for (let i = 0; i < 5; i++) {
      const z = -1.064 + 0.067 * i;
      slab(
        g,
        M.gap,
        [
          [0.715, z],
          [0.862, z + 0.023],
          [0.843, z + 0.04],
          [0.724, z + 0.015],
        ],
        (x, z) => top(x, z) + 0.002,
        0.003,
        0.001,
      );
      slab(
        g,
        M.silver,
        [
          [0.717, z - 0.021],
          [0.858, z - 0.005],
          [0.858, z + 0.021],
          [0.724, z + 0.008],
        ],
        (x, z) => top(x, z) + 0.005,
        0.012,
        0.002,
      );
    }
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 2; k++)
        cyl(g, M.gap, pt(0.51 + k * 0.028, 0.112 + 0.034 * i), 0.01, 0.005, Y, 8);
    for (let [x, z] of [
      [0.61, -0.698],
      [0.733, -0.65],
      [0.852, -0.602],
      [0.588, 0.12],
      [0.696, -0.012],
      [0.75, -0.402],
    ])
      bore(g, M, pt(x, z), 0.0075);
    slab(
      g,
      M.navy,
      [
        [0.712, -0.386],
        [0.813, -0.334],
        [0.876, -0.237],
        [0.754, -0.039],
        [0.696, -0.103],
        [0.69, -0.348],
      ],
      top,
      0.004,
      0.003,
    );
    pipe(g, M.silver, [pt(0.452, -0.676), pt(0.563, -0.641), pt(0.867, -0.617)], 0.003);
  });
  loft(root, M.blue, [
    [-2.37, 0.647, 0.237, 0.137, 0, 0.63],
    [-2.154, 0.723, 0.297, 0.195],
    [-1.827, 0.753, 0.349, 0.22],
    [-1.33, 0.82, 0.371, 0.256],
    [-1.012, 0.825, 0.393, 0.235],
    [-0.739, 0.811, 0.362, 0.214],
  ]);
  loft(root, M.silver, [
    [-1.369, 0.935, 0.093, 0.111],
    [-1.169, 0.927, 0.208, 0.144],
    [-0.804, 0.905, 0.297, 0.165],
    [-0.67, 0.896, 0.285, 0.163],
  ]);
  box(root, M.gap, [0, 1.063, -0.909], [0.072, 0.021, 0.275], 0.007);
  for (let s of [-1, 1]) {
    pipe(
      root,
      M.red,
      [
        [s * 0.05, 1.066, -1.113],
        [s * 0.123, 1.052, -1.011],
        [s * 0.151, 1.037, -0.973],
        [s * 0.142, 1.05, -0.809],
      ],
      0.004,
    );
    pipe(
      root,
      M.iron,
      [
        [s * 0.043, 1.072, -1.142],
        [s * 0.108, 1.067, -0.979],
        [s * 0.132, 1.059, -0.961],
        [s * 0.131, 1.052, -0.819],
      ],
      0.005,
    );
  }
}
function powerplant(root, M, D, rig) {
  twin(root, 'Turbine', (base, s, tag) => {
    const c = 0.538,
      y = 1.023;
    const g = group(base, 'Engine_' + tag, [c, y, 0]);
    for (const [a, b] of [
      [-0.01, -1.093],
      [0.087, -1.671],
      [-0.07, -2.01],
    ]) {
      rod(g, M.iron, [a - 0.14, -0.513, b + 0.112], [a + 0.059, -0.215, b], 0.053);
      rod(g, M.chrome, [a + 0.05, -0.429, b + 0.065], [a + 0.063, -0.246, b], 0.021);
      cyl(g, M.gold, [a + 0.05, -0.285, b + 0.024], 0.029, 0.081, [0, 1, -0.19]);
    }
    // Elliptic shock cone, with an independent outer shroud and telescopic core.
    const cone = group(g, 'Shock_cone_' + tag);
    rig.cones.push(cone);
    loft(
      cone,
      M.blue,
      [
        [-1.251, 0, 0.254, 0.254, 0],
        [-1.212, 0, 0.255, 0.255, 0],
        [-1.105, -0.004, 0.25, 0.248, -0.004],
        [-0.943, -0.021, 0.218, 0.222, -0.024],
        [-0.75, -0.063, 0.164, 0.17, -0.068],
        [-0.588, -0.109, 0.088, 0.094, -0.122],
        [-0.483, -0.139, 0.029, 0.035, -0.155],
        [-0.461, -0.145, 0.007, 0.008, -0.158],
      ],
      48,
    );
    hoop(cone, M.navy, [0, 0, -1.234], 0.254, 0.007, Z);
    hoop(cone, M.iron, [0, 0, -1.255], 0.23, 0.017, Z);
    const rail = [
      [-1.133, -0.003, 0.249, 0.252],
      [-1.06, -0.008, 0.242, 0.242],
      [-0.943, -0.021, 0.219, 0.222],
      [-0.759, -0.061, 0.168, 0.175],
      [-0.672, -0.087, 0.13, 0.136],
      [-0.584, -0.107, 0.085, 0.093],
      [-0.518, -0.129, 0.047, 0.055],
    ];
    for (let j = 0; j < 3; j++) {
      const a = 0.72 + j * 2.094;
      let pts = rail.map(([z, y, w, h]) => {
        let d = -0.236 * (z + 1.13);
        return [d + (w + 0.003) * Math.cos(a), y + (h + 0.003) * Math.sin(a), z];
      });
      pipe(cone, M.gap, pts, 0.021, true, 8);
      pipe(
        cone,
        M.steel,
        pts.slice(0, 5).map((v) => add(v, [0.014 * Math.cos(a), 0.014 * Math.sin(a), 0])),
        0.011,
        true,
      );
      ball(cone, M.iron, pts[4], 0.037, 0.033, 0.045, 12);
      ball(
        cone,
        M.stop,
        add(pts[4], [0.026 * Math.cos(a), 0.026 * Math.sin(a), 0]),
        0.014,
        0.014,
        0.016,
        10,
      );
      pipe(
        cone,
        M.gap,
        pts.slice(1, 4).map((v) => add(v, [-0.052 * Math.sin(a), 0.052 * Math.cos(a), 0.02])),
        0.007,
      );
    }
    // Exposed inner neck visible when the forward fairing separates.
    cyl(g, M.iron, [0, 0, -1.282], 0.101, 0.226, Z);
    for (let j = 0; j < 5; j++) hoop(g, M.black, [0, 0, -1.27 - j * 0.031], 0.106, 0.009, Z, 40);
    spun(
      g,
      M.blue,
      [0, 0, 0],
      [
        [-2.035, 0.266],
        [-2.007, 0.277],
        [-1.49, 0.283],
        [-1.398, 0.279],
        [-1.347, 0.268],
        [-1.327, 0.24],
        [-1.331, 0.224],
        [-1.41, 0.221],
      ],
      Z,
      56,
    );
    spun(
      g,
      M.void,
      [0, 0, 0],
      [
        [-1.408, 0.088],
        [-1.411, 0.223],
        [-1.329, 0.227],
      ],
      Z,
      48,
    );
    hoop(g, M.mid, [0, 0, -1.334], 0.252, 0.015, Z);
    hoop(g, M.iron, [0, 0, -1.428], 0.279, 0.01, Z);
    hoop(g, M.navy, [0, 0, -1.465], 0.28, 0.006, Z);
    for (let j = 0; j < 12; j++) {
      const a = (tau / 12) * j;
      box(g, M.iron, [0.172 * Math.cos(a), 0.172 * Math.sin(a), -1.389], [0.098, 0.01, 0.045], 0.003, [
        0.27,
        0,
        a,
      ]);
      if (j % 3 === 1) {
        let b = a + 0.149;
        box(g, M.navy, [0.28 * Math.cos(b), 0.28 * Math.sin(b), -1.694], [0.009, 0.043, 0.302], 0.004, [
          0,
          0,
          b,
        ]);
        box(
          g,
          M.iron,
          [0.286 * Math.cos(b), 0.286 * Math.sin(b), -1.694],
          [0.009, 0.015, 0.236],
          0.003,
          [0, 0, b],
        );
        box(
          g,
          M.steel,
          [0.283 * Math.cos(b), 0.283 * Math.sin(b), -1.397],
          [0.009, 0.108, 0.038],
          0.004,
          [0, 0, b],
        );
      }
    }
    D(
      g,
      'jet',
      null,
      0.19,
      0.066,
      X,
      Y,
      (u, v) => {
        let a = 0.32 + v / 0.284;
        return [0.285 * Math.cos(a), 0.285 * Math.sin(a), -1.644 - s * u];
      },
      8,
      6,
    );
    D(
      g,
      'note',
      null,
      0.243,
      0.043,
      X,
      Y,
      (u, v) => {
        let a = 1.54 - (s * u) / 0.284;
        return [0.285 * Math.cos(a), 0.285 * Math.sin(a), -1.936 - v];
      },
      14,
      3,
    );
    cyl(g, M.gap, [0, 0, -2.078], 0.257, 0.179, Z, 48);
    for (let z of [-2.055, -2.101]) hoop(g, M.chrome, [0, 0, z], 0.258, 0.013);
    for (let j = 0; j < 12; j++) {
      let a = (tau * j) / 12;
      box(g, M.iron, [0.271 * Math.cos(a), 0.271 * Math.sin(a), -2.087], [0.027, 0.05, 0.099], 0.008, [
        0,
        0,
        a,
      ]);
      bore(g, M, [0.287 * Math.cos(a), 0.287 * Math.sin(a), -2.087], 0.011, [
        Math.cos(a),
        Math.sin(a),
        0,
      ]);
    }
    cyl(g, M.iron, [0, 0, -2.196], 0.243, 0.198, Z, 48);
    for (let i = 0; i < 4; i++) hoop(g, M.steel, [0, 0, -2.159 - 0.03 * i], 0.244, 0.007);
    const tail = group(g, 'Nozzle_' + tag);
    rig.nozzles.push(tail);
    spun(
      tail,
      M.red,
      [0, 0, 0],
      [
        [-2.447, 0.288],
        [-2.423, 0.307],
        [-2.375, 0.309],
        [-2.178, 0.317],
        [-2.143, 0.311],
        [-2.135, 0.283],
        [-2.151, 0.261],
        [-2.243, 0.254],
      ],
      Z,
      56,
    );
    hoop(tail, M.red, [0, 0, -2.418], 0.295, 0.014);
    hoop(tail, M.black, [0, 0, -2.147], 0.265, 0.012);
    D(
      tail,
      'warnW',
      null,
      0.105,
      0.084,
      X,
      Y,
      (u, v) => {
        let a = 1.48 - (s * u) / 0.313;
        return [0.317 * Math.cos(a), 0.317 * Math.sin(a), -2.289 - v];
      },
      9,
      4,
    );
    D(
      tail,
      'pointer',
      null,
      0.11,
      0.053,
      X,
      Y,
      (u, v) => {
        let a = 0.19 + v / 0.317;
        return [0.318 * Math.cos(a), 0.318 * Math.sin(a), -2.266 - s * u];
      },
      6,
      4,
    );
    // Nozzle petals, throat, stators and central spinner.
    spun(
      tail,
      M.chrome,
      [0, 0, 0],
      [
        [-2.689, 0.229],
        [-2.664, 0.254],
        [-2.604, 0.264],
        [-2.412, 0.279],
        [-2.338, 0.275],
      ],
      Z,
      56,
    );
    spun(
      tail,
      M.iron,
      [0, 0, 0],
      [
        [-2.414, 0.117],
        [-2.488, 0.17],
        [-2.639, 0.198],
        [-2.691, 0.224],
      ],
      Z,
      56,
    );
    hoop(tail, M.iron, [0, 0, -2.684], 0.231, 0.016);
    hoop(tail, M.red, [0, 0, -2.661], 0.248, 0.018);
    hoop(tail, M.steel, [0, 0, -2.684], 0.217, 0.005, Z, 48);
    for (let j = 0; j < 3; j++) {
      const a = 0.08 + (j * tau) / 3;
      box(
        tail,
        M.iron,
        [0.252 * Math.cos(a), 0.252 * Math.sin(a), -2.651],
        [0.025, 0.026, 0.069],
        0.006,
        [0, 0, a],
      );
      bore(tail, M, [0.24 * Math.cos(a), 0.24 * Math.sin(a), -2.686], 0.008, [0, 0, -1]);
    }
    for (let j = 0; j < 16; j++) {
      let a = (tau * j) / 16,
        k = Math.cos(a),
        l = Math.sin(a);
      pipe(
        tail,
        M.iron,
        [
          [0.252 * k, 0.252 * l, -2.66],
          [0.28 * k, 0.28 * l, -2.437],
        ],
        0.003,
      );
      box(tail, M.steel, [0.17 * k, 0.17 * l, -2.535], [0.029, 0.012, 0.157], 0.001, [0, 0.184, a]);
      const q = group(tail, 'Stator');
      q.rotation.z = a;
      box(q, M.iron, [0.115, 0, -2.519], [0.113, 0.022, 0.052], 0.003, [0.65, 0, 0.346]);
      if (j % 4 === 0) {
        const p = group(tail, 'Actuator');
        p.rotation.z = a + 0.31;
        box(p, M.red, [0.307, 0, -2.299], [0.028, 0.028, 0.221], 0.009);
        box(p, M.iron, [0.316, 0, -2.19], [0.012, 0.042, 0.048], 0.003);
        box(p, M.chrome, [0.313, 0, -2.145], [0.019, 0.017, 0.037], 0.004);
      }
    }
    for (let k of [-1, 1]) {
      let fin = group(tail, 'Nozzle_fin');
      fin.rotation.z = 3.14159 + k * 0.549;
      side(
        fin,
        M.red,
        [
          [-2.701, 0.235],
          [-2.697, 0.265],
          [-2.65, 0.278],
          [-2.429, 0.308],
          [-2.381, 0.306],
          [-2.438, 0.27],
          [-2.664, 0.229],
        ],
        -0.035,
        0.07,
        0.008,
      );
    }
    cyl(tail, M.void, [0, 0, -2.486], 0.186, 0.019, Z);
    hoop(tail, M.jet, [0, 0, -2.581], 0.164, 0.012);
    hoop(tail, M.jet, [0, 0, -2.619], 0.182, 0.006);
    cyl(tail, M.jet, [0, 0, -2.518], 0.131, 0.018, Z);
    cyl(tail, M.iron, [0, 0, -2.557], 0.045, 0.089, Z, 32, 0.078);
    hoop(tail, M.chrome, [0, 0, -2.583], 0.048, 0.004);
    ball(tail, M.gap, [0, 0, -2.599], 0.046, 0.025, 0.045, 20);
  });
}
function rearAero(root, M, D) {
  twin(root, 'Tailplane', (g, s) => {
    // Bridge between nacelle and endplates.
    const hh = (x, z) => 1.073 + 0.063 * (x - 0.778) - 0.151 * (z + 1.503);
    const bridge = [
      [0.622, -1.56],
      [0.827, -1.487],
      [1.284, -1.398],
      [1.564, -1.36],
      [1.707, -1.581],
      [1.671, -2.062],
      [1.285, -2.14],
      [0.795, -2.086],
      [0.67, -1.982],
    ];
    slab(g, M.white, bridge, (x, z) => hh(x, z) - 0.076, 0.063, 0.012);
    slab(
      g,
      M.silver,
      [
        [0.751, -1.868],
        [1.44, -1.922],
        [1.401, -2.104],
        [0.781, -2.073],
      ],
      hh,
      0.009,
      0.004,
    );
    D(
      g,
      'team',
      [1.066, hh(1.066, -1.657) + 0.006, -1.657],
      0.449,
      0.071,
      mul([1, 0.063, 0], s),
      [0, 0.151, -1],
    );
    for (let x of [0.87, 1.071, 1.268]) {
      bore(g, M, [x, hh(x, -1.979) + 0.019, -1.979], 0.008);
      box(
        g,
        M.iron,
        [x, hh(x, -2.038) + 0.018, -2.038],
        [0.007, 0.01, 0.069],
        0.002,
        [0.151, 0, 0.063],
      );
    }
    rod(g, M.steel, [0.809, 0.569, -1.744], [1.524, 1.081, -1.738], 0.039);
    rod(g, M.iron, [0.808, 0.651, -2.111], [1.544, 1.096, -1.822], 0.033);
    const end = [
      [-2.762, 1.575],
      [-2.741, 1.638],
      [-2.527, 1.673],
      [-2.48, 1.924],
      [-2.164, 1.867],
      [-2.001, 1.612],
      [-1.79, 1.475],
      [-1.628, 1.421],
      [-1.451, 1.119],
      [-1.788, 1.124],
      [-1.921, 1.088],
      [-2.096, 1.047],
      [-2.208, 0.542],
      [-2.31, 0.602],
      [-2.437, 0.875],
      [-2.656, 1.013],
    ];
    side(g, M.blue, end, 1.827, 0.043, 0.009);
    side(
      g,
      M.mid,
      [
        [-2.735, 1.532],
        [-2.493, 1.404],
        [-2.419, 0.891],
        [-2.643, 1.029],
      ],
      1.873,
      0.012,
      0.004,
    );
    side(
      g,
      M.blue,
      [
        [-2.102, 1.044],
        [-2.21, 0.569],
        [-2.288, 0.637],
        [-2.34, 1.026],
        [-2.274, 1.106],
        [-2.029, 1.106],
      ],
      1.878,
      0.015,
      0.004,
    );
    side(
      g,
      M.blue,
      [
        [-2.488, 1.698],
        [-2.455, 1.907],
        [-2.193, 1.851],
        [-2.331, 1.83],
        [-2.344, 1.699],
      ],
      1.873,
      0.009,
      0.003,
    );
    side(
      g,
      M.blue,
      [
        [-1.91, 1.493],
        [-1.704, 1.419],
        [-1.51, 1.133],
        [-1.806, 1.151],
        [-1.886, 1.183],
      ],
      1.877,
      0.021,
      0.004,
    );
    const on = (z, y) => [1.881, y, z];
    D(g, '30', on(-2.175, 1.371), 0.238, 0.237, mul(Z, -s), Y);
    D(g, 'wing', on(-2.16, 1.203), 0.419, 0.082, mul(Z, -s), Y);
    D(g, 'sugo', on(-2.255, 1.625), 0.178, 0.065, mul(Z, -s), Y);
    for (let z of [-2.469, -1.926]) {
      pipe(g, M.navy, [on(z, 1.111), on(z, 1.596)], 0.004);
      for (let j = 0; j < 3; j++)
        box(g, M.navy, on(z + 0.022, 1.16 + j * 0.116), [0.006, 0.007, 0.042], 0.001);
    }
    for (let [z, y] of [
      [-2.717, 1.575],
      [-2.431, 1.605],
      [-2.421, 1.13],
      [-2.331, 0.921],
      [-1.956, 1.41],
    ])
      bore(g, M, on(z, y), 0.006, X);
    // Inboard vertical fence and a split, slotted wing box.
    const inner = [
      [-2.517, 1.324],
      [-2.446, 1.523],
      [-2.303, 1.621],
      [-2.191, 1.441],
      [-2.061, 1.37],
      [-1.987, 1.317],
      [-1.432, 1.259],
      [-1.313, 1.059],
      [-1.692, 1.074],
      [-1.956, 1.129],
      [-2.222, 1.201],
    ];
    side(g, M.blue, inner, 1.34, 0.034, 0.007);
    const wprof = [
      [-2.577, 1.365],
      [-2.483, 1.413],
      [-2.247, 1.324],
      [-2.09, 1.259],
      [-1.864, 1.203],
      [-1.418, 1.156],
      [-1.349, 1.115],
      [-1.391, 1.078],
      [-1.838, 1.107],
      [-2.133, 1.167],
      [-2.386, 1.27],
    ];
    side(g, M.blue, wprof, 1.387, 0.444, 0.009);
    side(
      g,
      M.navy,
      [
        [-2.464, 1.238],
        [-2.407, 1.269],
        [-2.155, 1.203],
        [-2.191, 1.161],
      ],
      1.385,
      0.438,
      0.004,
    );
    box(g, M.blue, [1.604, 1.461, -2.448], [0.451, 0.041, 0.261], 0.009, [0.341, 0, 0]);
    D(g, 'note', [1.596, 1.493, -2.46], 0.313, 0.062, mul(X, s), [0, 0.352, -1]);
    for (let k = 0; k < 3; k++) {
      box(
        g,
        M.iron,
        [1.619, 1.218 + k * 0.071, -2.391 - k * 0.061],
        [0.421, 0.021, 0.124],
        0.005,
        [0.34, 0, 0],
      );
    }
    for (let x of [1.421, 1.763]) {
      side(
        g,
        M.mid,
        [
          [-2.492, 1.364],
          [-2.428, 1.475],
          [-2.339, 1.442],
          [-2.309, 1.293],
        ],
        x,
        0.023,
        0.003,
      );
      cyl(g, M.chrome, [x + 0.016, 1.402, -2.406], 0.019, 0.043, X, 12);
    }
    // Endplate panel splits and ribs on the inside face.
    side(
      g,
      M.mid,
      [
        [-2.207, 0.608],
        [-2.254, 0.686],
        [-2.397, 1.041],
        [-2.187, 1.099],
      ],
      1.813,
      0.019,
      0.003,
    );
    for (let j = 0; j < 3; j++) {
      let z = -2.28 + j * 0.31;
      pipe(
        g,
        M.navy,
        [
          [1.82, 1.219, z],
          [1.821, 1.33, z + 0.063],
          [1.82, 1.51, z + 0.04],
        ],
        0.004,
      );
    }
    for (let z of [-2.386, -2.071]) bore(g, M, [1.821, 1.554, z], 0.008, [-1, 0, 0]);
    // Narrow intake at the leading edge, defined by upper, lower and side lips.
    box(g, M.void, [1.601, 1.155, -1.479], [0.399, 0.16, 0.205], 0.028, [0.104, 0, 0]);
    side(
      g,
      M.blue,
      [
        [-2.172, 1.351],
        [-1.943, 1.33],
        [-1.497, 1.305],
        [-1.338, 1.245],
        [-1.316, 1.212],
        [-1.426, 1.207],
        [-1.843, 1.232],
        [-2.15, 1.308],
      ],
      1.387,
      0.428,
      0.009,
    );
    for (let x of [1.35, 1.72]) {
      side(
        g,
        M.blue,
        [
          [-1.991, 1.293],
          [-1.783, 1.343],
          [-1.456, 1.312],
          [-1.315, 1.23],
          [-1.301, 1.072],
          [-1.609, 1.088],
          [-1.889, 1.13],
        ],
        x,
        0.106,
        0.008,
      );
    }
    box(g, M.mid, [1.586, 1.061, -1.379], [0.487, 0.041, 0.14], 0.008, [0.082, 0, 0]);
    D(g, 'edge', [1.609, 1.33, -1.742], 0.1, 0.117, X, [0, 0.058, -1]);
    for (let x of [1.405, 1.779]) bore(g, M, [x, 1.347, -1.807], 0.009);
  });
}
// Merge static components by material while retaining usable transformation nodes.
function compact(root, moving) {
  let parts = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    let parent = o.parent;
    while (parent !== root && !moving.has(parent)) parent = parent.parent;
    if (!parts.has(parent)) parts.set(parent, new Map());
    const sub = parts.get(parent);
    if (!sub.has(o.material)) sub.set(o.material, []);
    const m = parent.matrixWorld.clone().invert().multiply(o.matrixWorld);
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(m);
    if (m.determinant() < 0) reverse(geo);
    sub.get(o.material).push(geo);
  });
  const keep = new Set([root]);
  for (const n of moving) {
    let p = n;
    while (p) {
      keep.add(p);
      p = p.parent;
    }
  }
  for (let p of keep) for (let c of [...p.children]) if (!keep.has(c)) p.remove(c);
  for (const [p, mp] of parts)
    for (const [m, gs] of mp) {
      const geo = prepareGeometry(mergeGeometries(gs), m);
      const o = mesh(p, m, geo);
      o.name = p.name + ' / ' + m.name;
    }
  root.updateMatrixWorld(true);
}
export function createAsurada({ merge = true } = {}) {
  const M = palette(),
    D = livery();
  for (let [m, q] of [
    [M.glass, 0.69],
    [M.blueglass, 0.72],
    [M.lens, 0.36],
  ]) {
    m.transparent = true;
    m.opacity = q;
    m.depthWrite = false;
    m.forceSinglePass = true;
  }
  const root = group(null, 'Super_Asurada_01');
  const rig = { wheels: [], steering: [], cones: [], nozzles: [], pods: [] };
  undertray(root, M, D);
  runningGear(root, M, D, rig);
  frontModule(root, M, D);
  outriggers(root, M, D, rig);
  cockpit(root, M, D);
  sidepods(root, M, D);
  powerplant(root, M, D, rig);
  rearAero(root, M, D);
  if (merge)
    compact(
      root,
      new Set([
        ...rig.wheels.map((w) => w.group),
        ...rig.steering.map((w) => w.group),
        ...rig.cones,
        ...rig.nozzles,
        ...rig.pods,
      ]),
    );
  function animate({ distance = 0, steer = 0, extension = 0, headlights = false, aero = 0 } = {}) {
    let b = T.MathUtils.clamp(extension, 0, 1);
    for (const w of rig.wheels) w.group.rotation.x = distance / w.radius - 0.41;
    for (const w of rig.steering)
      w.group.rotation.y = w.sign * w.ratio * T.MathUtils.clamp(steer, -0.37, 0.37);
    for (const p of rig.pods) p.rotation.x = -0.333 * T.MathUtils.clamp(aero, 0, 1);
    for (const p of rig.cones) p.position.z = 0.115 * Math.max(b, aero);
    for (const p of rig.nozzles) p.position.z = -0.103 * b;
    M.jet.emissiveIntensity = 3.5 * b;
    M.led.emissiveIntensity = headlights ? 3.5 : 0.36;
    M.amber.emissiveIntensity = headlights ? 0.93 : 0.12;
    M.lens.emissive.setHex(0xffbf12);
    M.lens.emissiveIntensity = headlights ? 0.92 : 0.032;
  }
  animate();
  return { model: root, rig, materials: M, animate };
}
