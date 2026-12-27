<script setup lang="ts">
/** 首页：用三块可以直接点的演示，讲清楚地图、清单、统计。演示数据与用户记录无关 */
import { computed, ref } from 'vue'
import { attractionById, attractionPhotos, attractions } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import { cityRegions, provinceByName, type Box } from '../utils/atlas'
import { formatDate, today } from '../utils/date'
import { placeById, places } from '../utils/dots'
import { photoOptions } from '../utils/photos'
import BrandMark from './BrandMark.vue'
import DotMap from './DotMap.vue'
import PhotoFill from './PhotoFill.vue'
import PuzzleMap, { type PuzzlePiece } from './PuzzleMap.vue'

const atlas = useAtlasStore()
const started = computed(() => atlas.wishes.length + atlas.visited.length > 0)
const enter = computed(() => (started.value ? '回到我的地图' : '开始拼我的地图'))

const root = ref<HTMLElement | null>(null)
const jump = (id: string) => root.value?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth' })
const nameOf = (id: string) => attractionById.get(id)!.name
const whereOf = (id: string) => {
  const c = cityOf(id)!
  return c.name === c.province ? c.name : `${c.province} ${c.name}`
}
const coverOf = (id: string) => photoOptions(id)[0]

/* ---------- 首屏：点灰色的省，再拼一块 ---------- */
const puzzle = ref([
  'kashgar-1', 'lhasa-1', 'haixi-1', 'jiuquan-2', 'ganzi-1', 'lijiang-2',
  'guilin-1', 'zhangjiajie-1', 'sanya-2', 'hulunbuir-1', 'beijing-1', 'harbin-1',
])
const BEEN = new Set(['beijing-1', 'harbin-1'])
const FAMOUS = ['xian-1', 'hangzhou-1', 'huangshan-1', 'chongqing-1', 'shanghai-1', 'suzhou-1', 'qingdao-1', 'luoyang-1', 'xiamen-1']
const filled = computed(() => new Set(puzzle.value.map((id) => cityOf(id)!.province)))
/** 省 → 还没拼上时可以放进去的景点 */
const spare = new Map<string, string>()
for (const id of [...FAMOUS, ...attractions.map((a) => a.id)]) {
  const province = cityOf(id)?.province
  if (province && !spare.has(province) && attractionPhotos.has(id)) spare.set(province, id)
}
const open = computed(() => new Set([...spare.keys()].filter((p) => !filled.value.has(p))))
const pieces = computed<PuzzlePiece[]>(() =>
  puzzle.value.map((id) => ({ attractionId: id, region: provinceByName.get(cityOf(id)!.province)!, been: BEEN.has(id) })),
)
const added = ref('')
function fill(province: string) {
  const id = spare.get(province)
  if (!id) return
  puzzle.value.push(id)
  added.value = `${province}拼上了${nameOf(id)}。`
}

/* ---------- 地图：放大到四川 ---------- */
const SICHUAN = provinceByName.get('四川')!.box
const pad = (SICHUAN[2] - SICHUAN[0]) * 0.05
const close: Box = [SICHUAN[0] - pad, SICHUAN[1] - pad, SICHUAN[2] + pad, SICHUAN[3] + pad]
const cityPieces: PuzzlePiece[] = ['ganzi-1', 'aba-1', 'chengdu-1', 'leshan-1'].map((id) => ({
  attractionId: id,
  region: cityRegions.find((c) => c.id === attractionById.get(id)!.cityId)!,
  been: id === 'leshan-1',
}))

/* ---------- 清单：点一下，从想去换到去过 ---------- */
const list = ref<{ id: string; date?: string }[]>([
  { id: 'ganzi-1' }, { id: 'haixi-1' }, { id: 'kashgar-1' },
  { id: 'chongqing-1', date: '2026-05-02' }, { id: 'beijing-1', date: '2025-10-03' },
])
const wishes = computed(() => list.value.filter((v) => !v.date))
const been = computed(() => list.value.filter((v) => v.date))

/* ---------- 统计：点一座城市，点亮或熄灭 ---------- */
const lit = ref(
  ['北京', '哈尔滨', '西安', '成都', '重庆', '桂林', '杭州', '喀什', '拉萨', '厦门', '青岛', '兰州'].map((n) => places.find((p) => p.name === n)!.id),
)
const litProvinces = computed(() => new Set(lit.value.map((id) => placeById.get(id)!.province)).size)
function toggle(id: string) {
  lit.value = lit.value.includes(id) ? lit.value.filter((v) => v !== id) : [...lit.value, id]
}
</script>

