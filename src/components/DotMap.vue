<script setup lang="ts">
/** 点阵中国地图：去过的城市点亮，所在省份浅亮 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { INSET_H, INSET_W, insetLandPath, insetSeaPath, MAP_H, MAP_W, projectInset, seaPath } from '../utils/atlas'
import { DOT, dotPaths, placeAt, placeById } from '../utils/dots'
import { placeLabels, type LabelInput } from '../utils/labels'

const props = defineProps<{
  /** 去过的城市 id，名字按这个顺序优先显示 */
  visited: string[]
  selected?: string | null
}>()
const emit = defineEmits<{ pick: [cityId: string] }>()
const been = computed(() => new Set(props.visited))
const provinces = computed(() => new Set(props.visited.map((id) => placeById.get(id)?.province)))
/** 三沙不在主图里，画在南海附图中 */
const SANSHA = 'c460300'
const sansha = projectInset(112.35, 16.83)

const root = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
let observer: ResizeObserver | null = null
onMounted(() => {
  const el = root.value!
  const measure = () => (size.value = { w: el.clientWidth, h: el.clientHeight })
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())

const hovered = ref<string | null>(null)
const level = (id: string, province: string) =>
  been.value.has(id) ? 'been' : provinces.value.has(province) ? 'near' : ''
const centerOf = (id: string) => (id === SANSHA ? undefined : placeById.get(id)?.at)
function cityUnder(e: MouseEvent) {
  const box = root.value!.getBoundingClientRect()
  const k = MAP_W / box.width
  return placeAt((e.clientX - box.left) * k, (e.clientY - box.top) * k)
}
function click(e: MouseEvent) {
  const id = cityUnder(e)
  if (id) emit('pick', id)
}
const marker = computed(() => {
  const at = props.selected ? centerOf(props.selected) : undefined
  const k = size.value.w / MAP_W
  return at && { x: at[0] * k, y: at[1] * k }
})
const labels = computed(() => {
  const k = size.value.w / MAP_W
  const order = [
    ...new Set([
      ...(hovered.value ? [hovered.value] : []),
      ...(props.selected ? [props.selected] : []),
      ...props.visited,
    ]),
  ]
  const items: LabelInput[] = order.flatMap((id) => {
    const at = centerOf(id)
    if (!at) return []
    const front = id === hovered.value || id === props.selected
    return [{ id, text: placeById.get(id)!.name, x: at[0] * k, y: at[1] * k, gap: id === props.selected ? 11 : 7, force: front }]
  })
  return placeLabels(items, size.value.w, size.value.h)
})
</script>

<template>
  <div ref="root" class="dot-map" :style="{ aspectRatio: `${MAP_W} / ${MAP_H}` }">
    <svg
      class="main"
      :class="{ over: hovered }"
      :viewBox="`0 0 ${MAP_W} ${MAP_H}`"
      @pointermove="hovered = cityUnder($event)"
      @pointerleave="hovered = null"
      @click="click"
      role="img" :aria-label="`点阵中国地图，点亮了 ${been.size} 个去过的城市`">
      <path v-for="g in dotPaths" :key="g.id" class="dots" :class="level(g.id, g.province)" :d="g.d" :stroke-width="DOT" />
      <path class="sea" :d="seaPath" />
    </svg>
    <svg class="inset" :viewBox="`0 0 ${INSET_W} ${INSET_H}`" role="img" aria-label="南海诸岛">
      <path :d="insetLandPath" fill="#e0e3e6" stroke="#7d888e" stroke-width=".6" />
      <path :d="insetSeaPath" fill="#7d888e" stroke="#7d888e" stroke-width=".9" />
      <rect x=".5" y=".5" :width="INSET_W - 1" :height="INSET_H - 1" fill="none" stroke="#7d888e" />
      <circle v-if="been.has(SANSHA)" class="sansha" :cx="sansha[0]" :cy="sansha[1]" r="6" />
    </svg>
    <i v-if="marker" class="marker" :style="{ left: `${marker.x}px`, top: `${marker.y}px` }" />
    <span
      v-for="l in labels"
      :key="l.id"
      class="label"
      :class="{ on: l.id === selected, none: !been.has(l.id) }"
      :style="{ left: `${l.left}px`, top: `${l.top}px` }"
    >{{ l.text }}</span>
  </div>
</template>

<style scoped>
.dot-map { position: relative; width: 100%; }
svg { display: block; width: 100%; height: 100%; }
.dots { fill: none; stroke: var(--dot-off); stroke-linecap: round; transition: stroke .25s; }
.dots.near { stroke: var(--dot-near); }
.dots.been { stroke: var(--dot); }
.sea { fill: #b4bdc2; }
.main.over { cursor: pointer; }
.sansha { fill: var(--dot); stroke: #fff; stroke-width: 1.5; }
.inset { position: absolute; left: 91.4%; top: 86%; width: 8.2%; height: auto; }
.marker { position: absolute; width: 20px; height: 20px; border-radius: 50%; background: var(--dot); border: 3px solid #fff; box-shadow: 0 0 0 2px var(--dot); transform: translate(-50%, -50%); pointer-events: none; }
.label { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap; font-size: 13px; line-height: 21px; padding: 0 6px; border-radius: 4px; font-weight: 600; background: #ffffffe8; }
.label.on { background: var(--dot); color: #fff; z-index: 1; }
.label.none { color: var(--ink-2); font-weight: 400; z-index: 2; background: #fff; }
</style>
