import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { localPhotos } from '@guanglv/ui-hud';
import { compose, drawStroke, finishArt, makeMask } from './bay-art';
import { crystallize } from './salt-crystals';
import { newDraft, openDraft, openPortrait, tools, type Draft, type Point, type Stroke, type Tool, type Workshop } from './bay-draft';

const tabs = ['选底稿', '作画', '装帧', '相册'] as const;
type Tab = typeof tabs[number];

function usePainting(draft: Draft, map: Workshop['map'], photo?: HTMLImageElement) {
  const image = useRef<HTMLCanvasElement>(null);
  const art = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1440;
    canvas.height = 960;
    return canvas;
  }, []);
  const [ready, setReady] = useState(false);
  const [pixels, setPixels] = useState<ImageData>();
  useLayoutEffect(() => {
    setReady(false);
    // 只把几何和笔触送入后台。连续落笔时丢弃过期结果，只展示最新一幅。
    let live = true;
    let worker: Worker | undefined;
    function show(result: ImageData) {
      worker?.terminate();
      if (!live) return;
      setPixels(result);
      setReady(true);
    }
    try {
      worker = new Worker(new URL('./salt-worker.ts', import.meta.url));
      worker.onmessage = (e: MessageEvent<ImageData>) => show(e.data);
      worker.onerror = () => { if (live) show(crystallize(makeMask(draft, map))); };
      if (typeof OffscreenCanvas !== 'undefined') {
        worker.postMessage({ draft: { ...draft, photo: undefined, undone: [] }, map });
      } else {
        const mask = makeMask(draft, map);
        worker.postMessage(mask, [mask.data.buffer]);
      }
    } catch { show(crystallize(makeMask(draft, map))); }
    return () => {
      live = false;
      worker?.terminate();
    };
  }, [draft.segments, draft.selected, draft.source, draft.salt, draft.zoom, draft.strokes, draft.routeVisible, map]);

  useLayoutEffect(() => {
    if (!pixels || !ready) return;
    const g = art.getContext('2d', { willReadFrequently: true })!;
    g.putImageData(pixels, 0, 0);
    finishArt(g, draft);
    compose(image.current!.getContext('2d', { willReadFrequently: true })!, art, draft, photo);
  }, [draft, pixels, ready, map, photo, art]);
  return { image, ready };
}

function DrawingLayer({ tool, done, ready }: { tool: Tool; done: (s: Stroke) => void; ready: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ id: number; stroke: Stroke } | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  function finish() {
    const current = active.current;
    if (!current) return;
    window.clearInterval(timer.current);
    active.current = undefined;
    done(current.stroke);
  }
  useEffect(() => {
    window.addEventListener('blur', finish);
    document.addEventListener('visibilitychange', finish);
    return () => {
      window.removeEventListener('blur', finish);
      document.removeEventListener('visibilitychange', finish);
      window.clearInterval(timer.current);
    };
  }, [done]);
  useLayoutEffect(() => {
    if (ready && !active.current) canvas.current!.getContext('2d')!.clearRect(0, 0, 1440, 960);
  }, [ready]);
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const current = active.current;
    if (!current || current.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return finish();
    const point: Point = [Math.round((e.clientX - rect.left) * 1440 / rect.width),
      Math.round((e.clientY - rect.top) * 960 / rect.height)];
    if (point[0] < 0 || point[0] > 1440 || point[1] < 0 || point[1] > 960) return finish();
    const points = current.stroke.points;
    const last = points[points.length - 1];
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < 2) return;
    const g = e.currentTarget.getContext('2d')!;
    if (['贝壳', '灯塔', '海星'].includes(tool)) {
      g.clearRect(0, 0, 1440, 960);
      points.length = 0;
    }
    points.push(point);
    drawStroke(g, { tool, points: points.slice(-2) }, true);
  }
  return <canvas width={1440} height={960} ref={canvas} aria-label="盐画操作区"
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (active.current || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      active.current = { id: e.pointerId, stroke: { tool, points: [] } };
      move(e);
      if (tool === '倒盐' && active.current) {
        let i = 0;
        timer.current = window.setInterval(() => {
          const stroke = active.current?.stroke;
          if (!stroke || ++i > 36) return window.clearInterval(timer.current);
          const points = stroke.points;
          const [x, y] = points[points.length - 1];
          const angle = i * 2.4;
          const p: Point = [Math.round(x + Math.cos(angle) * i * 2), Math.round(y + Math.sin(angle) * i * 2)];
          points.push(p, [x, y]);
          drawStroke(canvas.current!.getContext('2d')!, { tool, points: [p] }, true);
        }, 60);
      }
    }} onPointerMove={move} onLostPointerCapture={e => {
      if (active.current?.id === e.pointerId) finish();
    }} />;
}