<template>
  <div ref="root" class="home">
    <header>
      <span class="brand"><BrandMark :size="30" />旅游心愿地图</span>
      <button class="btn enter" @click="atlas.view = 'map'">{{ started ? '回到我的地图' : '打开地图' }}</button>
    </header>

    <section class="hero">
      <div class="lead">
        <h1>把想去的中国，<br />一块块拼出来</h1>
        <p>选一个想去的地方，它的照片就填满那块版图。去过了，再记下日期和照片。</p>
        <button class="btn btn-main big" @click="atlas.view = 'map'">{{ enter }}</button>
        <ul class="index">
          <li><button @click="jump('home-map')"><b>地图</b><span>挑地方，拼照片</span></button></li>
          <li><button @click="jump('home-list')"><b>清单</b><span>想去的和去过的</span></button></li>
          <li><button @click="jump('home-stats')"><b>统计</b><span>点亮走过的城市</span></button></li>
        </ul>
      </div>
      <div class="stage">
        <PuzzleMap :pieces="pieces" :open="open" @pick="fill" />
        <p class="try" aria-live="polite">{{ added }}{{ open.size ? '点一块灰色的省份，再拼一块。' : '全都拼上了。' }}</p>
      </div>
    </section>

    <section id="home-map" class="part map">
      <div class="close"><PuzzleMap :pieces="cityPieces" :view="close" focus="四川" /></div>
      <div class="text">
        <h2>地图</h2>
        <p class="say">每个省、每座城市都是一块拼图。加入心愿，照片就填进去。</p>
        <ul>
          <li>{{ attractions.length }} 个景点，按省份和城市逛，也能直接搜名字</li>
          <li>封面可以换，用自己拍的照片也行</li>
          <li>拼好的地图能存成一张海报</li>
        </ul>
        <button class="btn btn-line" @click="atlas.view = 'map'">打开地图</button>
      </div>
    </section>

    <section id="home-list" class="part list">
      <div class="text">
        <h2>清单</h2>
        <p class="say">想去的不会忘，去过的留得住。</p>
        <ul>
          <li>去过了就打卡，记下日期、感想和照片</li>
          <li>同一个地方去几次，就记几次</li>
          <li>按省份看，还有哪些地方没去</li>
        </ul>
        <button class="btn btn-line" @click="atlas.view = 'list'">打开清单</button>
      </div>
      <div class="rows">
        <h3>想去 {{ wishes.length }}</h3>
        <TransitionGroup name="row" tag="ul">
          <li v-for="v in wishes" :key="v.id">
            <PhotoFill class="thumb" :attraction-id="v.id" :photo="coverOf(v.id)" :width="250" />
            <span class="name"><b>{{ nameOf(v.id) }}</b><small>{{ whereOf(v.id) }}</small></span>
            <button class="btn btn-main small" @click="v.date = today()">我去过了</button>
          </li>
        </TransitionGroup>
        <h3 class="been">去过 {{ been.length }}</h3>
        <TransitionGroup name="row" tag="ul">
          <li v-for="v in been" :key="v.id">
            <PhotoFill class="thumb" :attraction-id="v.id" :photo="coverOf(v.id)" :width="250" />
            <span class="name"><b>{{ nameOf(v.id) }}</b><small>{{ formatDate(v.date) }}，{{ whereOf(v.id) }}</small></span>
            <button class="link" @click="v.date = undefined">改回想去</button>
          </li>
        </TransitionGroup>
      </div>
    </section>

    <section id="home-stats" class="part stats">
      <div class="dots">
        <DotMap :visited="lit" @pick="toggle" />
        <p class="try" aria-live="polite">亮了 {{ lit.length }} 座城市，分布在 {{ litProvinces }} 个省级地区。点地图试试。</p>
      </div>
      <div class="text">
        <h2>统计</h2>
        <p class="say">去过的城市，在地图上一颗颗亮起来。</p>
        <ul>
          <li>全国 {{ places.length }} 个市州，点名字就能记</li>
          <li>每年去了几座城市，自动数好</li>
          <li>去过哪些类型的景点，也看得到</li>
        </ul>
        <button class="btn btn-line" @click="atlas.view = 'stats'">打开统计</button>
      </div>
    </section>

    <section class="end">
      <PhotoFill class="bg" attraction-id="ganzi-1" :photo="coverOf('ganzi-1')" :width="960" />
      <div>
        <h2>从第一个想去的地方开始</h2>
        <p>不用注册。记录只存在你自己的浏览器里，换设备或清除浏览器数据后就看不到了。</p>
        <button class="btn btn-main big" @click="atlas.view = 'map'">{{ enter }}</button>
      </div>
      <small>景点照片来自 Wikimedia Commons。首页地图里的地点是示例。</small>
    </section>
  </div>
</template>

