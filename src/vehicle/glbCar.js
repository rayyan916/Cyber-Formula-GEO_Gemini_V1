import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

const GLB_SPEC = {
  3: {
    file: './Nu_Asurada_AKF_0.glb',
    name: 'Nu_Asurada_AKF_0',
    wheelRate: 0.45,
  },
  4: {
    file: './Ogre_AN_21.glb',
    name: 'Ogre_AN_21',
    wheelRate: 0.45,
  },
  5: {
    file: './Issuxark_007.glb',
    name: 'Issuxark_007',
    wheelRate: 0.45,
  },
  6: {
    file: './Zenith_Asurada_AKF_S0G.glb',
    name: 'Zenith_Asurada_AKF_S0G',
    wheelRate: 0.45,
  },
  7: {
    file: './Hou_Ogre_AA1.glb',
    name: 'Hou_Ogre_AA1',
    wheelRate: 0.45,
  },
};

export async function loadGlbCar(id) {
  const spec = GLB_SPEC[id];
  if (!spec) throw new Error('Unknown GLB car id: ' + id);
  const gltf = await loader.loadAsync(spec.file);
  const root = gltf.scene;
  root.name = spec.name;

  // Collect key emissive materials for brake lights, boost glow, and headlamps
  const stopMats = [];
  const jetMats = [];
  const ledMats = [];

  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      const n = (m.name || '').toLowerCase();
      if (
        n.includes('signal red') ||
        n.includes('stop') ||
        n.includes('brake') ||
        n.includes('taillight') ||
        n.includes('tail light')
      ) {
        if (!stopMats.includes(m)) stopMats.push(m);
      }
      if (
        n.includes('boost') ||
        n.includes('turbine') ||
        n.includes('nozzle') ||
        n.includes('ruby booster') ||
        n.includes('plasma') ||
        n.includes('thruster')
      ) {
        if (!jetMats.includes(m)) jetMats.push(m);
      }
      if (
        n.includes('headlamp') ||
        n.includes('filament') ||
        n.includes('dash') ||
        n.includes('led core')
      ) {
        if (!ledMats.includes(m)) ledMats.push(m);
      }
    }
  });

  // Normalize bottom Y so wheels rest cleanly at y = 0
  root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.002) {
    root.position.y -= box.min.y;
  }

  // Proxy materials compatible with garage.js (stop / jet / led)
  const stopProxy =
    stopMats[0] ||
    new T.MeshStandardMaterial({ color: 0xd90012, emissive: 0xff0827, emissiveIntensity: 0.5 });
  const jetProxy =
    jetMats[0] ||
    new T.MeshStandardMaterial({ color: 0x131b2d, emissive: 0x33dfff, emissiveIntensity: 0 });
  const ledProxy =
    ledMats[0] ||
    new T.MeshStandardMaterial({ color: 0xffd780, emissive: 0xffe4a0, emissiveIntensity: 1 });

  // Setup AnimationMixer with deterministic scrubbing
  const mixer = new T.AnimationMixer(root);
  const clips = {};
  for (const clip of gltf.animations || []) {
    const action = mixer.clipAction(clip);
    action.play();
    action.paused = true;
    action.enabled = true;
    action.setEffectiveWeight(1);
    clips[clip.name] = { clip, action };
  }

  function scrub(name, norm) {
    const entry = clips[name];
    if (!entry) return;
    const t = T.MathUtils.clamp(norm, 0, 1) * Math.max(0.001, entry.clip.duration - 0.0001);
    entry.action.time = t;
  }

  function animate({
    distance = 0,
    steer = 0,
    extension = 0,
    spiral = 0,
    headlights = false,
    aero = 0,
  } = {}) {
    const ext = T.MathUtils.clamp(extension, 0, 1);
    const sp = T.MathUtils.clamp(spiral, 0, 1);
    const wing = T.MathUtils.clamp(aero, 0, 1);

    // Deploy: booster pods & aero deploy (also open during Spiral Boost)
    scrub('Deploy', Math.max(ext, sp));
    // SpiralBoost: dedicated morph on Ogre AN-21 / Zenith Asurada / Hou-Ogre AA-1
    scrub('SpiralBoost', sp);
    // FrontWing / AeroWing: morphs between Aero (0), Rally (0.33), Technical (1)
    scrub('FrontWing', wing);
    scrub('AeroWing', wing);
    // Steering: centered at 0.5
    scrub('Steering', 0.5 - T.MathUtils.clamp(steer, -0.37, 0.37) * 1.35);
    // Rolling: wrap continuously with distance
    if (clips.Rolling) {
      const dur = clips.Rolling.clip.duration || 2;
      const t = (((distance * spec.wheelRate) % dur) + dur) % dur;
      clips.Rolling.action.time = t;
    }

    mixer.update(0);

    // Update emissive glow for boosters & headlamps
    const jetGlow = ext * 2.6 + sp * 3.8;
    for (const m of jetMats) {
      if ('emissiveIntensity' in m) {
        m.emissiveIntensity = Math.max(0.35, jetGlow);
      }
    }
    for (const m of ledMats) {
      if ('emissiveIntensity' in m) {
        m.emissiveIntensity = headlights ? 2.4 : 0.4;
      }
    }
  }

  animate({ headlights: true });

  return {
    model: root,
    materials: { stop: stopProxy, jet: jetProxy, led: ledProxy, stopMats, jetMats },
    animate,
    isGLB: true,
    hasSpiralAnim: Boolean(clips.SpiralBoost),
  };
}
