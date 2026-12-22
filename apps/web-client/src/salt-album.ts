import { localPhotos } from '../../../packages/ui-hud/src/studio';

export type SaltPhoto = { user: string; file: Blob; date: string };

// 沿用摄影相册的单笔事务、玩家分区和十二张上限。
export async function addSaltPhoto({ user, file, date }: SaltPhoto) {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  await localPhotos(user, { user, url, title: '白沙湾 · 盐画', date });
}
