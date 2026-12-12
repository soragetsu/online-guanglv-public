import React, { useEffect, useState } from 'react';
import type { PhotoFilterId } from '@guanglv/shared-protocol';
import { PHOTO_FILTER_CSS } from '../postcard-composer';

type Slot = 'river' | 'valley' | 'fern';
const key = (user: string, slot: Slot) => `guanglv:jingxi:${user}:${slot}`;
const session = new Map<string, string>();

export function canyonPhoto(user: string, slot: Slot) {
  const id = key(user, slot);
  if (session.has(id)) return session.get(id);
  try {
    const url = localStorage.getItem(id);
    if (url?.startsWith('data:image/jpeg;base64,')) {
      session.set(id, url);
      return url;
    }
  } catch {
    // 隐私浏览允许仅在本次会话中收集照片。
  }
}

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// 仅保存玩家本机实拍缩略图。画幅完整保留，避免裁掉边缘同行者。
export async function saveCanyonPhoto(
  user: string,
  slot: 'river' | 'valley',
  frame: string,
  filter: PhotoFilterId,
  fern: boolean
) {
  const image = await load(frame);
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.filter = PHOTO_FILTER_CSS[filter];
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.89);
  const slots: Slot[] = fern ? [slot, 'fern'] : [slot];
  let persisted = true;
  for (const id of slots) {
    session.set(key(user, id), url);
    try {
      localStorage.setItem(key(user, id), url);
    } catch {
      persisted = false;
    }
  }
  return { paired: !!(canyonPhoto(user, 'river') && canyonPhoto(user, 'valley')), persisted };
}

async function compose(river: string, valley: string) {
  const photos = await Promise.all([load(river), load(valley)]);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const height = 760;
  const widths = photos.map((img) => Math.round((height * img.width) / img.height));
  canvas.width = widths[0] + widths[1] + 120;
  canvas.height = height + 250;
  ctx.fillStyle = '#fbf6e9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#185449';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('穿山入谷  ·  靖西双峡', 48, 80);
  ctx.textAlign = 'right';
  ctx.font = '28px sans-serif';
  ctx.fillText('网上广旅   /   ' + new Date().toLocaleDateString('zh-CN'), canvas.width - 48, 76);
  ctx.textAlign = 'left';
  photos.forEach((photo, i) => {
    const x = i === 0 ? 48 : widths[0] + 72;
    ctx.drawImage(photo, x, 122, widths[i], height);
    ctx.fillStyle = '#b65935';
    ctx.fillRect(x, height + 162, 7, 36);
    ctx.fillStyle = '#185449';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(i === 0 ? '01   古龙山大峡谷' : '02   通灵大峡谷', x + 24, height + 192);
  });
  return canvas.toDataURL('image/jpeg', 0.94);
}

export function CanyonAlbum({ user, onVoucher }: { user: string; onVoucher: () => void }) {
  const river = canyonPhoto(user, 'river');
  const valley = canyonPhoto(user, 'valley');
  const fern = canyonPhoto(user, 'fern');
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    if (river && valley)
      void compose(river, valley)
        .then((result) => {
          if (active) setUrl(result);
        })
        .catch(() => setUrl(''));
    return () => {
      active = false;
    };
  }, [river, valley]);
  return (
    <section className="mb-4 rounded-2xl border border-emerald-800/20 bg-[#faf6ec] p-4 text-xs text-teal-950">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">靖西双峡 · 旅行相册</strong>
        <button onClick={onVoucher} className="font-bold text-teal-700">
          一键游广西 · 模拟体验券 →
        </button>
      </div>
      {url ? (
        <a href={url} download="靖西双峡纪念明信片.jpg">
          <img className="mb-2 w-full rounded-lg" src={url} alt="靖西双峡纪念明信片" />
          <strong className="text-teal-700">保存双峡纪念明信片 ↓</strong>
        </a>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {[river, valley].map((src, i) => (
            <div
              key={i}
              className="flex h-24 items-center justify-center rounded-lg border border-dashed border-teal-800/25 bg-white/60"
            >
              {src ? (
                <img
                  className="h-full w-full object-contain"
                  src={src}
                  alt={i ? '通灵实拍' : '古龙山实拍'}
                />
              ) : i ? (
                '待拍 · 通灵林径'
              ) : (
                '待拍 · 古龙山河谷'
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] text-teal-800">
        两地各拍一张即可合成。相册仅在本机保留各地最近一次实拍。
      </p>
      {fern ? (
        <details className="mt-3">
          <summary className="cursor-pointer font-bold">桫椤 · 已收录实拍图鉴</summary>
          <img src={fern} className="my-2 max-h-52 rounded-lg" alt="桫椤树冠" />
          <p>
            观察树干上旧叶脱落留下的痕迹，再沿树干向上看，羽状叶在顶端展开成伞，嫩叶仍卷成拳形。
          </p>
        </details>
      ) : (
        <p className="mt-2">图鉴线索 · 在通灵林下拍到桫椤的完整伞冠。</p>
      )}
    </section>
  );
}