export default function WorkshopEditor({ art, close, save }: {
  art: Workshop; close: () => void; save: (canvas: HTMLCanvasElement, notify: (text: string) => void) => Promise<void>;
}) {
  const [store] = useState(() => openDraft(art.user));
  const [portrait] = useState(() => openPortrait(art.user));
  const [draft, setDraft] = useState(() => store.value ?? newDraft(art));
  const [tab, setTab] = useState<Tab>(draft.paper || !draft.routeVisible ? '装帧' : '选底稿');
  const [tool, setTool] = useState<Tool>('倒盐');
  const [notice, setNotice] = useState('');
  const [temporary, setTemporary] = useState(store.temporary);
  const [photo, setPhoto] = useState<HTMLImageElement>();
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<Awaited<ReturnType<typeof localPhotos>>>([]);
  const [current, setCurrent] = useState(0);
  const [albumStatus, setAlbumStatus] = useState('');
  const album = tab === '相册';
  const preview = photos[current];
  useEffect(() => {
    if (!album) return;
    let active = true;
    setAlbumStatus('正在读相册…');
    localPhotos(art.user).then(list => {
      if (!active) return;
      setPhotos(list);
      setAlbumStatus(list.length ? '' : '保存盐画或拍一张明信片后，就能在这里回看');
    }).catch(() => {
      if (active) setAlbumStatus('无法读取本机相册，请检查浏览器存储设置');
    });
    return () => {
      active = false;
      setPhotos([]);
      setCurrent(0);
    };
  }, [album, art.user]);
  const chosen = draft.photo ?? portrait.value;
  const selectedPhoto = draft.paper && !!draft.photo;
  const { image, ready } = usePainting(draft, art.map, selectedPhoto && photo?.src === chosen?.url ? photo : undefined);
  const changed = useRef(false);
  useLayoutEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock();
  }, []);
  useLayoutEffect(() => {
    if (changed.current) setTemporary(!store.save(draft));
    setNotice('');
  }, [draft]);
  useEffect(() => {
    if (!chosen) return;
    const img = new Image();
    img.onload = () => setPhoto(img);
    img.onerror = () => {
      setPhoto(undefined);
      setNotice('旅行照无法打开，请重新拍摄');
    };
    img.src = chosen.url;
    return () => { img.onload = img.onerror = null; };
  }, [chosen]);

  function edit(change: Partial<Draft>) {
    changed.current = true;
    setDraft(d => ({ ...d, ...change }));
  }
  const commit = React.useCallback((stroke: Stroke) => {
    if (!stroke.points.length) return;
    changed.current = true;
    setDraft(d => ({ ...d, strokes: [...d.strokes, stroke], undone: [] }));
  }, []);
  const { source, selected, strokes, undone } = draft;
  const isMap = source !== '馆藏' && source !== '空板';
  const modes = ['足迹', '航迹', '叠加', '馆藏', '空板'] as const;
  const fresh = useMemo(() => draft.date !== art.date ||
    (draft.segments !== art.segments && JSON.stringify(draft.segments) !== JSON.stringify(art.segments)),
    [draft.date, draft.segments, art]);
  const segments = draft.segments.map((s, i) => ({ i, label: s.mode === 'walk' ? '足迹' : '航迹' }));
  const hasBoth = new Set(segments.map(s => s.label)).size === 2;
  const materials = art.materials.slice();
  if (draft.salt && !materials.some(m => m.id === draft.salt!.id)) materials.push(draft.salt);
  function select(source: Draft['source']) {
    edit({ source, routeVisible: true, selected: segments.filter(s => source === '叠加' || s.label === source).map(s => s.i) });
  }
  function choice(label: string, on: boolean, action: () => void, disabled = false) {
    return <button key={label} aria-pressed={on} onClick={action} disabled={disabled}>{label}</button>;
  }
  const hints: Record<Tool, string> = {
    倒盐: '按住倒盐，拖动铺开。缺盐时再倒一层。',
    细刷: '沿着路线扫开盐粒，露出深色底板。',
    刻字: '在盐面上写字，指尖会留下一道细槽。',
    贝壳: '点一下盖贝壳，拖动可调整落点。',
    海星: '点一下盖海星，拖动可调整落点。',
    灯塔: '点一下盖灯塔，拖动可调整落点。',
  };
  const hint = tab === '作画' ? hints[tool] : tab === '装帧' ? '预览即成品，保存为 1440 × 960 PNG。'
    : isMap ? '虚线是足迹，实线是航迹。青圈出发，橙点抵达。' : '选好底稿，去作画加上自己的笔触。';
  return <section className="bay-workshop">
    {album && <div className="bay-album-preview">
      {preview && <img src={preview.url} alt={preview.title} />}
      <div role="status">{albumStatus || preview?.title}</div>
    </div>}
    <div className="bay-board" hidden={album}>
      <div className="bay-print-area">
        <canvas width={1440} height={960} ref={image} aria-label="盐画成品" />
        {tab === '作画' && <DrawingLayer tool={tool} done={commit} ready={ready} />}
      </div>
      <div role="status">{notice || (!ready ? '盐晶显影中…' : hint)}</div>
    </div>
    <aside>
      <header><strong>白沙湾 · 盐画工坊</strong><button data-key="KeyX" onClick={close}>离开 <kbd>X</kbd></button></header>
      <nav>{tabs.map(t => choice(t, tab === t, () => {
        setTab(t);
        setNotice('');
        if (t !== '相册' && t !== '装帧' && (draft.paper || !draft.routeVisible)) edit({ paper: false, routeVisible: true });
      }, saving))}</nav>
      <div className="bay-choices">
        {album && <div className="bay-thumbnails">
          {photos.map((item, index) => <button key={index} aria-pressed={index === current}
            onClick={() => setCurrent(index)}>
            <img src={item.url} alt={item.title + ' · ' + item.date} />
          </button>)}
        </div>}
        {tab === '选底稿' && <>
          {fresh && <button onClick={() => {
            const next = newDraft(art);
            edit({ date: next.date, segments: next.segments, selected: next.selected, source: next.source, routeVisible: true });
          }}>换用今天的新行程</button>}
          <h3>底稿</h3>
          <div>{modes.map(m => {
            const absent = (m === '足迹' || m === '航迹') && !segments.some(s => s.label === m);
            const both = m === '叠加' && !hasBoth;
            return choice(m, source === m, () => select(m), absent || both);
          })}</div>
          {isMap && <>
            <h3>路线 · {draft.date}</h3>
            <div>{segments.filter(s => source === '叠加' || s.label === source).map(({ i, label }) => {
              const active = selected.includes(i);
              return choice(label + ' ' + (i + 1), active, () => edit({
                selected: active ? selected.filter(n => n !== i) : [...selected, i], routeVisible: true,
              }), active && selected.length === 1);
            })}</div>
            <div>{choice('局部放大', draft.zoom, () => edit({ zoom: !draft.zoom }))}</div>
          </>}
          <h3>画框用盐</h3>
          <div>{choice('工坊样盐', !draft.salt, () => edit({ salt: undefined }))}
            {materials.map(m => choice(m.label, draft.salt?.id === m.id, () => edit({ salt: m })))}</div>
        </>}
        {tab === '作画' && <>
          <h3>手作</h3>
          <div>{tools.slice(0, 3).map(t => choice(t, tool === t, () => setTool(t)))}</div>
          <h3>压模</h3>
          <div>{tools.slice(3).map(t => choice(t, tool === t, () => setTool(t)))}</div>
          <h3>笔触</h3>
          <div><button disabled={!strokes.length} onClick={() => edit({ strokes: strokes.slice(0, -1), undone: [...undone, strokes[strokes.length - 1]] })}>撤销</button>
            <button disabled={!undone.length} onClick={() => edit({ strokes: [...strokes, undone[undone.length - 1]], undone: undone.slice(0, -1) })}>重做</button></div>
        </>}
        {tab === '装帧' && <>
          <h3>版式</h3>
          <div>{choice('整幅盐画', !draft.paper, () => edit({ paper: false }))}
            {choice('小报头版', draft.paper, () => edit({ paper: true }))}</div>
          <h3>印在画上</h3>
          <div>{choice('日期', draft.dateVisible, () => edit({ dateVisible: !draft.dateVisible }))}
            {isMap && choice('路线', draft.routeVisible, () => edit({ routeVisible: !draft.routeVisible }))}
            {draft.paper && choice('旅行照', !!selectedPhoto, () => edit({ photo: selectedPhoto ? undefined : portrait.value }), !selectedPhoto && !portrait.value)}
            {choice('黄鸭印', !!draft.duck, () => edit({ duck: draft.duck ? 0 : art.best }), !art.best && !draft.duck)}</div>
          {selectedPhoto && portrait.value && draft.photo?.id !== portrait.value.id &&
            <button onClick={() => edit({ photo: portrait.value })}>换用新旅行照</button>}
          {draft.paper && !chosen && <p>在白沙湾按下快门，就能选用旅行照。</p>}
          {!art.best && !draft.duck && <p>玩一次小黄鸭，把最佳秒数盖在画上。</p>}
        </>}
      </div>
      {album ? <footer>
        <small>本机最近 12 张</small>
        {preview && <a className="bay-save-photo" href={preview.url}
          download={preview.title + '-' + preview.date + '.png'}>另存原图</a>}
      </footer> : <footer>
        <small>{temporary || art.temporary || portrait.temporary ? '存储受限，部分内容仅本次游览可用' :
          changed.current || store.value ? '画稿已保存在本机' : '编辑后自动存稿'}</small>
        {tab !== '装帧' && <button className="bay-next" onClick={() => setTab(tab === '选底稿' ? '作画' : '装帧')}>
          {tab === '选底稿' ? '开始作画' : '预览成品'}　→</button>}
        {tab === '装帧' && <button className="bay-next" data-key="Enter" disabled={!ready || saving || (selectedPhoto && (!photo || photo.src !== chosen?.url))}
          onClick={async () => {
            setSaving(true);
            try { await save(image.current!, setNotice); }
            catch { setNotice('保存失败，画稿已保留，请重试'); }
            finally { setSaving(false); }
          }}>{saving ? '保存中…' : !ready ? '显影中…' : '保存盐画'} <kbd>Enter</kbd></button>}
      </footer>}
    </aside>
  </section>;
}
