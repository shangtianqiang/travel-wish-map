<script setup lang="ts">
import { computed, ref } from 'vue'
import { attractionById } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import { useRecordsStore } from '../stores/records'
import { formatDate } from '../utils/date'
import { provinceRegions } from '../utils/atlas'
import { recordPhotos } from '../utils/photos'
import CheckInForm from './CheckInForm.vue'
import PhotoFill from './PhotoFill.vue'

const emit = defineEmits<{ picked: [] }>()
const atlas = useAtlasStore()
const records = useRecordsStore()

type Tab = 'wish' | 'been' | 'province'
const tab = ref<Tab>(!atlas.wishes.length && atlas.visits.length ? 'been' : 'wish')
const editing = ref<string | null>(null)
const tabs = computed<[Tab, string][]>(() => [
  ['wish', `想去 ${atlas.wishes.length}`],
  ['been', `去过 ${atlas.visited.length}`],
  ['province', '各省'],
])

const nameOf = (id: string) => attractionById.get(id)!.name
function whereOf(id: string) {
  const c = cityOf(id)!
  return c.name === c.province ? c.name : `${c.province} ${c.name}`
}
function pick(id: string) {
  atlas.select(id)
  emit('picked')
}

const provinces = computed(() =>
  provinceRegions
    .map(({ name }) => {
      const ids = atlas.attractionsIn(name).flatMap((c) => c.list.map((a) => a.id))
      const count = (s: string) => ids.filter((id) => records.statusOf(id) === s).length
      return { name, total: ids.length, wish: count('wish'), been: count('lit') }
    })
    .filter((p) => p.total)
    .sort((a, b) => b.been + b.wish - (a.been + a.wish)),
)
const reached = computed(() => atlas.visitedProvinces.size)
</script>

<template>
  <section class="list">
    <div class="tabs" role="group" aria-label="清单分类">
      <button v-for="[key, text] in tabs" :key="key" :aria-pressed="tab === key" @click="tab = key">{{ text }}</button>
    </div>

    <template v-if="tab === 'wish'">
      <p v-if="!atlas.wishes.length" class="empty">还没有心愿。<button class="link" @click="atlas.view = 'map'">去地图上挑一个想去的地方</button></p>
      <ul v-else>
        <li v-for="id in atlas.wishes" :key="id" class="row" :class="{ on: id === atlas.selected }">
          <button class="main" @click="pick(id)">
            <PhotoFill class="thumb" :attraction-id="id" :width="250" />
            <span><b>{{ nameOf(id) }}</b><small>{{ whereOf(id) }}</small></span>
          </button>
          <button class="link" :aria-label="`把${nameOf(id)}移出心愿`" @click="records.setWish(id, false)">不想去了</button>
        </li>
      </ul>
    </template>

    <template v-else-if="tab === 'been'">
      <p v-if="!atlas.visits.length" class="empty">还没有去过的记录。选一个地方，点“我去过了”就会出现在这里。</p>
      <ul v-else>
        <li v-for="v in atlas.visits" :key="v.id" class="visit">
          <div class="row" :class="{ on: v.attractionId === atlas.selected }">
            <button class="main" @click="pick(v.attractionId)">
              <PhotoFill class="thumb" :attraction-id="v.attractionId" :width="250" />
              <span><b>{{ nameOf(v.attractionId) }}</b><small>{{ formatDate(v.date) }}，{{ whereOf(v.attractionId) }}</small></span>
            </button>
            <button class="link" @click="editing = editing === v.id ? null : v.id">编辑</button>
          </div>
          <CheckInForm v-if="editing === v.id" class="form" :attraction-id="v.attractionId" :record="v" @done="editing = null" />
          <template v-else>
            <p v-if="v.note" class="note">{{ v.note }}</p>
            <div v-if="v.photos?.length" class="photos"><img v-for="p in recordPhotos(v)" :key="p.key" :src="p.url" :alt="`${nameOf(v.attractionId)}，自己拍的照片`" /></div>
          </template>
        </li>
      </ul>
    </template>

    <template v-else>
      <p class="empty">去过 {{ reached }} 个省级地区，还有 {{ provinceRegions.length - reached }} 个没去。</p>
      <ul class="grid">
        <li v-for="p in provinces" :key="p.name">
          <button @click="atlas.openProvince(p.name)">
            <b>{{ p.name }}</b>
            <span class="meter" aria-hidden="true"><i class="been" :style="{ flex: p.been }" /><i class="wish" :style="{ flex: p.wish }" /><i :style="{ flex: p.total - p.been - p.wish }" /></span>
            <small>去过 {{ p.been }}，想去 {{ p.wish }}，共 {{ p.total }}</small>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.list { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 32px 40px; }
.tabs { display: flex; gap: 26px; margin-bottom: 14px; }
.tabs button { font-size: 24px; font-weight: 600; color: #6b747a; padding-bottom: 3px; border-bottom: 4px solid transparent; }
.tabs button[aria-pressed='true'] { color: var(--ink); border-color: var(--been); }
.empty { color: var(--ink-2); padding: 10px 0 14px; }
.empty .link { color: var(--ink); }
.row { display: flex; align-items: center; gap: 16px; border-radius: 10px; padding: 8px 12px 8px 8px; margin-inline: -8px; }
.row:hover { background: #f5f7f8; }
.row.on { background: var(--land-2); }
.main { display: flex; align-items: center; gap: 16px; flex: 1; min-width: 0; }
.main > span:last-child { min-width: 0; }
.thumb { flex: none; width: 104px; height: 70px; border-radius: 6px; }
b { display: block; font-size: 18px; font-weight: 600; line-height: 1.35; }
small { font-size: 14px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.row > .link { flex: none; color: var(--ink-2); font-size: 14px; }
.visit { padding-bottom: 6px; }
.note { margin: 2px 0 8px 120px; max-width: 40em; white-space: pre-line; overflow-wrap: anywhere; }
.photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 10px 120px; }
.photos img { height: 110px; border-radius: 6px; display: block; }
.form { max-width: 440px; margin: 6px 0 14px; border: 1.5px solid var(--line); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px 22px; }
.grid button { width: 100%; padding: 10px 0; }
.grid button:hover b { text-decoration: underline; text-underline-offset: 4px; }
.meter { display: flex; height: 8px; margin: 6px 0 5px; background: var(--land); border-radius: 2px; overflow: hidden; }
.meter i { flex-basis: 0; }
.meter .been { background: var(--been); }
.meter .wish { background: var(--ink); }
@media (max-width: 760px) {
  .list { padding: 14px 16px 30px; overflow: visible; }
  .thumb { width: 78px; height: 56px; }
  .note, .photos { margin-left: 0; }
}
</style>
