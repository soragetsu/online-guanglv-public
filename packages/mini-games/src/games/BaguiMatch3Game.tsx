import React, { useCallback, useMemo, useRef, useState } from 'react';
import { miniGameSfx } from '../sound-fx';
import type { MiniGameWidgetProps } from '../types';

interface TileTypeDef {
  id: string;
  label: string;
  logoUrl?: string;
  emoji?: string;
  bg: string;
  accent: string;
}

const BAGUI_TILE_TYPES: readonly TileTypeDef[] = [
  { id: 'guanglv', label: '广旅集团', logoUrl: '/assets/logos/guanglv-group.png', bg: '#ecfdf5', accent: '#0d9488' },
  { id: 'laoyoufen', label: '老友粉', emoji: '🍜', bg: '#fff7ed', accent: '#c2410c' },
  { id: 'chengyang', label: '程阳八寨', logoUrl: '/assets/logos/chengyang-bazhai.png', bg: '#fefce8', accent: '#ca8a04' },
  { id: 'maoershan', label: '猫儿山', logoUrl: '/assets/logos/maoershan.png', bg: '#f0f9ff', accent: '#0284c7' },
  { id: 'gulongshan', label: '古龙山', logoUrl: '/assets/logos/gulongshan-tongling-mark.png', bg: '#ecfeff', accent: '#0891b2' },
  { id: 'baishawan', label: '白沙湾', logoUrl: '/assets/logos/baishawan-color.png', bg: '#eff6ff', accent: '#2563eb' },
  { id: 'xiuqiu', label: '壮锦绣球', emoji: '🪅', bg: '#fdf2f8', accent: '#db2777' },
  { id: 'tonggu', label: '壮族铜鼓', emoji: '🥁', bg: '#fef3c7', accent: '#b45309' },
  { id: 'palm', label: '大王椰', emoji: '🌴', bg: '#f0fdf4', accent: '#16a34a' },
];

interface LayerTile {
  uid: string;
  typeId: string;
  layer: number;
  /** Grid coordinates in half-tile units (each tile is 2x2 units -> crisp half-step stacking!) */
  gx: number;
  gy: number;
  status: 'board' | 'tray' | 'removed' | 'holding';
}

interface UndoSnapshot {
  tiles: LayerTile[];
  trayIds: string[];
  holdingIds: string[];
  score: number;
}

const TILE_W = 54;
const TILE_H = 60;
const HALF_STEP_X = 29;
const HALF_STEP_Y = 31;
const MAX_TRAY = 7;

