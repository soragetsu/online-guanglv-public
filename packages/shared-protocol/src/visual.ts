export type VisualQualityTier = 'ultra' | 'balanced' | 'mobile-60' | 'battery';

export type LegacyVisualQualityTier = 'high' | 'medium' | 'low';

export type VisualQualityTierInput = VisualQualityTier | LegacyVisualQualityTier;

/**
 * Semantic performance role attached to `object.userData.perfRole` or `AssetInstantiateOptions.perfRole`.
 * Lets every current & future world/model automatically inherit shadow, culling & LOD rules per quality tier.
 */
export type PerfAssetRole = 'hero' | 'structure' | 'prop' | 'foliage' | 'ambient';

export type ShadowMode = 'csm-3' | 'csm-2' | 'follow-single' | 'blob-only';

export type RenderPathMode = 'composer' | 'direct-msaa';

export type ShaderLodLevel = 'full' | 'mobile';

export interface QualityProfileSpec {
  readonly tier: VisualQualityTier;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly renderPath: RenderPathMode;
  readonly aoEnabled: boolean;
  readonly bloomEnabled: boolean;
  readonly smaaPreset: 'medium' | 'low' | 'off';
  readonly dprBase: number;
  readonly dprMin: number;
  readonly dprMax: number;
  readonly dynamicDpr: boolean;
  readonly shadowMode: ShadowMode;
  readonly shadowMapSize: number;
  readonly shadowDistance: number;
  readonly shadowType: 'pcf-soft' | 'pcf' | 'basic';
  readonly shaderLod: ShaderLodLevel;
  readonly anisotropy: number;
  readonly usePhysicalClearcoat: boolean;
  readonly cameraFar: number;
  readonly hdrPreloadAll: boolean;
  readonly enableVideoTextures: boolean;
  readonly npcCullDistance: number;
  readonly fountainParticleScale: number;
  readonly propCastShadow: boolean;
  readonly foliageCastShadow: boolean;
  readonly disableHudBackdropBlur: boolean;
}

export const VISUAL_QUALITY_TIERS: readonly VisualQualityTier[] = [
  'ultra',
  'balanced',
  'mobile-60',
  'battery',
] as const;

export const QUALITY_PROFILE_SPECS: Record<VisualQualityTier, QualityProfileSpec> = {
  ultra: {
    tier: 'ultra',
    label: '影院画质',
    shortLabel: '影院',
    description: '完整 N8AO 接触影 + 柔光泛光 + 3 级 CSM + 全特效（推荐 PC 独显）',
    renderPath: 'composer',
    aoEnabled: true,
    bloomEnabled: true,
    smaaPreset: 'medium',
    dprBase: 2.0,
    dprMin: 1.5,
    dprMax: 2.0,
    dynamicDpr: false,
    shadowMode: 'csm-3',
    shadowMapSize: 2048,
    shadowDistance: 260,
    shadowType: 'pcf-soft',
    shaderLod: 'full',
    anisotropy: 8,
    usePhysicalClearcoat: true,
    cameraFar: 1250,
    hdrPreloadAll: true,
    enableVideoTextures: true,
    npcCullDistance: 64,
    fountainParticleScale: 1.0,
    propCastShadow: true,
    foliageCastShadow: true,
    disableHudBackdropBlur: false,
  },
  balanced: {
    tier: 'balanced',
    label: '高清均衡',
    shortLabel: '均衡',
    description: '2 级 CSM + 轻柔泛光 + 硬件抗锯齿平衡画质与续航（核显本 / 旗舰手机）',
    renderPath: 'composer',
    aoEnabled: false,
    bloomEnabled: true,
    smaaPreset: 'low',
    dprBase: 1.75,
    dprMin: 1.35,
    dprMax: 1.75,
    dynamicDpr: true,
    shadowMode: 'csm-2',
    shadowMapSize: 1024,
    shadowDistance: 170,
    shadowType: 'pcf',
    shaderLod: 'full',
    anisotropy: 4,
    usePhysicalClearcoat: true,
    cameraFar: 960,
    hdrPreloadAll: false,
    enableVideoTextures: true,
    npcCullDistance: 56,
    fountainParticleScale: 0.75,
    propCastShadow: true,
    foliageCastShadow: true,
    disableHudBackdropBlur: false,
  },
  'mobile-60': {
    tier: 'mobile-60',
    label: '高清 60 帧',
    shortLabel: '60帧清晰',
    description: '直出硬件 MSAA + 高清 DPR + 近景实时影 + 轻量着色器（iPhone 12 及主流手机推荐）',
    renderPath: 'direct-msaa',
    aoEnabled: false,
    bloomEnabled: false,
    smaaPreset: 'off',
    dprBase: 1.85,
    dprMin: 1.35,
    dprMax: 2.0,
    dynamicDpr: true,
    shadowMode: 'follow-single',
    shadowMapSize: 1024,
    shadowDistance: 38,
    shadowType: 'pcf',
    shaderLod: 'mobile',
    anisotropy: 2,
    usePhysicalClearcoat: false,
    cameraFar: 740,
    hdrPreloadAll: false,
    enableVideoTextures: false,
    npcCullDistance: 44,
    fountainParticleScale: 0.45,
    propCastShadow: false,
    foliageCastShadow: false,
    disableHudBackdropBlur: true,
  },
  battery: {
    tier: 'battery',
    label: '省电流畅',
    shortLabel: '省电',
    description: '极低发热功耗，关闭实时阴影贴图（保留脚底接触影与清透 PBR，老旧机型适用）',
    renderPath: 'direct-msaa',
    aoEnabled: false,
    bloomEnabled: false,
    smaaPreset: 'off',
    dprBase: 1.25,
    dprMin: 1.0,
    dprMax: 1.35,
    dynamicDpr: true,
    shadowMode: 'blob-only',
    shadowMapSize: 512,
    shadowDistance: 0,
    shadowType: 'basic',
    shaderLod: 'mobile',
    anisotropy: 1,
    usePhysicalClearcoat: false,
    cameraFar: 620,
    hdrPreloadAll: false,
    enableVideoTextures: false,
    npcCullDistance: 34,
    fountainParticleScale: 0.25,
    propCastShadow: false,
    foliageCastShadow: false,
    disableHudBackdropBlur: true,
  },
};

export function normalizeVisualQualityTier(
  raw: string | null | undefined
): VisualQualityTier | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'ultra' || v === 'high') return 'ultra';
  if (v === 'balanced' || v === 'medium') return 'balanced';
  if (v === 'mobile-60' || v === 'mobile60' || v === 'mobile' || v === 'low') return 'mobile-60';
  if (v === 'battery' || v === 'eco' || v === 'saver') return 'battery';
  return null;
}

export function getQualityProfileSpec(tier: VisualQualityTierInput): QualityProfileSpec {
  const normalized = normalizeVisualQualityTier(tier) ?? 'ultra';
  return QUALITY_PROFILE_SPECS[normalized];
}
