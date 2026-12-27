import type { Attraction, AttractionPhoto, City } from '../types'
import citiesJson from './cities.json'
import provincesGeo from './geo/china-provinces.json'
import cityBoundariesGeo from './geo/city-boundaries.json'
import photosJson from './attraction-photos.json'
import blocklistJson from './photo-blocklist.json'

export const cities = (citiesJson as { cities: City[] }).cities

export const cityById = new Map(cities.map((c) => [c.id, c]))

export const provinces = provincesGeo as ProvinceFeature[]

export interface ProvinceFeature {
  adcode: number
  name: string
  geometry: GeoJsonGeometry
}

export type GeoJsonGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }

/** adcode -> 城市边界几何；没有边界文件的城市（如直辖市与省界重合）回退省界 */
export const cityBoundaries = cityBoundariesGeo as Record<string, GeoJsonGeometry>

const modules = import.meta.glob('./attractions/*.json', { eager: true }) as Record<
  string,
  { attractions: Attraction[] }
>

export const attractions: Attraction[] = Object.values(modules)
  .flatMap((m) => m.attractions)
  .sort((a, b) => a.id.localeCompare(b.id))

export const attractionsByCity = new Map<string, Attraction[]>()
for (const a of attractions) {
  const list = attractionsByCity.get(a.cityId)
  if (list) list.push(a)
  else attractionsByCity.set(a.cityId, [a])
}

export const attractionById = new Map(attractions.map((a) => [a.id, a]))

/** 抓取时配错的照片（地名撞名、异国同名等）："*" 屏蔽全部，数组按文件名片段屏蔽 */
const blocklist = blocklistJson as Record<string, string | string[]>

/** 默认封面：把更有代表性的那张排到最前 */
const LEAD_PHOTO: Record<string, number> = {
  'jiuquan-2': 2, 'kashgar-1': 1, 'lijiang-2': 2, 'harbin-1': 2, 'huangshan-1': 2,
  'chongqing-1': 1, 'shanghai-1': 1, 'hangzhou-1': 1, 'xian-1': 2, 'leshan-1': 1,
}

/** attractionId -> Wikimedia Commons 真实照片（1-3 张），无照片的景点不在此映射中 */
export const attractionPhotos = new Map<string, AttractionPhoto[]>()
for (const [id, list] of Object.entries(photosJson as Record<string, AttractionPhoto[]>)) {
  const rule = blocklist[id]
  if (rule === '*') continue
  const lead = list[LEAD_PHOTO[id] ?? 0]
  const kept = [lead, ...list.filter((p) => p !== lead)].filter(
    (p) => p && !(Array.isArray(rule) && rule.some((part) => p.title.includes(part))),
  )
  if (kept.length) attractionPhotos.set(id, kept)
}

/** 还没有心愿时给出的灵感 */
export const SUGGESTIONS = [
  'ganzi-1', 'lhasa-1', 'guilin-1', 'jiuquan-2', 'zhangjiajie-1', 'kashgar-1',
  'lijiang-2', 'sanya-2', 'hulunbuir-1', 'haixi-1', 'beijing-1', 'harbin-1',
]

/** 地图标签和缩略图下用的短名：漓江精华段（兴坪）→漓江，黄山风景区→黄山 */
export function shortName(id: string): string {
  const name = (attractionById.get(id)?.name ?? '').replace(/（.*?）/g, '')
  const short = name.replace(/(国家森林公园|风景名胜区|风景区|精华段)$/, '')
  return short.length >= 2 ? short : name
}
