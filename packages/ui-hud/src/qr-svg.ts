/** 核销链接采用 QR 第 5 版、L 级纠错、字节模式、掩码 0。单块最多容纳 106 字节。 */
export function buildVoucherQrMatrix(payload: string): boolean[][] {
  const data = new TextEncoder().encode(payload);
  if (data.length > 106) return [];
  const bits: number[] = [];
  const push = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1);
  };
  push(4, 4);
  push(data.length, 8);
  for (const v of data) push(v, 8);
  push(0, 4);
  for (let i = 0; bits.length < 108 * 8; i++) push(i % 2 ? 0x11 : 0xec, 8);

  // 在 GF(256) 上计算 26 个里德–所罗门校验码字。
  function mul(a: number, b: number) {
    let value = 0;
    for (; b; b >>>= 1) {
      if (b & 1) value ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
    }
    return value;
  }
  const g = [1];
  for (let i = 0, root = 1; i < 26; i++, root = mul(root, 2)) {
    g.push(0);
    for (let j = g.length - 1; j > 0; j--) g[j] ^= mul(g[j - 1], root);
  }
  const remainder = Array<number>(26).fill(0);
  for (let i = 0; i < bits.length; i += 8) {
    const lead = bits.slice(i, i + 8).reduce((acc, bit) => acc * 2 + bit, 0) ^ remainder[0];
    for (let j = 0; j < 26; j++) remainder[j] = (remainder[j + 1] ?? 0) ^ mul(g[j + 1], lead);
  }
  for (const v of remainder) push(v, 8);

  const n = 37;
  const matrix = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null));
  for (let i = 0; i < n; i++) matrix[6][i] = matrix[i][6] = i % 2 === 0;
  for (const [x, y] of [[3,3],[n-4,3],[3,n-4]]) {
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      if (x+i < 0 || y+j < 0 || x+i >= n || y+j >= n) continue;
      const d = Math.max(Math.abs(i), Math.abs(j));
      matrix[y+j][x+i] = d === 3 || d < 2;
    }
  }
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    matrix[30+j][30+i] = Math.max(Math.abs(i),Math.abs(j)) !== 1;
  }
  // 两组格式信息与固定深色模块。
  const format = (i: number) => Boolean(0x77c4 & (1 << i));
  for (let i = 0; i < 8; i++) {
    matrix[i < 6 ? i : i + 1][8] = matrix[8][n - i - 1] = format(i);
  }
  for (let i = 8; i < 15; i++) {
    matrix[8][i === 8 ? 7 : 14-i] = matrix[n-15+i][8] = format(i);
  }
  matrix[n-8][8] = true;
  let index = 0;
  let upwards = true;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) {
      const y = upwards ? n-1-i : i;
      for (const x of [right,right-1]) {
        if (matrix[y][x] === null) matrix[y][x] = Boolean(bits[index++]) !== ((x+y)%2 === 0);
      }
    }
    upwards = !upwards;
  }
  return matrix.map(row => row.map(Boolean));
}
