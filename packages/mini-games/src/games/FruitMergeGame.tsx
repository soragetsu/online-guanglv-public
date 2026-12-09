import React, { useCallback, useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import { miniGameSfx } from '../sound-fx';
import type { MiniGameWidgetProps } from '../types';

interface GuangxiFruitDef {
  level: number;
  name: string;
  radius: number;
  fill: string;
  stroke: string;
  highlight: string;
  score: number;
  emoji: string;
}

const GUANGXI_FRUITS: readonly GuangxiFruitDef[] = [
  { level: 0, name: '阳朔金桔', radius: 17, fill: '#f59e0b', stroke: '#b45309', highlight: '#fde68a', score: 10, emoji: '🍊' },
  { level: 1, name: '荔浦砂糖橘', radius: 23, fill: '#f97316', stroke: '#c2410c', highlight: '#fed7aa', score: 25, emoji: '🍊' },
  { level: 2, name: '北流百香果', radius: 29, fill: '#7e22ce', stroke: '#581c87', highlight: '#e9d5ff', score: 45, emoji: '🟣' },
  { level: 3, name: '武鸣沃柑', radius: 36, fill: '#ea580c', stroke: '#9a3412', highlight: '#fdba74', score: 80, emoji: '🟠' },
  { level: 4, name: '灵山荔枝', radius: 43, fill: '#e11d48', stroke: '#881337', highlight: '#fecdd3', score: 130, emoji: '🔴' },
  { level: 5, name: '百色青芒', radius: 51, fill: '#84cc16', stroke: '#3f6212', highlight: '#fef08a', score: 200, emoji: '🥭' },
  { level: 6, name: '南宁火龙果', radius: 60, fill: '#db2777', stroke: '#831843', highlight: '#fbcfe8', score: 320, emoji: '🐉' },
  { level: 7, name: '广西大西瓜', radius: 72, fill: '#15803d', stroke: '#14532d', highlight: '#86efac', score: 520, emoji: '🍉' },
];

interface FruitBody extends Matter.Body {
  fruitLevel?: number;
  merged?: boolean;
  spawnedAt?: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingScoreText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const BOARD_W = 360;
const BOARD_H = 500;
const DANGER_Y = 82;
const DROP_Y = 44;

function pickNextDropLevel(): number {
  const r = Math.random();
  if (r < 0.36) return 0;
  if (r < 0.66) return 1;
  if (r < 0.88) return 2;
  return 3;
}

function drawStylizedFruit(
  ctx: CanvasRenderingContext2D,
  def: GuangxiFruitDef,
  x: number,
  y: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const r = def.radius;
  const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.1, 0, 0, r);
  grad.addColorStop(0, def.highlight);
  grad.addColorStop(0.52, def.fill);
  grad.addColorStop(1, def.stroke);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = def.stroke;
  ctx.stroke();

  // Watermelon stripes / dragonfruit scales / lychee dots
  if (def.level === 7) {
    ctx.strokeStyle = 'rgba(20, 83, 45, 0.55)';
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 18, 0, r * 0.86, -0.9, 0.9);
      ctx.stroke();
    }
  } else if (def.level === 6) {
    ctx.fillStyle = '#4ade80';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4), 7, 3.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.level === 4) {
    ctx.fillStyle = 'rgba(255, 228, 230, 0.38)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute leaf accent on top
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(3, -r + 2, Math.max(4, r * 0.2), Math.max(2.5, r * 0.1), -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Glossy specular dot
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Friendly kawaii eyes & smile
  const eyeY = -r * 0.06;
  const eyeX = r * 0.26;
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(-eyeX, eyeY, Math.max(1.8, r * 0.08), 0, Math.PI * 2);
  ctx.arc(eyeX, eyeY, Math.max(1.8, r * 0.08), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = Math.max(1.4, r * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, r * 0.06, r * 0.15, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Compact fruit label for mid/large fruits
  if (r >= 29) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `900 ${Math.max(10, Math.round(r * 0.26))}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.name.slice(-2), 0, r * 0.44);
  }

  ctx.restore();
}

export const FruitMergeGame: React.FC<MiniGameWidgetProps> = ({
  context,
  onScore,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Matter.Engine | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const floatsRef = useRef<FloatingScoreText[]>([]);
  const aimXRef = useRef<number>(BOARD_W * 0.5);
  const canDropRef = useRef<boolean>(true);
  const dropCooldownRef = useRef<number>(0);
  const currentLevelRef = useRef<number>(0);
  const nextLevelRef = useRef<number>(1);
  const scoreRef = useRef<number>(0);
  const maxFruitRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const comboResetRef = useRef<number>(0);
  const dangerTimerRef = useRef<number>(0);
  const gameOverRef = useRef<boolean>(false);
  const submittedRef = useRef<boolean>(false);

  const [score, setScore] = useState(0);
  const [nextLevel, setNextLevel] = useState(1);
  const [maxFruitLevel, setMaxFruitLevel] = useState(0);
  const [dangerRatio, setDangerRatio] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [restartKey, setRestartKey] = useState(0);

  const callbacksRef = useRef({ onScore, onComplete });
  callbacksRef.current = { onScore, onComplete };

  const finishGame = useCallback((manual = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    gameOverRef.current = true;
    setGameOver(true);

    const finalScore = scoreRef.current;
    const reachedMelon = maxFruitRef.current >= 7;
    const rewardCoins = Math.max(
      10,
      Math.min(140, Math.floor(finalScore / 28) + (reachedMelon ? 45 : 10))
    );
    if (reachedMelon) miniGameSfx.playWin();
    else if (!manual) miniGameSfx.playFail();
    else miniGameSfx.playMatch(3);

    callbacksRef.current.onComplete({
      gameId: 'fruit-merge',
      score: finalScore,
      rewardCoins,
      summary: `《合成广西大水果》得分 ${finalScore} · 最高合成「${GUANGXI_FRUITS[maxFruitRef.current].name}」`,
      achievementIds: reachedMelon ? ['fruit-merge:watermelon'] : undefined,
    });
  }, []);

  const spawnFruitBody = useCallback((x: number, y: number, level: number): FruitBody => {
    const def = GUANGXI_FRUITS[level];
    const body = Matter.Bodies.circle(x, y, def.radius, {
      restitution: 0.24,
      friction: 0.35,
      frictionAir: 0.008,
      density: 0.0018 + level * 0.0003,
      label: `fruit-${level}`,
    }) as FruitBody;
    body.fruitLevel = level;
    body.merged = false;
    body.spawnedAt = performance.now();
    return body;
  }, []);

  const dropCurrentFruit = useCallback(() => {
    if (gameOverRef.current || !canDropRef.current || !engineRef.current) return;
    const lvl = currentLevelRef.current;
    const r = GUANGXI_FRUITS[lvl].radius;
    const clampedX = Math.max(r + 8, Math.min(BOARD_W - r - 8, aimXRef.current));
    const body = spawnFruitBody(clampedX, DROP_Y, lvl);
    Matter.Composite.add(engineRef.current.world, body);
    miniGameSfx.playTone(300 + lvl * 35, 0.07, 'sine', 0.08, 220);

    canDropRef.current = false;
    dropCooldownRef.current = 0.36;
    currentLevelRef.current = nextLevelRef.current;
    const upcoming = pickNextDropLevel();
    nextLevelRef.current = upcoming;
    setNextLevel(upcoming);
  }, [spawnFruitBody]);

  useEffect(() => {
    submittedRef.current = false;
    gameOverRef.current = false;
    scoreRef.current = 0;
    maxFruitRef.current = 0;
    comboRef.current = 0;
    dangerTimerRef.current = 0;
    particlesRef.current = [];
    floatsRef.current = [];
    currentLevelRef.current = pickNextDropLevel();
    const upcoming = pickNextDropLevel();
    nextLevelRef.current = upcoming;
    canDropRef.current = true;
    dropCooldownRef.current = 0;
    setScore(0);
    setMaxFruitLevel(0);
    setNextLevel(upcoming);
    setDangerRatio(0);
    setGameOver(false);

    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 1.42, scale: 0.001 },
    });
    engineRef.current = engine;

    const wallOpts = { isStatic: true, friction: 0.4, restitution: 0.1, label: 'wall' };
    const floor = Matter.Bodies.rectangle(BOARD_W / 2, BOARD_H + 18, BOARD_W + 40, 36, wallOpts);
    const leftWall = Matter.Bodies.rectangle(-18, BOARD_H / 2, 36, BOARD_H * 2, wallOpts);
    const rightWall = Matter.Bodies.rectangle(BOARD_W + 18, BOARD_H / 2, 36, BOARD_H * 2, wallOpts);
    Matter.Composite.add(engine.world, [floor, leftWall, rightWall]);

    Matter.Events.on(engine, 'collisionStart', (ev) => {
      if (gameOverRef.current) return;
      for (const pair of ev.pairs) {
        const a = pair.bodyA as FruitBody;
        const b = pair.bodyB as FruitBody;
        if (
          a.fruitLevel === undefined ||
          b.fruitLevel === undefined ||
          a.merged ||
          b.merged ||
          a.fruitLevel !== b.fruitLevel
        ) {
          continue;
        }
        const lvl = a.fruitLevel;
        a.merged = true;
        b.merged = true;

        const mx = (a.position.x + b.position.x) * 0.5;
        const my = (a.position.y + b.position.y) * 0.5;
        Matter.Composite.remove(engine.world, [a, b]);

        comboRef.current += 1;
        comboResetRef.current = 1.15;

        const nextLvl = Math.min(GUANGXI_FRUITS.length - 1, lvl + 1);
        const def = GUANGXI_FRUITS[nextLvl];
        if (lvl < GUANGXI_FRUITS.length - 1) {
          const mergedBody = spawnFruitBody(mx, my, nextLvl);
          Matter.Body.setVelocity(mergedBody, { x: 0, y: -1.8 });
          Matter.Composite.add(engine.world, mergedBody);
        }

        const gained = Math.round(def.score * (1 + Math.min(4, comboRef.current - 1) * 0.25));
        scoreRef.current += gained;
        setScore(scoreRef.current);
        callbacksRef.current.onScore(scoreRef.current);

        if (nextLvl > maxFruitRef.current) {
          maxFruitRef.current = nextLvl;
          setMaxFruitLevel(nextLvl);
        }

        miniGameSfx.playPop(comboRef.current);
        floatsRef.current.push({
          x: mx,
          y: my - 10,
          text: comboRef.current > 1 ? `+${gained} ×${comboRef.current}` : `+${gained}`,
          color: def.stroke,
          life: 1,
        });
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
          const spd = 1.6 + Math.random() * 3.4;
          particlesRef.current.push({
            x: mx,
            y: my,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 1.2,
            r: 3 + Math.random() * 3.5,
            color: i % 2 === 0 ? def.fill : def.highlight,
            life: 0.55,
            maxLife: 0.55,
          });
        }
      }
    });

    let raf = 0;
    let lastTs = performance.now();
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      const dt = Math.min(0.033, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      if (!gameOverRef.current) {
        Matter.Engine.update(engine, dt * 1000);
        if (!canDropRef.current) {
          dropCooldownRef.current -= dt;
          if (dropCooldownRef.current <= 0) {
            canDropRef.current = true;
          }
        }
        if (comboResetRef.current > 0) {
          comboResetRef.current -= dt;
          if (comboResetRef.current <= 0) comboRef.current = 0;
        }

        // Danger line check (settled fruits crossing DANGER_Y for > 2.4s)
        const bodies = Matter.Composite.allBodies(engine.world) as FruitBody[];
        let overflowing = false;
        for (const body of bodies) {
          if (body.fruitLevel === undefined) continue;
          if (now - (body.spawnedAt ?? 0) < 950) continue;
          const r = GUANGXI_FRUITS[body.fruitLevel].radius;
          if (body.position.y - r < DANGER_Y && Math.abs(body.velocity.y) < 1.8) {
            overflowing = true;
            break;
          }
        }
        if (overflowing) {
          dangerTimerRef.current += dt;
          setDangerRatio(Math.min(1, dangerTimerRef.current / 2.4));
          if (dangerTimerRef.current >= 2.4) {
            finishGame(false);
          }
        } else if (dangerTimerRef.current > 0) {
          dangerTimerRef.current = Math.max(0, dangerTimerRef.current - dt * 1.6);
          setDangerRatio(Math.min(1, dangerTimerRef.current / 2.4));
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      // Warm Guangxi fruit stall backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, BOARD_H);
      bg.addColorStop(0, '#fffbeb');
      bg.addColorStop(1, '#fef3c7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);

      // Danger dashed line
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = dangerTimerRef.current > 0.2 ? '#e11d48' : 'rgba(217, 119, 6, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, DANGER_Y);
      ctx.lineTo(BOARD_W - 8, DANGER_Y);
      ctx.stroke();
      ctx.restore();

      // Aim guide & pending fruit preview
      if (!gameOverRef.current && canDropRef.current) {
        const curDef = GUANGXI_FRUITS[currentLevelRef.current];
        const cx = Math.max(curDef.radius + 8, Math.min(BOARD_W - curDef.radius - 8, aimXRef.current));
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(13, 148, 136, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, DROP_Y + curDef.radius);
        ctx.lineTo(cx, BOARD_H - 6);
        ctx.stroke();
        ctx.restore();
        drawStylizedFruit(ctx, curDef, cx, DROP_Y, 0);
      }

      // Draw all Matter.js fruit bodies
      const bodies = Matter.Composite.allBodies(engine.world) as FruitBody[];
      for (const body of bodies) {
        if (body.fruitLevel === undefined) continue;
        drawStylizedFruit(ctx, GUANGXI_FRUITS[body.fruitLevel], body.position.x, body.position.y, body.angle);
      }

      // Juice burst particles
      const aliveParticles: BurstParticle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.life -= dt;
        if (p.life > 0) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          aliveParticles.push(p);
        }
      }
      ctx.globalAlpha = 1;
      particlesRef.current = aliveParticles;

      // Floating score popups
      const aliveFloats: FloatingScoreText[] = [];
      for (const f of floatsRef.current) {
        f.y -= 34 * dt;
        f.life -= dt;
        if (f.life > 0) {
          ctx.globalAlpha = Math.min(1, f.life * 1.4);
          ctx.fillStyle = f.color;
          ctx.font = '900 16px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(f.text, f.x, f.y);
          aliveFloats.push(f);
        }
      }
      ctx.globalAlpha = 1;
      floatsRef.current = aliveFloats;
    };

    raf = requestAnimationFrame(render);

    const onKeyDown = (e: KeyboardEvent) => {
      if (gameOverRef.current) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        aimXRef.current = Math.max(24, aimXRef.current - 20);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        aimXRef.current = Math.min(BOARD_W - 24, aimXRef.current + 20);
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
        e.preventDefault();
        dropCurrentFruit();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
      engineRef.current = null;
    };
  }, [dropCurrentFruit, finishGame, restartKey, spawnFruitBody]);

  const updateAimFromClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = BOARD_W / Math.max(1, rect.width);
    aimXRef.current = Math.max(20, Math.min(BOARD_W - 20, (clientX - rect.left) * scaleX));
  };

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-center">
      {/* Main Matter.js Canvas Board */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-amber-600/35 bg-amber-50 shadow-inner">
        <canvas
          ref={canvasRef}
          width={BOARD_W}
          height={BOARD_H}
          onPointerMove={(e) => updateAimFromClientX(e.clientX)}
          onPointerDown={(e) => {
            updateAimFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            updateAimFromClientX(e.clientX);
            dropCurrentFruit();
          }}
          style={{ touchAction: 'none' }}
          className="block w-full max-w-[360px] cursor-crosshair select-none"
        />

        {dangerRatio > 0.05 && !gameOver && (
          <div className="pointer-events-none absolute inset-x-3 top-2 rounded-full bg-rose-600/90 px-3 py-1 text-center text-[11px] font-black text-white shadow">
            警戒线告急！{Math.round(dangerRatio * 100)}%
          </div>
        )}

        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f2926]/72 p-6 text-center text-white backdrop-blur-xs">
            <div className="text-2xl font-black">🍉 酸嘢摊满载而归！</div>
            <div className="mt-2 text-sm font-bold text-amber-200">
              本局得分：{score} · 最高合成：{GUANGXI_FRUITS[maxFruitLevel].name}
            </div>
            <button
              type="button"
              onClick={() => setRestartKey((k) => k + 1)}
              className="mt-4 cursor-pointer rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-105"
            >
              再来一局
            </button>
          </div>
        )}
      </div>

      {/* Right Side Info & Fruit Evolution Ladder */}
      <div className="flex w-full max-w-[260px] flex-col gap-2.5 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-amber-600/20 bg-amber-50/80 p-3">
            <div className="text-[10px] font-bold text-amber-800">当前得分</div>
            <div className="mt-0.5 font-mono text-xl font-black text-amber-950">{score}</div>
          </div>
          <div className="rounded-2xl border border-teal-700/20 bg-teal-50/80 p-3">
            <div className="text-[10px] font-bold text-teal-800">历史最高</div>
            <div className="mt-0.5 font-mono text-xl font-black text-teal-950">
              {Math.max(score, context.bestScore ?? 0)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-teal-900/12 bg-white px-3.5 py-2.5">
          <span className="font-bold text-[#476661]">下一个水果</span>
          <span className="flex items-center gap-1.5 font-black text-[#0f2926]">
            <span
              className="inline-block h-4 w-4 rounded-full border border-black/15"
              style={{ backgroundColor: GUANGXI_FRUITS[nextLevel].fill }}
            />
            {GUANGXI_FRUITS[nextLevel].name}
          </span>
        </div>

        <div className="rounded-2xl border border-teal-900/12 bg-white p-3">
          <div className="mb-2 text-[11px] font-black text-teal-900">
            八桂水果进化链（MIT matter-js 物理）
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {GUANGXI_FRUITS.map((f) => {
              const reached = f.level <= maxFruitLevel;
              return (
                <div
                  key={f.level}
                  className={[
                    'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold',
                    reached
                      ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500/30'
                      : 'bg-slate-50 text-slate-500',
                  ].join(' ')}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: f.fill }}
                  />
                  <span className="truncate">{f.name}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={gameOver}
            onClick={() => finishGame(true)}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-2 font-black text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
          >
            结算领广旅币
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
          操作：鼠标移动或手指滑动瞄准，点击/松手/空格投果。同款广西水果碰撞即合成升级！
        </p>
      </div>
    </div>
  );
};
