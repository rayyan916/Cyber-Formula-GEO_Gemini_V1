import * as T from 'three';
export const presets = [
  [43, 21, 11.6, 0], // Whole vehicle
  [20.5, 13.85, 5.85, -0.155], // Low nose perspective from the front reference
  [-73, 26.5, 18.6, 0.012], // Near side
  [151, 22.5, 10.85, 0], // Rear elevated
  [-90, 89.87, 43, 0],
];
export function silhouette(model) {
  const values = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < a.count; i += Math.ceil(a.count / 540)) {
      v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
      values.push(v.x, v.y - 0.71, v.z);
    }
  });
  return new Float32Array(values);
}
export function fitCamera(camera, hull, state, W, H, pad) {
  const az = (state.az * Math.PI) / 180,
    el = (state.el * Math.PI) / 180,
    d = state.d;
  const { zoom = 1, px = 0, py = 0, roll = 0 } = state;
  const { left, right, top, bottom } = pad;
  const ca = Math.cos(az),
    sa = Math.sin(az),
    ce = Math.cos(el),
    se = Math.sin(el);
  const cr = Math.cos(roll),
    sr = Math.sin(roll);
  let minX = 1e4,
    maxX = -1e4,
    minY = 1e4,
    maxY = -1e4;
  for (let i = 0; i < hull.length; i += 3) {
    const x = hull[i],
      y = hull[i + 1],
      z = hull[i + 2],
      depth = x * sa + z * ca;
    const scale = d / (d - depth * ce - y * se);
    const vx = (x * ca - z * sa) * scale,
      vy = (depth * se - y * ce) * scale;
    let a = vx * cr - vy * sr,
      b = vx * sr + vy * cr;
    if (a < minX) minX = a;
    if (a > maxX) maxX = a;
    if (b < minY) minY = b;
    if (b > maxY) maxY = b;
  }
  const width = W - left - right,
    height = H - top - bottom;
  const s = Math.min(width / (maxX - minX), height / (maxY - minY)) * 0.993 * zoom;
  const midX = (minX + maxX) * 0.5 * s + (right - left) * 0.5 - px * W;
  const midY = (minY + maxY) * 0.5 * s + (bottom - top) * 0.5 - py * H;
  camera.fov = (360 / Math.PI) * Math.atan(H / (2 * d * s));
  camera.position.set(d * sa * ce, d * se + 0.71, d * ca * ce);
  camera.lookAt(0, 0.71, 0);
  camera.rotateZ(roll);
  camera.near = 0.1;
  camera.far = 145;
  camera.setViewOffset(W, H, midX, midY, W, H);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
