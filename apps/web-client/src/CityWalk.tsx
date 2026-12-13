import React, { useEffect, useState } from 'react';
import { getLandmarkById } from '@guanglv/shared-protocol';
import { useHudStore } from '@guanglv/ui-hud';
import './CityWalk.css';
import './Travel.css';
import './Handheld.css';

export const cityShops = [
  ['qilou-stall-laoyoufen', '老友粉', '进店玩三消'],
  ['qilou-stall-suanye', '酸嘢铺', '合成大水果'],
  ['qilou-stall-liubao-tea', '六堡茶', '品茶盖章'],
] as const;

type Props = {
  visits: ReadonlySet<string>;
  jump: (position: [number, number, number], yaw: number, label: string) => void;
};

export function CityWalk({ visits, jump }: Props) {
  const [open, setOpen] = useState(false);
  const [meters, setMeters] = useState(0);
  const [arrived, setArrived] = useState(false);
  const visible = useHudStore(s => s.isReady && s.currentWorld?.isHub && !s.transition.active &&
    !s.onboardingOpen && !s.wardrobeOpen && !s.walletOpen && !s.exhibitionOpen &&
    !s.miniGameHubOpen && !s.activeMiniGame && !s.photoMode && !s.fishing.active &&
    !s.mobileUi.menuDrawerOpen && !s.colliderDebugVisible && !s.debugVisible && !s.perfOverlayVisible);
  const driving = useHudStore(s => s.telemetry.mode === 'driving');
  const compact = useHudStore(s => s.mobileUi.isCompactViewport);
  const gate = useHudStore(s => open && driving && s.currentWorld?.isHub
    ? Math.round(Math.hypot(s.telemetry.position[0] - 365, s.telemetry.position[2] - 66)) : 0);

  useEffect(() => {
    let distance = 0;
    return useHudStore.subscribe((state, prev) => {
      if (state.currentWorld?.id === 'world-gulongshan' && prev.currentWorld?.isHub) setArrived(true);
      const a = prev.telemetry, b = state.telemetry;
      if (distance >= 100 || a === b || !state.currentWorld?.isHub || state.transition.active ||
          a.mode !== 'driving' || b.mode !== 'driving' || a.activeVehicleId !== b.activeVehicleId) return;
      // 只累计连续行驶，过滤传送与换车跳点。
      const step = Math.hypot(b.position[0] - a.position[0], b.position[2] - a.position[2]);
      if (step < 12 && b.speedKmh !== 0) {
        distance += step;
        setMeters(Math.min(100, Math.floor(distance)));
      }
    });
  }, []);

  if (!visible) return null;
  const count = visits.size + Number(meters >= 100) + Number(arrived);
  return <aside className={compact ? driving ? 'city-walk touch-drive' : 'city-walk touch-trip' : driving ? 'city-walk' : 'city-walk city-trip'} onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    <button className="walk-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      {compact && !driving ? <><i className="sun-medal"/>游单 {count}/5</> : driving ? <><span>邕城漫游</span><b>{count} / 5</b>{open ? '收起' : '游单'}</> :
        <><i className="sun-medal"/>邕城游单 <span aria-label={count+' / 5'}>{[0,1,2,3,4].map(i=><i key={i} data-done={i<count}/>)}</span>{open?'⌄':'›'}</>}
    </button>
    {open && <div className="walk-sheet">
      <strong>{count === 5 ? '五站走遍，欢迎回城！' : '三味骑楼 · 一路向东'}</strong>
      <p>本次游玩记录 · 到摊互动即算到访</p>
      {cityShops.map(([id, name, action]) => {
        const spot = getLandmarkById(id)?.teleportSpot;
        return <button key={id} disabled={driving || !spot} onClick={() => {
          if (spot) { jump(spot.position, spot.yaw, name); setOpen(false); }
        }}>
          <b>{visits.has(id) ? '✓' : '○'} {name}</b>{action}<span>{driving ? '下车后前往' : '传送 ↗'}</span>
        </button>;
      })}
      <div><b>{meters >= 100 ? '✓' : '○'} 自驾游</b>　{meters} / 100 米</div>
      <p>{driving ? '沿东西主路向东行驶，经过骑楼十字路口。' : '总部广场东侧有接驳车，骑楼南口有小电驴。'}</p>
      <div><b>{arrived ? '✓' : '○'} 古龙山</b>　{driving ? '东口直线 ' + gate + ' 米' : '东侧高速出口'}</div>
      <p>驾车穿过古龙山门架，返城后查看记录。</p>
    </div>}
  </aside>;
}
