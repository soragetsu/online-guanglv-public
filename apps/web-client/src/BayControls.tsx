import React, { useEffect, useRef } from 'react';
import type { BayHud } from '@guanglv/world-baishawan';
import { useHudStore } from '@guanglv/ui-hud';
import SaltPrint, { LighthousePrint, SaltSketch } from './SaltPrint';
import './bay.css';
import SeaControls from './SeaControls';

type Props = {
  hud: BayHud;
  send: (command: string, payload?: Record<string, unknown>) => void;
  photo: () => void;
};

function PoolControls({ hud, send, photo }: Props) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  function point(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    send('bay-pool-stick', {
      turn: (e.clientX - rect.left - rect.width / 2) / 45,
      gas: (rect.top + rect.height / 2 - e.clientY) / 45,
    });
  }
  const stick = touch && hud.floating === 'free' && hud.poolPhase !== 'leaving' && (
    <div className="bay-stick" style={{ bottom: 'calc(90px + var(--sab, 0px))' }}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        point(e);
      }}
      onPointerMove={point}
      onLostPointerCapture={() => send('bay-pool-stick')}>
      ↑<br />←　游动　→<br />↓
    </div>
  );
  useEffect(() => {
    const keys: Record<string, string> = {KeyA: 'left', KeyD: 'right', KeyS: 'press'};
    function key(e: KeyboardEvent) {
      if (hud.floating === 'free' || e.repeat || !keys[e.code] || e.altKey || e.ctrlKey || e.metaKey) return;
      send('bay-paddle', {key: keys[e.code], down: e.type === 'keydown'});
    }
    const release = () => send('bay-release');
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      release();
    };
  }, [send, hud.floating]);
  function paddle(key: string, label: string) {
    return <button className={'paddle ' + key}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        send('bay-paddle', {key, down:true});
      }}
      onLostPointerCapture={() => send('bay-paddle', {key, down:false})}
      onPointerCancel={() => send('bay-release')}>{touch || hud.floating === 'free' ? label.split(' ')[0] : label}</button>;
  }
  if (hud.poolPhase !== 'ready') return <div className="bay bay-pool">
    {stick}
    <div className="bay-info">{hud.poolPhase === 'rise' ? '浅水区 · 向池心走即可仰漂' : '正在靠岸'}</div>
    {hud.poolPhase === 'rise' && <div className="bay-actions">
      <button onClick={() => send('bay-exit')}>起身</button>
    </div>}
  </div>;
  const game = (mode: string) => send('bay-game', {mode});
  return <div className="bay bay-pool">
    {stick}
    {hud.status && <div className="bay-info">
      {!touch && hud.floating === 'free' && 'WASD 游动 · '}{hud.status}
    </div>}
    {paddle('left', '左划 A')}
    {paddle('press', '下压 S')}
    {paddle('right', '右划 D')}
    <div className="bay-actions">
      <button onClick={() => game(hud.floating === 'paper' ? 'free' : 'paper')}>{hud.floating === 'paper' ? '收报' : '看报'}</button>
      <button onClick={() => game('duck')}>{hud.floating === 'duck' ? '再来一局' : '小黄鸭'}</button>
      {hud.floating === 'duck' && <button onClick={() => game('free')}>自由漂</button>}
      <button onClick={photo}>拍照</button>
      <button onClick={() => send('bay-exit')}>起身</button>
    </div>
  </div>;
}

// 在盐田附近优先处理有提示的交互键，避免同一次按键再触发引擎的上下车或入座。
function useSaltKeys(enabled: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enabled) return;
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || !panel.current) return;
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input,textarea,select'))) return;
      const hud = useHudStore.getState();
      if (hud.photoMode || hud.transition.active || hud.exhibitionOpen || hud.wardrobeOpen || hud.onboardingOpen ||
          hud.mobileUi.menuDrawerOpen || hud.activeMiniGame || hud.miniGameHubOpen || hud.walletOpen) return;
      const code = e.code === 'NumpadEnter' ? 'Enter' : e.code;
      const button = Array.from(panel.current.querySelectorAll<HTMLButtonElement>('button[data-key]'))
        .find(item => item.dataset.key === code);
      if (!button || !button.getClientRects().length) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) button.click();
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [enabled]);
  return panel;
}

