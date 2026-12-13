import React, { useEffect, useState } from 'react';
import { PHOTO_FILTER_CATALOG, getCosmeticById } from '@guanglv/shared-protocol';
import { useHudStore } from '../store';
import { films, localPhotos, neutral, useStudio } from '../studio';
import type { PostcardOverlayProps } from './PostcardOverlay';

const tools = {
  镜头: 'M4 6L12 6L16 13M12 6L16 2M21 11L16 19L8 19M16 19L19 21M3 11L8 19L12 12M12 12L20 12M4 6L8 13L4 20M12 12L16 5',
  滤镜: 'M2 4H22V20H2ZM6 4V20M18 4V20M2 9H6M2 15H6M18 9H22M18 15H22',
  动作: 'M7 7a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M3 22Q3 14 12 14T21 22Z',
  构图: 'M2 2H22V22H2ZM9 2V22M15 2V22M2 9H22M2 15H22',
  相框: 'M2 4H22V20H2ZM2 17L9 10L15 17L18 14L22 18M17 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  相册: 'M6 6H22V21H6ZM2 17V2H18M6 18L11 12L16 17L19 14L22 17',
};
type Tab = keyof typeof tools;
function icon(tab:Tab) {
  return <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
    {tab==='镜头' && <circle cx="12" cy="12" r="10"/>}<path d={tools[tab]}/>
  </svg>;
}
function Range({label,value,min,max,step=1,unit='',change}:{
  label:string;value:number;min:number;max:number;step?:number;unit?:string;change:(n:number)=>void;
}) {
  return <label>{label}<input type="range" aria-label={label} min={min} max={max} step={step} value={value}
    onChange={e=>change(e.currentTarget.valueAsNumber)}/><output>{value}{unit}</output></label>;
}

