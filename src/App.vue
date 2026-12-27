<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './components/AppIcon.vue'
import BrandMark from './components/BrandMark.vue'
import FilmStrip from './components/FilmStrip.vue'
import HomeView from './components/HomeView.vue'
import ListView from './components/ListView.vue'
import PhotoMap from './components/PhotoMap.vue'
import PlacePanel from './components/PlacePanel.vue'
import PosterModal from './components/PosterModal.vue'
import ProvincePanel from './components/ProvincePanel.vue'
import SearchBox from './components/SearchBox.vue'
import StatsView from './components/StatsView.vue'
import { useAtlasStore, type View } from './stores/atlas'
import { useRecordsStore } from './stores/records'

const atlas = useAtlasStore()
const records = useRecordsStore()
const panel = ref<HTMLElement | null>(null)
const showPoster = ref(false)

onMounted(() => atlas.init())

/* 首页没有 #；工作台是 #map、#list、#stats，刷新和前进后退都留在原处 */
const viewInUrl = (): View => (['map', 'list', 'stats'] as const).find((v) => location.hash === `#${v}`) ?? 'home'
const follow = () => (atlas.view = viewInUrl())
follow()
watch(
  () => atlas.view,
  (view) => {
    if (view !== viewInUrl()) history.pushState(null, '', view === 'home' ? location.pathname + location.search : `#${view}`)
    window.scrollTo(0, 0)
  },
  { flush: 'post' },
)
window.addEventListener('popstate', follow)
onBeforeUnmount(() => window.removeEventListener('popstate', follow))

/** 窄屏上照片面板在下方，从清单或搜索里点选后带用户过去 */
async function reveal() {
  await nextTick()
  if (atlas.view === 'stats') return
  if (window.matchMedia('(max-width: 760px)').matches) panel.value?.scrollIntoView({ behavior: 'smooth' })
}
</script>

<template>
  <HomeView v-if="atlas.view === 'home'" />
  <div v-else-if="records.loaded" class="app" :class="{ full: atlas.view === 'stats' }">
    <aside v-if="atlas.view !== 'stats'" ref="panel" class="panel">
      <PlacePanel v-if="atlas.selected" :key="atlas.selected" :attraction-id="atlas.selected" />
      <ProvincePanel v-else-if="atlas.province" :key="atlas.province" :name="atlas.province" />
    </aside>

    <main class="main">
      <header>
        <button class="to-home" aria-label="回到首页" @click="atlas.view = 'home'"><BrandMark :size="28" /><span>首页</span></button>
        <div class="switch" role="group" aria-label="查看方式">
          <button :aria-pressed="atlas.view === 'map'" @click="atlas.view = 'map'">地图</button>
          <button :aria-pressed="atlas.view === 'list'" @click="atlas.view = 'list'">清单</button>
          <button :aria-pressed="atlas.view === 'stats'" @click="atlas.view = 'stats'">统计</button>
        </div>
        <SearchBox @picked="reveal" />
        <button class="poster" @click="showPoster = true"><AppIcon name="image" :size="17" /><span>生成海报</span></button>
      </header>
      <template v-if="atlas.view === 'map'">
        <PhotoMap class="map" @opened="reveal" />
        <FilmStrip />
      </template>
      <StatsView v-else-if="atlas.view === 'stats'" @picked="reveal" />
      <ListView v-else @picked="reveal" />
    </main>

    <PosterModal v-if="showPoster" @close="showPoster = false" />
  </div>
</template>

<style scoped>
.app { display: grid; grid-template-columns: clamp(320px, 28vw, 440px) minmax(0, 1fr); height: 100vh; height: 100dvh; }
.full { grid-template-columns: minmax(0, 1fr); }
.panel { position: relative; min-height: 0; background: #222; }
.main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
header { display: flex; align-items: center; gap: 12px; padding: 14px 20px 6px; position: relative; z-index: 5; }
.to-home { display: inline-flex; align-items: center; gap: 8px; flex: none; font-weight: 600; margin-right: 4px; }
.to-home:hover span { text-decoration: underline; text-underline-offset: 5px; }
.switch { display: flex; flex: none; background: var(--land-2); border-radius: 99px; padding: 3px; }
.switch button { padding: 6px 16px; border-radius: 99px; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.switch button[aria-pressed='true'] { background: var(--ink); color: #fff; }
.poster { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; font-weight: 600; white-space: nowrap; padding: 8px 4px; }
.poster:hover { text-decoration: underline; text-underline-offset: 5px; }
.map { flex: 1; min-height: 0; }
@media (max-width: 760px) {
  .app { display: flex; flex-direction: column-reverse; justify-content: flex-end; height: auto; min-height: 100dvh; }
  .panel { min-height: 72vh; display: grid; }
  header { padding: 10px 12px 4px; gap: 8px; }
  .switch button { padding: 6px 11px; }
  .poster span, .to-home span { display: none; }
  .to-home { margin-right: 0; }
  .map { flex: none; height: 88vw; }
}
</style>
