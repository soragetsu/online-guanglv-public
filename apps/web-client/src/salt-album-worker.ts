import { addSaltPhoto, type SaltPhoto } from './salt-album';

self.onmessage = async (event: MessageEvent<SaltPhoto>) => {
  try {
    await addSaltPhoto(event.data);
    self.postMessage(true);
  } catch {
    self.postMessage(false);
  }
};

// 先确认脚本已加载，主线程再交付照片，避免启动失败时重复入册。
self.postMessage('ready');
