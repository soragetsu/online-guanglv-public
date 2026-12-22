// 从盐层高度生成粗盐晶面、散落细粒和斜照下的阴影。固定种子使同一筐盐每次导出一致。
export function crystallize(mask: ImageData) {
  const { width, height, data } = mask;
  let seed = 47;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  }
  const relief = new Float32Array(width * height);
  const facets = new Uint8Array(relief.length);
  function grain(x: number, y: number, size: number, base: number) {
    const angle = random() * Math.PI;
    const c = Math.cos(angle) / size, s = Math.sin(angle) / size;
    const brightness = 150 + random() * 105;
    const radius = Math.ceil(size * 1.38);
    x = Math.round(x);
    y = Math.round(y);
    if (x < radius || x >= width - radius || y < radius || y >= height - radius) return;
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        const u = Math.abs(i * c + j * s), v = Math.abs(j * c - i * s) * 1.25;
        const edge = Math.max(u, v, (u + v) * .61);
        if (edge > 1) continue;
        const h = base + size * (1.45 - .46 * edge - Math.max(0, edge - .55) * 1.65);
        const k = (j + y) * width + i + x;
        if (h <= relief[k]) continue;
        relief[k] = h;
        facets[k] = brightness;
      }
    }
  }
  // 在轮廓两侧自然撒出稀疏晶粒，厚处叠放多层，薄处能透出底板。
  for (let y = 20; y < height - 20; y++) {
    for (let x = 20; x < width - 20; x++) {
      const k = y * width + x;
      const density = data[k * 4] / 255;
      if (!density || random() > density * .35) continue;
      const reach = random() ** 6 * 24 + 2;
      const px = x + (random() - .5) * reach * 2;
      const py = y + (random() - .5) * reach * 2;
      const amount = data[(Math.round(py) * width + Math.round(px)) * 4] / 255;
      const pile = amount * (4 + 1.2 * Math.sin(x * .14 + Math.cos(y * .1)));
      grain(px, py, .65 + random() ** 1.4 * (1.6 + density * 1.25), pile);
    }
  }
  for (let i = 0; i < 2600; i++) {
    const x = random() * width;
    const y = random() * height;
    grain(x, y, .35 + random() ** 7 * 2.1, 0);
  }
  // 左上方暖光。投影在空隙里连成深色凹槽，晶粒朝光面接近纯白。
  for (let y = 0; y < height; y++) {
    const streak = Math.sin(y * .42) * 1.3 + random() * 2;
    for (let x = 0; x < width; x++) {
      const k = y * width + x;
      const h = relief[k];
      const falloff = 1 - .36 * ((x / width - .4) ** 2 + (y / height - .32) ** 2);
      const slate = (streak + random() * 11 + 5 * Math.sin(x * .008 + Math.sin(y * .024))) * falloff;
      let shadow = 0;
      if (x > 12 && y > 12) {
        for (let d = 1; d <= 10; d += 2) {
          const depth = relief[k - d * width - Math.ceil(d * .76)] - h - d * .69;
          shadow = Math.max(shadow, depth);
        }
      }
      const shade = 1 - Math.min(.76, shadow * .18);
      const p = k * 4;
      if (h === 0) {
        data[p] = (14 * falloff + slate * .69) * shade;
        data[p+1] = (39 * falloff + slate) * shade;
        data[p+2] = (46 * falloff + slate * 1.05) * shade;
      } else {
        const slope = relief[k + 1] + relief[k + width] - relief[k - 1] - relief[k - width];
        const light = Math.max(-85, Math.min(103, slope * 14));
        const value = (facets[k] + light + random() * 19) * (.5 + .5 * shade);
        data[p] = value + light * .22;
        data[p+1] = value * .94 + 15;
        data[p+2] = value * .86 + 27 - light * .21;
      }
    }
  }
  return mask;
}
