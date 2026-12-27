/**
 * 地图几何：把经纬度投影成 1000 宽的平面坐标，供 SVG 地图与海报共用。
 * 采用中国地图常用的 Albers 等积圆锥投影（标准纬线 25°/47°，中央经线 105°）。
 */
import { attractionsByCity, cities, cityBoundaries, provinces as provinceFeatures, type GeoJsonGeometry } from '../data'
import { shortProvinceName } from './geo'

type Pt = [number, number]
export type Box = [number, number, number, number]

const RAD = Math.PI / 180
const P1 = 25 * RAD
const P2 = 47 * RAD
const N = (Math.sin(P1) + Math.sin(P2)) / 2
const C = Math.cos(P1) ** 2 + 2 * N * Math.sin(P1)
const rho = (lat: number) => Math.sqrt(C - 2 * N * Math.sin(lat * RAD)) / N
const RHO0 = rho(35)

function albers(lng: number, lat: number): Pt {
  const r = rho(lat)
  const t = N * (lng - 105) * RAD
  return [r * Math.sin(t), r * Math.cos(t) - RHO0]
}

export const polygonsOf = (g: GeoJsonGeometry) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
/** 三沙等南海岛屿不进主图，画在附图里 */
export const isSouthSea = (ring: number[][]) => ring.reduce((s, q) => s + q[1], 0) / ring.length < 17.6

export const land = provinceFeatures.filter((p) => p.name)
const seaLine = provinceFeatures.find((p) => !p.name)

export const MAP_W = 1000
const PAD = 14
const bounds: Box = [Infinity, Infinity, -Infinity, -Infinity]
for (const p of land)
  for (const poly of polygonsOf(p.geometry))
    if (!isSouthSea(poly[0])) for (const q of poly[0]) grow(bounds, albers(q[0], q[1]))
const SCALE = (MAP_W - PAD * 2) / (bounds[2] - bounds[0])
export const MAP_H = Math.round((bounds[3] - bounds[1]) * SCALE + PAD * 2)

function grow(b: Box, [x, y]: Pt) {
  b[0] = Math.min(b[0], x)
  b[1] = Math.min(b[1], y)
  b[2] = Math.max(b[2], x)
  b[3] = Math.max(b[3], y)
}

export function project(lng: number, lat: number): Pt {
  const [x, y] = albers(lng, lat)
  return [(x - bounds[0]) * SCALE + PAD, (y - bounds[1]) * SCALE + PAD]
}

export const INSET_W = 108
export const INSET_H = 146
export const projectInset = (lng: number, lat: number): Pt => [((lng - 105.5) / 18) * INSET_W, ((24.5 - lat) / 22.5) * INSET_H]

function toPath(polys: number[][][][], proj: (lng: number, lat: number) => Pt, tolerance: number): string {
  let d = ''
  for (const poly of polys) {
    for (const ring of poly) {
      let last: Pt | null = null
      let part = ''
      let count = 0
      for (const q of ring) {
        const p = proj(q[0], q[1])
        if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < tolerance) continue
        part += `${last ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`
        last = p
        count += 1
      }
      if (count > 2) d += part + 'Z'
    }
  }
  return d
}

export interface Region {
  name: string
  d: string
  box: Box
  /** 标注点（最大一块的质心） */
  center: Pt
}

export interface CityRegion extends Region {
  id: string
  province: string
}

function toRegion(name: string, geometry: GeoJsonGeometry, tolerance: number): Region {
  const polys = polygonsOf(geometry).filter((p) => !isSouthSea(p[0]))
  let best = 0
  let center: Pt = [0, 0]
  let box: Box = [0, 0, 0, 0]
  for (const poly of polys) {
    const ring = poly[0].map((q) => project(q[0], q[1]))
    let a = 0
    let sx = 0
    let sy = 0
    for (let i = 0; i < ring.length - 1; i++) {
      const cross = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
      a += cross
      sx += (ring[i][0] + ring[i + 1][0]) * cross
      sy += (ring[i][1] + ring[i + 1][1]) * cross
    }
    if (Math.abs(a) <= best) continue
    best = Math.abs(a)
    center = [sx / (3 * a), sy / (3 * a)]
    box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const q of ring) grow(box, q)
  }
  return { name, d: toPath(polys, project, tolerance), box, center }
}

/** 质心落在省外或被邻省挖空的，手工指定标注点 */
const LABEL_AT: Record<string, Pt> = {
  河北: project(115.2, 38.2),
  内蒙古: project(111.5, 41.9),
  甘肃: project(102.6, 37.9),
}

export const provinceRegions: Region[] = land.map((p) => {
  const region = toRegion(shortProvinceName(p.name), p.geometry, 0.3)
  return { ...region, center: LABEL_AT[region.name] ?? region.center }
})
export const provinceByName = new Map(provinceRegions.map((p) => [p.name, p]))

export const cityRegions: CityRegion[] = cities
  .filter((c) => attractionsByCity.has(c.id) && cityBoundaries[c.adcode])
  .map((c) => ({ ...toRegion(c.name, cityBoundaries[c.adcode], 0.15), id: c.id, province: c.province }))

export const seaPath = seaLine ? toPath(polygonsOf(seaLine.geometry), project, 0.2) : ''
export const insetSeaPath = seaLine ? toPath(polygonsOf(seaLine.geometry), projectInset, 0.2) : ''
export const insetLandPath = land
  .filter((p) => /广东|广西|海南|台湾|福建|香港|澳门|云南|湖南|江西|贵州/.test(p.name))
  .map((p) => toPath(polygonsOf(p.geometry), projectInset, 0.4))
  .join('')
