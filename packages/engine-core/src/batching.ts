import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PerfAssetRole } from '@guanglv/shared-protocol';
import type { AssetKit } from './asset-kit';
import type { StyleUnifier } from './style-unifier';

export interface BatchFlushOptions {
  /**
   * Optional spatial grid chunk size (meters). When a single material bucket spans widely
   * across a large open world AND contains enough vertices, splitting into spatial chunks
   * restores Three.js frustum culling for both main & mobile shadow cameras while keeping
   * small props merged in 1 Draw Call. Set to `0` to disable chunking. Default: `180`.
   */
  chunkSize?: number;
  /** Minimum vertex count before spatial chunk splitting activates for a material bucket. */
  minChunkVertices?: number;
  /** Semantic performance role applied to flushed meshes for automatic tier governance. */
  perfRole?: PerfAssetRole;
}

interface BatchEntry {
  geometry: THREE.BufferGeometry;
  cx: number;
  cz: number;
  vertexCount: number;
}

/**
 * GeometryBatcher:
 * Accumulates static transformed geometries per material bucket and flushes each bucket
 * into merged THREE.Mesh(es) — dramatically reducing WebGL Draw Calls while automatically
 * preserving frustum culling on large open-world spans via adaptive spatial chunking.
 */
export class GeometryBatcher {
  private readonly buckets = new Map<
    THREE.Material,
    {
      entries: BatchEntry[];
      totalVertices: number;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      castShadow: boolean;
      receiveShadow: boolean;
    }
  >();

  public add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    transform: {
      position?: [number, number, number];
      rotation?: [number, number, number];
      scale?: [number, number, number];
    } = {},
    shadow: { cast?: boolean; receive?: boolean } = {}
  ): void {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const mat4 = new THREE.Matrix4();
    const pos = transform.position
      ? new THREE.Vector3(...transform.position)
      : new THREE.Vector3();
    const euler = transform.rotation
      ? new THREE.Euler(...transform.rotation)
      : new THREE.Euler();
    const quat = new THREE.Quaternion().setFromEuler(euler);
    const scl = transform.scale
      ? new THREE.Vector3(...transform.scale)
      : new THREE.Vector3(1, 1, 1);
    mat4.compose(pos, quat, scl);
    geo.applyMatrix4(mat4);

    // Ensure consistent attribute set (position, normal, uv) so mergeGeometries never fails
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes like tangent/color if inconsistent across primitives
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        geo.deleteAttribute(key);
      }
    }

    // Compute world-space XZ center for optional spatial chunking
    const posAttr = geo.attributes.position;
    let sumX = 0;
    let sumZ = 0;
    const vCount = posAttr.count;
    if (vCount > 0) {
      const step = Math.max(1, Math.floor(vCount / 24));
      let samples = 0;
      for (let i = 0; i < vCount; i += step) {
        sumX += posAttr.getX(i);
        sumZ += posAttr.getZ(i);
        samples++;
      }
      sumX /= samples;
      sumZ /= samples;
    }

    let bucket = this.buckets.get(material);
    if (!bucket) {
      bucket = {
        entries: [],
        totalVertices: 0,
        minX: sumX,
        maxX: sumX,
        minZ: sumZ,
        maxZ: sumZ,
        castShadow: Boolean(shadow.cast),
        receiveShadow: shadow.receive !== false,
      };
      this.buckets.set(material, bucket);
    } else {
      bucket.castShadow = bucket.castShadow || Boolean(shadow.cast);
      bucket.receiveShadow = bucket.receiveShadow || shadow.receive !== false;
      if (sumX < bucket.minX) bucket.minX = sumX;
      if (sumX > bucket.maxX) bucket.maxX = sumX;
      if (sumZ < bucket.minZ) bucket.minZ = sumZ;
      if (sumZ > bucket.maxZ) bucket.maxZ = sumZ;
    }
    bucket.totalVertices += vCount;
    bucket.entries.push({ geometry: geo, cx: sumX, cz: sumZ, vertexCount: vCount });
  }

  public addBox(
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    position: [number, number, number],
    options?: {
      rotationY?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      worldUvScale?: number;
    }
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (options?.worldUvScale) {
      // Scale UVs proportionally to real-world meters so tiled textures never stretch!
      const s = options.worldUvScale;
      const uv = geo.attributes.uv;
      const norm = geo.attributes.normal;
      const posAttr = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        if (ny > 0.5) {
          uv.setXY(i, (px + position[0]) * s, (pz + position[2]) * s);
        } else if (nx > 0.5) {
          uv.setXY(i, (pz + position[2]) * s, (py + position[1]) * s);
        } else {
          uv.setXY(i, (px + position[0]) * s, (py + position[1]) * s);
        }
      }
      uv.needsUpdate = true;
    }
    this.add(
      geo,
      material,
      {
        position,
        rotation: options?.rotationY ? [0, options.rotationY, 0] : undefined,
      },
      {
        cast: options?.castShadow ?? false,
        receive: options?.receiveShadow ?? true,
      }
    );
    geo.dispose();
  }

  public addCylinder(
    radiusTop: number,
    radiusBottom: number,
    height: number,
    radialSegments: number,
    material: THREE.Material,
    position: [number, number, number],
    options?: {
      rotation?: [number, number, number];
      castShadow?: boolean;
      receiveShadow?: boolean;
    }
  ): void {
    const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments);
    this.add(
      geo,
      material,
      { position, rotation: options?.rotation },
      { cast: options?.castShadow ?? true, receive: options?.receiveShadow ?? true }
    );
    geo.dispose();
  }

  public flush(name = 'batched-static-geometry', options: BatchFlushOptions = {}): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    if (options.perfRole) {
      group.userData.perfRole = options.perfRole;
    }

    const chunkSize = options.chunkSize ?? 220;
    const minChunkVertices = options.minChunkVertices ?? 18000;

    for (const [material, bucket] of this.buckets.entries()) {
      if (bucket.entries.length === 0) continue;

      const spanX = bucket.maxX - bucket.minX;
      const spanZ = bucket.maxZ - bucket.minZ;
      const shouldChunk =
        chunkSize > 0 &&
        bucket.totalVertices >= minChunkVertices &&
        (spanX > chunkSize * 1.15 || spanZ > chunkSize * 1.15);

      if (!shouldChunk) {
        const geos = bucket.entries.map((e) => e.geometry);
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) continue;
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = bucket.castShadow;
        mesh.receiveShadow = bucket.receiveShadow;
        if (options.perfRole) mesh.userData.perfRole = options.perfRole;
        group.add(mesh);
      } else {
        const cells = new Map<string, THREE.BufferGeometry[]>();
        for (const entry of bucket.entries) {
          const gx = Math.floor(entry.cx / chunkSize);
          const gz = Math.floor(entry.cz / chunkSize);
          const key = `${gx}:${gz}`;
          const list = cells.get(key);
          if (list) list.push(entry.geometry);
          else cells.set(key, [entry.geometry]);
        }
        for (const [cellKey, geos] of cells.entries()) {
          const merged = mergeGeometries(geos, false);
          for (const g of geos) g.dispose();
          if (!merged) continue;
          merged.computeBoundingSphere();
          const mesh = new THREE.Mesh(merged, material);
          mesh.name = `${name}_chunk_${cellKey}`;
          mesh.castShadow = bucket.castShadow;
          mesh.receiveShadow = bucket.receiveShadow;
          if (options.perfRole) mesh.userData.perfRole = options.perfRole;
          group.add(mesh);
        }
      }
    }

    this.buckets.clear();
    return group;
  }
}

