import * as T from 'three';

// 以区域为单位合并静态饰件，把自发光部分放入第二个绘制组。
export function districtBatch(glowColors: number[] = [], sectionLength?: number) {
  function createSection() {
    return {
      positions: [] as number[], normals: [] as number[], colors: [] as number[],
      indices: [] as number[], accents: [] as number[],
    };
  }
  const sections = new Map<number, ReturnType<typeof createSection>>();
  const cube = new T.BoxGeometry(),
    disk = new T.CylinderGeometry(1, 1, 1, 48);
  const twig = new T.CylinderGeometry(0.65, 1, 1, 7),
    leaf = new T.IcosahedronGeometry(1, 0);
  const m = new T.Matrix4(),
    n = new T.Matrix3(),
    v = new T.Vector3(),
    col = new T.Color();
  const q = new T.Quaternion(),
    axis = new T.Vector3(0, 1, 0);
  function add(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
    rotation?: T.Quaternion,
  ) {
    // 按构件中心归段，包围球按完整顶点计算，跨界的灯串、屋檐不会被切断。
    const key = sectionLength ? Math.floor(z / sectionLength) : 0;
    let section = sections.get(key);
    if (!section) {
      section = createSection();
      sections.set(key, section);
    }
    const { positions, normals, colors, indices, accents } = section;
    m.compose(v.set(x, y, z), rotation ?? q.setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(w, h, d));
    n.getNormalMatrix(m);
    col.setHex(color);
    const base = positions.length / 3;
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
      positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(n);
      // 叶簇使用偏向天空的法线，模拟透过叶片的散射光。
      if (g === leaf || g === twig) {
        v.y = v.y * 0.6 + 0.68;
        v.normalize();
      }
      normals.push(v.x, v.y, v.z);
      colors.push(col.r, col.g, col.b);
    }
    const target = color === 0xffdf92 || color === 0xbcefff || glowColors.includes(color) ? accents : indices;
    for (let i = 0; i < (g.index?.count ?? g.attributes.position.count); i++)
      target.push(base + (g.index?.getX(i) ?? i));
  }
  function buildGeometry({ positions, normals, colors, indices, accents }: ReturnType<typeof createSection>) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices.concat(accents));
    if (indices.length) geometry.addGroup(0, indices.length, 0);
    if (accents.length) geometry.addGroup(indices.length, accents.length, 1);
    return geometry;
  }
  function finish(name: string) {
    for (const g of [cube, disk, twig, leaf]) g.dispose();
    const materials = [
      new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x19160f }),
      new T.MeshBasicMaterial({ vertexColors: true }),
    ];
    // 空区域仍返回可设置材质的网格。
    if (!sections.size) sections.set(0, createSection());
    const parts = Array.from(sections.values(), section => {
      const mesh = new T.Mesh(buildGeometry(section), materials);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
    const [root, ...rest] = parts;
    for (const part of rest) root.add(part);
    return root;
  }
  return { add, cube, disk, twig, leaf, q, axis, finish };
}
