import * as T from 'three';
// Remove zero area cap triangles. Refine only the wide faces for soft per-vertex shading.
export function prepareGeometry(geo, m) {
  const { position: P, normal: N, uv: U } = geo.attributes;
  let pos = [],
    norm = [],
    uv = [];
  const push = (x, y, z, a, b, c, u, v) => {
    const l = Math.hypot(a, b, c);
    pos.push(x, y, z);
    if (l < 1e-8) norm.push(0, 1, 0);
    else norm.push(a / l, b / l, c / l);
    uv.push(u, v);
  };
  function src(i) {
    return [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i)];
  }
  const ds = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  function split(a, b, c, depth) {
    const ab = ds(a, b),
      bc = ds(b, c),
      ca = ds(c, a);
    if (!depth) {
      let f = (a, b, c, i, j) => (a[i] - b[i]) * (a[j] - c[j]) - (a[j] - b[j]) * (a[i] - c[i]);
      let a2 = f(a, b, c, 0, 1) ** 2 + f(a, b, c, 1, 2) ** 2 + f(a, b, c, 2, 0) ** 2;
      if (a2 < 1e-18) return;
      if (a2 < 0.000018 || Math.min(ab, bc, ca) < 0.00024 || m.map || m.transparent) depth = 10;
    }
    const large = Math.max(ab, bc, ca);
    if (large > 0.147 * 0.147 && depth < 4) {
      if (bc === large) [a, b, c] = [b, c, a];
      else if (ca === large) [a, b, c] = [c, a, b];
      let mid = a.map((v, i) => (v + b[i]) * 0.5);
      split(a, mid, c, depth + 1);
      split(mid, b, c, depth + 1);
    } else {
      push(...a);
      push(...b);
      push(...c);
    }
  }
  for (let i = 0; i < P.count; i += 3) split(src(i), src(i + 1), src(i + 2), 0);
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return out;
}