export interface StaticCC0Placement {
  url: string;
  position: [number, number, number];
  yaw: number;
  targetHeightMeters: number;
  onCalibrated?: (size: THREE.Vector3) => void;
}

/**
 * Instantiates many static CC0 GLB props/buildings (lamps, parasols, commercial buildings, skyscrapers)
 * into shared InstancedMesh / material-merged batches!
 * All Kenney buildings share the same colormap atlas, so merging across ALL building models collapses
 * 30+ buildings into just 1–3 Draw Calls!
 */
export async function buildBatchedCC0Group(
  assetKit: AssetKit,
  styleUnifier: StyleUnifier,
  placements: readonly StaticCC0Placement[],
  groupName = 'batched-cc0-props',
  flushOptions?: BatchFlushOptions
): Promise<THREE.Group> {
  const batcher = new GeometryBatcher();

  // Group by URL to calibrate each unique template once
  const byUrl = new Map<string, StaticCC0Placement[]>();
  for (const p of placements) {
    const list = byUrl.get(p.url);
    if (list) list.push(p);
    else byUrl.set(p.url, [p]);
  }

  await Promise.all(
    Array.from(byUrl.entries()).map(async ([url, list]) => {
      const sample = await assetKit.instantiate(url, styleUnifier, {
        targetHeightMeters: 1.0, // normalized 1m tall template!
        unifyToon: true,
        paletteBlend: 0,
        castShadow: true,
        receiveShadow: true,
      });
      if (!sample) return;

      sample.root.updateMatrixWorld(true);
      const subMeshes: Array<{
        geometry: THREE.BufferGeometry;
        material: THREE.Material;
        localMatrix: THREE.Matrix4;
      }> = [];

      sample.root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat || !obj.geometry) return;
        subMeshes.push({
          geometry: obj.geometry,
          material: mat,
          localMatrix: obj.matrixWorld.clone(),
        });
      });

      const dummy = new THREE.Object3D();
      const combinedMatrix = new THREE.Matrix4();

      for (const p of list) {
        const s = p.targetHeightMeters;
        if (p.onCalibrated) {
          p.onCalibrated(sample.size.clone().multiplyScalar(s));
        }

        dummy.position.set(p.position[0], p.position[1], p.position[2]);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();

        for (const sm of subMeshes) {
          const geo = sm.geometry.index ? sm.geometry.toNonIndexed() : sm.geometry.clone();
          combinedMatrix.multiplyMatrices(dummy.matrix, sm.localMatrix);
          geo.applyMatrix4(combinedMatrix);
          batcher.add(geo, sm.material, {}, { cast: true, receive: true });
          geo.dispose();
        }
      }
    })
  );

  return batcher.flush(groupName, flushOptions);
}
