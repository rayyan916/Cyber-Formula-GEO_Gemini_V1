import * as T from 'three';
// Index the flat triangle stream without collapsing normals at creases or crossing UV seams.
export function indexModel(model) {
  model.traverse((obj) => {
    if (!obj.isMesh || obj.geometry.index) return;
    const geo = obj.geometry;
    if (!obj.material.map) geo.deleteAttribute('uv');
    const attributes = Object.entries(geo.attributes),
      n = geo.attributes.position.count;
    const table = new Uint32Array(1 << Math.ceil(Math.log2(n * 2))),
      mask = table.length - 1;
    const list = new Uint32Array(n),
      index = new Uint32Array(n);
    const p = geo.attributes.position.array,
      q = geo.attributes.normal.array;
    const c = geo.attributes.color?.array,
      t = geo.attributes.uv?.array;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      let h =
        (Math.imul(Math.round(p[k] * 1e5), 73856093) ^
          Math.imul(Math.round(p[k + 1] * 1e5), 19349663) ^
          Math.imul(Math.round(p[k + 2] * 1e5), 83492791) ^
          Math.imul(Math.round(q[k] * 1e4), 1341787) ^
          Math.imul(Math.round(q[k + 2] * 1e4), 741241)) &
        mask;
      while (table[h]) {
        let l = table[h] - 1,
          j = list[l],
          m = j * 3;
        if (
          p[k] === p[m] &&
          p[k + 1] === p[m + 1] &&
          p[k + 2] === p[m + 2] &&
          q[k] === q[m] &&
          q[k + 1] === q[m + 1] &&
          q[k + 2] === q[m + 2] &&
          (!c || c[k] === c[m]) &&
          (!t || (t[2 * i] === t[2 * j] && t[2 * i + 1] === t[2 * j + 1]))
        )
          break;
        h = (h + 1) & mask;
      }
      if (!table[h]) {
        list[count] = i;
        table[h] = ++count;
      }
      index[i] = table[h] - 1;
    }
    for (const [key, a] of attributes) {
      const v = new a.array.constructor(count * a.itemSize);
      for (let i = 0; i < count; i++)
        for (let j = 0; j < a.itemSize; j++) v[i * a.itemSize + j] = a.array[list[i] * a.itemSize + j];
      geo.setAttribute(key, new T.BufferAttribute(v, a.itemSize, a.normalized));
    }
    geo.setIndex(new T.BufferAttribute(count < 65535 ? new Uint16Array(index) : index, 1));
  });
  return model;
}
