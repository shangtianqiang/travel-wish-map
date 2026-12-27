<script setup lang="ts">
/** 统计：去过的城市清单 + 点阵地图。全部由本地记录算出 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { attractionById, attractionsByCity } from '../data'
import { useAtlasStore, type CityVisit } from '../stores/atlas'
import { useRecordsStore } from '../stores/records'
import { formatDate } from '../utils/date'
import { placeById, places, type Place } from '../utils/dots'
import DotMap from './DotMap.vue'

const emit = defineEmits<{ picked: [] }>()
const atlas = useAtlasStore()
const records = useRecordsStore()

const visited = computed(() => [...atlas.cityVisits.values()])
const root = ref<HTMLElement | null>(null)
/** 景点多的城市优先显示名字 */
const byWeight = computed(() => [...visited.value].sort((a, b) => b.spots.length - a.spots.length).map((v) => v.city.id))
const picked = ref<string | null>(null)
/** 选中的城市被取消后退回第一个 */
const selected = computed(() =>
  picked.value && atlas.cityVisits.has(picked.value) ? picked.value : (visited.value[0]?.city.id ?? null),
)

const nameOf = (id: string) => attractionById.get(id)!.name
const summary = (v: CityVisit) => (v.spots.length ? `${v.spots.length} 个景点` : '')
const unseen = (v: CityVisit) => (attractionsByCity.get(v.city.id)?.length ?? 0) - v.spots.length

function openSpot(id: string) {
  atlas.select(id)
  atlas.view = 'map'
  emit('picked')
}
function openCity(v: CityVisit) {
  atlas.openProvince(v.city.province, v.city.id)
  emit('picked')
}

/* ---------- 按年、按类型：一个点代表一个城市或一个景点 ---------- */
const years = computed(() => {
  const out = new Map<string, { cities: Set<string>; spots: Set<string> }>()
  for (const v of atlas.visits) {
    const year = v.date?.slice(0, 4)
    if (!year) continue
    const row = out.get(year) ?? { cities: new Set(), spots: new Set() }
    row.cities.add(attractionById.get(v.attractionId)!.cityId)
    row.spots.add(v.attractionId)
    out.set(year, row)
  }
  const nameOfCity = (id: string) => placeById.get(id)!.name
  return [...out]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, r]) => ({ year, names: [...r.cities].map(nameOfCity), spots: r.spots.size }))
})
const kinds = computed(() => {
  const out = new Map<string, string[]>()
  for (const id of atlas.visited) {
    const kind = attractionById.get(id)!.category
    out.set(kind, [...(out.get(kind) ?? []), nameOf(id)])
  }
  return [...out].map(([kind, names]) => ({ kind, names })).sort((a, b) => b.names.length - a.names.length)
})

/* ---------- 各省城市：点名字直接记下去过 ---------- */
const provinces = computed(() => {
  const out = new Map<string, Place[]>()
  for (const c of places) out.set(c.province, [...(out.get(c.province) ?? []), c])
  return [...out]
    .map(([name, list]) => ({ name, list, been: list.filter((c) => atlas.cityVisits.has(c.id)).length }))
    .sort((a, b) => b.been - a.been)
})
/** 排序只在进入页面时定一次，点选时行不会跳走 */
const order = provinces.value.map((p) => p.name)
const rows = computed(() => order.map((n) => provinces.value.find((p) => p.name === n)!))

/** 从搜索或地图上找来的城市：滚到它的名字，方便直接点 */
const found = ref<string | null>(null)
function find(cityId: string) {
  found.value = cityId
  if (atlas.cityVisits.has(cityId)) picked.value = cityId
  // 等搜索框的回车处理完再移焦点，免得同一次回车把它点掉
  setTimeout(() => {
    const chip = root.value?.querySelector<HTMLElement>(`[data-city="${cityId}"]`)
    chip?.scrollIntoView({ block: 'center' })
    chip?.focus({ preventScroll: true })
  }, 60)
}
function pickOnMap(cityId: string) {
  if (atlas.cityVisits.has(cityId)) picked.value = cityId
  else find(cityId)
}
watch(
  () => atlas.statsCity,
  (id) => {
    if (!id) return
    find(id)
    atlas.statsCity = null
  },
  { immediate: true },
)

