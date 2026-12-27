<script setup lang="ts">
import { computed, ref } from 'vue'
import { attractionById } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import { useRecordsStore } from '../stores/records'
import type { TravelRecord } from '../types'
import { formatDate } from '../utils/date'
import { photoFailed, retryFailed } from '../utils/photoLoader'
import CheckInForm from './CheckInForm.vue'
import PhotoFill from './PhotoFill.vue'

const props = defineProps<{ attractionId: string }>()
const atlas = useAtlasStore()
const records = useRecordsStore()

const place = computed(() => attractionById.get(props.attractionId)!)
const city = computed(() => cityOf(props.attractionId)!)
const where = computed(() => (city.value.name === city.value.province ? city.value.name : `${city.value.province} ${city.value.name}`))
const status = computed(() => records.statusOf(props.attractionId))
const visits = computed(() => atlas.visitsOf(props.attractionId))
const options = computed(() => atlas.optionsOf(props.attractionId))
const cover = computed(() => atlas.coverOf(props.attractionId))
const others = computed(() => atlas.attractionsIn(city.value.province).reduce((n, c) => n + c.list.length, 0) - 1)

/** null 收起；'new' 新记录；否则编辑该条 */
const form = ref<TravelRecord | 'new' | null>(null)
</script>

<template>
  <section class="place">
    <PhotoFill class="bg" :attraction-id="attractionId" :width="960" :priority="2" />
    <p class="top">
      <template v-if="atlas.wishes.length || atlas.visited.length">想去 {{ atlas.wishes.length }} 个地方，去过 {{ atlas.visited.length }} 个</template>
      <template v-else>你想去哪里？</template>
    </p>

    <div class="body">
      <div v-if="options.length > 1" class="covers" role="group" aria-label="选一张做封面">
        <button
          v-for="(o, i) in options"
          :key="o.key"
          :aria-pressed="o.key === cover?.key"
          :aria-label="`用第 ${i + 1} 张${o.mine ? '（自己拍的）' : ''}做封面`"
          @click="records.setCover(attractionId, o.key)"
        >
          <PhotoFill class="mini" :attraction-id="attractionId" :photo="o" :width="250" :priority="1" />
        </button>
      </div>
      <h1 :class="{ long: place.name.length > 6 }">{{ place.name }}</h1>
      <p class="where">{{ where }}</p>
      <p class="intro">{{ place.intro }}</p>

      <ul v-if="visits.length && !form" class="visits">
        <li v-for="v in visits" :key="v.id">
          <span><b>{{ formatDate(v.date) }} 去过</b>{{ v.note ? `，${v.note}` : '' }}</span>
          <button class="link" @click="form = v">编辑</button>
        </li>
      </ul>

      <CheckInForm
        v-if="form"
        class="form"
        :attraction-id="attractionId"
        :record="form === 'new' ? undefined : form"
        @done="form = null"
      />
      <div v-else class="actions">
        <template v-if="status === 'none'">
          <button class="btn btn-main" @click="records.setWish(attractionId, true)">我想去</button>
          <button class="btn btn-line" @click="form = 'new'">我去过了</button>
        </template>
        <template v-else-if="status === 'wish'">
          <button class="btn btn-main" @click="form = 'new'">我去过了</button>
          <button class="btn btn-line" @click="records.setWish(attractionId, false)">不想去了</button>
        </template>
        <button v-else class="btn btn-line" @click="form = 'new'">又去了一次</button>
      </div>

      <p class="foot">
        <button v-if="others > 0" class="link" @click="atlas.openProvince(city.province)">看{{ city.province }}的其他 {{ others }} 个景点</button>
        <button v-if="cover && photoFailed(cover, 960)" class="link" @click="retryFailed">照片没加载出来，再试一次</button>
      </p>
    </div>
  </section>
</template>

<style scoped>
.place { position: relative; height: 100%; color: #fff; display: flex; overflow: hidden; }
.bg { position: absolute; inset: 0; }
.place::after { content: ''; position: absolute; inset: 0; background: linear-gradient(#0007 0, #0000 22%, #0000 34%, #000b 72%, #000d 100%); pointer-events: none; }
.top { position: absolute; z-index: 1; top: 24px; left: 30px; font-size: 17px; font-weight: 600; }
.body { position: relative; z-index: 1; margin-top: auto; width: 100%; max-height: 100%; overflow-y: auto; padding: 72px 30px 24px; }
.covers { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.covers button { width: 48px; height: 48px; border-radius: 6px; overflow: hidden; border: 2px solid #ffffffa0; }
.covers button[aria-pressed='true'] { border-color: var(--been); box-shadow: 0 0 0 1px var(--been); }
.mini { width: 100%; height: 100%; }
h1 { font-size: clamp(42px, 3.9vw, 60px); font-weight: 600; line-height: 1.06; letter-spacing: -.02em; text-wrap: balance; }
h1.long { font-size: clamp(30px, 2.6vw, 42px); line-height: 1.14; }
.where { font-weight: 600; margin-top: 10px; }
.intro { font-size: 17px; line-height: 1.6; max-width: 26em; }
.visits { margin-top: 14px; display: grid; gap: 6px; }
.visits li { display: flex; gap: 12px; align-items: baseline; }
.visits span { overflow-wrap: anywhere; white-space: pre-line; }
.visits b { color: var(--been); font-weight: 600; font-variant-numeric: tabular-nums; }
.visits button { flex: none; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
.form { margin-top: 16px; max-width: 420px; }
.foot { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 20px; font-size: 14px; }
@media (max-width: 760px) { .top { left: 20px; top: 18px; } .body { padding: 64px 20px 24px; } }
</style>
