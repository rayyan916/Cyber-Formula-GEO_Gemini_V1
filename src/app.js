import { renderer } from './garage.js';
import { photo, software, registerThumb } from './lite.js';
import {
  Race,
  TRACKS,
  getTrack,
  setTrack,
  cars,
  modes,
  clamp,
  drivetrain,
  time,
  threshold,
  cooldown,
} from './race.js';
import { enable, sound, motor } from './sound.js';
import { course, miniMap } from './map.js';
import cover from './cover.webp';

const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)],
  tap = (id, fn) => $(id).addEventListener('click', fn);
const put = (id, s) => {
  let el = $(id);
  if (el && el.textContent !== String(s)) el.textContent = String(s);
};
const storage = {
  get(k, def = '') {
    try {
      return localStorage.getItem('geo-hk-1-' + k) ?? def;
    } catch {
      return def;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('geo-hk-1-' + k, String(v));
    } catch {}
  },
};
const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
let game = null,
  track = null,
  car = 0,
  trackIdx = 0,
  laps = 3,
  assist = true,
  stage = 'home',
  pilot = '',
  on = storage.get('sound', '1') === '1',
  busy = false,
  paused = false,
  lite = false,
  canvas = $('world'),
  quality = 0;
let msgTimer = 0,
  alertClock = 0,
  cd = 3,
  prevCount = 0,
  last = 0,
  accum = 0,
  slow = 0,
  quick = 0,
  sharedText = '',
  savedCard;
const pointer = { steer: 0, gas: false, brake: false },
  keys = new Set(),
  input = { steer: 0, brake: false, throttle: false };
const state = { az: 35, el: 18, d: 10.27, zoom: 1, jet: 0, spiral: 0, wings: 0 };
let spin = false,
  deployPreview = false,
  dirty = true,
  best = Infinity;
const pics = Array.from({ length: cars.length }, (_, n) => {
    const a = new Image();
    a.src = photo(n);
    return a;
  }),
  coverArt = new Image();
