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
      className="touch-none rounded-2xl bg-slate-900/75 px-3 py-3 text-white active:bg-cyan-600"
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
  if (!rafting.active || photo) return null;
  const manual = rafting.mode === 'fun';
  const { moored, chase, inBay, reminder, metres, length, gateCount } =
    rafting as typeof rafting & {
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
            <div className="flex items-center gap-3 rounded-full bg-slate-950/75 px-4 py-1 text-xs">
              <span className="text-amber-200">
                穿门 {rafting.score}/{gateCount}
              </span>
              <span>{rafting.starsEarned} 连击</span>
              <span>冲刺</span>
              <div className="w-16 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-1.5 bg-amber-300"
                  style={{ width: rafting.boostReadyPct + '%' }}
                />
              </div>
            </div>
          )}
          {rafting.actSubtitle && (
            <span className="rounded-full bg-teal-950/80 px-4 py-2">{rafting.actSubtitle}</span>
          )}
        </div>
      )}
      {!rafting.finished && manual && (
        <div className="pointer-events-none fixed inset-x-3 bottom-28 z-40 flex justify-between gap-2 md:hidden [@media(pointer:coarse)]:flex">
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
      <div className="fixed inset-x-0 bottom-3 z-40 flex flex-col items-center justify-center gap-2 px-2 text-xs text-white md:text-sm">
        {manual && !rafting.finished && (
          <span className="hidden rounded-full bg-slate-950/55 px-4 py-1 md:inline [@media(pointer:coarse)]:hidden">
            A / D 掌舵　W 划桨　S 反桨　Shift 冲刺　空格 稳船　V 视角
          </span>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-3 rounded-2xl bg-slate-950/75 px-4 py-2 backdrop-blur-md [&_button]:min-h-8 [&_button:hover]:text-teal-200">
          {rafting.finished ? (
            <>
              <strong>
                已抵达飞瀑潭 · 穿门 {rafting.score}/{gateCount} · {Math.round(rafting.elapsedSec)}{' '}
                秒
              </strong>
              <button onClick={onRestart}>再漂一次</button>
            </>
          ) : (
            <>
              <button onClick={() => onSetMode(manual ? 'relaxed' : 'fun')}>
                {manual ? '观光漂流' : '自己掌舵'}
              </button>
              {inBay && (
                <button className="font-bold text-amber-300" onClick={() => control('berth')}>
                  {moored ? '出发' : '停泊'}
                </button>
              )}
              <button onClick={() => control('hint')}>{reminder ? '关闭讲解' : '开启讲解'}</button>
              {rafting.collisionCount >= 3 && (
                <button onClick={() => control('reset')}>航道复位</button>
              )}
            </>
          )}
          <button onClick={() => control('camera')}>{chase ? '坐姿' : '跟拍'}</button>
          <button onClick={() => control('center')}>归正</button>
          <button onClick={onTogglePhotoMode}>拍照</button>
          <button
            className="text-teal-200"
            onClick={() => onExit(rafting.finished ? 'finish' : 'launch')}
          >
            {rafting.finished ? '上岸' : '返回码头'}
          </button>
        </div>
      </div>
    </>
  );
}