function SaltControls({ hud, send, photo }: Props) {
  const panel = useSaltKeys(true);
  const salt = hud.salt!;
  const pointer = useRef<number | undefined>(undefined);
  const pressed = useRef<EventTarget | null>(null);
  const act = (action: string, payload = {}) => send('bay-salt', { action, ...payload });
  const release = () => {
    pointer.current = undefined;
    act('release');
  };
  useEffect(() => {
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [send]);
  function stroke(e: React.PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    act('stroke', {touch: e.pointerType === 'touch', x: (e.clientX - rect.left) / rect.width * 2 - 1, y: 1 - (e.clientY - rect.top) / rect.height * 2});
  }
  const {phase, basket, delivered, pushing, depth, gate, covered, demo, rain} = salt;
  const ready = phase === 'ready';
  const locked = useHudStore(state => state.pointerLocked);
  const photoMode = useHudStore(state => state.photoMode);
  const raking = ready && !pushing && !salt.painting;
  useEffect(() => {
    if (!locked || photoMode) return;
    let down = false;
    function motion(e: MouseEvent) {
      if (!document.pointerLockElement) return;
      // 锁定期间由木耙独占相对位移，防止退出时视角跳动。
      e.stopPropagation();
      if (raking) act('aim', { dx: e.movementX, dy: e.movementY, down });
    }
    function press(e: PointerEvent) {
      if (!document.pointerLockElement || e.button !== 0 || e.pointerType === 'touch' || !raking) return;
      e.stopPropagation();
      down = true;
      act('aim', { dx: 0, dy: 0, down, start: true });
    }
    function lift() {
      if (down) release();
      down = false;
    }
    window.addEventListener('mousemove', motion, true);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    document.addEventListener('visibilitychange', lift);
    window.addEventListener('blur', lift);
    return () => {
      window.removeEventListener('mousemove', motion, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', lift, true);
      window.removeEventListener('pointercancel', lift, true);
      document.removeEventListener('visibilitychange', lift);
      window.removeEventListener('blur', lift);
      act('unlock');
    };
  }, [locked, photoMode, raking, send]);
  const deep = depth > 8;
  const progress = Math.floor(salt.progress * 100);
  const guide = {
    empty: '从左侧引水槽舀一桶海水',
    bucket: '把海水倒入盐田',
    fill: deep ? '水太深了，放水到 6 厘米' : depth < 4 ? '开闸引水，水深 4～8 厘米时关闸' : '水深合适，现在关闸',
    dry: rain && !covered ? '雨中暂停结晶，拉棚继续晒盐' : (progress >= 52 ? '泛白' : '湿润') + ' · 可以离开，结晶时会提醒你',
    ready: pushing ? '按住推车或 W，沿盐田送到工坊' : '按住拖动木耙，推到上方青色槽',
  };
  const title = '我的盐田';
  const meter = ready ? '筐中 ' + basket + ' 克' + (delivered ? ' · 已送 ' + delivered + ' 克' : '')
    : phase === 'fill' ? depth.toFixed(1) + ' 厘米' : phase === 'dry' ? salt.weather + ' · ' + progress + '%' : '一粒盐的旅行';
  if (salt.painting) return <div ref={panel} className="bay">
    <LighthousePrint marks={salt.painting.marks} again={() => act('renew')} close={() => send('bay-exit')} />
  </div>;
  return <div ref={panel} className={demo ? 'bay bay-field bay-harvest' : 'bay bay-field'}>
    {ready && !pushing && <div className="bay-rake" onPointerDown={e => {
      if (pointer.current !== undefined || e.button !== 0) return;
      if (demo && salt.fill >= .999999) {
        act('skip');
        return;
      }
      pointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      stroke(e);
    }} onPointerMove={stroke} onLostPointerCapture={e => {
      if (e.pointerId === pointer.current) release();
    }} onContextMenu={e => e.preventDefault()} />}
    {demo ? <>
      <SaltSketch fill={Math.min(1, Math.floor(salt.fill * 48) / 48)} />
      {salt.fill > 0 && salt.fill < 1 && <div className="bay-rake-progress">
        已收 {Math.floor(salt.fill * 100)}% · 把剩余白盐向上推入青色槽
      </div>}
      {salt.hint && <div className="bay-nudge">
        <span className="bay-mouse-tip">按住左键，向前推</span>
        <span className="bay-touch-tip">向竹筐轻推</span>
      </div>}
      {salt.message && <div className="bay-toast">{salt.message}</div>}
      <button className="bay-leave" data-key="KeyX" onClick={() => send('bay-exit')}><kbd>X</kbd>离开</button>
    </> : <>
    <div className="bay-info">
      <strong>{title}　{meter}</strong>
      <div>{salt.message || guide[phase]}</div>
      {phase === 'fill' && <div className="bay-depth"><i style={{left: depth / 12 * 100 + '%'}} /></div>}
    </div>
    <div className="bay-actions"
      onPointerDownCapture={e => { pressed.current = e.target; }}
      onClickCapture={e => {
        // 长按送达后操作栏会换行。旧触点松开时，只允许点中原来按下的按钮。
        if (e.detail && pressed.current !== e.target) e.stopPropagation();
        pressed.current = null;
      }}>
      {pushing ? <>
        <button key="push" onPointerDown={e => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          act('hold', {down: true});
        }} onLostPointerCapture={release}>按住推车</button>
        <button data-key="KeyF" onClick={() => act('retrieve')}><kbd>F</kbd>取回竹筐</button>
      </> : <>
        {phase === 'empty' && <button data-key="KeyF" onClick={() => act('scoop')}><kbd>F</kbd>舀海水</button>}
        {phase === 'bucket' && <button data-key="KeyF" onClick={() => act('pour')}><kbd>F</kbd>倒入盐田</button>}
        {phase === 'fill' && (deep ? <button data-key="KeyF" onClick={() => act('drain')}><kbd>F</kbd>放水</button> : <>
          <button data-key="Digit1" disabled={gate === .5} onClick={() => act('gate')}><kbd>1</kbd>开半闸</button>
          <button data-key="Digit2" disabled={gate === 1} onClick={() => act('gate', {full:true})}><kbd>2</kbd>全开</button>
          <button data-key="KeyF" disabled={!gate && depth<4} onClick={() => act('dry')}><kbd>F</kbd>{depth>=4?'关闸晒盐':'关闸'}</button>
        </>)}
        {phase === 'dry' && <button data-key="KeyF" onClick={() => act('cover')}><kbd>F</kbd>{covered?'收棚':'拉遮棚'}</button>}
        {ready && basket > 0 && <>
          <button data-key="Digit1" onClick={() => act('cart')}><kbd>1</kbd>推车送盐</button>
          <button data-key="Digit2" onClick={() => act('send')}><kbd>2</kbd>寄存工坊</button>
        </>}
        {ready && <button data-key="Digit3" onClick={() => act('view')}><kbd>3</kbd>{salt.low?'俯视':'低看盐山'}</button>}
        {ready && !basket && delivered>0 && <button data-key="KeyR" onClick={() => act('renew')}><kbd>R</kbd>清田重晒</button>}
        <button data-key="KeyE" onClick={() => act('switch')}><kbd>E</kbd>收盐画灯塔</button>
        <button onClick={() => {release(); photo();}}>拍照</button>
      </>}
      <button data-key="KeyX" onClick={() => send('bay-exit')}><kbd>X</kbd>离开</button>
    </div>
    </>}
  </div>;
}

export default function BayControls(props: Props) {
  const id = useHudStore(state => state.profile.userId);
  const {send, hud} = props;
  useEffect(() => { send('bay-user', {id}); }, [id, send]);
  return <>
    {hud.sea ? <SeaControls sea={hud.sea} send={send} /> : <ActivityControls {...props} />}
    {hud.toast && <div className="bay-toast">{hud.toast}</div>}
  </>;
}

function ActivityControls({ hud, send, photo }: Props) {
  const alternative = ['我的盐田', '舀一桶海水', '带水去盐田', '前往盐田', '扫盐成画'].includes(hud.prompt);
  const harvest = hud.mode === 'walk' && (alternative || hud.prompt === '收盐画灯塔' || hud.prompt === '观盐田');
  const panel = useSaltKeys(hud.mode === 'walk' || hud.mode === 'art' || hud.mode === 'stay');
  const start = useRef<[number, number] | null>(null);
  const release = React.useCallback(() => {
    start.current = null;
    send('bay-stick');
  }, [send]);
  useEffect(() => {
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      release();
    };
  }, [release]);
  if (hud.mode === 'stay') return <div className="bay bay-enter" ref={panel}>
    <div className="bay-options">

      <button data-key="KeyX" onClick={() => send('bay-exit')}><kbd>X</kbd> {hud.status === '沿梯下水' ? '回露台' : '起身'}</button>
      <button onClick={photo}>拍照</button>
    </div>
  </div>;
  if (hud.mode === 'salt') return <SaltControls hud={hud} send={send} photo={photo} />;
  if (hud.mode === 'walk' && hud.prompt === '扫盐成画') return <div className="bay bay-enter bay-salt-entry" ref={panel}>
    <div className="bay-options">
      <button data-key="KeyF" onClick={() => send('bay-enter')}><kbd>F</kbd>盐花工坊 · 做盐画</button>
      <button data-key="KeyE" onClick={() => send('bay-harvest')}><kbd>E</kbd>收盐画灯塔</button>
    </div>
  </div>;
  if (harvest) return <div className="bay bay-enter bay-salt-entry" ref={panel}>
    <div className="bay-options">
      {alternative && <button data-key="KeyF" onClick={() => send('bay-enter')}><kbd>F</kbd>{hud.prompt}</button>}
      <button data-key={alternative ? 'KeyE' : 'KeyF'} onClick={() => send('bay-harvest')}>
        <kbd>{alternative ? 'E' : 'F'}</kbd>收盐画灯塔
      </button>
    </div>
  </div>;
  if (hud.mode === 'walk') {
    return hud.prompt || hud.guide || hud.route ? <div className="bay bay-enter" ref={panel}>
      {hud.route && <div className={'bay-route' + (hud.route.complete ? ' complete' : '')}>
        <strong>潮汐环游</strong><span>{hud.route.reached}/{hud.route.total}</span>
        <small>{hud.route.complete ? '夜游章已点亮' : '下一站 · ' + hud.route.next}</small>
      </div>}
      {hud.guide && <span className="bay-guide">{hud.guide}</span>}
      {hud.prompt && <div className="bay-options">
        <button data-key="KeyF" onClick={hud.prompt === '拍摄潮纹' ? photo : () => send('bay-enter')}><kbd>F </kbd>{hud.prompt}　›</button>
        {hud.prompt === '领取手环' && <button onClick={() => send('bay-tour')}>自由参观</button>}
      </div>}
    </div> : null;
  }
  if (hud.mode === 'art' && hud.art) return <div className="bay" ref={panel}>
    <SaltPrint key={hud.art.user} art={hud.art} close={() => send('bay-exit')} />
  </div>;

  if (hud.mode === 'visit') return <div className="bay">
    <div className="bay-info">{hud.status}</div>
    <div className="bay-actions"><button onClick={() => send('bay-exit')}>继续游览</button></div>
  </div>;

  if (hud.mode === 'pool') return <PoolControls hud={hud} send={send} photo={photo} />;

  function swipe(e: React.PointerEvent<HTMLDivElement>) {
    if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const axis = (n: number) => Math.max(-1, Math.min(1, n / 45));
    send('bay-stick', { turn: axis(e.clientX - start.current[0]), gas: axis(start.current[1] - e.clientY) });
  }

  return <div className="bay">
    <div className="bay-info">
      <strong>{hud.status || '自由驾驶'}</strong>
      <span>W 加速 · S 减速 · A / D 转向</span>
    </div>
    <div className="bay-actions">
      <button onClick={() => send('bay-race')}>{hud.racing ? '退出挑战' : '绕标 90 秒'}</button>
      <button onClick={() => send('bay-auto')}>自动油门 · {hud.auto ? '开' : '关'}</button>
      <button onClick={() => send('bay-reset')}>复位</button>
      <button onClick={photo}>拍照</button>
      <button onClick={() => send('bay-exit')}>靠岸</button>
    </div>
    <div className="bay-stick" onPointerDown={e => {
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = [e.clientX, e.clientY];
    }} onPointerMove={swipe} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      ↑ 油门<br />←　转向　→<br />↓ 减速
    </div>
  </div>;
}
