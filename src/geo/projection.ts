import { geoConicEqualArea, geoNaturalEarth1, geoPath } from 'd3-geo'
import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3-geo'

export const MAP_WIDTH = 1000
/** 150°E 太平洋居中、中国位于中部，与中文出版世界地图一致 */
export const CENTRAL_LONGITUDE = 150

export interface FittedProjection {
  projection: GeoProjection
  path: GeoPath
  width: number
  height: number
}

export function fitProjection(
  projection: GeoProjection,
  object: GeoPermissibleObjects,
  width: number,
): FittedProjection {
  projection.fitWidth(width, object)
  const path = geoPath(projection)
  const [, [, maxY]] = path.bounds(object)
  return { projection, path, width, height: Math.ceil(maxY) }
}

export function createWorldProjection(object: GeoPermissibleObjects): FittedProjection {
  return fitProjection(geoNaturalEarth1().rotate([-CENTRAL_LONGITUDE, 0]), object, MAP_WIDTH)
}

export function chinaProjection(): GeoProjection {
  return geoConicEqualArea().parallels([25, 47]).rotate([-105, 0])
}

export function createChinaProjection(object: GeoPermissibleObjects): FittedProjection {
  return fitProjection(chinaProjection(), object, MAP_WIDTH)
}

export function japanProjection(): GeoProjection {
  return geoConicEqualArea().parallels([33, 43]).rotate([-138, 0])
}

export function createJapanProjection(object: GeoPermissibleObjects): FittedProjection {
  return fitProjection(japanProjection(), object, MAP_WIDTH)
}
