import React from 'react';
import { useHudStore } from '../store';

export interface RaftingHudProps {
  onSetMode: (mode: 'fun' | 'relaxed') => void;
  onRestart: () => void;
  onExit: (landing: 'launch' | 'finish') => void;
  onTogglePhotoMode: () => void;
}

export function RaftingHud({ onSetMode, onRestart, onExit, onTogglePhotoMode }: RaftingHudProps) {
  const rafting = useHudStore((s) => s.rafting);
  const photo = useHudStore((s) => s.photoMode);
  if (!rafting.active || photo) return null;
  const manual = rafting.mode === 'fun';
  return (
    <div className="fixed inset-x-0 bottom-6 z-40 flex flex-wrap items-center justify-center gap-2 px-3 text-sm text-white">
      <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl bg-black/60 px-5 py-3 backdrop-blur-md">
        <strong>{rafting.finished ? '已抵达终点' : rafting.actTitle}</strong>
        <span>{rafting.progressPct}%</span>
        {rafting.finished ? (
          <button onClick={onRestart}>再漂一次</button>
        ) : (
          <>
            {manual && <span className="hidden md:inline">A / D 掌舵　W 加速　S 减速　拖动环顾</span>}
            <button onClick={() => onSetMode(manual ? 'relaxed' : 'fun')}>
              {manual ? '随水漂流' : '自己掌舵'}
            </button>
          </>
        )}
        <button onClick={onTogglePhotoMode}>拍照</button>
        <button onClick={() => onExit(rafting.finished ? 'finish' : 'launch')}>
          {rafting.finished ? '上岸' : '返回码头'}
        </button>
      </div>
    </div>
  );
}
