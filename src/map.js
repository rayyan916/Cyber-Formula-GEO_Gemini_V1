import { hk, L, point, street, wrap } from './race.js';
const route = hk.center;
const start = point(0),
  tau = Math.PI * 2;
let pinned = null;
export function course(canvas) {
  const d = Math.min(devicePixelRatio || 1, 2.2),
    W = (canvas.width = Math.round(canvas.clientWidth * d)),
    H = (canvas.height = Math.round(canvas.clientHeight * d));
  if (!W || !H) return;
  const c = canvas.getContext('2d'),
    scale = Math.min(W / 3920, H / 1980),
    X = (x) => W * 0.5 + (x - 1763) * scale,
    Y = (z) => H * 0.528 + (z + 157) * scale;
  c.fillStyle = '#071a32';
  c.fillRect(0, 0, W, H);
  const pin = document.getElementById('pin'),
    link = document.getElementById('streetLink');
  function mark(s) {
    const p = point(s),
      lat = (22.28 - p.z / 110742).toFixed(6),
      lon = (114.16 + p.x / 103053).toFixed(6);
    pin.hidden = false;
    pin.style.left = (100 * X(p.x)) / W + '%';
    pin.style.top = (100 * Y(p.z)) / H + '%';
    link.textContent = street(s)[1] + '街景 ↗';
    link.href =
      'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' +
      lat +
      '%2C' +
      lon +
      '&heading=' +
      Math.round((360 + (Math.atan2(p.fx, -p.fz) * 180) / Math.PI) % 360) +
      '&pitch=3&fov=86';
  }
  if (pinned != null) mark(pinned);
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect(),
      x = ((e.clientX - rect.left) * W) / rect.width,
      y = ((e.clientY - rect.top) * H) / rect.height;
    let min = Infinity;
    for (let s = 0; s < L; s += 4) {
      const p = point(s),
        q = (X(p.x) - x) ** 2 + (Y(p.z) - y) ** 2;
      if (q < min) {
        min = q;
        pinned = s;
      }
    }
    mark(pinned);
  };
  const blue = '#12283c';
  c.fillStyle = blue;
  c.fillRect(0, Y(-288), W, H);
  for (let r of hk.coast) {
    const z0 = r[0][1];
    if (z0 < -1350 || z0 > 0 || r.length < 2) continue;
    c.beginPath();
    c.moveTo(X(r[0][0]), H);
    for (let p of r) c.lineTo(X(p[0]), Y(p[1]));
    c.lineTo(X(r.at(-1)[0]), H);
    c.fill();
  }
  function plot(arr, s = 0) {
    c.beginPath();
    for (let j = s; j < arr.length; j += 2) c.lineTo(X(arr[j]), Y(arr[j + 1]));
  }
  c.fillStyle = '#163c41';
  for (let r of hk.parks) {
    plot(r);
    c.fill();
  }
  c.fillStyle = '#203a51';
  for (let b of hk.buildings) {
    plot(b, 1);
    c.fill();
  }
  c.strokeStyle = '#324d64';
  c.lineWidth = Math.max(0.56, 6 * scale);
  for (let a of hk.roads) {
    plot(a);
    c.stroke();
  }
  c.strokeStyle = '#7997aa0d';
  c.lineWidth = 1;
  for (let i = 0; i < W + H; i += W / 24) {
    c.beginPath();
    c.moveTo(0, i);
    c.lineTo(W, i);
    c.moveTo(i, 0);
    c.lineTo(i, H);
    c.stroke();
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let p of route) c.lineTo(X(p[0]), Y(p[1]));
  c.closePath();
  const sw = W / 151;
  for (let [col, r] of [
    ['#041327', 2.35],
    ['#ff7437', 1.3],
    ['#ffb454', 0.42],
  ]) {
    c.lineWidth = r * sw;
    c.strokeStyle = col;
    c.stroke();
  }
  for (let s of [490, 1480, 2600, 3690, 4690, 6030, 6670]) {
    const p = point(s);
    c.save();
    c.translate(X(p.x), Y(p.z));
    c.rotate(Math.atan2(p.fz, p.fx));
    c.scale(sw, sw);
    c.beginPath();
    c.moveTo(1.7, 0);
    c.lineTo(-1.2, -1.5);
    c.lineTo(-0.65, 0);
    c.lineTo(-1.2, 1.5);
    c.closePath();
    c.fillStyle = 'white';
    c.strokeStyle = '#c74617';
    c.lineWidth = 0.4;
    c.stroke();
    c.fill();
    c.restore();
  }
  function label(name, x, y, col = '#eef7ff', size = 0.031) {
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = 'bold ' + Math.floor(W * size) + 'px Han,sans-serif';
    c.strokeStyle = '#071423';
    c.lineWidth = W / 125;
    c.strokeText(name, X(x), Y(y));
    c.fillStyle = col;
    c.fillText(name, X(x), Y(y));
  }
  label('金鐘', 475, 354);
  label('灣仔', 1547, 467);
  label('銅鑼灣', 2514, 201);
  label('會展', 1390, -464, '#a9cddd', 0.027);
  label('維多利亞港', 2104, -730, '#759abb', 0.029);
  label('天后', 3350, -774, 'white', 0.032);
  const ax = X(start.x),
    ay = Y(start.z);
  c.beginPath();
  c.arc(ax, ay, sw * 1.47, 0, tau);
  c.fillStyle = '#fff';
  c.fill();
  c.lineWidth = sw * 0.5;
  c.strokeStyle = '#ff5e22';
  c.stroke();
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      c.fillStyle = (i + j) % 2 ? '#fff' : '#0b1a2b';
      c.fillRect(ax + (i - 2) * sw * 0.45, ay + (j - 2) * sw * 0.45, sw * 0.45, sw * 0.45);
    }
}
export function miniMap(canvas, race) {
  const c = canvas.getContext('2d'),
    X = (x) => x * 0.142 + 7,
    Y = (y) => y * 0.142 + 111;
  c.clearRect(0, 0, 520, 174);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let p of route) c.lineTo(X(p[0]), Y(p[1]));
  c.closePath();
  c.lineWidth = 12;
  c.strokeStyle = '#030b1e';
  c.stroke();
  c.lineWidth = 6;
  c.strokeStyle = '#b6ccde';
  c.stroke();
  c.fillStyle = '#fff';
  c.fillRect(X(start.x) - 14, Y(start.z) - 3, 30, 6);
  for (let d of race.all) {
    let p = point(d.s),
      me = d === race.player;
    c.beginPath();
    c.arc(X(p.x), Y(p.z), me ? 13 : 7.5, 0, tau);
    c.fillStyle = me ? '#ff6429' : '#5fe8ff';
    c.fill();
    c.lineWidth = me ? 4 : 3;
    c.strokeStyle = me ? '#fff' : '#061735';
    c.stroke();
  }
}