coverArt.src = cover;
const say = (s, t = 2180) => {
  clearTimeout(msgTimer);
  put('notice', s);
  msgTimer = setTimeout(() => put('notice', ''), t);
};
function banner(t, duration = 1.35) {
  put('alert', t);
  alertClock = duration;
}
function wait(txt) {
  busy = !!txt;
  $('loading').hidden = !txt;
  if (txt) put('loadingTxt', txt);
}
function show(page) {
  stage = page;
  document.body.dataset.page = page;
  for (let s of all('.screen')) s.classList.toggle('active', s.id === page);
  if (page === 'race' || page === 'garage') {
    $(page === 'garage' ? 'showroom' : 'scene').append(canvas);
    canvas.hidden = false;
  } else canvas.hidden = true;
  if (page !== 'race') {
    paused = false;
    motor(null);
  }
  if (page === 'track') course($('map'), getTrack());
  $('pause').hidden = true;
  $('manual').hidden = true;
  put('notice', '');
  dirty = true;
  clearInput();
}
function setSound(flag, activate = true) {
  on = flag;
  storage.set('sound', on ? 1 : 0);
  if (activate) enable(on);
  $('audio')
    .querySelector('use')
    .setAttribute('href', on ? '#i-audio' : '#i-mute');
  $('audio').setAttribute('aria-pressed', String(on));
  put('pauseAudio', on ? '音效開' : '音效關');
  if (activate && on) sound('click');
}
setSound(on, false);
for (let id of ['pauseAudio', 'audio']) tap(id, () => setSound(!on));
function help() {
  put(
    'rendererName',
    track
      ? lite
        ? '目前使用兼容畫面，可分段旋轉觀看車身。'
        : '目前使用 WebGL 2，可自由旋轉觀看車身。'
      : '手機橫向操作可同時看到賽道、搖桿和油門。',
  );
  $('manual').hidden = false;
}
tap('downloadMap', () => {
  const tr = getTrack();
  const href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify({
          ...tr.data,
          credit: '© OpenStreetMap contributors • ODbL 1.0',
          source: 'https://www.openstreetmap.org/copyright',
          projection: tr.projection,
        }),
      ],
      { type: 'application/json' },
    ),
  );
  const link = document.createElement('a');
  link.href = href;
  link.download = tr.downloadName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
});
tap('help', help);
tap('pauseHelp', help);
tap('closeHelp', () => ($('manual').hidden = true));
$('manual').addEventListener('click', (e) => {
  if (e.target === $('manual')) $('manual').hidden = true;
});
tap('full', async () => {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen?.() || document.webkitExitFullscreen?.());
      return;
    }
    let el = document.documentElement,
      fn = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!fn) throw Error();
    await fn.call(el);
    try {
      await screen.orientation.lock('landscape');
    } catch {}
  } catch {
    say('此瀏覽器未能全螢幕顯示，請橫置裝置。');
  }
});
function nameCount() {
  put('amount', $('name').value.length + ' / 16');
  $('name').setCustomValidity('');
}
$('name').value = storage.get('name').slice(0, 16);
nameCount();
$('name').addEventListener('input', nameCount);
$('nameForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  pilot = $('name')
    .value.trim()
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '');
  if (!pilot) {
    $('name').setCustomValidity('請輸入車手名稱');
    $('name').reportValidity();
    return;
  }
  $('name').blur();
  storage.set('name', pilot);
  enable(on);
  sound('click');
  await openGarage();
});
function setSpin(x) {
  spin = x;
  $('rotate').setAttribute('aria-pressed', String(x));
  $('rotate').querySelector('span').textContent = x ? '停止旋轉' : '自動旋轉';
}
function setDeployPreview(x) {
  deployPreview = x;
  state.jet = x ? 1 : 0;
  state.spiral = x && cars[car].spiralLife > 0 ? 1 : 0;
  state.wings = x ? 1 : 0;
  $('deployPreview').setAttribute('aria-pressed', String(x));
  put('deployPreview', x ? '收回機件' : '機件展開');
  dirty = true;
}
function resetView(az = 35) {
  Object.assign(state, { az, el: 18, d: 10.27, zoom: 1 });
  setSpin(false);
  put('preset', az === 180 ? '車頭視角' : '車尾視角');
  dirty = true;
}
tap('rotate', () => setSpin(!spin));
tap('preset', () => resetView($('preset').textContent === '車頭視角' ? 0 : 180));
tap('deployPreview', () => {
  setDeployPreview(!deployPreview);
  sound('mode');
});
tap('resetView', () => {
  setDeployPreview(false);
  resetView();
});
function choose(i) {
  car = (i + cars.length) % cars.length;
  setDeployPreview(false);
  resetView();
  let v = cars[car];
  put('modelName', v.name);
  put('modelTeam', v.team + '   /   NO. ' + v.no);
  put('modelClass', v.tag);
  all('#lineup button').forEach((e, j) => {
    e.classList.toggle('selected', j === car);
    e.setAttribute('aria-pressed', String(j === car));
  });
  const title = [
    '最高速度',
    '加速能力',
    '操控能力',
    '抓地能力',
    '制動能力',
    v.spiralLife > 0 ? '螺旋升壓' : '升壓渦',
  ];
  $('stats').innerHTML = v.stats
    .map(
      (x, j) =>
        '<div class="stat"><span>' +
        title[j] +
        '</span><div><i style="width:' +
        x +
        '%"></i></div><b>' +
        x +
        '</b></div>',
    )
    .join('');
}
cars.forEach((v, i) => {
  const e = document.createElement('button');
  e.setAttribute('aria-label', v.name);
  const b = document.createElement('b');
  b.textContent = v.no;
  e.append(b, pics[i]);
  $('lineup').append(e);
  e.onclick = () => {
    choose(i);
    sound('click');
  };
});

