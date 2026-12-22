import { saltMask } from './salt-relief';
import type { Draft, Point, Stroke, Workshop } from './bay-draft';

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function line(g: Brush, points: Point[], width: number, color: string) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const p of points) g.lineTo(...p);
  if (points.length === 1) g.lineTo(points[0][0] + .1, points[0][1]);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

export function drawStroke(g: Brush, stroke: Stroke, preview = false) {
  const { tool, points } = stroke;
  g.save();
  g.lineJoin = g.lineCap = 'round';
  const dark = preview ? '#132d35' : '#000';
  const white = preview ? '#f6e9ce' : '#fff';
  if (tool === '倒盐') {
    line(g, points, 122, preview ? '#eee0c42b' : '#ffffff29');
    line(g, points, 96, '#fff8');
    line(g, points, 64, white);
  } else if (tool === '细刷' || tool === '刻字') {
    const width = tool === '细刷' ? 42 : 17;
    line(g, points, width + 10, preview ? '#eddbb6' : '#ddd');
    line(g, points, width, dark);
  } else {
    g.translate(...points[points.length - 1]);
    g.fillStyle = white;
    if (tool === '贝壳') {
      g.fill(new Path2D('M-26 53 Q-86 7 -69 -27 Q-61 -47 -45 -44 Q-32 -64 -18 -56 Q0 -75 18 -56 Q32 -64 45 -44 Q61 -47 69 -27 Q86 7 26 53 L35 65 H-35 Z'));
      for (let i = -2; i <= 2; i++) line(g, [[i * 5, 36], [i * 24, -43 + i * i * 6]], 7, dark);
    } else if (tool === '海星') {
      for (let i = 0; i < 5; i++) {
        g.rotate(Math.PI * .4);
        g.fill(new Path2D('M-28 -26 Q-12 -98 0 -90 Q10 -84 28 -26 L0 22 Z'));
        line(g, [[0, -62], [0, -29]], 7, dark);
      }
    } else {
      g.fill(new Path2D('M-42 58 L-27 -36 H27 L42 58 L78 74 H-78 Z M-39 -45 H39 V-54 H27 V-84 H-27 V-54 H-39 Z M-39 -90 L0 -115 L39 -90 Z'));
      g.fillStyle = dark;
      g.fillRect(-13, -79, 26, 21);
      g.fillRect(-37, -10, 74, 15);
      g.fillRect(-10, 33, 20, 27);
    }
  }
  g.restore();
}

// 纸面上方为北，右方为东。所有几何共享同一个正交变换。
function chart(d: Draft) {
  const segments = d.selected.map(i => d.segments[i]);
  let minX = -181, maxX = 181, minZ = -163, maxZ = 77;
  if (d.zoom && segments.length) {
    minX = minZ = Infinity;
    maxX = maxZ = -Infinity;
  }
  for (const segment of segments) {
    for (const [x, z] of segment.points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }
  const scale = Math.min(1180 / Math.max(24, maxX - minX), 600 / Math.max(20, maxZ - minZ));
  const project = ([x, z]: Point): Point => [720 + (x - (minX + maxX) / 2) * scale, 490 + (z - (minZ + maxZ) / 2) * scale];
  return { project, scale, segments };
}

function drawChart(g: Brush, d: Draft, map: Workshop['map']) {
  const { project, scale, segments } = chart(d);
  const coast = map.coast.map(project);
  g.save();
  g.beginPath();
  g.rect(74, 142, 1292, 698);
  g.clip();
  g.beginPath();
  g.moveTo(coast[0][0], 0);
  for (const p of coast) g.lineTo(...p);
  g.lineTo(coast[coast.length - 1][0], 0);
  g.fillStyle = '#070707';
  g.fill();
  // 潮线在岸外渐隐，主岸线仍贴合世界坐标。
  for (const offset of [48, 26]) {
    const tide = coast.map(([x, y]): Point => [x, y + offset + 5 * Math.sin(x / 42)]);
    line(g, tide, 6, offset === 48 ? '#383838' : '#656565');
  }
  line(g, coast, 10, '#999');
  for (const [x, z, radius] of map.islands) {
    g.beginPath();
    g.arc(...project([x, z]), radius * scale, 0, Math.PI * 2);
    g.fillStyle = '#252525';
    g.fill();
    g.lineWidth = 8;
    g.stroke();
  }
  const spit = map.sandbar.map(project);
  line(g, spit, Math.max(10, 1.4 * scale), '#aaa');
  line(g, spit, Math.max(2, .9 * scale), '#474747');
  if (d.routeVisible) {
    for (const s of segments) {
      const path = s.points.map(project);
      line(g, path, 44, '#000');
      if (s.mode === 'walk') g.setLineDash([4, 28]);
      line(g, path, 21, '#fff');
      g.setLineDash([]);
    }
  }
  g.restore();
}

export function makeMask(d: Draft, map: Workshop['map']) {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(1440, 960) : document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 960;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1440, 960);
  if (d.source === '馆藏') g.putImageData(saltMask(d.salt?.marks ?? []), 0, 0);
  else if (d.source !== '空板') drawChart(g, d, map);
  // 将这筐盐的四道实际耙痕沿画框上下铺开。
  if (d.salt) {
    const marks = d.salt.marks;
    for (let i = 0; i < 4; i++) {
      const points: Point[] = [];
      for (let x = 0; x < 64; x++) {
        const mark = marks[(6 + i * 11) * 64 + x];
        points.push([56 + x * 21, (i < 2 ? 42 : 901) + i % 2 * 15 + mark * .13]);
      }
      line(g, points, i % 2 ? 4 : 7, i % 2 ? '#666' : '#ccc');
    }
  }
  for (const stroke of d.strokes) drawStroke(g, stroke);
  return g.getImageData(0, 0, 1440, 960);
}

