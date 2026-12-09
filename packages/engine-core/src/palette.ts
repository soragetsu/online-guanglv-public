/**
 * 广旅青绿山水统一色板 (Guanglv Qinglv Landscape Palette)
 * Used across StyleUnifier, procedural worlds, vehicles, and signage.
 */
export const GUANGLV_PALETTE = {
  // Sky & atmosphere
  skyTop: 0x7dd3fc,
  skyHorizon: 0xd9f4ff,
  fogDay: 0xd4f1f9,
  sunLight: 0xfff8e7,
  hemiSky: 0xcbeeff,
  hemiGround: 0x5c8a72,

  // Guangxi Karst Qinglv landscape
  karstDeep: 0x265c52,
  karstMid: 0x3b8c71,
  karstLight: 0x62b68d,
  meadowSunlit: 0x86cc78,
  meadowSoft: 0x6bb86e,
  waterCyan: 0x38bdf8,
  waterDeep: 0x0284c7,

  // Urban / Hub Plaza / Roads
  plazaIvory: 0xf3eee4,
  plazaSand: 0xe6dcc8,
  asphaltDark: 0x3f4754,
  asphaltLight: 0x525c6b,
  laneWhite: 0xf8fafc,
  laneYellow: 0xfbbf24,
  curbConcrete: 0xd8dee9,

  // Brand & Highway signage
  brandTeal: 0x0d9488,
  brandGold: 0xf59e0b,
  brandCoral: 0xf97316,
  highwayGreen: 0x0b7a4b,
  highwaySignAccent: 0xfacc15,

  // Cel outline
  outlineInk: 0x1e293b,
} as const;

export const PALETTE_SWATCH_HEX: number[] = [
  GUANGLV_PALETTE.karstDeep,
  GUANGLV_PALETTE.karstMid,
  GUANGLV_PALETTE.karstLight,
  GUANGLV_PALETTE.meadowSunlit,
  GUANGLV_PALETTE.waterCyan,
  GUANGLV_PALETTE.plazaIvory,
  GUANGLV_PALETTE.plazaSand,
  GUANGLV_PALETTE.asphaltDark,
  GUANGLV_PALETTE.brandTeal,
  GUANGLV_PALETTE.brandGold,
  GUANGLV_PALETTE.brandCoral,
  GUANGLV_PALETTE.highwayGreen,
  GUANGLV_PALETTE.curbConcrete,
];