// ---------------------------------------------------------------------------
// Track Picker (3 Tracks: HK, Tokyo Wangan, Hakone Mountain)
// ---------------------------------------------------------------------------
function selectLaps(n) {
  const tr = getTrack();
  laps = tr.mode === 'stage' ? 1 : n;
  for (let b of all('#laps button')) {
    const match = +b.textContent === laps;
    b.classList.toggle('selected', match);
    b.setAttribute('aria-pressed', String(match));
  }
  put('totalDistance', ((laps * tr.L) / 1000).toFixed(2));
}

function selectTrack(idx) {
  trackIdx = (idx + TRACKS.length) % TRACKS.length;
  const tr = setTrack(trackIdx);
  all('#trackPicker button').forEach((btn, j) => {
    btn.classList.toggle('selected', j === trackIdx);
    btn.setAttribute('aria-pressed', String(j === trackIdx));
  });
  put('chartTitle', tr.shortName);
  put('chartSub', tr.enName);
  put('trackTitle', tr.name);
  put('trackSub', tr.subtitle);
  put('singleLabel', tr.mode === 'stage' ? '單程' : '單圈');
  put('singleDist', (tr.L / 1000).toFixed(2));
  $('mapsLink').href = tr.mapsUrl;

  const lapsBox = $('laps');
  lapsBox.replaceChildren();
  if (tr.mode === 'stage') {
    put('lapChoiceTitle', '賽制');
    const b = document.createElement('button');
    b.textContent = '單程爬坡賽';
    b.className = 'selected stageBadge';
    b.setAttribute('aria-pressed', 'true');
    lapsBox.append(b);
    laps = 1;
    put('totalDistance', (tr.L / 1000).toFixed(2));
  } else {
    put('lapChoiceTitle', '比賽圈數');
    for (const opt of tr.lapOptions) {
      const b = document.createElement('button');
      b.textContent = String(opt);
      b.onclick = () => {
        selectLaps(opt);
        sound('click');
      };
      lapsBox.append(b);
    }
    selectLaps(tr.defaultLaps);
  }
  if (stage === 'track') course($('map'), tr);
}

TRACKS.forEach((tr, idx) => {
  const b = document.createElement('button');
  b.innerHTML =
    '<strong>' +
    tr.shortName +
    '</strong><span>' +
    (tr.L / 1000).toFixed(1) +
    ' km · ' +
    (tr.mode === 'stage' ? '爬坡' : '環狀') +
    '</span>';
  b.onclick = () => {
    selectTrack(idx);
    sound('click');
  };
  $('trackPicker').append(b);
});
selectTrack(0);

