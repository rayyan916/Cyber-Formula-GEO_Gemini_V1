// Optional per-vertex shading cache. A changed mesh can be rendered without it.
import * as T from 'three';
import url from './occlusion.gz';
export async function shade(model) {
  if (!globalThis.DecompressionStream) return;
  const data = Uint8Array.from(atob(url.split(',')[1]), (t) => t.charCodeAt(0));
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  const baked = new Uint8Array(await new Response(stream).arrayBuffer());
  let total = 0;
  const targets = [];
  model.traverse((o) => {
    if (o.isMesh && !o.material.map && !o.material.transparent) {
      total += o.geometry.attributes.position.count;
      targets.push(o);
    }
  });
  if (total !== baked.length) return;
  let k = 0;
  for (let m of targets) {
    const n = m.geometry.attributes.position.count,
      col = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = baked[k++];
      col[3 * i] = a;
      col[3 * i + 1] = a;
      col[3 * i + 2] = a;
    }
    m.geometry.setAttribute('color', new T.BufferAttribute(col, 3, true));
    m.material.vertexColors = true;
    m.material.needsUpdate = true;
  }
}
