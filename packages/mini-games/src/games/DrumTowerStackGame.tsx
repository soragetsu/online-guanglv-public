import React, { useCallback, useEffect, useRef, useState } from 'react';
import { miniGameSfx } from '../sound-fx';
import type { MiniGameWidgetProps } from '../types';

type TowerSkin = 'drum-tower' | 'guanglv-hq';

interface StackedBlock {
  x: number;
  width: number;
  floor: number;
  perfect: boolean;
}

interface FallingSlice {
  x: number;
  y: number;
  width: number;
  vy: number;
  vx: number;
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
}

interface PerfectRing {
  x: number;
  y: number;
  w: number;
  life: number;
}

const CANVAS_W = 400;
const CANVAS_H = 480;
const BLOCK_H = 26;
const BASE_Y = 415;
const INITIAL_W = 190;

function getBlockPalette(skin: TowerSkin, floor: number): {
  top: string;
  front: string;
  eave: string;
  windowCol: string;
} {
  if (skin === 'drum-tower') {
    const shade = (floor % 5) * 6;
    return {
      top: `rgb(${168 - shade}, ${92 - shade}, ${54 - Math.floor(shade / 2)})`,
      front: `rgb(${135 - shade}, ${64 - shade}, ${36 - Math.floor(shade / 2)})`,
      eave: '#1e3a3a',
      windowCol: '#fde68a',
    };
  }
  const shift = (floor * 9) % 45;
  return {
    top: `rgb(${20 + shift}, ${165 - Math.floor(shift / 2)}, ${158})`,
    front: `rgb(${13 + shift}, ${126 - Math.floor(shift / 2)}, ${134})`,
    eave: '#f8fafc',
    windowCol: '#e0f2fe',
  };
}

