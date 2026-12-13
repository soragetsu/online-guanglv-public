import { create } from 'zustand';
import { PHOTO_FILTER_CSS } from './postcard-composer';
import type { PhotoFilterId } from './store';

export const films = {
  原色: '',
  邕城暖阳: 'sepia(.23) saturate(1.23) brightness(1.06)',
  漓江青绿: 'hue-rotate(16deg) saturate(1.25) contrast(.94)',
  骑楼夜色: 'brightness(1.24) saturate(1.36) contrast(1.09)',
  胶片旧梦: 'sepia(.55) saturate(.74) contrast(.88)',
};
export const neutral = {
  ev: 0, saturation: 100, roll: 0, aperture: 8, auto: true, focus: 8,
  film: '原色' as keyof typeof films,
  frame: 'card' as 'card' | 'clean' | 'wide',
};
export const useStudio = create(() => ({ ...neutral, depth: false, notice: '', revision: 0 }));

export function grading(settings: typeof neutral, filter: PhotoFilterId) {
  const base = settings.film === '原色' ? PHOTO_FILTER_CSS[filter] : films[settings.film];
  return [base === 'none' ? '' : base, 'brightness('+2**settings.ev+')', 'saturate('+settings.saturation+'%)'].join(' ').trim();
}

type Photo = { user: string; url: string; title: string; date: string };
// 每个玩家仅保留最近十二张，下载仍独立完成。
export async function localPhotos(user: string, add?: Photo): Promise<Photo[]> {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const request = indexedDB.open('guanglv-travel-photos',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('roll');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  try {
    return await new Promise<Photo[]>((resolve,reject)=>{
      const tx=db.transaction('roll', add?'readwrite':'readonly');
      const store=tx.objectStore('roll');
      const req=store.get(user);
      let list:Photo[]=[];
      req.onsuccess=()=>{
        list=req.result || [];
        if (add) {
          list=[add,...list].slice(0,12);
          store.put(list,user);
        }
      };
      tx.oncomplete=()=>resolve(list);
      tx.onabort=()=>reject(tx.error);
    });
  } finally { db.close(); }
}
