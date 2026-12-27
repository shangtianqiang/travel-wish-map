<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { attractions, attractionsByCity } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import { provinceRegions } from '../utils/atlas'
import { places } from '../utils/dots'
import AppIcon from './AppIcon.vue'

const emit = defineEmits<{ picked: [] }>()
const atlas = useAtlasStore()
const query = ref('')
const open = ref(false)
const active = ref(0)

interface Hit { key: string; title: string; note: string; go: () => void }

/** 统计页没有景点面板，搜到景点后回到地图 */
function openSpot(id: string) {
  if (atlas.view === 'stats') atlas.view = 'map'
  atlas.select(id)
}

const hits = computed<Hit[]>(() => {
  const q = query.value.trim()
  if (!q) return []
  const out: Hit[] = []
  for (const p of provinceRegions)
    if (p.name.includes(q)) out.push({ key: `p-${p.name}`, title: p.name, note: '看全部景点', go: () => atlas.openProvince(p.name) })
  // 没有收录景点的城市，或正在看统计时，带到统计页去记录
  for (const c of places) {
    if (!c.name.includes(q)) continue
    const toStats = atlas.view === 'stats' || !attractionsByCity.has(c.id)
    if (!toStats && c.name === c.province) continue
    out.push({
      key: `c-${c.id}`,
      title: c.name,
      note: toStats ? `${c.name === c.province ? '' : `${c.province}，`}在统计里记录` : c.province,
      go: () => (toStats ? atlas.openStats(c.id) : atlas.openProvince(c.province, c.id)),
    })
  }
  for (const a of attractions)
    if (a.name.includes(q)) out.push({ key: a.id, title: a.name, note: cityOf(a.id)?.name ?? '', go: () => openSpot(a.id) })
  // 名字完全一致的最前，其次是以关键词开头的：搜“外滩”先出上海外滩，而不是老外滩
  const rank = (h: Hit) => (h.title === q ? 0 : h.title.startsWith(q) ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, 8)
})
watch(hits, () => (active.value = 0))

function pick(hit?: Hit) {
  if (!hit) return
  hit.go()
  query.value = ''
  open.value = false
  emit('picked')
}
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = hits.value.length
    if (n) active.value = (active.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  } else if (e.key === 'Enter') {
    e.preventDefault()
    pick(hits.value[active.value])
  } else if (e.key === 'Escape') open.value = false
}
</script>

<template>
  <div class="search">
    <AppIcon name="search" :size="16" />
    <input
      v-model="query"
      type="text"
      role="combobox"
      aria-label="搜索省份、城市或景点"
      aria-controls="search-hits"
      :aria-expanded="open && !!query.trim()"
      placeholder="搜省份、城市或景点"
      autocomplete="off"
      @focus="open = true"
      @input="open = true"
      @blur="open = false"
      @keydown="onKey"
    />
    <ul v-if="open && query.trim()" id="search-hits" role="listbox">
      <li v-for="(h, i) in hits" :key="h.key" role="option" :aria-selected="i === active" @mousedown.prevent="pick(h)" @mousemove="active = i">
        <b>{{ h.title }}</b><span>{{ h.note }}</span>
      </li>
      <li v-if="!hits.length" class="none">没有找到“{{ query.trim() }}”，换个名字试试</li>
    </ul>
  </div>
</template>

<style scoped>
.search { position: relative; flex: 1; max-width: 340px; min-width: 0; }
.search > svg { position: absolute; left: 13px; top: 12px; color: var(--ink-2); pointer-events: none; }
input { width: 100%; height: 40px; border-radius: 99px; border: 1.5px solid var(--line); padding: 0 14px 0 36px; background: #fff; }
input:focus { border-color: var(--ink); outline: none; }
input::placeholder { color: #6b747a; }
ul { position: absolute; z-index: 20; left: 0; right: 0; min-width: 240px; top: 46px; background: #fff; border-radius: 12px; padding: 6px; box-shadow: 0 8px 30px #0003, 0 0 0 1px #0001; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 12px; border-radius: 8px; cursor: pointer; }
li[aria-selected='true'] { background: var(--land-2); }
b { font-weight: 600; }
span { color: var(--ink-2); font-size: 14px; white-space: nowrap; }
.none { color: var(--ink-2); cursor: default; }
</style>
