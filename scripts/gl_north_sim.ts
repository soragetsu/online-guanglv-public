// 使用正式采样和操控代码，不含跳转或渲染。输出不能代替实机性能。
import { createRiverSampler } from '../worlds/world-gulongshan/src/canyon-spline';
import { RiverMotion } from '../worlds/world-gulongshan/src/river-flow';
import { branchX, longRoute, shortRoute } from '../worlds/world-gulongshan/src/river-graph';
import { Challenge } from '../worlds/world-gulongshan/src/rafting-challenge';
import assert from 'node:assert/strict';

for (const route of [longRoute, shortRoute]) {
  const sampleAt = createRiverSampler(route),
    canyon = { sampleAt };
  let d = 0,
    p = sampleAt(route.launch).point;
  const length = route.lengthM - 43;
  for (let i = 1; i <= Math.ceil(length * 10); i++) {
    const q = sampleAt(Math.min(route.finish, (11 + i / 10) / route.lengthM)).point;
    d += p.distanceTo(q);
    p = q;
  }
  assert.ok(Math.abs(d - length) < 1);
  for (const mode of ['left', 'right', 'tour', 'free', 'stop', 'rush']) {
    const r = new RiverMotion(route),
      score = new Challenge();
    let ticks = 0,
      hold = 0,
      side = 0,
      second = 0,
      prev = 0,
      backup = 0;
    const crossings: number[] = [],
      bumps: number[] = [];
    while (r.t < route.finish && ticks++ < 60000) {
      const m = r.metres,
        x = r.offset;
      const dir = mode === 'left' ? -1 : 1;
      const gate = route.gates.find(([s]) => s > m);
      let target = gate && gate[0] - m < 20 ? gate[1] : 0;
      if (m > 55 && m < 110) target = dir * 4.8;
      if (m > 1650 && m < 1860) target = m < 1695 ? dir * 2.2 : branchX(m + 8, dir);
      const steer =
        mode === 'free' || mode === 'tour'
          ? 0
          : Math.max(-1, Math.min(1, (target - x) * 0.55 - (x - prev) * 12));
      prev = x;
      let throttle = mode === 'free' || mode === 'tour' ? 0 : 1;
      if (mode === 'stop' && r.inBay && hold < 90) throttle = -1;
      if (mode === 'stop' && m > 275 && backup < 100) {
        throttle = -1;
        backup++;
      }
      const boost = mode === 'rush' && ticks % 900 < 120;
      const brace = m > 1465 && m < 1490;
      r.step(1 / 60, canyon, steer, throttle, mode === 'tour', boost, brace);
      if (r.collisions > bumps.length) bumps.push(Math.round(m));
      score.sample(r, m, steer, throttle, mode === 'tour', boost, brace);
      if (r.moored) {
        hold++;
        if (hold >= 90) r.moored = false;
      }
      if (m <= 100 && r.metres > 100) side = r.side;
      if (m <= 1750 && r.metres > 1750) second = r.side;
      if (gate && r.metres >= gate[0]) crossings.push(+r.offset.toFixed(2));
      assert.ok(Number.isFinite(r.offset + r.speed + r.t));
    }
    const result = {
      at: r.metres,
      bumps,
      length: d,
      mode,
      seconds: ticks / 60,
      side,
      second,
      hold,
      cleared: r.cleared,
      collisions: r.collisions,
      points: score.points(r),
      crossings,
    };
    console.log(JSON.stringify(result));
    assert.ok(r.t >= route.finish);
    assert.ok(r.cleared <= route.gates.length);
    if (mode === 'stop') assert.ok(hold >= 90);
    if (mode === 'tour') assert.equal(r.collisions, 0);
    if (route.long && (mode === 'left' || mode === 'right')) assert.equal(r.cleared, 20);
    if (mode === 'left' || mode === 'right') {
      assert.equal(side, dirFor(mode));
      if (route.long) assert.equal(second, dirFor(mode));
    }
  }
}
function dirFor(mode: string) {
  return mode === 'left' ? -1 : 1;
}
