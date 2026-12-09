import * as THREE from 'three';
import { getCosmeticById, type VehiclePaintId } from '@guanglv/shared-protocol';
import type { VehicleActor } from './vehicle';

const SKIP_NAME_HINTS = [
  'wheel',
  'tire',
  'glass',
  'window',
  'light',
  'headlight',
  'plate',
  'shadow',
  'horn',
  'rider',
  'character',
];

function shouldTintVehicleMesh(mesh: THREE.Mesh, mat: THREE.Material): boolean {
  const n = `${mesh.name} ${mesh.parent?.name ?? ''} ${mat.name}`.toLowerCase();
  if (SKIP_NAME_HINTS.some((kw) => n.includes(kw))) return false;
  if (mat.transparent && mat.opacity < 0.92) return false;
  if ('map' in mat && (mat as THREE.MeshStandardMaterial).map && n.includes('plate')) return false;

  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial ||
    mat instanceof THREE.MeshToonMaterial ||
    mat instanceof THREE.MeshLambertMaterial
  ) {
    // Skip very dark rubber/undercarriage parts (luminance < 0.08) unless already tinted by livery
    const ud = mat.userData as { __origLiveryHex?: number };
    const baseHex = ud.__origLiveryHex ?? mat.color.getHex();
    const c = new THREE.Color(baseHex);
    const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    if (luma < 0.085) return false;
    return true;
  }
  return false;
}

/**
 * Applies an unlocked Guanglv limited vehicle paint livery live across all drivable vehicles
 * without touching `vehicle.ts` (zero conflict with M3 branch).
 */
export function applyVehicleLiveryToActor(
  actor: VehicleActor,
  paintId: VehiclePaintId | undefined
): number {
  const targetId = paintId ?? 'default';
  const def = targetId === 'default' ? undefined : getCosmeticById(`vehicle-paint:${targetId}`);
  const paintColor = def?.primaryColor ? new THREE.Color(def.primaryColor) : null;
  let updatedMaterials = 0;

  actor.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    // Never tint seated player avatar meshes!
    let p: THREE.Object3D | null = obj;
    while (p && p !== actor.root) {
      if (p === actor.riderMount) return;
      p = p.parent;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((rawMat, idx) => {
      if (!rawMat || !shouldTintVehicleMesh(obj, rawMat)) return;

      // Clone shared toon/standard materials once per mesh so we never mutate world buildings
      let mat = rawMat;
      const ud = mat.userData as {
        __liveryCloned?: boolean;
        __origLiveryHex?: number;
        __origRoughness?: number;
        __origMetalness?: number;
      };
      if (!ud.__liveryCloned) {
        const cloned = mat.clone();
        const cUd = cloned.userData as typeof ud;
        cUd.__liveryCloned = true;
        if ('color' in cloned && cloned.color instanceof THREE.Color) {
          cUd.__origLiveryHex = cloned.color.getHex();
        }
        if (cloned instanceof THREE.MeshStandardMaterial) {
          cUd.__origRoughness = cloned.roughness;
          cUd.__origMetalness = cloned.metalness;
        }
        // Preserve shared GLB textures so disposeSubtree never frees cached maps
        if ('map' in cloned && (cloned as THREE.MeshStandardMaterial).map) {
          (cloned as THREE.MeshStandardMaterial).map!.userData.__guanglvSharedTex = true;
        }
        if (Array.isArray(obj.material)) {
          obj.material[idx] = cloned;
        } else {
          obj.material = cloned;
        }
        mat = cloned;
      }

      const finalUd = mat.userData as typeof ud;
      if ('color' in mat && mat.color instanceof THREE.Color) {
        if (paintColor) {
          const orig = new THREE.Color(finalUd.__origLiveryHex ?? 0xffffff);
          // Blend richly toward the chosen Guanglv paint while keeping subtle model shading
          mat.color.copy(orig).lerp(paintColor, 0.86);
        } else if (finalUd.__origLiveryHex !== undefined) {
          mat.color.setHex(finalUd.__origLiveryHex);
        }
        updatedMaterials += 1;
      }

      if (mat instanceof THREE.MeshStandardMaterial) {
        if (def) {
          mat.metalness = def.metalness ?? 0.55;
          mat.roughness = def.roughness ?? 0.24;
        } else {
          if (finalUd.__origMetalness !== undefined) mat.metalness = finalUd.__origMetalness;
          if (finalUd.__origRoughness !== undefined) mat.roughness = finalUd.__origRoughness;
        }
      }
      mat.needsUpdate = true;
    });
  });

  return updatedMaterials;
}
