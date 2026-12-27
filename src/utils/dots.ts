/** 点阵地图：全国城市及各自占的点，由 scripts/build-city-dots.mjs 生成 */
import data from '../data/geo/city-dots.json'

export const DOT = 7

export interface Place {
  /** 收录了景点的城市沿用 cities.json 的 id，其余为 c + adcode */
  id: string
  name: string
  province: string
  adcode: number
  /** 城市位置（地图坐标） */
  at: number[]
  /** x, y 依次排列；三沙在主图之外，没有点 */
  dots: number[]
}

export const places = data as Place[]
export const placeById = new Map(places.map((p) => [p.id, p]))

/** 长度为 0 的线段，配合圆头描边画成圆点 */
export const dotPaths = places
  .filter((p) => p.dots.length)
  .map((p) => {
    let d = ''
    for (let i = 0; i < p.dots.length; i += 2) d += `M${p.dots[i]} ${p.dots[i + 1]}h0`
    return { id: p.id, province: p.province, d }
  })

/** 离给定位置最近的点属于哪个城市 */
export function placeAt(x: number, y: number): string | null {
  let best = 9 ** 2
  let id: string | null = null
  for (const p of places)
    for (let i = 0; i < p.dots.length; i += 2) {
      const r = (p.dots[i] - x) ** 2 + (p.dots[i + 1] - y) ** 2
      if (r < best) {
        best = r
        id = p.id
      }
    }
  return id
}
