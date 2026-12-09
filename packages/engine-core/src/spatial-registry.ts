export interface Aabb3 {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export type SpatialCategory =
  | 'road-clearance'
  | 'bridge-structure'
  | 'promenade'
  | 'riverbank'
  | 'qilou-column'
  | 'qilou-wall'
  | 'qilou-canopy'
  | 'building'
  | 'stall'
  | 'bench'
  | 'lamp'
  | 'traffic-light'
  | 'lightbox'
  | 'parasol'
  | 'palm'
  | 'tree'
  | 'pavilion'
  | 'landmark-pillar'
  | 'planter'
  | 'flagpole'
  | 'led-leg'
  | 'led-screen'
  | 'boat-corridor';

export interface SpatialRecord {
  id: string;
  category: SpatialCategory;
  box: Aabb3;
  hasCollider: boolean;
  /** True when this structure MUST have a matching physical collider. */
  hardBlocker: boolean;
}

export interface SpatialViolation {
  rule:
    | 'road-intrusion'
    | 'missing-collider'
    | 'illegal-overlap'
    | 'boat-bridge-collision'
    | 'overhead-airwall';
  severity: 'error' | 'warn';
  aId: string;
  bId?: string;
  detail: string;
}

export interface SpatialAuditReport {
  totalRecords: number;
  hardBlockerCount: number;
  hardBlockerWithColliderCount: number;
  colliderCoveragePct: number;
  violations: SpatialViolation[];
  passed: boolean;
}

export function boxFromCenterSize(
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number
): Aabb3 {
  return {
    minX: cx - sx * 0.5,
    maxX: cx + sx * 0.5,
    minY: cy - sy * 0.5,
    maxY: cy + sy * 0.5,
    minZ: cz - sz * 0.5,
    maxZ: cz + sz * 0.5,
  };
}

export function aabbIntersects(a: Aabb3, b: Aabb3, margin = 0.02): boolean {
  return (
    a.minX < b.maxX - margin &&
    a.maxX > b.minX + margin &&
    a.minY < b.maxY - margin &&
    a.maxY > b.minY + margin &&
    a.minZ < b.maxZ - margin &&
    a.maxZ > b.minZ + margin
  );
}

const ROAD_FORBIDDEN_CATEGORIES = new Set<SpatialCategory>([
  'promenade',
  'riverbank',
  'qilou-column',
  'qilou-wall',
  'building',
  'stall',
  'bench',
  'lamp',
  'traffic-light',
  'lightbox',
  'parasol',
  'palm',
  'tree',
  'pavilion',
  'landmark-pillar',
  'planter',
  'flagpole',
  'led-leg',
]);

const OVERLAP_CHECK_PAIRS: Array<[SpatialCategory, SpatialCategory]> = [
  ['qilou-column', 'stall'],
  ['qilou-column', 'bench'],
  ['qilou-column', 'lightbox'],
  ['qilou-column', 'lamp'],
  ['qilou-column', 'palm'],
  ['qilou-canopy', 'palm'],
  ['qilou-canopy', 'parasol'],
  ['stall', 'bench'],
  ['stall', 'lightbox'],
  ['stall', 'lamp'],
  ['stall', 'parasol'],
  ['bench', 'lightbox'],
  ['bench', 'lamp'],
  ['lightbox', 'lamp'],
  ['palm', 'lightbox'],
  ['palm', 'lamp'],
  ['palm', 'bench'],
  ['riverbank', 'bridge-structure'],
  ['promenade', 'bridge-structure'],
];

/**
 * Single-Source-of-Truth spatial registry & automated layout/collision auditor.
 * Worlds register every road zone, building, street prop, bridge, and boat corridor
 * at build time so `runAudit()` proves 0 intrusions, 0 overlaps, and 100% hard-blocker colliders.
 */
export class SpatialRegistry {
  private readonly records: SpatialRecord[] = [];
  private readonly overheadAirwallHits: SpatialViolation[] = [];

  public register(record: SpatialRecord): void {
    this.records.push(record);
  }

  public registerBox(
    id: string,
    category: SpatialCategory,
    center: [number, number, number],
    size: [number, number, number],
    opts: { hasCollider: boolean; hardBlocker: boolean }
  ): void {
    this.records.push({
      id,
      category,
      box: boxFromCenterSize(center[0], center[1], center[2], size[0], size[1], size[2]),
      hasCollider: opts.hasCollider,
      hardBlocker: opts.hardBlocker,
    });
  }

  public getRecords(): readonly SpatialRecord[] {
    return this.records;
  }

  public runAudit(): SpatialAuditReport {
    const violations: SpatialViolation[] = [...this.overheadAirwallHits];

    const roadZones = this.records.filter((r) => r.category === 'road-clearance');
    const bridges = this.records.filter((r) => r.category === 'bridge-structure');
    const boats = this.records.filter((r) => r.category === 'boat-corridor');

    let hardBlockerCount = 0;
    let hardBlockerWithColliderCount = 0;

    for (const rec of this.records) {
      if (rec.hardBlocker) {
        hardBlockerCount++;
        if (rec.hasCollider) {
          hardBlockerWithColliderCount++;
        } else {
          violations.push({
            rule: 'missing-collider',
            severity: 'error',
            aId: rec.id,
            detail: `Hard blocker (${rec.category}) has no matching Rapier collider`,
          });
        }
      }

      if (ROAD_FORBIDDEN_CATEGORIES.has(rec.category)) {
        for (const road of roadZones) {
          if (aabbIntersects(rec.box, road.box, 0.05)) {
            violations.push({
              rule: 'road-intrusion',
              severity: 'error',
              aId: rec.id,
              bId: road.id,
              detail: `${rec.category} "${rec.id}" intrudes into road clearance "${road.id}"`,
            });
          }
        }
      }
    }

    // Check pairwise illegal overlaps
    const pairKey = (a: SpatialCategory, b: SpatialCategory) => `${a}|${b}`;
    const forbiddenPairs = new Set<string>();
    for (const [a, b] of OVERLAP_CHECK_PAIRS) {
      forbiddenPairs.add(pairKey(a, b));
      forbiddenPairs.add(pairKey(b, a));
    }

    for (let i = 0; i < this.records.length; i++) {
      const a = this.records[i];
      for (let j = i + 1; j < this.records.length; j++) {
        const b = this.records[j];
        if (!forbiddenPairs.has(pairKey(a.category, b.category))) continue;
        if (aabbIntersects(a.box, b.box, 0.06)) {
          violations.push({
            rule: 'illegal-overlap',
            severity: 'error',
            aId: a.id,
            bId: b.id,
            detail: `${a.category} "${a.id}" illegally overlaps ${b.category} "${b.id}"`,
          });
        }
      }
    }

    // Check riverboat corridors vs bridges
    for (const boat of boats) {
      for (const br of bridges) {
        if (aabbIntersects(boat.box, br.box, 0.02)) {
          violations.push({
            rule: 'boat-bridge-collision',
            severity: 'error',
            aId: boat.id,
            bId: br.id,
            detail: `Riverboat corridor "${boat.id}" intersects bridge "${br.id}"`,
          });
        }
      }
    }

    const colliderCoveragePct =
      hardBlockerCount === 0
        ? 100
        : Math.round((hardBlockerWithColliderCount / hardBlockerCount) * 1000) / 10;

    return {
      totalRecords: this.records.length,
      hardBlockerCount,
      hardBlockerWithColliderCount,
      colliderCoveragePct,
      violations,
      passed: violations.filter((v) => v.severity === 'error').length === 0,
    };
  }
}