function useLite() {
  let node = document.createElement('canvas');
  node.id = 'world';
  canvas.replaceWith(node);
  canvas = node;
  lite = true;
  track = software(canvas);
  bindView();
  put('rotateNote', '兼容畫面　拖曳分段旋轉 360°');
  dirty = true;
}
async function openGarage() {
  if (busy) return;
  if (!track) {
    wait('正在準備 8 部賽車與 3D 模型');
    await nextFrame();
    try {
      await document.fonts.ready;
      if (
        !canvas.getContext('webgl2', {
          alpha: false,
          antialias: true,
          powerPreference: 'high-performance',
        })
      )
        throw Error('WebGL 2 unavailable');
      track = renderer(canvas);
      await track.init();
      // Replace fallback thumbnails for all GLB cars with real 3D studio snapshots
      if (track.renderThumb) {
        for (let idx = 3; idx < cars.length; idx++) {
          try {
            const snap = track.renderThumb(idx);
            if (snap) {
              pics[idx].src = snap;
              registerThumb(idx, snap);
            }
          } catch {}
        }
      }
      bindView();
    } catch (e) {
      console.warn('Using compatibility renderer', e);
      useLite();
    }
  }
  show('garage');
  choose(car);
  try {
    track.show(car, state);
  } catch (e) {
    console.warn(e);
    useLite();
    track.show(car, state);
  }
  dirty = false;
  wait('');
}
const viewPts = new Map();
function fingers() {
  let [a, b] = viewPts.values();
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}
function bindView() {
  canvas.addEventListener('pointerdown', (e) => {
    if (stage !== 'garage') return;
    e.preventDefault();
    setSpin(false);
    canvas.setPointerCapture(e.pointerId);
    viewPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!viewPts.has(e.pointerId) || stage !== 'garage') return;
    let p = viewPts.get(e.pointerId),
      before = fingers(),
      dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (before > 0) state.zoom = clamp((state.zoom * fingers()) / before, 0.57, 2.65);
    else {
      state.az -= (dx * 340) / canvas.clientWidth;
      state.el = clamp(state.el + (dy * 121) / canvas.clientHeight, 3, 88);
    }
    dirty = true;
  });
  for (let event of ['pointercancel', 'pointerup', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => viewPts.delete(e.pointerId));
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (stage === 'garage') {
        e.preventDefault();
        state.zoom = clamp(state.zoom * Math.exp(-e.deltaY * 0.0012), 0.57, 2.65);
        dirty = true;
      }
    },
    { passive: false },
  );
  let lostTimer = null;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (lite) return;
    if (stage === 'race') pauseRace();
    // Give the mobile GPU a brief window to restore WebGL2 before degrading to 2D lite mode
    clearTimeout(lostTimer);
    lostTimer = setTimeout(() => {
      if (lite) return;
      useLite();
      if (stage === 'race') track.prepare(game);
      else if (stage === 'garage') track.show(car, state);
      say('已自動切換至兼容畫面');
    }, 1200);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lostTimer);
    dirty = true;
    if (stage === 'garage' && track && !lite) {
      try {
        track.show(car, state);
      } catch {}
    }
  });
}
tap('assist', () => {
  assist = !assist;
  $('assist').setAttribute('aria-pressed', String(assist));
  sound('mode');
});
tap('toHome', () => show('home'));
tap('toGarage', openGarage);
tap('toTrack', () => {
  setSpin(false);
  show('track');
  sound('click');
});
tap('start', start);
tap('restart', start);
tap('again', start);
tap('quit', openGarage);
tap('change', openGarage);
function setMode(i, silent = false) {
  const m = modes[i];
  game.player.mode = i;
  put('modeLabel', m.label);
  put('modeEN', m.short);
  if (!silent) {
    sound('mode');
    banner(m.name, 1.18);
  }
}
function mode() {
  if (!paused && !busy && game) setMode((game.player.mode + 1) % 3);
}
function boost() {
  if (!game || paused || busy || cd > 0 || game.player.spiral > 0) return;
  const d = game.player;
  const res = game.ignite();
  if (res === 'spiral') {
    banner('螺旋升壓！ SPIRAL BOOST', 1.55);
    return;
  }
  if (!res) {
    if (d.boost > 0) return;
    banner(d.cd > 0 ? '升壓渦冷卻中' : '需達 220 km/h 才可啟動', 1);
  }
}
tap('mode', mode);
tap('boost', boost);
tap('pauseBtn', pauseRace);
tap('resume', resumeRace);
const qualityName = ['畫質自動', '畫質流暢', '畫質精細'];
function updateQuality() {
  put('quality', qualityName[quality]);
  track.qualityScale([1.22, 0.73, 1.58][quality]);
  slow = quick = 0;
}
tap('quality', () => {
  quality = (quality + 1) % 3;
  updateQuality();
});
function pauseRace() {
  if (stage !== 'race' || paused || busy) return;
  paused = true;
  clearInput();
  motor(null);
  put('runTime', time(game.t));
  $('pause').hidden = false;
}
function resumeRace() {
  if (stage !== 'race' || busy || !paused) return;
  paused = false;
  last = performance.now();
  accum = 0;
  clearInput();
  enable(on);
  $('pause').hidden = true;
}
window.addEventListener('blur', pauseRace);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseRace();
});
const pad = $('joystick'),
  pin = $('thumb');
