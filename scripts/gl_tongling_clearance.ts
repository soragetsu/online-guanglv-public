// 逐半米检查三条通行线与崖壁、洞顶、溪床的净空。只做几何诊断，另跑浏览器物理。
import { Group, Mesh, Triangle, Vector3 } from '../worlds/world-gulongshan/node_modules/three';
import { buildTonglingGrandCanyon } from '../worlds/world-gulongshan/src/tongling-valley';
import { trail, edge } from '../worlds/world-gulongshan/src/tongling-route';
// 仅提供构建几何所需的空画布及注册接口，物理在实机另测。
const root = new Group();
const noop = () => {};
Object.assign(globalThis, {
  document: { createElement: () => ({ getContext: () => null }) },
  window: { addEventListener: noop },
});
const ctx = {
  scene: root,
  physics: { addTerrain: noop, addStaticBox: noop, addStaticCylinder: noop },
  registerBenchSeats: noop,
  registerSeat: noop,
  registerInteractable: noop,
};
buildTonglingGrandCanyon(ctx as unknown as Parameters<typeof buildTonglingGrandCanyon>[0]);
const samples = new Map<string, { p: Vector3; s: number; lane: number }[]>();
const key = (x: number, z: number) => Math.floor(x / 6) + '/' + Math.floor(z / 6);
for (let i = 0; i < trail.length - 1; i++) {
  const a = trail[i].s,
    d = trail[i + 1].s - a;
  for (let j = 0; j < d; j += 0.5)
    for (const lane of [-0.52, 0, 0.52]) {
      const p = edge(i, j / d, lane);
      const k = key(p.x, p.z);
      if (!samples.has(k)) samples.set(k, []);
      samples.get(k)!.push({ p, s: a + j, lane });
    }
}
const q = new Vector3(),
  nearest = new Vector3(),
  tri = new Triangle();
let errors = 0;
for (const mesh of root.children[0].children) {
  if (
    !(mesh instanceof Mesh) ||
    !/岩溶层理|天缝与盘龙洞|溪床|林冠与藤瀑|羽状桫椤林|古石垒/.test(mesh.name)
  )
    continue;
  const pos = mesh.geometry.attributes.position;
  const hits = new Map<number, number[]>();
  for (let i = 0; i < pos.count; i += 3) {
    const { a, b, c } = tri;
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    if (Math.min(a.y, b.y, c.y) > 3) continue;
    const x0 = Math.min(a.x, b.x, c.x) - 0.36,
      x1 = Math.max(a.x, b.x, c.x) + 0.36,
      z0 = Math.min(a.z, b.z, c.z) - 0.36,
      z1 = Math.max(a.z, b.z, c.z) + 0.36;
    for (let x = x0; x <= x1 + 6; x += 6)
      for (let z = z0; z <= z1 + 6; z += 6) {
        for (const { p, s, lane } of samples.get(key(x, z)) ?? []) {
          if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
          for (const h of [0.4, 0.8, 1.2, 1.6]) {
            q.copy(p);
            q.y += h;
            if (tri.closestPointToPoint(q, nearest).distanceTo(q) < 0.33) {
              hits.set(Math.round(s), [lane, h]);
              break;
            }
          }
        }
      }
  }
  errors += hits.size;
  if (hits.size || !mesh.name.includes('林'))
    console.log(mesh.name, pos.count / 3, hits.size, JSON.stringify([...hits].slice(0, 25)));
}
console.log('侵入步道的米段数', errors);
if (errors) process.exitCode = 1;
