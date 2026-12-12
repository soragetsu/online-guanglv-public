import * as THREE from 'three';

type Section = { point: THREE.Vector3; right: THREE.Vector3; halfWidth: number; caveFactor: number };
const V = THREE.Vector3;
const { sin, cos, PI } = Math;

export function growBanks(root: THREE.Group, rows: Section[], stone: THREE.Material) {
  let seed = 724;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const positions: number[] = [],
    colors: number[] = [];
  function tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tint: THREE.Color) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
  }
  const rock = new THREE.IcosahedronGeometry(1, 1).getAttribute('position');
  function boulder(p: THREE.Vector3, w: number, h: number, color: number) {
    const base = new THREE.Color(color);
    function vertex(i: number) {
      const v = new V().fromBufferAttribute(rock, i);
      v.x += 0.14 * sin(v.y * 7 + v.z * 4);
      return v.multiply(new V(w, h, w * 0.88)).add(p);
    }
    for (let i = 0; i < rock.count; i += 3) {
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + 2);
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      tri(
        a,
        b,
        c,
        base
          .clone()
          .multiplyScalar(0.16 + Math.max(0, normal.y * 0.62 + normal.x * 0.28) + random() * 0.09),
      );
    }
  }
  // 每片叶子沿中脉弯折，两侧受光不同。
  function crown(p: THREE.Vector3, size: number, count: number, base: number, fern = false) {
    for (let n = 0; n < count; n++) {
      const angle = random() * PI * 2;
      const dir = new V(cos(angle), 0, sin(angle));
      const across = new V(-dir.z, 0, dir.x);
      const length = size * (0.55 + 0.6 * random());
      const rise = 0.18 + random() * 0.82;
      const tint = new THREE.Color(base).multiplyScalar(0.36 + random() * 0.95);
      let prev = p;
      const segments = fern ? 10 : 3;
      for (let j = 1; j <= segments; j++) {
        const u = j / segments;
        const tip = p.clone().addScaledVector(dir, length * u);
        tip.y += length * (rise * u + 0.27 * sin(PI * u) - 0.39 * u * u);
        for (const side of [-1, 1]) {
          const edge = prev
            .clone()
            .lerp(tip, 0.5)
            .addScaledVector(
              across,
              side * length * (fern ? 0.16 : 0.19) * sin((PI * (j - 0.5)) / segments),
            );
          edge.y -= length * 0.046;
          if (fern) edge.addScaledVector(dir, 0.09 * length);
          const col = tint.clone().multiplyScalar((0.45 + 0.68 * u) * (side === 1 ? 1 : 0.73));
          tri(prev, tip, edge, col);
          if (!fern && j < segments) {
            const next = tip.clone().addScaledVector(across, side * length * 0.15);
            next.y -= length * 0.046;
            tri(edge, tip, next, col);
            tri(edge, next, prev, col);
          }
        }
        prev = tip;
      }
    }
  }
  for (let i = 0; i < rows.length; i += 2) {
    const r = rows[i],
      t = i / (rows.length - 1);
    for (const side of [-1, 1]) {
      if (side === 1 && (t < 0.085 || (t > 0.83 && t < 0.934))) continue;
      const bank = r.point.clone().addScaledVector(r.right, side * (r.halfWidth + 0.55));
      const cave = i >= 231 && i <= 379;
      const width = 0.7 + random() * 0.92;
      bank.addScaledVector(r.right, side * (0.28 * sin(i * 0.35) + random() * 0.4));
      if (!cave && i % 4 === 0) {
        const low = bank.clone().addScaledVector(r.right, -side * 0.94);
        low.y += 0.45;
        crown(low, 0.89, 9, i % 8 === 0 ? 0x538b38 : 0x719840, true);
      }
      boulder(bank, width, 0.55 + random() * 1.3, cave ? 0x184360 : 0x738075);
      if (cave) {
        const roof = r.point.clone().addScaledVector(r.right, side * (1.35 + random() * 2.25));
        roof.y += 8.2 + sin(i * 0.09);
        boulder(roof, 1.12 + random() * 0.75, 1.6 + random() * 1.85, 0x15364b);
        continue;
      }
      if (i % 4 === 0) {
        const shrub = bank.clone();
        shrub.y += 0.85;
        crown(shrub, 1.15, 14, random() > 0.5 ? 0x739733 : 0x347343, i % 12 === 0);
      }
      if (i % 6 === 0) {
        const high = bank.clone().addScaledVector(r.right, side * 1.85);
        high.y += 2.1 + random() * 1.2;
        boulder(high, 2.2, 3.6, 0x556251);
        for (let j = 0; j < 7; j++) {
          const leaf = high.clone().addScaledVector(r.right, -side * 1.8);
          leaf.y += random() * 4 - 1;
          leaf.z += random() * 2 - 1;
          crown(leaf, 1 + random(), 9, j % 2 ? 0x477620 : 0x226443);
        }
        if (Math.abs(bank.z + 52) < 9) continue;
        high.y += 4;
        for (let j = 0; j < 8; j++) {
          const branch = high.clone().add(new V(random() * 4 - 2, random() * 4, random() * 4 - 2));
          boulder(branch, 2.3, 1.8, 0x305929);
          crown(branch, 3.45, 24, j % 2 ? 0x568629 : 0x275a31);
        }
        for (let j = 0; j < 6; j++) {
          const vine = high.clone().addScaledVector(r.right, -side * (1.7 + random()));
          vine.z += random() * 2;
          const end = vine.clone();
          end.y -= 2 + random() * 4;
          tri(vine, end, end.clone().add(new V(0.035, 0, 0.04)), new THREE.Color(0x32451e));
          for (let k = 0; k < 6; k++) crown(end.clone().lerp(vine, random()), 0.27, 3, 0x598533);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, stone);
  mesh.userData.visualRole = 'skip-enhancer';
  root.add(mesh);
}