<style scoped>
.home { --edge: clamp(20px, 4.4vw, 84px); overflow-x: clip; }
header { display: flex; align-items: center; justify-content: space-between; height: 72px; padding: 0 var(--edge); }
.brand { display: inline-flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 600; }
.enter { background: var(--ink); color: #fff; min-height: 40px; }
.enter:hover { background: #333; }
.big { min-height: 54px; padding: 0 30px; font-size: 18px; }

.hero { min-height: calc(100dvh - 72px); padding: 0 var(--edge) 24px; display: grid; grid-template-columns: minmax(0, 36fr) minmax(0, 64fr); align-items: center; gap: 20px; }
.lead { position: relative; z-index: 1; align-self: stretch; display: flex; flex-direction: column; align-items: flex-start; padding: clamp(16px, 6vh, 76px) 0 12px; pointer-events: none; }
.lead > * { pointer-events: auto; }
h1 { font-size: clamp(38px, 5.1vw, 92px); font-weight: 600; line-height: 1.14; letter-spacing: -.02em; white-space: nowrap; pointer-events: none; }
.lead > p { font-size: clamp(17px, 1.3vw, 21px); line-height: 1.65; color: var(--ink-2); max-width: 23em; margin: 22px 0 28px; }
.index { width: min(100%, 400px); margin-top: auto; padding-top: 28px; }
.index button { display: flex; align-items: baseline; gap: 18px; width: 100%; padding: 9px 0; }
.index b { font-size: 24px; font-weight: 600; }
.index span { color: var(--ink-2); font-size: 16px; }
.index button:hover b { text-decoration: underline; text-decoration-color: var(--been); text-decoration-thickness: 4px; text-underline-offset: 6px; }
.stage { display: flex; flex-direction: column; align-items: center; }
.stage .puzzle { width: min(100%, calc((100dvh - 150px) * 1000 / 846)); }
.try { text-wrap: balance; color: var(--ink-2); font-size: 15px; margin-top: 8px; min-height: 1.6em; }

.part { padding: clamp(56px, 11vh, 130px) var(--edge); display: grid; align-items: center; gap: clamp(28px, 6vw, 110px); }
h2 { font-size: clamp(56px, 7.4vw, 128px); font-weight: 600; line-height: 1; letter-spacing: -.03em; }
.say { font-size: clamp(20px, 1.8vw, 28px); line-height: 1.5; margin: 22px 0 18px; max-width: 18em; text-wrap: balance; }
.text ul { color: var(--ink-2); font-size: 17px; margin-bottom: 28px; display: grid; gap: 7px; }

.map { grid-template-columns: minmax(0, 56fr) minmax(0, 44fr); padding-left: 0; }
.end h2, .end p { text-wrap: balance; }
.close { overflow: hidden; max-height: 86vh; display: grid; align-items: center; }
.list { grid-template-columns: minmax(0, 42fr) minmax(0, 58fr); }
.rows { min-width: 0; }
h3 { font-size: 20px; font-weight: 600; display: inline-block; border-bottom: 4px solid var(--ink); margin-bottom: 8px; }
h3.been { border-color: var(--been); margin-top: 26px; }
.rows ul { position: relative; }
.rows li { display: flex; align-items: center; gap: 18px; padding: 8px 0; }
.thumb { flex: none; width: 124px; height: 82px; border-radius: 6px; }
.name { flex: 1; min-width: 0; }
.name b { display: block; font-size: 21px; font-weight: 600; line-height: 1.35; }
.name small { font-size: 15px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.small { min-height: 38px; padding: 0 16px; }
.rows .link { color: var(--ink-2); }
.row-move, .row-enter-active { transition: transform .3s, opacity .3s; }
.row-enter-from { opacity: 0; transform: translateY(-14px); }

.stats { grid-template-columns: minmax(0, 66fr) minmax(0, 34fr); }
.dots { text-align: center; min-width: 0; }

.end { position: relative; color: #fff; min-height: 74vh; display: flex; flex-direction: column; justify-content: flex-end; padding: 90px var(--edge) 28px; }
.end::before { content: ''; position: absolute; inset: 0; z-index: 1; background: linear-gradient(#0003, #0002 30%, #000c 88%); }
.bg { position: absolute; inset: 0; }
.end > div, .end > small { position: relative; z-index: 2; }
.end h2 { font-size: clamp(32px, 4.6vw, 76px); line-height: 1.15; letter-spacing: -.02em; }
.end p { font-size: 18px; line-height: 1.6; max-width: 32em; margin: 14px 0 24px; }
.end > small { margin-top: 54px; font-size: 14px; color: #ffffffc4; }

@media (max-width: 760px) {
  header { height: 60px; }
  .hero, .map, .list, .stats { grid-template-columns: minmax(0, 1fr); }
  .hero { min-height: 0; gap: 14px; }
  .lead { display: contents; }
  h1 { font-size: 11.4vw; margin-top: 18px; }
  .lead > p { margin: 0; }
  .big { justify-self: start; }
  .stage .puzzle { width: 100%; }
  .stage { order: 1; margin-top: 8px; }
  .index { order: 2; width: 100%; margin: 0; padding: 0; }
  .part { gap: 26px; padding-block: 52px; }
  .map { padding-left: var(--edge); }
  .close { margin-inline: calc(var(--edge) * -1); }
  .map .text, .stats .text { order: -1; }
  .text ul { margin-bottom: 20px; }
  .thumb { width: 84px; height: 62px; }
  .rows li { gap: 12px; }
  .name b { font-size: 18px; }
  .end { min-height: 82vh; }
}
</style>
