import React, { useEffect, useRef } from 'react';
import { useHudStore } from '@guanglv/ui-hud';
import type { BayHud } from '@guanglv/world-baishawan';
import './sea.css';

type Props = {
  sea: NonNullable<BayHud['sea']>;
  send: (name: string, payload?: Record<string, unknown>) => void;
};

const menus = {
  fly: ['黑礁 · 水上飞人', '自由飞行', '90 秒极限表演', '海湾动作挑战', '看台观演'],
  boat: ['听海 · 皮划艇', '自由划行', '穿桥计时', '本地双人穿桥'],
  hunt: ['赶海 · 潮滩调查', '开始调查'],
  swim: [],
};
const lesson = {
  fly: '按住升高，松开定高。前后压板，左右回旋。转体前留足 4 米，缓降贴水。7 秒内换招可连击。',
  boat: '前进交替出桨，单桨向另一侧转弯。计时沿浮标有方向辅助，150 秒内穿过 11 道门。双人分别控制 A 和 L，同按直行。',
  hunt: '循气泡、蟹迹或石缝调查三处。用沙铲找蛤、抄网接蟹、软刷寻螺。涨潮走高滩，观察后原地放归。',
  swim: '',
};
export default function SeaControls({ sea, send }: Props) {
  const { sport, phase, choice, title, tip, action } = sea;
  const panel = useRef<HTMLDivElement>(null);
  const walking = phase === 'near' || phase === 'search' || sport === 'swim';
  function press(key: string, down = true) {
    send('sea', { key, down });
  }
  useEffect(() => {
    const held = new Set<string>();
    function event(e: KeyboardEvent) {
      const code = e.code === 'KeyF' && sport === 'fly' && phase === 'near' ? 'KeyG' : e.code;
      if (e.type === 'keyup') {
        if (held.delete(code)) press(code, false);
        return;
      }
      const state = useHudStore.getState();
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing ||
        state.photoMode ||
        state.transition.active ||
        state.wardrobeOpen ||
        state.onboardingOpen ||
        state.mobileUi.menuDrawerOpen ||
        state.exhibitionOpen ||
        state.walletOpen ||
        state.activeMiniGame ||
        state.miniGameHubOpen ||
        (e.target instanceof HTMLElement && e.target.matches('input,textarea,select,[contenteditable=true]'))
      )
        return;
      const button = panel.current?.querySelector('[data-code="' + code + '"]');
      if (!button && (walking || !['KeyP', 'KeyR', 'KeyF', 'KeyE', 'Space', 'KeyB'].includes(code))) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && button) {
        held.add(code);
        press(code);
      }
    }
    function interrupt() {
      held.clear();
      press('blur');
    }
    function visibility() {
      if (document.hidden) interrupt();
    }
    window.addEventListener('keydown', event, true);
    window.addEventListener('keyup', event, true);
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', event, true);
      window.removeEventListener('keyup', event, true);
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', visibility);
      for (const code of held) press(code, false);
    };
  }, [send, walking, sport, phase]);
  function button(code: string, label: string, hold = false) {
    const key = code
      .replace(/^(Key|Digit)/, '')
      .replace('Space', '空格')
      .replace('Enter', '回车');
    return (
      <button
        key={code}
        data-code={code}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={
          hold
            ? (e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                press(code);
              }
            : undefined
        }
        onLostPointerCapture={hold ? () => press(code, false) : undefined}
        onPointerCancel={hold ? () => press(code, false) : undefined}
        onClick={hold ? undefined : () => press(code)}
      >
        <kbd>{key}</kbd>
        {label}
      </button>
    );
  }
  const exit = button('KeyX', sport === 'boat' ? '靠岸' : '离开');
  const retry = button('KeyR', '重试');
  const fly = sport === 'fly';
  const tandem = sport === 'boat' && choice === 3;
  const watch = fly && choice === 4;
  return (
    <div ref={panel} className={'sea-controls sea-' + phase}>
      {phase === 'choose' || phase === 'pause' || phase === 'result' || phase === 'book' ? (
        <section className="sea-menu">
          <strong>{phase === 'choose' ? menus[sport][0] : title}</strong>
          {phase === 'choose' ? (
            <>
              <p>{lesson[sport]}</p>
              {menus[sport].slice(1).map((item, i) => button('Digit' + (i + 1), item))}
            </>
          ) : phase === 'book' ? (
            <>
              {sea.entries?.map((line) => <p key={line}>{line}</p>)}
              {button('KeyI', '继续调查')}
            </>
          ) : (
            <>
              <p>{tip}</p>
              {phase === 'pause' && button('Enter', '继续')}
              {retry}
            </>
          )}
          {exit}
        </section>
      ) : (
        <>
          <div className={'sea-score' + (walking ? ' shore' : '')}>
            <strong>{title}</strong>
            {tip && <span>{tip}</span>}
            {sea.tick !== undefined && (
              <div className="sea-meter">
                <i style={{ left: sea.tick + '%' }} />
              </div>
            )}
            {action && button('KeyG', action)}
            {phase === 'search' && (
              <>
                {button('KeyI', '图鉴')}
                {exit}
              </>
            )}
          </div>
          {phase === 'inspect' && (
            <div className="sea-tools">
              {button('Digit1', '沙铲')}
              {button('Digit2', '抄网')}
              {button('Digit3', '软刷')}
              {button('Space', '轻取')}
              {button('KeyQ', '换地点')}
              {exit}
            </div>
          )}
          {phase === 'play' && sport !== 'swim' && (
            <>
              <div className="sea-tools">
                {!watch && (
                  <>
                    {button('KeyB', '暂停')}
                    {retry}
                    {button('Enter', '结算')}
                  </>
                )}
                {exit}
              </div>
              {!watch && (
                <>
                  <div className="sea-hand port">
                    {fly && (
                      <>
                        {button('KeyW', '前倾', true)}
                        {button('KeyS', '后仰', true)}
                      </>
                    )}
                    {button('KeyA', fly ? '左旋' : '左桨', true)}
                    {!tandem && button('KeyD', fly ? '右旋' : '右桨', true)}
                  </div>
                  <div className="sea-hand starboard">
                    {fly ? (
                      <>
                        {button('Space', '升高', true)}
                        {button('KeyC', '下降', true)}
                        {button('KeyJ', '转体', true)}
                      </>
                    ) : (
                      <>
                        {button(tandem ? 'KeyL' : 'KeyW', tandem ? '右桨' : '交替划', true)}
                        {button('KeyS', '倒桨', true)}
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
