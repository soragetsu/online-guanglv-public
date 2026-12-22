import { saltMask } from './salt-relief';
import { crystallize } from './salt-crystals';
import React, { useEffect, useRef, useState } from 'react';
import { useHudStore, useStudio } from '@guanglv/ui-hud';
import { addSaltPhoto, type SaltPhoto } from './salt-album';

import WorkshopEditor from './Workshop';
import type { Workshop } from './bay-draft';

async function saveToAlbum(photo: SaltPhoto) {
  // 相册每次写入都要反序列化旧照片。只把 Blob 传到后台，避免阻塞场景渲染。
  let worker: Worker | undefined;
  let submitted = false;
  try {
    const album = new Worker(new URL('./salt-album-worker.ts', import.meta.url));
    worker = album;
    await new Promise<void>((resolve, reject) => {
      album.onmessage = (event: MessageEvent<'ready' | boolean>) => {
        if (event.data === 'ready') {
          try {
            album.postMessage(photo);
            submitted = true;
          } catch (error) {
            reject(error);
          }
        } else if (event.data) resolve();
        else reject(new Error('相册写入失败'));
      };
      album.onerror = reject;
      album.onmessageerror = reject;
    });
  } catch (error) {
    if (submitted) throw error;
    return addSaltPhoto(photo);
  } finally {
    worker?.terminate();
  }
}

async function savePainting(canvas: HTMLCanvasElement, setNotice: (text: string) => void) {
  const user = useHudStore.getState().profile.userId;
  const file = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')).catch(() => null);
  if (!file) {
    setNotice('无法生成图片，请重试');
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = '白沙湾盐画-' + Date.now() + '.png';
  document.body.appendChild(link);
  try {
    link.click();
  } catch {
    setNotice('下载失败，请重试');
    return;
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  try {
    await saveToAlbum({ user, file, date: new Date().toISOString().replace(/[:.]/g, '-') });
    useStudio.setState(s => ({ revision: s.revision + 1 }));
    setNotice('已收入本机相册');
  } catch {
    setNotice('相册写入失败，可重试或保留下载文件');
  }
}


export default function SaltPrint({ art, close }: { art: Workshop; close: () => void }) {
  return <WorkshopEditor art={art} close={close} save={savePainting} />;
}

function useRelief(marks?: number[]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const target = canvas.current!;
    const mask = saltMask(marks ?? []);
    function present(pixels: ImageData) {
      const g = target.getContext('2d')!;
      g.putImageData(pixels, 0, 0);
      if (marks) {
        g.font = '26px serif';
        g.textAlign = 'right';
        g.fillStyle = '#dcc392';
        g.fillText('白沙湾 · 今天的海', 1350, 903);
      }
      setReady(true);
    }
    setReady(false);
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL('./salt-worker.ts', import.meta.url));
      worker.onmessage = (e: MessageEvent<ImageData>) => {
        present(e.data);
        worker?.terminate();
      };
      worker.onerror = () => {
        worker?.terminate();
        present(crystallize(mask));
      };
      worker.postMessage(mask);
    } catch {
      present(crystallize(mask));
    }
    return () => worker?.terminate();
  }, [marks]);
  return { canvas, ready };
}

export function SaltSketch({ fill }: { fill: number }) {
  const { canvas } = useRelief();
  return <div className="bay-sketch" aria-hidden>
    <canvas ref={canvas} width={1440} height={960} />
    <i style={{ transform: 'scaleX(' + (1 - fill) + ')' }} />
  </div>;
}

export function LighthousePrint({ marks, again, close }: {
  marks: number[]; again: () => void; close: () => void;
}) {
  const { canvas, ready } = useRelief(marks);
  const [notice, setNotice] = useState('');
  const [revealed, setRevealed] = useState(false);
  return <div className="salt-print bay-finish" onClick={() => setRevealed(true)}>
    <div className={'bay-art' + (ready && !revealed ? ' pouring' : '')} onAnimationEnd={() => setRevealed(true)}>
      <canvas ref={canvas} width={1440} height={960} aria-label="白沙湾 · 今天的海" />
    </div>
    <span role="status">{ready ? notice : '正在铺盐…'}</span>
    <div>
      <button data-key="Enter" disabled={!ready} onClick={() => savePainting(canvas.current!, setNotice)}>
        <kbd>Enter</kbd>保存盐画
      </button>
      <button data-key="KeyR" onClick={again}><kbd>R</kbd>再收一田</button>
      <button data-key="KeyX" onClick={close}><kbd>X</kbd>离开</button>
    </div>
  </div>;
}
