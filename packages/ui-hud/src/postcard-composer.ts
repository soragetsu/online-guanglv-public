import { PHOTO_FILTER_CATALOG, type PhotoFilterId } from '@guanglv/shared-protocol';

export const PHOTO_FILTER_CSS: Record<PhotoFilterId, string> = Object.fromEntries(
  PHOTO_FILTER_CATALOG.map((f) => [f.id, f.cssFilter])
) as Record<PhotoFilterId, string>;

export interface PostcardComposeOptions {
  frameDataUrl: string;
  worldName: string;
  position: [number, number, number];
  logoUrl?: string;
  filter?: PhotoFilterId;
  color?: string;
  frame?: 'card' | 'clean' | 'wide';
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatTimestamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Composites a high-resolution cultural-tourism postcard PNG carrying:
 * - Captured 3D WebGL scene
 * - Real official Guanglv Group logo (/assets/logos/guanglv-group.png)
 * - World coordinates & timestamp
 * - "我在网上广旅打卡" signature & Qinglv souvenir postmark stamp
 */
export async function composePostcardPng(options: PostcardComposeOptions): Promise<string | null> {
  const [sceneImg, logoImg] = await Promise.all([
    loadImage(options.frameDataUrl),
    loadImage(options.logoUrl ?? '/assets/logos/guanglv-group.png'),
  ]);
  if (!sceneImg) return null;

  if (options.frame && options.frame !== 'card') {
    const canvas = document.createElement('canvas');
    canvas.width = sceneImg.naturalWidth;
    canvas.height = options.frame === 'wide'
      ? Math.min(sceneImg.naturalHeight, Math.round(canvas.width / 2.39)) : sceneImg.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.filter = options.color ?? 'none';
    context.drawImage(sceneImg, 0, (canvas.height - sceneImg.naturalHeight) / 2);
    return canvas.toDataURL('image/png');
  }
  const pad = 34;
  const footerH = 124;
  const photoW = Math.max(960, Math.min(1920, sceneImg.naturalWidth || 1280));
  const photoH = Math.round((photoW * (sceneImg.naturalHeight || 720)) / (sceneImg.naturalWidth || 1280));

  const canvas = document.createElement('canvas');
  canvas.width = photoW + pad * 2;
  canvas.height = photoH + pad + footerH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm ivory museum-grade postcard paper backdrop
  ctx.fillStyle = '#fcfbf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle decorative Qinglv outer hairline frame
  ctx.strokeStyle = 'rgba(13, 148, 136, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  // Draw captured 3D WebGL frame with optional photographic filter baked in
  ctx.save();
  ctx.filter = options.color ?? PHOTO_FILTER_CSS[options.filter ?? 'none'] ?? 'none';
  ctx.drawImage(sceneImg, pad, pad, photoW, photoH);
  ctx.restore();

  // Crisp subtle inner photo border
  ctx.strokeStyle = 'rgba(15, 41, 38, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, photoW, photoH);

  // Footer area: Official Logo + Check-in Copy + Coordinates + Timestamp + Souvenir Postmark
  const footerTop = pad + photoH;
  const centerY = footerTop + footerH * 0.5;

  let textStartX = pad + 8;
  if (logoImg && logoImg.naturalWidth > 0) {
    const targetH = 74;
    const targetW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
    ctx.drawImage(logoImg, pad + 6, centerY - targetH * 0.5, targetW, targetH);
    textStartX = pad + targetW + 28;

    // Vertical divider
    ctx.fillStyle = 'rgba(13, 148, 136, 0.25)';
    ctx.fillRect(pad + targetW + 16, centerY - 28, 2, 56);
  }

  // Main check-in tagline
  ctx.fillStyle = '#0f2926';
  ctx.font = '900 30px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('我在网上广旅打卡', textStartX, centerY - 16);

  // World name + live coordinates + timestamp
  const [px, , pz] = options.position;
  const coordStr = `📍 ${options.worldName}  ·  坐标 (${Math.round(px)}E, ${Math.round(-pz)}N)  ·  ${formatTimestamp(new Date())}`;
  ctx.fillStyle = '#476661';
  ctx.font = '600 17px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(coordStr, textStartX, centerY + 22);

  // Right-side Qinglv circular commemorative postmark stamp
  const stampX = canvas.width - pad - 68;
  const stampY = centerY;
  ctx.save();
  ctx.translate(stampX, stampY);
  ctx.rotate(-0.14);

  ctx.strokeStyle = '#0d9488';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#0f766e';
  ctx.font = '900 14px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('广西旅发', 0, -9);
  ctx.font = '700 11px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#d97706';
  ctx.fillText('文旅纪念章', 0, 11);
  ctx.restore();

  return canvas.toDataURL('image/png');
}
