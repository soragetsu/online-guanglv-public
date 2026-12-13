import React, { memo, useEffect, useRef, useState } from 'react';
import { getLandmarkById } from '@guanglv/shared-protocol';
import { useHudStore } from '@guanglv/ui-hud';
import { fountainX, roadDefs, walkZ } from '../../../worlds/world-hub-port/src/circulation';
import { HUB_PORT_META } from '../../../worlds/world-hub-port/src/meta';

function point(name: string, id: string) {
  const spot = getLandmarkById(id)?.teleportSpot;
  if (!spot) throw new Error('缺少导览地点：' + id);
  return { id, name, x: spot.position[0], z: spot.position[2] };
}

const places = [
  { id: 'square', name: '铜鼓广场', x: HUB_PORT_META.spawnPoint.position[0], z: HUB_PORT_META.spawnPoint.position[2] },
  point('老友粉摊', 'qilou-stall-laoyoufen'),
  point('六堡茶铺', 'qilou-stall-liubao-tea'),
  point('南宁饭店', 'nanning-hotel-pillar'),
  point('邕江北码头', 'yongjiang-pier-north'),
  point('文创咖啡车', 'plaza-creative-kiosk'),
  point('广旅展厅', 'hq-exhibition-pillar'),
  point('风雨桥', 'hq-west-cultural-park'),
  point('邕江观景桥','yongjiang-bridge-pillar'),
  point('西岸营地','westbank-camping-hub'),
];
type Place = typeof places[number];
const blocks = new URL('./travel-blocks.png',import.meta.url).href;
const sprite = new URL('./travel-art.png',import.meta.url).href;
const illustrations = [3,6,7,8,4,5,0,2,2,1];
function Art({n,x=48,y=48,size=96}:{n:number;x?:number;y?:number;size?:number}) {
  return <svg x={x-size/2} y={y-size/2} width={size} height={size}
    viewBox={[(n%3)*100+2,Math.floor(n/3)*100+2,96,96].join(' ')} overflow="hidden">
    <image href={sprite} width="300" height="300"/>
  </svg>;
}
const terrain = <g>
  <rect x="-550" y="-550" width="1100" height="1100" fill="#d6deb1"/>
  <path fill="#a4c28e" d="M-144 -135H-87V46H-144Z M-64 -135H64V-45H-64Z M88 -135H140V44H88Z M170 -130H305V48H170Z M-142 86H-14V248H-142Z M15 86H137V150H15Z"/>
  <path fill="#c5d8a1" d="M-66 -38H66V47H-66Z"/>
  <path fill="#b6a67e" d="M-35 -10H32V49H-35Z"/>
  <path stroke="#e5d7ad" strokeWidth="6" d="M0 50V-32M-36 14H32"/>
  <circle cx={fountainX} cy="14" r="8" stroke="#fae0a0" strokeWidth="2" fill="#236a64"/>
  <circle cx={fountainX} cy="14" r="3" fill="#ffd175"/>
  <path stroke="#82a675" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 13" d="M-10 7V45 M10 10V45"/>
  <path stroke="#a58861" strokeWidth="12" strokeDasharray="14 3" d="M134 -85V42M178 -85V42"/>
  <path stroke="#56a9a9" strokeWidth="84" d="M-195 -550V550"/>
  {Array.from({length:26},(_,i)=><path key={i} d={'M-228 '+(i*14-168)+'q18 -5 36 0t30 0'} stroke="#d2efdf" opacity=".6" fill="none"/>)}
  {[-310,-127,-98,-49,42,106,202,250].flatMap((x,i)=>[-113,-78,-45,-10,25,100,134].map((z,j)=>{
    if(Math.abs(x)<65 && z>-40 && z<50)return null;
    return <g key={i+'-'+j} transform={'translate('+x+' '+z+')'}>
      <rect x="-10" y="-10" width="20" height="19" rx="1" fill="#e2bf92" stroke="#9a8162"/>
      <path d="M-10 -10L-5 0H5L10 -10M-10 9L-5 0M10 9L5 0" stroke="#ac8757" fill="#f9dfb4"/>
      <circle cx="11" cy="7" r="5" fill="#51855d"/><circle cx="10" cy="5" r="4" fill="#86ad64"/>
    </g>;
  }))}
  {roadDefs.map(r => {
    const w = r.orientation === 'ew' ? r.len : r.w;
    const h = r.orientation === 'ew' ? r.w : r.len;
    return <rect key={r.id} x={r.x-w/2} y={r.z-h/2} width={w} height={h} fill="#fff3d1" stroke="#b99a6e" strokeWidth=".55"/>;
  })}
  <path d={'M-145 '+walkZ+'H145 M145 -82V51 M-145 28V51'} stroke="#fbefcd" strokeWidth="3"/>
