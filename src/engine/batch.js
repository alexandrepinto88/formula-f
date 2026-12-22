// Merge many small static meshes into a few big ones (one per material and area), so a phone draws
// tens of objects instead of hundreds. Meshes flagged userData.keep (animated, swapped) are left alone.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function prep(o, inv, attrs) {
  let g = o.geometry.clone(); if (g.index) g = g.toNonIndexed();
  for (const a of Object.keys(g.attributes)) if (!attrs.includes(a)) g.deleteAttribute(a);
  g.morphAttributes = {}; g.applyMatrix4(inv ? inv.clone().multiply(o.matrixWorld) : o.matrixWorld); return g;
}

// root: group to flatten. cell: metres per area (0 = one area). local: keep results in root's own frame.
export function mergeStatic(root, { cell = 0, local = true, filter = () => true } = {}) {
  root.updateWorldMatrix(true, true); // parents too: getWorldPosition below would otherwise change them halfway
  const inv = local ? root.matrixWorld.clone().invert() : null, groups = new Map(), drop = [], p = new T.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || !filter(o)) return;
    for (let a = o.parent; a && a !== root; a = a.parent) if (a.userData.keep) return;
    const m = o.material, attrs = ['position', 'normal']; if (m.map) attrs.push('uv'); if (m.vertexColors) attrs.push('color');
    if (!attrs.every(a => o.geometry.attributes[a])) return;
    o.getWorldPosition(p); const key = m.uuid + (cell ? '|' + Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell) : '') + '|' + o.castShadow + o.receiveShadow;
    if (!groups.has(key)) groups.set(key, { m, list: [], cast: o.castShadow, recv: o.receiveShadow });
    groups.get(key).list.push(prep(o, inv, attrs)); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const { m, list, cast, recv } of groups.values()) {
    const g = mergeGeometries(list); list.forEach(x => x.dispose()); if (!g) continue;
    g.computeBoundingSphere(); const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; root.add(o);
  }
  return root;
}
