<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { attractions, shortName } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import { useRecordsStore } from '../stores/records'
import type { PhotoOption } from '../types'
import {
  cityRegions, INSET_H, INSET_W, insetLandPath, insetSeaPath, MAP_H, MAP_W, project,
  provinceByName, provinceRegions, seaPath, type Box, type Region,
} from '../utils/atlas'
import { placeLabels, type LabelInput } from '../utils/labels'
import { bestLoaded, loadPhoto, photoFailed } from '../utils/photoLoader'
import { tintOf, type PhotoWidth } from '../utils/photos'

const emit = defineEmits<{ opened: [] }>()
const atlas = useAtlasStore()
const records = useRecordsStore()

/* ---------- 视野：屏幕坐标 = 地图坐标 × k + (x, y) ---------- */
interface Camera { k: number; x: number; y: number }
const root = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
const cam = shallowRef<Camera>({ k: 1, x: 0, y: 0 })
const moving = ref(false)
const COUNTRY: Box = [0, 0, MAP_W, MAP_H]

function fit([x0, y0, x1, y1]: Box, pad: number): Camera {
  const { w, h } = size.value
  const k = Math.max(0.05, Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0)))
  return { k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k }
}
const base = computed(() => fit(COUNTRY, 10))
const zoom = computed(() => cam.value.k / base.value.k)
/** 放大后从“按省拼”切到“按城市拼” */
const detail = computed(() => !!atlas.province || zoom.value > 2.4)
const MAX_ZOOM = 60

const home = () => {
  const p = atlas.province ? provinceByName.get(atlas.province) : null
  return p ? fit(p.box, Math.min(size.value.w, size.value.h) * 0.09) : base.value
}

/** 附图按地图坐标摆放，任何屏幕宽度都不会压到台湾 */
const insetBox = computed(() => {
  const { k, x, y } = base.value
  return { left: `${x + 914 * k}px`, top: `${y + 728 * k}px`, width: `${82 * k}px` }
})

let frame = 0
function flyTo(to: Camera) {
  cancelAnimationFrame(frame)
  const from = cam.value
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
    cam.value = to
    moving.value = false
    return
  }
  const { w, h } = size.value
  const mid = (c: Camera) => [(w / 2 - c.x) / c.k, (h / 2 - c.y) / c.k]
  const [ax, ay] = mid(from)
  const [bx, by] = mid(to)
  const start = performance.now()
  moving.value = true
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / 480)
    const e = 1 - (1 - t) ** 3
    const k = from.k * (to.k / from.k) ** e
    // 中心点按缩放比例插值，放大时目标始终留在画面里
    const m = Math.abs(to.k - from.k) < 1e-6 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k)
    cam.value = { k, x: w / 2 - (ax + (bx - ax) * m) * k, y: h / 2 - (ay + (by - ay) * m) * k }
    if (t < 1) frame = requestAnimationFrame(step)
    else {
      cam.value = to
      moving.value = false
    }
  }
  frame = requestAnimationFrame(step)
}

function setCamera(c: Camera) {
  cancelAnimationFrame(frame)
  moving.value = false
  const k = Math.min(Math.max(c.k, base.value.k), base.value.k * MAX_ZOOM)
  if (k <= base.value.k * 1.001) {
    cam.value = base.value
    return
  }
  // 地图中心不能拖出画面
  const { w, h } = size.value
  cam.value = {
    k,
    x: Math.min(w / 2, Math.max(w / 2 - MAP_W * k, c.x)),
    y: Math.min(h / 2, Math.max(h / 2 - MAP_H * k, c.y)),
  }
}
function zoomAt(px: number, py: number, factor: number) {
  const { k, x, y } = cam.value
  const next = Math.min(Math.max(k * factor, base.value.k), base.value.k * MAX_ZOOM)
  setCamera({ k: next, x: px - ((px - x) / k) * next, y: py - ((py - y) / k) * next })
  // 缩回全国时退出省份
  if (next <= base.value.k * 1.001 && atlas.province) atlas.showCountry()
}
const zoomCenter = (f: number) => zoomAt(size.value.w / 2, size.value.h / 2, f)

