<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { shortName, SUGGESTIONS } from '../data'
import { useAtlasStore } from '../stores/atlas'
import PhotoFill from './PhotoFill.vue'

const atlas = useAtlasStore()
const empty = computed(() => !atlas.wishes.length && !atlas.visited.length)
const ids = computed(() => (empty.value ? SUGGESTIONS : [...atlas.wishes, ...atlas.visited]))
const been = computed(() => new Set(atlas.visited))

const strip = ref<HTMLElement | null>(null)
/** 只横向滚动照片条，不带动整页 */
watch([() => atlas.selected, strip], async () => {
  await nextTick()
  const el = strip.value
  const on = el?.querySelector<HTMLElement>('.on')
  if (!el || !on) return
  const a = el.getBoundingClientRect()
  const b = on.getBoundingClientRect()
  if (b.left < a.left + 20 || b.right > a.right - 20) el.scrollBy({ left: b.left - a.left - (a.width - b.width) / 2, behavior: 'smooth' })
})
</script>

<template>
  <nav aria-label="地点">
    <p v-if="empty">还没有心愿，可以从这些地方开始挑</p>
    <div ref="strip" class="strip">
      <button
        v-for="id in ids"
        :key="id"
        :class="{ on: id === atlas.selected, been: been.has(id) }"
        :aria-current="id === atlas.selected"
        @click="atlas.select(id)"
      >
        <PhotoFill class="thumb" :attraction-id="id" :width="250" />
        <span>{{ shortName(id) }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
nav { flex: none; padding: 4px 0 12px; }
p { padding: 0 20px 6px; color: var(--ink-2); }
.strip { display: flex; gap: 10px; overflow-x: auto; scrollbar-width: thin; padding: 6px 20px; }
button { flex: 1 0 84px; max-width: 130px; min-width: 0; }
.thumb { height: 58px; border-radius: 6px; }
button > span:last-child { display: block; margin-top: 6px; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.on .thumb { box-shadow: 0 0 0 2px #fff, 0 0 0 5px var(--ink); }
.on > span:last-child { font-weight: 600; }
.been .thumb::after { content: ''; position: absolute; right: 5px; top: 5px; width: 13px; height: 13px; border-radius: 50%; background: var(--been); border: 2px solid var(--ink); }
@media (max-width: 760px) { .strip, p { padding-inline: 12px; } }
</style>
