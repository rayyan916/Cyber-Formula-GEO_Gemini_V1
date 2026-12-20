// Software renderer for devices without WebGL 2. Supports all 8 cars & 3 tracks.
import { gapAlong } from './race.js';
import sky from './sky.webp';
import facade from './facade.webp';
import frameTable from './frames.js';

const img = (src) => {
  let a = new Image();
  a.src = src;
  return a;
};
const customThumbs = {};
export function registerThumb(model, dataUrl) {
  if (!dataUrl) return;
  customThumbs[model] = img(dataUrl);
}
export const photo = (model, az = 45) =>
  frameTable['c' + model + '_' + (((Math.round(az / 22.5) % 16) + 16) % 16)] ||
  frameTable['c0_2'];
const loaded = {};
function frame(id) {
  return loaded[id] ?? (loaded[id] = img(frameTable[id] || frameTable['r0_1']));
}
export function software(canvas) {
  const c = canvas.getContext('2d'),
    bg = img(sky),
    tex = img(facade);
  let scale = 1.32,
    showVersion = 0;
  function size() {
    const w = Math.ceil(canvas.clientWidth * scale),
      h = Math.ceil(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return [w, h];
  }
  function show(id, state) {
    const ver = ++showVersion,
      [w, h] = size(),
      idx = ((Math.round(state.az / 22.5) % 16) + 16) % 16,
      pic = customThumbs[id] || frame('c' + id + '_' + idx);
    const back = c.createRadialGradient(w * 0.5, h * 0.6, 0, w * 0.5, h * 0.5, w * 0.63);
    back.addColorStop(0, '#394767');
    back.addColorStop(1, '#060e1e');
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    if (!pic.complete) {
      pic.onload = () => {
        if (ver === showVersion) show(id, state);
      };
      return;
    }
    const a = Math.min((w * 0.86) / pic.width, (h * 0.85) / pic.height) * state.zoom;
    c.drawImage(
      pic,
      (w - a * pic.width) * 0.5,
      (h - a * pic.height) * 0.46,
      pic.width * a,
      pic.height * a,
    );
  }
  function draw(r) {
    showVersion++;
    const tr = r.track;
    let [w, h] = size(),
      d = r.player,
      base = tr.point(d.s - 8, d.x),
      skyline = h * 0.354,
      f = Math.min(h * 1.08, w * 0.78) * (1 - 0.108 * d.ext);
    c.fillStyle = tr.id === 'tokyo' ? '#071326' : tr.id === 'hakone' ? '#8ab4cf' : '#1a2942';
    c.fillRect(0, 0, w, h);
    const az = (Math.atan2(base.fx, base.fz) / Math.PI) * 0.5;
    if (bg.complete && tr.id === 'hk') {
      let tw = Math.max(w, h * 2.4),
        tx = az * tw;
      c.drawImage(bg, tx, skyline - h * 0.761, tw, h * 0.86);
      c.drawImage(bg, tx - tw, skyline - h * 0.761, tw, h * 0.86);
      c.drawImage(bg, tx + tw, skyline - h * 0.761, tw, h * 0.86);
    }
    c.fillStyle = tr.id === 'tokyo' ? '#131d2d' : tr.id === 'hakone' ? '#2c4234' : '#384353';
    c.fillRect(0, skyline, w, h);
    const first = Math.floor(d.s / 5) * 5;
    function proj(s, x = 0) {
      const p = tr.point(s, x),
        dx = p.x - base.x,
        dz = p.z - base.z,
        k = f / Math.max(1, s - d.s + 8);
      return [w / 2 + (-base.fz * dx + base.fx * dz) * k, skyline + (3.52 + base.y - p.y) * k, k];
    }
    function quad(col, ...v) {
      c.fillStyle = col;
      c.beginPath();
      for (let [x, y] of v) c.lineTo(x, y);
      c.fill();
    }
    let other = r.all
      .filter((o) => o !== d && o.end == null)
      .map((o) => [gapAlong(d.s, o.s, tr), o])
      .filter((a) => a[0] > -2 && a[0] < 380)
      .sort((a, b) => b[0] - a[0]);
    function car(a) {
      const [x, y, k] = proj(d === a ? d.s : d.s + gapAlong(d.s, a.s, tr), a.x),
        p = frame('r' + a.model + '_' + (a.yaw > 0.065 ? 2 : a.yaw < -0.065 ? 0 : 1)),
        W = k * 4.35;
      if (!p.complete || !p.width) return;
      let H = (W * p.height) / p.width;
      c.fillStyle = '#06102b9c';
      c.beginPath();
      c.ellipse(x, y + H * 0.13, W * 0.52, H * 0.23, 0, 0, Math.PI * 2);
      c.fill();
      c.drawImage(p, x - W / 2, y - H * 0.74, W, H);
      if (a.boost > 0 || a.spiral > 0)
        for (let u of [-1, 1]) {
          let cx = x + u * 0.143 * W,
            cy = y - H * 0.094,
            rad = W * (a.spiral > 0 ? 0.19 : 0.138);
          let g = c.createRadialGradient(cx, cy, 1, cx, cy, rad);
          g.addColorStop(0, 'white');
          g.addColorStop(0.3, a.spiral > 0 ? '#e066ff' : '#59efff');
          g.addColorStop(1, a.spiral > 0 ? '#6622ff00' : '#33aeff00');
          c.fillStyle = g;
          c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
    }
    for (let j = 73; j >= -1; j--) {
      const s = first + j * 5;
      if (tr.mode === 'stage' && (s < 0 || s > tr.L)) continue;
      const [x, y, k] = proj(s),
        [X, Y, K] = proj(s + 5),
        idx = Math.floor(tr.wrap(s) / 5 + 0.5),
        R = tr.point(s).w || 9.8;
      if (y < 0 || Y > h * 2) continue;
      quad(
        idx % 2 ? '#4f5868' : '#525a6b',
        [x - k * R, y],
        [x + k * R, y],
        [X + K * R, Y],
        [X - K * R, Y],
      );
      if (idx % 2 === 0)
        for (let l of [-R * 0.5, 0, R * 0.5])
          quad(
            tr.id === 'hakone' && l === 0 ? '#f59e0b' : '#c6ced6',
            [x + k * l, y],
            [x + k * (l + 0.11), y],
            [X + K * (l + 0.11), Y],
            [X + K * l, Y],
          );
      for (let sign of [-1, 1]) {
        let p = x + k * R * sign,
          q = X + K * R * sign;
        if (
          tr.id !== 'hakone' &&
          tex.complete &&
          idx % 4 === 0 &&
          !(tr.id === 'hk' && tr.wrap(s) > 3900 && tr.wrap(s) < 6980 && sign < 0)
        ) {
          const width = k * 16,
            height = k * (21 + ((idx * 73) % 35)),
            sw = tex.width / 4,
            sh = tex.height / 2;
          c.drawImage(
            tex,
            ((idx / 4) % 4) * sw,
            idx % 12 === 0 ? 0 : sh,
            sw,
            sh,
            p + sign * 3 * k - (sign > 0 ? 0 : width),
            y - height,
            width,
            height,
          );
        }
        quad(
          idx % 3 ? '#0a2748' : tr.id === 'tokyo' ? '#00b4ff' : '#ff6234',
          [p, y],
          [q, Y],
          [q, Y - K * 1.24],
          [p, y - k * 1.24],
        );
        quad('#ced9df', [p, y], [p - 0.21 * sign * k, y], [q - 0.21 * sign * K, Y], [q, Y]);
      }
      for (let [gap, o] of other) if (gap + d.s >= s && gap + d.s < s + 5) car(o);
    }
    car(d);
  }
  return {
    init: async () => {},
    show,
    prepare: async (r) => {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) frame('r' + i + '_' + j);
      draw(r);
    },
    draw,
    qualityScale: (x) => (scale = x),
    get scale() {
      return scale;
    },
  };
}