const provinceTitle = ref<HTMLElement | null>(null)
const toProvinces = () => provinceTitle.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })

async function toggle(cityId: string) {
  const v = atlas.cityVisits.get(cityId)
  if (v?.spots.length) {
    picked.value = cityId
    return
  }
  await records.setCityMark(cityId, !v)
  if (!v) picked.value = cityId
}

/* ---------- 从清单连到地图的线 ---------- */
const wire = ref('')
function draw() {
  const el = root.value
  const row = el?.querySelector('.city.on .name')?.getBoundingClientRect()
  const dot = el?.querySelector('.marker')?.getBoundingClientRect()
  if (!el || !row || !dot) return (wire.value = '')
  const box = el.getBoundingClientRect()
  const list = el.querySelector('.side')!.getBoundingClientRect()
  const y = row.top + row.height / 2
  // 城市滚出清单，或窄屏上下排列时不画
  if (y < list.top || y > list.bottom || dot.left < list.right) return (wire.value = '')
  wire.value = `M${row.right - box.left + 12} ${y - box.top}H${list.right - box.left}L${dot.left + dot.width / 2 - box.left} ${dot.top + dot.height / 2 - box.top}`
}
const redraw = () => void nextTick(draw)
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(redraw)
  observer.observe(root.value!)
  observer.observe(root.value!.querySelector('.dot-map')!)
  redraw()
})
onBeforeUnmount(() => observer?.disconnect())
watch([selected, visited], redraw)
</script>

<template>
  <section ref="root" class="stats">
    <div class="side" @scroll.passive="draw">
      <template v-if="visited.length">
        <h1>去过 {{ visited.length }} 个城市</h1>
        <p class="lead">分布在 {{ atlas.visitedProvinces.size }} 个省级地区，打卡过 {{ atlas.visited.length }} 个景点。全国 {{ places.length }} 个市州里，还有 {{ places.length - visited.length }} 个没去。<button class="link" @click="toProvinces">补记去过的城市</button></p>
        <ul class="cities">
          <li v-for="v in visited" :key="v.city.id" class="city" :class="{ on: v.city.id === selected }">
            <button class="row" :aria-expanded="v.city.id === selected" @click="picked = v.city.id">
              <span class="name">{{ v.city.name }}</span><small>{{ summary(v) }}</small>
            </button>
            <div v-if="v.city.id === selected" class="more">
              <ul v-if="v.spots.length">
                <li v-for="s in v.spots" :key="s.id"><button class="link" @click="openSpot(s.id)">{{ nameOf(s.id) }}</button><span>{{ formatDate(s.date) }}</span></li>
              </ul>
              <p v-else>直接记下的，还没有景点打卡。</p>
              <p class="acts">
                <button v-if="unseen(v)" class="link" @click="openCity(v)">看{{ v.city.name }}没去过的 {{ unseen(v) }} 个景点</button>
                <button v-if="!v.spots.length" class="link" @click="toggle(v.city.id)">取消去过</button>
              </p>
            </div>
          </li>
        </ul>
      </template>
      <template v-else>
        <h1>还没有去过的城市</h1>
        <p class="lead">在下面点出你去过的城市，地图上的点就会亮起来。给景点打过卡，所在城市也会自动算上。</p>
      </template>

      <template v-if="years.length">
        <h2>每年去的城市</h2>
        <dl class="tally">
          <div v-for="y in years" :key="y.year" :title="y.names.join('、')">
            <dt>{{ y.year }}</dt>
            <dd><i v-for="n in y.names" :key="n" /></dd>
            <dd class="num">{{ y.names.length }} 城，{{ y.spots }} 个景点</dd>
          </div>
        </dl>
      </template>
      <template v-if="kinds.length">
        <h2>去过的景点类型</h2>
        <dl class="tally">
          <div v-for="k in kinds" :key="k.kind" :title="k.names.join('、')">
            <dt>{{ k.kind }}</dt>
            <dd><i v-for="n in k.names" :key="n" /></dd>
            <dd class="num">{{ k.names.length }} 个</dd>
          </div>
        </dl>
      </template>

      <h2 ref="provinceTitle">各省城市</h2>
      <p class="hint">点城市名，直接记下去过；找不到就用上面的搜索。景点打过卡的城市会自动点亮。</p>
      <ul class="provinces">
        <li v-for="p in rows" :key="p.name">
          <b>{{ p.name }}</b>
          <span class="chips">
            <button v-for="c in p.list" :key="c.id" :data-city="c.id" :class="{ found: c.id === found }" :aria-pressed="atlas.cityVisits.has(c.id)" @click="toggle(c.id)"><i />{{ c.name }}</button>
          </span>
          <small>{{ p.been }}/{{ p.list.length }}</small>
        </li>
      </ul>
    </div>

    <div class="stage">
      <DotMap :visited="byWeight" :selected="selected" @pick="pickOnMap" />
      <p class="legend"><span><i class="been" />去过的城市</span><span><i class="near" />同省其他城市</span><span><i />还没去</span></p>
    </div>
    <svg class="wire" aria-hidden="true"><path :d="wire" /></svg>
  </section>
