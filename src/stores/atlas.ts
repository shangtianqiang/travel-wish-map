import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { attractionById, attractionsByCity, cityById, SUGGESTIONS } from '../data'
import type { PhotoOption, TravelRecord } from '../types'
import { placeById, type Place } from '../utils/dots'
import { photoOptions, releaseOwnPhotos } from '../utils/photos'
import { useRecordsStore } from './records'

export interface Tile {
  /** 用来填满这块区域的景点 */
  attractionId: string
  /** 区域内有记录的景点总数 */
  count: number
}

export type View = 'home' | 'map' | 'list' | 'stats'

export interface CityVisit {
  city: Place
  /** 在这个城市去过的景点，最近去的在前 */
  spots: { id: string; date?: string }[]
  /** 直接标记过去过 */
  marked: boolean
}

export const cityOf = (attractionId: string) => cityById.get(attractionById.get(attractionId)?.cityId ?? '')

/** 界面状态：选中了哪里、看的是全国还是某个省，以及由记录派生的拼图 */
export const useAtlasStore = defineStore('atlas', () => {
  const records = useRecordsStore()

  const selected = ref<string | null>(null)
  /** 放大查看的省份；null 为全国 */
  const province = ref<string | null>(null)
  /** 省份面板里要滚动到的城市 */
  const focusCity = ref<string | null>(null)
  const view = ref<View>('home')

  /** 统计页里要找到的城市 */
  const statsCity = ref<string | null>(null)

  const visitsOf = (id: string): TravelRecord[] =>
    (records.recordsByAttraction.get(id) ?? [])
      .filter((r) => r.type === 'visit')
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt - a.createdAt)

  /** 想去：最近加入的在前 */
  const wishes = computed(() => {
    const list = records.records.filter(
      (r) => r.type === 'wish' && attractionById.has(r.attractionId) && records.statusOf(r.attractionId) === 'wish',
    )
    return [...new Set(list.sort((a, b) => b.createdAt - a.createdAt).map((r) => r.attractionId))]
  })

  /** 去过的每一次：日期新的在前 */
  const visits = computed(() =>
    records.records
      .filter((r) => r.type === 'visit' && attractionById.has(r.attractionId))
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt - a.createdAt),
  )
  const visited = computed(() => [...new Set(visits.value.map((r) => r.attractionId))])

  /** 去过的城市：景点打卡自动算上，再加直接标记的；最近去的在前，没有日期的在后 */
  const cityVisits = computed(() => {
    const out = new Map<string, CityVisit>()
    const at = (city: Place) => {
      let row = out.get(city.id)
      if (!row) out.set(city.id, (row = { city, spots: [], marked: records.cityMarks.has(city.id) }))
      return row
    }
    for (const v of visits.value) {
      const row = at(placeById.get(attractionById.get(v.attractionId)!.cityId)!)
      if (!row.spots.some((s) => s.id === v.attractionId)) row.spots.push({ id: v.attractionId, date: v.date })
    }
    for (const id of records.cityMarks) {
      const city = placeById.get(id)
      if (city) at(city)
    }
    return out
  })
  const visitedProvinces = computed(() => new Set([...cityVisits.value.values()].map((v) => v.city.province)))

  /** 心愿优先；选中的景点会临时成为所在区域的封面 */
  function tilesBy(keyOf: (id: string) => string | undefined): Map<string, Tile> {
    const out = new Map<string, Tile>()
    for (const id of [...wishes.value, ...visited.value]) {
      const key = keyOf(id)
      if (!key) continue
      const tile = out.get(key)
      if (!tile) out.set(key, { attractionId: id, count: 1 })
      else {
        tile.count += 1
        if (id === selected.value) tile.attractionId = id
      }
    }
    return out
  }
  const provinceTiles = computed(() => tilesBy((id) => cityOf(id)?.province))
  const cityTiles = computed(() => tilesBy((id) => cityOf(id)?.id))

  const optionsOf = (id: string): PhotoOption[] => photoOptions(id, visitsOf(id))
  function coverOf(id: string): PhotoOption | undefined {
    const options = optionsOf(id)
    const key = records.covers.get(id)
    return options.find((o) => o.key === key) ?? options[0]
  }

  function select(id: string) {
    selected.value = id
    // 正在看别的省时跟着切过去
    if (province.value) province.value = cityOf(id)?.province ?? null
  }

  function openProvince(name: string, cityId: string | null = null) {
    province.value = name
    selected.value = null
    focusCity.value = cityId
    view.value = 'map'
  }

  function openStats(cityId: string) {
    statsCity.value = cityId
    view.value = 'stats'
  }

  function showCountry() {
    province.value = null
    if (!selected.value) selected.value = wishes.value[0] ?? visited.value[0] ?? SUGGESTIONS[0]
  }

  async function init() {
    await records.load()
    showCountry()
  }

  watch(() => records.records, releaseOwnPhotos)

  const attractionsIn = (name: string) =>
    [...attractionsByCity].flatMap(([cityId, list]) => {
      const city = cityById.get(cityId)
      return city?.province === name ? [{ city, list }] : []
    })

  return {
    selected, province, focusCity, view, statsCity,
    wishes, visits, visited, cityVisits, visitedProvinces, provinceTiles, cityTiles,
    visitsOf, optionsOf, coverOf, attractionsIn,
    select, openProvince, openStats, showCountry, init,
  }
})