export const DrumTowerStackGame: React.FC<MiniGameWidgetProps> = ({
  context,
  onScore,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [skin, setSkin] = useState<TowerSkin>('drum-tower');
  const [floorCount, setFloorCount] = useState(0);
  const [score, setScore] = useState(0);
  const [perfectStreak, setPerfectStreak] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [restartKey, setRestartKey] = useState(0);

  const skinRef = useRef<TowerSkin>('drum-tower');
  skinRef.current = skin;

  const stackRef = useRef<StackedBlock[]>([]);
  const slicesRef = useRef<FallingSlice[]>([]);
  const ringsRef = useRef<PerfectRing[]>([]);
  const activeRef = useRef({
    x: 40,
    width: INITIAL_W,
    dir: 1,
    speed: 145,
  });
  const cameraYRef = useRef(0);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const gameOverRef = useRef(false);
  const submittedRef = useRef(false);

  const callbacksRef = useRef({ onScore, onComplete });
  callbacksRef.current = { onScore, onComplete };

  const finishRun = useCallback((manual = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    gameOverRef.current = true;
    setGameOver(true);

    const finalScore = scoreRef.current;
    const floors = Math.max(0, stackRef.current.length - 1);
    const rewardCoins = Math.max(10, Math.min(140, Math.floor(finalScore / 14) + 8));
    if (floors >= 15) miniGameSfx.playWin();
    else if (!manual) miniGameSfx.playFail();
    else miniGameSfx.playMatch(2);

    callbacksRef.current.onComplete({
      gameId: 'drum-tower-stack',
      score: finalScore,
      rewardCoins,
      summary: `《${skinRef.current === 'drum-tower' ? '侗族鼓楼' : '广旅大厦'}叠叠乐》筑起 ${floors} 层 · 得分 ${finalScore}`,
      achievementIds: floors >= 15 ? ['drum-tower:skyline-15'] : undefined,
    });
  }, []);

  const placeCurrentBlock = useCallback(() => {
    if (gameOverRef.current) return;
    const prev = stackRef.current[stackRef.current.length - 1];
    const cur = activeRef.current;
    const nextFloor = stackRef.current.length;

    const delta = cur.x - prev.x;
    const absDelta = Math.abs(delta);
    const perfectThreshold = Math.max(6, prev.width * 0.055);

    if (absDelta <= perfectThreshold) {
      // PERFECT alignment!
      const nextStreak = streakRef.current + 1;
      streakRef.current = nextStreak;
      setPerfectStreak(nextStreak);

      const bonusWidth = nextStreak >= 3 ? Math.min(INITIAL_W, prev.width + 8) : prev.width;
      const alignedX = prev.x - (bonusWidth - prev.width) * 0.5;
      stackRef.current.push({
        x: alignedX,
        width: bonusWidth,
        floor: nextFloor,
        perfect: true,
      });
      ringsRef.current.push({
        x: alignedX,
        y: BASE_Y - nextFloor * BLOCK_H,
        w: bonusWidth,
        life: 0.7,
      });

      const pts = 50 + nextStreak * 20;
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setFloorCount(nextFloor);
      callbacksRef.current.onScore(scoreRef.current);
      miniGameSfx.playStackDrop(nextStreak, true);

      const nextSpeed = Math.min(340, 145 + nextFloor * 8.5);
      activeRef.current = {
        x: nextFloor % 2 === 0 ? 12 : CANVAS_W - bonusWidth - 12,
        width: bonusWidth,
        dir: nextFloor % 2 === 0 ? 1 : -1,
        speed: nextSpeed,
      };
      return;
    }

    // Overlap calculation
    const left = Math.max(prev.x, cur.x);
    const right = Math.min(prev.x + prev.width, cur.x + cur.width);
    const overlapW = right - left;

    if (overlapW <= 6) {
      // Complete miss -> drop entire block & end
      const pal = getBlockPalette(skinRef.current, nextFloor);
      slicesRef.current.push({
        x: cur.x,
        y: BASE_Y - nextFloor * BLOCK_H,
        width: cur.width,
        vy: 0,
        vx: cur.dir * 45,
        rot: 0,
        vrot: cur.dir * 2.4,
        color: pal.front,
        alpha: 1,
      });
      finishRun(false);
      return;
    }

    // Partial hit -> trim overhang slice
    streakRef.current = 0;
    setPerfectStreak(0);
    const pal = getBlockPalette(skinRef.current, nextFloor);
    const cutW = cur.width - overlapW;
    const cutX = delta > 0 ? right : cur.x;
    slicesRef.current.push({
      x: cutX,
      y: BASE_Y - nextFloor * BLOCK_H,
      width: cutW,
      vy: -30,
      vx: delta > 0 ? 68 : -68,
      rot: 0,
      vrot: delta > 0 ? 3.2 : -3.2,
      color: pal.front,
      alpha: 1,
    });

    stackRef.current.push({
      x: left,
      width: overlapW,
      floor: nextFloor,
      perfect: false,
    });

    const pts = 25 + Math.round((overlapW / prev.width) * 20);
    scoreRef.current += pts;
    setScore(scoreRef.current);
    setFloorCount(nextFloor);
    callbacksRef.current.onScore(scoreRef.current);
    miniGameSfx.playStackDrop(nextFloor, false);

    const nextSpeed = Math.min(340, 145 + nextFloor * 8.5);
    activeRef.current = {
      x: nextFloor % 2 === 0 ? 12 : CANVAS_W - overlapW - 12,
      width: overlapW,
      dir: nextFloor % 2 === 0 ? 1 : -1,
      speed: nextSpeed,
    };
  }, [finishRun]);

  useEffect(() => {
    submittedRef.current = false;
    gameOverRef.current = false;
    scoreRef.current = 0;
    streakRef.current = 0;
    cameraYRef.current = 0;
    slicesRef.current = [];
    ringsRef.current = [];
    stackRef.current = [
      {
        x: (CANVAS_W - INITIAL_W) * 0.5,
        width: INITIAL_W,
        floor: 0,
        perfect: false,
      },
    ];
    activeRef.current = {
      x: 20,
      width: INITIAL_W,
      dir: 1,
      speed: 145,
    };
    setScore(0);
    setFloorCount(0);
    setPerfectStreak(0);
    setGameOver(false);

    let raf = 0;
    let lastTs = performance.now();

    const drawFloorBlock = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      floor: number,
      isDrum: boolean
    ) => {
      const pal = getBlockPalette(isDrum ? 'drum-tower' : 'guanglv-hq', floor);
      // 2.5D top bevel
      ctx.fillStyle = pal.top;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8, y - 7);
      ctx.lineTo(x + w + 8, y - 7);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fill();

      // Side depth
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + 8, y - 7);
      ctx.lineTo(x + w + 8, y + BLOCK_H - 7);
      ctx.lineTo(x + w, y + BLOCK_H);
      ctx.closePath();
      ctx.fill();

      // Main front facade
      ctx.fillStyle = pal.front;
      ctx.fillRect(x, y, w, BLOCK_H);

      if (isDrum) {
        // Upturned Dong Drum-Tower wooden eaves & warm lanterns
        ctx.fillStyle = pal.eave;
        ctx.beginPath();
        ctx.moveTo(x - 7, y + 3);
        ctx.lineTo(x + w + 7, y + 3);
        ctx.lineTo(x + w + 2, y - 2);
        ctx.lineTo(x - 2, y - 2);
        ctx.closePath();
        ctx.fill();

        const cols = Math.max(2, Math.floor(w / 24));
        const step = w / cols;
        ctx.fillStyle = pal.windowCol;
        for (let i = 0; i < cols; i++) {
          ctx.fillRect(x + i * step + step * 0.34, y + 9, Math.max(4, step * 0.32), 11);
        }
      } else {
        // Guanglv HQ glass curtain mullions & warm white trim
        ctx.fillStyle = pal.eave;
        ctx.fillRect(x, y, w, 3);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
        const panes = Math.max(2, Math.floor(w / 18));
        const pw = w / panes;
        for (let i = 0; i < panes; i++) {
          ctx.fillRect(x + i * pw + 3, y + 6, Math.max(4, pw - 6), BLOCK_H - 10);
        }
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const cur = activeRef.current;
      if (!gameOverRef.current) {
        cur.x += cur.dir * cur.speed * dt;
        if (cur.x <= 8) {
          cur.x = 8;
          cur.dir = 1;
        } else if (cur.x + cur.width >= CANVAS_W - 8) {
          cur.x = CANVAS_W - 8 - cur.width;
          cur.dir = -1;
        }
      }

      const targetCamY = Math.max(0, (stackRef.current.length - 6) * BLOCK_H);
      cameraYRef.current += (targetCamY - cameraYRef.current) * Math.min(1, dt * 6);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      // Altitude-reactive sky gradient (Qinglv Day -> Golden Sunset -> Night Starlight)
      const altT = Math.min(1, (stackRef.current.length - 1) / 22);
      const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      if (altT < 0.5) {
        sky.addColorStop(0, '#bae6fd');
        sky.addColorStop(1, '#ecfeff');
      } else {
        sky.addColorStop(0, '#1e3a5f');
        sky.addColorStop(0.55, '#fb923c');
        sky.addColorStop(1, '#fef3c7');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle distant karst mountain silhouette
      ctx.fillStyle = altT < 0.5 ? 'rgba(13, 148, 136, 0.14)' : 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H);
      ctx.lineTo(40, CANVAS_H - 95);
      ctx.lineTo(110, CANVAS_H - 45);
      ctx.lineTo(190, CANVAS_H - 125);
      ctx.lineTo(275, CANVAS_H - 55);
      ctx.lineTo(355, CANVAS_H - 110);
      ctx.lineTo(CANVAS_W, CANVAS_H - 40);
      ctx.lineTo(CANVAS_W, CANVAS_H);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(0, cameraYRef.current);

      const isDrum = skinRef.current === 'drum-tower';

      // Plaza foundation pedestal
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(36, BASE_Y + BLOCK_H, CANVAS_W - 72, 26);

      // Draw stacked floors
      for (const blk of stackRef.current) {
        const y = BASE_Y - blk.floor * BLOCK_H;
        drawFloorBlock(ctx, blk.x, y, blk.width, blk.floor, isDrum);
      }

      // Draw moving active floor
      if (!gameOverRef.current) {
        const nextFloor = stackRef.current.length;
        const y = BASE_Y - nextFloor * BLOCK_H;
        drawFloorBlock(ctx, cur.x, y, cur.width, nextFloor, isDrum);
      }

      // Draw perfect golden pulse rings
      const aliveRings: PerfectRing[] = [];
      for (const r of ringsRef.current) {
        r.life -= dt;
        if (r.life > 0) {
          const expand = (1 - r.life / 0.7) * 26;
          ctx.strokeStyle = `rgba(250, 204, 21, ${r.life / 0.7})`;
          ctx.lineWidth = 3;
          ctx.strokeRect(r.x - expand * 0.5, r.y - 3, r.w + expand, BLOCK_H + 6);
          aliveRings.push(r);
        }
      }
      ringsRef.current = aliveRings;

      // Draw trimmed falling slices
      const aliveSlices: FallingSlice[] = [];
      for (const s of slicesRef.current) {
        s.vy += 480 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vrot * dt;
        s.alpha -= dt * 0.9;
        if (s.alpha > 0) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, s.alpha);
          ctx.translate(s.x + s.width * 0.5, s.y + BLOCK_H * 0.5);
          ctx.rotate(s.rot);
          ctx.fillStyle = s.color;
          ctx.fillRect(-s.width * 0.5, -BLOCK_H * 0.5, s.width, BLOCK_H);
          ctx.restore();
          aliveSlices.push(s);
        }
      }
      slicesRef.current = aliveSlices;
      ctx.restore();

      // Floor badge overlay
      ctx.fillStyle = 'rgba(15, 41, 38, 0.76)';
      ctx.font = '900 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`第 ${Math.max(0, stackRef.current.length - 1)} 层`, 14, 26);
    };

    raf = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        placeCurrentBlock();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [placeCurrentBlock, restartKey]);

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-center">
      <div className="relative overflow-hidden rounded-2xl border-2 border-teal-700/30 shadow-inner">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={(e) => {
            e.preventDefault();
            placeCurrentBlock();
          }}
          style={{ touchAction: 'none' }}
          className="block w-full max-w-[380px] cursor-pointer select-none"
        />

        {perfectStreak > 0 && !gameOver && (
          <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-white shadow">
            ✨ PERFECT ×{perfectStreak}
          </div>
        )}

        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f2926]/74 p-6 text-center text-white backdrop-blur-xs">
            <div className="text-2xl font-black">
              {skin === 'drum-tower' ? '🏯 侗族鼓楼封顶！' : '🏢 广旅大厦封顶！'}
            </div>
            <div className="mt-2 text-sm font-bold text-amber-200">
              共筑 {floorCount} 层 · 得分 {score}
            </div>
            <button
              type="button"
              onClick={() => setRestartKey((k) => k + 1)}
              className="mt-4 cursor-pointer rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 px-6 py-2 text-xs font-black text-white shadow-lg"
            >
              重新建造
            </button>
          </div>
        )}
      </div>

      <div className="flex w-full max-w-[240px] flex-col gap-2.5 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-teal-700/20 bg-teal-50/80 p-3">
            <div className="text-[10px] font-bold text-teal-800">建筑高度</div>
            <div className="mt-0.5 font-mono text-xl font-black text-teal-950">{floorCount} 层</div>
          </div>
          <div className="rounded-2xl border border-amber-600/20 bg-amber-50/80 p-3">
            <div className="text-[10px] font-bold text-amber-800">本局得分</div>
            <div className="mt-0.5 font-mono text-xl font-black text-amber-950">{score}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-900/12 bg-white p-3">
          <div className="mb-2 text-[11px] font-black text-teal-900">切换地标建筑风格</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'drum-tower', label: '🏯 侗族鼓楼' },
                { id: 'guanglv-hq', label: '🏢 广旅大厦' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSkin(s.id)}
                className={[
                  'cursor-pointer rounded-xl border py-2 text-[11px] font-extrabold transition',
                  skin === s.id
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-teal-900/12 bg-slate-50 text-[#0f2926] hover:bg-teal-50',
                ].join(' ')}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-teal-900/12 bg-white px-3.5 py-2.5 text-[11px] text-[#476661]">
          <div>历史最高分：{Math.max(score, context.bestScore ?? 0)}</div>
          <div className="mt-1">连续 3 次 PERFECT 对齐可微幅加宽楼层！</div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={gameOver || floorCount === 0}
            onClick={() => finishRun(true)}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-2 font-black text-white shadow-sm disabled:opacity-45"
          >
            封顶领币
          </button>
          <button
            type="button"
            onClick={() => setRestartKey((k) => k + 1)}
            className="cursor-pointer rounded-xl border border-teal-900/15 bg-white px-3 py-2 font-bold text-teal-900 hover:bg-teal-50"
          >
            重开
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-[#476661]">
          操作：点击画布、触屏轻点或按空格键精准落层。
        </p>
      </div>
    </div>
  );
};