</g>;
const compassMarks = places.map(p=><circle key={p.name} cx={p.x} cy={p.z} r="3.5" fill="#ffbd52" stroke="#fff"/>);
const rim = Array.from({length:48}, (_, i) =>
  <path key={i} transform={'rotate('+i*7.5+')'} stroke="#ffdfa0" strokeWidth={i%4?1:2} d={i%4?'M0 -68v2':'M0 -69v6'}/>);

export const Drum = memo(function Drum() {
  return <svg viewBox="-50 -50 100 100" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <circle r="46"/><circle r="39"/><circle r="30"/><circle r="6" fill="currentColor"/>
    {Array.from({length:12}, (_,i) => <g key={i} transform={'rotate('+30*i+')'}>
      <path d="M-5 -15L0 -30 5 -15 0 -9Z" fill="currentColor"/><path d="M-5 -40L0 -34 5 -40"/>
    </g>)}
  </svg>;
});

function district(x:number,z:number) {
  if (x < -236) return '邕江西岸';
  if (x < -130) return '邕江步道';
  if (z < -138) return '北环路';
  if (z > 58 && z < 76) return '民族大道';
  if (z > 76) return '城南街区';
  if (x > 117 && x < 196) return '骑楼老街';
  if (x < -80 && z < -30) return '民族文化园';
  if (Math.abs(x)<68) return z < -22 ? '广旅总部' : '铜鼓广场';
  return '邕城街巷';
}

// 广场至骑楼、北码头沿实测步道分段提示，其余地点仅指示方位。
function waypoint(x:number,z:number,target:Place) {
  if (target.x < -230 && x > -245) {
    if (x > -141 && Math.abs(z-walkZ)<7) return {x:-145,z:walkZ};
    if (x > -154 && Math.abs(z-66)>4) return {x:-145,z:66};
    return {x:-250,z:66};
  }
  if (x < -151 && target.x > -151) {
    if (x < -238 && Math.abs(z-66)>4) return {x:-250,z:66};
    return {x:-145,z:66};
  }
  if (x >= -146 && x <= 147 && Math.abs(z-walkZ)<7) {
    const turn = target.x > 140 ? 144.5 : target.x < -150 ? -144.5 : null;
    if (turn !== null && Math.abs(turn-x)>2) return {x:turn,z:walkZ};
  }
  if (target.x < -150 && target.x > -230 && x > -146 && Math.abs(x+144.5)<3 && z>36) return {x:-144.5,z:34};
  return target;
}

