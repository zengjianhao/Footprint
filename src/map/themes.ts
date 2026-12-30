import type { LightSpecification, SkySpecification } from 'maplibre-gl'

/**
 * Spatial Obsidian 主题：
 * - 深空纯黑 #000000 + 360° 冰蓝大气外晕与球面体积光影
 * - 午夜蓝黑海洋 #070D18 / 钛金石板陆地 #161E2E + 退居底层的冷灰蓝地名
 * - 轨道夜光三层点位（冰蓝柔晕 + 铂金星核 + 锐利白点），选中态统一为冰白雷达光环（告别突兀红点）
 */
export const OBSIDIAN_THEME = {
  /**
   * polar=0° + anchor=viewport 将光源置正对球心的相机轴上，
   * 让大气与球面光影沿地球 360° 轮廓均匀延展。
   */
  light: {
    anchor: 'viewport',
    position: [1, 0, 0],
  } satisfies LightSpecification,
  sky: {
    'sky-color': '#000000',
    'horizon-color': '#000000',
    'fog-color': '#000000',
    'sky-horizon-blend': 0,
    'horizon-fog-blend': 0,
    'fog-ground-blend': 0,
    'atmosphere-blend': 0,
  } satisfies SkySpecification,
  map: {
    land: '#161e2e',
    hoverRegionFill: 'rgba(245, 201, 123, 0.12)',
    hoverRegionLine: 'rgba(245, 201, 123, 0.58)',
    water: '#070d18',
    waterOutline: 'rgba(147, 197, 253, 0.16)',
    waterway: '#0b1424',
    graticule: 'rgba(186, 222, 255, 0.048)',
    coastline: 'rgba(186, 222, 255, 0.22)',
    adminBorder: 'rgba(186, 222, 255, 0.14)',
    adminDash: 'rgba(186, 222, 255, 0.2)',
    park: '#152427',
    parkOutline: 'rgba(94, 152, 150, 0.15)',
    wood: '#121f23',
    aerowayArea: '#1d2638',
    aerowayLine: '#384661',
    rail: '#263147',
    railDash: 'rgba(148, 163, 184, 0.22)',
    roadMinor: '#1d2535',
    roadSecondary: '#232c3f',
    roadPrimary: '#2d3850',
    roadMotorway: '#3b4966',
    borderProvince: 'rgba(186, 222, 255, 0.22)',
    borderDistrict: 'rgba(186, 222, 255, 0.18)',
    borderCountry: 'rgba(186, 222, 255, 0.24)',
    labelCountry: 'rgba(159, 176, 199, 0.26)',
    labelAdmin: 'rgba(159, 176, 199, 0.28)',
    labelState: 'rgba(159, 176, 199, 0.24)',
    labelCity: 'rgba(203, 219, 238, 0.7)',
    labelDistrict: 'rgba(176, 196, 220, 0.56)',
    labelWater: 'rgba(132, 178, 228, 0.52)',
    labelHalo: 'rgba(7, 13, 24, 0.95)',
  },
  marker: {
    fill: '#fff9ea',
    glow: '#f5c97b',
    stroke: 'rgba(245, 201, 123, 0.55)',
    strokeWidth: 1.0,
    selectedFill: '#ffffff',
    selectedCoreStroke: '#f5c97b',
    selectedRing: '#fce7be',
    selectedHalo: 'rgba(245, 201, 123, 0.24)',
    labelText: '#f4f8fc',
    labelHalo: 'rgba(7, 13, 24, 0.96)',
  },
  exportStamp: {
    fadeFrom: 'rgba(0, 0, 0, 0)',
    fadeTo: 'rgba(0, 0, 0, 0.84)',
    title: 'rgba(244, 248, 252, 0.95)',
    meta: 'rgba(203, 219, 238, 0.84)',
    date: 'rgba(128, 146, 170, 0.74)',
  },
} as const