function label(g: Brush, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px "STSong", "SimSun", serif';
  g.textAlign = align;
  g.fillText(text, x, y);
}

export function finishArt(g: Brush, d: Draft) {
  const gold = '#efce91';
  g.save();
  g.strokeStyle = '#ceae74';
  g.lineWidth = 2;
  g.strokeRect(37, 29, 1366, 902);
  if (d.source !== '馆藏' && d.source !== '空板') {
    label(g, '白 沙 湾', 76, 122, 47, gold);
    label(g, '北  ↑', 1360, 118, 28, gold, 'right');
    const { project, segments } = chart(d);
    if (d.routeVisible) {
      for (const s of segments) {
        for (const end of [false, true]) {
          const [u, v] = project(s.points[end ? s.points.length - 1 : 0]);
          g.beginPath();
          g.arc(u, v, end ? 11 : 16, 0, Math.PI * 2);
          g.fillStyle = end ? '#ff805b' : '#112e36';
          g.fill();
          g.strokeStyle = end ? '#ffe5b2' : '#79e4d8';
          g.lineWidth = 6;
          g.stroke();
        }
      }
      let meters = 0;
      for (const { points } of segments) {
        for (let i = 1; i < points.length; i++) {
          meters += Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]);
        }
      }
      label(g, '约 ' + Math.round(meters) + ' 米    ○ 起点   ● 终点', 1348, 876, 24, gold, 'right');
    }
  }
  if (d.dateVisible && !d.paper) label(g, d.date.replace(/-/g, ' . '), 80, 876, 26, gold);
  if (d.salt) label(g, d.salt.label.split(' · ').slice(0, 2).join(' · '), 720, 876, 24, gold, 'center');
  g.restore();
}

export function compose(g: Brush, art: HTMLCanvasElement, d: Draft, photo?: HTMLImageElement) {
  const ink = '#163f43', red = '#ab4830';
  g.save();
  if (d.paper) {
    g.fillStyle = '#f6edda';
    g.fillRect(0, 0, 1440, 960);
    for (let i = 0; i < 16000; i++) {
      g.fillStyle = i % 2 ? '#62482613' : '#ffffff55';
      g.fillRect((i * 727) % 1440, (i * i * 17 + 31 * i) % 961, 2, 2);
    }
    label(g, '白沙湾小报', 53, 137, 110, ink);
    label(g, '海 盐 工 坊   ／   旅 行 特 刊', 1380, 78, 30, red, 'right');
    if (d.dateVisible) label(g, d.date.replace(/-/g, ' . '), 1380, 134, 34, ink, 'right');
    for (const y of [170, 184, 888]) line(g, [[52, y], [1388, y]], y === 170 ? 8 : 2, ink);
    if (photo) {
      g.drawImage(art, 52, 209, 965, 643);
      const scale = Math.min(340 / photo.width, 434 / photo.height);
      const w = photo.width * scale, h = photo.height * scale;
      const top = 209 + (434 - h) / 2;
      g.drawImage(photo, 1218 - w / 2, top, w, h);
      line(g, [[1048, top - 9], [1388, top - 9]], 2, ink);
      const caption = d.photo?.caption ?? '盐海读报';
      const [light, subject] = caption.split(' · ');
      label(g, subject || light || '海湾留影', 1047, top + h + 77, 53, ink);
      label(g, subject ? light + '  ·  白沙湾' : '白沙湾  ·  留影', 1049, top + h + 145, 33, red);
    } else {
      g.drawImage(art, 52, 208, 997, 665);
      label(g, '一 粒 盐', 1091, 389, 61, ink);
      label(g, '一 片 海', 1091, 493, 61, ink);
      label(g, '白沙湾手作盐画', 1094, 650, 37, red);
    }
    label(g, '广 旅    ·    白 沙 湾', 54, 935, 25, ink);
    if (d.salt) label(g, d.salt.label, 1380, 935, 24, ink, 'right');
  } else g.drawImage(art, 0, 0);
  if (d.duck > 0) {
    g.translate(d.paper ? 749 : 1280, d.paper ? 89 : 720);
    if (d.paper) g.scale(.78, .78);
    g.rotate(-.2);
    g.beginPath();
    g.arc(0, 0, 87, 0, Math.PI * 2);
    g.fillStyle = '#f7d67c';
    g.fill();
    g.strokeStyle = red;
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = red;
    g.fill(new Path2D('M-39 -31 L-56 -38 L-40 -44 A21 21 0 1 1 -5 -22 Q25 -30 43 -35 Q40 16 2 16 Q-36 17 -32 -19 Z'));
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(-29, -44, 4, 0, Math.PI * 2);
    g.fill();
    label(g, d.duck.toFixed(1) + ' 秒', 0, 54, 29, red, 'center');
  }
  g.restore();
}