type Props = { onMap: (open:boolean)=>void; onPhoto:()=>void; onBook:()=>void };
export const CityGuide = memo(function CityGuide({onMap,onPhoto,onBook}:Props) {
  const x = useHudStore(s=>Math.round(s.telemetry.position[0]*2)/2);
  const z = useHudStore(s=>Math.round(s.telemetry.position[2]*2)/2);
  const heading = useHudStore(s=>s.telemetry.headingDeg);
  const request = useHudStore(s=>s.guideRequest);
  const stamps = useHudStore(s=>s.economy.stamps);
  const [expanded,setExpanded] = useState(false);
  const [zoom,setZoom] = useState(1);
  const night = useHudStore(s=>s.environment.isNight);
  const time = useHudStore(s=>s.environment.timeFormatted);
  const weather = useHudStore(s=>s.environment.weatherLabel);
  const [target,setTarget] = useState<Place>();
  const [choice,select] = useState(places[1]);
  const [arrival,setArrival] = useState('');
  const [title,setTitle] = useState('');
  const map = useRef<HTMLDialogElement>(null);
  const area = district(x,z);
  const distance = (p:Pick<Place,'x'|'z'>)=>Math.hypot(x-p.x,z-p.z);
  const left=Math.min(-333,x-35), top=Math.min(-162,z-40);
  const width = (Math.max(265,x+42)-left)/zoom;
  const height = (Math.max(175,z+40)-top)/zoom;
  const bounds = (zoom===1 ? [left,top,width,height] : [choice.x-width/2,choice.z-height/2,width,height]).join(' ');

  const route=(p:Place,turn:Pick<Place,'x'|'z'>)=>{
    const path=['M'+x+' '+z];
    for(let i=0;i<4;i++){
      path.push('L'+turn.x+' '+turn.z);
      if(turn===p)break;
      turn=waypoint(turn.x,turn.z,p);
    }
    return path.join(' ');
  };
  const mapRoute = expanded ? route(choice,waypoint(x,z,choice)) : undefined;
  const next = target && waypoint(x,z,target);
  const bearing = next ? Math.atan2(next.x-x,z-next.z)*180/Math.PI-heading : 0;
  const open = React.useCallback(()=>{
    setExpanded(true);
    setZoom(1);
    map.current?.showModal();
    onMap(true);
  },[onMap]);
  useEffect(()=>{
    if(request) {
      select(places.find(p=>p.id===request) || places[0]);
      useHudStore.setState({guideRequest:null});
      open();
    }
  },[request,open]);
  useEffect(()=>{
    const dialog = map.current!;
    function key(e:KeyboardEvent) {
      if (dialog.closest('[hidden]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('input,textarea,[contenteditable]'))) return;
      if (dialog.open) {
        if (e.code==='Escape'||e.code==='KeyM') {
          e.preventDefault();
          if (!e.repeat) dialog.close();
        }
        e.stopImmediatePropagation();
      } else if (e.code==='KeyM' && !e.repeat) {
        e.preventDefault();
        open();
      } else if (e.code==='Escape') setTarget(undefined);
    }
    window.addEventListener('keydown',key,true);
    return ()=>{
      window.removeEventListener('keydown',key,true);
      if (dialog.open) onMap(false);
    };
  },[onMap,open]);
  useEffect(()=>{

    const timer = window.setTimeout(()=>setTitle(area),450);
    return ()=>clearTimeout(timer);
  },[area]);
  useEffect(()=>{
    if (target && distance(target)<3) {
      setArrival(target.name);
      setTarget(undefined);
    }
  },[target,x,z]);
  useEffect(()=>{
    const timer = window.setTimeout(()=>{setTitle('');setArrival('');},3200);
    return ()=>clearTimeout(timer);
  },[title,arrival]);
  const marker = <path pointerEvents="none" transform={'translate('+x+' '+z+') rotate('+heading+')'} d="M0 -11L8 8 0 5 -8 8Z" fill="#006752" stroke="#fff8db" strokeWidth="1.8"/>;
  return <section className="bagui" aria-label="八桂行旅">
    <button className="bg-compass" onClick={open} aria-label="展开邕城地图">
      <svg viewBox="-80 -80 160 160">
        <defs><clipPath id="city-rim"><circle r="62"/></clipPath></defs>
        <circle r="71" fill="#3d301e" stroke="#ffe3a5" strokeWidth="2"/>
        <g clipPath="url(#city-rim)"><g transform={'rotate('+-heading+') scale(.65) translate('+-x+' '+-z+')'}>
          {terrain}
          {compassMarks}
          {next && target && <path d={route(target,next)} fill="none" stroke="#c63026" strokeDasharray="7 4" strokeWidth="3"/>}
          {marker}
        </g></g>
        {rim}
        <g transform={'rotate('+-heading+')'}><path fill="#ffbf51" d="M-5 -70L0 -79 5 -70Z"/>
          <text transform={'translate(0 -53) rotate('+heading+')'} y="4" textAnchor="middle" fill="white" fontSize="12">北</text>
        </g>
      </svg>
    </button>
    <span className="bg-time"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">{night?<path fill="currentColor" d="M21 15A10 10 0 0 1 9 2A10 10 0 1 0 21 15"/>:<><circle cx="12" cy="12" r="6"/><path d="M12 0V4M12 20V24M0 12H4M20 12H24M3 3L6 6M18 18L21 21M21 3L18 6M6 18L3 21"/></>}</svg>{time}　{weather}</span>
    <nav>
      <button onClick={onPhoto} title="拍照 · P 摄影，H 净屏，回车保存，Esc 返回"><svg viewBox="0 0 24 24"><path d="M2 7H7L9 4H15L17 7H22V20H2Z"/><circle cx="12" cy="13" r="4"/></svg>摄影</button>
      <button onClick={open} title="导览图"><svg viewBox="0 0 24 24"><path d="M2 5L9 2 15 5 22 2V19L15 22 9 19 2 22Z M9 2V19 M15 5V22"/></svg>导览</button>
      <button onClick={onBook} title="游章册"><Drum/>游章</button>
    </nav>
    {(arrival || title) && <div key={arrival || title} className="bg-place" role="status"><div>南宁　·　邕城漫游<strong>{arrival || title}<em>邕</em></strong>
      <svg viewBox="0 0 250 44" fill="none" stroke="currentColor" strokeWidth="1.1">
        {area==='骑楼老街'?<path d="M6 40V10L30 2L54 10V40M54 10L78 2L102 10V40M102 10L126 2L150 10V40M6 14H150M16 40V29A14 12 0 0 1 44 29V40M64 40V29A14 12 0 0 1 92 29V40M112 40V29A14 12 0 0 1 140 29V40"/>:
        <><ellipse cx="93" cy="6" rx="20" ry="5"/><path d="M73 6V40H113V6M80 10V40M89 11V40M98 11V40M107 10V40M73 16Q93 23 113 16M73 26Q93 33 113 26M120 40V14H145V40M44 40V18H65V40"/><circle cx="24" cy="25" r="15"/><circle cx="24" cy="25" r="11"/></>}
        <path d="M0 40H170L181 29L192 40L181 43L170 40M192 40H245"/>
      </svg></div></div>}
    <footer><button onClick={open}><kbd>M</kbd>导览图</button><button onClick={onPhoto}><kbd>P</kbd>拍照</button></footer>
    {target && next && <button className="bg-guide" onClick={()=>setTarget(undefined)} title="结束引路">
      <span style={{transform:'rotate('+bearing+'deg)'}}>↑</span>{target.name}　{next===target?'直线':'至转弯处'} {Math.round(distance(next))} 米　×
    </button>}
    <dialog ref={map} aria-label="邕城导览图" onClose={()=>{setExpanded(false);onMap(false)}}>
      {expanded && <div className="bg-atlas">
        <aside><small>网 上 广 旅　 /　 八 桂 行 旅</small><h2><Drum/> 邕城导览图</h2>
          <section>{places.map((p,i)=><button key={p.name} aria-pressed={p===choice} onClick={()=>select(p)}>
            {String(i+1).padStart(2,'0')} <svg viewBox="0 0 96 96"><Art n={illustrations[i]}/></svg>
            {p.name}<small>{Math.round(distance(p))} 米</small></button>)}</section>
          <div className="atlas-detail"><svg viewBox="0 0 96 96"><Art n={illustrations[places.indexOf(choice)]}/></svg>
          <div>{choice.name}<small>{stamps.some(s=>s.stampId===choice.id)?'已盖章 · ':''}直线 {Math.round(distance(choice))} 米</small></div></div>
          <button className="bg-start" onClick={()=>{setTarget(choice);map.current?.close();}}><span className="touch-destination">{choice.name} · </span>开始引路　→</button>
        </aside>
        <main>
          <button className="bg-close" onClick={()=>map.current?.close()}>返回<span>　Esc</span></button>
          <svg viewBox={bounds}>
            <defs>
              <pattern id="atlas-blocks" width="620" height="348" patternUnits="userSpaceOnUse">
                <image href={blocks} width="620" height="348" preserveAspectRatio="none"/>
              </pattern>
              <pattern id="river-waves" width="21" height="15" patternUnits="userSpaceOnUse">
                <path d="M1 5q5 -2 13 0M8 12h10" stroke="#e4fff6" strokeWidth=".7" opacity=".4"/>
              </pattern>
            </defs>
            <rect x="-850" y="-700" width="1700" height="1400" fill="#f6e4af"/>
            <rect x="-850" y="-700" width="1700" height="1400" fill="url(#atlas-blocks)" opacity=".67"/>
            <path d="M-195 -620V620" stroke="#fff3d4" strokeWidth="93"/>
            <path d="M-195 -620V620" stroke="#3d9c9a" strokeWidth="84"/>
            <path d="M-195 -620V620" stroke="url(#river-waves)" strokeWidth="84"/>
            <rect x="-62" y="-37" width="126" height="88" rx="8" fill="#e5cf99" stroke="#fff4ce" strokeWidth="4"/>
            <path d="M0 50V-32M-60 14H62" stroke="#fff2d5" strokeWidth="8"/>
            {[true,false].map(edge=><g key={String(edge)}>{roadDefs.map(r=>{
              const dx=r.orientation==='ew'?r.len/2:0,dz=r.orientation==='ns'?r.len/2:0;
              return <line key={r.id} x1={r.x-dx} x2={r.x+dx} y1={r.z-dz} y2={r.z+dz}
                stroke={edge?'#aa8659':'#fff1d4'} strokeWidth={r.w+(edge?1.8:0)}/>;
            })}</g>)}
            {[-148,66,265].map(z=><g key={z} transform={'translate(-195 '+z+')'}>
              <path d="M-46 -9H46M-46 9H46" stroke="#b8905c" strokeWidth="3"/>
              <path d="M-46 -9H46M-46 9H46" stroke="#ffe8b9" strokeWidth="2" strokeDasharray="3 3"/>
            </g>)}
            <g pointerEvents="none">
              {[[0,0,-76,87],[1,202,-27,82],[2,-102,-99,61],[3,-20,9,44],[4,-175,6,52],[5,60,8,40],[8,200,34,49],[1,-51,116,61],[8,41,114,60]].map(([n,px,py,size],i)=><Art key={i} n={n} x={px} y={py} size={size}/>)}
            </g>
            <text x="-206" y="-86" textAnchor="middle" fill="#fffbd7" fontSize="16">邕<tspan x="-206" dy="23">江</tspan></text>
            <text x="0" y="70" textAnchor="middle" fill="#705636" fontSize="9">民 族 大 道</text>
            <path stroke="#fff9e7" strokeWidth="5" fill="none" d={mapRoute}/>
            <path stroke="#c53722" strokeWidth="3" fill="none" strokeDasharray="6 3" d={mapRoute}/>
            {places.map((p,i)=>{
              const dx=[-34,26,21,30,0,38,0,0,0,0][i];
              const dy=[-15,-11,-13,-6,-11,3,-8,12,44,-12][i];
              return <g key={p.name} transform={'translate('+p.x+' '+p.z+')'} onClick={()=>select(p)} style={{cursor:'pointer'}}>
                <path d={'M0 0L'+dx+' '+dy} stroke="#5e533b" fill="none"/>
                <circle r={p===choice?5:3} fill={p===choice?'#bc2e19':'#123e34'} stroke="white"/>
                <g transform={'translate('+dx+' '+dy+')'}>
                  <rect x="-26" y="-8" width="52" height="16" rx="7" fill={choice===p?'#ad2b13':'#fff5d7'} stroke="#826434" strokeWidth=".65"/>
                  <text textAnchor="middle" y="3" fill={p===choice?'white':'#103b34'} fontSize="8">{p.name}</text>
                </g>
              </g>;
            })}
            {marker}
          </svg>
          <div className="atlas-zoom"><button onClick={()=>setZoom(Math.min(2.5,zoom+.5))}>＋</button><button onClick={()=>setZoom(Math.max(1,zoom-.5))}>−</button></div>
          <p>↑ 北　 ·　{area}　 /　 至{choice.name}直线 {Math.round(distance(choice))} 米</p>
        </main>
      </div>}
    </dialog>
  </section>;
});