let joystickID = null;
function clearInput() {
  keys.clear();
  viewPts.clear();
  pointer.steer = 0;
  joystickID = null;
  pin.style.transform = '';
  pointer.gas = pointer.brake = false;
  for (let k of ['gas', 'brake']) $(k).classList.remove('held');
  input.steer = 0;
  input.throttle = input.brake = false;
}
function setAxis(e) {
  let b = pad.getBoundingClientRect(),
    x = clamp((e.clientX - b.x - b.width / 2) / (b.width * 0.39), -1, 1);
  pointer.steer = Math.sign(x) * Math.max(0, (Math.abs(x) - 0.045) / 0.955);
  pin.style.transform = 'translateX(' + pointer.steer * 64 + '%)';
}
pad.onpointerdown = (e) => {
  if (joystickID != null) return;
  joystickID = e.pointerId;
  pad.setPointerCapture(joystickID);
  setAxis(e);
};
pad.onpointermove = (e) => {
  if (e.pointerId === joystickID) setAxis(e);
};
for (let event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  pad.addEventListener(event, (e) => {
    if (e.pointerId === joystickID) {
      joystickID = null;
      pointer.steer = 0;
      pin.style.transform = '';
    }
  });
for (let key of ['gas', 'brake']) {
  let el = $(key);
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    pointer[key] = true;
    el.classList.add('held');
    e.preventDefault();
  };
  for (let ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    el.addEventListener(ev, () => {
      pointer[key] = false;
      el.classList.remove('held');
    });
}
$('ui').addEventListener('contextmenu', (e) => {
  if (e.target.id !== 'name') e.preventDefault();
});
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || busy) return;
  const k = e.code;
  if (!$('manual').hidden) {
    if (k === 'Escape') $('manual').hidden = true;
    return;
  }
  if (stage === 'garage' && k.startsWith('Arrow')) {
    if (!e.repeat) choose(car + (['ArrowLeft', 'ArrowDown'].includes(k) ? -1 : 1));
    return;
  }
  if (stage !== 'race') return;
  if (
    ![
      'ArrowLeft',
      'KeyA',
      'ArrowRight',
      'KeyD',
      'KeyS',
      'ArrowDown',
      'KeyW',
      'ArrowUp',
      'KeyP',
      'Escape',
      'Space',
      'KeyM',
      'Digit1',
      'Digit2',
      'Digit3',
    ].includes(k)
  )
    return;
  e.preventDefault();
  if (e.repeat) return;
  if (k === 'Escape' || k === 'KeyP') {
    if (paused) resumeRace();
    else pauseRace();
    return;
  }
  if (paused) return;
  keys.add(k);
  if (k === 'Space') boost();
  if (k === 'KeyM') mode();
  if (k.startsWith('Digit')) setMode(Number(k.at(-1)) - 1);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