</template>

<style scoped>
.stats { flex: 1; min-height: 0; position: relative; display: grid; grid-template-columns: clamp(340px, 32vw, 520px) minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.side { overflow-y: auto; padding: 22px 28px 48px 32px; }
h1 { font-size: 24px; font-weight: 600; line-height: 1.3; }
.lead { color: var(--ink-2); margin: 6px 0 18px; }
h2 { font-size: 18px; font-weight: 600; margin: 38px 0 8px; scroll-margin-top: 14px; }
.lead .link { color: var(--ink); }
.row { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; width: 100%; }
.name { font-size: clamp(26px, 2.6vw, 40px); line-height: 1.36; }
.row:hover .name { color: var(--dot); }
.on .name { color: var(--dot); font-weight: 600; }
small { color: var(--ink-2); font-size: 14px; white-space: nowrap; }
.on .row small { display: none; }
.more { padding: 2px 0 14px; }
.more li { display: flex; justify-content: space-between; gap: 14px; padding: 3px 0; }
.more li span, .more p { color: var(--ink-2); }
.acts { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 6px; }
.more > ul .link { text-decoration-color: #0004; }
.tally > div { display: grid; grid-template-columns: 5em minmax(0, 1fr) auto; gap: 12px; padding: 5px 0; }
.tally dd { margin: 0; display: flex; flex-wrap: wrap; gap: 4px; align-content: center; }
.tally .num { color: var(--ink-2); font-size: 14px; }
i { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--dot); }
.hint { color: var(--ink-2); font-size: 14px; margin-bottom: 6px; }
.provinces li { display: grid; grid-template-columns: 4em minmax(0, 1fr) auto; gap: 10px; align-items: baseline; padding: 2px 0; }
.provinces b { font-weight: 600; }
.chips { display: flex; flex-wrap: wrap; gap: 0 16px; }
.chips button { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; color: var(--ink-2); }
.chips i { background: var(--dot-off); transition: background .2s; }
.chips button:hover { color: var(--dot); }
.chips .found { background: var(--dot-wash); border-radius: 6px; box-shadow: 0 0 0 6px var(--dot-wash); }
.chips [aria-pressed='true'] { color: var(--ink); font-weight: 600; }
.chips [aria-pressed='true'] i { background: var(--dot); }
.stage { min-width: 0; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 8px 28px 18px 12px; container-type: size; }
.stage .dot-map { width: min(100%, calc((100cqh - 60px) * 1000 / 846)); }
.legend { display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 14px; color: var(--ink-2); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend i { background: var(--dot-off); }
.legend .near { background: var(--dot-near); }
.legend .been { background: var(--dot); }
.wire { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.wire path { fill: none; stroke: var(--dot); stroke-width: 1.5; }
@media (max-width: 760px) {
  .stats { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
  .side { overflow: visible; padding: 14px 16px 36px; }
  .stage { container-type: normal; padding: 8px 12px 4px; }
  .stage .dot-map { width: 100%; }
  .wire { display: none; }
  .chips button { min-height: 42px; }
}
</style>
