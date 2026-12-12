import * as T from 'three';

// 以顶点色烘焙胶筏、救生衣和船桨，分别独立绘制，避免为每根抓绳单独提交。
function batch(name: string) {
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  function add(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const c = new T.Color(color);
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const a = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < (g.index?.count ?? a.count); i++) {
      const j = g.index?.getX(i) ?? i;
      positions.push(a.getX(j), a.getY(j), a.getZ(j));
      colors.push(c.r, c.g, c.b);
      normals.push(n.getX(j), n.getY(j), n.getZ(j));
    }
    g.dispose();
  }
  function mesh() {
    const geom = new T.BufferGeometry();
    for (const [key, buffer] of Object.entries({
      position: positions,
      color: colors,
      normal: normals,
    }))
      geom.setAttribute(key, new T.Float32BufferAttribute(buffer, 3));
    const m = new T.Mesh(geom, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }));
    m.name = name;
    m.userData.visualRole = 'skip-enhancer';
    return m;
  }
  return { add, mesh };
}
const V = T.Vector3,
  dark = 0x123345;
export function createRaftModel(passenger = true, tint = 0xffb525, local = false) {
  const root = new T.Group(),
    hull = batch('hull');
  const ring = new T.CatmullRomCurve3(
    [
      [-0.81, 0.3, 0.83],
      [-0.81, 0.3, -0.83],
      [-0.59, 0.36, -1.27],
      [0, 0.41, -1.41],
      [0.59, 0.36, -1.27],
      [0.81, 0.3, -0.83],
      [0.81, 0.3, 0.83],
      [0.59, 0.34, 1.24],
      [0, 0.36, 1.37],
      [-0.59, 0.34, 1.24],
    ].map((v) => new V(...v)),
    true
  );
  hull.add(new T.TubeGeometry(ring, 56, 0.307, 12, true), tint);
  hull.add(new T.BoxGeometry(1.43, 0.16, 2.38), 0x185b88, 0, 0.15);
  for (const z of [-0.82, 0.25])
    hull.add(new T.CylinderGeometry(0.16, 0.16, 1.26, 10), 0x227cb5, 0, 0.34, z, 0, 0, Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const z of [-0.75, -0.68, 0.54, 0.61])
      hull.add(
        new T.CylinderGeometry(0.314, 0.314, 0.044, 16),
        dark,
        side * 0.808,
        0.3,
        z,
        Math.PI / 2
      );
    const rope = new T.CatmullRomCurve3(
      [-0.76, -0.35, 0, 0.27, 0.58].map(
        (z, i) => new V(side * (0.92 + (i % 2) * 0.11), 0.59 - (i % 2) * 0.065, z)
      )
    );
    hull.add(new T.TubeGeometry(rope, 16, 0.019, 6), 0xf3ece0);
    for (const z of [-1.38, 1.34])
      hull.add(new T.BoxGeometry(0.06, 0.09, 0.09), dark, side * 0.18, 0.686, z);
  }
  hull.add(new T.CylinderGeometry(0.028, 0.028, 0.41, 8), dark, 0, 0.726, -1.38, 0, 0, Math.PI / 2);
  root.add(hull.mesh());
  if (!passenger) return root;
  const pivot = batch('paddle');
  pivot.add(new T.CylinderGeometry(0.023, 0.023, 2.68, 8), 0xe8f3eb, 0, 0, 0, 0, 0, Math.PI / 2);
  const vest = batch('vest'),
    rider = batch('rider');
  for (const s of [-1, 1]) {
    pivot.add(new T.SphereGeometry(1, 12, 6).scale(0.36, 0.12, 0.028), 0x1297c9, s * 1.55);
    pivot.add(
      new T.CylinderGeometry(0.028, 0.028, 0.21, 8),
      dark,
      s * 0.32,
      0,
      0,
      0,
      0,
      Math.PI / 2
    );
    vest.add(
      new T.CapsuleGeometry(0.127, 0.29, 4, 8).scale(1.06, 1, 1.49),
      0xff6020,
      s * 0.122,
      0.86,
      0.23
    );
    vest.add(new T.BoxGeometry(0.12, 0.081, 0.383), 0xffea97, s * 0.122, 0.982, 0.23);
    rider.add(
      new T.CapsuleGeometry(0.065, 0.37, 4, 8),
      0x225779,
      s * 0.135,
      0.529,
      -0.076,
      Math.PI / 2
    );
  }
  for (const y of [0.74, 0.86]) vest.add(new T.BoxGeometry(0.48, 0.041, 0.393), dark, 0, y, 0.23);
  rider.add(new T.SphereGeometry(0.18, 10, 8), 0xffbb82, 0, 1.254, 0.21);
  rider.add(new T.SphereGeometry(0.195, 10, 6, 0, Math.PI * 2, 0, 1.69), 0xffcf3d, 0, 1.297, 0.21);
  const paddle = pivot.mesh();
  paddle.position.set(0, 0.88, -0.21);
  root.add(vest.mesh(), rider.mesh(), paddle);
  if (!local) {
    // 远端手臂直接连接肩点与动态握把，船桨倾斜时手不会脱离桨杆。
    const sleeves = [-1, 1].map((side) => {
      const arm = new T.Mesh(
        new T.CapsuleGeometry(0.07, 0.86, 3, 7),
        new T.MeshStandardMaterial({ color: 0x2680a4 })
      );
      arm.name = '袖口';
      root.add(arm);
      return { arm, shoulder: new V(0.195 * side, 1.01, 0.196), grip: new V(0.32 * side, 0, 0) };
    });
    const up = new V(0, 1, 0),
      axis = new V();
    root.userData.syncPaddler = (near = true) => {
      for (const { arm, shoulder, grip } of sleeves) {
        arm.visible = near;
        if (!near) continue;
        axis.copy(grip).applyQuaternion(paddle.quaternion).add(paddle.position).sub(shoulder);
        arm.position.copy(shoulder).addScaledVector(axis, 0.5);
        arm.scale.y = axis.length();
        arm.quaternion.setFromUnitVectors(up, axis.normalize());
      }
      paddle.visible = near;
    };
    root.userData.syncPaddler();
  }
  return root;
}