/* ---------- 拖动与双指缩放 ---------- */
const pointers = new Map<number, { x: number; y: number }>()
let dragged = false
let travel = 0
const local = (e: PointerEvent | WheelEvent) => {
  const r = root.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
function onDown(e: PointerEvent) {
  if (pointers.size === 0) {
    dragged = false
    travel = 0
  }
  pointers.set(e.pointerId, local(e))
}
function onMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  const now = local(e)
  const others = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
  travel += Math.hypot(now.x - prev.x, now.y - prev.y)
  if (travel > 6 && !dragged) {
    dragged = true
    root.value?.setPointerCapture(e.pointerId)
  }
  pointers.set(e.pointerId, now)
  if (others.length) {
    const o = others[0]
    const before = Math.hypot(prev.x - o.x, prev.y - o.y)
    const after = Math.hypot(now.x - o.x, now.y - o.y)
    if (before > 0) zoomAt((now.x + o.x) / 2, (now.y + o.y) / 2, after / before)
  } else if (dragged && zoom.value > 1.01) {
    const { k, x, y } = cam.value
    setCamera({ k, x: x + now.x - prev.x, y: y + now.y - prev.y })
  }
}
const onUp = (e: PointerEvent) => pointers.delete(e.pointerId)
/** 拖动结束时浏览器仍会派发 click，拦掉以免误选 */
function onClickCapture(e: MouseEvent) {
  if (!dragged) return
  dragged = false
  e.stopPropagation()
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  const p = local(e)
  zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)))
}