export function StudioPanel(props:PostcardOverlayProps) {
  const [tab,setTab]=useState<Tab>('镜头');
  const s=useStudio();
  const set=useStudio.setState;
  const fov=useHudStore(h=>h.photoFov);
  const grid=useHudStore(h=>h.photoGridVisible);
  const pose=useHudStore(h=>h.photoPose);
  const filter=useHudStore(h=>h.photoFilter);
  const unlocked=useHudStore(h=>h.economy.unlockedItems);
  const world=useHudStore(h=>h.currentWorld?.shortName);
  const driving=useHudStore(h=>h.telemetry.mode==='driving');
  const user=useHudStore(h=>h.profile.userId);
  const last=useHudStore(h=>h.lastPostcardUrl);
  const [level,showLevel]=useState(true);
  const [photos,setPhotos]=useState<Awaited<ReturnType<typeof localPhotos>>>([]);
  useEffect(()=>{
    if(tab!=='相册')return;
    let live=true;
    localPhotos(user).then(list=>{if(live)setPhotos(list)}).catch(()=>set({notice:'浏览器未开放本机相册'}));
    return ()=>{live=false};
  },[tab,s.revision,user]);
  useEffect(()=>{
    if(!s.notice)return;
    const timer=setTimeout(()=>set({notice:''}),3000);
    return ()=>clearTimeout(timer);
  },[s.notice]);
  const store=useHudStore.getState();
  const reset=()=>{
    set(neutral);
    store.setPhotoFilter('none');
    store.setPhotoPose('stand');
    props.onChangePose('stand');
    props.onChangeFov(54);
  };
  return <section className="studio" aria-label="行旅摄影" onClick={e=>{
    if(e.target instanceof Element && e.target.closest('button') && e.detail) e.target.closest('button')?.blur();
  }}>

    <header><i className="sun-medal"/>行旅摄影 <small>{world}</small></header>
    <div className={'finder'+(grid?' thirds':'')}><i/>{level && <b style={{transform:'rotate('+s.roll+'deg)'}}>─── ◉ ───</b>}</div>
    <nav>{(Object.keys(tools) as Tab[]).slice(0,5).filter(k=>!driving || k!=='动作').map(k=><button key={k} aria-pressed={tab===k} onClick={()=>setTab(k)}>{icon(k)}{k}</button>)}</nav>
    <aside>
      <h2>{icon(tab)}{tab}{tab==='镜头'?'设置':''}</h2>
      {tab==='镜头' && <>
        <Range label="焦距" value={Math.round(12/Math.tan(fov*Math.PI/360))} min={14} max={45} unit=" mm" change={v=>props.onChangeFov(360/Math.PI*Math.atan(12/v))}/>
        {s.depth && <Range label="光圈" value={s.aperture} min={1.4} max={16} step={.1} change={aperture=>set({aperture})}/>}
        <Range label="曝光" value={s.ev} min={-2} max={2} step={.1} unit=" EV" change={ev=>set({ev})}/>
        <Range label="饱和度" value={s.saturation} min={0} max={200} change={saturation=>set({saturation})}/>
        <Range label="倾斜" value={s.roll} min={-45} max={45} unit="°" change={roll=>set({roll})}/>
        {s.depth && !s.auto && <Range label="对焦" value={s.focus} min={1} max={80} unit=" m" change={focus=>set({focus})}/>}
        <footer>{s.depth?<button aria-pressed={s.auto} onClick={()=>set({auto:!s.auto})}>{s.auto?(driving?'载具追焦':'人物追焦'):'手动对焦'}</button>:<small>提高画质可用景深</small>}<button onClick={reset}>↺ 重置</button></footer>
      </>}
      {tab==='滤镜' && <>
        {(Object.keys(films) as (keyof typeof films)[]).map(film=><button key={film} aria-pressed={s.film===film&&filter==='none'} onClick={()=>{store.setPhotoFilter('none');set({film})}}>
          <i style={{filter:films[film]}}/>{film}</button>)}
        {PHOTO_FILTER_CATALOG.filter(f=>f.id!=='none').map(f=>{
          const item=f.unlockItemId && getCosmeticById(f.unlockItemId);
          const locked=item && !unlocked.includes(item.id);
          return <button key={f.id} aria-pressed={filter===f.id} onClick={async()=>{
            if(locked && item && !await props.onPurchaseCosmetic?.(item.id))return;
            store.setPhotoFilter(f.id);set({film:'原色'});
          }}>{f.label}{locked&&item?' · 解锁 '+item.priceCoins+' 广旅币':''}</button>;
        })}
      </>}
      {tab==='动作' && (['stand','wave','cheer'] as const).map((p,i)=><button key={p} aria-pressed={pose===p} onClick={()=>{store.setPhotoPose(p);props.onChangePose(p)}}>{['站立','挥手','开心打卡'][i]}</button>)}
      {tab==='构图' && <>
        <button aria-pressed={grid} onClick={store.togglePhotoGrid}>九宫格</button>
        <button aria-pressed={level} onClick={()=>showLevel(!level)}>水平仪</button>
        <p>WASD 移动 · 拖动旋转 · 滚轮变焦<br/>E 上升 · Q 下降 · 回车拍照</p>
      </>}
      {tab==='相框' && (['card','clean','wide'] as const).map((frame,i)=><button key={frame} aria-pressed={s.frame===frame} onClick={()=>set({frame})}>{['旅行明信片 · 日期与邮戳','无边框原幅','电影宽幅 · 2.39 ∶ 1'][i]}</button>)}
      {tab==='相册' && <>
        <p>本机最近 12 张 · 点击另存</p>
        {!photos.length && <p>还没有照片，按回车拍下第一张。</p>}
        {photos.map(p=><a key={p.date} download={'八桂行旅-'+p.date+'.png'} href={p.url}><img src={p.url} alt={p.title}/>{p.title} · {p.date}</a>)}
      </>}
    </aside>
    <footer><button onClick={()=>setTab('相册')}>{last?<img src={last} alt=""/>:icon('相册')} 相册</button>
      <button className="shutter" aria-label="拍摄并下载" onClick={props.onCapturePostcard}>{icon('镜头')}</button>
      <button onClick={props.onHide}>H　隐藏界面</button>
    </footer>
    <button className="studio-back" onClick={props.onExitPhotoMode}>Esc　返回</button>
    {s.notice && <output role="status">{s.notice}</output>}
  </section>;
}
