import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

const GLB_SPEC = {
  3: {
    file: './Nu_Asurada_AKF_0.glb',
    name: 'Nu_Asurada_AKF_0',
    wheelRate: 0.45,
    peakTime: 1.25,
  },
  4: {
    file: './Ogre_AN_21.glb',
    name: 'Ogre_AN_21',
    wheelRate: 0.45,
    peakTime: 1.25,
  },
  5: {
    file: './Issuxark_007.glb',
    name: 'Issuxark_007',
    wheelRate: 0.45,
    peakTime: 1.25,
  },
  6: {
    file: './Zenith_Asurada_AKF_S0G.glb',
    name: 'Zenith_Asurada_AKF_S0G',
    wheelRate: 0.45,
    peakTime: 1.25,
  },
  7: {
    file: './Hou_Ogre_AA1.glb',
    name: 'Hou_Ogre_AA1',
    wheelRate: 0.45,
    peakTime: 1.25,
  },
};

/**
 * Fix wrapper/pivot duplicate-name collisions created by GLTFLoader.
 * Example (Issuxark_007.glb):
 *   Messer_Wing_L (wrapper, pos=0, scale=1 or -1)
 *     └─ Messer_Wing_L_1 (true pivot, pos=[0.24, 0.88, -1.1])
 *          └─ Messer_Wing_L_geo (pos=[-0.24, -0.88, 1.1])
 * GLTFLoader binds animation tracks to "Messer_Wing_L" (the outer wrapper),
 * doubling the pivot offset so wings detach & float. Renaming the outer
 * wrapper to "<name>_wrap" and restoring the inner pivot's name to "<name>"
 * makes AnimationMixer drive the true pivot while preserving mirror scale.
 */
export function fixDuplicatePivotNames(root) {
  const toFix = [];
  root.traverse((node) => {
    if (
      !node.isMesh &&
      node.name &&
      node.children.length === 1 &&
      node.children[0].name === node.name + '_1'
    ) {
      toFix.push([node, node.children[0]]);
    }
  });
  for (const [wrapper, pivot] of toFix) {
    const baseName = wrapper.name;
    wrapper.name = baseName + '_wrap';
    pivot.name = baseName;
  }
  return toFix.length;
}

export async function loadGlbCar(id) {
  const spec = GLB_SPEC[id];
  if (!spec) throw new Error('Unknown GLB car id: ' + id);
  const gltf = await loader.loadAsync(spec.file);
  const root = gltf.scene;
  root.name = spec.name;

  // Fix wrapper/pivot naming before creating AnimationMixer so wing/strut
  // tracks bind to the true inner pivot (fixes Issuxark 007 floating wings).
  fixDuplicatePivotNames(root);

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

  // Setup AnimationMixer with deterministic scrubbing.
  // Body-morph clips (Deploy, SpiralBoost, FrontWing, AeroWing) share overlapping
  // channels and are authored as 3.0s ping-pong loops (0s closed -> 1.25s peak open
  // -> 1.75s hold -> 3.0s closed). Only ONE body-morph clip may have weight=1 at
  // any moment, and it must scrub across [0, peakTime] (0..1.25s), NOT [0, 3.0s].
  const mixer = new T.AnimationMixer(root);
  const clips = {};
  for (const clip of gltf.animations || []) {
    const action = mixer.clipAction(clip);
    action.play();
    action.paused = true;
    action.enabled = true;
    action.setEffectiveWeight(0);
    clips[clip.name] = { clip, action };
  }

  // Rolling and Steering never overlap body-morph clips
  if (clips.Rolling) clips.Rolling.action.setEffectiveWeight(1);
  if (clips.Steering) clips.Steering.action.setEffectiveWeight(1);

  const bodyClipNames = ['SpiralBoost', 'Deploy', 'FrontWing', 'AeroWing'];
  const peak = spec.peakTime || 1.25;

  function setBodyClip(activeName, targetTime) {
    for (const name of bodyClipNames) {
      const entry = clips[name];
      if (!entry) continue;
      if (name === activeName) {
        entry.action.setEffectiveWeight(1);
        entry.action.time = T.MathUtils.clamp(targetTime, 0, Math.min(peak, entry.clip.duration));
      } else {
        entry.action.setEffectiveWeight(0);
        entry.action.time = 0;
      }
    }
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

    // Mutually exclusive body-morph selection:
    // 1) SpiralBoost (Ogre AN-21 / Zenith Asurada AKF-0/G / Hou-Ogre AA-1):
    //    t = 0..0.625 opens Deploy 0->1; t = 0.625..1.25 holds Deploy=1 & ramps SpiralBoost 0->1.
    // 2) Deploy (Boost pod / aero deployment): t = 0..1.25 ramps Deploy 0->1.
    // 3) FrontWing / AeroWing (Aero / Rally / Technical mode): t = 0..1.25 ramps wing 0->1.
    if (sp > 0.001 && clips.SpiralBoost) {
      const half = peak * 0.5;
      const t = ext > 0.5 ? half + sp * half : sp * peak;
      setBodyClip('SpiralBoost', t);
    } else if (ext > 0.001 || sp > 0.001) {
      const activeDeploy = clips.Deploy ? 'Deploy' : clips.AeroWing ? 'AeroWing' : 'FrontWing';
      setBodyClip(activeDeploy, Math.max(ext, sp) * peak);
    } else {
      const wingClip = clips.FrontWing ? 'FrontWing' : clips.AeroWing ? 'AeroWing' : 'Deploy';
      setBodyClip(wingClip, wing * peak);
    }

    // Steering: authored as times=[0, 0.5, 1.5, 2.0] with [0, +max, -max, 0]
    if (clips.Steering) {
      const dur = clips.Steering.clip.duration || 2;
      const s = T.MathUtils.clamp(-steer / 0.35, -1, 1);
      const t = s >= 0 ? s * (dur * 0.25) : dur + s * (dur * 0.25);
      clips.Steering.action.time = T.MathUtils.clamp(t, 0, dur - 0.0001);
    }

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

  // Apply rest pose before computing bounding box so wheels rest cleanly at y = 0
  animate({ headlights: true });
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

  return {
    model: root,
    materials: { stop: stopProxy, jet: jetProxy, led: ledProxy, stopMats, jetMats },
    animate,
    isGLB: true,
    hasSpiralAnim: Boolean(clips.SpiralBoost),
  };
}
