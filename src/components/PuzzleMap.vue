<script setup lang="ts">
/** 首页用的照片拼图：只负责画，拼哪几块由外面给 */
import { computed, onBeforeUnmount, onMounted, ref, useId, watchEffect } from 'vue'
import { attractionById, shortName } from '../data'
import { INSET_H, INSET_W, insetLandPath, insetSeaPath, MAP_H, MAP_W, provinceRegions, seaPath, type Box, type Region } from '../utils/atlas'
import { placeLabels } from '../utils/labels'
import { bestLoaded, loadPhoto } from '../utils/photoLoader'
import { photoOptions, tintOf } from '../utils/photos'

export interface PuzzlePiece {
  attractionId: string
  region: Region
  been?: boolean
}
const props = defineProps<{
  pieces: PuzzlePiece[]
  /** 只看一部分地图时给出范围；默认全国 */
  view?: Box
  /** 突出显示的省，其余变淡 */
  focus?: string
  /** 可以点的省 */
  open?: Set<string>
}>()
const emit = defineEmits<{ pick: [province: string] }>()

const uid = useId()
const box = computed<Box>(() => props.view ?? [0, 0, MAP_W, MAP_H])
const width = computed(() => box.value[2] - box.value[0])
const height = computed(() => box.value[3] - box.value[1])

const root = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
let observer: ResizeObserver | null = null
onMounted(() => {
  const el = root.value!
  observer = new ResizeObserver(() => (size.value = { w: el.clientWidth, h: el.clientHeight }))
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())

/** 首次出现时一块接一块拼上，之后新加的立即出现 */
const first = new Set(props.pieces.map((p) => p.region.name))
const shown = computed(() =>
  props.pieces.map((p, i) => {
    const photo = photoOptions(p.attractionId)[0]
    return { ...p, photo, url: photo && bestLoaded(photo, 500), delay: first.has(p.region.name) ? 250 + i * 90 : 0 }
  }),
)
watchEffect(() => {
  for (const p of props.pieces) {
    const photo = photoOptions(p.attractionId)[0]
    if (photo) void loadPhoto(photo, 500, 1)
  }
})
const labels = computed(() => {
  const k = size.value.w / width.value
  // 窄屏地图小，隔一个写一个名字，刚拼上的总会写
  const named = !props.view && size.value.w < 480 ? props.pieces.filter((_, i, all) => i % 2 === 0 || i === all.length - 1) : props.pieces
  const items = named.map((p) => ({
    id: p.attractionId,
    text: shortName(p.attractionId),
    x: (p.region.center[0] - box.value[0]) * k,
    y: (p.region.center[1] - box.value[1]) * k,
    gap: 0,
  }))
  return placeLabels(items, size.value.w, size.value.h).map((l) => ({ ...l, been: props.pieces.find((p) => p.attractionId === l.id)?.been }))
})
</script>

<template>
  <div ref="root" class="puzzle" :style="{ aspectRatio: `${width} / ${height}` }">
    <svg :viewBox="`${box[0]} ${box[1]} ${width} ${height}`" role="img" :aria-label="`照片拼成的地图：${pieces.map((p) => attractionById.get(p.attractionId)?.name).join('、')}`">
      <defs>
        <clipPath v-for="(p, i) in shown" :id="`${uid}-${i}`" :key="p.region.name"><path :d="p.region.d" /></clipPath>
      </defs>
      <path
        v-for="r in provinceRegions"
        :key="r.name"
        class="land"
        :class="{ open: open?.has(r.name), away: focus && focus !== r.name }"
        :d="r.d"
        @click="open?.has(r.name) && emit('pick', r.name)"
      ><title>{{ r.name }}</title></path>
      <path class="sea" :d="seaPath" />
      <g v-for="(p, i) in shown" :key="p.region.name" class="piece" :class="{ been: p.been }" :style="{ animationDelay: `${p.delay}ms` }">
        <path :d="p.region.d" :fill="tintOf(p.attractionId)" />
        <image
          v-if="p.url"
          :clip-path="`url(#${uid}-${i})`"
          :href="p.url"
          :x="p.region.box[0]"
          :y="p.region.box[1]"
          :width="p.region.box[2] - p.region.box[0]"
          :height="p.region.box[3] - p.region.box[1]"
          preserveAspectRatio="xMidYMid slice"
        />
        <path class="edge" :d="p.region.d" />
      </g>
    </svg>
    <svg v-if="!view" class="inset" :viewBox="`0 0 ${INSET_W} ${INSET_H}`" role="img" aria-label="南海诸岛">
      <path :d="insetLandPath" fill="#e3e8ea" stroke="#7d888e" stroke-width=".6" />
      <path :d="insetSeaPath" fill="#7d888e" stroke="#7d888e" stroke-width=".9" />
      <rect x=".5" y=".5" :width="INSET_W - 1" :height="INSET_H - 1" fill="none" stroke="#7d888e" />
    </svg>
    <span v-for="l in labels" :key="l.id" class="label" :class="{ been: l.been }" :style="{ left: `${l.left}px`, top: `${l.top}px` }">{{ l.text }}</span>
  </div>
</template>

<style scoped>
.puzzle { position: relative; width: 100%; }
svg { display: block; width: 100%; height: 100%; }
path { vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.land { fill: var(--land); stroke: #fff; stroke-width: 1.4; transition: fill .15s; }
.land.away { fill: var(--land-2); }
.land.open { cursor: pointer; }
.land.open:hover { fill: #cbd5d9; }
.sea { fill: #b4bdc2; pointer-events: none; }
.piece { transform-box: fill-box; transform-origin: center; animation: fit .5s cubic-bezier(.2, .9, .3, 1.15) backwards; }
@keyframes fit { from { opacity: 0; transform: scale(1.18); } }
.edge { fill: none; stroke: #fff; stroke-width: 2; }
.been .edge { stroke: var(--been); stroke-width: 3.5; }
.inset { position: absolute; left: 91.4%; top: 86%; width: 8.2%; height: auto; }
.label { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap; font-size: 13px; line-height: 21px; padding: 1px 7px; border-radius: 4px; font-weight: 600; background: #fff; box-shadow: 0 1px 3px #0004; }
.label.been { background: var(--been); }
</style>
