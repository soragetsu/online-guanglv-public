import React from 'react';
import { useHudStore } from '../store';

export interface RaftingHudProps {
  onSetMode: (mode: 'fun' | 'relaxed') => void;
  onRestart: () => void;
  onExit: (landing: 'launch' | 'finish') => void;
  onTogglePhotoMode: () => void;
}

function control(action: string, value = 0) {
  window.dispatchEvent(new CustomEvent('gulong-paddle', { detail: { action, value } }));
}

function PaddleButton({
  axis,
  value,
  label,
}: {
  axis: 'steer' | 'thrust' | 'boost' | 'brace';
  value: number;
  label: string;
}) {
  return (
    <button
      className="touch-none rounded-2xl bg-slate-900/75 min-h-12 min-w-11 px-2 py-3 text-white active:bg-cyan-600"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        control(axis, value);
      }}
      onLostPointerCapture={() => control(axis, 0)}
      onPointerCancel={() => control(axis, 0)}
    >
      {label}
    </button>
  );
}

export function RaftingHud({ onSetMode, onRestart, onExit, onTogglePhotoMode }: RaftingHudProps) {
  const rafting = useHudStore((s) => s.rafting);
  const photo = useHudStore((s) => s.photoMode);
  const [more, setMore] = React.useState(false);
  React.useEffect(() => {
    setMore(false);
  }, [rafting.active, rafting.finished, photo]);
  if (!rafting.active || photo) return null;
  const manual = rafting.mode === 'fun';
  const {
    company,
    challenge,
    longRoute,
    moored,
    chase,
    inBay,
    reminder,
    metres,
    length,
    gateCount,
  } = rafting as typeof rafting & {
    company?: { count: number; metres: number; direction: string };
    challenge?: {
      points: number;
      assisted: boolean;
      best: number;
      technique: number;
      timeBonus: number;
      found: string[];
    };
    longRoute: boolean;
    metres: number;
    length: number;
    gateCount: number;
    moored: boolean;
    chase: boolean;
    inBay: boolean;
    reminder: boolean;
  };
  return (
    <>
      {!rafting.finished && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-40 flex flex-col items-center gap-2 text-sm text-white">
          <div className="rounded-full bg-slate-950/65 px-5 py-2 backdrop-blur-md">
            <strong className="text-amber-200">{rafting.actTitle}</strong>　{metres} / {length} 米　
            {Math.abs(rafting.speedKmh)} km/h
            <div className="mt-1 flex h-1 overflow-hidden rounded-full bg-white/20">
              <div className="bg-teal-300" style={{ width: rafting.progressPct + '%' }} />
            </div>
          </div>
          {manual && (
            <div className="flex items-center gap-2 rounded-full bg-slate-950/75 px-2 md:px-4 py-1 text-xs">
              <span className="text-amber-200">
                穿门 {rafting.score}/{gateCount}
              </span>
              <span>{rafting.starsEarned} 连击</span>
              {challenge && (
                <span>
                  {challenge.points} 分　发现 {challenge.found.length}/4
                </span>
              )}
              <span>冲刺</span>
              <div className="w-10 md:w-16 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-1.5 bg-amber-300"
                  style={{ width: rafting.boostReadyPct + '%' }}
                />
              </div>
            </div>
          )}
          {company && (
            <button
              className="pointer-events-auto touch-none rounded-full bg-cyan-950/85 px-4 py-2 text-xs text-cyan-100"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                control('look', 1);
              }}
              onLostPointerCapture={() => control('look')}
              onPointerCancel={() => control('look')}
            >
              附近 {company.count} 艘 · {company.direction} {company.metres} 米　按住回望{' '}
              <span className="hidden md:inline">Q</span>
            </button>
          )}
          {rafting.actSubtitle && (
            <span className="rounded-full bg-teal-950/80 px-4 py-2">{rafting.actSubtitle}</span>
          )}
        </div>
      )}
      {!rafting.finished && manual && (
        <div className="pointer-events-none fixed inset-x-3 bottom-5 z-40 flex justify-between gap-2 md:hidden [@media(pointer:coarse)]:flex">
          <div className="pointer-events-auto flex gap-1">
            <PaddleButton axis="steer" value={-1} label="左" />
            <PaddleButton axis="steer" value={1} label="右" />
          </div>
          <div className="pointer-events-auto flex gap-1">
            <PaddleButton axis="brace" value={1} label="稳" />
            <PaddleButton axis="boost" value={1} label="冲" />
            <PaddleButton axis="thrust" value={-1} label="反桨" />
            <PaddleButton axis="thrust" value={1} label="划桨" />
          </div>
        </div>
      )}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex flex-col items-center gap-2 text-sm text-white [&_button]:pointer-events-auto [&_button]:min-h-10 [&_button]:rounded-xl [&_button]:px-3 [&_button:hover]:bg-teal-700">
        {rafting.finished ? (
          <div className="pointer-events-auto flex max-w-[95vw] flex-col items-center gap-3 rounded-3xl bg-slate-950/85 p-4 shadow-lg backdrop-blur">
            <strong>
              抵达飞瀑潭　·　{length} 米　·　{Math.round(rafting.elapsedSec)} 秒
            </strong>
            <span>
              穿门 {rafting.score}/{gateCount}　碰撞 {rafting.collisionCount}
            </span>
            {challenge && (
              <>
                <strong className="text-amber-200">
                  {challenge.assisted ? '游览成绩' : '挑战成绩'}　{challenge.points} /
                  1000　·　个人最佳 {challenge.best}
                </strong>
                <span className="text-xs">
                  水门 {(rafting.score ?? 0) * 25}　技巧 {challenge.technique}　计时{' '}
                  {challenge.timeBonus}　碰撞 −{rafting.collisionCount * 10}
                </span>
                {challenge.found.length > 0 && (
                  <span className="text-xs text-teal-200">发现　{challenge.found.join(' · ')}</span>
                )}
              </>
            )}
            <button
              onClick={() => onExit('finish')}
              className="w-full bg-teal-600 py-2 text-lg font-bold"
            >
              <kbd className="mr-3 rounded-md bg-white px-2 text-teal-900">F</kbd>
              <span>上岸</span>
            </button>
            <div>
              <button onClick={onTogglePhotoMode}>拍照</button>
              <button onClick={onRestart}>B 再漂一次</button>
            </div>
          </div>
        ) : (
          <>
            <div className="fixed right-3 top-1/3 flex flex-col items-end gap-2">
              <button className="bg-slate-950/75" onClick={() => setMore(!more)}>
                {more ? '收起' : '更多'}
              </button>
              {more && (
                <div className="pointer-events-auto grid grid-cols-2 rounded-2xl bg-slate-950/90 p-2">
                  <button onClick={() => control('camera')}>{chase ? '坐姿' : '跟拍'}</button>
                  <button onClick={() => control('center')}>归正</button>
                  <button onClick={() => control('hint')}>
                    {reminder ? '关闭讲解' : '开启讲解'}
                  </button>
                  <button onClick={onTogglePhotoMode}>拍照</button>
                  <button
                    onClick={() => {
                      control('reset');
                      setMore(false);
                    }}
                  >
                    航道复位
                  </button>
                  <button onClick={() => onExit('launch')}>返回码头</button>
                </div>
              )}
            </div>
            <div className="mb-16 flex max-w-[98vw] flex-wrap justify-center gap-1 md:mb-0 [@media(pointer:coarse)]:mb-16">
              {metres <= 125 && (
                <div className="flex rounded-2xl bg-slate-950/80 p-1 text-xs">
                  <button
                    aria-pressed={longRoute}
                    className={longRoute ? 'bg-teal-700' : ''}
                    onClick={() => control('route', 1)}
                  >
                    1 全程 2.4 km
                  </button>
                  <button
                    aria-pressed={!longRoute}
                    className={!longRoute ? 'bg-teal-700' : ''}
                    onClick={() => control('route', 0)}
                  >
                    2 短线 669 m
                  </button>
                </div>
              )}
              <button
                className="bg-slate-950/80 text-xs"
                onClick={() => onSetMode(manual ? 'relaxed' : 'fun')}
              >
                {manual ? '观光漂流' : '自己掌舵'}
              </button>
              {inBay && (
                <button className="bg-teal-700 font-bold" onClick={() => control('berth')}>
                  F　{moored ? '出发' : '停泊'}
                </button>
              )}
            </div>
            <div className="hidden rounded-full bg-slate-950/65 px-4 py-2 text-xs md:block [@media(pointer:coarse)]:hidden">
              {manual ? 'A / D 掌舵　W 划桨　S 反桨　Shift 冲刺　空格 稳船' : '观光中 · 划桨接管'}
              　T 切模式　V 视角　P 拍照　R 归正　F 停泊 / 上岸
            </div>
          </>
        )}
      </div>
    </>
  );
}