function sample() {
  const k = (a, b) => keys.has(a) || keys.has(b);
  input.steer = pointer.steer || +k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  input.throttle = pointer.gas || k('KeyW', 'ArrowUp');
  input.brake = pointer.brake || k('KeyS', 'ArrowDown');
  $('gas').classList.toggle('held', input.throttle);
  $('brake').classList.toggle('held', input.brake);
  if (joystickID === null) pin.style.transform = 'translateX(' + input.steer * 64 + '%)';
}
async function start() {
  if (busy) return;
  const tr = getTrack();
  enable(on);
  sound('click');
  wait('準備' + tr.name);
  paused = false;
  show('race');
  $('count').textContent = '';
  banner('', 0);
  game = new Race(pilot, car, laps, assist, tr);
  setMode(0, true);
  cd = 3;
  prevCount = 0;
  accum = 0;
  best = Number(storage.get('lap-' + tr.id + '-' + car + '-' + assist, 'Infinity'));
  if (!best) best = Infinity;
  if (tr.mode === 'stage') {
    put('lapHeader', '進度');
    put('outOf', '%');
  } else {
    put('lapHeader', '圈數');
    put('outOf', '/' + game.count);
  }
  put('best', time(best));
  hud();
  await nextFrame();
  try {
    await track.prepare(game);
  } catch (e) {
    console.warn(e);
    useLite();
    await track.prepare(game);
  }
  updateQuality();
  put('count', 3);
  await nextFrame();
  wait('');
  last = performance.now();
  sound('count');
  prevCount = 3;
}
function hud() {
  const tr = game.track;
  let d = game.player,
    km = d.v * 3.6,
    [gear, rpm] = drivetrain(d.v),
    turn = tr.bend(d.s);
  put('speed', Math.floor(km));
  put('gear', gear);
  put('rpm', rpm + ' RPM');
  $('revs').style.width = rpm / 154 + '%';
  put('timer', time(game.t));
  if (tr.mode === 'stage') {
    put('lap', Math.min(100, Math.floor((Math.max(0, d.s) / tr.L) * 100)));
  } else {
    put('lap', d.lap);
  }
  put('position', d.rank);
  put('roadName', tr.street(d.s)[1]);
  let dist = Math.max(0, Math.ceil(turn.length / 5) * 5),
    showTurn = dist < Math.max(120, d.v * 3.15);
  put(
    'turn',
    showTurn
      ? (turn.k > 0 ? '→ 右' : '← 左') +
          '彎  ' +
          dist +
          ' m  ·  ' +
          Math.round(turn.limit * 3.6) +
          ' km/h'
      : '',
  );
  $('turn').classList.toggle('warning', showTurn && d.v > turn.limit * 1.08);
  put(
    'status',
    d.braking
      ? input.brake
        ? '煞車'
        : '輔助減速'
      : d.spiral > 0
        ? '螺旋升壓'
        : d.boost > 0
          ? '升壓渦'
          : d.draft
            ? '尾流'
            : d.slip > 0.44
              ? '側滑'
              : '',
  );
  let b = $('boost');
  const spiralReady = game.canSpiral();
  b.className =
    d.spiral > 0
      ? 'spiral-active'
      : spiralReady
        ? 'spiral-ready'
        : d.boost > 0
          ? 'active'
          : game.canBoost()
            ? 'ready'
            : 'standby';
  put('boostTitle', d.spiral > 0 || spiralReady ? '螺旋升壓' : '升壓渦');
  put(
    'boostLabel',
    d.spiral > 0
      ? d.spiral.toFixed(1) + ' S'
      : spiralReady
        ? 'SPIRAL!'
        : d.boost > 0
          ? d.boost.toFixed(1) + ' S'
          : d.cd > 0
            ? Math.ceil(d.cd) + ' S'
            : game.canBoost()
              ? 'BOOST'
              : threshold + ' KM/H',
  );
  $('boostLine').style.width =
    100 *
      clamp(
        d.spiral > 0
          ? d.spiral / d.car.spiralLife
          : d.boost > 0
            ? d.boost / d.car.life
            : d.cd > 0
              ? 1 - d.cd / cooldown
              : km / threshold,
        0,
        1,
      ) +
    '%';
  $('fx').style.opacity = Math.max(d.ext, d.spiralExt || 0);
  $('fx').classList.toggle('spiral', (d.spiralExt || 0) > 0.15);
  $('fx').classList.toggle('hit', d.flash > 0.115);
  miniMap($('mini'), game);
}
function animate(now) {
  requestAnimationFrame(animate);
  if (busy || paused) return;
  const raw = Math.max(0, (now - last) * 0.001);
  last = now;
  if (stage === 'garage') {
    if (spin && $('manual').hidden) {
      state.az += Math.min(0.1, raw) * 28;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      track.show(car, state);
    }
    return;
  }
  if (stage !== 'race' || !game) return;
  const dt = Math.min(0.14, raw);
  if (cd > 0) {
    cd = Math.max(0, cd - dt);
    let n = Math.ceil(cd);
    if (n !== prevCount) {
      prevCount = n;
      put('count', n || 'GO!');
      sound(n ? 'count' : 'green');
    }
    sample();
    motor(game.player, input.throttle);
    if (dirty) {
      track.draw(game);
      dirty = false;
    }
    return;
  }
  if (game.t > 0.7) put('count', '');
  sample();
  accum += dt;
  for (; accum >= 1 / 120; accum -= 1 / 120) game.step(1 / 120, input);
  if (alertClock > 0) {
    alertClock -= dt;
    if (alertClock <= 0) put('alert', '');
  }
  let d = game.player;
  const tr = game.track;
  for (let e of game.events) {
    sound(e);
    if (e === 'lap') {
      let t = d.laps.at(-1);
      if (t < best) {
        best = t;
        storage.set('lap-' + tr.id + '-' + car + '-' + assist, t);
        put('best', time(t));
      }
      banner('第 ' + (d.lap - 1) + ' 圈  ' + time(t), 2);
    }
  }
  game.events.length = 0;
  if (d.end !== null) {
    finish();
    return;
  }
  if (quality === 0) {
    slow = raw > 0.034 ? slow + 1 : Math.max(slow - 1, 0);
    quick = raw < 0.019 ? quick + 1 : 0;
    if (slow >= 14) {
      track.qualityScale(Math.max(0.71, track.scale * 0.82));
      slow = 0;
    }
    if (quick > 145) {
      track.qualityScale(Math.min(1.44, track.scale + 0.1));
      quick = 0;
    }
  }
  track.draw(game);
  hud();
  motor(d, input.throttle);
}
window.addEventListener('resize', () => {
  dirty = true;
  if (stage === 'track') course($('map'), getTrack());
  if (stage === 'race' && paused) track.draw(game);
});
requestAnimationFrame(animate);
function finish() {
  const tr = game.track;
  const d = game.player,
    rank = d.rank,
    fast = Math.min(...d.laps),
    carName = cars[car].name;
  if (fast < best) storage.set('lap-' + tr.id + '-' + car + '-' + assist, fast);
  const k = 'total-' + tr.id + '-' + car + '-' + game.count + '-' + assist,
    record = Number(storage.get(k, 'Infinity'));
  if (d.end < record) storage.set(k, d.end);
  show('results');
  sound('finish');
  const modeTag = tr.mode === 'stage' ? 'STAGE' : game.count + ' LAPS';
  put('byline', d.end < record ? 'PERSONAL BEST' : tr.bylineTag + '  /  ' + modeTag);
  put('finalRank', 'P' + rank);
  put('playerName', pilot);
  $('endCar').src = pics[car].src;
  const stats = [
    ['總時間', time(d.end)],
    [tr.mode === 'stage' ? '爬坡成績' : '最快圈速', time(fast)],
    ['極速 km/h', Math.floor(d.max)],
  ];
  $('summary').innerHTML = stats.map(([l, v]) => '<div>' + l + '<b>' + v + '</b></div>').join('');
  $('standing').replaceChildren();
  for (const a of game.order) {
    const el = document.createElement('div');
    el.className = 'row' + (d === a ? ' me' : '');
    const b = document.createElement('b'),
      s = document.createElement('span'),
      small = document.createElement('small'),
      tm = document.createElement('em');
    b.textContent = a.rank;
    s.textContent = a.name;
    small.textContent = a.car.name;
    tm.textContent = a.end !== null ? time(a.end) : '−' + Math.ceil(tr.L * game.count - a.s) + ' m';
    s.append(small);
    el.append(b, s, tm);
    $('standing').append(el);
  }
  const distDesc = tr.mode === 'stage' ? '單程爬坡賽' : game.count + ' 圈';
  sharedText =
    '《高智能方程式Geo》' +
    tr.name +
    ' · ' +
    distDesc +
    '\n' +
    pilot +
    ' ｜ ' +
    carName +
    ' ｜ 第 ' +
    rank +
    ' 名 / 6\n' +
    stats.map(([l, v]) => l + ' ' + v).join('　') +
    (location.protocol === 'https:' ? '\n' + location.href.split('#')[0] : '');
  savedCard = makeCard(d, fast, rank, tr, distDesc);
}
function makeCard(d, fast, rank, tr, distDesc) {
  const a = document.createElement('canvas');
  a.width = 1440;
  a.height = 810;
  const c = a.getContext('2d');
  c.fillStyle = '#071529';
  c.fillRect(0, 0, a.width, a.height);
  if (coverArt.complete && coverArt.width) {
    c.drawImage(coverArt, -160, 0, 1600, 763);
    let back = c.createLinearGradient(0, 0, 0, 790);
    back.addColorStop(0, '#07112466');
    back.addColorStop(0.34, '#071124ae');
    back.addColorStop(0.73, '#071124ee');
    back.addColorStop(1, '#071124');
    c.fillStyle = back;
    c.fillRect(0, 0, a.width, a.height);
  }
  function write(text, x, y, size, color = 'white', face = 'Han', width = 1200) {
    c.font = 'bold ' + size + 'px ' + face + ', Han, sans-serif';
    c.fillStyle = color;
    c.fillText(text, x, y, width);
  }
  write('高智能方程式', 75, 102, 50);
  write('GEO', 397, 102, 53, '#ff6124', 'Race');
  write(tr.name + '   /   ' + distDesc, 75, 166, 32, '#deedff');
  write('P' + rank, 65, 409, 230, '#ff6023', 'Dash');
  write(pilot, 79, 507, 58, '#f7fbff', 'Han', 500);
  write(d.car.name.toUpperCase(), 81, 563, 43, '#afdbfa', 'Barlow');
  if (pics[car].complete) c.drawImage(pics[car], 605, 83, 768, 498);
  c.fillStyle = '#8eb8dc70';
  c.fillRect(80, 619, 1280, 2);
  [
    ['總時間', time(d.end)],
    [tr.mode === 'stage' ? '爬坡成績' : '最快圈速', time(fast)],
    ['極速', Math.floor(d.max) + ' KM/H'],
  ].forEach(([k, v], i) => {
    let x = [81, 520, 978][i];
    write(k, x, 675, 28, '#abc5db');
    write(v, x, 757, 74, '#fff', 'Dash');
  });
  return new Promise((resolve) => a.toBlob(resolve, 'image/png'));
}
async function copy() {
  try {
    await navigator.clipboard.writeText(sharedText);
    say('已複製比賽成績');
  } catch {
    const a = document.createElement('textarea');
    a.value = sharedText;
    document.body.append(a);
    a.focus();
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    if (ok) say('已複製比賽成績');
    else window.prompt('請複製比賽成績', sharedText);
  }
}
tap('copy', copy);
tap('share', async () => {
  try {
    if (!navigator.share) {
      await copy();
      return;
    }
    const pic = new File([await savedCard], 'Formula-Geo.png', { type: 'image/png' }),
      data = { title: '高智能方程式Geo', text: sharedText };
    if (navigator.canShare?.({ files: [pic] })) data.files = [pic];
    await navigator.share(data);
  } catch (e) {
    if (e.name !== 'AbortError') await copy();
  }
});
tap('card', async () => {
  const tr = game.track;
  const url = URL.createObjectURL(await savedCard),
    a = document.createElement('a');
  a.href = url;
  a.download = 'Formula-Geo-' + tr.id + '-' + game.count + 'L-P' + game.player.rank + '.png';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