function buildLayeredLevel(difficulty: 'warmup' | 'master'): LayerTile[] {
  const coords: Array<{ layer: number; gx: number; gy: number }> = [];
  if (difficulty === 'warmup') {
    // 54 tiles = 18 triples across 3 scenic pyramid layers (super fun, very winnable)
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        coords.push({ layer: 0, gx: c * 2, gy: r * 2 });
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ layer: 1, gx: c * 2 + 2, gy: r * 2 + 1 });
      }
    }
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ layer: 2, gx: c * 2 + 2, gy: r * 2 + 3 });
      }
    }
  } else {
    // 78 tiles = 26 triples across 4 layers
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        coords.push({ layer: 0, gx: c * 2, gy: r * 2 });
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        coords.push({ layer: 1, gx: c * 2 + 1, gy: r * 2 + 1 });
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ layer: 2, gx: c * 2 + 2, gy: r * 2 + 1 });
      }
    }
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ layer: 3, gx: c * 2 + 2, gy: r * 2 + 2 });
      }
    }
  }

  // Ensure exact multiple of 3
  const usableCount = Math.floor(coords.length / 3) * 3;
  const trimmed = coords.slice(0, usableCount);
  const typePool = difficulty === 'warmup' ? BAGUI_TILE_TYPES.slice(0, 6) : BAGUI_TILE_TYPES;
  const deck: string[] = [];
  const triples = usableCount / 3;
  for (let i = 0; i < triples; i++) {
    const tid = typePool[i % typePool.length].id;
    deck.push(tid, tid, tid);
  }
  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return trimmed.map((pos, idx) => ({
    uid: `t_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    typeId: deck[idx],
    layer: pos.layer,
    gx: pos.gx,
    gy: pos.gy,
    status: 'board',
  }));
}

function isTileBlocked(tile: LayerTile, boardTiles: LayerTile[]): boolean {
  if (tile.status !== 'board') return false;
  for (const other of boardTiles) {
    if (other.uid === tile.uid || other.status !== 'board') continue;
    if (other.layer > tile.layer) {
      if (Math.abs(other.gx - tile.gx) < 2 && Math.abs(other.gy - tile.gy) < 2) {
        return true;
      }
    }
  }
  return false;
}

export const BaguiMatch3Game: React.FC<MiniGameWidgetProps> = ({
  context,
  onScore,
  onComplete,
}) => {
  const [difficulty, setDifficulty] = useState<'warmup' | 'master'>('warmup');
  const [tiles, setTiles] = useState<LayerTile[]>(() => buildLayeredLevel('warmup'));
  const [trayIds, setTrayIds] = useState<string[]>([]);
  const [holdingIds, setHoldingIds] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [undoLeft, setUndoLeft] = useState(2);
  const [removeOutLeft, setRemoveOutLeft] = useState(2);
  const [shuffleLeft, setShuffleLeft] = useState(2);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const historyRef = useRef<UndoSnapshot[]>([]);
  const submittedRef = useRef(false);

  const typeMap = useMemo(() => {
    const m = new Map<string, TileTypeDef>();
    for (const t of BAGUI_TILE_TYPES) m.set(t.id, t);
    return m;
  }, []);

  const resetLevel = useCallback((mode: 'warmup' | 'master') => {
    setDifficulty(mode);
    setTiles(buildLayeredLevel(mode));
    setTrayIds([]);
    setHoldingIds([]);
    setScore(0);
    setCombo(0);
    setUndoLeft(2);
    setRemoveOutLeft(2);
    setShuffleLeft(2);
    setStatus('playing');
    historyRef.current = [];
    submittedRef.current = false;
  }, []);

  const finalize = useCallback(
    (finalScore: number, outcome: 'won' | 'lost' | 'manual') => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      const bonus = outcome === 'won' ? (difficulty === 'master' ? 60 : 35) : 0;
      const rewardCoins = Math.max(10, Math.min(150, Math.floor(finalScore / 18) + bonus));
      if (outcome === 'won') miniGameSfx.playWin();
      else if (outcome === 'lost') miniGameSfx.playFail();
      else miniGameSfx.playMatch(2);

      onComplete({
        gameId: 'bagui-match3',
        score: finalScore,
        rewardCoins,
        summary:
          outcome === 'won'
            ? `《八桂风物叠层三消》${difficulty === 'master' ? '大师关' : '热身关'}通关！得分 ${finalScore}`
            : `《八桂风物叠层三消》结算得分 ${finalScore}`,
        achievementIds: outcome === 'won' ? [`bagui-match3:clear-${difficulty}`] : undefined,
      });
    },
    [difficulty, onComplete]
  );

  const boardTiles = useMemo(() => tiles.filter((t) => t.status === 'board'), [tiles]);

  const blockedSet = useMemo(() => {
    const s = new Set<string>();
    for (const t of boardTiles) {
      if (isTileBlocked(t, boardTiles)) s.add(t.uid);
    }
    return s;
  }, [boardTiles]);

  const pickTile = useCallback(
    (tile: LayerTile) => {
      if (status !== 'playing') return;
      if (tile.status === 'board' && blockedSet.has(tile.uid)) return;
      if (trayIds.length >= MAX_TRAY) return;

      historyRef.current.push({
        tiles: tiles.map((x) => ({ ...x })),
        trayIds: [...trayIds],
        holdingIds: [...holdingIds],
        score,
      });
      if (historyRef.current.length > 10) historyRef.current.shift();

      const nextTiles = tiles.map((t) =>
        t.uid === tile.uid ? { ...t, status: 'tray' as const } : t
      );
      const nextHolding = holdingIds.filter((id) => id !== tile.uid);

      // Group identical types adjacent in the tray (classic sheeps-match UX)
      const nextTray = [...trayIds];
      let insertIdx = nextTray.length;
      for (let i = nextTray.length - 1; i >= 0; i--) {
        const existing = nextTiles.find((x) => x.uid === nextTray[i]);
        if (existing?.typeId === tile.typeId) {
          insertIdx = i + 1;
          break;
        }
      }
      nextTray.splice(insertIdx, 0, tile.uid);

      // Check triple match
      const sameIds = nextTray.filter(
        (id) => nextTiles.find((x) => x.uid === id)?.typeId === tile.typeId
      );
      let nextScore = score;
      let finalTray = nextTray;
      let finalTiles = nextTiles;

      if (sameIds.length >= 3) {
        const removeSet = new Set(sameIds.slice(0, 3));
        finalTray = nextTray.filter((id) => !removeSet.has(id));
        finalTiles = nextTiles.map((t) =>
          removeSet.has(t.uid) ? { ...t, status: 'removed' as const } : t
        );
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        nextScore = score + 60 + Math.min(5, nextCombo) * 15;
        miniGameSfx.playMatch(nextCombo);
      } else {
        setCombo(0);
        miniGameSfx.playTone(480, 0.06, 'sine', 0.08, 540);
      }

      setTiles(finalTiles);
      setTrayIds(finalTray);
      setHoldingIds(nextHolding);
      setScore(nextScore);
      onScore(nextScore);

      const remainingActive = finalTiles.filter(
        (t) => t.status === 'board' || t.status === 'holding' || t.status === 'tray'
      ).length;

      if (remainingActive === 0) {
        const winScore = nextScore + 220;
        setScore(winScore);
        onScore(winScore);
        setStatus('won');
        finalize(winScore, 'won');
      } else if (finalTray.length >= MAX_TRAY) {
        setStatus('lost');
        finalize(nextScore, 'lost');
      }
    },
    [blockedSet, combo, finalize, holdingIds, onScore, score, status, tiles, trayIds]
  );

  const handleUndo = () => {
    if (status !== 'playing' || undoLeft <= 0 || historyRef.current.length === 0) return;
    const snap = historyRef.current.pop()!;
    setTiles(snap.tiles);
    setTrayIds(snap.trayIds);
    setHoldingIds(snap.holdingIds);
    setScore(snap.score);
    setUndoLeft((u) => u - 1);
    miniGameSfx.playTone(360, 0.08, 'triangle', 0.09, 280);
  };

  const handleMoveOut3 = () => {
    if (status !== 'playing' || removeOutLeft <= 0 || trayIds.length === 0) return;
    const toLift = trayIds.slice(0, 3);
    const liftSet = new Set(toLift);
    setTrayIds((prev) => prev.filter((id) => !liftSet.has(id)));
    setHoldingIds((prev) => [...prev, ...toLift]);
    setTiles((prev) =>
      prev.map((t) => (liftSet.has(t.uid) ? { ...t, status: 'holding' as const } : t))
    );
    setRemoveOutLeft((n) => n - 1);
    miniGameSfx.playTone(620, 0.1, 'triangle', 0.1, 820);
  };

  const handleShuffle = () => {
    if (status !== 'playing' || shuffleLeft <= 0) return;
    const boardOnly = tiles.filter((t) => t.status === 'board');
    const types = boardOnly.map((t) => t.typeId);
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    let idx = 0;
    setTiles((prev) =>
      prev.map((t) => (t.status === 'board' ? { ...t, typeId: types[idx++] } : t))
    );
    setShuffleLeft((n) => n - 1);
    miniGameSfx.playPop(2);
  };

  const renderTileCard = (
    tile: LayerTile,
    blocked: boolean,
    onClick?: () => void,
    compact = false
  ) => {
    const def = typeMap.get(tile.typeId) ?? BAGUI_TILE_TYPES[0];
    return (
      <button
        key={tile.uid}
        type="button"
        disabled={blocked}
        onClick={onClick}
        style={{
          backgroundColor: def.bg,
          borderColor: blocked ? '#94a3b8' : def.accent,
          width: compact ? 46 : TILE_W,
          height: compact ? 50 : TILE_H,
        }}
        className={[
          'flex flex-col items-center justify-center rounded-xl border-2 p-1 text-center shadow-[0_4px_0_rgba(15,41,38,0.22)] transition select-none',
          blocked
            ? 'cursor-not-allowed brightness-60 saturate-50'
            : 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5',
        ].join(' ')}
      >
        {def.logoUrl ? (
          <img
            src={def.logoUrl}
            alt={def.label}
            draggable={false}
            className={compact ? 'h-6 w-6 object-contain' : 'h-7 w-7 object-contain'}
          />
        ) : (
          <span className={compact ? 'text-lg leading-none' : 'text-xl leading-none'}>
            {def.emoji}
          </span>
        )}
        <span
          className="mt-0.5 w-full truncate text-[9px] font-black leading-none"
          style={{ color: def.accent }}
        >
          {def.label}
        </span>
      </button>
    );
  };

  const remainingCount = tiles.filter((t) => t.status !== 'removed').length;

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Top Status & Mode Strip */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-900/12 bg-white px-3.5 py-2 text-xs">
        <div className="flex items-center gap-3 font-black">
          <span className="text-amber-700">得分 {score}</span>
          <span className="text-teal-800">剩余 {remainingCount} 张</span>
          <span className="hidden text-[#476661] sm:inline">
            最高 {Math.max(score, context.bestScore ?? 0)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(['warmup', 'master'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => resetLevel(m)}
              className={[
                'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold transition',
                difficulty === m
                  ? 'bg-teal-700 text-white'
                  : 'bg-teal-900/5 text-teal-900 hover:bg-teal-900/10',
              ].join(' ')}
            >
              {m === 'warmup' ? '热身关 (54张)' : '大师关 (78张)'}
            </button>
          ))}
        </div>
      </div>

      {/* Layered Board */}
      <div className="relative flex w-full justify-center overflow-x-auto rounded-2xl border border-emerald-700/20 bg-gradient-to-b from-[#e8f8f0] to-[#d9f2e6] py-3">
        <div
          className="relative"
          style={{ width: 12 * HALF_STEP_X + 26, height: 10 * HALF_STEP_Y + 34 }}
        >
          {boardTiles
            .slice()
            .sort((a, b) => a.layer - b.layer)
            .map((tile) => {
              const blocked = blockedSet.has(tile.uid);
              return (
                <div
                  key={tile.uid}
                  style={{
                    position: 'absolute',
                    left: tile.gx * HALF_STEP_X + 10,
                    top: tile.gy * HALF_STEP_Y + 6 - tile.layer * 3,
                    zIndex: tile.layer * 10 + 1,
                  }}
                >
                  {renderTileCard(tile, blocked, () => pickTile(tile))}
                </div>
              );
            })}
        </div>

        {status !== 'playing' && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0f2926]/74 p-5 text-center text-white backdrop-blur-xs">
            <div className="text-2xl font-black">
              {status === 'won' ? '🎉 八桂风物全部消完！' : '😅 暂存槽满啦'}
            </div>
            <div className="mt-1.5 text-xs font-bold text-amber-200">本局得分：{score}</div>
            <button
              type="button"
              onClick={() => resetLevel(difficulty)}
              className="mt-4 cursor-pointer rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 px-6 py-2 text-xs font-black text-white shadow-lg"
            >
              再玩一局
            </button>
          </div>
        )}
      </div>

      {/* Holding Area (lifted tiles from Move-Out-3 prop) */}
      {holdingIds.length > 0 && (
        <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-50/80 px-3 py-1.5">
          <span className="text-[10px] font-black text-amber-800">暂移区</span>
          {holdingIds.map((id) => {
            const tile = tiles.find((t) => t.uid === id);
            return tile ? renderTileCard(tile, false, () => pickTile(tile), true) : null;
          })}
        </div>
      )}

      {/* 7-Slot Matching Tray */}
      <div className="grid w-full max-w-[366px] grid-cols-7 gap-1 rounded-2xl border-2 border-amber-700/30 bg-[#fef6e4] p-1.5 shadow-inner sm:gap-1.5 sm:px-3 sm:py-2">
        {Array.from({ length: MAX_TRAY }).map((_, idx) => {
          const tid = trayIds[idx];
          const tile = tid ? tiles.find((t) => t.uid === tid) : null;
          return (
            <div
              key={idx}
              className="flex h-[50px] w-full items-center justify-center rounded-xl border border-dashed border-amber-700/25 bg-white/60"
            >
              {tile && renderTileCard(tile, false, undefined, true)}
            </div>
          );
        })}
      </div>

      {/* Strategy Props & Settlement */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          disabled={status !== 'playing' || removeOutLeft <= 0 || trayIds.length === 0}
          onClick={handleMoveOut3}
          className="cursor-pointer rounded-full border border-teal-700/25 bg-white px-3 py-1.5 font-extrabold text-teal-900 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          ⬆ 移出3张 ({removeOutLeft})
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || undoLeft <= 0 || historyRef.current.length === 0}
          onClick={handleUndo}
          className="cursor-pointer rounded-full border border-teal-700/25 bg-white px-3 py-1.5 font-extrabold text-teal-900 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          ↩ 撤回 ({undoLeft})
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || shuffleLeft <= 0}
          onClick={handleShuffle}
          className="cursor-pointer rounded-full border border-teal-700/25 bg-white px-3 py-1.5 font-extrabold text-teal-900 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          🔀 洗牌 ({shuffleLeft})
        </button>
        <button
          type="button"
          disabled={status !== 'playing' || score === 0}
          onClick={() => finalize(score, 'manual')}
          className="cursor-pointer rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-1.5 font-black text-white shadow-xs hover:brightness-105 disabled:opacity-45"
        >
          提前结算领币
        </button>
      </div>
    </div>
  );
};
