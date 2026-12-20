import { getTrack } from './race.js';

const tau = Math.PI * 2;
const pinnedByTrack = {};

function getTrackBounds(tr) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  const pts = tr.id === 'hakone' ? tr.data.spine : tr.data.center;
  for (const p of pts) {
    const x = p[0];
    const z = tr.id === 'hakone' ? p[2] : p[1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (tr.id === 'hakone' && tr.data.lakeAshi) {
    for (const [lx, lz] of tr.data.lakeAshi) {
      if (lx < minX) minX = lx;
      if (lx > maxX) maxX = lx;
      if (lz < minZ) minZ = lz;
      if (lz > maxZ) maxZ = lz;
    }
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cx: (minX + maxX) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    spanX: Math.max(100, maxX - minX),
    spanZ: Math.max(100, maxZ - minZ),
  };
}

export function course(canvas, trackObj = getTrack()) {
  const tr = trackObj;
  const d = Math.min(devicePixelRatio || 1, 2.2),
    W = (canvas.width = Math.round(canvas.clientWidth * d)),
    H = (canvas.height = Math.round(canvas.clientHeight * d));
  if (!W || !H) return;
  const c = canvas.getContext('2d');

  let scale, X, Y;
  if (tr.id === 'hk') {
    scale = Math.min(W / 3920, H / 1980);
    X = (x) => W * 0.5 + (x - 1763) * scale;
    Y = (z) => H * 0.528 + (z + 157) * scale;
  } else {
    const b = getTrackBounds(tr);
    const padFactor = tr.id === 'hakone' ? 0.78 : 0.82;
    scale = Math.min((W * padFactor) / b.spanX, (H * padFactor) / b.spanZ);
    X = (x) => W * 0.5 + (x - b.cx) * scale;
    Y = (z) => H * 0.52 + (z - b.cz) * scale;
  }

  const pin = document.getElementById('pin'),
    link = document.getElementById('streetLink');

  function mark(s) {
    const p = tr.point(s);
    const { lat, lon } = tr.localToWgs(p.x, p.z);
    if (pin) {
      pin.hidden = false;
      pin.style.left = (100 * X(p.x)) / W + '%';
      pin.style.top = (100 * Y(p.z)) / H + '%';
    }
    if (link) {
      link.textContent = tr.street(s)[1] + '街景 ↗';
      link.href =
        'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' +
        lat.toFixed(6) +
        '%2C' +
        lon.toFixed(6) +
        '&heading=' +
        Math.round((360 + (Math.atan2(p.fx, -p.fz) * 180) / Math.PI) % 360) +
        '&pitch=3&fov=86';
    }
  }

  if (pinnedByTrack[tr.id] != null) {
    mark(pinnedByTrack[tr.id]);
  } else {
    if (pin) pin.hidden = true;
    if (link) {
      link.textContent = '輕按路線選街景';
      link.removeAttribute('href');
    }
  }

  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect(),
      x = ((e.clientX - rect.left) * W) / rect.width,
      y = ((e.clientY - rect.top) * H) / rect.height;
    let min = Infinity,
      bestS = 0;
    const step = Math.max(4, Math.floor(tr.L / 1800));
    for (let s = 0; s < tr.L; s += step) {
      const p = tr.point(s),
        q = (X(p.x) - x) ** 2 + (Y(p.z) - y) ** 2;
      if (q < min) {
        min = q;
        bestS = s;
      }
    }
    pinnedByTrack[tr.id] = bestS;
    mark(bestS);
  };

  function label(name, x, y, col = '#eef7ff', size = 0.028) {
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = 'bold ' + Math.max(11, Math.floor(W * size)) + 'px Han,sans-serif';
    c.strokeStyle = '#071423';
    c.lineWidth = Math.max(2, W / 135);
    c.strokeText(name, X(x), Y(y));
    c.fillStyle = col;
    c.fillText(name, X(x), Y(y));
  }

  function drawGrid() {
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
  }

  const sw = W / 151;

  if (tr.id === 'hk') {
    const hk = tr.data;
    c.fillStyle = '#071a32';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#12283c';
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
    const plot = (arr, s = 0) => {
      c.beginPath();
      for (let j = s; j < arr.length; j += 2) c.lineTo(X(arr[j]), Y(arr[j + 1]));
    };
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
    drawGrid();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    for (let p of hk.center) c.lineTo(X(p[0]), Y(p[1]));
    c.closePath();
    for (let [col, r] of [
      ['#041327', 2.35],
      ['#ff7437', 1.3],
      ['#ffb454', 0.42],
    ]) {
      c.lineWidth = r * sw;
      c.strokeStyle = col;
      c.stroke();
    }
    for (let s of [490, 1480, 2600, 3690, 4690, 6030, 6670]) drawArrow(c, tr, X, Y, s, sw, '#c74617');
    label('金鐘', 475, 354, '#eef7ff', 0.031);
    label('灣仔', 1547, 467, '#eef7ff', 0.031);
    label('銅鑼灣', 2514, 201, '#eef7ff', 0.031);
    label('會展', 1390, -464, '#a9cddd', 0.027);
    label('維多利亞港', 2104, -730, '#759abb', 0.029);
    label('天后', 3350, -774, 'white', 0.032);
  } else if (tr.id === 'tokyo') {
    const tk = tr.data;
    c.fillStyle = '#061529';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#11253a';
    c.strokeStyle = '#254a6b';
    c.lineWidth = Math.max(1, 2 * scale);
    for (const lm of tk.landmasses || []) {
      c.beginPath();
      lm.poly.forEach(([x, z], idx) => (idx ? c.lineTo(X(x), Y(z)) : c.moveTo(X(x), Y(z))));
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#143c3c';
    for (const r of tk.parks || []) {
      c.beginPath();
      for (let j = 0; j < r.length; j += 2) {
        if (j === 0) c.moveTo(X(r[j]), Y(r[j + 1]));
        else c.lineTo(X(r[j]), Y(r[j + 1]));
      }
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#1e3953';
    for (const row of tk.buildings || []) {
      c.beginPath();
      for (let j = 3; j < row.length; j += 2) {
        if (j === 3) c.moveTo(X(row[j]), Y(row[j + 1]));
        else c.lineTo(X(row[j]), Y(row[j + 1]));
      }
      c.closePath();
      c.fill();
    }
    c.strokeStyle = '#2d4b66';
    c.lineWidth = Math.max(0.8, 12 * scale);
    for (const a of tk.roads || []) {
      c.beginPath();
      for (let j = 0; j < a.length; j += 2) {
        if (j === 0) c.moveTo(X(a[j]), Y(a[j + 1]));
        else c.lineTo(X(a[j]), Y(a[j + 1]));
      }
      c.stroke();
    }
    drawGrid();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    tk.center.forEach((p, idx) => (idx ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
    c.closePath();
    for (const [col, r] of [
      ['#031022', 2.45],
      ['#00c2ff', 1.35],
      ['#ffb84d', 0.42],
    ]) {
      c.lineWidth = r * sw;
      c.strokeStyle = col;
      c.stroke();
    }
    for (let k = 1; k <= 8; k++) drawArrow(c, tr, X, Y, (tr.L * k) / 9, sw, '#0284c7');
    for (const lm of (tk.landmarks || []).slice(0, 8)) {
      if (typeof lm.x === 'number' && typeof lm.z === 'number' && Math.hypot(lm.x, lm.z) < 6000) {
        label(lm.name.split('（')[0], lm.x, lm.z, '#cdeeff', 0.023);
      }
    }
  } else {
    // Hakone Mountain Hillclimb
    const hk = tr.data;
    c.fillStyle = '#0c1c1c';
    c.fillRect(0, 0, W, H);
    drawGrid();
    if (hk.lakeAshi?.length) {
      c.beginPath();
      hk.lakeAshi.forEach(([lx, lz], i) => (i ? c.lineTo(X(lx), Y(lz)) : c.moveTo(X(lx), Y(lz))));
      c.closePath();
      c.fillStyle = 'rgba(38, 128, 178, 0.55)';
      c.fill();
      c.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      c.lineWidth = Math.max(1.5, sw * 0.25);
      c.stroke();
      label('蘆之湖 (723m)', -4850, 1750, '#bae6fd', 0.025);
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < hk.spine.length - 1; i++) {
      const a = hk.spine[i],
        b = hk.spine[i + 1];
      const t = Math.min(1, Math.max(0, (a[1] - 96) / (874 - 96)));
      const r = Math.round(52 + t * 200),
        g = Math.round(211 - t * 95),
        bl = Math.round(153 - t * 80);
      c.beginPath();
      c.moveTo(X(a[0]), Y(a[2]));
      c.lineTo(X(b[0]), Y(b[2]));
      c.strokeStyle = `rgb(${r},${g},${bl})`;
      c.lineWidth = sw * 1.15;
      c.stroke();
    }
    for (let k = 1; k <= 6; k++) drawArrow(c, tr, X, Y, (tr.L * k) / 7, sw, '#0f766e');
    for (const lm of hk.landmarks || []) {
      if (lm.id === 'mount_fuji') continue;
      if (typeof lm.x === 'number' && typeof lm.z === 'number') {
        label(lm.name.split('（')[0], lm.x, lm.z, '#e2f8f2', 0.021);
      }
    }
    // Finish marker at Lake Ashi
    const endP = tr.point(tr.L);
    drawCheckeredMarker(c, X(endP.x), Y(endP.z), sw * 1.25, '#38bdf8');
  }

  const start = tr.point(0);
  drawCheckeredMarker(c, X(start.x), Y(start.z), sw * 1.45, '#ff5e22');
}

function drawArrow(c, tr, X, Y, s, sw, strokeCol) {
  const p = tr.point(s);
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
  c.strokeStyle = strokeCol;
  c.lineWidth = 0.4;
  c.stroke();
  c.fill();
  c.restore();
}

function drawCheckeredMarker(c, ax, ay, radius, borderCol) {
  c.beginPath();
  c.arc(ax, ay, radius, 0, tau);
  c.fillStyle = '#fff';
  c.fill();
  c.lineWidth = radius * 0.34;
  c.strokeStyle = borderCol;
  c.stroke();
  const cell = radius * 0.3;
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      c.fillStyle = (i + j) % 2 ? '#fff' : '#0b1a2b';
      c.fillRect(ax + (i - 2) * cell, ay + (j - 2) * cell, cell, cell);
    }
}

export function miniMap(canvas, race) {
  const tr = race.track;
  const c = canvas.getContext('2d');
  const W = canvas.width,
    H = canvas.height;
  c.clearRect(0, 0, W, H);

  const b = getTrackBounds(tr);
  const scale = Math.min((W - 36) / b.spanX, (H - 30) / b.spanZ);
  const X = (x) => W * 0.5 + (x - b.cx) * scale;
  const Y = (z) => H * 0.5 + (z - b.cz) * scale;

  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  const pts = tr.id === 'hakone' ? tr.data.spine : tr.data.center;
  pts.forEach((p, idx) => {
    const px = X(p[0]),
      py = Y(tr.id === 'hakone' ? p[2] : p[1]);
    if (idx === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  if (tr.mode === 'circuit') c.closePath();
  c.lineWidth = 12;
  c.strokeStyle = '#030b1e';
  c.stroke();
  c.lineWidth = 6;
  c.strokeStyle = tr.id === 'tokyo' ? '#67e8f9' : tr.id === 'hakone' ? '#6ee7b7' : '#b6ccde';
  c.stroke();

  const start = tr.point(0);
  c.fillStyle = '#fff';
  c.fillRect(X(start.x) - 10, Y(start.z) - 3, 20, 6);

  for (let d of race.all) {
    let p = tr.point(d.s),
      me = d === race.player;
    c.beginPath();
    c.arc(X(p.x), Y(p.z), me ? 12 : 7, 0, tau);
    c.fillStyle = me ? '#ff6429' : '#5fe8ff';
    c.fill();
    c.lineWidth = me ? 4 : 3;
    c.strokeStyle = me ? '#fff' : '#061735';
    c.stroke();
  }
}