let observer: ResizeObserver | null = null
onMounted(() => {
  const el = root.value!
  const measure = () => {
    size.value = { w: el.clientWidth, h: el.clientHeight }
    cancelAnimationFrame(frame)
    moving.value = false
    cam.value = home()
  }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(el)
  el.addEventListener('wheel', onWheel, { passive: false })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
watch(() => atlas.province, () => flyTo(home()))

/* ---------- 拼图块 ---------- */
interface Piece {
  region: Region
  key: string
  id: string
  count: number
  been: boolean
  on: boolean
  photo?: PhotoOption
  width: PhotoWidth
  url?: string
}
const pieces = computed<Piece[]>(() => {
  const list: [string, Region, { attractionId: string; count: number }][] = []
  if (detail.value) {
    for (const c of cityRegions) {
      const tile = atlas.cityTiles.get(c.id)
      if (tile) list.push([c.id, c, tile])
    }
  } else {
    for (const p of provinceRegions) {
      const tile = atlas.provinceTiles.get(p.name)
      if (tile) list.push([p.name, p, tile])
    }
  }
  return list
    .map(([key, region, tile]) => {
      const cover = atlas.coverOf(tile.attractionId)
      const wide = Math.max(region.box[2] - region.box[0], region.box[3] - region.box[1]) * base.value.k
      const width: PhotoWidth = detail.value || wide > 130 ? 500 : 250
      return {
        region,
        key,
        id: tile.attractionId,
        count: tile.count,
        been: records.statusOf(tile.attractionId) === 'lit',
        on: tile.attractionId === atlas.selected,
        photo: cover,
        width,
        url: cover && bestLoaded(cover, width),
      }
    })
    .sort((a, b) => Number(a.on) - Number(b.on))
})
watchEffect(() => {
  for (const p of pieces.value) if (p.photo && !photoFailed(p.photo, p.width)) void loadPhoto(p.photo, p.width, p.on ? 1 : 0)
})
const pieceName = (p: Piece) => shortName(p.id)

function clickProvince(name: string) {
  const tile = atlas.provinceTiles.get(name)
  // 先看照片；再点一次同一块，或点还没有心愿的省，就进到省里
  if (!detail.value && tile && tile.attractionId !== atlas.selected) atlas.select(tile.attractionId)
  else atlas.openProvince(name)
  emit('opened')
}
function clickCity(cityId: string, province: string) {
  const tile = atlas.cityTiles.get(cityId)
  if (tile && tile.attractionId !== atlas.selected) atlas.select(tile.attractionId)
  else atlas.openProvince(province, cityId)
  emit('opened')
}

/* ---------- 景点圆点与标签 ---------- */
const points = attractions.map((a) => {
  const [x, y] = project(a.lng, a.lat)
  return { id: a.id, name: shortName(a.id), x, y, province: cityOf(a.id)?.province }
})
const toScreen = (x: number, y: number) => ({ x: x * cam.value.k + cam.value.x, y: y * cam.value.k + cam.value.y })

const dots = computed(() => {
  const recorded = (id: string) => records.statusOf(id) !== 'none'
  return points
    .filter((p) => (detail.value ? !atlas.province || p.province === atlas.province : p.id === atlas.selected && !recorded(p.id)))
    .map((p) => ({ ...p, ...toScreen(p.x, p.y), status: records.statusOf(p.id), on: p.id === atlas.selected }))
    .filter((p) => p.x > -20 && p.y > -20 && p.x < size.value.w + 20 && p.y < size.value.h + 20)
    .sort((a, b) => rank(a) - rank(b))
})
const rank = (p: { on: boolean; status: string }) => (p.on ? 3 : p.status === 'wish' ? 2 : p.status === 'lit' ? 1 : 0)

const labels = computed(() => {
  if (moving.value) return []
  const items: (LabelInput & { kind: string })[] = []
  if (detail.value) {
    for (const p of [...dots.value].reverse()) {
      if (p.status === 'none' && !p.on && zoom.value < 14) continue
      items.push({ id: p.id, text: p.name, x: p.x, y: p.y, gap: 9, force: p.on, kind: p.on ? 'on' : p.status })
    }
    for (const c of cityRegions) {
      if (atlas.province && c.province !== atlas.province) continue
      if (atlas.cityTiles.has(c.id)) continue
      const at = toScreen(...c.center)
      items.push({ id: c.id, text: c.name, ...at, gap: 0, kind: 'city' })
    }
  } else {
    for (const p of [...pieces.value].sort((a, b) => Number(b.on) - Number(a.on))) {
      const at = toScreen(...p.region.center)
      const span = Math.min(p.region.box[2] - p.region.box[0], p.region.box[3] - p.region.box[1]) * cam.value.k
      items.push({
        id: p.key,
        text: pieceName(p) + (p.count > 1 ? ` 等 ${p.count} 处` : ''),
        ...at,
        gap: span > 40 ? 0 : Math.max(6, span / 2.4),
        force: p.on,
        kind: p.on ? 'on' : p.been ? 'lit' : 'wish',
      })
    }
    for (const p of dots.value) items.unshift({ id: p.id, text: p.name, x: p.x, y: p.y, gap: 9, force: true, kind: 'on' })
  }
  const kinds = new Map(items.map((i) => [i.id, i.kind]))
  return placeLabels(items, size.value.w, size.value.h).map((l) => ({ ...l, kind: kinds.get(l.id)! }))
})
</script>

<template>
  <div
    ref="root"
    class="photo-map"
    :class="{ zoomed: zoom > 1.01 }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @pointerleave="onUp"
    @click.capture="onClickCapture"
  >
    <svg class="canvas" :width="size.w" :height="size.h">
      <defs>
        <clipPath v-for="p in pieces" :id="`clip-${p.key}`" :key="p.key"><path :d="p.region.d" /></clipPath>
      </defs>
      <g :transform="`translate(${cam.x} ${cam.y}) scale(${cam.k})`">
        <path
          v-for="p in provinceRegions"
          :key="p.name"
          class="land"
          :class="{ away: atlas.province && atlas.province !== p.name }"
          :d="p.d"
          role="button"
          tabindex="0"
          :aria-label="p.name"
          @click="clickProvince(p.name)"
          @keydown.enter="clickProvince(p.name)"
        ><title>{{ p.name }}</title></path>

        <template v-if="detail">
          <path
            v-for="c in cityRegions"
            :key="c.id"
            class="city"
            :class="{ away: atlas.province && atlas.province !== c.province }"
            :d="c.d"
            @click="clickCity(c.id, c.province)"
          ><title>{{ c.name }}</title></path>
        </template>
        <path class="sea" :d="seaPath" />

        <g
          v-for="p in pieces"
          :key="p.key + p.id"
          class="piece"
          :class="{ been: p.been, on: p.on, away: detail && atlas.province && cityOf(p.id)?.province !== atlas.province }"
          @click="detail ? clickCity(p.key, cityOf(p.id)!.province) : clickProvince(p.key)"
        >
          <title>{{ pieceName(p) }}</title>
          <path :d="p.region.d" :fill="tintOf(p.id)" />
          <g v-if="p.url" :clip-path="`url(#clip-${p.key})`">
            <image
              :href="p.url"
              :x="p.region.box[0]"
              :y="p.region.box[1]"
              :width="p.region.box[2] - p.region.box[0]"
              :height="p.region.box[3] - p.region.box[1]"
              preserveAspectRatio="xMidYMid slice"
            />
          </g>
          <path class="edge" :d="p.region.d" />
        </g>
      </g>

      <g v-if="!moving">
        <circle
          v-for="p in dots"
          :key="p.id"
          class="dot"
          :class="[p.status, { on: p.on }]"
          :cx="p.x"
          :cy="p.y"
          :r="p.on ? 8 : p.status === 'none' ? 4.5 : 6.5"
          @click="atlas.select(p.id); emit('opened')"
        ><title>{{ p.name }}</title></circle>
      </g>
    </svg>

    <span
      v-for="l in labels"
      :key="l.kind + l.id"
      class="label"
      :class="l.kind"
      :style="{ transform: `translate(${l.left}px, ${l.top}px) translate(-50%, -50%)` }"
    >{{ l.text }}</span>

    <svg v-if="!detail && zoom < 1.01" class="inset" :style="insetBox" :viewBox="`0 0 ${INSET_W} ${INSET_H}`" role="img" aria-label="南海诸岛">
      <path :d="insetLandPath" fill="#e3e8ea" stroke="#7d888e" stroke-width=".6" />
      <path :d="insetSeaPath" fill="#7d888e" stroke="#7d888e" stroke-width=".9" />
      <rect x=".6" y=".6" :width="INSET_W - 1.2" :height="INSET_H - 1.2" fill="none" stroke="#7d888e" stroke-width="1.2" />
      <text :x="INSET_W - 6" :y="INSET_H - 7" text-anchor="end" font-size="12" fill="#565d63">南海诸岛</text>
    </svg>

    <div class="tools" @pointerdown.stop>
      <button v-if="atlas.province || zoom > 1.01" class="back" @click="atlas.province ? atlas.showCountry() : flyTo(base)">看全国</button>
      <button aria-label="放大" @click="zoomCenter(1.6)">+</button>
      <button aria-label="缩小" :disabled="zoom <= 1.01" @click="zoomCenter(1 / 1.6)">−</button>
    </div>
  </div>
</template>

<style scoped>
.photo-map { position: relative; overflow: hidden; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
.zoomed { touch-action: none; cursor: grab; }
.zoomed:active { cursor: grabbing; }
.canvas { position: absolute; inset: 0; display: block; }
path { vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.land { fill: var(--land); stroke: #fff; stroke-width: 1.4; cursor: pointer; transition: fill .15s; }
.land:hover { fill: #cfd8dc; }
.land:focus-visible { stroke: #1673ff; stroke-width: 4; }
.city { fill: #cdd7dc; stroke: #fff; stroke-width: 1.2; cursor: pointer; transition: fill .15s; }
.city:hover { fill: #b9c6cc; }
.land.away { fill: var(--land-2); }
.city.away { fill: #e6ebed; }
.piece.away { opacity: .35; }
.sea { fill: #b4bdc2; pointer-events: none; }
.piece { cursor: pointer; animation: appear .5s ease-out; }
@keyframes appear { from { opacity: 0; } }
.edge { fill: none; stroke: #fff; stroke-width: 2; }
.been .edge { stroke: var(--been); stroke-width: 3.5; }
.piece:hover .edge { stroke: var(--ink); stroke-width: 2.5; }
.piece.on .edge { stroke: var(--ink); stroke-width: 4; }
.dot { fill: #fff; stroke: #59646b; stroke-width: 1.5; cursor: pointer; }
.dot.wish { fill: #fff; stroke: var(--ink); stroke-width: 3; }
.dot.lit { fill: var(--been); stroke: var(--ink); stroke-width: 2.5; }
.dot.on { fill: var(--ink); stroke: #fff; stroke-width: 3; }
.label { position: absolute; left: 0; top: 0; pointer-events: none; white-space: nowrap; font-size: 13px; line-height: 21px; padding: 1px 7px; border-radius: 4px; font-weight: 600; background: #fff; color: var(--ink); box-shadow: 0 1px 3px #0004; }
.label.lit { background: var(--been); }
.label.on { background: var(--ink); color: #fff; z-index: 1; }
.label.none { background: #fffffff0; font-weight: 400; box-shadow: none; }
.label.city { background: none; box-shadow: none; font-weight: 400; color: #38424a; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff; }
.inset { position: absolute; pointer-events: none; }
.tools { position: absolute; left: 20px; bottom: 12px; display: flex; gap: 6px; }
.tools button { min-width: 38px; height: 38px; border-radius: 99px; background: #fff; border: 1.5px solid var(--line); font-size: 19px; line-height: 1; text-align: center; }
.tools button:hover:not(:disabled) { border-color: var(--ink); }
.tools button:disabled { color: #a9b2b7; cursor: default; }
.tools .back { font-size: 15px; font-weight: 600; padding: 0 16px; background: var(--ink); color: #fff; border-color: var(--ink); }
@media (max-width: 760px) { .tools { left: 12px; } }
</style>
