import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Batch, Finish, bronze, iron, ivory, type materials, type Point } from './craft';
import { routePoint } from './circuit';
import { rail } from './promenade';
import { lane } from './survey';
import type { Ground } from './terrain';

export function barriers(ctx: WorldRuntimeContext, ground: Ground, looks: ReturnType<typeof materials>) {
  const batch = new Batch(ctx);
  // 分段随坡设防，停车袋和渐变段整段留空。立柱和钢索共用栈桥的碰撞构造。
  for (const [start, end] of [[16, 64], [299, 379], [451, 503], [1506, 1578], [1651, 1711]]) {
    let previous: Point | undefined;
    for (let s = start; s <= end; s += 2) {
      const { x, z } = routePoint(s, -5);
      const point: Point = [x, ground(x, z), z];
      if (previous) rail(batch, previous, point);
      previous = point;
    }
    if (previous) {
      const [x, y, z] = previous;
      batch.panel([x, y + 0.54, z], [0.105, 1.08, 0.105], iron, Finish.Brass);
    }
  }
  // 过街处路缘收平，陆侧立柱退到步行带之外。
  for (const station of [19.8, 26.2]) {
    const { x, z } = lane(station, 5.25);
    const y = ground(x, z);
    batch.turn([x, y - 0.08, z], [[0.16, 0], [0.16, 0.18], [0.09, 0.21], [0.07, 1.1]], iron, Finish.Brass);
    batch.turn([x, y + 1.02, z], [[0.1, 0], [0.1, 0.26]], ivory, Finish.Lamp);
    batch.turn([x, y + 1.28, z], [[0.14, 0], [0.14, 0.04], [0.045, 0.09]], bronze, Finish.Brass);
    batch.block([x, y + 0.64, z], [0.22, 1.28, 0.22]);
  }
  batch.mount('两岬临海护栏与过街柱', looks.solid, false, false);
}
