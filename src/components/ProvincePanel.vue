<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useAtlasStore } from '../stores/atlas'
import { useRecordsStore } from '../stores/records'
import PhotoFill from './PhotoFill.vue'

const props = defineProps<{ name: string }>()
const atlas = useAtlasStore()
const records = useRecordsStore()
const groups = computed(() => atlas.attractionsIn(props.name))
const total = computed(() => groups.value.reduce((n, g) => n + g.list.length, 0))
const root = ref<HTMLElement | null>(null)

const LABEL = { none: '', wish: '想去', lit: '去过' } as const

async function reveal() {
  if (!atlas.focusCity) return
  await nextTick()
  const target = root.value?.querySelector<HTMLElement>(`[data-city="${atlas.focusCity}"]`)
  if (target && root.value) root.value.scrollTop = target.offsetTop - 12
}
onMounted(reveal)
watch(() => atlas.focusCity, reveal)
</script>

<template>
  <section ref="root" class="province">
    <button class="link" @click="atlas.showCountry()">回到全国</button>
    <h1>{{ name }}</h1>
    <p v-if="total">收录了 {{ total }} 个景点，点开看看，想去的就加入心愿。</p>
    <p v-else>这里还没有收录景点。</p>
    <div v-for="g in groups" :key="g.city.id" :data-city="g.city.id">
      <h2 v-if="groups.length > 1 || g.city.name !== name">{{ g.city.name }}</h2>
      <button v-for="a in g.list" :key="a.id" class="item" @click="atlas.select(a.id)">
        <PhotoFill class="thumb" :attraction-id="a.id" :width="250" />
        <span class="text"><b>{{ a.name }}</b><small>{{ a.category }}</small></span>
        <span v-if="records.statusOf(a.id) !== 'none'" class="state" :class="records.statusOf(a.id)">{{ LABEL[records.statusOf(a.id)] }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.province { position: relative; height: 100%; overflow-y: auto; color-scheme: dark; scrollbar-width: thin; background: #1b1d1f; color: #fff; padding: 24px 30px 30px; }
h1 { font-size: clamp(42px, 3.9vw, 60px); font-weight: 600; line-height: 1.1; letter-spacing: -.02em; margin: 18px 0 6px; }
h2 { font-size: 19px; font-weight: 600; margin: 24px 0 4px; }
.item { display: flex; align-items: center; gap: 14px; width: 100%; padding: 7px 0; }
.item:hover b { text-decoration: underline; text-underline-offset: 4px; }
.thumb { flex: none; width: 74px; height: 54px; border-radius: 6px; }
.text { min-width: 0; flex: 1; }
b { display: block; font-weight: 600; font-size: 16px; }
small { font-size: 13px; color: #b9c0c4; }
.state { flex: none; font-size: 13px; font-weight: 600; background: #fff; color: var(--ink); border-radius: 4px; padding: 2px 8px; }
.state.lit { background: var(--been); }
@media (max-width: 760px) { .province { padding: 20px; height: auto; } }
</style>
